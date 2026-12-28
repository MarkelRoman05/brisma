# -*- coding: utf-8 -*-
"""
fiscalidad_regimenes.py  ·  Regímenes fiscales IRPF en España (Común + Forales)
===============================================================================
Fuente única de verdad para:
  - Catálogo de provincias españolas (+ Ceuta, Melilla y extranjero).
  - Resolución del régimen fiscal a partir de la provincia de residencia.
  - Tramos versionados por (regimen, anio) de la Base del Ahorro.
  - Reglas específicas (exención de dividendos de acciones en País Vasco,
    compensación cruzada pérdidas-dividendos, límites de previsión social/EPSV
    y programa oficial de la Hacienda correspondiente).
"""

import datetime as dt
import math

PROVINCIAS_ESPANA = [
    {"codigo": "araba", "nombre": "Álava / Araba", "comunidad": "País Vasco", "regimen": "pais_vasco_araba"},
    {"codigo": "albacete", "nombre": "Albacete", "comunidad": "Castilla-La Mancha", "regimen": "comun"},
    {"codigo": "alicante", "nombre": "Alicante / Alacant", "comunidad": "Comunitat Valenciana", "regimen": "comun"},
    {"codigo": "almeria", "nombre": "Almería", "comunidad": "Andalucía", "regimen": "comun"},
    {"codigo": "asturias", "nombre": "Asturias", "comunidad": "Principado de Asturias", "regimen": "comun"},
    {"codigo": "avila", "nombre": "Ávila", "comunidad": "Castilla y León", "regimen": "comun"},
    {"codigo": "badajoz", "nombre": "Badajoz", "comunidad": "Extremadura", "regimen": "comun"},
    {"codigo": "barcelona", "nombre": "Barcelona", "comunidad": "Cataluña", "regimen": "comun"},
    {"codigo": "bizkaia", "nombre": "Bizkaia / Vizcaya", "comunidad": "País Vasco", "regimen": "pais_vasco_bizkaia"},
    {"codigo": "burgos", "nombre": "Burgos", "comunidad": "Castilla y León", "regimen": "comun"},
    {"codigo": "caceres", "nombre": "Cáceres", "comunidad": "Extremadura", "regimen": "comun"},
    {"codigo": "cadiz", "nombre": "Cádiz", "comunidad": "Andalucía", "regimen": "comun"},
    {"codigo": "cantabria", "nombre": "Cantabria", "comunidad": "Cantabria", "regimen": "comun"},
    {"codigo": "castellon", "nombre": "Castellón / Castelló", "comunidad": "Comunitat Valenciana", "regimen": "comun"},
    {"codigo": "ceuta", "nombre": "Ceuta", "comunidad": "Ceuta", "regimen": "comun"},
    {"codigo": "ciudad_real", "nombre": "Ciudad Real", "comunidad": "Castilla-La Mancha", "regimen": "comun"},
    {"codigo": "cordoba", "nombre": "Córdoba", "comunidad": "Andalucía", "regimen": "comun"},
    {"codigo": "cuenca", "nombre": "Cuenca", "comunidad": "Castilla-La Mancha", "regimen": "comun"},
    {"codigo": "gipuzkoa", "nombre": "Gipuzkoa / Guipúzcoa", "comunidad": "País Vasco", "regimen": "pais_vasco_gipuzkoa"},
    {"codigo": "girona", "nombre": "Girona", "comunidad": "Cataluña", "regimen": "comun"},
    {"codigo": "granada", "nombre": "Granada", "comunidad": "Andalucía", "regimen": "comun"},
    {"codigo": "guadalajara", "nombre": "Guadalajara", "comunidad": "Castilla-La Mancha", "regimen": "comun"},
    {"codigo": "huelva", "nombre": "Huelva", "comunidad": "Andalucía", "regimen": "comun"},
    {"codigo": "huesca", "nombre": "Huesca", "comunidad": "Aragón", "regimen": "comun"},
    {"codigo": "illes_balears", "nombre": "Illes Balears", "comunidad": "Illes Balears", "regimen": "comun"},
    {"codigo": "jaen", "nombre": "Jaén", "comunidad": "Andalucía", "regimen": "comun"},
    {"codigo": "a_coruna", "nombre": "A Coruña", "comunidad": "Galicia", "regimen": "comun"},
    {"codigo": "la_rioja", "nombre": "La Rioja", "comunidad": "La Rioja", "regimen": "comun"},
    {"codigo": "las_palmas", "nombre": "Las Palmas", "comunidad": "Canarias", "regimen": "comun"},
    {"codigo": "leon", "nombre": "León", "comunidad": "Castilla y León", "regimen": "comun"},
    {"codigo": "lleida", "nombre": "Lleida", "comunidad": "Cataluña", "regimen": "comun"},
    {"codigo": "lugo", "nombre": "Lugo", "comunidad": "Galicia", "regimen": "comun"},
    {"codigo": "madrid", "nombre": "Madrid", "comunidad": "Comunidad de Madrid", "regimen": "comun"},
    {"codigo": "malaga", "nombre": "Málaga", "comunidad": "Andalucía", "regimen": "comun"},
    {"codigo": "melilla", "nombre": "Melilla", "comunidad": "Melilla", "regimen": "comun"},
    {"codigo": "murcia", "nombre": "Murcia", "comunidad": "Región de Murcia", "regimen": "comun"},
    {"codigo": "navarra", "nombre": "Navarra", "comunidad": "Comunidad Foral de Navarra", "regimen": "navarra"},
    {"codigo": "ourense", "nombre": "Ourense", "comunidad": "Galicia", "regimen": "comun"},
    {"codigo": "palencia", "nombre": "Palencia", "comunidad": "Castilla y León", "regimen": "comun"},
    {"codigo": "pontevedra", "nombre": "Pontevedra", "comunidad": "Galicia", "regimen": "comun"},
    {"codigo": "salamanca", "nombre": "Salamanca", "comunidad": "Castilla y León", "regimen": "comun"},
    {"codigo": "santa_cruz_tenerife", "nombre": "Santa Cruz de Tenerife", "comunidad": "Canarias", "regimen": "comun"},
    {"codigo": "segovia", "nombre": "Segovia", "comunidad": "Castilla y León", "regimen": "comun"},
    {"codigo": "sevilla", "nombre": "Sevilla", "comunidad": "Andalucía", "regimen": "comun"},
    {"codigo": "soria", "nombre": "Soria", "comunidad": "Castilla y León", "regimen": "comun"},
    {"codigo": "tarragona", "nombre": "Tarragona", "comunidad": "Cataluña", "regimen": "comun"},
    {"codigo": "teruel", "nombre": "Teruel", "comunidad": "Aragón", "regimen": "comun"},
    {"codigo": "toledo", "nombre": "Toledo", "comunidad": "Castilla-La Mancha", "regimen": "comun"},
    {"codigo": "valencia", "nombre": "Valencia / València", "comunidad": "Comunitat Valenciana", "regimen": "comun"},
    {"codigo": "valladolid", "nombre": "Valladolid", "comunidad": "Castilla y León", "regimen": "comun"},
    {"codigo": "zamora", "nombre": "Zamora", "comunidad": "Castilla y León", "regimen": "comun"},
    {"codigo": "zaragoza", "nombre": "Zaragoza", "comunidad": "Aragón", "regimen": "comun"},
    {"codigo": "extranjero", "nombre": "Residente fuera de España", "comunidad": "Extranjero", "regimen": "extranjero"},
]

