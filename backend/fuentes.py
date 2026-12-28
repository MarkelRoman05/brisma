# -*- coding: utf-8 -*-
"""
fuentes.py  ·  Descarga de cotizaciones, caché en disco, FX y precios en vivo
==============================================================================
Aísla todas las operaciones de red (Yahoo Finance, Morningstar, CoinGecko,
Binance) y caché en disco del motor de cálculo financiero puro (`calculos.py`).
"""

import datetime as dt
import html as html_lib
import json
import os
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

CACHE = "cache"
SIN_RED = False
SOLO_FALTAN = False
LIVE_TTL_YAHOO = 20.0
LIVE_TTL_COINGECKO = 20.0
LIVE_TTL_MORNINGSTAR = 300.0
LIVE_STALE_MAX = 600.0
BINANCE_FALLBACK_SYMBOLS = {
    "bitcoin": "BTCEUR",
    "ethereum": "ETHEUR",
    "solana": "SOLEUR",
    "cardano": "ADAEUR",
    "ripple": "XRPEUR",
}
_CACHE_LOCK = threading.Lock()
_LIVE_CACHE_LOCK = threading.Lock()
_CG_FETCH_LOCK = threading.Lock()
_LIVE_CACHE = {}
_LIVE_INFLIGHT = {}
UA = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/124.0 Safari/537.36"
    )
}
FUENTES = {
    "morningstar": "Morningstar",
    "yahoo": "Yahoo Finance",
    "coingecko": "CoinGecko",
    "manual": "Valor anotado a mano",
}

MS_TS_URL_BASE = "https://lt.morningstar.com/api/rest.svc/timeseries_price/"
MS_TS_CLAVES_DEFECTO = ("fav18yujpm",)
_MS_CLAVE_ACTIVA = None
_MS_SERIES_CAIDA = False
_ES_ISIN = re.compile(r"^[A-Z]{2}[A-Z0-9]{9}\d$")
_CLAVE_MS_RE = re.compile(r"^[A-Za-z0-9_-]{6,64}$")
_SECID_SAFE_RE = re.compile(r"^[A-Za-z0-9._-]+$")
_SECID_MS_RE = re.compile(r"^(?:F|0P)[0-9A-Z]{8,9}$")
_MESES_EN = {
    "january": 1, "jan": 1,
    "february": 2, "feb": 2,
    "march": 3, "mar": 3,
    "april": 4, "apr": 4,
    "may": 5,
    "june": 6, "jun": 6,
    "july": 7, "jul": 7,
    "august": 8, "aug": 8,
    "september": 9, "sep": 9,
    "october": 10, "oct": 10,
    "november": 11, "nov": 11,
    "december": 12, "dec": 12,
}

AVISOS = []
_COTIZACIONES = {}


def aviso(txt):
    with _CACHE_LOCK:
        AVISOS.append(txt)
    print("  [!] " + txt)


def limpiar_cache_vivo():
    """Limpia la caché en memoria de precios intradía y estado singleflight."""
    with _LIVE_CACHE_LOCK:
        _LIVE_CACHE.clear()
        _LIVE_INFLIGHT.clear()


def _live_get_cached(clave, max_age):
    ahora = time.monotonic()
    with _LIVE_CACHE_LOCK:
        entry = _LIVE_CACHE.get(clave)
        if entry is not None and (ahora - entry["ts"]) < max_age:
            return entry["val"], True
    return None, False


def _live_set_cached(clave, val):
    with _LIVE_CACHE_LOCK:
        _LIVE_CACHE[clave] = {"val": val, "ts": time.monotonic()}


def _live_cached(clave, ttl, fetcher, max_wait=6.0):
    """Caché TTL en memoria con coalescing (singleflight) y fallback stale-while-error."""
    val, hit = _live_get_cached(clave, ttl)
    if hit:
        return val

    lider = False
    with _LIVE_CACHE_LOCK:
        ahora = time.monotonic()
        entry = _LIVE_CACHE.get(clave)
        if entry is not None and (ahora - entry["ts"]) < ttl:
            return entry["val"]
        evento = _LIVE_INFLIGHT.get(clave)
        if evento is None:
            evento = threading.Event()
            _LIVE_INFLIGHT[clave] = evento
            lider = True

    if not lider:
        evento.wait(timeout=max_wait)
        val, hit = _live_get_cached(clave, LIVE_STALE_MAX)
        return val if hit else None

    resultado = None
    try:
        resultado = fetcher()
    except Exception:
        resultado = None
    finally:
        with _LIVE_CACHE_LOCK:
            if resultado is not None:
                _LIVE_CACHE[clave] = {"val": resultado, "ts": time.monotonic()}
            _LIVE_INFLIGHT.pop(clave, None)
            evento.set()

    if resultado is not None:
        return resultado
    stale, hit = _live_get_cached(clave, LIVE_STALE_MAX)
    return stale if hit else None


def configurar_entorno(cache_dir, sin_red=False, solo_faltan=False, limpiar=True):
    global CACHE, SIN_RED, SOLO_FALTAN, _MS_SERIES_CAIDA, _MS_CLAVE_ACTIVA
    CACHE = cache_dir
    SIN_RED = sin_red
    SOLO_FALTAN = solo_faltan
    if limpiar:
        _MS_SERIES_CAIDA = False
        _MS_CLAVE_ACTIVA = None
        with _CACHE_LOCK:
            AVISOS.clear()
            _COTIZACIONES.clear()
        limpiar_cache_vivo()


def _d(s):
    return dt.date.fromisoformat(s)


def _r4(x):
    return None if x is None else round(float(x), 4)


def lee_cache(ruta):
    with _CACHE_LOCK:
        if os.path.exists(ruta):
            try:
                with open(ruta, "r", encoding="utf-8") as f:
                    return json.load(f)
            except Exception:
                pass
    return {}


