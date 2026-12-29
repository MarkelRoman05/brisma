# -*- coding: utf-8 -*-
"""
planes.py  ·  Catálogo de planes, resolución de acceso y sanitización de payload
================================================================================
Fuente única de verdad para Gratis vs. Capitalia Pro (Plan Fundador y Mensual).
"""

import copy
import datetime as dt
import math
import os

from flask import jsonify

LIMITES_FREE = {
    "maxProductos": 8,
    "maxMesesCierre": 3,
    "maxMesesGastos": 3,
    "maxCategoriasGastos": 20,
    "maxCopiasRestaurables": 2,
    "preciosVivo": False,
    "exportarWebHtml": False,
    "importadorMyInvestor": False,
    "carteraLoteYRebalanceo": False,
    "rendimientoPro": False,
    "xrayPro": False,
    "fiscalidadPro": False,
    "dividendosPro": False,
    "especializadosPro": False,
    "gastosPro": False,
}

DIAS_GRACIA_PAST_DUE = 7

CATALOGO_PLANES = [
    {
        "id": "free",
        "nombre": "Gratis",
        "precio": 0.0,
        "precioTexto": "0 €",
        "periodicidad": "para siempre",
        "equivalente": None,
        "badge": None,
        "destacado": False,
        "descripcion": "Para empezar a ordenar tu patrimonio y medir tu rentabilidad anual.",
        "prestaciones": [
            "Hasta 8 productos activos",
            "Cierre mensual y Mis gastos de los últimos 3 meses",
            "Hasta 20 categorías personalizadas de gasto y gastos fijos automáticos",
            "Rentabilidad año a año (TWR)",
            "Régimen fiscal detectado y vista previa de oportunidades",
            "Importación por plantilla Excel / CSV y prompt IA manual",
            "Descarga de copia de seguridad JSON siempre gratis",
            "Restauración de las 2 copias en nube más recientes",
        ],
    },
    {
        "id": "founding",
        "nombre": "Pro · Plan Fundador",
        "precio": 12.0,
        "precioTexto": "12 €/año",
        "periodicidad": "facturado anualmente",
        "equivalente": "1 €/mes",
        "badge": "Ahorra 66 % · Primeros 200 usuarios",
        "destacado": True,
        "descripcion": "Precio bloqueado de por vida para los primeros 200 inversores de Capitalia.",
        "prestaciones": [
            "Productos y carteras indexadas ilimitadas",
            "Precios en tiempo real y cierre mensual histórico completo",
            "Mis gastos Pro: histórico completo, evolución 12m, presupuestos y CSV",
            "Fiscalidad IRPF completa (Territorio Común + Foral País Vasco y Navarra)",
            "Exención 1.500 € acciones PV, arrastre 4 años y Tax-Loss Harvesting",
            "Dividendos, ingresos pasivos y calendario de próximos 12 meses",
            "X-Ray completo (países, sectores, divisas, solapamientos y alertas)",
            "Heatmap, comparador vs indexados, drawdown, riesgo y test de estrés",
            "Módulos especializados: renta fija, EPSV/pensiones, hipotecas y rebalanceo",
            "Importador automático CSV de MyInvestor y exportación HTML offline",
            "Historial completo de copias de seguridad en nuestra base de datos",
        ],
    },
    {
        "id": "pro_mensual",
        "nombre": "Pro · Mensual",
        "precio": 2.99,
        "precioTexto": "2,99 €/mes",
        "periodicidad": "facturado mensualmente",
        "equivalente": "Sin permanencia",
        "badge": None,
        "destacado": False,
        "descripcion": "Todo Capitalia Pro con flexibilidad total mes a mes.",
        "prestaciones": [
            "Todas las funciones de Capitalia Pro incluidas",
            "Fiscalidad IRPF Común + Foral País Vasco y Navarra",
            "Sin compromiso anual: cancela cuando quieras",
        ],
    },
]


def _lee_env_local(clave):
    raiz = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    ruta = os.path.join(raiz, ".env")
    if not os.path.exists(ruta):
        return None
    try:
        with open(ruta, "r", encoding="utf-8") as f:
            for linea in f:
                linea = linea.strip()
                if not linea or linea.startswith("#") or "=" not in linea:
                    continue
                k, v = linea.split("=", 1)
                if k.strip() == clave:
                    return v.strip().strip("'").strip('"')
    except OSError:
        return None
    return None


