# -*- coding: utf-8 -*-
"""
db.py  ·  Persistencia completa en PostgreSQL para Brisma
============================================================
Gestiona en PostgreSQL:
  - Cuentas de usuario (tabla `usuarios`)
  - Cartera activa, panel precalculado y estado por usuario (tabla `carteras`)
  - Desglose relacional sincronizado (`productos_rel`, `movimientos_rel`, `valoraciones_rel`)
  - Copias de seguridad automáticas y manuales en base de datos (tabla `copias_cartera`)
  - Histórico diario de patrimonio por usuario (tabla `historico_cartera`)
"""

import atexit
import datetime as dt
import hashlib
import json
import logging
import os
import re
import secrets
import threading
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import quote

try:
    import psycopg
    from psycopg import sql
    from psycopg.conninfo import make_conninfo
    from psycopg.rows import dict_row
    from psycopg.types.json import Jsonb
    _PSYCOPG = True
except Exception:
    _PSYCOPG = False
    make_conninfo = None

try:
    from psycopg_pool import ConnectionPool
except ImportError:
    ConnectionPool = None

from werkzeug.security import check_password_hash, generate_password_hash

from . import almacen, fiscalidad_regimenes

RE_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
MIN_CLAVE = 8
MAX_CLAVE = 128
MAX_NOMBRE = 80
COPIAS_MAX = 20
MINUTOS_TOKEN_RESET = 30

# TODO(security): Consider adding OAuth2/OIDC providers, MFA (TOTP/WebAuthn), and leaked password detection (HIBP).


class ErrorUsuario(Exception):
    """Error de validación con una lista de mensajes en castellano."""

    def __init__(self, errores, codigo=None):
        if isinstance(errores, str):
            errores = [errores]
        super().__init__("; ".join(errores))
        self.errores = errores
        self.codigo = codigo


def _lee_env_archivo(ruta):
    """Lee pares CLAVE=VALOR de un archivo .env sin sobreescribir el entorno."""
    valores = {}
    if not os.path.exists(ruta):
        return valores
    try:
        with open(ruta, "r", encoding="utf-8") as f:
            for linea in f:
                linea = linea.strip()
                if not linea or linea.startswith("#") or "=" not in linea:
                    continue
                k, v = linea.split("=", 1)
                valores[k.strip()] = v.strip().strip("'").strip('"')
    except OSError:
        pass
    return valores


def _cfg():
    """Configuración de PostgreSQL desde variables de entorno o archivo .env de infraestructura."""
    raiz = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    env_local = _lee_env_archivo(os.path.join(raiz, ".env"))
    env_infra = _lee_env_archivo(os.path.abspath(os.path.join(raiz, "..", "..", ".env")))

    def obt(clave, *alternativas, defecto=None):
        for c in (clave,) + alternativas:
            if os.environ.get(c):
                return os.environ.get(c)
            if c in env_local:
                return env_local[c]
            if c in env_infra:
                return env_infra[c]
        return defecto

    host = obt("CAPITALIA_DB_HOST", "POSTGRES_HOST")
    user = obt("CAPITALIA_DB_USER", "POSTGRES_USER")
    password = obt("CAPITALIA_DB_PASSWORD", "POSTGRES_PASSWORD")
    if not host and user and password:
        host = "127.0.0.1"
    if not host:
        return None
    return {
        "host": host,
        "port": obt("CAPITALIA_DB_PORT", defecto="5432"),
        "dbname": obt("CAPITALIA_DB_NAME", defecto="brisma"),
        "user": user or "postgres",
        "password": password or "",
    }


def activo():
    """True si la conexión a PostgreSQL está configurada y psycopg disponible."""
    return _PSYCOPG and _cfg() is not None


_POOLS_LOCK = threading.Lock()
_POOLS = {}


def _cerrar_pools():
    with _POOLS_LOCK:
        for pool in _POOLS.values():
            try:
                pool.close()
            except Exception:
                pass
        _POOLS.clear()


atexit.register(_cerrar_pools)


def _obtener_pool(dbname=None):
    if ConnectionPool is None or not _PSYCOPG:
        return None
    c = _cfg()
    if not c:
        return None
    target_db = dbname or c["dbname"]
    with _POOLS_LOCK:
        pool = _POOLS.get(target_db)
        if pool is None:
            conninfo = make_conninfo(
                host=c["host"],
                port=c["port"],
                dbname=target_db,
                user=c["user"],
                password=c["password"],
                connect_timeout=5,
            )
            pool = ConnectionPool(
                conninfo=conninfo,
                min_size=1,
                max_size=10,
                kwargs={"row_factory": dict_row, "connect_timeout": 5},
            )
            _POOLS[target_db] = pool
        return pool


def _conectar(dbname=None, autocommit=False):
    if not autocommit:
        pool = _obtener_pool(dbname)
        if pool is not None:
            return pool.connection()
    c = _cfg()
    con = psycopg.connect(
        host=c["host"],
        port=c["port"],
        dbname=dbname or c["dbname"],
        user=c["user"],
        password=c["password"],
        row_factory=dict_row,
        connect_timeout=5,
    )
    if autocommit:
        con.autocommit = True
    return con


def _crea_tablas():
    with _conectar() as con, con.cursor() as cur:
        cur.execute("""
            CREATE TABLE IF NOT EXISTS usuarios (
                id            SERIAL PRIMARY KEY,
                email         TEXT UNIQUE NOT NULL,
                nombre        TEXT NOT NULL DEFAULT '',
                password_hash TEXT NOT NULL,
                creado        TIMESTAMPTZ NOT NULL DEFAULT now(),
                ultimo_acceso TIMESTAMPTZ
            );

            CREATE TABLE IF NOT EXISTS carteras (
                usuario_id    INTEGER PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
                cfg           JSONB NOT NULL,
                calculado     JSONB,
                estado        JSONB NOT NULL DEFAULT '{}'::jsonb,
                actualizado   TIMESTAMPTZ NOT NULL DEFAULT now()
            );

            CREATE TABLE IF NOT EXISTS copias_cartera (
                id            SERIAL PRIMARY KEY,
                usuario_id    INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
                archivo       TEXT NOT NULL,
                motivo        TEXT NOT NULL DEFAULT 'Automática',
                cfg           JSONB NOT NULL,
                productos     INTEGER NOT NULL DEFAULT 0,
                movimientos   INTEGER NOT NULL DEFAULT 0,
                fecha         TIMESTAMPTZ NOT NULL DEFAULT now(),
                UNIQUE(usuario_id, archivo)
            );

            CREATE TABLE IF NOT EXISTS historico_cartera (
                id            SERIAL PRIMARY KEY,
                usuario_id    INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
                fecha         TEXT NOT NULL,
                patrimonio    DOUBLE PRECISION NOT NULL DEFAULT 0,
                aportado      DOUBLE PRECISION NOT NULL DEFAULT 0,
                plusvalia     DOUBLE PRECISION NOT NULL DEFAULT 0,
                por_producto  JSONB NOT NULL DEFAULT '{}'::jsonb,
                UNIQUE(usuario_id, fecha)
            );

            CREATE TABLE IF NOT EXISTS productos_rel (
                usuario_id    INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
                id            TEXT NOT NULL,
                nombre        TEXT NOT NULL,
                corto         TEXT NOT NULL DEFAULT '',
                tipo          TEXT NOT NULL,
                identificador TEXT NOT NULL DEFAULT '',
                fuente        TEXT NOT NULL DEFAULT 'manual',
                codigo        TEXT NOT NULL DEFAULT '',
                moneda        TEXT NOT NULL DEFAULT 'EUR',
                entidad       TEXT NOT NULL DEFAULT '',
                clase         TEXT NOT NULL DEFAULT '',
                gestora       TEXT NOT NULL DEFAULT '',
                ter           DOUBLE PRECISION,
                riesgo        INTEGER,
                slot          INTEGER,
                largo_plazo   BOOLEAN NOT NULL DEFAULT TRUE,
                datos         JSONB NOT NULL DEFAULT '{}'::jsonb,
                PRIMARY KEY (usuario_id, id)
            );

            CREATE TABLE IF NOT EXISTS movimientos_rel (
                usuario_id    INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
                id            TEXT NOT NULL,
                producto_id   TEXT NOT NULL,
                fecha         TEXT NOT NULL,
                tipo          TEXT NOT NULL,
                unidades      DOUBLE PRECISION NOT NULL DEFAULT 0,
                importe       DOUBLE PRECISION NOT NULL DEFAULT 0,
                comision      DOUBLE PRECISION,
                nota          TEXT NOT NULL DEFAULT '',
                origen        TEXT NOT NULL DEFAULT 'manual',
                producto_destino TEXT,
                unidades_destino DOUBLE PRECISION,
                retencion     DOUBLE PRECISION,
                PRIMARY KEY (usuario_id, id)
            );

            ALTER TABLE movimientos_rel ADD COLUMN IF NOT EXISTS producto_destino TEXT;
            ALTER TABLE movimientos_rel ADD COLUMN IF NOT EXISTS unidades_destino DOUBLE PRECISION;
            ALTER TABLE movimientos_rel ADD COLUMN IF NOT EXISTS retencion DOUBLE PRECISION;

            CREATE TABLE IF NOT EXISTS valoraciones_rel (
                usuario_id    INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
                id            TEXT NOT NULL,
                producto_id   TEXT NOT NULL,
                fecha         TEXT NOT NULL,
                valor         DOUBLE PRECISION NOT NULL DEFAULT 0,
                aportado      DOUBLE PRECISION,
                PRIMARY KEY (usuario_id, id)
            );

            CREATE TABLE IF NOT EXISTS entidades (
                id            SERIAL PRIMARY KEY,
                nombre        TEXT UNIQUE NOT NULL,
                dominio       TEXT NOT NULL DEFAULT '',
                logo          TEXT NOT NULL DEFAULT '',
                categoria     TEXT NOT NULL DEFAULT 'Entidad',
                aliases       TEXT NOT NULL DEFAULT '',
                origen        TEXT NOT NULL DEFAULT 'seed',
                creado        TIMESTAMPTZ NOT NULL DEFAULT now()
            );

            CREATE TABLE IF NOT EXISTS entidades_recientes (
                usuario_id    INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
                entidad_id    INTEGER NOT NULL REFERENCES entidades(id) ON DELETE CASCADE,
                ultimo_uso    TIMESTAMPTZ NOT NULL DEFAULT now(),
                veces         INTEGER NOT NULL DEFAULT 1,
                PRIMARY KEY (usuario_id, entidad_id)
            );

            CREATE TABLE IF NOT EXISTS tokens_recuperacion (
                id            SERIAL PRIMARY KEY,
                usuario_id    INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
                token_hash    TEXT UNIQUE NOT NULL,
                expira        TIMESTAMPTZ NOT NULL,
                usado         TIMESTAMPTZ,
                creado        TIMESTAMPTZ NOT NULL DEFAULT now()
            );

            ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS provincia       TEXT  NOT NULL DEFAULT '';
            ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS regimen_fiscal  TEXT  NOT NULL DEFAULT 'comun';
            ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS perfil_fiscal   JSONB NOT NULL DEFAULT '{}'::jsonb;

            CREATE TABLE IF NOT EXISTS suscripciones (
                usuario_id              INTEGER PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
                plan                    TEXT        NOT NULL DEFAULT 'free',
                estado                  TEXT        NOT NULL DEFAULT 'trialing',
                proveedor               TEXT        NOT NULL DEFAULT 'poc',
                cliente_externo_id      TEXT,
                suscripcion_externa_id  TEXT,
                precio_id               TEXT,
                trial_fin               TIMESTAMPTZ,
                periodo_inicio          TIMESTAMPTZ,
                periodo_fin             TIMESTAMPTZ,
                cancelar_al_final       BOOLEAN     NOT NULL DEFAULT FALSE,
                actualizado             TIMESTAMPTZ NOT NULL DEFAULT now()
            );

            CREATE TABLE IF NOT EXISTS eventos_pago (
                evento_id               TEXT PRIMARY KEY,
                proveedor               TEXT        NOT NULL,
                tipo                    TEXT        NOT NULL,
                usuario_id              INTEGER     REFERENCES usuarios(id) ON DELETE SET NULL,
                payload                 JSONB       NOT NULL DEFAULT '{}'::jsonb,
                procesado_en            TIMESTAMPTZ NOT NULL DEFAULT now()
            );

            CREATE TABLE IF NOT EXISTS gastos_categorias (
                id                  SERIAL PRIMARY KEY,
                usuario_id          INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
                nombre              TEXT NOT NULL,
                slot                INTEGER NOT NULL DEFAULT 1,
                icono               TEXT NOT NULL DEFAULT 'tag',
                presupuesto_mensual DOUBLE PRECISION,
                orden               INTEGER NOT NULL DEFAULT 0,
                archivada           BOOLEAN NOT NULL DEFAULT FALSE,
                creado              TIMESTAMPTZ NOT NULL DEFAULT now()
            );

            CREATE TABLE IF NOT EXISTS gastos (
                id                    SERIAL PRIMARY KEY,
                usuario_id            INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
                categoria_id          INTEGER NOT NULL REFERENCES gastos_categorias(id) ON DELETE RESTRICT,
                fecha                 TEXT NOT NULL,
                importe               DOUBLE PRECISION NOT NULL,
                nota                  TEXT NOT NULL DEFAULT '',
                es_recurrente         BOOLEAN NOT NULL DEFAULT FALSE,
                origen_recurrente_id  INTEGER,
                creado                TIMESTAMPTZ NOT NULL DEFAULT now(),
                actualizado           TIMESTAMPTZ NOT NULL DEFAULT now()
            );

            CREATE INDEX IF NOT EXISTS idx_gastos_usuario_fecha
                ON gastos (usuario_id, fecha DESC);

            CREATE TABLE IF NOT EXISTS gastos_recurrentes_omitidos (
                usuario_id            INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
                mes                   TEXT NOT NULL,
                origen_recurrente_id  INTEGER NOT NULL,
                creado                TIMESTAMPTZ NOT NULL DEFAULT now(),
                PRIMARY KEY (usuario_id, mes, origen_recurrente_id)
            );
        """)
        _seed_entidades(cur)
        con.commit()