def guarda_cache(ruta, serie):
    with _CACHE_LOCK:
        directorio = os.path.dirname(ruta)
        if directorio:
            os.makedirs(directorio, exist_ok=True)
        tmp = f"{ruta}.{os.getpid()}.{threading.get_ident()}.tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(serie, f)
        os.replace(tmp, ruta)


def clave_serie(p):
    return {"morningstar": "MS:", "coingecko": "CG:"}.get(p.get("fuente"), "") + (p.get("codigo") or "")


def mover_fin_de_semana(serie):
    out = {k: v for k, v in serie.items() if dt.date.fromisoformat(k).weekday() < 5}
    for k in sorted(serie):
        fecha_d = dt.date.fromisoformat(k)
        if fecha_d.weekday() >= 5:
            out.setdefault((fecha_d - dt.timedelta(days=fecha_d.weekday() - 4)).isoformat(), serie[k])
    return out


def combinar_vl(ms, yahoo, nombre="", fuente_prim="Morningstar", fuente_sec="Yahoo"):
    """Une dos series de VL resolviendo huecos y discrepancias a favor de la fuente primaria."""
    out, discrepan, cubiertos = {}, 0, 0
    for f in set(ms) | set(yahoo):
        m, y = ms.get(f), yahoo.get(f)
        if m and y:
            if abs(m - y) <= 0.0006 and fuente_sec != "FT":
                out[f] = y
            else:
                out[f] = m
                if abs(m - y) > 0.0006:
                    discrepan += 1
        elif m:
            out[f] = m
            cubiertos += 1
        else:
            out[f] = y
    print(
        f"  ..  {nombre}: {len(out)} VL, {cubiertos} huecos de {fuente_sec} cubiertos por {fuente_prim}"
        + (f", {discrepan} discrepancias resueltas a favor de {fuente_prim}" if discrepan else "")
    )
    return out


def rellenar(serie, eje):
    """Proyecta {fecha: valor} sobre el eje diario arrastrando el último valor."""
    claves = sorted(serie)
    if not claves:
        return [None] * len(eje)
    out, i, ultimo = [], 0, None
    for f in eje:
        fi = f.isoformat()
        while i < len(claves) and claves[i] <= fi:
            ultimo = serie[claves[i]]
            i += 1
        out.append(ultimo)
    return out


def valor_en(serie, fecha, margen=10):
    """Último valor conocido en o antes de 'fecha'."""
    f = fecha if isinstance(fecha, dt.date) else _d(fecha)
    for i in range(margen + 1):
        k = (f - dt.timedelta(days=i)).isoformat()
        if k in serie:
            return serie[k]
    return None


def fecha_en(serie, fecha, margen=10):
    """Fecha del último dato disponible en o antes de 'fecha'."""
    f = fecha if isinstance(fecha, dt.date) else _d(fecha)
    for i in range(margen + 1):
        k = (f - dt.timedelta(days=i)).isoformat()
        if k in serie:
            return k
    return None


def a_euros(serie, serie_fx):
    """Convierte cada cierre con el cambio de su mismo día (o el último anterior)."""
    if serie_fx is None:
        return dict(serie)
    out = {}
    for k, v in serie.items():
        x = valor_en(serie_fx, k, margen=5)
        if x:
            out[k] = v * x
    return out


def simbolo_fx(moneda):
    """Par de Yahoo para pasar una moneda a euros y factor previo (peniques -> libras)."""
    m = (moneda or "EUR").strip()
    if m in ("GBp", "GBX"):
        return "GBPEUR=X", 0.01
    m = m.upper()
    if m == "EUR":
        return None, 1.0
    return f"{m}EUR=X", 1.0


def en_euros(serie, moneda, series):
    """Convierte una serie en 'moneda' a euros con el cambio de cada día."""
    sim, factor = simbolo_fx(moneda)
    if sim:
        fx = series.get(sim) or {}
        if not fx:
            if serie:
                aviso(f"No tengo el cambio {sim}: no puedo pasar a euros los precios en {moneda}.")
            return {}
        serie = a_euros(serie, fx)
    return {k: v * factor for k, v in serie.items()} if factor != 1 else dict(serie)


def precio_eur(p, series, tolerancia=0.03):
    """Precio diario en euros de un producto, contrastado con línea de respaldo si existe."""
    if p["id"] in _COTIZACIONES:
        return _COTIZACIONES[p["id"]]

    if p.get("fuente") == "yahoo":
        principal = en_euros(series.get(p.get("codigo"), {}), p.get("moneda"), series)
    elif p.get("fuente") in ("morningstar", "coingecko"):
        principal = dict(series.get(clave_serie(p), {}))
    else:
        principal = {}
    respaldo = (
        en_euros(series.get(p["respaldo"], {}), p.get("respaldoMoneda"), series)
        if p.get("respaldo")
        else {}
    )
    if not respaldo:
        _COTIZACIONES[p["id"]] = principal
        return principal

    out, sustituidos, ultimo = {}, 0, None
    for f in sorted(set(principal) | set(respaldo)):
        pr, rs = principal.get(f), respaldo.get(f)
        if pr and rs:
            if abs(pr / rs - 1) <= tolerancia:
                v = pr
            else:
                v, sustituidos = rs, sustituidos + 1
        elif rs:
            v = rs
        else:
            if ultimo and abs(pr / ultimo - 1) > 0.15:
                sustituidos += 1
                continue
            v = pr
        out[f] = v
        ultimo = v
    if sustituidos:
        print(
            f"  ..  {p.get('corto')}: {sustituidos} cierres de {p.get('codigo')} no cuadraban "
            f"y se han sustituido por {p['respaldo']}"
        )
    _COTIZACIONES[p["id"]] = out
    return out


