# -*- coding: utf-8 -*-
"""Comprobaciones de la actualización de perfil de usuario (requiere PostgreSQL)."""

import unittest
import uuid

from . import db


class PerfilTest(unittest.TestCase):
    def setUp(self):
        if not db.activo():
            self.skipTest("PostgreSQL no disponible")
        self.email = f"perfil-{uuid.uuid4().hex[:12]}@example.com"
        self.clave = "claveinicial1"
        self.uid = db.crear_usuario(self.email, "Perfil Test", self.clave)["id"]

    def tearDown(self):
        if getattr(self, "uid", None) and db.activo():
            with db._conectar() as con, con.cursor() as cur:
                cur.execute("DELETE FROM usuarios WHERE id = %s", (self.uid,))
                con.commit()

    def test_solo_nombre_no_pide_clave(self):
        u = db.actualizar_usuario(self.uid, nombre="Otro nombre")
        self.assertEqual(u["nombre"], "Otro nombre")
        self.assertEqual(u["email"], self.email)
        self.assertIsNotNone(db.autenticar(self.email, self.clave))

    def test_cambiar_clave_exige_la_actual(self):
        with self.assertRaises(db.ErrorUsuario) as ctx:
            db.actualizar_usuario(self.uid, password_nueva="nuevaclave123")
        self.assertIn("contraseña actual", ctx.exception.errores[0])

    def test_cambiar_clave_con_la_actual(self):
        u = db.actualizar_usuario(
            self.uid, password_actual=self.clave, password_nueva="nuevaclave123"
        )
        self.assertEqual(u["email"], self.email)
        self.assertIsNone(db.autenticar(self.email, self.clave))
        self.assertIsNotNone(db.autenticar(self.email, "nuevaclave123"))

    def test_correo_invalido(self):
        with self.assertRaises(db.ErrorUsuario):
            db.actualizar_usuario(self.uid, email="no-es-un-correo")

    def test_clave_demasiado_corta(self):
        with self.assertRaises(db.ErrorUsuario) as ctx:
            db.actualizar_usuario(self.uid, password_actual=self.clave, password_nueva="corta")
        self.assertIn("8 y 128", ctx.exception.errores[0])

    def test_registro_con_provincia_valida_e_invalida(self):
        email_pv = f"pv-{uuid.uuid4().hex[:12]}@example.com"
        u_pv = db.crear_usuario(email_pv, "Usuario Bizkaia", self.clave, provincia="bizkaia")
        try:
            self.assertEqual(u_pv["provincia"], "bizkaia")
            self.assertEqual(u_pv["regimenFiscal"], "pais_vasco_bizkaia")
            self.assertIn("Bizkaia", u_pv["regimenNombre"])
            self.assertTrue(u_pv["suscripcion"]["enTrial"])
            self.assertTrue(u_pv["suscripcion"]["esPro"])
            self.assertGreaterEqual(u_pv["suscripcion"]["diasTrialRestantes"], 13)
        finally:
            with db._conectar() as con, con.cursor() as cur:
                cur.execute("DELETE FROM usuarios WHERE id = %s", (u_pv["id"],))
                con.commit()

        with self.assertRaises(db.ErrorUsuario):
            db.crear_usuario(f"bad-{uuid.uuid4().hex[:12]}@example.com", "Bad", self.clave, provincia="atlantida")

    def test_cambiar_provincia_y_perfil_fiscal_sin_clave_actual(self):
        u = db.actualizar_usuario(
            self.uid,
            provincia="gipuzkoa",
            perfil_fiscal={"tipoMarginalIrpf": 42, "perdidasAnteriores": {"2024": 300.0, "2019": 500.0}},
        )
        self.assertEqual(u["provincia"], "gipuzkoa")
        self.assertEqual(u["regimenFiscal"], "pais_vasco_gipuzkoa")
        self.assertEqual(u["perfilFiscal"]["tipoMarginalIrpf"], 42.0)
        # Año 2019 fuera de la ventana de 4 años: sanitizado
        self.assertIn("2024", u["perfilFiscal"]["perdidasAnteriores"])
        self.assertNotIn("2019", u["perfilFiscal"]["perdidasAnteriores"])

    def test_endpoint_provincias_y_recalculo_al_cambiar_provincia(self):
        from . import servidor as srv

        client = srv.app.test_client()
        resp_prov = client.get("/api/auth/provincias")
        self.assertEqual(resp_prov.status_code, 200)
        prov_cods = {p["codigo"] for p in resp_prov.get_json()["provincias"]}
        self.assertIn("bizkaia", prov_cods)
        self.assertIn("navarra", prov_cods)
        self.assertIn("madrid", prov_cods)
        self.assertIn("extranjero", prov_cods)

        # Guardar una cartera mínima y loguearse
        cfg = {
            "version": 1,
            "titular": "Fiscal Switch",
            "productos": [
                {"id": "ef1", "nombre": "Cuenta", "corto": "Cuenta", "tipo": "efectivo", "fuente": "manual", "moneda": "EUR", "slot": 1},
                {"id": "acc1", "nombre": "Accion", "corto": "Accion", "tipo": "accion", "fuente": "manual", "moneda": "EUR", "slot": 2},
            ],
            "movimientos": [
                {"id": "m1", "producto": "acc1", "fecha": "2026-02-01", "tipo": "dividendo", "unidades": 0, "importe": 1200.0, "retencion": 228.0},
            ],
            "valoraciones": [
                {"id": "v1", "producto": "ef1", "fecha": "2026-03-01", "valor": 1000.0},
                {"id": "v2", "producto": "acc1", "fecha": "2026-03-01", "valor": 5000.0, "aportado": 5000.0},
            ],
        }
        db.guardar_cartera(self.uid, cfg, crear_copia=False)
        headers = {"X-Capitalia-CSRF": "1"}
        r_login = client.post("/api/auth/login", json={"email": self.email, "clave": self.clave}, headers=headers)
        self.assertEqual(r_login.status_code, 200)

        r_perf = client.post(
            "/api/auth/perfil",
            json={"provincia": "bizkaia", "perfilFiscal": {"tipoMarginalIrpf": 37}},
            headers=headers,
        )
        self.assertEqual(r_perf.status_code, 200)
        body = r_perf.get_json()
        self.assertEqual(body["usuario"]["regimenFiscal"], "pais_vasco_bizkaia")
        self.assertIn("datos", body)
        self.assertEqual(body["datos"]["fiscalidad"]["regimen"]["codigo"], "pais_vasco_bizkaia")
        self.assertEqual(body["datos"]["fiscalidad"]["porAnio"][0]["exencionDividendosAplicada"], 1200.0)

    def test_eliminar_usuario_validaciones_y_cascada(self):
        with self.assertRaises(db.ErrorUsuario) as ctx:
            db.eliminar_usuario(self.uid, "clave_mala", confirmacion_email=self.email)
        self.assertIn("contraseña actual", ctx.exception.errores[0])

        with self.assertRaises(db.ErrorUsuario) as ctx:
            db.eliminar_usuario(self.uid, self.clave, confirmacion_email="otro@example.com")
        self.assertIn("correo electrónico", ctx.exception.errores[0])

        # Sigue existiendo tras los intentos fallidos
        self.assertIsNotNone(db.por_id(self.uid))

        # Eliminar correctamente
        uid_borrado = self.uid
        db.eliminar_usuario(uid_borrado, self.clave, confirmacion_email=self.email.upper())
        self.uid = None
        self.assertIsNone(db.por_id(uid_borrado))
        self.assertIsNone(db.autenticar(self.email, self.clave))

    def test_endpoint_eliminar_cuenta(self):
        from . import servidor as srv

        client = srv.app.test_client()
        headers = {"X-Capitalia-CSRF": "1"}

        # Sin sesión -> 401
        r_unauth = client.post(
            "/api/auth/cuenta/eliminar",
            json={"passwordActual": self.clave, "email": self.email},
            headers=headers,
        )
        self.assertEqual(r_unauth.status_code, 401)

        # Con sesión
        r_login = client.post("/api/auth/login", json={"email": self.email, "clave": self.clave}, headers=headers)
        self.assertEqual(r_login.status_code, 200)

        # Contraseña errónea -> 400
        r_bad = client.post(
            "/api/auth/cuenta/eliminar",
            json={"passwordActual": "incorrecta", "email": self.email},
            headers=headers,
        )
        self.assertEqual(r_bad.status_code, 400)
        self.assertIsNotNone(db.por_id(self.uid))

        # Correcto -> 200, borra usuario y limpia sesión
        uid_borrado = self.uid
        r_ok = client.post(
            "/api/auth/cuenta/eliminar",
            json={"passwordActual": self.clave, "email": self.email},
            headers=headers,
        )
        self.assertEqual(r_ok.status_code, 200)
        self.assertTrue(r_ok.get_json()["ok"])
        self.uid = None
        self.assertIsNone(db.por_id(uid_borrado))

        r_yo = client.get("/api/auth/yo")
        self.assertFalse(r_yo.get_json()["autenticado"])


if __name__ == "__main__":
    unittest.main()