def inicia():
    """Crea la base de datos `brisma` (si no existe) y todas las tablas. Idempotente."""
    if not activo():
        return
    try:
        _crea_tablas()
        return
    except psycopg.OperationalError as e:
        if "does not exist" not in str(e).lower():
            raise
    nombre = _cfg()["dbname"]
    if not re.fullmatch(r"[A-Za-z0-9_]+", nombre or ""):
        raise ErrorUsuario([f"Nombre de base de datos no válido: {nombre!r}"])
    with _conectar("postgres", autocommit=True) as con, con.cursor() as cur:
        cur.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(nombre)))
    _crea_tablas()


# ---------------------------------------------------------------- usuarios

_SQL_SELECT_USUARIO_CON_SUB = """
    SELECT
        u.id, u.email, u.nombre, u.creado,
        u.provincia, u.regimen_fiscal, u.perfil_fiscal,
        s.usuario_id AS sub_usuario_id,
        s.plan AS sub_plan,
        s.estado AS sub_estado,
        s.proveedor AS sub_proveedor,
        s.cliente_externo_id AS sub_cliente_externo_id,
        s.suscripcion_externa_id AS sub_suscripcion_externa_id,
        s.precio_id AS sub_precio_id,
        s.trial_fin AS sub_trial_fin,
        s.periodo_inicio AS sub_periodo_inicio,
        s.periodo_fin AS sub_periodo_fin,
        s.cancelar_al_final AS sub_cancelar_al_final,
        s.actualizado AS sub_actualizado
    FROM usuarios u
    LEFT JOIN suscripciones s ON s.usuario_id = u.id
"""


def _iso_utc(valor):
    if valor is None:
        return None
    if hasattr(valor, "isoformat"):
        if getattr(valor, "tzinfo", None) is None:
            valor = valor.replace(tzinfo=dt.timezone.utc)
        return valor.astimezone(dt.timezone.utc).isoformat()
    return str(valor)


def _extraer_sub_de_fila(fila):
    if not fila or fila.get("sub_usuario_id") is None:
        return None
    return {
        "usuario_id": fila["sub_usuario_id"],
        "plan": fila.get("sub_plan") or "free",
        "estado": fila.get("sub_estado") or "expired",
        "proveedor": fila.get("sub_proveedor") or "poc",
        "cliente_externo_id": fila.get("sub_cliente_externo_id"),
        "suscripcion_externa_id": fila.get("sub_suscripcion_externa_id"),
        "precio_id": fila.get("sub_precio_id"),
        "trial_fin": fila.get("sub_trial_fin"),
        "periodo_inicio": fila.get("sub_periodo_inicio"),
        "periodo_fin": fila.get("sub_periodo_fin"),
        "cancelar_al_final": bool(fila.get("sub_cancelar_al_final", False)),
        "actualizado": fila.get("sub_actualizado"),
    }


def _evaluar_sub(sub):
    try:
        from . import planes
        return planes.evaluar_suscripcion(sub, db_activo=activo())
    except ImportError:
        import math
        ahora = dt.datetime.now(dt.timezone.utc)
        if not sub:
            return {
                "plan": "free",
                "estado": "expired",
                "proveedor": "poc",
                "esPro": False,
                "enTrial": False,
                "diasTrialRestantes": 0,
                "esFundador": False,
                "trialFin": None,
                "periodoInicio": None,
                "periodoFin": None,
                "cancelarAlFinal": False,
                "actualizado": None,
                "limites": None,
                "modoBilling": os.environ.get("CAPITALIA_BILLING_MODE") or "poc",
            }
        plan = sub.get("plan") or "free"
        estado = sub.get("estado") or "expired"
        trial_fin = sub.get("trial_fin")
        if hasattr(trial_fin, "tzinfo") and trial_fin.tzinfo is None:
            trial_fin = trial_fin.replace(tzinfo=dt.timezone.utc)
        en_trial = False
        dias_rest = 0
        if estado == "trialing":
            if trial_fin and trial_fin > ahora:
                en_trial = True
                dias_rest = max(1, math.ceil((trial_fin - ahora).total_seconds() / 86400.0))
                es_pro = True
            else:
                estado = "expired"
                es_pro = False
        elif estado == "active":
            es_pro = True
        elif estado == "past_due":
            act = sub.get("actualizado")
            if hasattr(act, "tzinfo") and act.tzinfo is None:
                act = act.replace(tzinfo=dt.timezone.utc)
            es_pro = bool(act and (act + dt.timedelta(days=7)) > ahora)
        else:
            es_pro = False
        return {
            "plan": plan,
            "estado": estado,
            "proveedor": sub.get("proveedor") or "poc",
            "esPro": es_pro,
            "enTrial": en_trial,
            "diasTrialRestantes": dias_rest,
            "esFundador": bool(plan == "founding" and es_pro),
            "trialFin": _iso_utc(sub.get("trial_fin")),
            "periodoInicio": _iso_utc(sub.get("periodo_inicio")),
            "periodoFin": _iso_utc(sub.get("periodo_fin")),
            "cancelarAlFinal": bool(sub.get("cancelar_al_final", False)),
            "actualizado": _iso_utc(sub.get("actualizado")),
            "limites": None,
            "modoBilling": os.environ.get("CAPITALIA_BILLING_MODE") or "poc",
        }


def _publico(fila, sub=None):
    if not fila:
        return None
    creado = fila.get("creado")
    provincia = fila.get("provincia") or ""
    regimen = fila.get("regimen_fiscal") or fiscalidad_regimenes.resolver_regimen(provincia)
    perfil = fiscalidad_regimenes.sanitizar_perfil_fiscal(fila.get("perfil_fiscal"))
    sub_obj = sub if sub is not None else _extraer_sub_de_fila(fila)
    if isinstance(sub_obj, dict) and "esPro" in sub_obj:
        sub_eval = sub_obj
    else:
        sub_eval = _evaluar_sub(sub_obj)
    return {
        "id": fila["id"],
        "email": fila["email"],
        "nombre": fila.get("nombre") or "",
        "creado": creado.isoformat() if hasattr(creado, "isoformat") else creado,
        "provincia": provincia,
        "regimenFiscal": regimen,
        "regimenNombre": fiscalidad_regimenes.nombre_regimen(regimen),
        "perfilFiscal": perfil,
        "suscripcion": sub_eval,
    }


