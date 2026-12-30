# -*- coding: utf-8 -*-
"""
gastos.py  ·  Validación, cálculos y almacenamiento local para Mis gastos
=========================================================================
Módulo de dominio compartido entre PostgreSQL y el modo local JSON.
"""

import calendar
import csv
import datetime as dt
import io
import json
import math
import os
import re

from . import almacen, db

MAX_SLOT_GASTO = 24

ICONOS_GASTO_VALIDOS = (
    "home",
    "cart",
    "utensils",
    "car",
    "heart",
    "tv",
    "receipt",
    "tag",
    "repeat",
    "coffee",
    "beer",
    "pizza",
    "shirt",
    "shopping-bag",
    "plane",
    "train",
    "fuel",
    "bike",
    "dumbbell",
    "pill",
    "paw",
    "graduation-cap",
    "book",
    "music",
    "gamepad",
    "film",
    "gift",
    "smartphone",
    "wifi",
    "zap",
    "droplet",
    "wrench",
    "briefcase",
    "baby",
    "scissors",
    "piggy-bank",
)

CATEGORIAS_DEFECTO = (
    {"nombre": "Vivienda", "slot": 1, "icono": "home"},
    {"nombre": "Supermercado", "slot": 5, "icono": "cart"},
    {"nombre": "Ocio", "slot": 4, "icono": "utensils"},
    {"nombre": "Transporte", "slot": 2, "icono": "car"},
    {"nombre": "Salud", "slot": 10, "icono": "heart"},
    {"nombre": "Suscripciones", "slot": 6, "icono": "tv"},
    {"nombre": "Otros", "slot": 7, "icono": "tag"},
)

MAX_IMPORTE = 1_000_000.0
MAX_NOMBRE_CAT = 40
MAX_NOTA = 160
RE_MES = re.compile(r"^(\d{4})-(\d{2})$")


def mes_de_fecha(d=None):
    base = d or dt.date.today()
    return f"{base.year:04d}-{base.month:02d}"


def normalizar_mes(valor, defecto_hoy=True):
    """Valida YYYY-MM (1950..2150, 01..12). Devuelve string o None."""
    if valor is None or (isinstance(valor, str) and not valor.strip()):
        return mes_de_fecha() if defecto_hoy else None
    s = str(valor).strip()
    m = RE_MES.fullmatch(s)
    if not m:
        return None
    anio, mes = int(m.group(1)), int(m.group(2))
    if anio < 1950 or anio > 2150 or mes < 1 or mes > 12:
        return None
    return f"{anio:04d}-{mes:02d}"


def desplazar_mes(ym, delta):
    m = RE_MES.fullmatch(str(ym or ""))
    if not m:
        return mes_de_fecha()
    anio, mes = int(m.group(1)), int(m.group(2))
    total = anio * 12 + (mes - 1) + int(delta)
    nuevo_anio, nuevo_mes_0 = divmod(total, 12)
    return f"{nuevo_anio:04d}-{nuevo_mes_0 + 1:02d}"


def mes_anterior(ym):
    return desplazar_mes(ym, -1)


def clonar_fecha_mes(fecha_iso, mes_destino):
    """Ajusta el día al último día válido del mes destino (ej. 31 ene → 28/29 feb)."""
    m = RE_MES.fullmatch(str(mes_destino or ""))
    if not m:
        raise db.ErrorUsuario(["El mes de destino no es válido."])
    anio, mes = int(m.group(1)), int(m.group(2))
    ultimo_dia = calendar.monthrange(anio, mes)[1]
    try:
        dia_orig = int(str(fecha_iso)[8:10])
    except (ValueError, IndexError):
        dia_orig = 1
    dia = min(max(1, dia_orig), ultimo_dia)
    return f"{anio:04d}-{mes:02d}-{dia:02d}"


def _entero_positivo(valor, etiqueta, errores):
    if isinstance(valor, bool) or valor is None or valor == "":
        errores.append(f"Falta {etiqueta}.")
        return None
    try:
        n = int(valor)
    except (TypeError, ValueError):
        errores.append(f"{etiqueta.capitalize()} no es válido.")
        return None
    if str(valor).strip() != str(n) and not isinstance(valor, int):
        errores.append(f"{etiqueta.capitalize()} no es válido.")
        return None
    if n <= 0:
        errores.append(f"{etiqueta.capitalize()} no es válido.")
        return None
    return n