_PROVINCIAS_POR_CODIGO = {p["codigo"]: p for p in PROVINCIAS_ESPANA}

_TRAMOS_COMUN_2025 = (
    (6000.0, 0.19),
    (50000.0, 0.21),
    (200000.0, 0.23),
    (300000.0, 0.27),
    (math.inf, 0.28),
)

_TRAMOS_COMUN_2026 = (
    (6000.0, 0.19),
    (50000.0, 0.21),
    (200000.0, 0.23),
    (300000.0, 0.27),
    (math.inf, 0.30),
)

_TRAMOS_PV_2025 = (
    (2500.0, 0.20),
    (10000.0, 0.21),
    (15000.0, 0.22),
    (30000.0, 0.23),
    (math.inf, 0.25),
)

_TRAMOS_PV_2026 = (
    (7500.0, 0.19),
    (15000.0, 0.20),
    (30000.0, 0.22),
    (50000.0, 0.24),
    (90000.0, 0.255),
    (120000.0, 0.26),
    (240000.0, 0.265),
    (300000.0, 0.27),
    (math.inf, 0.28),
)

_TRAMOS_NAVARRA = (
    (6000.0, 0.20),
    (10000.0, 0.22),
    (15000.0, 0.24),
    (200000.0, 0.26),
    (300000.0, 0.27),
    (math.inf, 0.28),
)