def descargar_serie(simbolo, anos=None):
    """Devuelve {fecha_iso: cierre} descargando de Yahoo Finance, con caché en disco."""
    os.makedirs(CACHE, exist_ok=True)
    ruta = os.path.join(CACHE, re.sub(r"[^A-Za-z0-9._-]", "_", simbolo) + ".json")
    previo = lee_cache(ruta)
    if SIN_RED or (SOLO_FALTAN and previo):
        return previo

    def _fetch_chart(chart_url):
        req = urllib.request.Request(chart_url, headers=UA)
        with urllib.request.urlopen(req, timeout=30) as resp:
            bruto = json.loads(resp.read().decode("utf-8", "replace"))
        return bruto["chart"]["result"][0]

    url = (
        "https://query1.finance.yahoo.com/v8/finance/chart/"
        f"{urllib.parse.quote(simbolo)}?range={f'{anos}y' if anos else 'max'}&interval=1d"
    )
    try:
        res = _fetch_chart(url)
        gran = ((res.get("meta") or {}).get("dataGranularity") or "").lower()
        if anos is None and gran and gran != "1d":
            ahora_dt = dt.datetime.now(dt.timezone.utc)
            ahora_ts = int(ahora_dt.timestamp())
            inicio_ts = int((ahora_dt - dt.timedelta(days=365 * 20)).timestamp())
            url_diaria = (
                "https://query1.finance.yahoo.com/v8/finance/chart/"
                f"{urllib.parse.quote(simbolo)}?period1={inicio_ts}&period2={ahora_ts}&interval=1d"
            )
            try:
                res_d = _fetch_chart(url_diaria)
                cierres_d = res_d["indicators"]["quote"][0].get("close", [])
                if res_d.get("timestamp") and any(c is not None for c in cierres_d):
                    res = res_d
            except Exception:
                pass
        moneda_meta = (res.get("meta") or {}).get("currency")
        if isinstance(moneda_meta, str) and moneda_meta.strip():
            meta_ruta = os.path.join(CACHE, "_yahoo_meta.json")
            meta_mapa = lee_cache(meta_ruta)
            if meta_mapa.get(simbolo) != moneda_meta.strip():
                meta_mapa[simbolo] = moneda_meta.strip()
                guarda_cache(meta_ruta, meta_mapa)
        cierres = res["indicators"]["quote"][0].get("close", [])
        nuevo = {}
        for ts, c in zip(res.get("timestamp", []), cierres):
            if c is not None:
                nuevo[dt.date.fromtimestamp(ts).isoformat()] = float(c)
        if nuevo:
            previo.update(nuevo)
            with open(ruta, "w", encoding="utf-8") as f:
                json.dump(previo, f)
            print(
                f"  OK  {simbolo:16s} {len(nuevo):5d} sesiones  "
                f"ultimo {sorted(nuevo)[-1]} = {nuevo[sorted(nuevo)[-1]]:.4f}"
            )
        else:
            aviso(f"{simbolo}: Yahoo no devolvio cotizaciones, uso la cache.")
    except Exception as e:
        if previo:
            aviso(f"{simbolo}: sin conexion ({type(e).__name__}), uso la cache guardada.")
        else:
            aviso(f"{simbolo}: sin conexion y sin cache ({type(e).__name__}).")
    return previo


def _moneda_yahoo(simbolo, fallback=None):
    """Lee la divisa real cacheada por Yahoo para un símbolo."""
    if not simbolo:
        return fallback
    meta = lee_cache(os.path.join(CACHE, "_yahoo_meta.json"))
    val = meta.get(simbolo)
    return val if isinstance(val, str) and val.strip() else fallback


def claves_morningstar_ts():
    """Devuelve las claves de timeseries_price priorizando MORNINGSTAR_TS_KEY."""
    env_raw = os.environ.get("MORNINGSTAR_TS_KEY", "")
    candidatas = []
    for k in env_raw.split(","):
        k = k.strip()
        if _CLAVE_MS_RE.fullmatch(k) and k not in candidatas:
            candidatas.append(k)
    for k in MS_TS_CLAVES_DEFECTO:
        if _CLAVE_MS_RE.fullmatch(k) and k not in candidatas:
            candidatas.append(k)
    return tuple(candidatas)


def consultar_morningstar_ts(secid, universo, fecha_inicio, fecha_fin, timeout=30):
    """Consulta timeseries_price rotando claves activas. Devuelve (estado, payload)."""
    global _MS_CLAVE_ACTIVA
    if not _SECID_SAFE_RE.fullmatch(secid or ""):
        return "ok", []
    claves = []
    if _MS_CLAVE_ACTIVA and _CLAVE_MS_RE.fullmatch(_MS_CLAVE_ACTIVA):
        claves.append(_MS_CLAVE_ACTIVA)
    for k in claves_morningstar_ts():
        if k not in claves:
            claves.append(k)
    q = {
        "currencyId": "EUR",
        "idtype": "Morningstar",
        "frequency": "daily",
        "startDate": fecha_inicio,
        "endDate": fecha_fin,
        "outputType": "COMPACTJSON",
        "id": secid + universo,
    }
    qs = urllib.parse.urlencode(q, safe="]$")
    ultimo_err = None
    for clave in claves:
        url = f"{MS_TS_URL_BASE}{clave}?{qs}"
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                datos = json.loads(resp.read().decode("utf-8", "replace"))
            if isinstance(datos, list):
                _MS_CLAVE_ACTIVA = clave
                return "ok", datos
            ultimo_err = ValueError("Respuesta inesperada de Morningstar")
            if _MS_CLAVE_ACTIVA == clave:
                _MS_CLAVE_ACTIVA = None
        except json.JSONDecodeError as e:
            ultimo_err = e
            if _MS_CLAVE_ACTIVA == clave:
                _MS_CLAVE_ACTIVA = None
        except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, OSError) as e:
            return "net_error", e
    return "auth_failed", ultimo_err


