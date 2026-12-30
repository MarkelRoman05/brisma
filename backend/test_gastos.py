# -*- coding: utf-8 -*-
"""Pruebas unitarias e integración para Mis gastos (dominio, JSON local, PostgreSQL y API)."""

import datetime as dt
import os
import tempfile
import unittest
import uuid
from unittest.mock import patch

from . import db, gastos as mod_gastos, planes, servidor as srv


class GastosDominioYLocalTests(unittest.TestCase):
    def test_validacion_gasto_rechaza_entradas_invalidas(self):
        for payload in (
            {"categoriaId": 0, "importe": 10, "fecha": "2026-12-01"},
            {"categoriaId": -3, "importe": 10, "fecha": "2026-12-01"},
            {"categoriaId": True, "importe": 10, "fecha": "2026-12-01"},
            {"categoriaId": 1, "importe": 0, "fecha": "2026-12-01"},
            {"categoriaId": 1, "importe": -25, "fecha": "2026-12-01"},
            {"categoriaId": 1, "importe": float("nan"), "fecha": "2026-12-01"},
            {"categoriaId": 1, "importe": float("inf"), "fecha": "2026-12-01"},
            {"categoriaId": 1, "importe": True, "fecha": "2026-12-01"},
            {"categoriaId": 1, "importe": 1_500_000, "fecha": "2026-12-01"},
            {"categoriaId": 1, "importe": 20, "fecha": "2026-99-99"},
            {"categoriaId": 1, "importe": 20, "fecha": "2026-12-01", "nota": "x" * 161},
            {"categoriaId": 1, "importe": 20, "fecha": "2026-12-01", "esRecurrente": "si"},
        ):
            _, errores = mod_gastos.validar_gasto(payload)
            self.assertTrue(errores, f"Debió fallar con: {payload}")

        ok_data, errs = mod_gastos.validar_gasto(
            {"categoriaId": 2, "importe": "1.234,56", "fecha": "2026-12-10", "nota": "Alquiler", "esRecurrente": True}
        )
        self.assertEqual(errs, [])
        self.assertEqual(ok_data["importe"], 1234.56)
        self.assertTrue(ok_data["esRecurrente"])

    def test_validacion_categoria_rechaza_entradas_invalidas(self):
        for payload in (
            {"nombre": "", "slot": 1, "icono": "tag"},
            {"nombre": "a" * 41, "slot": 1, "icono": "tag"},
            {"nombre": "Casa", "slot": 0, "icono": "home"},
            {"nombre": "Casa", "slot": 25, "icono": "home"},
            {"nombre": "Casa", "slot": True, "icono": "home"},
            {"nombre": "Casa", "slot": 1, "icono": "emoji_invalido"},
            {"nombre": "Casa", "slot": 1, "icono": "home", "presupuestoMensual": -10},
            {"nombre": "Casa", "slot": 1, "icono": "home", "presupuestoMensual": float("inf")},
        ):
            _, errores = mod_gastos.validar_categoria(payload)
            self.assertTrue(errores, f"Debió fallar con: {payload}")

        ok_data, errs = mod_gastos.validar_categoria(
            {"nombre": "Gimnasio", "slot": 24, "icono": "dumbbell", "presupuestoMensual": 850}
        )
        self.assertEqual(errs, [])
        self.assertEqual(ok_data["slot"], 24)
        self.assertEqual(ok_data["icono"], "dumbbell")
        self.assertEqual(ok_data["presupuestoMensual"], 850.0)

    def test_clonar_fecha_mes_ajusta_fin_de_mes_y_bisiesto(self):
        self.assertEqual(mod_gastos.clonar_fecha_mes("2026-01-31", "2026-02"), "2026-02-28")
        self.assertEqual(mod_gastos.clonar_fecha_mes("2024-01-31", "2024-02"), "2024-02-29")
        self.assertEqual(mod_gastos.clonar_fecha_mes("2026-03-31", "2026-04"), "2026-04-30")
        self.assertEqual(mod_gastos.clonar_fecha_mes("2026-05-12", "2026-06"), "2026-06-12")

    def test_resumen_evolucion_y_media_real_3m(self):
        cats = [
            {"id": 1, "nombre": "Vivienda", "slot": 1, "icono": "home", "presupuestoMensual": 800.0, "orden": 0, "archivada": False, "numGastos": 0},
            {"id": 2, "nombre": "Comida", "slot": 5, "icono": "cart", "presupuestoMensual": None, "orden": 1, "archivada": False, "numGastos": 0},
        ]
        gastos_lista = [
            {"id": 1, "categoriaId": 1, "fecha": "2026-09-01", "importe": 900.0, "nota": "Alquiler", "esRecurrente": True},
            {"id": 2, "categoriaId": 1, "fecha": "2026-10-01", "importe": 900.0, "nota": "Alquiler", "esRecurrente": True},
            {"id": 3, "categoriaId": 1, "fecha": "2026-11-01", "importe": 900.0, "nota": "Alquiler", "esRecurrente": True},
            {"id": 4, "categoriaId": 2, "fecha": "2026-11-10", "importe": 300.0, "nota": "Super", "esRecurrente": False},
            {"id": 5, "categoriaId": 1, "fecha": "2026-12-01", "importe": 850.0, "nota": "Alquiler", "esRecurrente": True},
            {"id": 6, "categoriaId": 2, "fecha": "2026-12-05", "importe": 150.0, "nota": "Compra", "esRecurrente": False},
        ]
        payload = mod_gastos.construir_payload_mes(gastos_lista, cats, "2026-12", hoy=dt.date(2026, 12, 10))
        res = payload["resumen"]
        self.assertEqual(res["total"], 1000.0)
        self.assertEqual(res["totalAnterior"], 1200.0)
        self.assertEqual(res["variacionAbs"], -200.0)
        self.assertAlmostEqual(res["variacionPct"], -200.0 / 1200.0, places=4)
        self.assertEqual(res["totalFijos"], 850.0)
        self.assertEqual(res["totalVariables"], 150.0)
        self.assertEqual(res["mediaDiaria"], 100.0)
        self.assertEqual(res["recurrentesMesAnterior"], 1)
        viv = next(c for c in res["porCategoria"] if c["categoriaId"] == 1)
        self.assertTrue(viv["superado"])
        self.assertAlmostEqual(viv["progresoPresupuesto"], 850.0 / 800.0, places=4)

        self.assertEqual(len(payload["evolucionMensual"]), 12)
        self.assertEqual(payload["evolucionMensual"][-1]["total"], 1000.0)

        # mediaReal3m prioriza últimos 3 meses cerrados (sep=900, oct=900, nov=1200 -> 1000)
        self.assertEqual(payload["mediaReal3m"]["meses"], ["2026-09", "2026-10", "2026-11"])
        self.assertEqual(payload["mediaReal3m"]["media"], 1000.0)

    def test_csv_neutraliza_inyeccion_formulas(self):
        csv_txt = mod_gastos.generar_csv_gastos(
            [
                {"id": 1, "categoriaId": 1, "fecha": "2026-12-01", "importe": 12.5, "esRecurrente": False, "nota": "=CMD|' /C calc'!A0"},
                {"id": 2, "categoriaId": 1, "fecha": "2026-12-02", "importe": 3.0, "esRecurrente": True, "nota": "+SUM(1,2)"},
                {"id": 3, "categoriaId": 1, "fecha": "2026-12-03", "importe": 4.0, "esRecurrente": False, "nota": "@malicioso"},
                {"id": 4, "categoriaId": 1, "fecha": "2026-12-04", "importe": 5.0, "esRecurrente": False, "nota": "-1+1"},
            ],
            {1: {"nombre": "=HACK"}},
        )
        self.assertTrue(csv_txt.startswith("\ufeff"))
        self.assertIn("'=HACK", csv_txt)
        self.assertIn("'=CMD", csv_txt)
        self.assertIn("'+SUM(1,2)", csv_txt)
        self.assertIn("'@malicioso", csv_txt)
        self.assertIn("'-1+1", csv_txt)
        self.assertIn("12,50", csv_txt)

    def test_crud_y_clonado_modo_local_json(self):
        with tempfile.TemporaryDirectory() as tmp:
            with patch.object(db, "activo", return_value=False), patch.object(srv, "DATOS_BASE", tmp):
                client = srv.app.test_client()
                hdrs = {"X-Capitalia-CSRF": "1"}

                r0 = client.get("/api/gastos?mes=2026-01")
                self.assertEqual(r0.status_code, 200)
                d0 = r0.get_json()
                self.assertEqual(len(d0["categorias"]), 7)
                cat_a = d0["categorias"][0]["id"]
                cat_b = d0["categorias"][1]["id"]

                r1 = client.post(
                    "/api/gastos",
                    json={"categoriaId": cat_a, "fecha": "2026-01-31", "importe": 750, "nota": "Piso", "esRecurrente": True},
                    headers=hdrs,
                )
                self.assertEqual(r1.status_code, 201)
                gid = r1.get_json()["gasto"]["id"]

                r_dup1 = client.post(
                    "/api/gastos/copiar-recurrentes",
                    json={"mesOrigen": "2026-01", "mesDestino": "2026-02"},
                    headers=hdrs,
                )
                self.assertEqual(r_dup1.status_code, 200)
                self.assertEqual(r_dup1.get_json()["creados"], 1)
                self.assertEqual(r_dup1.get_json()["gastos"][0]["fecha"], "2026-02-28")

                r_dup2 = client.post(
                    "/api/gastos/copiar-recurrentes",
                    json={"mesOrigen": "2026-01", "mesDestino": "2026-02"},
                    headers=hdrs,
                )
                self.assertEqual(r_dup2.get_json()["creados"], 0)
                self.assertEqual(r_dup2.get_json()["omitidos"], 1)

                # Borrar categoría con gastos sin reasignar debe fallar (400)
                r_del_fail = client.delete(f"/api/gastos/categorias/{cat_a}", headers=hdrs)
                self.assertEqual(r_del_fail.status_code, 400)

                # Reasignar y borrar
                r_del_ok = client.delete(f"/api/gastos/categorias/{cat_a}?reasignarA={cat_b}", headers=hdrs)
                self.assertEqual(r_del_ok.status_code, 200)

                # Editar gasto ahora en cat_b y eliminarlo
                r_put = client.put(
                    f"/api/gastos/{gid}",
                    json={"categoriaId": cat_b, "fecha": "2026-01-31", "importe": 780, "nota": "Piso upd", "esRecurrente": True},
                    headers=hdrs,
                )
                self.assertEqual(r_put.status_code, 200)
                self.assertEqual(r_put.get_json()["gasto"]["importe"], 780.0)

                r_del = client.delete(f"/api/gastos/{gid}?mes=2026-01", headers=hdrs)
                self.assertEqual(r_del.status_code, 200)

    def test_sincronizacion_automatica_recurrentes_local(self):
        with tempfile.TemporaryDirectory() as tmp:
            with patch.object(db, "activo", return_value=False), patch.object(srv, "DATOS_BASE", tmp):
                client = srv.app.test_client()
                hdrs = {"X-Capitalia-CSRF": "1"}

                d0 = client.get("/api/gastos?mes=2026-03").get_json()
                cat_a = d0["categorias"][0]["id"]

                # Gasto fijo en 2026-03
                r1 = client.post(
                    "/api/gastos",
                    json={"categoriaId": cat_a, "fecha": "2026-03-31", "importe": 500, "nota": "Alquiler", "esRecurrente": True},
                    headers=hdrs,
                )
                self.assertEqual(r1.status_code, 201)

                # Al abrir 2026-04 se materializa automáticamente (1 creado)
                with patch.object(mod_gastos, "mes_de_fecha", return_value="2026-06"):
                    r_apr = client.get("/api/gastos?mes=2026-04")
                    self.assertEqual(r_apr.status_code, 200)
                    d_apr = r_apr.get_json()
                    self.assertEqual(d_apr["recurrentesAutoCreados"], 1)
                    self.assertEqual(len(d_apr["gastos"]), 1)
                    self.assertEqual(d_apr["gastos"][0]["fecha"], "2026-04-30")
                    clon_apr_id = d_apr["gastos"][0]["id"]

                    # Idempotente en segunda carga
                    d_apr2 = client.get("/api/gastos?mes=2026-04").get_json()
                    self.assertEqual(d_apr2["recurrentesAutoCreados"], 0)
                    self.assertEqual(len(d_apr2["gastos"]), 1)

                    # Borrar el clon en abril no debe resucitarlo en siguientes cargas
                    r_del = client.delete(f"/api/gastos/{clon_apr_id}?mes=2026-04", headers=hdrs)
                    self.assertEqual(r_del.status_code, 200)
                    d_apr3 = client.get("/api/gastos?mes=2026-04").get_json()
                    self.assertEqual(d_apr3["recurrentesAutoCreados"], 0)
                    self.assertEqual(len(d_apr3["gastos"]), 0)

                    # No duplicar si ya existe un gasto fijo manual idéntico en 2026-05
                    r_man = client.post(
                        "/api/gastos",
                        json={"categoriaId": cat_a, "fecha": "2026-05-10", "importe": 500, "nota": "Alquiler", "esRecurrente": True},
                        headers=hdrs,
                    )
                    self.assertEqual(r_man.status_code, 201)

                    # Abrir 2026-06 saltando mayo: mayo ya no se duplica y junio recibe 1 automático
                    d_jun = client.get("/api/gastos?mes=2026-06").get_json()
                    self.assertEqual(d_jun["recurrentesAutoCreados"], 1)
                    self.assertEqual(len(d_jun["gastos"]), 1)
                    self.assertEqual(d_jun["gastos"][0]["nota"], "Alquiler")

                    # Futuro (> mes_hoy=2026-06): no materializa todavía
                    d_jul = client.get("/api/gastos?mes=2026-07").get_json()
                    self.assertEqual(d_jul["recurrentesAutoCreados"], 0)
                    self.assertEqual(len(d_jul["gastos"]), 0)

    def test_unicidad_color_icono_y_reordenacion_local(self):
        with tempfile.TemporaryDirectory() as tmp:
            with patch.object(db, "activo", return_value=False), patch.object(srv, "DATOS_BASE", tmp):
                client = srv.app.test_client()
                hdrs = {"X-Capitalia-CSRF": "1"}

                d0 = client.get("/api/gastos").get_json()
                cats = d0["categorias"]
                primera = cats[0]  # Vivienda, slot 1, icono home
                segunda = cats[1]  # Supermercado, slot 5, icono cart

                # Rechaza crear con slot ya usado por activa
                r_dup_slot = client.post(
                    "/api/gastos/categorias",
                    json={"nombre": "Dup Color", "slot": primera["slot"], "icono": "dumbbell"},
                    headers=hdrs,
                )
                self.assertEqual(r_dup_slot.status_code, 400)

                # Rechaza crear con icono ya usado por activa
                r_dup_ico = client.post(
                    "/api/gastos/categorias",
                    json={"nombre": "Dup Icono", "slot": 20, "icono": primera["icono"]},
                    headers=hdrs,
                )
                self.assertEqual(r_dup_ico.status_code, 400)

                # Crear con color e icono libres funciona
                r_ok = client.post(
                    "/api/gastos/categorias",
                    json={"nombre": "Gimnasio", "slot": 20, "icono": "dumbbell"},
                    headers=hdrs,
                )
                self.assertEqual(r_ok.status_code, 201)
                gym_id = r_ok.get_json()["categoria"]["id"]

                # Renombrar sin cambiar su color/icono funciona
                r_ren = client.put(
                    f"/api/gastos/categorias/{gym_id}",
                    json={"nombre": "Deporte"},
                    headers=hdrs,
                )
                self.assertEqual(r_ren.status_code, 200)

                # Editar a un color o icono ya usado por otra activa falla
                r_ed_slot = client.put(
                    f"/api/gastos/categorias/{gym_id}",
                    json={"slot": segunda["slot"]},
                    headers=hdrs,
                )
                self.assertEqual(r_ed_slot.status_code, 400)

                r_ed_ico = client.put(
                    f"/api/gastos/categorias/{gym_id}",
                    json={"icono": segunda["icono"]},
                    headers=hdrs,
                )
                self.assertEqual(r_ed_ico.status_code, 400)

                # Archivar primera libera su color e icono
                r_arch = client.put(
                    f"/api/gastos/categorias/{primera['id']}",
                    json={"archivada": True},
                    headers=hdrs,
                )
                self.assertEqual(r_arch.status_code, 200)

                r_reuse = client.put(
                    f"/api/gastos/categorias/{gym_id}",
                    json={"slot": primera["slot"], "icono": primera["icono"]},
                    headers=hdrs,
                )
                self.assertEqual(r_reuse.status_code, 200)

                # Reordenar categorías
                activas_ids = [c["id"] for c in r_reuse.get_json()["categorias"] if not c["archivada"]]
                nuevo_orden = list(reversed(activas_ids))
                r_ord = client.put(
                    "/api/gastos/categorias/orden",
                    json={"orden": nuevo_orden},
                    headers=hdrs,
                )
                self.assertEqual(r_ord.status_code, 200)
                activas_tras = [c["id"] for c in r_ord.get_json()["categorias"] if not c["archivada"]]
                self.assertEqual(activas_tras, nuevo_orden)

                # Rechaza órdenes inválidos
                for bad in ([], "abc", [True], [gym_id, gym_id], [999999]):
                    r_bad = client.put(
                        "/api/gastos/categorias/orden",
                        json={"orden": bad},
                        headers=hdrs,
                    )
                    self.assertIn(r_bad.status_code, (400, 404))