def _asegurar_fila_suscripcion(cur, uid):
    """Devuelve la fila de suscripciones del usuario, creándola como free/expired si es legacy."""
    cur.execute(
        "SELECT usuario_id, plan, estado, proveedor, cliente_externo_id, suscripcion_externa_id, "
        "precio_id, trial_fin, periodo_inicio, periodo_fin, cancelar_al_final, actualizado "
        "FROM suscripciones WHERE usuario_id = %s",
        (uid,),
    )
    fila = cur.fetchone()
    if fila:
        return fila
    cur.execute(
        "INSERT INTO suscripciones (usuario_id, plan, estado, proveedor) "
        "VALUES (%s, 'free', 'expired', 'poc') "
        "ON CONFLICT (usuario_id) DO NOTHING "
        "RETURNING usuario_id, plan, estado, proveedor, cliente_externo_id, suscripcion_externa_id, "
        "precio_id, trial_fin, periodo_inicio, periodo_fin, cancelar_al_final, actualizado",
        (uid,),
    )
    creada = cur.fetchone()
    if creada:
        return creada
    cur.execute(
        "SELECT usuario_id, plan, estado, proveedor, cliente_externo_id, suscripcion_externa_id, "
        "precio_id, trial_fin, periodo_inicio, periodo_fin, cancelar_al_final, actualizado "
        "FROM suscripciones WHERE usuario_id = %s",
        (uid,),
    )
    return cur.fetchone()


def crear_usuario(email, nombre, password, provincia="", plan_inicial=None, estado_inicial=None, dias_trial=14):
    """Registra una cuenta nueva en PostgreSQL e inicializa su cartera y suscripción."""
    email = (email or "").strip().lower()
    nombre = (nombre or "").strip()[:MAX_NOMBRE]
    password = password or ""

    errores = []
    if not RE_EMAIL.match(email):
        errores.append("Escribe un correo electrónico válido.")
    if len(password) < MIN_CLAVE:
        errores.append(f"La contraseña debe tener al menos {MIN_CLAVE} caracteres.")
    if len(password) > MAX_CLAVE:
        errores.append(f"La contraseña no puede superar los {MAX_CLAVE} caracteres.")
    try:
        provincia_norm = fiscalidad_regimenes.validar_provincia(provincia, permitir_vacio=True)
    except ValueError as e:
        provincia_norm = ""
        errores.append(str(e))
    if errores:
        raise ErrorUsuario(errores)

    regimen = fiscalidad_regimenes.resolver_regimen(provincia_norm)
    ahora = dt.datetime.now(dt.timezone.utc)
    if plan_inicial is None and estado_inicial is None:
        sub_plan = "free"
        sub_estado = "trialing"
        trial_fin = ahora + dt.timedelta(days=int(dias_trial))
        periodo_inicio = ahora
        periodo_fin = trial_fin
    else:
        sub_plan = plan_inicial or "free"
        sub_estado = estado_inicial or ("active" if sub_plan != "free" else "expired")
        if sub_estado == "trialing":
            trial_fin = ahora + dt.timedelta(days=int(dias_trial))
            periodo_inicio = ahora
            periodo_fin = trial_fin
        elif sub_estado == "active":
            trial_fin = None
            periodo_inicio = ahora
            periodo_fin = ahora + dt.timedelta(days=365 if sub_plan in ("founding", "pro_anual") else 30)
        else:
            trial_fin = None
            periodo_inicio = None
            periodo_fin = None

    try:
        with _conectar() as con, con.cursor() as cur:
            cur.execute(
                "INSERT INTO usuarios (email, nombre, password_hash, provincia, regimen_fiscal, perfil_fiscal) "
                "VALUES (%s, %s, %s, %s, %s, %s) "
                "RETURNING id, email, nombre, creado, provincia, regimen_fiscal, perfil_fiscal",
                (email, nombre, generate_password_hash(password), provincia_norm, regimen, Jsonb({})),
            )
            fila = cur.fetchone()
            cur.execute(
                "INSERT INTO suscripciones (usuario_id, plan, estado, proveedor, trial_fin, periodo_inicio, periodo_fin) "
                "VALUES (%s, %s, %s, 'poc', %s, %s, %s) "
                "RETURNING usuario_id, plan, estado, proveedor, cliente_externo_id, suscripcion_externa_id, "
                "precio_id, trial_fin, periodo_inicio, periodo_fin, cancelar_al_final, actualizado",
                (fila["id"], sub_plan, sub_estado, trial_fin, periodo_inicio, periodo_fin),
            )
            sub_fila = cur.fetchone()
            cfg_vacia = json.loads(json.dumps(almacen.CARTERA_VACIA))
            if nombre:
                cfg_vacia["titular"] = f"Patrimonio de {nombre}"
            cur.execute(
                "INSERT INTO carteras (usuario_id, cfg, estado) VALUES (%s, %s, %s)",
                (fila["id"], Jsonb(cfg_vacia), Jsonb({})),
            )
            con.commit()
            return _publico(fila, sub_fila)
    except ErrorUsuario:
        raise
    except Exception as e:
        if "duplicate key" in str(e).lower() or "usuarios_email_key" in str(e):
            raise ErrorUsuario(["Ya existe una cuenta registrada con ese correo electrónico."])
        logging.exception("Error creando usuario en PostgreSQL")
        raise ErrorUsuario(["No se ha podido crear la cuenta en este momento."])


def autenticar(email, password):
    """Verifica credenciales y actualiza ultimo_acceso."""
    email = (email or "").strip().lower()
    if not email or not password or len(password) > MAX_CLAVE:
        return None
    with _conectar() as con, con.cursor() as cur:
        cur.execute(
            "SELECT u.id, u.email, u.nombre, u.password_hash, u.creado, "
            "u.provincia, u.regimen_fiscal, u.perfil_fiscal, "
            "s.usuario_id AS sub_usuario_id, s.plan AS sub_plan, s.estado AS sub_estado, "
            "s.proveedor AS sub_proveedor, s.cliente_externo_id AS sub_cliente_externo_id, "
            "s.suscripcion_externa_id AS sub_suscripcion_externa_id, s.precio_id AS sub_precio_id, "
            "s.trial_fin AS sub_trial_fin, s.periodo_inicio AS sub_periodo_inicio, "
            "s.periodo_fin AS sub_periodo_fin, s.cancelar_al_final AS sub_cancelar_al_final, "
            "s.actualizado AS sub_actualizado "
            "FROM usuarios u LEFT JOIN suscripciones s ON s.usuario_id = u.id "
            "WHERE u.email = %s",
            (email,),
        )
        fila = cur.fetchone()
        if not fila or not check_password_hash(fila["password_hash"], password):
            return None
        cur.execute("UPDATE usuarios SET ultimo_acceso = now() WHERE id = %s", (fila["id"],))
        sub = _extraer_sub_de_fila(fila)
        if sub is None:
            sub = _asegurar_fila_suscripcion(cur, fila["id"])
        con.commit()
    return _publico(fila, sub)


def por_id(uid):
    if not uid:
        return None
    usuario, _ = obtener_contexto_usuario(uid)
    return usuario


def obtener_contexto_usuario(uid):
    """Devuelve `(usuario_publico, suscripcion_evaluada)` en una sola consulta LEFT JOIN."""
    if not uid:
        return None, _evaluar_sub(None)
    with _conectar() as con, con.cursor() as cur:
        cur.execute(f"{_SQL_SELECT_USUARIO_CON_SUB} WHERE u.id = %s", (uid,))
        fila = cur.fetchone()
        if not fila:
            return None, _evaluar_sub(None)
        sub = _extraer_sub_de_fila(fila)
        if sub is None:
            sub = _asegurar_fila_suscripcion(cur, uid)
            con.commit()
        sub_eval = _evaluar_sub(sub)
        if sub and sub.get("estado") == "trialing" and sub_eval.get("estado") == "expired":
            cur.execute(
                "UPDATE suscripciones SET estado = 'expired', actualizado = now() WHERE usuario_id = %s",
                (uid,),
            )
            con.commit()
        usuario = _publico(fila, sub_eval)
        return usuario, sub_eval


def obtener_suscripcion(uid):
    """Obtiene y evalúa la suscripción del usuario, sincronizando trials expirados."""
    if not uid:
        return _evaluar_sub(None)
    with _conectar() as con, con.cursor() as cur:
        sub = _asegurar_fila_suscripcion(cur, uid)
        sub_eval = _evaluar_sub(sub)
        if sub and sub.get("estado") == "trialing" and sub_eval.get("estado") == "expired":
            cur.execute(
                "UPDATE suscripciones SET estado = 'expired', actualizado = now() WHERE usuario_id = %s",
                (uid,),
            )
        con.commit()
        return sub_eval


def actualizar_suscripcion(
    uid,
    plan,
    estado,
    proveedor="poc",
    trial_fin=None,
    periodo_inicio=None,
    periodo_fin=None,
    cancelar_al_final=False,
    cliente_externo_id=None,
    suscripcion_externa_id=None,
    precio_id=None,
):
    """Inserta o actualiza la suscripción del usuario y devuelve su evaluación."""
    if not uid:
        raise ErrorUsuario(["Usuario no válido."])
    with _conectar() as con, con.cursor() as cur:
        cur.execute(
            """
            INSERT INTO suscripciones (
                usuario_id, plan, estado, proveedor, cliente_externo_id,
                suscripcion_externa_id, precio_id, trial_fin, periodo_inicio,
                periodo_fin, cancelar_al_final, actualizado
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, now())
            ON CONFLICT (usuario_id) DO UPDATE SET
                plan = EXCLUDED.plan,
                estado = EXCLUDED.estado,
                proveedor = EXCLUDED.proveedor,
                cliente_externo_id = COALESCE(EXCLUDED.cliente_externo_id, suscripciones.cliente_externo_id),
                suscripcion_externa_id = COALESCE(EXCLUDED.suscripcion_externa_id, suscripciones.suscripcion_externa_id),
                precio_id = EXCLUDED.precio_id,
                trial_fin = EXCLUDED.trial_fin,
                periodo_inicio = EXCLUDED.periodo_inicio,
                periodo_fin = EXCLUDED.periodo_fin,
                cancelar_al_final = EXCLUDED.cancelar_al_final,
                actualizado = now()
            RETURNING usuario_id, plan, estado, proveedor, cliente_externo_id, suscripcion_externa_id,
                      precio_id, trial_fin, periodo_inicio, periodo_fin, cancelar_al_final, actualizado
            """,
            (
                uid,
                plan,
                estado,
                proveedor,
                cliente_externo_id,
                suscripcion_externa_id,
                precio_id,
                trial_fin,
                periodo_inicio,
                periodo_fin,
                bool(cancelar_al_final),
            ),
        )
        sub_fila = cur.fetchone()
        con.commit()
        return _evaluar_sub(sub_fila)