def modo_billing():
    """Devuelve el modo de facturación configurado: 'poc' | 'stripe' | 'disabled'."""
    val = os.environ.get("CAPITALIA_BILLING_MODE")
    if val is None:
        val = _lee_env_local("CAPITALIA_BILLING_MODE")
    norm = (val or "poc").strip().lower()
    if norm in ("poc", "stripe", "disabled"):
        return norm
    return "disabled"


def _a_datetime_utc(valor):
    if valor is None:
        return None
    if isinstance(valor, dt.datetime):
        if valor.tzinfo is None:
            return valor.replace(tzinfo=dt.timezone.utc)
        return valor.astimezone(dt.timezone.utc)
    if isinstance(valor, str):
        try:
            s = valor.replace("Z", "+00:00")
            parsed = dt.datetime.fromisoformat(s)
            if parsed.tzinfo is None:
                parsed = parsed.replace(tzinfo=dt.timezone.utc)
            return parsed.astimezone(dt.timezone.utc)
        except ValueError:
            return None
    return None


def _iso_utc(valor):
    d = _a_datetime_utc(valor)
    return d.isoformat() if d else None


def evaluar_suscripcion(sub, db_activo=True):
    """Resuelve los derechos de acceso efectivos a partir de una fila de `suscripciones`."""
    modo = modo_billing()
    if not db_activo:
        return {
            "plan": "local",
            "estado": "active",
            "proveedor": "local",
            "esPro": True,
            "enTrial": False,
            "diasTrialRestantes": 0,
            "esFundador": False,
            "trialFin": None,
            "periodoInicio": None,
            "periodoFin": None,
            "cancelarAlFinal": False,
            "actualizado": None,
            "limites": None,
            "modoBilling": modo,
        }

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
            "limites": dict(LIMITES_FREE),
            "modoBilling": modo,
        }

    if isinstance(sub, dict) and "esPro" in sub and "modoBilling" in sub:
        return sub

    plan = sub.get("plan") or "free"
    estado = sub.get("estado") or "expired"
    trial_fin = _a_datetime_utc(sub.get("trial_fin"))
    actualizado = _a_datetime_utc(sub.get("actualizado"))
    en_trial = False
    dias_rest = 0

    if estado == "active":
        es_pro = True
    elif estado == "trialing":
        if trial_fin and trial_fin > ahora:
            en_trial = True
            dias_rest = max(1, math.ceil((trial_fin - ahora).total_seconds() / 86400.0))
            es_pro = True
        else:
            estado = "expired"
            es_pro = False
    elif estado == "past_due":
        if actualizado and (actualizado + dt.timedelta(days=DIAS_GRACIA_PAST_DUE)) > ahora:
            es_pro = True
        else:
            es_pro = False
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
        "trialFin": _iso_utc(trial_fin),
        "periodoInicio": _iso_utc(sub.get("periodo_inicio")),
        "periodoFin": _iso_utc(sub.get("periodo_fin")),
        "cancelarAlFinal": bool(sub.get("cancelar_al_final", False)),
        "actualizado": _iso_utc(actualizado),
        "limites": None if es_pro else dict(LIMITES_FREE),
        "modoBilling": modo,
    }


def respuesta_requiere_pro(feature, mensaje):
    """Construye la respuesta estándar HTTP 402 Payment Required para endpoints Pro."""
    return (
        jsonify(
            ok=False,
            codigo="REQUIERE_PRO",
            feature=feature,
            error=mensaje,
            errores=[mensaje],
        ),
        402,
    )