def _ms_ultimo_vl_detalle(secid, previo=None, timeout=20):
    """Último VL vía screener de Morningstar. Devuelve (fecha, valor, universo, moneda) o None."""
    if not _SECID_MS_RE.fullmatch(secid or ""):
        return None
    q = {
        "page": 1, "pageSize": 5, "outputType": "json", "version": 1,
        "languageId": "es-ES", "currencyId": "EUR", "universeIds": "FOESP$$ALL|FOESP$$PEN",
        "securityDataPoints": "SecId|ClosePrice|ClosePriceDate|Universe|PriceCurrency", "term": secid,
    }
    url = "https://lt.morningstar.com/api/rest.svc/9vehuxllxs/security/screener?" + urllib.parse.urlencode(q, safe="|$")
    try:
        req = urllib.request.Request(url, headers=UA)
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            filas = json.loads(resp.read().decode("utf-8", "replace")).get("rows", [])
        for r in filas:
            if r.get("SecId") == secid and r.get("ClosePrice") and r.get("ClosePriceDate"):
                v, f = float(r["ClosePrice"]), str(r["ClosePriceDate"])[:10]
                mon = (r.get("PriceCurrency") or "EUR").strip()
                if previo and mon.upper() == "EUR":
                    ref = previo[max(previo)]
                    # El screener a veces redondea a entero: descarta saltos sospechosos.
                    if ref and abs(v / ref - 1) > (0.01 if v == int(v) else 0.15):
                        return None
                return f, v, r.get("Universe") or "", mon
    except Exception:
        pass
    return None


def _ms_ultimo_vl(secid, previo):
    """Último VL en EUR vía screener de Morningstar (ignora divisas distintas de EUR)."""
    det = _ms_ultimo_vl_detalle(secid, previo)
    if not det:
        return None
    mon = det[3] if len(det) > 3 else "EUR"
    if (mon or "EUR").upper() != "EUR":
        return None
    return det[0], det[1]


def _ms_info_secid(secid, isin_hint=None):
    """Obtiene {isin, moneda} de un SecId de Morningstar, cacheado en _ms_meta.json."""
    ruta = os.path.join(CACHE, "_ms_meta.json")
    mapa = lee_cache(ruta)
    info = dict(mapa.get(secid) or {})
    if isin_hint and _ES_ISIN.fullmatch(isin_hint) and not info.get("isin"):
        info["isin"] = isin_hint
    if SIN_RED or (info.get("isin") and info.get("moneda")):
        return info
    if not _SECID_MS_RE.fullmatch(secid or ""):
        return info
    try:
        q = {
            "page": 1, "pageSize": 5, "outputType": "json", "version": 1,
            "languageId": "es-ES", "currencyId": "EUR", "universeIds": "FOESP$$ALL|FOESP$$PEN",
            "securityDataPoints": "SecId|isin|PriceCurrency", "term": secid,
        }
        url = "https://lt.morningstar.com/api/rest.svc/9vehuxllxs/security/screener?" + urllib.parse.urlencode(q, safe="|$")
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=20) as r:
            filas = json.loads(r.read().decode("utf-8", "replace")).get("rows", [])
        row = next((x for x in filas if x.get("SecId") == secid), None)
        if row:
            cambio = False
            isin_r = (row.get("isin") or "").strip().upper()
            if _ES_ISIN.fullmatch(isin_r) and info.get("isin") != isin_r:
                info["isin"] = isin_r
                cambio = True
            mon_r = (row.get("PriceCurrency") or "").strip()
            if mon_r and info.get("moneda") != mon_r:
                info["moneda"] = mon_r
                cambio = True
            if cambio:
                os.makedirs(CACHE, exist_ok=True)
                mapa[secid] = info
                guarda_cache(ruta, mapa)
    except Exception:
        pass
    return info


def _ms_solo_ultimo(secid, previo, ruta):
    ultimo = _ms_ultimo_vl(secid, previo)
    if ultimo:
        previo[ultimo[0]] = ultimo[1]
        guarda_cache(ruta, previo)


def descargar_morningstar(secid, universo="]2]0]FOESP$$ALL", anos=30, avisar_caida=True):
    """Serie diaria de valores liquidativos de Morningstar, con caché en disco."""
    global _MS_SERIES_CAIDA
    os.makedirs(CACHE, exist_ok=True)
    ruta = os.path.join(CACHE, "MS_" + re.sub(r"[^A-Za-z0-9]", "_", secid) + ".json")
    previo = lee_cache(ruta)
    if SIN_RED or (SOLO_FALTAN and previo):
        return mover_fin_de_semana(previo)
    if _MS_SERIES_CAIDA:
        _ms_solo_ultimo(secid, previo, ruta)
        return mover_fin_de_semana(previo)
    hoy_ = dt.date.today()
    inicio = (hoy_ - dt.timedelta(days=365 * anos)).isoformat()
    fin = hoy_.isoformat()
    estado, payload = consultar_morningstar_ts(secid, universo, inicio, fin, timeout=30)
    if estado == "ok" and not payload and universo == "]2]0]FOESP$$ALL":
        estado, payload = consultar_morningstar_ts(secid, "]2]0]FOESP$$PEN", inicio, fin, timeout=30)
    if estado == "ok":
        nuevo = {
            dt.datetime.fromtimestamp(x[0] / 1000, dt.timezone.utc).date().isoformat(): float(x[1])
            for x in payload
            if x and len(x) > 1 and x[1] is not None
        }
        if nuevo:
            previo.update(nuevo)
            with open(ruta, "w", encoding="utf-8") as f:
                json.dump(previo, f)
            print(
                f"  OK  Morningstar {secid:12s} {len(nuevo):5d} VL  "
                f"ultimo {max(nuevo)} = {nuevo[max(nuevo)]:.4f}"
            )
        else:
            aviso(f"Morningstar {secid}: sin datos, uso la cache.")
    elif estado == "auth_failed":
        _MS_SERIES_CAIDA = True
        if avisar_caida:
            aviso(
                "Morningstar rechaza la API de historicos (clave revocada); "
                "uso Yahoo para el historico y Morningstar solo para el ultimo VL."
            )
        _ms_solo_ultimo(secid, previo, ruta)
    else:
        e = payload
        if previo:
            aviso(f"Morningstar {secid}: sin conexion ({type(e).__name__}), uso la cache guardada.")
        else:
            aviso(f"Morningstar {secid}: no disponible ({type(e).__name__}); solo respaldo.")
    return mover_fin_de_semana(previo)


