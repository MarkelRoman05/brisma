# -*- coding: utf-8 -*-
"""
seed_poc.py  ·  Generador idempotente de usuarios PoC (Gratis y Pro Foral)
=========================================================================
Uso:
  python3 -m backend.seed_poc [--force]

Crea o actualiza dos cuentas de prueba realistas:
  1. gratis@capitalia.poc  -> Plan Gratis (expired), Madrid (Territorio Común), 7 productos.
  2. pro@capitalia.poc     -> Plan Fundador (active, 12 €/año), Bizkaia (Régimen Foral), 11 productos.

Por seguridad:
  - Aborta si CAPITALIA_BILLING_MODE != 'poc' (salvo --force explícito).
  - Lee las contraseñas de CAPITALIA_POC_FREE_PASSWORD / CAPITALIA_POC_PRO_PASSWORD;
    si no están definidas, genera claves seguras aleatorias y las imprime por consola.
"""

import argparse
import datetime as dt
import secrets
import sys

from . import db, motor, planes, servidor as srv


def _cartera_gratis():
    return {
        "version": 1,
        "titular": "Patrimonio de Ana (PoC Gratis)",
        "moneda": "EUR",
        "hitos": [10000, 25000, 50000],
        "gastoMensual": 1400.0,
        "objetivo": {"activo": True, "importe": 100000, "etiqueta": "Independencia inicial"},
        "productos": [
            {
                "id": "poc_g_msci",
                "nombre": "Fidelity MSCI World Index EUR",
                "corto": "MSCI World",
                "tipo": "fondo",
                "clase": "Renta variable",
                "entidad": "MyInvestor",
                "fuente": "manual",
                "moneda": "EUR",
                "ter": 0.0012,
                "riesgo": 5,
                "slot": 1,
                "largoPlazo": True,
                "exposicion": {
                    "actualizado": "2026-12-01",
                    "fuente": "PoC",
                    "paises": [["Estados Unidos", 70.0], ["Japón", 6.0], ["Reino Unido", 4.0], ["Francia", 3.5], ["Resto", 16.5]],
                    "sectores": [["Tecnología", 24.5], ["Financiero", 15.0], ["Salud", 12.0], ["Industria", 10.5], ["Consumo", 10.0]],
                    "top10": [["Apple", 4.9], ["Microsoft", 4.4], ["Nvidia", 4.1], ["Amazon", 2.8], ["Alphabet", 2.3], ["Meta", 1.9]],
                },
            },
            {
                "id": "poc_g_emerg",
                "nombre": "Vanguard Emerging Markets Stock",
                "corto": "Emergentes",
                "tipo": "fondo",
                "clase": "Renta variable",
                "entidad": "MyInvestor",
                "fuente": "manual",
                "moneda": "EUR",
                "ter": 0.0023,
                "riesgo": 6,
                "slot": 2,
                "largoPlazo": True,
                "exposicion": {
                    "actualizado": "2026-12-01",
                    "fuente": "PoC",
                    "paises": [["China", 28.0], ["India", 19.0], ["Taiwán", 18.0], ["Resto", 35.0]],
                    "sectores": [["Tecnología", 22.0], ["Financiero", 21.0], ["Consumo", 13.0]],
                    "top10": [["TSMC", 8.5], ["Tencent", 4.1], ["Samsung", 3.4], ["Apple", 0.5]],
                },
            },
            {
                "id": "poc_g_ibex",
                "nombre": "Iberdrola S.A.",
                "corto": "Iberdrola",
                "tipo": "accion",
                "clase": "Renta variable",
                "entidad": "DEGIRO",
                "fuente": "manual",
                "moneda": "EUR",
                "riesgo": 5,
                "slot": 3,
                "largoPlazo": True,
            },
            {
                "id": "poc_g_etf_loss",
                "nombre": "ETF Energía Limpia UCITS",
                "corto": "Energía Limpia",
                "tipo": "etf",
                "clase": "Renta variable",
                "entidad": "Trade Republic",
                "fuente": "manual",
                "moneda": "EUR",
                "ter": 0.0065,
                "riesgo": 6,
                "slot": 4,
                "largoPlazo": True,
            },
            {
                "id": "poc_g_monetario",
                "nombre": "Fondo Monetario Euro",
                "corto": "Monetario EUR",
                "tipo": "fondo",
                "clase": "Renta fija",
                "entidad": "MyInvestor",
                "fuente": "manual",
                "moneda": "EUR",
                "ter": 0.0010,
                "riesgo": 1,
                "slot": 5,
                "largoPlazo": False,
            },
            {
                "id": "poc_g_bono",
                "nombre": "Letras del Tesoro 12m",
                "corto": "Letras Tesoro",
                "tipo": "bono",
                "clase": "Renta fija",
                "entidad": "Tesoro Público",
                "fuente": "manual",
                "moneda": "EUR",
                "tae": 2.95,
                "frecuenciaCupon": "vencimiento",
                "fechaEmision": "2026-03-10",
                "fechaVencimiento": "2027-03-10",
                "riesgo": 1,
                "slot": 6,
                "largoPlazo": False,
            },
            {
                "id": "poc_g_cuenta",
                "nombre": "Cuenta Remunerada Principal",
                "corto": "Cuenta EUR",
                "tipo": "efectivo",
                "clase": "Efectivo",
                "entidad": "ING",
                "fuente": "manual",
                "moneda": "EUR",
                "tae": 2.0,
                "slot": 7,
                "largoPlazo": False,
            },
        ],
        "movimientos": [
            {"id": "mg_1", "producto": "poc_g_msci", "fecha": "2025-01-15", "tipo": "compra", "unidades": 100.0, "importe": 10000.0},
            {"id": "mg_2", "producto": "poc_g_msci", "fecha": "2025-06-15", "tipo": "compra", "unidades": 50.0, "importe": 5500.0},
            {"id": "mg_3", "producto": "poc_g_msci", "fecha": "2026-02-20", "tipo": "venta", "unidades": 20.0, "importe": 2600.0},
            {"id": "mg_4", "producto": "poc_g_emerg", "fecha": "2025-03-10", "tipo": "compra", "unidades": 40.0, "importe": 4000.0},
            {"id": "mg_5", "producto": "poc_g_ibex", "fecha": "2025-02-05", "tipo": "compra", "unidades": 400.0, "importe": 5200.0},
            {"id": "mg_6", "producto": "poc_g_ibex", "fecha": "2025-07-15", "tipo": "dividendo", "unidades": 0.0, "importe": 420.0, "retencion": 79.8},
            {"id": "mg_7", "producto": "poc_g_ibex", "fecha": "2026-07-15", "tipo": "dividendo", "unidades": 0.0, "importe": 480.0, "retencion": 91.2},
            {"id": "mg_8", "producto": "poc_g_etf_loss", "fecha": "2025-04-01", "tipo": "compra", "unidades": 100.0, "importe": 3500.0},
            {"id": "mg_9", "producto": "poc_g_etf_loss", "fecha": "2026-04-15", "tipo": "venta", "unidades": 20.0, "importe": 500.0},
            {"id": "mg_10", "producto": "poc_g_monetario", "fecha": "2025-05-01", "tipo": "compra", "unidades": 50.0, "importe": 5000.0},
            {"id": "mg_11", "producto": "poc_g_bono", "fecha": "2026-03-10", "tipo": "compra", "unidades": 5.0, "importe": 5000.0},
        ],
        "valoraciones": [
            {"id": "vg_m1", "producto": "poc_g_msci", "fecha": "2025-01-15", "valor": 10000.0, "aportado": 10000.0},
            {"id": "vg_m2", "producto": "poc_g_msci", "fecha": "2025-06-15", "valor": 16200.0, "aportado": 15500.0},
            {"id": "vg_m3", "producto": "poc_g_msci", "fecha": "2025-12-31", "valor": 17900.0, "aportado": 15500.0},
            {"id": "vg_m4", "producto": "poc_g_msci", "fecha": "2026-06-30", "valor": 16800.0, "aportado": 13500.0},
            {"id": "vg_m5", "producto": "poc_g_msci", "fecha": "2026-12-15", "valor": 18200.0, "aportado": 13500.0},
            {"id": "vg_e1", "producto": "poc_g_emerg", "fecha": "2025-03-10", "valor": 4000.0, "aportado": 4000.0},
            {"id": "vg_e2", "producto": "poc_g_emerg", "fecha": "2026-12-15", "valor": 4380.0, "aportado": 4000.0},
            {"id": "vg_i1", "producto": "poc_g_ibex", "fecha": "2025-02-05", "valor": 5200.0, "aportado": 5200.0},
            {"id": "vg_i2", "producto": "poc_g_ibex", "fecha": "2026-12-15", "valor": 6120.0, "aportado": 5200.0},
            {"id": "vg_l1", "producto": "poc_g_etf_loss", "fecha": "2025-04-01", "valor": 3500.0, "aportado": 3500.0},
            {"id": "vg_l2", "producto": "poc_g_etf_loss", "fecha": "2026-12-15", "valor": 2150.0, "aportado": 2800.0},
            {"id": "vg_mo1", "producto": "poc_g_monetario", "fecha": "2025-05-01", "valor": 5000.0, "aportado": 5000.0},
            {"id": "vg_mo2", "producto": "poc_g_monetario", "fecha": "2026-12-15", "valor": 5240.0, "aportado": 5000.0},
            {"id": "vg_b1", "producto": "poc_g_bono", "fecha": "2026-03-10", "valor": 5000.0, "aportado": 5000.0},
            {"id": "vg_b2", "producto": "poc_g_bono", "fecha": "2026-12-15", "valor": 5110.0, "aportado": 5000.0},
            {"id": "vg_c1", "producto": "poc_g_cuenta", "fecha": "2025-01-15", "valor": 6500.0},
            {"id": "vg_c2", "producto": "poc_g_cuenta", "fecha": "2026-12-15", "valor": 8200.0},
        ],
    }