def validar_importe(valor, etiqueta, errores, obligatorio=True, permitir_cero=False):
    if valor is None or (isinstance(valor, str) and not valor.strip()):
        if obligatorio:
            errores.append(f"Falta {etiqueta}.")
        return None
    if isinstance(valor, bool):
        errores.append(f"{etiqueta.capitalize()} no es un número válido.")
        return None
    if isinstance(valor, (int, float)):
        x = float(valor)
    else:
        tmp_err = []
        x = almacen.numero(valor, etiqueta, tmp_err, obligatorio=obligatorio)
        if tmp_err:
            errores.extend(tmp_err)
            return None
    if x is None or not math.isfinite(x):
        errores.append(f"{etiqueta.capitalize()} no es un número válido.")
        return None
    if permitir_cero:
        if x < 0:
            errores.append(f"{etiqueta.capitalize()} no puede ser negativo.")
            return None
    else:
        if x <= 0:
            errores.append(f"{etiqueta.capitalize()} tiene que ser mayor que 0.")
            return None
    if x > MAX_IMPORTE:
        errores.append(f"{etiqueta.capitalize()} no puede superar {int(MAX_IMPORTE):,} €.".replace(",", "."))
        return None
    return round(x, 2)


def validar_categoria(datos):
    """Valida el alta/edición de una categoría de gasto."""
    errores = []
    nombre = almacen.texto(datos.get("nombre"), MAX_NOMBRE_CAT + 10)
    if not nombre:
        errores.append("Ponle un nombre a la categoría.")
    elif len(nombre) > MAX_NOMBRE_CAT:
        errores.append(f"El nombre no puede superar {MAX_NOMBRE_CAT} caracteres.")

    slot_raw = datos.get("slot", 1)
    slot = None
    if isinstance(slot_raw, bool):
        errores.append("El color seleccionado no es válido.")
    else:
        try:
            s_int = int(slot_raw)
            if 1 <= s_int <= MAX_SLOT_GASTO and (isinstance(slot_raw, int) or str(slot_raw).strip() == str(s_int)):
                slot = s_int
            else:
                errores.append(f"El color debe estar entre 1 y {MAX_SLOT_GASTO}.")
        except (TypeError, ValueError):
            errores.append("El color seleccionado no es válido.")

    icono = str(datos.get("icono") or "tag").strip().lower()
    if icono not in ICONOS_GASTO_VALIDOS:
        errores.append("El icono seleccionado no es válido.")

    presupuesto = None
    if "presupuestoMensual" in datos:
        raw_p = datos.get("presupuestoMensual")
        if raw_p is not None and not (isinstance(raw_p, str) and not raw_p.strip()):
            presupuesto = validar_importe(
                raw_p, "el presupuesto mensual", errores, obligatorio=False, permitir_cero=True
            )
            if presupuesto == 0:
                presupuesto = None

    archivada = bool(datos.get("archivada", False))
    orden = None
    if "orden" in datos and datos.get("orden") is not None:
        if isinstance(datos.get("orden"), bool):
            errores.append("El orden no es válido.")
        else:
            try:
                orden = max(0, min(9999, int(datos.get("orden"))))
            except (TypeError, ValueError):
                errores.append("El orden no es válido.")

    limpio = {
        "nombre": nombre,
        "slot": slot if slot is not None else 1,
        "icono": icono,
        "presupuestoMensual": presupuesto,
        "archivada": archivada,
    }
    if orden is not None:
        limpio["orden"] = orden
    if "presupuestoMensual" not in datos:
        limpio.pop("presupuestoMensual", None)
    return limpio, errores


def validar_gasto(datos):
    """Valida el alta o edición de un gasto."""
    errores = []
    cat_id = _entero_positivo(datos.get("categoriaId"), "la categoría", errores)
    importe = validar_importe(datos.get("importe"), "el importe", errores, obligatorio=True, permitir_cero=False)

    fecha_raw = datos.get("fecha")
    if fecha_raw is None or (isinstance(fecha_raw, str) and not fecha_raw.strip()):
        fecha_iso = dt.date.today().isoformat()
    else:
        fecha_iso = almacen.fecha_flexible(
            fecha_raw, errores, etiqueta="la fecha", obligatorio=True, permitir_futura=True
        )
        if fecha_iso and int(fecha_iso[:4]) > dt.date.today().year + 1:
            errores.append("La fecha no puede ser posterior al próximo año.")

    nota_raw = "" if datos.get("nota") is None else str(datos.get("nota")).strip()
    if len(nota_raw) > MAX_NOTA:
        errores.append(f"La nota no puede superar {MAX_NOTA} caracteres.")

    rec_raw = datos.get("esRecurrente", False)
    if not isinstance(rec_raw, bool):
        errores.append("El campo de gasto fijo no es válido.")
        es_rec = False
    else:
        es_rec = rec_raw

    return {
        "categoriaId": cat_id,
        "fecha": fecha_iso,
        "importe": importe,
        "nota": nota_raw[:MAX_NOTA],
        "esRecurrente": es_rec,
    }, errores