def _parsear_tabla_ft(html_str):
    """Extrae {fecha_iso: cierre} del HTML de tabla histórica de Financial Times."""
    out = {}
    if not html_str:
        return out
    for fila in re.findall(r"<tr[^>]*>(.*?)</tr>", html_str, re.S | re.I):
        celdas = re.findall(r"<td[^>]*>(.*?)</td>", fila, re.S | re.I)
        if len(celdas) < 5:
            continue
        celda_fecha = html_lib.unescape(re.sub(r"<[^>]+>", " ", celdas[0]))
        m = re.search(r"([A-Za-z]+)\s+(\d{1,2}),\s+(\d{4})", celda_fecha)
        if not m:
            continue
        mes = _MESES_EN.get(m.group(1).lower())
        if not mes:
            continue
        try:
            fecha_iso = dt.date(int(m.group(3)), mes, int(m.group(2))).isoformat()
        except ValueError:
            continue
        cierre_txt = html_lib.unescape(re.sub(r"<[^>]+>", "", celdas[4])).strip().replace(",", "")
        try:
            val = float(cierre_txt)
        except ValueError:
            continue
        if val > 0:
            out[fecha_iso] = val
    return out


def _ft_xid_por_isin(isin, moneda_preferida=None):
    """Resuelve (xid, moneda_ft) en markets.ft.com para un ISIN y lo cachea."""
    isin = (isin or "").strip().upper()
    if not _ES_ISIN.fullmatch(isin):
        return None, None
    os.makedirs(CACHE, exist_ok=True)
    ruta = os.path.join(CACHE, "_isin_ft.json")
    mapa = lee_cache(ruta)
    cached = mapa.get(isin)
    if isinstance(cached, dict) and re.fullmatch(r"\d+", str(cached.get("xid") or "")):
        return str(cached["xid"]), cached.get("moneda") or "EUR"
    if SIN_RED:
        return None, None
    candidatas = []
    if moneda_preferida and isinstance(moneda_preferida, str):
        candidatas.append(moneda_preferida.strip().upper())
    for m in ("EUR", "USD", "GBP"):
        if m not in candidatas:
            candidatas.append(m)
    for mon in candidatas:
        url = f"https://markets.ft.com/data/funds/tearsheet/historical?s={urllib.parse.quote(isin)}:{urllib.parse.quote(mon)}"
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=15) as r:
                page = r.read().decode("utf-8", "replace")
            m_cfg = re.search(r'data-mod-config="([^"]+)"', page)
            if not m_cfg:
                continue
            cfg = json.loads(html_lib.unescape(m_cfg.group(1)))
            xid = str(cfg.get("xid") or "")
            if not re.fullmatch(r"\d+", xid):
                continue
            sym = str(cfg.get("symbol") or "")
            mon_ft = sym.split(":", 1)[1].strip().upper() if ":" in sym else mon
            mapa[isin] = {"xid": xid, "moneda": mon_ft}
            guarda_cache(ruta, mapa)
            return xid, mon_ft
        except Exception:
            continue
    return None, None


def descargar_ft(isin, moneda_preferida=None, anos=10):
    """Serie diaria histórica desde Financial Times (markets.ft.com). Devuelve (precios, moneda)."""
    isin = (isin or "").strip().upper()
    if not _ES_ISIN.fullmatch(isin):
        return {}, None
    os.makedirs(CACHE, exist_ok=True)
    ruta = os.path.join(CACHE, "FT_" + re.sub(r"[^A-Za-z0-9]", "_", isin) + ".json")
    raw_cache = lee_cache(ruta)
    if isinstance(raw_cache, dict) and "precios" in raw_cache:
        precios = dict(raw_cache.get("precios") or {})
        mon_cache = raw_cache.get("moneda")
    elif isinstance(raw_cache, dict):
        precios = {k: v for k, v in raw_cache.items() if isinstance(v, (int, float))}
        mon_cache = None
    else:
        precios, mon_cache = {}, None
    if SIN_RED or (SOLO_FALTAN and precios):
        return precios, mon_cache
    xid, moneda_ft = _ft_xid_por_isin(isin, moneda_preferida=moneda_preferida)
    if not xid:
        return precios, mon_cache
    hoy_ = dt.date.today()
    if len(precios) >= 30:
        inicio = dt.date.fromisoformat(max(precios)) - dt.timedelta(days=14)
    else:
        inicio = hoy_ - dt.timedelta(days=365 * anos)
    q = {
        "startDate": inicio.strftime("%Y/%m/%d"),
        "endDate": hoy_.strftime("%Y/%m/%d"),
        "symbol": xid,
    }
    url = "https://markets.ft.com/data/equities/ajax/get-historical-prices?" + urllib.parse.urlencode(q)
    try:
        req = urllib.request.Request(url, headers=UA)
        with urllib.request.urlopen(req, timeout=20) as resp:
            datos = json.loads(resp.read().decode("utf-8", "replace"))
        nuevo = _parsear_tabla_ft(datos.get("html") or "")
        if nuevo:
            precios.update(nuevo)
            guarda_cache(ruta, {"moneda": moneda_ft, "precios": precios})
            print(
                f"  OK  FT {isin:14s} {len(nuevo):5d} sesiones  "
                f"ultimo {max(nuevo)} = {nuevo[max(nuevo)]:.4f} {moneda_ft or ''}".rstrip()
            )
    except Exception:
        pass
    return precios, moneda_ft or mon_cache


