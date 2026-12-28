# -*- coding: utf-8 -*-
"""Pruebas de suscripciones, Reverse Trial, límites Free y gating en servidor."""

import datetime as dt
import hashlib
import hmac
import json
import os
import unittest
import uuid
from unittest.mock import patch

from . import db, planes, servidor as srv


class BillingYGatingTests(unittest.TestCase):
    def setUp(self):
        if not db.activo():
            self.skipTest("PostgreSQL no disponible")
        db.inicia()
        self.email = f"bill-{uuid.uuid4().hex[:12]}@example.com"
        self.clave = "clavevalida123"
        self.u = db.crear_usuario(self.email, "Billing Test", self.clave, provincia="madrid")
        self.uid = self.u["id"]
        self.client = srv.app.test_client()
        self.headers = {"X-Capitalia-CSRF": "1"}

    def tearDown(self):
        if getattr(self, "uid", None) and db.activo():
            with db._conectar() as con, con.cursor() as cur:
                cur.execute("DELETE FROM usuarios WHERE id = %s", (self.uid,))
                con.commit()

    def _login(self):
        r = self.client.post("/api/auth/login", json={"email": self.email, "clave": self.clave}, headers=self.headers)
        self.assertEqual(r.status_code, 200)

    def _set_free(self):
        db.actualizar_suscripcion(self.uid, plan="free", estado="expired", proveedor="poc")

    def _set_pro(self, plan="founding"):
        ahora = dt.datetime.now(dt.timezone.utc)
        db.actualizar_suscripcion(
            self.uid, plan=plan, estado="active", proveedor="poc",
            periodo_inicio=ahora, periodo_fin=ahora + dt.timedelta(days=365),
        )

    def _crear_cartera_n_productos(self, n):
        productos = []
        valoraciones = []
        for i in range(1, n + 1):
            pid = f"p{i}"
            productos.append({
                "id": pid, "nombre": f"Producto {i}", "corto": f"Prod {i}",
                "tipo": "efectivo", "fuente": "manual", "moneda": "EUR", "slot": ((i - 1) % 12) + 1,
            })
            valoraciones.append({
                "id": f"v{i}", "producto": pid, "fecha": "2026-03-01", "valor": 1000.0 * i,
            })
        cfg = {"version": 1, "titular": "Cartera Billing", "productos": productos, "movimientos": [], "valoraciones": valoraciones}
        db.guardar_cartera(self.uid, cfg, crear_copia=False)
        return cfg

    def test_reverse_trial_14_dias_y_expiracion(self):
        sub = db.obtener_suscripcion(self.uid)
        self.assertEqual(sub["estado"], "trialing")
        self.assertTrue(sub["esPro"])
        self.assertTrue(sub["enTrial"])
        self.assertGreaterEqual(sub["diasTrialRestantes"], 13)

        # Forzar trial expirado en el pasado -> debe pasar a expired / esPro == False
        pasado = dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=2)
        db.actualizar_suscripcion(self.uid, plan="free", estado="trialing", trial_fin=pasado)
        sub_exp = db.obtener_suscripcion(self.uid)
        self.assertEqual(sub_exp["estado"], "expired")
        self.assertFalse(sub_exp["esPro"])
        self.assertFalse(sub_exp["enTrial"])

    def test_limite_8_productos_en_free_y_edicion_permitida(self):
        self._set_free()
        self._crear_cartera_n_productos(8)
        self._login()

        # Añadir el 9.º producto en Free -> HTTP 402 REQUIERE_PRO
        r9 = self.client.post(
            "/api/productos",
            json={"nombre": "Noveno Producto", "tipo": "efectivo", "fuente": "manual"},
            headers=self.headers,
        )
        self.assertEqual(r9.status_code, 402)
        self.assertEqual(r9.get_json()["codigo"], "REQUIERE_PRO")
        self.assertEqual(r9.get_json()["feature"], "max_productos")

        # Editar un producto existente (p1) -> permitido (HTTP 200)
        r_edit = self.client.put(
            "/api/productos/p1",
            json={"id": "p1", "nombre": "Producto 1 Editado", "tipo": "efectivo", "fuente": "manual"},
            headers=self.headers,
        )
        self.assertEqual(r_edit.status_code, 200)

        # En Pro sí se puede añadir el 9.º
        self._set_pro()
        r9_pro = self.client.post(
            "/api/productos",
            json={"nombre": "Noveno Producto", "tipo": "efectivo", "fuente": "manual"},
            headers=self.headers,
        )
        self.assertEqual(r9_pro.status_code, 200)

    def test_sanitizacion_panel_free_vs_pro(self):
        self._crear_cartera_n_productos(2)
        panel_completo = {
            "generado": "2026-06-01T00:00:00Z",
            "titular": "Test",
            "moneda": "EUR",
            "fechaExtracto": "2026-06-01",
            "fechas": [],
            "productos": [],
            "otrosActivos": [],
            "pasivos": [],
            "total": {"patrimonio": 3000.0},
            "resumenMensual": [{"mes": f"2026-0{m}", "fin": 1000 * m} for m in range(1, 6)],
            "fiscalidad": {
                "regimen": {"codigo": "comun", "nombre": "Territorio Común (AEAT)", "soportado": True},
                "plusvaliaLatente": {"bruta": 500.0, "impuestoSiLiquidaHoy": 95.0, "patrimonioNetoFiscal": 2905.0},
                "porAnio": [{
                    "anio": "2026", "ganancias": 1000.0, "perdidas": 0.0,
                    "operaciones": [{"productoId": "p1", "plusvalia": 1000.0}],
                }],
                "taxLossHarvesting": [{"id": "p2", "minusvaliaLatente": 200.0, "ahorroFiscalEstimado": 38.0}],
            },
            "xray": {
                "paises": [["EE. UU.", 60.0]],
                "sectores": [["Tecnología", 30.0]],
                "divisas": [["USD", 60.0]],
                "alertas": ["Alerta"],
                "coberturaExpoPct": 100.0,
                "topEmpresas": [{"nombre": f"Emp {i}", "peso": 10.0 - i, "productos": ["A"], "solapado": (i == 1)} for i in range(1, 6)],
            },
            "heatmapMensual": [{"ano": "2026", "meses": [0.01] * 12, "total": 0.12}],
            "estres": [{"id": "crash", "impactoEur": -500.0}],
            "comparador": [{"id": "real", "nombre": "Real"}],
            "comparacion": {"desde": "2026-01-01"},
            "serieDrawdown": [0.0, -0.05],
            "dispersionActivos": [{"id": "p1"}],
            "comisiones": {"lineas": [{"id": "p1"}], "anual": 10.0, "terPonderado": 0.002, "impacto10a": 120.0, "impacto20a": 300.0},
            "dividendos": {"anioActual": 100.0, "ultimos12Meses": 100.0, "porMes": [{"mes": "2026-01"}], "porProducto": [{"id": "p1"}], "proximosCobros": [{"fecha": "2026-07-01"}]},
            "especializados": {"rentaFija": [{"id": "rf1"}], "pensiones": {"etiqueta": "Planes de pensiones", "limiteLegalReferencia": 1500.0, "items": [{"id": "pen1"}]}, "inmobiliario": {"inmuebles": []}},
            "vivo": {"productoId": "p1"},
            "avisos": [],
        }
        db.guardar_calculado(self.uid, panel_completo, {})
        self._login()

        # En Free: detalle recortado pero teasers presentes
        self._set_free()
        r_free = self.client.get("/api/panel")
        self.assertEqual(r_free.status_code, 200)
        d_free = r_free.get_json()["datos"]
        self.assertFalse(d_free["planAcceso"]["esPro"])
        self.assertEqual(len(d_free["resumenMensual"]), 3)
        self.assertEqual(d_free["resumenMensualOcultos"], 2)
        self.assertEqual(d_free["fiscalidad"]["porAnio"][0]["operaciones"], [])
        self.assertEqual(d_free["fiscalidad"]["tlhTeaser"]["cantidad"], 1)
        self.assertEqual(d_free["fiscalidad"]["tlhTeaser"]["ahorroEstimadoTotal"], 38.0)
        self.assertEqual(len(d_free["xray"]["topEmpresas"]), 3)
        self.assertEqual(d_free["xray"]["totalEmpresasDetectadas"], 5)
        self.assertEqual(d_free["xray"]["numSolapamientos"], 1)
        self.assertEqual(d_free["xray"]["paises"], [])
        self.assertEqual(d_free["heatmapMensual"], [])
        self.assertEqual(d_free["estres"], [])
        self.assertEqual(d_free["comisiones"]["lineas"], [])
        self.assertEqual(d_free["comisiones"]["terPonderado"], 0.002)
        self.assertIsNone(d_free["vivo"])

        # En Pro: todo vuelve al instante sin recalcular PostgreSQL
        self._set_pro()
        r_pro = self.client.get("/api/panel")
        d_pro = r_pro.get_json()["datos"]
        self.assertTrue(d_pro["planAcceso"]["esPro"])
        self.assertEqual(len(d_pro["resumenMensual"]), 5)
        self.assertEqual(len(d_pro["fiscalidad"]["porAnio"][0]["operaciones"]), 1)
        self.assertEqual(len(d_pro["xray"]["topEmpresas"]), 5)
        self.assertEqual(len(d_pro["estres"]), 1)

    def test_endpoints_402_y_descarga_json_siempre_gratis(self):
        self._set_free()
        cfg = self._crear_cartera_n_productos(2)
        # Crear 3 copias en BD para probar que la 3.ª requiere Pro
        for _ in range(3):
            db.guardar_cartera(self.uid, cfg, crear_copia=True, motivo_copia="Test")
        copias = db.listar_copias(self.uid)
        self.assertGreaterEqual(len(copias), 3)
        self._login()

        self.assertEqual(self.client.get("/api/precios-vivo").status_code, 402)
        self.assertEqual(self.client.get("/api/exportar-web").status_code, 402)
        self.assertEqual(
            self.client.post("/api/productos/lote", json={"productos": [{}]}, headers=self.headers).status_code,
            402,
        )
        self.assertEqual(
            self.client.post("/api/importar/previsualizar", json={"origen": "myinvestor", "archivos": []}, headers=self.headers).status_code,
            402,
        )
        self.assertEqual(
            self.client.post("/api/copia/recuperar", json={"archivo": copias[2]["archivo"]}, headers=self.headers).status_code,
            402,
        )
        # Restaurar una de las 2 más recientes sí está permitido
        self.assertEqual(
            self.client.post("/api/copia/recuperar", json={"archivo": copias[0]["archivo"]}, headers=self.headers).status_code,
            200,
        )
        # Descarga JSON siempre gratis
        self.assertEqual(self.client.get("/api/copia/descargar").status_code, 200)

    def test_seguridad_modo_poc(self):
        self._login()
        with patch.dict(os.environ, {"CAPITALIA_BILLING_MODE": "stripe"}):
            r_bloq = self.client.post(
                "/api/billing/poc/cambiar-plan", json={"accion": "founding"}, headers=self.headers
            )
            self.assertEqual(r_bloq.status_code, 403)

        with patch.dict(os.environ, {"CAPITALIA_BILLING_MODE": "disabled"}):
            r_dis = self.client.post(
                "/api/billing/poc/cambiar-plan", json={"accion": "founding"}, headers=self.headers
            )
            self.assertEqual(r_dis.status_code, 403)

        with patch.dict(os.environ, {"CAPITALIA_BILLING_MODE": "poc"}):
            r_ok = self.client.post(
                "/api/billing/poc/cambiar-plan", json={"accion": "founding"}, headers=self.headers
            )
            self.assertEqual(r_ok.status_code, 200)
            self.assertTrue(r_ok.get_json()["suscripcion"]["esFundador"])

    def test_webhook_hmac_e_idempotencia(self):
        secret = "secreto_test_webhook_123"
        payload = json.dumps({"id": f"evt_{uuid.uuid4().hex}", "type": "invoice.paid", "data": {"x": 1}}).encode("utf-8")
        firma = hmac.new(secret.encode("utf-8"), payload, hashlib.sha256).hexdigest()

        with patch.dict(os.environ, {"CAPITALIA_BILLING_WEBHOOK_SECRET": secret}):
            r_bad = self.client.post("/api/billing/webhook", data=payload, content_type="application/json", headers={"X-Capitalia-Signature": "invalida"})
            self.assertEqual(r_bad.status_code, 401)

            r_1 = self.client.post("/api/billing/webhook", data=payload, content_type="application/json", headers={"X-Capitalia-Signature": firma})
            self.assertEqual(r_1.status_code, 200)
            self.assertFalse(r_1.get_json()["duplicado"])

            r_2 = self.client.post("/api/billing/webhook", data=payload, content_type="application/json", headers={"X-Capitalia-Signature": firma})
            self.assertEqual(r_2.status_code, 200)
            self.assertTrue(r_2.get_json()["duplicado"])


if __name__ == "__main__":
    unittest.main()