def _r2(val):
    return round(float(val), 2)


def calcular_media_real_3m(gastos, hoy=None):
    """
    Calcula la media mensual real usando hasta los últimos 3 meses con gasto > 0.
    Prioriza meses cerrados anteriores al mes actual; si faltan, completa con el mes actual.
    """
    hoy = hoy or dt.date.today()
    mes_hoy = mes_de_fecha(hoy)
    totales = {}
    for g in gastos:
        ym = str(g.get("fecha") or "")[:7]
        if not RE_MES.fullmatch(ym):
            continue
        imp = float(g.get("importe") or 0.0)
        if imp > 0:
            totales[ym] = totales.get(ym, 0.0) + imp

    cerrados = sorted(m for m in totales if m < mes_hoy)
    seleccion = cerrados[-3:]
    if len(seleccion) < 3 and mes_hoy in totales:
        seleccion = (cerrados[-(3 - 1):] + [mes_hoy]) if cerrados else [mes_hoy]

    if not seleccion:
        return {"media": None, "mesesUsados": 0, "meses": []}

    suma = sum(totales[m] for m in seleccion)
    return {
        "media": _r2(suma / len(seleccion)),
        "mesesUsados": len(seleccion),
        "meses": seleccion,
    }


def calcular_evolucion_mensual(gastos, mes_ref, num_meses=12):
    meses = [desplazar_mes(mes_ref, -i) for i in range(num_meses - 1, -1, -1)]
    mapa = {m: {"mes": m, "total": 0.0, "fijos": 0.0, "variables": 0.0} for m in meses}
    for g in gastos:
        ym = str(g.get("fecha") or "")[:7]
        if ym not in mapa:
            continue
        imp = float(g.get("importe") or 0.0)
        mapa[ym]["total"] += imp
        if g.get("esRecurrente"):
            mapa[ym]["fijos"] += imp
        else:
            mapa[ym]["variables"] += imp
    return [
        {
            "mes": m,
            "total": _r2(mapa[m]["total"]),
            "fijos": _r2(mapa[m]["fijos"]),
            "variables": _r2(mapa[m]["variables"]),
        }
        for m in meses
    ]