def descargar_coingecko(coin, dias=365):
    """Serie diaria en euros de CoinGecko, con caché en disco."""
    os.makedirs(CACHE, exist_ok=True)
    ruta = os.path.join(CACHE, "CG_" + re.sub(r"[^A-Za-z0-9._-]", "_", coin) + ".json")
    previo = lee_cache(ruta)
    if SIN_RED or (SOLO_FALTAN and previo):
        return previo
    url = (
        f"https://api.coingecko.com/api/v3/coins/{urllib.parse.quote(coin)}/market_chart"
        f"?vs_currency=eur&days={dias}&interval=daily"
    )
    try:
        req = urllib.request.Request(url, headers=UA)
        with urllib.request.urlopen(req, timeout=30) as resp:
            datos = json.loads(resp.read().decode("utf-8", "replace"))
        nuevo = {
            dt.datetime.fromtimestamp(ts / 1000, dt.timezone.utc).date().isoformat(): float(v)
            for ts, v in datos.get("prices", [])
            if v is not None
        }
        if nuevo:
            previo.update(nuevo)
            guarda_cache(ruta, previo)
            print(
                f"  OK  CoinGecko {coin:14s} {len(nuevo):5d} dias  "
                f"ultimo {max(nuevo)} = {nuevo[max(nuevo)]:.2f}"
            )
        else:
            aviso(f"CoinGecko {coin}: sin datos, uso los precios guardados.")
    except Exception as e:
        aviso(
            f"CoinGecko {coin}: no responde ({type(e).__name__}), uso los precios guardados."
            if previo
            else f"CoinGecko {coin}: no responde y no tengo precios guardados."
        )
    return previo


def precio_yahoo_vivo(simbolo, timeout=5):
    """Obtiene el último precio de mercado intradía de Yahoo Finance con caché TTL y stale fallback."""
    if not simbolo:
        return None

    def _fetch():
        url = (
            "https://query1.finance.yahoo.com/v8/finance/chart/"
            f"{urllib.parse.quote(simbolo)}?range=1d&interval=1m"
        )
        req = urllib.request.Request(url, headers=UA)
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            bruto = json.loads(resp.read().decode("utf-8", "replace"))
        meta = bruto["chart"]["result"][0]["meta"]
        precio = meta.get("regularMarketPrice")
        if precio is not None and float(precio) > 0:
            return float(precio)
        return None

    return _live_cached("yh:" + simbolo, LIVE_TTL_YAHOO, _fetch, max_wait=timeout + 1.0)


def precio_morningstar_vivo(secid, timeout=5):
    """Obtiene (precio, moneda) del último VL de Morningstar con caché TTL y stale fallback."""
    if not secid:
        return None

    def _fetch():
        det = _ms_ultimo_vl_detalle(secid, timeout=timeout)
        if not det:
            return None
        val = det[1]
        mon = (det[3] if len(det) > 3 else "EUR") or "EUR"
        if val is not None and float(val) > 0:
            return (float(val), mon.strip())
        return None

    return _live_cached("ms:" + secid, LIVE_TTL_MORNINGSTAR, _fetch, max_wait=timeout + 1.0)