def registrar_evento_pago(evento_id, proveedor, tipo, usuario_id=None, payload=None):
    """Registra un evento de pago de forma idempotente. Devuelve True si es nuevo."""
    with _conectar() as con, con.cursor() as cur:
        cur.execute(
            """
            INSERT INTO eventos_pago (evento_id, proveedor, tipo, usuario_id, payload)
            VALUES (%s, %s, %s, %s, %s)
            ON CONFLICT (evento_id) DO NOTHING
            RETURNING evento_id
            """,
            (str(evento_id), str(proveedor), str(tipo), usuario_id, Jsonb(payload or {})),
        )
        insertado = cur.fetchone() is not None
        con.commit()
        return insertado


def actualizar_usuario(
    uid,
    nombre=None,
    email=None,
    password_actual=None,
    password_nueva=None,
    provincia=None,
    perfil_fiscal=None,
):
    """Actualiza perfil y configuración fiscal. Cambiar correo o clave exige la contraseña actual."""
    if not uid:
        raise ErrorUsuario(["Tu sesión ha caducado. Inicia sesión de nuevo."])

    with _conectar() as con, con.cursor() as cur:
        cur.execute(
            "SELECT id, email, nombre, password_hash, creado, provincia, regimen_fiscal, perfil_fiscal "
            "FROM usuarios WHERE id = %s",
            (uid,),
        )
        fila = cur.fetchone()
        if not fila:
            raise ErrorUsuario(["No se ha encontrado la cuenta."])

        errores = []
        nuevo_email = fila["email"]
        if email is not None and (email or "").strip().lower() != fila["email"]:
            candidato = (email or "").strip().lower()
            if not RE_EMAIL.match(candidato):
                errores.append("Escribe un correo electrónico válido.")
            else:
                nuevo_email = candidato

        nueva_clave = password_nueva or ""
        if nueva_clave and (len(nueva_clave) < MIN_CLAVE or len(nueva_clave) > MAX_CLAVE):
            errores.append(f"La contraseña debe tener entre {MIN_CLAVE} y {MAX_CLAVE} caracteres.")

        # Tocar el correo o la contraseña siempre requiere la contraseña actual.
        if (nuevo_email != fila["email"] or nueva_clave) and not check_password_hash(
            fila["password_hash"], password_actual or ""
        ):
            errores.append("La contraseña actual no es correcta.")

        nuevo_nombre = fila["nombre"]
        if nombre is not None:
            nuevo_nombre = (nombre or "").strip()[:MAX_NOMBRE]

        nueva_provincia = fila.get("provincia") or ""
        nuevo_regimen = fila.get("regimen_fiscal") or fiscalidad_regimenes.resolver_regimen(nueva_provincia)
        if provincia is not None:
            try:
                nueva_provincia = fiscalidad_regimenes.validar_provincia(provincia, permitir_vacio=True)
                nuevo_regimen = fiscalidad_regimenes.resolver_regimen(nueva_provincia)
            except ValueError as e:
                errores.append(str(e))

        nuevo_perfil_fiscal = fiscalidad_regimenes.sanitizar_perfil_fiscal(fila.get("perfil_fiscal"))
        if perfil_fiscal is not None:
            nuevo_perfil_fiscal = fiscalidad_regimenes.sanitizar_perfil_fiscal(perfil_fiscal)

        if errores:
            raise ErrorUsuario(errores)

        try:
            cur.execute(
                "UPDATE usuarios SET email = %s, nombre = %s, password_hash = %s, "
                "provincia = %s, regimen_fiscal = %s, perfil_fiscal = %s "
                "WHERE id = %s "
                "RETURNING id, email, nombre, creado, provincia, regimen_fiscal, perfil_fiscal",
                (
                    nuevo_email,
                    nuevo_nombre,
                    generate_password_hash(nueva_clave) if nueva_clave else fila["password_hash"],
                    nueva_provincia,
                    nuevo_regimen,
                    Jsonb(nuevo_perfil_fiscal),
                    uid,
                ),
            )
            actualizado = cur.fetchone()
            sub = _asegurar_fila_suscripcion(cur, uid)
            con.commit()
            return _publico(actualizado, sub)
        except Exception as e:
            if "duplicate key" in str(e).lower() or "usuarios_email_key" in str(e):
                raise ErrorUsuario(["Ya existe una cuenta registrada con ese correo electrónico."])
            logging.exception("Error actualizando usuario %s", uid)
            raise ErrorUsuario(["No se ha podido actualizar el perfil en este momento."])


def eliminar_usuario(uid, password_actual, confirmacion_email=None):
    """Elimina permanentemente la cuenta y sus datos asociados (ON DELETE CASCADE)."""
    if not uid:
        raise ErrorUsuario(["Tu sesión ha caducado. Inicia sesión de nuevo."])

    with _conectar() as con, con.cursor() as cur:
        cur.execute(
            "SELECT id, email, password_hash FROM usuarios WHERE id = %s",
            (uid,),
        )
        fila = cur.fetchone()
        if not fila:
            raise ErrorUsuario(["No se ha encontrado la cuenta."])

        errores = []
        if confirmacion_email is not None:
            if (confirmacion_email or "").strip().lower() != fila["email"]:
                errores.append("El correo electrónico de confirmación no coincide con tu cuenta.")
        if not check_password_hash(fila["password_hash"], password_actual or ""):
            errores.append("La contraseña actual no es correcta.")

        if errores:
            raise ErrorUsuario(errores)

        try:
            cur.execute("DELETE FROM usuarios WHERE id = %s", (uid,))
            con.commit()
        except Exception:
            logging.exception("Error eliminando usuario %s", uid)
            raise ErrorUsuario(["No se ha podido eliminar la cuenta en este momento."])


def crear_token_recuperacion(email):
    """Genera un token temporal de un solo uso y guarda solo su hash SHA-256 en PostgreSQL."""
    email = (email or "").strip().lower()
    if not RE_EMAIL.match(email):
        raise ErrorUsuario(["Escribe un correo electrónico válido."])

    with _conectar() as con, con.cursor() as cur:
        cur.execute(
            "SELECT id, email, nombre FROM usuarios WHERE email = %s",
            (email,),
        )
        fila = cur.fetchone()
        if not fila:
            return None

        cur.execute(
            "DELETE FROM tokens_recuperacion "
            "WHERE usuario_id = %s AND (usado IS NULL OR expira < now())",
            (fila["id"],),
        )
        token = secrets.token_urlsafe(32)
        token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
        cur.execute(
            "INSERT INTO tokens_recuperacion (usuario_id, token_hash, expira) "
            "VALUES (%s, %s, now() + make_interval(mins => %s))",
            (fila["id"], token_hash, MINUTOS_TOKEN_RESET),
        )
        con.commit()
        return {
            "token": token,
            "email": fila["email"],
            "nombre": fila["nombre"] or "",
            "expira_minutos": MINUTOS_TOKEN_RESET,
        }


def validar_token_recuperacion(token):
    """Comprueba si un token de recuperación existe, no ha sido usado y no ha caducado."""
    token = (token or "").strip()
    if not token or len(token) > 256:
        return False

    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    with _conectar() as con, con.cursor() as cur:
        cur.execute(
            """
            SELECT 1 FROM tokens_recuperacion
            WHERE token_hash = %s AND usado IS NULL AND expira > now()
            """,
            (token_hash,),
        )
        return bool(cur.fetchone())


def revocar_token_recuperacion(token):
    """Elimina un token de recuperación aún no usado (por ejemplo, si falló el envío de correo)."""
    token = (token or "").strip()
    if not token or len(token) > 256:
        return

    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    with _conectar() as con, con.cursor() as cur:
        cur.execute(
            "DELETE FROM tokens_recuperacion WHERE token_hash = %s AND usado IS NULL",
            (token_hash,),
        )
        con.commit()


def restablecer_clave_con_token(token, password_nueva):
    """Valida token de un solo uso, actualiza la contraseña con hash salado y lo consume."""
    token = (token or "").strip()
    if not token or len(token) > 256:
        raise ErrorUsuario(
            ["El enlace de recuperación no es válido o ha caducado. Solicita uno nuevo."],
            codigo="TOKEN_INVALIDO",
        )

    nueva_clave = password_nueva or ""
    if len(nueva_clave) < MIN_CLAVE or len(nueva_clave) > MAX_CLAVE:
        raise ErrorUsuario(
            [f"La contraseña debe tener entre {MIN_CLAVE} y {MAX_CLAVE} caracteres."],
            codigo="CLAVE_INVALIDA",
        )

    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    # TODO(security): Añadir invalidación de sesiones activas en otros dispositivos (p. ej. columna session_version) y detección de contraseñas filtradas (HIBP).
    with _conectar() as con, con.cursor() as cur:
        cur.execute(
            """
            UPDATE tokens_recuperacion
            SET usado = now()
            WHERE token_hash = %s AND usado IS NULL AND expira > now()
            RETURNING usuario_id
            """,
            (token_hash,),
        )
        fila = cur.fetchone()
        if not fila:
            con.rollback()
            raise ErrorUsuario(
                ["El enlace de recuperación no es válido o ha caducado. Solicita uno nuevo."],
                codigo="TOKEN_INVALIDO",
            )

        cur.execute(
            "UPDATE usuarios SET password_hash = %s WHERE id = %s",
            (generate_password_hash(nueva_clave), fila["usuario_id"]),
        )
        cur.execute(
            "DELETE FROM tokens_recuperacion WHERE usuario_id = %s AND usado IS NULL",
            (fila["usuario_id"],),
        )
        con.commit()
        return True


# ---------------------------------------------------------------- carteras en PostgreSQL