def construir_payload_mes(gastos_todos, categorias, mes, hoy=None):
    hoy = hoy or dt.date.today()
    mes_hoy = mes_de_fecha(hoy)
    mes = normalizar_mes(mes, defecto_hoy=True) or mes_hoy

    meses_set = {mes_hoy, mes}
    for g in gastos_todos:
        ym = str(g.get("fecha") or "")[:7]
        if RE_MES.fullmatch(ym):
            meses_set.add(ym)
    meses_disponibles = sorted(meses_set)

    cats_map = {int(c["id"]): c for c in categorias}
    gastos_mes = [g for g in gastos_todos if str(g.get("fecha") or "")[:7] == mes]
    gastos_mes.sort(key=lambda x: (x.get("fecha") or "", int(x.get("id") or 0)), reverse=True)

    mes_ant = mes_anterior(mes)
    gastos_ant = [g for g in gastos_todos if str(g.get("fecha") or "")[:7] == mes_ant]

    total = sum(float(g.get("importe") or 0.0) for g in gastos_mes)
    total_ant = sum(float(g.get("importe") or 0.0) for g in gastos_ant)
    total_fijos = sum(float(g.get("importe") or 0.0) for g in gastos_mes if g.get("esRecurrente"))
    total_vars = max(0.0, total - total_fijos)
    pct_fijos = (total_fijos / total) if total > 0 else 0.0
    var_abs = total - total_ant
    var_pct = ((total - total_ant) / total_ant) if total_ant > 0 else None

    anio_m, num_m = int(mes[:4]), int(mes[5:7])
    dias_mes = calendar.monthrange(anio_m, num_m)[1]
    if mes == mes_hoy:
        divisor_dias = max(1, hoy.day)
    elif mes < mes_hoy:
        divisor_dias = dias_mes
    else:
        divisor_dias = 0
    media_diaria = (total / divisor_dias) if (divisor_dias > 0 and total > 0) else 0.0

    agrupado = {}
    for g in gastos_mes:
        cid = int(g["categoriaId"])
        imp = float(g.get("importe") or 0.0)
        entry = agrupado.setdefault(cid, {"total": 0.0, "numGastos": 0})
        entry["total"] += imp
        entry["numGastos"] += 1

    # Incluir también categorías con gasto > 0 y categorías activas con presupuesto
    cat_ids_mostrar = set(agrupado.keys())
    for c in categorias:
        if not c.get("archivada") and c.get("presupuestoMensual"):
            cat_ids_mostrar.add(int(c["id"]))

    por_categoria = []
    for cid in cat_ids_mostrar:
        cat = cats_map.get(cid)
        if not cat:
            continue
        info = agrupado.get(cid, {"total": 0.0, "numGastos": 0})
        tot_cat = _r2(info["total"])
        presup = cat.get("presupuestoMensual")
        progreso = (tot_cat / float(presup)) if (presup is not None and float(presup) > 0) else None
        por_categoria.append({
            "categoriaId": cid,
            "nombre": cat["nombre"],
            "slot": int(cat["slot"]),
            "icono": cat["icono"],
            "archivada": bool(cat.get("archivada")),
            "total": tot_cat,
            "numGastos": int(info["numGastos"]),
            "pesoPct": round(tot_cat / total, 4) if total > 0 else 0.0,
            "presupuestoMensual": round(float(presup), 2) if presup is not None else None,
            "progresoPresupuesto": round(progreso, 4) if progreso is not None else None,
            "superado": bool(progreso is not None and progreso > 1.0 + 1e-9),
        })
    por_categoria.sort(key=lambda x: (-x["total"], x["nombre"].lower()))

    recurrentes_ant = sum(1 for g in gastos_ant if g.get("esRecurrente"))
    mes_evo_ref = max(mes, mes_hoy) if mes < mes_hoy else mes

    return {
        "mes": mes,
        "mesesDisponibles": meses_disponibles,
        "categorias": categorias,
        "gastos": gastos_mes,
        "resumen": {
            "mes": mes,
            "total": _r2(total),
            "totalAnterior": _r2(total_ant),
            "variacionAbs": _r2(var_abs),
            "variacionPct": round(var_pct, 4) if var_pct is not None else None,
            "totalFijos": _r2(total_fijos),
            "totalVariables": _r2(total_vars),
            "pctFijos": round(pct_fijos, 4),
            "numGastos": len(gastos_mes),
            "mediaDiaria": _r2(media_diaria),
            "recurrentesMesAnterior": recurrentes_ant,
            "porCategoria": por_categoria,
        },
        "evolucionMensual": calcular_evolucion_mensual(gastos_todos, mes_evo_ref, num_meses=12),
        "mediaReal3m": calcular_media_real_3m(gastos_todos, hoy=hoy),
    }


def _firma_recurrente(g):
    return (
        int(g["categoriaId"]),
        round(float(g.get("importe") or 0.0), 2),
        (g.get("nota") or "").strip().lower(),
    )


def sincronizar_recurrentes_hasta(store, mes_objetivo, hoy=None):
    """Materializa gastos fijos mes a mes hasta min(mes_objetivo, mes_hoy) sin duplicar ni resucitar omitidos."""
    mes_hoy = mes_de_fecha(hoy)
    mes_limite = min(mes_objetivo, mes_hoy)
    if mes_objetivo > mes_hoy:
        return 0

    todos = store.listar_gastos()
    omitidos = store.listar_omitidos_recurrentes()
    meses_rec = sorted(
        {
            str(g.get("fecha") or "")[:7]
            for g in todos
            if g.get("esRecurrente")
            and RE_MES.fullmatch(str(g.get("fecha") or "")[:7])
            and str(g.get("fecha") or "")[:7] < mes_limite
        }
    )
    if not meses_rec:
        return 0

    mes_inicio = max(meses_rec[0], desplazar_mes(mes_limite, -12))
    creados_objetivo = 0
    cur_mes = mes_inicio
    while cur_mes < mes_limite:
        sig_mes = desplazar_mes(cur_mes, 1)
        origenes = [
            g for g in todos
            if g.get("esRecurrente") and str(g.get("fecha") or "").startswith(f"{cur_mes}-")
        ]
        if origenes:
            ya_clonados = {
                int(g["origenRecurrenteId"])
                for g in todos
                if g.get("origenRecurrenteId") is not None
                and str(g.get("fecha") or "").startswith(f"{sig_mes}-")
            }
            omitidos_mes = {oid for m, oid in omitidos if m == sig_mes}
            bloqueados = ya_clonados | omitidos_mes

            manuales_dest = {}
            for g in todos:
                if (
                    g.get("esRecurrente")
                    and g.get("origenRecurrenteId") is None
                    and str(g.get("fecha") or "").startswith(f"{sig_mes}-")
                ):
                    firma = _firma_recurrente(g)
                    manuales_dest[firma] = manuales_dest.get(firma, 0) + 1

            falta_alguno = False
            for orig in origenes:
                orig_id = int(orig["id"])
                if orig_id in bloqueados:
                    continue
                firma = _firma_recurrente(orig)
                if manuales_dest.get(firma, 0) > 0:
                    manuales_dest[firma] -= 1
                    continue
                falta_alguno = True
                break

            if falta_alguno:
                creados, _ = store.copiar_recurrentes(cur_mes, sig_mes)
                if creados > 0:
                    todos = store.listar_gastos()
                    if sig_mes == mes_objetivo:
                        creados_objetivo += creados
        cur_mes = sig_mes

    return creados_objetivo