def _precio_binance_vivo(simbolo_binance, timeout=4):
    if not simbolo_binance:
        return None
    req = urllib.request.Request(
        f"https://api.binance.com/api/v3/ticker/price?symbol={urllib.parse.quote(simbolo_binance)}",
        headers=UA,
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        j = json.loads(resp.read().decode("utf-8", "replace"))
    val = float(j.get("price") or 0)
    return val if val > 0 else None


def precios_coingecko_vivo(coins, timeout=5):
    """Obtiene precios en EUR de CoinGecko con caché TTL, lote único, fallback Binance y stale fallback."""
    unicos = sorted({c for c in coins if c})
    if not unicos:
        return {}
    out = {}
    pendientes = []
    for c in unicos:
        val, hit = _live_get_cached("cg:" + c, LIVE_TTL_COINGECKO)
        if hit and val is not None:
            out[c] = val
        else:
            pendientes.append(c)

    if not pendientes:
        return out

    with _CG_FETCH_LOCK:
        # Re-comprobar caché tras adquirir el lock (evita peticiones duplicadas concurrentes)
        aun_pendientes = []
        for c in pendientes:
            val, hit = _live_get_cached("cg:" + c, LIVE_TTL_COINGECKO)
            if hit and val is not None:
                out[c] = val
            else:
                aun_pendientes.append(c)

        if aun_pendientes:
            try:
                ids = urllib.parse.quote(",".join(aun_pendientes))
                url = f"https://api.coingecko.com/api/v3/simple/price?ids={ids}&vs_currencies=eur"
                req = urllib.request.Request(url, headers=UA)
                with urllib.request.urlopen(req, timeout=timeout) as resp:
                    datos = json.loads(resp.read().decode("utf-8", "replace"))
                for c in aun_pendientes:
                    val = (datos.get(c) or {}).get("eur")
                    if val is not None and float(val) > 0:
                        fval = float(val)
                        out[c] = fval
                        _live_set_cached("cg:" + c, fval)
            except Exception:
                pass

            for c in aun_pendientes:
                if c in out:
                    continue
                par_binance = BINANCE_FALLBACK_SYMBOLS.get(c)
                if par_binance:
                    try:
                        val = _precio_binance_vivo(par_binance, timeout=min(4, timeout))
                        if val is not None and val > 0:
                            out[c] = val
                            _live_set_cached("cg:" + c, val)
                    except Exception:
                        pass

            # Stale-while-error si siguen faltando monedas
            for c in aun_pendientes:
                if c in out:
                    continue
                stale, hit = _live_get_cached("cg:" + c, LIVE_STALE_MAX)
                if hit and stale is not None:
                    out[c] = stale
    return out


def obtener_precios_vivo(productos_cfg):
    """Devuelve {producto_id: precio_eur_vivo} en paralelo para acciones, ETFs, cripto y fondos Morningstar."""
    simbolos_yh = set()
    coins_cg = set()
    secids_ms = set()
    for p in productos_cfg or []:
        f = p.get("fuente")
        cod = p.get("codigo")
        if f == "yahoo" and cod:
            simbolos_yh.add(cod)
            fx_sim, _ = simbolo_fx(p.get("moneda"))
            if fx_sim:
                simbolos_yh.add(fx_sim)
            if p.get("respaldo"):
                simbolos_yh.add(p["respaldo"])
                fx_resp, _ = simbolo_fx(p.get("respaldoMoneda"))
                if fx_resp:
                    simbolos_yh.add(fx_resp)
        elif f == "coingecko" and cod:
            coins_cg.add(cod)
        elif f == "morningstar" and cod:
            secids_ms.add(cod)
            fx_sim, _ = simbolo_fx(p.get("moneda"))
            if fx_sim:
                simbolos_yh.add(fx_sim)
        if p.get("vivo"):
            coins_cg.add(p["vivo"])

    if not simbolos_yh and not coins_cg and not secids_ms:
        return {}

    precios_yh = {}
    precios_cg = {}
    precios_ms = {}
    total_tareas = len(simbolos_yh) + len(secids_ms) + (1 if coins_cg else 0)
    max_workers = min(10, max(1, total_tareas))
    with ThreadPoolExecutor(max_workers=max_workers) as pool:
        fut_yh = {s: pool.submit(precio_yahoo_vivo, s) for s in simbolos_yh}
        fut_ms = {s: pool.submit(precio_morningstar_vivo, s) for s in secids_ms}
        fut_cg = pool.submit(precios_coingecko_vivo, coins_cg) if coins_cg else None
        for s, fut in fut_yh.items():
            try:
                val = fut.result()
                if val is not None:
                    precios_yh[s] = val
            except Exception:
                pass
        for s, fut in fut_ms.items():
            try:
                val = fut.result()
                if val is not None:
                    precios_ms[s] = val
            except Exception:
                pass
        if fut_cg is not None:
            try:
                precios_cg = fut_cg.result() or {}
            except Exception:
                precios_cg = {}

    def _convertir_eur(px, mon):
        fx_sim, factor = simbolo_fx(mon)
        if not fx_sim:
            return _r4(px * factor)
        fx_val = precios_yh.get(fx_sim)
        if fx_val is None:
            fx_val = precio_yahoo_vivo(fx_sim)
            if fx_val is not None:
                precios_yh[fx_sim] = fx_val
        if fx_val:
            return _r4(px * factor * fx_val)
        return None

    mapa_isin_yh = None
    resultado = {}
    for p in productos_cfg or []:
        pid = p.get("id")
        if not pid:
            continue
        f = p.get("fuente")
        cod = p.get("codigo")
        if f == "yahoo" and cod:
            px = precios_yh.get(cod)
            mon = p.get("moneda")
            if px is None and p.get("respaldo"):
                px = precios_yh.get(p["respaldo"])
                mon = p.get("respaldoMoneda")
            if px is not None:
                eur = _convertir_eur(px, mon)
                if eur is not None:
                    resultado[pid] = eur
        elif f == "coingecko" and cod:
            px = precios_cg.get(cod)
            if px is not None:
                resultado[pid] = _r4(px)
        elif f == "morningstar" and cod:
            ms_dato = precios_ms.get(cod)
            if ms_dato is not None:
                px, mon_ms = ms_dato
                eur = _convertir_eur(px, mon_ms)
                if eur is not None:
                    resultado[pid] = eur
                    continue
            # Fallback a ticker Yahoo cacheado si Morningstar no responde
            tk = None
            if cod.startswith("0P"):
                tk = cod + ".F"
            else:
                if mapa_isin_yh is None:
                    mapa_isin_yh = lee_cache(os.path.join(CACHE, "_isin_yahoo.json"))
                tk = mapa_isin_yh.get(cod)
            if tk:
                px_yh = precios_yh.get(tk)
                if px_yh is None:
                    px_yh = precio_yahoo_vivo(tk)
                    if px_yh is not None:
                        precios_yh[tk] = px_yh
                if px_yh is not None:
                    mon_yh = _moneda_yahoo(tk, fallback=None)
                    if not mon_yh:
                        mon_yh = "EUR" if tk.endswith(".F") else p.get("moneda")
                    eur = _convertir_eur(px_yh, mon_yh)
                    if eur is not None:
                        resultado[pid] = eur
    return resultado


def _yahoo_por_secid(secid, isin_hint=None):
    """Ticker de Yahoo (p. ej. 0P0001XF42.F) de un fondo Morningstar, resuelto por ISIN y cacheado."""
    os.makedirs(CACHE, exist_ok=True)
    ruta = os.path.join(CACHE, "_isin_yahoo.json")
    mapa = lee_cache(ruta)
    if secid in mapa:
        return mapa[secid]
    if SIN_RED:
        return None
    isin = _ms_info_secid(secid, isin_hint=isin_hint).get("isin")
    if not isin:
        return None
    try:
        url = "https://query2.finance.yahoo.com/v1/finance/search?" + urllib.parse.urlencode(
            {"q": isin, "quotesCount": 10, "newsCount": 0}
        )
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=20) as r:
            qs = json.loads(r.read().decode("utf-8", "replace")).get("quotes", [])
        fondos = [x for x in qs if x.get("quoteType") == "MUTUALFUND" and x.get("symbol")]
        if not fondos:
            return None

        def _prioridad_fondo(x):
            sym = x.get("symbol") or ""
            exch = (x.get("exchange") or "").upper()
            if sym.endswith(".F"):
                return 0
            if exch in {"FRA", "GER", "AMS", "PAR", "MCE"}:
                return 1
            return 2

        tk = sorted(fondos, key=_prioridad_fondo)[0]["symbol"]
        mapa[secid] = tk
        guarda_cache(ruta, mapa)
        return tk
    except Exception:
        return None