def aplicar_gating_panel(datos, sub_eval):
    """
    Recorta en servidor los bloques Pro cuando el usuario está en plan Gratis,
    conservando resúmenes teaser reales para la interfaz sin exponer detalles en JSON.
    Nunca muta el diccionario original almacenado en caché de PostgreSQL.
    """
    if datos is None:
        return None
    es_pro = bool((sub_eval or {}).get("esPro", False))
    out = copy.deepcopy(datos)
    out["planAcceso"] = {
        "esPro": es_pro,
        "plan": (sub_eval or {}).get("plan", "free"),
        "estado": (sub_eval or {}).get("estado", "expired"),
        "enTrial": bool((sub_eval or {}).get("enTrial", False)),
        "diasTrialRestantes": int((sub_eval or {}).get("diasTrialRestantes", 0) or 0),
        "esFundador": bool((sub_eval or {}).get("esFundador", False)),
        "limites": None if es_pro else dict(LIMITES_FREE),
    }

    if es_pro:
        out["resumenMensualOcultos"] = 0
        return out

    # 1. Cierre mensual: últimos 3 meses
    rm = out.get("resumenMensual") or []
    max_meses = LIMITES_FREE["maxMesesCierre"]
    if len(rm) > max_meses:
        out["resumenMensualOcultos"] = len(rm) - max_meses
        out["resumenMensual"] = rm[-max_meses:]
    else:
        out["resumenMensualOcultos"] = 0

    # 2. Fiscalidad: conservar régimen y teasers agregados; ocultar FIFO y TLH detallado
    fis = out.get("fiscalidad")
    if isinstance(fis, dict):
        pl = fis.get("plusvaliaLatente") or {}
        tlh = fis.get("taxLossHarvesting") or []
        ahorros = [float(x["ahorroFiscalEstimado"]) for x in tlh if x.get("ahorroFiscalEstimado") is not None]
        por_anio_resumen = [
            {
                "anio": a.get("anio"),
                "numOperaciones": len(a.get("operaciones") or []),
                "tieneDatos": True,
                "ganancias": None,
                "perdidas": None,
                "saldoGananciasPerdidas": None,
                "dividendosBrutos": None,
                "retenciones": None,
                "compensacionAplicada": None,
                "baseAhorroNeta": None,
                "impuestoEstimado": None,
                "cuotaDiferencial": None,
                "operaciones": [],
            }
            for a in (fis.get("porAnio") or [])
        ]
        out["fiscalidad"] = {
            "regimen": fis.get("regimen"),
            "plusvaliaLatente": {
                "bruta": pl.get("bruta", 0.0),
                "impuestoSiLiquidaHoy": None,
                "patrimonioNetoFiscal": None,
            },
            "porAnio": por_anio_resumen,
            "taxLossHarvesting": [],
            "tlhTeaser": {
                "cantidad": len(tlh),
                "ahorroEstimadoTotal": round(sum(ahorros), 2) if ahorros else None,
            },
            "bloqueadoPro": True,
        }

    # 3. Dividendos: solo totales anuales estimados
    div = out.get("dividendos")
    if isinstance(div, dict):
        ing = div.get("ingresosPasivos") or {}
        out["dividendos"] = {
            "totalHistorico": div.get("totalHistorico", 0.0),
            "totalNetoHistorico": div.get("totalNetoHistorico", 0.0),
            "anioActual": div.get("anioActual", 0.0),
            "ultimos12Meses": div.get("ultimos12Meses", 0.0),
            "mediaMensual12m": 0.0,
            "yieldCartera": 0.0,
            "yieldOnCost": 0.0,
            "porMes": [],
            "porAnio": [],
            "porProducto": [],
            "ingresosPasivos": {
                "anualTotal": ing.get("anualTotal", 0.0),
                "dividendos12m": 0.0,
                "interesesRentaFija": 0.0,
                "alquileresAnuales": 0.0,
                "mediaMensual": 0.0,
            },
            "proximosCobros": [],
            "proximosCobrosPorMes": [],
            "bloqueadoPro": True,
        }

    # 4. X-Ray: solo Top 3 empresas + cobertura + conteos teaser
    xr = out.get("xray")
    if isinstance(xr, dict):
        top = xr.get("topEmpresas") or []
        out["xray"] = {
            "paises": [],
            "sectores": [],
            "divisas": [],
            "alertas": [],
            "coberturaExpoPct": xr.get("coberturaExpoPct", 0.0),
            "topEmpresas": top[:3],
            "totalEmpresasDetectadas": len(top),
            "numSolapamientos": sum(1 for e in top if e.get("solapado")),
            "desgloseFxTotal": None,
            "bloqueadoPro": True,
        }

    # 5. Comisiones: solo TER ponderado y coste anual
    com = out.get("comisiones")
    if isinstance(com, dict):
        out["comisiones"] = {
            "lineas": [],
            "anual": com.get("anual", 0.0),
            "base": com.get("base", 0.0),
            "terPonderado": com.get("terPonderado"),
            "compraventaPagada": com.get("compraventaPagada", 0.0),
            "impacto10a": None,
            "impacto20a": None,
            "tasaReferencia": com.get("tasaReferencia", 0.07),
            "bloqueadoPro": True,
        }

    # 6. Analítica avanzada de rendimiento y streaming en vivo
    out["heatmapMensual"] = []
    out["comparacion"] = None
    out["comparador"] = []
    out["serieDrawdown"] = []
    out["dispersionActivos"] = []
    out["estres"] = []
    out["vivo"] = None

    # 7. Módulos especializados: conservar solo contadores y etiqueta legal de previsión
    esp = out.get("especializados")
    if isinstance(esp, dict):
        pen = esp.get("pensiones") or {}
        inm = esp.get("inmobiliario") or {}
        out["especializados"] = {
            "rentaFija": [],
            "numRentaFija": len(esp.get("rentaFija") or []),
            "pensiones": {
                "etiqueta": pen.get("etiqueta") or "Planes de pensiones",
                "limiteLegalReferencia": pen.get("limiteLegalReferencia", 1500.0),
                "items": [],
                "totalAportadoAnio": 0.0,
                "totalLimiteAnual": 0.0,
                "totalMargenRestante": 0.0,
                "totalAhorroEstimado": None,
            },
            "numPensiones": len(pen.get("items") or []),
            "inmobiliario": {
                "inmuebles": [],
                "hipotecasSueltas": [],
            },
            "numInmuebles": len(inm.get("inmuebles") or []),
            "bloqueadoPro": True,
        }

    return out