def _csv_celda_segura(valor):
    """Neutraliza inyección de fórmulas en Excel/Calc."""
    s = "" if valor is None else str(valor)
    if s and s[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + s
    return s


def generar_csv_gastos(gastos, categorias_map):
    buf = io.StringIO()
    writer = csv.writer(buf, delimiter=";", quoting=csv.QUOTE_MINIMAL)
    writer.writerow(["Fecha", "Categoría", "Importe", "Fijo", "Nota"])
    ordenados = sorted(gastos, key=lambda x: (x.get("fecha") or "", int(x.get("id") or 0)))
    for g in ordenados:
        cat = categorias_map.get(int(g["categoriaId"]), {})
        importe_txt = f"{float(g.get('importe') or 0.0):.2f}".replace(".", ",")
        writer.writerow([
            _csv_celda_segura(g.get("fecha") or ""),
            _csv_celda_segura(cat.get("nombre") or "Otros"),
            importe_txt,
            "Sí" if g.get("esRecurrente") else "No",
            _csv_celda_segura(g.get("nota") or ""),
        ])
    return "\ufeff" + buf.getvalue()


# ---------------------------------------------------------------- almacén local JSON (sin BD)


def _ruta_local(datos_base):
    return os.path.join(datos_base, "gastos.json")


def _estado_local_vacio():
    cats = []
    for idx, item in enumerate(CATEGORIAS_DEFECTO):
        cats.append({
            "id": idx + 1,
            "nombre": item["nombre"],
            "slot": item["slot"],
            "icono": item["icono"],
            "presupuestoMensual": None,
            "orden": idx,
            "archivada": False,
        })
    return {
        "nextCatId": len(cats) + 1,
        "nextGastoId": 1,
        "categorias": cats,
        "gastos": [],
    }


def _cargar_local(datos_base):
    ruta = _ruta_local(datos_base)
    if os.path.exists(ruta):
        try:
            with open(ruta, "r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, dict) and isinstance(data.get("categorias"), list) and isinstance(data.get("gastos"), list):
                return data
        except (OSError, ValueError):
            pass
    estado = _estado_local_vacio()
    _guardar_local(datos_base, estado)
    return estado


def _guardar_local(datos_base, estado):
    os.makedirs(datos_base, exist_ok=True)
    ruta = _ruta_local(datos_base)
    tmp = ruta + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(estado, f, ensure_ascii=False, indent=1)
    os.replace(tmp, ruta)


def _categorias_local_con_conteo(estado):
    conteos = {}
    for g in estado["gastos"]:
        cid = int(g["categoriaId"])
        conteos[cid] = conteos.get(cid, 0) + 1
    cats = [
        {
            "id": int(c["id"]),
            "nombre": c["nombre"],
            "slot": int(c["slot"]),
            "icono": c["icono"],
            "presupuestoMensual": (
                round(float(c["presupuestoMensual"]), 2)
                if c.get("presupuestoMensual") is not None
                else None
            ),
            "orden": int(c.get("orden", 0)),
            "archivada": bool(c.get("archivada", False)),
            "numGastos": conteos.get(int(c["id"]), 0),
        }
        for c in estado["categorias"]
    ]
    cats.sort(key=lambda x: (x["archivada"], x["orden"], x["id"]))
    return cats


class StoreGastosLocal:
    """Implementación con la misma interfaz que PostgreSQL sobre gastos.json."""

    def __init__(self, datos_base):
        self.datos_base = datos_base

    def asegurar_categorias(self):
        est = _cargar_local(self.datos_base)
        if not est["categorias"]:
            est = _estado_local_vacio()
            _guardar_local(self.datos_base, est)
        return _categorias_local_con_conteo(est)

    def listar_categorias(self):
        return self.asegurar_categorias()

    def contar_categorias_activas(self):
        cats = self.asegurar_categorias()
        return sum(1 for c in cats if not c["archivada"])

    def crear_categoria(self, nombre, slot, icono, presupuesto_mensual=None):
        est = _cargar_local(self.datos_base)
        activas = [c for c in est["categorias"] if not c.get("archivada")]
        if any(c["nombre"].lower() == nombre.lower() for c in activas):
            raise db.ErrorUsuario([f"Ya tienes una categoría activa llamada «{nombre}»."])
        slots_usados = {int(c["slot"]) for c in activas}
        if len(slots_usados) < MAX_SLOT_GASTO and int(slot) in slots_usados:
            raise db.ErrorUsuario(["Ese color ya está en uso por otra categoría activa."])
        iconos_usados = {str(c["icono"]) for c in activas}
        if len(iconos_usados) < len(ICONOS_GASTO_VALIDOS) and icono in iconos_usados:
            raise db.ErrorUsuario(["Ese icono ya está en uso por otra categoría activa."])
        cid = int(est.get("nextCatId", 1))
        orden = max((int(c.get("orden", 0)) for c in est["categorias"]), default=-1) + 1
        est["categorias"].append({
            "id": cid,
            "nombre": nombre,
            "slot": int(slot),
            "icono": icono,
            "presupuestoMensual": presupuesto_mensual,
            "orden": orden,
            "archivada": False,
        })
        est["nextCatId"] = cid + 1
        _guardar_local(self.datos_base, est)
        cats = _categorias_local_con_conteo(est)
        return next(c for c in cats if c["id"] == cid), cats

    def obtener_categoria(self, cat_id):
        return next((c for c in self.asegurar_categorias() if c["id"] == int(cat_id)), None)

    def actualizar_categoria(self, cat_id, campos):
        est = _cargar_local(self.datos_base)
        obj = next((c for c in est["categorias"] if int(c["id"]) == int(cat_id)), None)
        if not obj:
            return None, None
        nuevo_nombre = campos.get("nombre", obj["nombre"])
        nueva_arch = bool(campos.get("archivada", obj.get("archivada", False)))
        otras_activas = [
            c for c in est["categorias"]
            if int(c["id"]) != int(cat_id) and not c.get("archivada")
        ]
        if not nueva_arch and any(c["nombre"].lower() == nuevo_nombre.lower() for c in otras_activas):
            raise db.ErrorUsuario([f"Ya tienes otra categoría activa llamada «{nuevo_nombre}»."])
        if not nueva_arch and not obj.get("archivada", False):
            if "slot" in campos and int(campos["slot"]) != int(obj["slot"]):
                slots_usados = {int(c["slot"]) for c in otras_activas}
                if len(slots_usados) < MAX_SLOT_GASTO and int(campos["slot"]) in slots_usados:
                    raise db.ErrorUsuario(["Ese color ya está en uso por otra categoría activa."])
            if "icono" in campos and campos["icono"] != obj["icono"]:
                iconos_usados = {str(c["icono"]) for c in otras_activas}
                if len(iconos_usados) < len(ICONOS_GASTO_VALIDOS) and campos["icono"] in iconos_usados:
                    raise db.ErrorUsuario(["Ese icono ya está en uso por otra categoría activa."])
        obj["nombre"] = nuevo_nombre
        if "slot" in campos:
            obj["slot"] = int(campos["slot"])
        if "icono" in campos:
            obj["icono"] = campos["icono"]
        if "presupuestoMensual" in campos:
            obj["presupuestoMensual"] = campos["presupuestoMensual"]
        if "orden" in campos:
            obj["orden"] = int(campos["orden"])
        obj["archivada"] = nueva_arch
        _guardar_local(self.datos_base, est)
        cats = _categorias_local_con_conteo(est)
        return next(c for c in cats if c["id"] == int(cat_id)), cats

    def reordenar_categorias(self, orden_ids):
        est = _cargar_local(self.datos_base)
        por_id = {int(c["id"]): c for c in est["categorias"]}
        for cid in orden_ids:
            if int(cid) not in por_id:
                raise db.ErrorUsuario(["Alguna categoría indicada no existe."], codigo="NO_ENCONTRADO")
        existentes = sorted(
            est["categorias"],
            key=lambda x: (bool(x.get("archivada", False)), int(x.get("orden", 0)), int(x["id"])),
        )
        en_orden = {int(cid) for cid in orden_ids}
        for idx, cid in enumerate(orden_ids):
            por_id[int(cid)]["orden"] = idx
        resto = [c for c in existentes if int(c["id"]) not in en_orden]
        base = len(orden_ids)
        for i, c in enumerate(resto):
            c["orden"] = base + i
        _guardar_local(self.datos_base, est)
        return _categorias_local_con_conteo(est)

    def eliminar_categoria(self, cat_id, reasignar_a=None):
        est = _cargar_local(self.datos_base)
        obj = next((c for c in est["categorias"] if int(c["id"]) == int(cat_id)), None)
        if not obj:
            return False, None
        ligados = [g for g in est["gastos"] if int(g["categoriaId"]) == int(cat_id)]
        if ligados:
            if reasignar_a is None:
                raise db.ErrorUsuario(
                    [f"La categoría «{obj['nombre']}» tiene {len(ligados)} gasto(s). Elige otra categoría para reasignarlos o archívala."]
                )
            if int(reasignar_a) == int(cat_id):
                raise db.ErrorUsuario(["Elige una categoría diferente para reasignar los gastos."])
            dest = next((c for c in est["categorias"] if int(c["id"]) == int(reasignar_a)), None)
            if not dest:
                raise db.ErrorUsuario(["La categoría de destino no existe."], codigo="NO_ENCONTRADO")
            if dest.get("archivada"):
                raise db.ErrorUsuario(["La categoría de destino está archivada."])
            for g in ligados:
                g["categoriaId"] = int(reasignar_a)
        est["categorias"] = [c for c in est["categorias"] if int(c["id"]) != int(cat_id)]
        _guardar_local(self.datos_base, est)
        return True, _categorias_local_con_conteo(est)

    def listar_gastos(self):
        est = _cargar_local(self.datos_base)
        items = list(est["gastos"])
        items.sort(key=lambda x: (x.get("fecha") or "", int(x.get("id") or 0)), reverse=True)
        return items

    def crear_gasto(self, categoria_id, fecha, importe, nota, es_recurrente, origen_recurrente_id=None):
        est = _cargar_local(self.datos_base)
        cat = next((c for c in est["categorias"] if int(c["id"]) == int(categoria_id)), None)
        if not cat:
            raise db.ErrorUsuario(["La categoría seleccionada no existe."], codigo="NO_ENCONTRADO")
        if cat.get("archivada"):
            raise db.ErrorUsuario(["No puedes añadir gastos a una categoría archivada."])
        gid = int(est.get("nextGastoId", 1))
        gasto = {
            "id": gid,
            "categoriaId": int(categoria_id),
            "fecha": fecha,
            "importe": round(float(importe), 2),
            "nota": nota or "",
            "esRecurrente": bool(es_recurrente),
            "origenRecurrenteId": origen_recurrente_id,
        }
        est["gastos"].append(gasto)
        est["nextGastoId"] = gid + 1
        _guardar_local(self.datos_base, est)
        return gasto

    def actualizar_gasto(self, gasto_id, categoria_id, fecha, importe, nota, es_recurrente):
        est = _cargar_local(self.datos_base)
        obj = next((g for g in est["gastos"] if int(g["id"]) == int(gasto_id)), None)
        if not obj:
            return None
        cat = next((c for c in est["categorias"] if int(c["id"]) == int(categoria_id)), None)
        if not cat:
            raise db.ErrorUsuario(["La categoría seleccionada no existe."], codigo="NO_ENCONTRADO")
        if cat.get("archivada") and int(cat["id"]) != int(obj["categoriaId"]):
            raise db.ErrorUsuario(["No puedes mover un gasto a una categoría archivada."])
        obj.update({
            "categoriaId": int(categoria_id),
            "fecha": fecha,
            "importe": round(float(importe), 2),
            "nota": nota or "",
            "esRecurrente": bool(es_recurrente),
        })
        _guardar_local(self.datos_base, est)
        return dict(obj)

    def eliminar_gasto(self, gasto_id):
        est = _cargar_local(self.datos_base)
        obj = next((g for g in est["gastos"] if int(g["id"]) == int(gasto_id)), None)
        if not obj:
            return False
        est["gastos"] = [g for g in est["gastos"] if int(g["id"]) != int(gasto_id)]
        if obj.get("origenRecurrenteId") is not None:
            mes_obj = str(obj.get("fecha") or "")[:7]
            if RE_MES.fullmatch(mes_obj):
                lista_om = est.setdefault("recurrentesOmitidos", [])
                clave = {"mes": mes_obj, "origenId": int(obj["origenRecurrenteId"])}
                if not any(
                    x.get("mes") == clave["mes"] and int(x.get("origenId", 0)) == clave["origenId"]
                    for x in lista_om
                ):
                    lista_om.append(clave)
        _guardar_local(self.datos_base, est)
        return True

    def listar_omitidos_recurrentes(self):
        est = _cargar_local(self.datos_base)
        return {
            (str(x["mes"]), int(x["origenId"]))
            for x in est.get("recurrentesOmitidos", [])
            if isinstance(x, dict) and x.get("mes") and x.get("origenId") is not None
        }

    def copiar_recurrentes(self, mes_origen, mes_destino):
        est = _cargar_local(self.datos_base)
        origenes = [
            g for g in est["gastos"]
            if g.get("esRecurrente") and str(g.get("fecha") or "").startswith(f"{mes_origen}-")
        ]
        ya_clonados = {
            int(g["origenRecurrenteId"])
            for g in est["gastos"]
            if g.get("origenRecurrenteId") is not None
            and str(g.get("fecha") or "").startswith(f"{mes_destino}-")
        }
        omitidos_mes = {
            int(x["origenId"])
            for x in est.get("recurrentesOmitidos", [])
            if isinstance(x, dict) and x.get("mes") == mes_destino and x.get("origenId") is not None
        }
        ya_clonados |= omitidos_mes

        manuales_dest = {}
        for g in est["gastos"]:
            if (
                g.get("esRecurrente")
                and g.get("origenRecurrenteId") is None
                and str(g.get("fecha") or "").startswith(f"{mes_destino}-")
            ):
                firma = _firma_recurrente(g)
                manuales_dest[firma] = manuales_dest.get(firma, 0) + 1

        creados = 0
        omitidos = 0
        for orig in origenes:
            orig_id = int(orig["id"])
            if orig_id in ya_clonados:
                omitidos += 1
                continue
            firma = _firma_recurrente(orig)
            if manuales_dest.get(firma, 0) > 0:
                manuales_dest[firma] -= 1
                omitidos += 1
                continue
            gid = int(est.get("nextGastoId", 1))
            est["gastos"].append({
                "id": gid,
                "categoriaId": int(orig["categoriaId"]),
                "fecha": clonar_fecha_mes(orig["fecha"], mes_destino),
                "importe": round(float(orig["importe"]), 2),
                "nota": orig.get("nota") or "",
                "esRecurrente": True,
                "origenRecurrenteId": orig_id,
            })
            est["nextGastoId"] = gid + 1
            creados += 1
        _guardar_local(self.datos_base, est)
        return creados, omitidos


class StoreGastosPostgres:
    """Adaptador fino sobre funciones parametrizadas de db.py."""

    def __init__(self, uid):
        self.uid = uid

    def asegurar_categorias(self):
        return db.asegurar_categorias_gasto_usuario(self.uid, CATEGORIAS_DEFECTO)

    def listar_categorias(self):
        return db.asegurar_categorias_gasto_usuario(self.uid, CATEGORIAS_DEFECTO)

    def contar_categorias_activas(self):
        return db.contar_categorias_gasto_activas(self.uid)

    def obtener_categoria(self, cat_id):
        return db.obtener_categoria_gasto(self.uid, cat_id)

    def crear_categoria(self, nombre, slot, icono, presupuesto_mensual=None):
        return db.crear_categoria_gasto(self.uid, nombre, slot, icono, presupuesto_mensual)

    def actualizar_categoria(self, cat_id, campos):
        return db.actualizar_categoria_gasto(self.uid, cat_id, campos)

    def reordenar_categorias(self, orden_ids):
        return db.reordenar_categorias_gasto(self.uid, orden_ids)

    def eliminar_categoria(self, cat_id, reasignar_a=None):
        return db.eliminar_categoria_gasto(self.uid, cat_id, reasignar_a)

    def listar_gastos(self):
        return db.listar_gastos_usuario(self.uid)

    def crear_gasto(self, categoria_id, fecha, importe, nota, es_recurrente, origen_recurrente_id=None):
        return db.crear_gasto(
            self.uid, categoria_id, fecha, importe, nota, es_recurrente, origen_recurrente_id
        )

    def actualizar_gasto(self, gasto_id, categoria_id, fecha, importe, nota, es_recurrente):
        return db.actualizar_gasto(
            self.uid, gasto_id, categoria_id, fecha, importe, nota, es_recurrente
        )

    def eliminar_gasto(self, gasto_id):
        return db.eliminar_gasto(self.uid, gasto_id)

    def listar_omitidos_recurrentes(self):
        return db.listar_omitidos_recurrentes(self.uid)

    def copiar_recurrentes(self, mes_origen, mes_destino):
        return db.copiar_gastos_recurrentes(self.uid, mes_origen, mes_destino, clonar_fecha_mes)


def obtener_store_gastos(uid, datos_base):
    if db.activo() and uid is not None:
        return StoreGastosPostgres(uid)
    return StoreGastosLocal(datos_base)