def descarga_series(productos_cfg, series=None):
    """Descarga (o lee de la caché) las series que necesitan esos productos."""
    series = {} if series is None else series

    def pide(clave, fn, *args):
        if clave and clave not in series:
            series[clave] = fn(*args)

    def pide_fx(moneda):
        sim = simbolo_fx(moneda)[0]
        pide(sim, descargar_serie, sim)

    for p in productos_cfg:
        f, cod = p.get("fuente"), p.get("codigo")
        if cod and f == "yahoo":
            pide(cod, descargar_serie, cod)
            pide_fx(p.get("moneda"))
        elif cod and f == "morningstar" and "MS:" + cod not in series:
            universo = "]2]0]FOESP$$PEN" if p.get("tipo") == "pension" else "]2]0]FOESP$$ALL"
            ms = descargar_morningstar(cod, universo=universo, avisar_caida=False)
            ident = (p.get("identificador") or "").strip().upper()
            isin_hint = ident if _ES_ISIN.fullmatch(ident) else None
            info_ms = {}
            ft_eur = {}
            if _MS_SERIES_CAIDA or not ms:
                info_ms = _ms_info_secid(cod, isin_hint=isin_hint)
                isin = info_ms.get("isin") or isin_hint
                mon_pref = info_ms.get("moneda") or p.get("moneda")
                if isin:
                    ft_raw, ft_mon = descargar_ft(isin, moneda_preferida=mon_pref)
                    if ft_raw:
                        if ft_mon and ft_mon.upper() != "EUR":
                            pide_fx(ft_mon)
                            ft_eur = en_euros(ft_raw, ft_mon, series)
                        else:
                            ft_eur = ft_raw
            tk = cod + ".F" if cod.startswith("0P") else _yahoo_por_secid(cod, isin_hint=isin_hint)
            yh_eur = {}
            if tk:
                yh_raw = descargar_serie(tk)
                if yh_raw:
                    mon_yh = _moneda_yahoo(tk)
                    if not mon_yh and not tk.endswith(".F"):
                        mon_yh = info_ms.get("moneda") or p.get("moneda")
                    if mon_yh and mon_yh.upper() != "EUR":
                        pide_fx(mon_yh)
                        yh_eur = en_euros(yh_raw, mon_yh, series)
                    else:
                        yh_eur = yh_raw
            nombre_corto = p.get("corto", cod)
            respaldo = (
                combinar_vl(yh_eur, ft_eur, nombre_corto, fuente_prim="Yahoo", fuente_sec="FT")
                if (ft_eur and yh_eur)
                else (yh_eur or ft_eur)
            )
            series["MS:" + cod] = (
                combinar_vl(ms, respaldo, nombre_corto, fuente_prim="Morningstar", fuente_sec="respaldo")
                if (ms and respaldo)
                else (ms or respaldo)
            )
            if _MS_SERIES_CAIDA:
                if not ft_eur and not yh_eur:
                    aviso(
                        f"{nombre_corto}: Morningstar rechaza la API de históricos y no hay respaldo "
                        "en Financial Times ni Yahoo; solo se actualiza el último VL."
                    )
                else:
                    print(f"  ..  {nombre_corto}: Morningstar sin históricos; cubierto con respaldo externo.")
        elif cod and f == "coingecko":
            pide("CG:" + cod, descargar_coingecko, cod)
        if p.get("respaldo"):
            pide(p["respaldo"], descargar_serie, p["respaldo"])
            pide_fx(p.get("respaldoMoneda"))
        if p.get("vivo"):
            pide("CG:" + p["vivo"], descargar_coingecko, p["vivo"])
    return series


def serie_producto(p, carpeta, fresca=False):
    """Precio diario en euros de un producto suelto."""
    configurar_entorno(os.path.join(carpeta, "cache"), sin_red=False, solo_faltan=not fresca, limpiar=False)
    _COTIZACIONES.pop(p.get("id"), None)
    p = dict(p, id=p.get("id") or "_suelto")
    s = precio_eur(p, descarga_series([p]))
    _COTIZACIONES.pop(p["id"], None)
    return s


def serie_cambio(moneda, carpeta):
    """Cambio diario de 'moneda' a euros ({} si es EUR), con caché."""
    configurar_entorno(os.path.join(carpeta, "cache"), sin_red=False, solo_faltan=True, limpiar=False)
    sim = simbolo_fx(moneda)[0]
    return descargar_serie(sim) if sim else {}