def _cartera_pro_foral():
    return {
        "version": 1,
        "titular": "Patrimonio de Jon (PoC Pro · Bizkaia)",
        "moneda": "EUR",
        "hitos": [50000, 100000, 200000, 300000],
        "gastoMensual": 2100.0,
        "objetivo": {"activo": True, "importe": 400000, "etiqueta": "Cartera patrimonial Bizkaia"},
        "productos": [
            {
                "id": "poc_p_world",
                "nombre": "Vanguard Global Stock Index EUR",
                "corto": "Global Index",
                "tipo": "fondo",
                "clase": "Renta variable",
                "entidad": "MyInvestor",
                "grupoId": "myinvestor_indexada",
                "grupoNombre": "Cartera Indexada MyInvestor",
                "pesoObjetivo": 70.0,
                "fuente": "manual",
                "moneda": "EUR",
                "ter": 0.0018,
                "riesgo": 5,
                "slot": 1,
                "largoPlazo": True,
                "exposicion": {
                    "actualizado": "2026-12-01",
                    "fuente": "PoC",
                    "paises": [["Estados Unidos", 71.0], ["Japón", 5.8], ["Reino Unido", 3.9], ["Francia", 3.2], ["Alemania", 2.4], ["Resto", 13.7]],
                    "sectores": [["Tecnología", 25.0], ["Financiero", 15.2], ["Salud", 11.8], ["Industria", 10.6], ["Consumo", 10.1]],
                    "top10": [["Apple", 4.8], ["Microsoft", 4.5], ["Nvidia", 4.0], ["Amazon", 2.7], ["Alphabet", 2.2], ["Meta", 1.8], ["Broadcom", 1.4]],
                },
            },
            {
                "id": "poc_p_em",
                "nombre": "iShares Emerging Markets Index",
                "corto": "EM Index",
                "tipo": "fondo",
                "clase": "Renta variable",
                "entidad": "MyInvestor",
                "grupoId": "myinvestor_indexada",
                "grupoNombre": "Cartera Indexada MyInvestor",
                "pesoObjetivo": 15.0,
                "fuente": "manual",
                "moneda": "EUR",
                "ter": 0.0020,
                "riesgo": 6,
                "slot": 2,
                "largoPlazo": True,
                "exposicion": {
                    "actualizado": "2026-12-01",
                    "fuente": "PoC",
                    "paises": [["China", 27.5], ["India", 19.5], ["Taiwán", 18.0], ["Corea del Sur", 11.0], ["Resto", 24.0]],
                    "sectores": [["Tecnología", 23.0], ["Financiero", 21.0], ["Consumo", 12.5]],
                    "top10": [["TSMC", 8.8], ["Tencent", 4.2], ["Samsung", 3.5], ["Apple", 0.4]],
                },
            },
            {
                "id": "poc_p_rf_idx",
                "nombre": "Vanguard Global Bond Index Hedged",
                "corto": "Global Bond",
                "tipo": "fondo",
                "clase": "Renta fija",
                "entidad": "MyInvestor",
                "grupoId": "myinvestor_indexada",
                "grupoNombre": "Cartera Indexada MyInvestor",
                "pesoObjetivo": 15.0,
                "fuente": "manual",
                "moneda": "EUR",
                "ter": 0.0015,
                "riesgo": 2,
                "slot": 3,
                "largoPlazo": True,
            },
            {
                "id": "poc_p_ibe",
                "nombre": "Iberdrola S.A.",
                "corto": "Iberdrola",
                "tipo": "accion",
                "clase": "Renta variable",
                "entidad": "Interactive Brokers",
                "fuente": "manual",
                "moneda": "EUR",
                "riesgo": 5,
                "slot": 4,
                "largoPlazo": True,
            },
            {
                "id": "poc_p_bbva",
                "nombre": "Banco Bilbao Vizcaya Argentaria",
                "corto": "BBVA",
                "tipo": "accion",
                "clase": "Renta variable",
                "entidad": "Interactive Brokers",
                "fuente": "manual",
                "moneda": "EUR",
                "riesgo": 6,
                "slot": 5,
                "largoPlazo": True,
            },
            {
                "id": "poc_p_etf_dist",
                "nombre": "Vanguard FTSE All-World High Div Yield",
                "corto": "VWRL High Div",
                "tipo": "etf",
                "clase": "Renta variable",
                "entidad": "DEGIRO",
                "fuente": "manual",
                "moneda": "EUR",
                "ter": 0.0029,
                "riesgo": 5,
                "slot": 6,
                "largoPlazo": True,
            },
            {
                "id": "poc_p_epsv",
                "nombre": "EPSV Indexa Más Rentabilidad Acciones",
                "corto": "EPSV Acciones",
                "tipo": "pension",
                "clase": "Jubilación",
                "entidad": "Indexa Capital",
                "fuente": "manual",
                "moneda": "EUR",
                "ter": 0.0040,
                "riesgo": 6,
                "slot": 7,
                "largoPlazo": True,
            },
            {
                "id": "poc_p_bono",
                "nombre": "Bono Corporativo Euro IG 2028",
                "corto": "Bono IG 2028",
                "tipo": "bono",
                "clase": "Renta fija",
                "entidad": "Renta 4 Banco",
                "fuente": "manual",
                "moneda": "EUR",
                "cuponAnual": 3.85,
                "tae": 3.70,
                "frecuenciaCupon": "semestral",
                "fechaEmision": "2025-05-15",
                "fechaVencimiento": "2028-05-15",
                "riesgo": 2,
                "slot": 8,
                "largoPlazo": True,
            },
            {
                "id": "poc_p_inm",
                "nombre": "Vivienda en alquiler · Bilbao",
                "corto": "Piso Bilbao",
                "tipo": "inmueble",
                "clase": "Inmuebles",
                "entidad": "Propiedad directa",
                "fuente": "manual",
                "moneda": "EUR",
                "alquilerMensual": 1050.0,
                "gastosAnuales": 1800.0,
                "slot": 9,
                "largoPlazo": True,
            },
            {
                "id": "poc_p_hip",
                "nombre": "Hipoteca Fija Kutxabank",
                "corto": "Hipoteca Bilbao",
                "tipo": "deuda",
                "clase": "Deudas",
                "entidad": "Kutxabank",
                "fuente": "manual",
                "moneda": "EUR",
                "inmuebleId": "poc_p_inm",
                "tipoInteres": 2.45,
                "tipoTasa": "fijo",
                "cuotaMensual": 560.0,
                "fechaVencimiento": "2044-06-01",
                "slot": 10,
                "largoPlazo": True,
            },
            {
                "id": "poc_p_cash",
                "nombre": "Cuenta Remunerada Reserva",
                "corto": "Reserva EUR",
                "tipo": "efectivo",
                "clase": "Efectivo",
                "entidad": "Kutxabank",
                "fuente": "manual",
                "moneda": "EUR",
                "tae": 2.25,
                "slot": 11,
                "largoPlazo": False,
            },
        ],
        "movimientos": [
            {"id": "mp_1", "producto": "poc_p_world", "fecha": "2024-02-01", "tipo": "compra", "unidades": 400.0, "importe": 40000.0},
            {"id": "mp_2", "producto": "poc_p_world", "fecha": "2025-03-01", "tipo": "compra", "unidades": 120.0, "importe": 14000.0},
            {"id": "mp_3", "producto": "poc_p_em", "fecha": "2024-04-10", "tipo": "compra", "unidades": 120.0, "importe": 12000.0},
            {"id": "mp_4", "producto": "poc_p_rf_idx", "fecha": "2024-04-10", "tipo": "compra", "unidades": 120.0, "importe": 12000.0},
            {"id": "mp_5", "producto": "poc_p_ibe", "fecha": "2024-01-20", "tipo": "compra", "unidades": 1500.0, "importe": 17000.0},
            {"id": "mp_6", "producto": "poc_p_bbva", "fecha": "2024-05-15", "tipo": "compra", "unidades": 1200.0, "importe": 12000.0},
            # Dividendos acciones > 1.500 EUR en 2026 (exención foral País Vasco)
            {"id": "mp_7", "producto": "poc_p_ibe", "fecha": "2026-01-25", "tipo": "dividendo", "unidades": 0.0, "importe": 1050.0, "retencion": 199.5},
            {"id": "mp_8", "producto": "poc_p_bbva", "fecha": "2026-04-10", "tipo": "dividendo", "unidades": 0.0, "importe": 850.0, "retencion": 161.5},
            # Dividendo ETF NO entra en la exención de 1.500 EUR
            {"id": "mp_9", "producto": "poc_p_etf_dist", "fecha": "2025-02-01", "tipo": "compra", "unidades": 200.0, "importe": 12000.0},
            {"id": "mp_10", "producto": "poc_p_etf_dist", "fecha": "2026-06-20", "tipo": "dividendo", "unidades": 0.0, "importe": 620.0, "retencion": 117.8},
            # Venta con minusvalía en 2026 (en País Vasco NO compensa dividendos: 0% cruzado)
            {"id": "mp_11", "producto": "poc_p_etf_dist", "fecha": "2026-09-10", "tipo": "venta", "unidades": 40.0, "importe": 1900.0},
            # Aportación EPSV 2026 (tope legal foral 5.000 EUR)
            {"id": "mp_12", "producto": "poc_p_epsv", "fecha": "2025-06-01", "tipo": "compra", "unidades": 100.0, "importe": 4500.0},
            {"id": "mp_13", "producto": "poc_p_epsv", "fecha": "2026-02-15", "tipo": "compra", "unidades": 60.0, "importe": 3200.0},
            # Bono IG
            {"id": "mp_14", "producto": "poc_p_bono", "fecha": "2025-05-15", "tipo": "compra", "unidades": 15.0, "importe": 15000.0},
        ],
        "valoraciones": [
            {"id": "vp_w1", "producto": "poc_p_world", "fecha": "2024-02-01", "valor": 40000.0, "aportado": 40000.0},
            {"id": "vp_w2", "producto": "poc_p_world", "fecha": "2025-03-01", "valor": 58500.0, "aportado": 54000.0},
            {"id": "vp_w3", "producto": "poc_p_world", "fecha": "2026-12-15", "valor": 69800.0, "aportado": 54000.0},
            {"id": "vp_e1", "producto": "poc_p_em", "fecha": "2024-04-10", "valor": 12000.0, "aportado": 12000.0},
            {"id": "vp_e2", "producto": "poc_p_em", "fecha": "2026-12-15", "valor": 13900.0, "aportado": 12000.0},
            {"id": "vp_r1", "producto": "poc_p_rf_idx", "fecha": "2024-04-10", "valor": 12000.0, "aportado": 12000.0},
            {"id": "vp_r2", "producto": "poc_p_rf_idx", "fecha": "2026-12-15", "valor": 12750.0, "aportado": 12000.0},
            {"id": "vp_ib1", "producto": "poc_p_ibe", "fecha": "2024-01-20", "valor": 17000.0, "aportado": 17000.0},
            {"id": "vp_ib2", "producto": "poc_p_ibe", "fecha": "2026-12-15", "valor": 21600.0, "aportado": 17000.0},
            {"id": "vp_bb1", "producto": "poc_p_bbva", "fecha": "2024-05-15", "valor": 12000.0, "aportado": 12000.0},
            {"id": "vp_bb2", "producto": "poc_p_bbva", "fecha": "2026-12-15", "valor": 14800.0, "aportado": 12000.0},
            {"id": "vp_et1", "producto": "poc_p_etf_dist", "fecha": "2025-02-01", "valor": 12000.0, "aportado": 12000.0},
            {"id": "vp_et2", "producto": "poc_p_etf_dist", "fecha": "2026-12-15", "valor": 9100.0, "aportado": 9600.0},
            {"id": "vp_ep1", "producto": "poc_p_epsv", "fecha": "2025-06-01", "valor": 4500.0, "aportado": 4500.0},
            {"id": "vp_ep2", "producto": "poc_p_epsv", "fecha": "2026-12-15", "valor": 8450.0, "aportado": 7700.0},
            {"id": "vp_bo1", "producto": "poc_p_bono", "fecha": "2025-05-15", "valor": 15000.0, "aportado": 15000.0},
            {"id": "vp_bo2", "producto": "poc_p_bono", "fecha": "2026-12-15", "valor": 15450.0, "aportado": 15000.0},
            {"id": "vp_in1", "producto": "poc_p_inm", "fecha": "2024-01-20", "valor": 215000.0, "aportado": 215000.0},
            {"id": "vp_in2", "producto": "poc_p_inm", "fecha": "2026-12-15", "valor": 228000.0, "aportado": 215000.0},
            {"id": "vp_hi1", "producto": "poc_p_hip", "fecha": "2024-01-20", "valor": 124000.0},
            {"id": "vp_hi2", "producto": "poc_p_hip", "fecha": "2026-12-15", "valor": 112000.0},
            {"id": "vp_ca1", "producto": "poc_p_cash", "fecha": "2024-01-20", "valor": 12000.0},
            {"id": "vp_ca2", "producto": "poc_p_cash", "fecha": "2026-12-15", "valor": 16500.0},
        ],
    }