def aplicar_gating_gastos(payload, sub_eval):
    """
    Recorta en servidor las funciones Pro de Mis gastos para el plan Gratis:
      - `mesesDisponibles`: últimos 3 meses (`maxMesesGastos`)
      - Oculta `presupuestoMensual`, `progresoPresupuesto` y `superado`
      - Vacía `evolucionMensual` y devuelve `evolucionTeaser`
    Nunca muta el diccionario de entrada.
    """
    if payload is None:
        return None
    es_pro = bool((sub_eval or {}).get("esPro", False))
    out = copy.deepcopy(payload)
    out["planAcceso"] = {
        "esPro": es_pro,
        "plan": (sub_eval or {}).get("plan", "free"),
        "estado": (sub_eval or {}).get("estado", "expired"),
        "enTrial": bool((sub_eval or {}).get("enTrial", False)),
        "diasTrialRestantes": int((sub_eval or {}).get("diasTrialRestantes", 0) or 0),
        "esFundador": bool((sub_eval or {}).get("esFundador", False)),
        "limites": None if es_pro else dict(LIMITES_FREE),
    }

    if es_pro:
        out["mesesOcultos"] = 0
        out["bloqueadoPro"] = False
        out["evolucionTeaser"] = None
        return out

    meses = list(out.get("mesesDisponibles") or [])
    max_meses = LIMITES_FREE["maxMesesGastos"]
    if len(meses) > max_meses:
        out["mesesOcultos"] = len(meses) - max_meses
        out["mesesDisponibles"] = meses[-max_meses:]
    else:
        out["mesesOcultos"] = 0

    for cat in out.get("categorias") or []:
        cat["presupuestoMensual"] = None

    resumen = out.get("resumen")
    if isinstance(resumen, dict):
        for item in resumen.get("porCategoria") or []:
            item["presupuestoMensual"] = None
            item["progresoPresupuesto"] = None
            item["superado"] = False

    evo = out.get("evolucionMensual") or []
    meses_con_datos = sum(1 for p in evo if (p.get("total") or 0) > 0)
    out["evolucionMensual"] = []
    out["evolucionTeaser"] = {"mesesConDatos": meses_con_datos}
    out["bloqueadoPro"] = True
    return out