def _sincronizar_relacional(cur, uid, cfg):
    """Sincroniza las tablas relacionales productos_rel, movimientos_rel y valoraciones_rel."""
    cur.execute("DELETE FROM productos_rel WHERE usuario_id = %s", (uid,))
    cur.execute("DELETE FROM movimientos_rel WHERE usuario_id = %s", (uid,))
    cur.execute("DELETE FROM valoraciones_rel WHERE usuario_id = %s", (uid,))

    for p in cfg.get("productos", []):
        cur.execute(
            """
            INSERT INTO productos_rel (
                usuario_id, id, nombre, corto, tipo, identificador, fuente,
                codigo, moneda, entidad, clase, gestora, ter, riesgo, slot, largo_plazo, datos
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (
                uid,
                str(p.get("id", "")),
                str(p.get("nombre", "")),
                str(p.get("corto", "")),
                str(p.get("tipo", "otro")),
                str(p.get("identificador", "")),
                str(p.get("fuente", "manual")),
                str(p.get("codigo", "")),
                str(p.get("moneda", "EUR")),
                str(p.get("entidad", "")),
                str(p.get("clase", "")),
                str(p.get("gestora", "")),
                float(p["ter"]) if p.get("ter") is not None else None,
                int(p["riesgo"]) if p.get("riesgo") is not None else None,
                int(p["slot"]) if p.get("slot") is not None else None,
                bool(p.get("largoPlazo", True)),
                Jsonb(p),
            ),
        )

    for m in cfg.get("movimientos", []):
        cur.execute(
            """
            INSERT INTO movimientos_rel (
                usuario_id, id, producto_id, fecha, tipo, unidades, importe, comision,
                nota, origen, producto_destino, unidades_destino, retencion
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (
                uid,
                str(m.get("id", "")),
                str(m.get("producto", "")),
                str(m.get("fecha", "")),
                str(m.get("tipo", "compra")),
                float(m.get("unidades") or 0),
                float(m.get("importe") or 0),
                float(m["comision"]) if m.get("comision") is not None else None,
                str(m.get("nota", "")),
                str(m.get("origen", "manual")),
                str(m["productoDestino"]) if m.get("productoDestino") else None,
                float(m["unidadesDestino"]) if m.get("unidadesDestino") is not None else None,
                float(m["retencion"]) if m.get("retencion") is not None else None,
            ),
        )

    for v in cfg.get("valoraciones", []):
        cur.execute(
            """
            INSERT INTO valoraciones_rel (
                usuario_id, id, producto_id, fecha, valor, aportado
            ) VALUES (%s, %s, %s, %s, %s, %s)
            """,
            (
                uid,
                str(v.get("id", "")),
                str(v.get("producto", "")),
                str(v.get("fecha", "")),
                float(v.get("valor") or 0),
                float(v["aportado"]) if v.get("aportado") is not None else None,
            ),
        )


def obtener_registro_cartera(uid):
    """Devuelve {cfg, calculado, estado} del usuario desde PostgreSQL, creándolo si no existe."""
    with _conectar() as con, con.cursor() as cur:
        cur.execute(
            "SELECT cfg, calculado, estado FROM carteras WHERE usuario_id = %s",
            (uid,),
        )
        fila = cur.fetchone()
        if fila:
            return {
                "cfg": fila["cfg"] or json.loads(json.dumps(almacen.CARTERA_VACIA)),
                "calculado": fila["calculado"],
                "estado": fila["estado"] or {},
            }
        cfg_vacia = json.loads(json.dumps(almacen.CARTERA_VACIA))
        cur.execute(
            "INSERT INTO carteras (usuario_id, cfg, estado) VALUES (%s, %s, %s) "
            "ON CONFLICT (usuario_id) DO NOTHING",
            (uid, Jsonb(cfg_vacia), Jsonb({})),
        )
        con.commit()
        return {"cfg": cfg_vacia, "calculado": None, "estado": {}}


def guardar_cartera(uid, cfg, crear_copia=True, motivo_copia="Automática", prefijo_copia="auto"):
    """Guarda la cartera en PostgreSQL, creando antes una copia de seguridad de lo que había."""
    with _conectar() as con, con.cursor() as cur:
        cur.execute("SELECT cfg FROM carteras WHERE usuario_id = %s", (uid,))
        actual = cur.fetchone()
        if crear_copia and actual and actual.get("cfg"):
            cfg_prev = actual["cfg"]
            if cfg_prev.get("productos") or cfg_prev.get("movimientos") or cfg_prev.get("valoraciones"):
                sello = dt.datetime.now().strftime("%Y%m%d_%H%M%S_%f")
                archivo = f"{prefijo_copia}_{sello}.json"
                cur.execute(
                    """
                    INSERT INTO copias_cartera (usuario_id, archivo, motivo, cfg, productos, movimientos)
                    VALUES (%s, %s, %s, %s, %s, %s)
                    """,
                    (
                        uid,
                        archivo,
                        motivo_copia,
                        Jsonb(cfg_prev),
                        len(cfg_prev.get("productos", [])),
                        len(cfg_prev.get("movimientos", [])),
                    ),
                )
                if prefijo_copia == "auto":
                    cur.execute(
                        """
                        DELETE FROM copias_cartera
                        WHERE id IN (
                            SELECT id FROM copias_cartera
                            WHERE usuario_id = %s AND archivo LIKE 'auto_%%'
                            ORDER BY fecha DESC
                            OFFSET %s
                        )
                        """,
                        (uid, COPIAS_MAX),
                    )
        cur.execute(
            """
            INSERT INTO carteras (usuario_id, cfg, actualizado)
            VALUES (%s, %s, now())
            ON CONFLICT (usuario_id) DO UPDATE
            SET cfg = EXCLUDED.cfg, actualizado = now()
            """,
            (uid, Jsonb(cfg)),
        )
        _sincronizar_relacional(cur, uid, cfg)
        con.commit()


def guardar_calculado(uid, datos, estado=None):
    """Guarda el panel calculado, el estado y actualiza el histórico en PostgreSQL."""
    with _conectar() as con, con.cursor() as cur:
        if estado is not None:
            cur.execute(
                """
                UPDATE carteras
                SET calculado = %s, estado = %s, actualizado = now()
                WHERE usuario_id = %s
                """,
                (Jsonb(datos) if datos is not None else None, Jsonb(estado), uid),
            )
        else:
            cur.execute(
                """
                UPDATE carteras
                SET calculado = %s, actualizado = now()
                WHERE usuario_id = %s
                """,
                (Jsonb(datos) if datos is not None else None, uid),
            )
        if datos and datos.get("total") and datos.get("fechaExtracto"):
            tot = datos["total"]
            por_prod = {p["id"]: p.get("valor", 0) for p in datos.get("productos", [])}
            cur.execute(
                """
                INSERT INTO historico_cartera (usuario_id, fecha, patrimonio, aportado, plusvalia, por_producto)
                VALUES (%s, %s, %s, %s, %s, %s)
                ON CONFLICT (usuario_id, fecha) DO UPDATE
                SET patrimonio = EXCLUDED.patrimonio,
                    aportado = EXCLUDED.aportado,
                    plusvalia = EXCLUDED.plusvalia,
                    por_producto = EXCLUDED.por_producto
                """,
                (
                    uid,
                    datos["fechaExtracto"],
                    float(tot.get("patrimonio") or 0),
                    float(tot.get("aportado") or 0),
                    float(tot.get("plusvalia") or 0),
                    Jsonb(por_prod),
                ),
            )
        con.commit()


def listar_copias(uid):
    """Lista las copias de seguridad del usuario guardadas en PostgreSQL."""
    with _conectar() as con, con.cursor() as cur:
        cur.execute(
            """
            SELECT archivo, motivo, productos, movimientos, fecha
            FROM copias_cartera
            WHERE usuario_id = %s
            ORDER BY fecha DESC
            """,
            (uid,),
        )
        filas = cur.fetchall()
    return [
        {
            "archivo": f["archivo"],
            "fecha": f["fecha"].astimezone().isoformat(timespec="minutes")
            if hasattr(f["fecha"], "astimezone")
            else str(f["fecha"]),
            "motivo": f["motivo"],
            "productos": f["productos"],
            "movimientos": f["movimientos"],
        }
        for f in filas
    ]


def obtener_copia(uid, archivo):
    """Recupera el JSONB cfg de una copia de seguridad concreta del usuario."""
    with _conectar() as con, con.cursor() as cur:
        cur.execute(
            "SELECT cfg FROM copias_cartera WHERE usuario_id = %s AND archivo = %s",
            (uid, archivo),
        )
        fila = cur.fetchone()
        return fila["cfg"] if fila else None


# ---------------------------------------------------------------- entidades (bancos y brókers)

_ENTIDADES_SEED = (
    ("BBVA", "bbva.com", "Banco español", "banco bilbao vizcaya bbva.es"),
    ("Banco Santander", "santander.com", "Banco español", "santander san"),
    ("CaixaBank", "caixabank.com", "Banco español", "la caixa caixa"),
    ("Banco Sabadell", "bancsabadell.com", "Banco español", "sabadell"),
    ("Bankinter", "bankinter.com", "Banco español", "bkt"),
    ("ING", "ing.es", "Banco español", "ing direct cuenta naranja"),
    ("Openbank", "openbank.es", "Banco español", "open bank"),
    ("Unicaja", "unicajabanco.es", "Banco español", "unicaja banco"),
    ("Ibercaja", "ibercaja.es", "Banco español", ""),
    ("Abanca", "abanca.com", "Banco español", ""),
    ("Kutxabank", "kutxabank.es", "Banco español", ""),
    ("EVO Banco", "evobanco.com", "Banco español", "evo"),
    ("Cajamar", "cajamar.es", "Banco español", ""),
    ("Renta 4 Banco", "r4.com", "Banco español", "renta4 renta 4"),
    ("Imagin", "imagin.com", "Banco español", "imaginbank"),
    ("Banco Mediolanum", "bancomediolanum.es", "Banco español", "mediolanum"),
    ("Banca March", "bancamarch.es", "Banco español", ""),
    ("Deutsche Bank España", "db.com", "Banco español", "deutsche bank"),
    ("MyInvestor", "myinvestor.es", "Bróker e inversión", "my investor andbank"),
    ("Indexa Capital", "indexacapital.com", "Bróker e inversión", "indexa"),
    ("Trade Republic", "traderepublic.com", "Bróker e inversión", "tr traderepublic"),
    ("DEGIRO", "degiro.com", "Bróker e inversión", "degiro"),
    ("Interactive Brokers", "interactivebrokers.com", "Bróker e inversión", "ibkr ib"),
    ("XTB", "xtb.com", "Bróker e inversión", ""),
    ("Scalable Capital", "scalable.capital", "Bróker e inversión", "scalable"),
    ("Finizens", "finizens.com", "Bróker e inversión", ""),
    ("InbestMe", "inbestme.com", "Bróker e inversión", ""),
    ("Freedom24", "freedom24.com", "Bróker e inversión", ""),
    ("eToro", "etoro.com", "Bróker e inversión", ""),
    ("Trading 212", "trading212.com", "Bróker e inversión", "t212"),
    ("HeyTrade", "heytrade.com", "Bróker e inversión", ""),
    ("Vanguard", "vanguard.com", "Bróker e inversión", ""),
    ("Fidelity", "fidelity.com", "Bróker e inversión", ""),
    ("BlackRock / iShares", "blackrock.com", "Bróker e inversión", "ishares blackrock"),
    ("Revolut", "revolut.com", "Neobanco", ""),
    ("N26", "n26.com", "Neobanco", ""),
    ("Wise", "wise.com", "Neobanco", "transferwise"),
    ("B100", "b100.es", "Neobanco", ""),
    ("Bank Norwegian", "banknorwegian.es", "Banco internacional", "norwegian"),
    ("Raisin", "raisin.es", "Banco internacional", ""),
    ("Bunq", "bunq.com", "Neobanco", ""),
    ("Vivid", "vivid.money", "Neobanco", ""),
    ("Charles Schwab", "schwab.com", "Banco internacional", "schwab"),
    ("HSBC", "hsbc.com", "Banco internacional", ""),
    ("J.P. Morgan", "jpmorgan.com", "Banco internacional", "jp morgan chase"),
    ("Binance", "binance.com", "Cripto y custodia", "bnb"),
    ("Coinbase", "coinbase.com", "Cripto y custodia", ""),
    ("Kraken", "kraken.com", "Cripto y custodia", ""),
    ("Bit2Me", "bit2me.com", "Cripto y custodia", ""),
    ("Ledger", "ledger.com", "Cripto y custodia", "cold wallet hardware wallet"),
    ("Trezor", "trezor.io", "Cripto y custodia", "cold wallet"),
)


def _logo_favicon(dominio):
    dom = (dominio or "").strip().lower()
    if not dom:
        return ""
    return f"/api/bancos/logo?dominio={quote(dom)}"


def _seed_entidades(cur):
    for nombre, dominio, categoria, aliases in _ENTIDADES_SEED:
        logo_local = _logo_favicon(dominio)
        cur.execute(
            """
            INSERT INTO entidades (nombre, dominio, logo, categoria, aliases, origen)
            VALUES (%s, %s, %s, %s, %s, 'seed')
            ON CONFLICT (nombre) DO UPDATE
            SET dominio = CASE WHEN entidades.origen = 'seed' THEN EXCLUDED.dominio ELSE entidades.dominio END,
                logo = CASE
                    WHEN entidades.logo = ''
                      OR entidades.logo LIKE '%%cdn.brandfetch.io%%'
                      OR entidades.logo LIKE '%%google.com/s2/favicons%%'
                      OR entidades.origen = 'seed'
                    THEN EXCLUDED.logo
                    ELSE entidades.logo
                END
            """,
            (nombre, dominio, logo_local, categoria, aliases),
        )


def _entidad_publica(fila):
    dominio = (fila.get("dominio") or "").strip().lower()
    logo = (fila.get("logo") or "").strip()
    if dominio and (
        not logo
        or "cdn.brandfetch.io" in logo
        or "google.com/s2/favicons" in logo
        or "icon.horse" in logo
    ):
        logo = _logo_favicon(dominio)
    return {
        "id": fila.get("id"),
        "nombre": fila.get("nombre") or "",
        "dominio": dominio,
        "logo": logo,
        "categoria": fila.get("categoria") or "Entidad",
    }


def listar_entidades_seed(q=""):
    """Devuelve el catálogo semilla cuando PostgreSQL no está activo (modo local)."""
    q_limpio = (q or "").strip().lower()
    salida = []
    for nombre, dominio, categoria, aliases in _ENTIDADES_SEED:
        if q_limpio:
            texto_bus = f"{nombre} {dominio} {categoria} {aliases}".lower()
            if q_limpio not in texto_bus:
                continue
        salida.append({
            "id": None,
            "nombre": nombre,
            "dominio": dominio,
            "logo": _logo_favicon(dominio),
            "categoria": categoria,
        })
    return salida


def listar_entidades(uid=None, q=""):
    """Lista las entidades recientes del usuario y el catálogo en PostgreSQL."""
    q_limpio = (q or "").strip()
    recientes = []
    vistos_rec = set()

    with _conectar() as con, con.cursor() as cur:
        if uid is not None:
            cur.execute(
                """
                SELECT e.id, e.nombre, e.dominio, e.logo, e.categoria
                FROM entidades_recientes r
                JOIN entidades e ON e.id = r.entidad_id
                WHERE r.usuario_id = %s
                ORDER BY r.ultimo_uso DESC
                LIMIT 6
                """,
                (uid,),
            )
            for f in cur.fetchall():
                ent = _entidad_publica(f)
                clave = ent["nombre"].lower()
                if clave and clave not in vistos_rec:
                    vistos_rec.add(clave)
                    recientes.append(ent)

            if len(recientes) < 6:
                cur.execute(
                    """
                    SELECT DISTINCT TRIM(p.entidad) AS prod_entidad,
                                    e.id, e.nombre, e.dominio, e.logo, e.categoria
                    FROM productos_rel p
                    LEFT JOIN entidades e ON LOWER(e.nombre) = LOWER(TRIM(p.entidad))
                    WHERE p.usuario_id = %s AND TRIM(p.entidad) <> ''
                    ORDER BY prod_entidad
                    """,
                    (uid,),
                )
                for f in cur.fetchall():
                    if len(recientes) >= 6:
                        break
                    nombre_ent = f.get("nombre") or f.get("prod_entidad") or ""
                    clave = nombre_ent.lower()
                    if not clave or clave in vistos_rec:
                        continue
                    vistos_rec.add(clave)
                    recientes.append({
                        "id": f.get("id"),
                        "nombre": nombre_ent,
                        "dominio": f.get("dominio") or "",
                        "logo": f.get("logo") or "",
                        "categoria": f.get("categoria") or "En tu cartera",
                    })

        if q_limpio:
            q_esc = q_limpio.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
            patron = f"%{q_esc}%"
            prefijo = f"{q_esc}%"
            cur.execute(
                """
                SELECT id, nombre, dominio, logo, categoria
                FROM entidades
                WHERE nombre ILIKE %s ESCAPE '\\'
                   OR dominio ILIKE %s ESCAPE '\\'
                   OR categoria ILIKE %s ESCAPE '\\'
                   OR aliases ILIKE %s ESCAPE '\\'
                ORDER BY
                    CASE
                        WHEN LOWER(nombre) = LOWER(%s) THEN 0
                        WHEN nombre ILIKE %s ESCAPE '\\' THEN 1
                        ELSE 2
                    END,
                    categoria,
                    nombre
                LIMIT 60
                """,
                (patron, patron, patron, patron, q_limpio, prefijo),
            )
        else:
            cur.execute(
                """
                SELECT id, nombre, dominio, logo, categoria
                FROM entidades
                ORDER BY categoria, nombre
                LIMIT 60
                """
            )
        entidades = [_entidad_publica(f) for f in cur.fetchall()]

    return {"recientes": recientes, "entidades": entidades}


def registrar_entidad(nombre, dominio="", logo="", categoria="", uid=None, origen="api"):
    """Inserta o reutiliza una entidad en PostgreSQL y registra su uso para el usuario."""
    nombre = (nombre or "").strip()[:120]
    if not nombre:
        return None
    dominio = (dominio or "").strip().lower()[:160]
    logo = (logo or "").strip()[:500]
    if dominio:
        logo = _logo_favicon(dominio)
    elif logo and not (logo.startswith("/api/bancos/logo?") or logo.startswith("https://")):
        logo = ""
    categoria_limpia = (categoria or "").strip()[:60] or (dominio or "Entidad personalizada")

    with _conectar() as con, con.cursor() as cur:
        cur.execute(
            """
            SELECT id, nombre, dominio, logo, categoria
            FROM entidades
            WHERE LOWER(nombre) = LOWER(%s)
            LIMIT 1
            """,
            (nombre,),
        )
        fila = cur.fetchone()
        if fila:
            nuevo_dom = fila["dominio"] or dominio
            nuevo_logo = fila["logo"]
            if logo and (not nuevo_logo or "cdn.brandfetch.io" in logo):
                nuevo_logo = logo
            elif not nuevo_logo and nuevo_dom:
                nuevo_logo = _logo_favicon(nuevo_dom)
            nueva_cat = fila["categoria"]
            if nueva_cat in ("", "Entidad", "Entidad personalizada") and categoria_limpia:
                nueva_cat = categoria_limpia
            if nuevo_dom != fila["dominio"] or nuevo_logo != fila["logo"] or nueva_cat != fila["categoria"]:
                cur.execute(
                    """
                    UPDATE entidades
                    SET dominio = %s, logo = %s, categoria = %s
                    WHERE id = %s
                    """,
                    (nuevo_dom, nuevo_logo, nueva_cat, fila["id"]),
                )
            entidad = {
                "id": fila["id"],
                "nombre": fila["nombre"],
                "dominio": nuevo_dom,
                "logo": nuevo_logo,
                "categoria": nueva_cat,
            }
        else:
            cur.execute(
                """
                INSERT INTO entidades (nombre, dominio, logo, categoria, origen)
                VALUES (%s, %s, %s, %s, %s)
                ON CONFLICT (nombre) DO UPDATE
                SET nombre = EXCLUDED.nombre
                RETURNING id, nombre, dominio, logo, categoria
                """,
                (nombre, dominio, logo, categoria_limpia, origen),
            )
            entidad = _entidad_publica(cur.fetchone())

        if uid is not None and entidad.get("id"):
            cur.execute(
                """
                INSERT INTO entidades_recientes (usuario_id, entidad_id, ultimo_uso, veces)
                VALUES (%s, %s, now(), 1)
                ON CONFLICT (usuario_id, entidad_id) DO UPDATE
                SET ultimo_uso = now(), veces = entidades_recientes.veces + 1
                """,
                (uid, entidad["id"]),
            )
        con.commit()
    return entidad


def sincronizar_logos_entidades(solo_faltantes=True):
    """Normaliza en PostgreSQL los logos de entidades para usar el proxy cacheado local."""
    if not activo():
        return 0
    with _conectar() as con, con.cursor() as cur:
        if solo_faltantes:
            cur.execute(
                """
                SELECT id, dominio
                FROM entidades
                WHERE TRIM(dominio) <> ''
                  AND (logo = '' OR logo LIKE '%%cdn.brandfetch.io%%' OR logo LIKE '%%google.com/s2/favicons%%')
                ORDER BY id
                """
            )
        else:
            cur.execute("SELECT id, dominio FROM entidades WHERE TRIM(dominio) <> '' ORDER BY id")
        filas = cur.fetchall()
        for fila in filas:
            cur.execute(
                "UPDATE entidades SET logo = %s WHERE id = %s",
                (_logo_favicon(fila["dominio"]), fila["id"]),
            )
        con.commit()
    return len(filas)


# ---------------------------------------------------------------- gastos


def _categoria_gasto_publica(fila):
    return {
        "id": int(fila["id"]),
        "nombre": fila["nombre"],
        "slot": int(fila["slot"]),
        "icono": fila["icono"],
        "presupuestoMensual": (
            round(float(fila["presupuesto_mensual"]), 2)
            if fila.get("presupuesto_mensual") is not None
            else None
        ),
        "orden": int(fila["orden"]),
        "archivada": bool(fila["archivada"]),
        "numGastos": int(fila.get("num_gastos", 0) or 0),
    }


def _gasto_publico(fila):
    return {
        "id": int(fila["id"]),
        "categoriaId": int(fila["categoria_id"]),
        "fecha": fila["fecha"],
        "importe": round(float(fila["importe"]), 2),
        "nota": fila["nota"] or "",
        "esRecurrente": bool(fila["es_recurrente"]),
        "origenRecurrenteId": (
            int(fila["origen_recurrente_id"])
            if fila.get("origen_recurrente_id") is not None
            else None
        ),
    }


def _listar_categorias_gasto_cur(cur, uid):
    cur.execute(
        """
        SELECT
            c.id, c.nombre, c.slot, c.icono, c.presupuesto_mensual,
            c.orden, c.archivada,
            COUNT(g.id)::int AS num_gastos
        FROM gastos_categorias c
        LEFT JOIN gastos g
            ON g.categoria_id = c.id AND g.usuario_id = c.usuario_id
        WHERE c.usuario_id = %s
        GROUP BY c.id
        ORDER BY c.archivada ASC, c.orden ASC, c.id ASC
        """,
        (uid,),
    )
    return [_categoria_gasto_publica(f) for f in cur.fetchall()]


def asegurar_categorias_gasto_usuario(uid, defaults):
    """Inserta las categorías base si el usuario aún no tiene ninguna y devuelve todas."""
    with _conectar() as con, con.cursor() as cur:
        cur.execute(
            "SELECT COUNT(*)::int AS n FROM gastos_categorias WHERE usuario_id = %s",
            (uid,),
        )
        n = int(cur.fetchone()["n"])
        if n == 0:
            for idx, item in enumerate(defaults):
                cur.execute(
                    """
                    INSERT INTO gastos_categorias
                        (usuario_id, nombre, slot, icono, presupuesto_mensual, orden, archivada)
                    VALUES (%s, %s, %s, %s, NULL, %s, FALSE)
                    """,
                    (uid, item["nombre"], int(item["slot"]), item["icono"], idx),
                )
        cats = _listar_categorias_gasto_cur(cur, uid)
        con.commit()
    return cats


def listar_categorias_gasto(uid):
    with _conectar() as con, con.cursor() as cur:
        return _listar_categorias_gasto_cur(cur, uid)


def contar_categorias_gasto_activas(uid):
    with _conectar() as con, con.cursor() as cur:
        cur.execute(
            """
            SELECT COUNT(*)::int AS n
            FROM gastos_categorias
            WHERE usuario_id = %s AND archivada = FALSE
            """,
            (uid,),
        )
        return int(cur.fetchone()["n"])


def obtener_categoria_gasto(uid, cat_id):
    with _conectar() as con, con.cursor() as cur:
        cur.execute(
            """
            SELECT
                c.id, c.nombre, c.slot, c.icono, c.presupuesto_mensual,
                c.orden, c.archivada,
                COUNT(g.id)::int AS num_gastos
            FROM gastos_categorias c
            LEFT JOIN gastos g
                ON g.categoria_id = c.id AND g.usuario_id = c.usuario_id
            WHERE c.usuario_id = %s AND c.id = %s
            GROUP BY c.id
            """,
            (uid, cat_id),
        )
        fila = cur.fetchone()
        return _categoria_gasto_publica(fila) if fila else None


def crear_categoria_gasto(uid, nombre, slot, icono, presupuesto_mensual=None):
    from . import gastos as mod_gastos

    with _conectar() as con, con.cursor() as cur:
        cur.execute(
            """
            SELECT 1 FROM gastos_categorias
            WHERE usuario_id = %s AND archivada = FALSE AND LOWER(nombre) = LOWER(%s)
            LIMIT 1
            """,
            (uid, nombre),
        )
        if cur.fetchone():
            raise ErrorUsuario([f"Ya tienes una categoría activa llamada «{nombre}»."])

        cur.execute(
            """
            SELECT slot, icono FROM gastos_categorias
            WHERE usuario_id = %s AND archivada = FALSE
            """,
            (uid,),
        )
        activas = cur.fetchall()
        slots_usados = {int(r["slot"]) for r in activas}
        if len(slots_usados) < mod_gastos.MAX_SLOT_GASTO and int(slot) in slots_usados:
            raise ErrorUsuario(["Ese color ya está en uso por otra categoría activa."])
        iconos_usados = {str(r["icono"]) for r in activas}
        if len(iconos_usados) < len(mod_gastos.ICONOS_GASTO_VALIDOS) and icono in iconos_usados:
            raise ErrorUsuario(["Ese icono ya está en uso por otra categoría activa."])

        cur.execute(
            "SELECT COALESCE(MAX(orden), -1)::int + 1 AS sig FROM gastos_categorias WHERE usuario_id = %s",
            (uid,),
        )
        orden = int(cur.fetchone()["sig"])

        cur.execute(
            """
            INSERT INTO gastos_categorias
                (usuario_id, nombre, slot, icono, presupuesto_mensual, orden, archivada)
            VALUES (%s, %s, %s, %s, %s, %s, FALSE)
            RETURNING id, nombre, slot, icono, presupuesto_mensual, orden, archivada
            """,
            (uid, nombre, int(slot), icono, presupuesto_mensual, orden),
        )
        fila = cur.fetchone()
        fila["num_gastos"] = 0
        cats = _listar_categorias_gasto_cur(cur, uid)
        con.commit()
    return _categoria_gasto_publica(fila), cats


def actualizar_categoria_gasto(uid, cat_id, campos):
    from . import gastos as mod_gastos

    with _conectar() as con, con.cursor() as cur:
        cur.execute(
            """
            SELECT id, nombre, slot, icono, presupuesto_mensual, orden, archivada
            FROM gastos_categorias
            WHERE usuario_id = %s AND id = %s
            LIMIT 1
            """,
            (uid, cat_id),
        )
        actual = cur.fetchone()
        if not actual:
            return None, None

        nuevo_nombre = campos.get("nombre", actual["nombre"])
        nuevo_slot = int(campos.get("slot", actual["slot"]))
        nuevo_icono = campos.get("icono", actual["icono"])
        nuevo_presup = (
            campos["presupuestoMensual"]
            if "presupuestoMensual" in campos
            else actual["presupuesto_mensual"]
        )
        nuevo_orden = int(campos.get("orden", actual["orden"]))
        nueva_arch = bool(campos.get("archivada", actual["archivada"]))

        if not nueva_arch:
            cur.execute(
                """
                SELECT 1 FROM gastos_categorias
                WHERE usuario_id = %s AND id <> %s AND archivada = FALSE
                  AND LOWER(nombre) = LOWER(%s)
                LIMIT 1
                """,
                (uid, cat_id, nuevo_nombre),
            )
            if cur.fetchone():
                raise ErrorUsuario([f"Ya tienes otra categoría activa llamada «{nuevo_nombre}»."])

        if not nueva_arch and not actual["archivada"]:
            cambio_slot = "slot" in campos and nuevo_slot != int(actual["slot"])
            cambio_icono = "icono" in campos and nuevo_icono != actual["icono"]
            if cambio_slot or cambio_icono:
                cur.execute(
                    """
                    SELECT slot, icono FROM gastos_categorias
                    WHERE usuario_id = %s AND id <> %s AND archivada = FALSE
                    """,
                    (uid, cat_id),
                )
                otras = cur.fetchall()
                if cambio_slot:
                    slots_usados = {int(r["slot"]) for r in otras}
                    if len(slots_usados) < mod_gastos.MAX_SLOT_GASTO and nuevo_slot in slots_usados:
                        raise ErrorUsuario(["Ese color ya está en uso por otra categoría activa."])
                if cambio_icono:
                    iconos_usados = {str(r["icono"]) for r in otras}
                    if len(iconos_usados) < len(mod_gastos.ICONOS_GASTO_VALIDOS) and nuevo_icono in iconos_usados:
                        raise ErrorUsuario(["Ese icono ya está en uso por otra categoría activa."])

        cur.execute(
            """
            UPDATE gastos_categorias
            SET nombre = %s, slot = %s, icono = %s, presupuesto_mensual = %s,
                orden = %s, archivada = %s
            WHERE usuario_id = %s AND id = %s
            """,
            (nuevo_nombre, nuevo_slot, nuevo_icono, nuevo_presup, nuevo_orden, nueva_arch, uid, cat_id),
        )
        cats = _listar_categorias_gasto_cur(cur, uid)
        con.commit()
    cat = next((c for c in cats if c["id"] == int(cat_id)), None)
    return cat, cats


def reordenar_categorias_gasto(uid, orden_ids):
    with _conectar() as con, con.cursor() as cur:
        cur.execute(
            """
            SELECT id FROM gastos_categorias
            WHERE usuario_id = %s
            ORDER BY archivada ASC, orden ASC, id ASC
            """,
            (uid,),
        )
        existentes = [int(r["id"]) for r in cur.fetchall()]
        existentes_set = set(existentes)
        for cid in orden_ids:
            if int(cid) not in existentes_set:
                raise ErrorUsuario(["Alguna categoría indicada no existe."], codigo="NO_ENCONTRADO")
        en_orden = {int(cid) for cid in orden_ids}
        lista_final = [int(cid) for cid in orden_ids] + [cid for cid in existentes if cid not in en_orden]
        for idx, cid in enumerate(lista_final):
            cur.execute(
                """
                UPDATE gastos_categorias
                SET orden = %s
                WHERE usuario_id = %s AND id = %s
                """,
                (idx, uid, cid),
            )
        cats = _listar_categorias_gasto_cur(cur, uid)
        con.commit()
    return cats


def eliminar_categoria_gasto(uid, cat_id, reasignar_a=None):
    with _conectar() as con, con.cursor() as cur:
        cur.execute(
            "SELECT id, nombre FROM gastos_categorias WHERE usuario_id = %s AND id = %s LIMIT 1",
            (uid, cat_id),
        )
        cat = cur.fetchone()
        if not cat:
            return False, None

        cur.execute(
            "SELECT COUNT(*)::int AS n FROM gastos WHERE usuario_id = %s AND categoria_id = %s",
            (uid, cat_id),
        )
        num_gastos = int(cur.fetchone()["n"])

        if num_gastos > 0:
            if reasignar_a is None:
                raise ErrorUsuario(
                    [f"La categoría «{cat['nombre']}» tiene {num_gastos} gasto(s). Elige otra categoría para reasignarlos o archívala."]
                )
            if int(reasignar_a) == int(cat_id):
                raise ErrorUsuario(["Elige una categoría diferente para reasignar los gastos."])
            cur.execute(
                """
                SELECT id, archivada FROM gastos_categorias
                WHERE usuario_id = %s AND id = %s
                LIMIT 1
                """,
                (uid, int(reasignar_a)),
            )
            destino = cur.fetchone()
            if not destino:
                raise ErrorUsuario(["La categoría de destino no existe."], codigo="NO_ENCONTRADO")
            if destino["archivada"]:
                raise ErrorUsuario(["La categoría de destino está archivada."])
            cur.execute(
                """
                UPDATE gastos
                SET categoria_id = %s, actualizado = now()
                WHERE usuario_id = %s AND categoria_id = %s
                """,
                (int(reasignar_a), uid, cat_id),
            )

        cur.execute(
            "DELETE FROM gastos_categorias WHERE usuario_id = %s AND id = %s",
            (uid, cat_id),
        )
        cats = _listar_categorias_gasto_cur(cur, uid)
        con.commit()
    return True, cats


def listar_gastos_usuario(uid):
    with _conectar() as con, con.cursor() as cur:
        cur.execute(
            """
            SELECT id, categoria_id, fecha, importe, nota, es_recurrente, origen_recurrente_id
            FROM gastos
            WHERE usuario_id = %s
            ORDER BY fecha DESC, id DESC
            """,
            (uid,),
        )
        return [_gasto_publico(f) for f in cur.fetchall()]


def crear_gasto(uid, categoria_id, fecha, importe, nota, es_recurrente, origen_recurrente_id=None):
    with _conectar() as con, con.cursor() as cur:
        cur.execute(
            "SELECT id, archivada FROM gastos_categorias WHERE usuario_id = %s AND id = %s LIMIT 1",
            (uid, int(categoria_id)),
        )
        cat = cur.fetchone()
        if not cat:
            raise ErrorUsuario(["La categoría seleccionada no existe."], codigo="NO_ENCONTRADO")
        if cat["archivada"]:
            raise ErrorUsuario(["No puedes añadir gastos a una categoría archivada."])

        cur.execute(
            """
            INSERT INTO gastos
                (usuario_id, categoria_id, fecha, importe, nota, es_recurrente, origen_recurrente_id)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            RETURNING id, categoria_id, fecha, importe, nota, es_recurrente, origen_recurrente_id
            """,
            (uid, int(categoria_id), fecha, float(importe), nota, bool(es_recurrente), origen_recurrente_id),
        )
        fila = cur.fetchone()
        con.commit()
    return _gasto_publico(fila)


def actualizar_gasto(uid, gasto_id, categoria_id, fecha, importe, nota, es_recurrente):
    with _conectar() as con, con.cursor() as cur:
        cur.execute(
            "SELECT id, categoria_id FROM gastos WHERE usuario_id = %s AND id = %s LIMIT 1",
            (uid, int(gasto_id)),
        )
        actual = cur.fetchone()
        if not actual:
            return None

        cur.execute(
            "SELECT id, archivada FROM gastos_categorias WHERE usuario_id = %s AND id = %s LIMIT 1",
            (uid, int(categoria_id)),
        )
        cat = cur.fetchone()
        if not cat:
            raise ErrorUsuario(["La categoría seleccionada no existe."], codigo="NO_ENCONTRADO")
        if cat["archivada"] and int(cat["id"]) != int(actual["categoria_id"]):
            raise ErrorUsuario(["No puedes mover un gasto a una categoría archivada."])

        cur.execute(
            """
            UPDATE gastos
            SET categoria_id = %s, fecha = %s, importe = %s, nota = %s,
                es_recurrente = %s, actualizado = now()
            WHERE usuario_id = %s AND id = %s
            RETURNING id, categoria_id, fecha, importe, nota, es_recurrente, origen_recurrente_id
            """,
            (int(categoria_id), fecha, float(importe), nota, bool(es_recurrente), uid, int(gasto_id)),
        )
        fila = cur.fetchone()
        con.commit()
    return _gasto_publico(fila) if fila else None


def eliminar_gasto(uid, gasto_id):
    with _conectar() as con, con.cursor() as cur:
        cur.execute(
            "DELETE FROM gastos WHERE usuario_id = %s AND id = %s RETURNING id, fecha, origen_recurrente_id",
            (uid, int(gasto_id)),
        )
        fila = cur.fetchone()
        if fila and fila.get("origen_recurrente_id") is not None:
            mes_fila = str(fila.get("fecha") or "")[:7]
            if len(mes_fila) == 7 and mes_fila[4] == "-" and mes_fila[:4].isdigit() and mes_fila[5:7].isdigit():
                cur.execute(
                    """
                    INSERT INTO gastos_recurrentes_omitidos (usuario_id, mes, origen_recurrente_id)
                    VALUES (%s, %s, %s)
                    ON CONFLICT DO NOTHING
                    """,
                    (uid, mes_fila, int(fila["origen_recurrente_id"])),
                )
        con.commit()
    return fila is not None


def listar_omitidos_recurrentes(uid):
    with _conectar() as con, con.cursor() as cur:
        cur.execute(
            "SELECT mes, origen_recurrente_id FROM gastos_recurrentes_omitidos WHERE usuario_id = %s",
            (uid,),
        )
        filas = cur.fetchall()
    return {(str(r["mes"]), int(r["origen_recurrente_id"])) for r in filas}


def copiar_gastos_recurrentes(uid, mes_origen, mes_destino, resolver_fecha_fn):
    with _conectar() as con, con.cursor() as cur:
        cur.execute(
            """
            SELECT id, categoria_id, fecha, importe, nota
            FROM gastos
            WHERE usuario_id = %s AND es_recurrente = TRUE AND fecha LIKE %s
            ORDER BY fecha ASC, id ASC
            """,
            (uid, f"{mes_origen}-%"),
        )
        origenes = cur.fetchall()

        cur.execute(
            """
            SELECT origen_recurrente_id
            FROM gastos
            WHERE usuario_id = %s AND fecha LIKE %s AND origen_recurrente_id IS NOT NULL
            """,
            (uid, f"{mes_destino}-%"),
        )
        ya_clonados = {int(r["origen_recurrente_id"]) for r in cur.fetchall()}

        cur.execute(
            """
            SELECT origen_recurrente_id
            FROM gastos_recurrentes_omitidos
            WHERE usuario_id = %s AND mes = %s
            """,
            (uid, mes_destino),
        )
        ya_clonados |= {int(r["origen_recurrente_id"]) for r in cur.fetchall()}

        cur.execute(
            """
            SELECT categoria_id, importe, nota
            FROM gastos
            WHERE usuario_id = %s AND es_recurrente = TRUE
              AND origen_recurrente_id IS NULL AND fecha LIKE %s
            """,
            (uid, f"{mes_destino}-%"),
        )
        manuales_dest = {}
        for r in cur.fetchall():
            firma = (int(r["categoria_id"]), round(float(r["importe"]), 2), (r["nota"] or "").strip().lower())
            manuales_dest[firma] = manuales_dest.get(firma, 0) + 1

        creados = 0
        omitidos = 0
        for orig in origenes:
            orig_id = int(orig["id"])
            if orig_id in ya_clonados:
                omitidos += 1
                continue
            firma = (int(orig["categoria_id"]), round(float(orig["importe"]), 2), (orig["nota"] or "").strip().lower())
            if manuales_dest.get(firma, 0) > 0:
                manuales_dest[firma] -= 1
                omitidos += 1
                continue
            nueva_fecha = resolver_fecha_fn(orig["fecha"], mes_destino)
            cur.execute(
                """
                INSERT INTO gastos
                    (usuario_id, categoria_id, fecha, importe, nota, es_recurrente, origen_recurrente_id)
                VALUES (%s, %s, %s, %s, %s, TRUE, %s)
                """,
                (uid, int(orig["categoria_id"]), nueva_fecha, float(orig["importe"]), orig["nota"] or "", orig_id),
            )
            creados += 1
        con.commit()
    return creados, omitidos