_META_REGIMEN = {
    "comun": {
        "nombre": "Territorio Común (AEAT)",
        "hacienda": "Agencia Estatal de Administración Tributaria (AEAT)",
        "programaOficial": "Renta Web (AEAT)",
        "soportado": True,
        "esForal": False,
        "exencionDividendosAcciones": 0.0,
        "pctCompensacionDividendos": 0.25,
        "limitePensionIndividual": 1500.0,
        "limitePensionConjunto": 10000.0,
        "etiquetaPrevision": "Planes de pensiones",
    },
    "pais_vasco_bizkaia": {
        "nombre": "Régimen Foral · País Vasco (Bizkaia)",
        "hacienda": "Hacienda Foral de Bizkaia",
        "programaOficial": "Rentanet (Bizkaia)",
        "soportado": True,
        "esForal": True,
        "exencionDividendosAcciones": 1500.0,
        "pctCompensacionDividendos": 0.0,
        "limitePensionIndividual": 5000.0,
        "limitePensionConjunto": 10000.0,
        "etiquetaPrevision": "EPSV y planes de pensiones",
    },
    "pais_vasco_gipuzkoa": {
        "nombre": "Régimen Foral · País Vasco (Gipuzkoa)",
        "hacienda": "Hacienda Foral de Gipuzkoa",
        "programaOficial": "Zergabidea (Gipuzkoa)",
        "soportado": True,
        "esForal": True,
        "exencionDividendosAcciones": 1500.0,
        "pctCompensacionDividendos": 0.0,
        "limitePensionIndividual": 5000.0,
        "limitePensionConjunto": 10000.0,
        "etiquetaPrevision": "EPSV y planes de pensiones",
    },
    "pais_vasco_araba": {
        "nombre": "Régimen Foral · País Vasco (Álava)",
        "hacienda": "Hacienda Foral de Álava",
        "programaOficial": "Rentafácil (Álava)",
        "soportado": True,
        "esForal": True,
        "exencionDividendosAcciones": 1500.0,
        "pctCompensacionDividendos": 0.0,
        "limitePensionIndividual": 5000.0,
        "limitePensionConjunto": 10000.0,
        "etiquetaPrevision": "EPSV y planes de pensiones",
    },
    "navarra": {
        "nombre": "Régimen Foral · Navarra",
        "hacienda": "Hacienda Foral de Navarra",
        "programaOficial": "Hacienda Foral de Navarra",
        "soportado": True,
        "esForal": True,
        "exencionDividendosAcciones": 0.0,
        "pctCompensacionDividendos": 0.25,
        "limitePensionIndividual": 1500.0,
        "limitePensionConjunto": 10000.0,
        "etiquetaPrevision": "Planes de pensiones",
    },
    "extranjero": {
        "nombre": "Residente fuera de España",
        "hacienda": "Jurisdicción fiscal extranjera",
        "programaOficial": "No aplicable",
        "soportado": False,
        "esForal": False,
        "exencionDividendosAcciones": 0.0,
        "pctCompensacionDividendos": 0.0,
        "limitePensionIndividual": 0.0,
        "limitePensionConjunto": 0.0,
        "etiquetaPrevision": "Planes de pensiones",
    },
}


def listar_provincias():
    """Devuelve una copia del catálogo ordenado de provincias."""
    return [dict(p) for p in PROVINCIAS_ESPANA]