def _upsert_usuario_poc(email, nombre, password, provincia, perfil_fiscal, plan, estado, cfg):
    with db._conectar() as con, con.cursor() as cur:
        cur.execute("SELECT id FROM usuarios WHERE email = %s", (email,))
        fila = cur.fetchone()
    ahora = dt.datetime.now(dt.timezone.utc)
    if fila:
        uid = fila["id"]
        db.actualizar_usuario(uid, nombre=nombre, provincia=provincia, perfil_fiscal=perfil_fiscal)
        if password:
            from werkzeug.security import generate_password_hash
            with db._conectar() as con, con.cursor() as cur:
                cur.execute(
                    "UPDATE usuarios SET password_hash = %s WHERE id = %s",
                    (generate_password_hash(password), uid),
                )
                con.commit()
        accion_txt = "actualizado"
    else:
        u = db.crear_usuario(
            email=email,
            nombre=nombre,
            password=password,
            provincia=provincia,
            plan_inicial=plan,
            estado_inicial=estado,
        )
        uid = u["id"]
        db.actualizar_usuario(uid, provincia=provincia, perfil_fiscal=perfil_fiscal)
        accion_txt = "creado"

    periodo_inicio = ahora if estado == "active" else None
    periodo_fin = (ahora + dt.timedelta(days=365)) if (estado == "active" and plan in ("founding", "pro_anual")) else None
    db.actualizar_suscripcion(
        uid,
        plan=plan,
        estado=estado,
        proveedor="poc",
        trial_fin=None,
        periodo_inicio=periodo_inicio,
        periodo_fin=periodo_fin,
        precio_id="poc_founding_12eur_anio" if plan == "founding" else None,
    )
    db.guardar_cartera(uid, cfg, crear_copia=False)

    u_pub, _ = db.obtener_contexto_usuario(uid)
    ctx_fiscal = {
        "provincia": u_pub["provincia"],
        "regimenFiscal": u_pub["regimenFiscal"],
        "perfilFiscal": u_pub["perfilFiscal"],
    }
    datos = motor.construir(cfg, srv.dir_trabajo_motor(), descargar=False, contexto_fiscal=ctx_fiscal)
    if datos is not None:
        datos["modo"] = "propio"
        datos["preciosActualizados"] = srv._ahora_iso_utc()
    db.guardar_calculado(uid, datos, {"preciosActualizados": srv._ahora_iso_utc()})
    return uid, accion_txt