class GastosApiPostgresTests(unittest.TestCase):
    def setUp(self):
        if not db.activo():
            self.skipTest("PostgreSQL no disponible")
        db.inicia()
        self.clave = "clavevalida123"
        self.email_a = f"gastos-a-{uuid.uuid4().hex[:10]}@example.com"
        self.email_b = f"gastos-b-{uuid.uuid4().hex[:10]}@example.com"
        self.u_a = db.crear_usuario(self.email_a, "Gastos A", self.clave, provincia="madrid")
        self.u_b = db.crear_usuario(self.email_b, "Gastos B", self.clave, provincia="madrid")
        self.client_a = srv.app.test_client()
        self.client_b = srv.app.test_client()
        self.hdrs = {"X-Capitalia-CSRF": "1"}

    def tearDown(self):
        if db.activo():
            with db._conectar() as con, con.cursor() as cur:
                for u in (getattr(self, "u_a", None), getattr(self, "u_b", None)):
                    if u:
                        cur.execute("DELETE FROM usuarios WHERE id = %s", (u["id"],))
                con.commit()

    def _login(self, client, email):
        r = client.post("/api/auth/login", json={"email": email, "clave": self.clave}, headers=self.hdrs)
        self.assertEqual(r.status_code, 200)

    def _set_free(self, uid):
        db.actualizar_suscripcion(uid, plan="free", estado="expired", proveedor="poc")

    def _set_pro(self, uid):
        ahora = dt.datetime.now(dt.timezone.utc)
        db.actualizar_suscripcion(
            uid,
            plan="founding",
            estado="active",
            proveedor="poc",
            periodo_inicio=ahora,
            periodo_fin=ahora + dt.timedelta(days=365),
        )

    def test_auth_y_csrf_obligatorios(self):
        anon = srv.app.test_client()
        self.assertEqual(anon.get("/api/gastos").status_code, 401)
        self._login(self.client_a, self.email_a)
        # Sin cabecera CSRF ni Origin
        self.assertEqual(
            self.client_a.post("/api/gastos", json={"categoriaId": 1, "importe": 10, "fecha": "2026-12-01"}).status_code,
            403,
        )
        self.assertEqual(
            self.client_a.put("/api/gastos/1", json={"categoriaId": 1, "importe": 10, "fecha": "2026-12-01"}).status_code,
            403,
        )
        self.assertEqual(self.client_a.delete("/api/gastos/1").status_code, 403)

    def test_crud_idor_y_clonado_idempotente(self):
        self._set_pro(self.u_a["id"])
        self._set_pro(self.u_b["id"])
        self._login(self.client_a, self.email_a)
        self._login(self.client_b, self.email_b)

        # Seed de 7 categorías en primer GET
        ra = self.client_a.get("/api/gastos?mes=2026-08")
        self.assertEqual(ra.status_code, 200)
        cats_a = ra.get_json()["categorias"]
        self.assertEqual(len(cats_a), 7)
        cat_a1 = cats_a[0]["id"]
        cat_a2 = cats_a[1]["id"]

        rb = self.client_b.get("/api/gastos?mes=2026-08")
        cats_b = rb.get_json()["categorias"]
        cat_b1 = cats_b[0]["id"]

        # A crea gasto fijo
        r_g = self.client_a.post(
            "/api/gastos",
            json={"categoriaId": cat_a1, "fecha": "2026-08-31", "importe": 120.5, "nota": "Internet", "esRecurrente": True},
            headers=self.hdrs,
        )
        self.assertEqual(r_g.status_code, 201)
        gasto_a_id = r_g.get_json()["gasto"]["id"]

        # IDOR: B no puede editar ni borrar gasto o categoría de A, ni usar cat_a1
        self.assertEqual(
            self.client_b.put(
                f"/api/gastos/{gasto_a_id}",
                json={"categoriaId": cat_b1, "fecha": "2026-08-10", "importe": 1, "nota": "x", "esRecurrente": False},
                headers=self.hdrs,
            ).status_code,
            404,
        )
        self.assertEqual(self.client_b.delete(f"/api/gastos/{gasto_a_id}", headers=self.hdrs).status_code, 404)
        self.assertEqual(
            self.client_b.put(f"/api/gastos/categorias/{cat_a1}", json={"nombre": "Hack"}, headers=self.hdrs).status_code,
            404,
        )
        self.assertEqual(self.client_b.delete(f"/api/gastos/categorias/{cat_a1}", headers=self.hdrs).status_code, 404)
        self.assertEqual(
            self.client_b.post(
                "/api/gastos",
                json={"categoriaId": cat_a1, "fecha": "2026-08-10", "importe": 5, "nota": "hack"},
                headers=self.hdrs,
            ).status_code,
            404,
        )
        # B no puede reasignar una categoría suya a una de A
        self.client_b.post(
            "/api/gastos",
            json={"categoriaId": cat_b1, "fecha": "2026-08-10", "importe": 5, "nota": "mio"},
            headers=self.hdrs,
        )
        self.assertEqual(
            self.client_b.delete(f"/api/gastos/categorias/{cat_b1}?reasignarA={cat_a1}", headers=self.hdrs).status_code,
            404,
        )

        # B no puede reordenar categorías de A (IDOR)
        self.assertEqual(
            self.client_b.put(
                "/api/gastos/categorias/orden",
                json={"orden": [cat_a1]},
                headers=self.hdrs,
            ).status_code,
            404,
        )

        # Clonado idempotente de agosto -> septiembre
        rc1 = self.client_a.post(
            "/api/gastos/copiar-recurrentes",
            json={"mesOrigen": "2026-08", "mesDestino": "2026-09"},
            headers=self.hdrs,
        )
        self.assertEqual(rc1.status_code, 200)
        self.assertEqual(rc1.get_json()["creados"], 1)
        self.assertEqual(rc1.get_json()["omitidos"], 0)
        self.assertEqual(rc1.get_json()["gastos"][0]["fecha"], "2026-09-30")

        rc2 = self.client_a.post(
            "/api/gastos/copiar-recurrentes",
            json={"mesOrigen": "2026-08", "mesDestino": "2026-09"},
            headers=self.hdrs,
        )
        self.assertEqual(rc2.get_json()["creados"], 0)
        self.assertEqual(rc2.get_json()["omitidos"], 1)

        # Borrar categoría con gastos reasignando
        self.assertEqual(self.client_a.delete(f"/api/gastos/categorias/{cat_a1}", headers=self.hdrs).status_code, 400)
        rd = self.client_a.delete(f"/api/gastos/categorias/{cat_a1}?reasignarA={cat_a2}", headers=self.hdrs)
        self.assertEqual(rd.status_code, 200)
        cat_a2_info = next(c for c in rd.get_json()["categorias"] if c["id"] == cat_a2)
        self.assertEqual(cat_a2_info["numGastos"], 2)

    def test_gating_free_vs_pro(self):
        self._set_pro(self.u_a["id"])
        self._login(self.client_a, self.email_a)
        cats = self.client_a.get("/api/gastos").get_json()["categorias"]
        cat_id = cats[0]["id"]

        # Crear gastos en 4 meses distintos
        for ym in ("2026-09", "2026-10", "2026-11", "2026-12"):
            r = self.client_a.post(
                "/api/gastos",
                json={"categoriaId": cat_id, "fecha": f"{ym}-05", "importe": 100, "nota": f"Gasto {ym}"},
                headers=self.hdrs,
            )
            self.assertEqual(r.status_code, 201)

        # Fijar presupuesto en Pro
        rp = self.client_a.put(
            f"/api/gastos/categorias/{cat_id}",
            json={"presupuestoMensual": 80},
            headers=self.hdrs,
        )
        self.assertEqual(rp.status_code, 200)

        # Verificar Pro completo + CSV
        r_pro = self.client_a.get("/api/gastos?mes=2026-12")
        self.assertEqual(r_pro.status_code, 200)
        dp = r_pro.get_json()
        self.assertFalse(dp["bloqueadoPro"])
        self.assertEqual(dp["mesesOcultos"], 0)
        self.assertEqual(len(dp["evolucionMensual"]), 12)
        self.assertTrue(dp["resumen"]["porCategoria"][0]["superado"])

        r_csv_pro = self.client_a.get("/api/gastos/exportar-csv?mes=2026-12")
        self.assertEqual(r_csv_pro.status_code, 200)
        self.assertIn("text/csv", r_csv_pro.headers.get("Content-Type", ""))
        self.assertIn("attachment", r_csv_pro.headers.get("Content-Disposition", ""))
        self.assertIn("Gasto 2026-12", r_csv_pro.get_data(as_text=True))

        # Cambiar a Free
        self._set_free(self.u_a["id"])
        r_free = self.client_a.get("/api/gastos")
        self.assertEqual(r_free.status_code, 200)
        df = r_free.get_json()
        self.assertTrue(df["bloqueadoPro"])
        self.assertGreaterEqual(df["mesesOcultos"], 1)
        self.assertLessEqual(len(df["mesesDisponibles"]), 3)
        self.assertEqual(df["evolucionMensual"], [])
        self.assertIsNone(df["resumen"]["porCategoria"][0]["presupuestoMensual"])

        # Pedir mes antiguo en Free -> 402
        self.assertEqual(self.client_a.get("/api/gastos?mes=2026-09").status_code, 402)
        # Exportar CSV en Free -> 402
        self.assertEqual(self.client_a.get("/api/gastos/exportar-csv?mes=2026-12").status_code, 402)
        # Presupuesto en Free -> 402
        self.assertEqual(
            self.client_a.put(f"/api/gastos/categorias/{cat_id}", json={"presupuestoMensual": 200}, headers=self.hdrs).status_code,
            402,
        )
        # Media ligera siempre accesible
        rm = self.client_a.get("/api/gastos/media")
        self.assertEqual(rm.status_code, 200)
        self.assertIsNotNone(rm.get_json()["mediaReal3m"]["media"])

        # Límite de 20 categorías activas en Free (usando slots e iconos libres)
        activas_lista = [c for c in df["categorias"] if not c["archivada"]]
        slots_usados = {int(c["slot"]) for c in activas_lista}
        iconos_usados = {str(c["icono"]) for c in activas_lista}
        slots_libres = [s for s in range(1, mod_gastos.MAX_SLOT_GASTO + 1) if s not in slots_usados]
        iconos_libres = [ic for ic in mod_gastos.ICONOS_GASTO_VALIDOS if ic not in iconos_usados]
        for i in range(planes.LIMITES_FREE["maxCategoriasGastos"] - len(activas_lista)):
            rc = self.client_a.post(
                "/api/gastos/categorias",
                json={"nombre": f"Extra {i}", "slot": slots_libres[i], "icono": iconos_libres[i]},
                headers=self.hdrs,
            )
            self.assertEqual(rc.status_code, 201)
        rc_over = self.client_a.post(
            "/api/gastos/categorias",
            json={"nombre": "Demasiadas", "slot": slots_libres[-1], "icono": iconos_libres[-1]},
            headers=self.hdrs,
        )
        self.assertEqual(rc_over.status_code, 402)

    def test_sincronizacion_automatica_recurrentes_postgres(self):
        self._set_pro(self.u_a["id"])
        self._login(self.client_a, self.email_a)
        cats = self.client_a.get("/api/gastos?mes=2026-03").get_json()["categorias"]
        cat_a = cats[0]["id"]

        r1 = self.client_a.post(
            "/api/gastos",
            json={"categoriaId": cat_a, "fecha": "2026-03-31", "importe": 620, "nota": "Hipoteca", "esRecurrente": True},
            headers=self.hdrs,
        )
        self.assertEqual(r1.status_code, 201)

        with patch.object(mod_gastos, "mes_de_fecha", return_value="2026-06"):
            # Al abrir 2026-04 se materializa automáticamente
            d_apr = self.client_a.get("/api/gastos?mes=2026-04").get_json()
            self.assertEqual(d_apr["recurrentesAutoCreados"], 1)
            self.assertEqual(len(d_apr["gastos"]), 1)
            self.assertEqual(d_apr["gastos"][0]["fecha"], "2026-04-30")
            clon_apr_id = d_apr["gastos"][0]["id"]

            # Idempotente
            d_apr2 = self.client_a.get("/api/gastos?mes=2026-04").get_json()
            self.assertEqual(d_apr2["recurrentesAutoCreados"], 0)
            self.assertEqual(len(d_apr2["gastos"]), 1)

            # Tombstone al borrar clon en abril
            r_del = self.client_a.delete(f"/api/gastos/{clon_apr_id}?mes=2026-04", headers=self.hdrs)
            self.assertEqual(r_del.status_code, 200)
            d_apr3 = self.client_a.get("/api/gastos?mes=2026-04").get_json()
            self.assertEqual(d_apr3["recurrentesAutoCreados"], 0)
            self.assertEqual(len(d_apr3["gastos"]), 0)

            # Manual idéntico en mayo -> no duplica; junio recibe 1 automático
            self.assertEqual(
                self.client_a.post(
                    "/api/gastos",
                    json={"categoriaId": cat_a, "fecha": "2026-05-05", "importe": 620, "nota": "Hipoteca", "esRecurrente": True},
                    headers=self.hdrs,
                ).status_code,
                201,
            )
            d_jun = self.client_a.get("/api/gastos?mes=2026-06").get_json()
            self.assertEqual(d_jun["recurrentesAutoCreados"], 1)
            self.assertEqual(len(d_jun["gastos"]), 1)
            self.assertEqual(d_jun["gastos"][0]["nota"], "Hipoteca")

            d_may = self.client_a.get("/api/gastos?mes=2026-05").get_json()
            self.assertEqual(d_may["recurrentesAutoCreados"], 0)
            self.assertEqual(len(d_may["gastos"]), 1)

    def test_gastos_no_se_bloquea_con_cerrojo_de_cartera(self):
        import threading
        import time

        self._login(self.client_a, self.email_a)
        uid_a = self.u_a["id"]
        uid_b = self.u_b["id"]
        lock_cartera = srv._obtener_cerrojo(uid_a)
        lock_gastos = srv._obtener_cerrojo_gastos(uid_a)
        self.assertIsNot(lock_cartera, lock_gastos)
        self.assertIs(srv._obtener_cerrojo_gastos(uid_a), lock_gastos)
        self.assertIsNot(srv._obtener_cerrojo_gastos(uid_a), srv._obtener_cerrojo_gastos(uid_b))

        adquirido = threading.Event()
        liberar = threading.Event()

        def retener_cartera():
            with lock_cartera:
                adquirido.set()
                liberar.wait(timeout=3.0)

        t = threading.Thread(target=retener_cartera, daemon=True)
        t.start()
        self.assertTrue(adquirido.wait(timeout=1.0))
        try:
            t0 = time.monotonic()
            resp = self.client_a.get("/api/gastos")
            elapsed = time.monotonic() - t0
            self.assertEqual(resp.status_code, 200)
            self.assertLess(elapsed, 1.0)
        finally:
            liberar.set()
            t.join(timeout=2.0)