def validar_provincia(codigo, permitir_vacio=True):
    """Normaliza y valida el slug de provincia contra el catálogo oficial."""
    norm = (codigo or "").strip().lower()
    if not norm:
        if permitir_vacio:
            return ""
        raise ValueError("Debes seleccionar una provincia de residencia fiscal.")
    if norm not in _PROVINCIAS_POR_CODIGO:
        raise ValueError("La provincia seleccionada no es válida.")
    return norm


def resolver_regimen(provincia):
    """Deriva el código de régimen fiscal a partir del slug de provincia."""
    norm = (provincia or "").strip().lower()
    if not norm:
        return "comun"
    entrada = _PROVINCIAS_POR_CODIGO.get(norm)
    return entrada["regimen"] if entrada else "comun"


def nombre_regimen(regimen):
    """Devuelve el nombre legible del régimen fiscal."""
    meta = _META_REGIMEN.get(regimen or "comun") or _META_REGIMEN["comun"]
    return meta["nombre"]


def sanitizar_perfil_fiscal(perfil, anio_ref=None):
    """Valida y limpia el JSON opcional `perfil_fiscal` del usuario."""
    if not isinstance(perfil, dict):
        return {"tipoMarginalIrpf": None, "tienePlanEmpleo": False, "perdidasAnteriores": {}}

    anio_base = int(anio_ref) if anio_ref else dt.date.today().year
    tipo_marg_raw = perfil.get("tipoMarginalIrpf")
    tipo_marg = None
    if tipo_marg_raw is not None and tipo_marg_raw != "" and not isinstance(tipo_marg_raw, bool):
        try:
            val = float(str(tipo_marg_raw).replace(",", "."))
            if not math.isnan(val) and not math.isinf(val) and 0.0 <= val <= 60.0:
                tipo_marg = round(val, 2)
        except (TypeError, ValueError):
            tipo_marg = None

    tiene_plan_empleo = bool(perfil.get("tienePlanEmpleo", False))

    perdidas_raw = perfil.get("perdidasAnteriores")
    perdidas = {}
    if isinstance(perdidas_raw, dict):
        for k, v in perdidas_raw.items():
            sk = str(k).strip()
            if not sk.isdigit():
                continue
            yk = int(sk)
            if not (anio_base - 4 <= yk <= anio_base - 1):
                continue
            if v is None or v == "" or isinstance(v, bool):
                continue
            try:
                imp = float(str(v).replace(",", "."))
            except (TypeError, ValueError):
                continue
            if not math.isnan(imp) and not math.isinf(imp) and imp > 0.0:
                perdidas[str(yk)] = round(imp, 2)

    return {
        "tipoMarginalIrpf": tipo_marg,
        "tienePlanEmpleo": tiene_plan_empleo,
        "perdidasAnteriores": dict(sorted(perdidas.items())),
    }


def obtener_reglas_ejercicio(regimen, anio=None):
    """Devuelve las reglas y tramos aplicables a `(regimen, anio)`."""
    cod = regimen if regimen in _META_REGIMEN else "comun"
    meta = dict(_META_REGIMEN[cod])
    anio_int = int(anio) if anio is not None else None

    if cod == "comun":
        tramos = _TRAMOS_COMUN_2025 if (anio_int is not None and anio_int <= 2025) else _TRAMOS_COMUN_2026
    elif cod in ("pais_vasco_bizkaia", "pais_vasco_gipuzkoa", "pais_vasco_araba"):
        tramos = _TRAMOS_PV_2025 if (anio_int is not None and anio_int <= 2025) else _TRAMOS_PV_2026
    elif cod == "navarra":
        tramos = _TRAMOS_NAVARRA
    else:
        tramos = ()

    meta["codigo"] = cod
    meta["tramos"] = tramos
    return meta


def serializar_tramos(tramos):
    """Convierte la tupla de tramos `(limite, tipo)` en lista JSON-safe."""
    return [[None if math.isinf(lim) else lim, tipo] for lim, tipo in (tramos or ())]