def main():
    parser = argparse.ArgumentParser(description="Crea/actualiza los 2 usuarios PoC de Capitalia.")
    parser.add_argument("--force", action="store_true", help="Permite ejecutar aunque CAPITALIA_BILLING_MODE != 'poc'.")
    args = parser.parse_args()

    modo = planes.modo_billing()
    if modo != "poc" and not args.force:
        print(f"ERROR: CAPITALIA_BILLING_MODE={modo!r}. Usa modo 'poc' o pasa --force.", file=sys.stderr)
        sys.exit(1)

    if not db.activo():
        print("ERROR: PostgreSQL no está configurado/activo.", file=sys.stderr)
        sys.exit(1)

    db.inicia()
    import os
    pass_free = os.environ.get("CAPITALIA_POC_FREE_PASSWORD") or secrets.token_urlsafe(12)
    pass_pro = os.environ.get("CAPITALIA_POC_PRO_PASSWORD") or secrets.token_urlsafe(12)

    uid_free, st_free = _upsert_usuario_poc(
        email="gratis@capitalia.poc",
        nombre="Ana (PoC Gratis)",
        password=pass_free,
        provincia="madrid",
        perfil_fiscal={"tipoMarginalIrpf": 30, "tienePlanEmpleo": False, "perdidasAnteriores": {}},
        plan="free",
        estado="expired",
        cfg=_cartera_gratis(),
    )

    uid_pro, st_pro = _upsert_usuario_poc(
        email="pro@capitalia.poc",
        nombre="Jon (PoC Pro Foral)",
        password=pass_pro,
        provincia="bizkaia",
        perfil_fiscal={"tipoMarginalIrpf": 40, "tienePlanEmpleo": False, "perdidasAnteriores": {"2024": 320.0}},
        plan="founding",
        estado="active",
        cfg=_cartera_pro_foral(),
    )

    print("\nUsuarios PoC listos:")
    print(f"  1) gratis@capitalia.poc  (id={uid_free}, {st_free})  plan=free/expired  provincia=madrid")
    if not os.environ.get("CAPITALIA_POC_FREE_PASSWORD"):
        print(f"     clave generada: {pass_free}")
    print(f"  2) pro@capitalia.poc     (id={uid_pro}, {st_pro})   plan=founding/active  provincia=bizkaia")
    if not os.environ.get("CAPITALIA_POC_PRO_PASSWORD"):
        print(f"     clave generada: {pass_pro}")
    print()


if __name__ == "__main__":
    main()
