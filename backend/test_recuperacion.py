# -*- coding: utf-8 -*-
"""Pruebas unitarias de tokens de recuperación de contraseña (requiere PostgreSQL)."""

import datetime as dt
import hashlib
import importlib
import unittest
import urllib.error
import urllib.parse
import uuid
from unittest import mock

from . import db, servidor

auth_mod = importlib.import_module("backend.rutas.auth_bp")


def _extraer_token_de_enlace(enlace):
    parsed = urllib.parse.urlparse(enlace)
    if parsed.fragment:
        tok = urllib.parse.parse_qs(parsed.fragment).get("token", [""])[0]
        if tok:
            return tok
    return urllib.parse.parse_qs(parsed.query).get("token", [""])[0]


class RecuperacionTest(unittest.TestCase):
    def setUp(self):
        if not db.activo():
            self.skipTest("PostgreSQL no disponible")
        db.inicia()
        self.email = f"rec-{uuid.uuid4().hex[:12]}@example.com"
        self.clave = "claveinicial1"
        self.uid = db.crear_usuario(self.email, "Recuperacion Test", self.clave)["id"]

    def tearDown(self):
        if getattr(self, "uid", None) and db.activo():
            with db._conectar() as con, con.cursor() as cur:
                cur.execute("DELETE FROM usuarios WHERE id = %s", (self.uid,))
                con.commit()

    def test_token_se_almacena_hasheado_y_no_enumera_inexistentes(self):
        self.assertIsNone(db.crear_token_recuperacion("no-existe-capitalia@example.com"))

        info = db.crear_token_recuperacion(self.email)
        self.assertIsNotNone(info)
        token = info["token"]
        esperado_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()

        with db._conectar() as con, con.cursor() as cur:
            cur.execute(
                "SELECT token_hash, usado, expira FROM tokens_recuperacion WHERE usuario_id = %s",
                (self.uid,),
            )
            filas = cur.fetchall()
        self.assertEqual(len(filas), 1)
        self.assertEqual(filas[0]["token_hash"], esperado_hash)
        self.assertNotEqual(filas[0]["token_hash"], token)
        self.assertIsNone(filas[0]["usado"])

    def test_restablecer_clave_cambia_password_y_es_un_solo_uso(self):
        token = db.crear_token_recuperacion(self.email)["token"]
        nueva = "nuevaclave987"

        ok = db.restablecer_clave_con_token(token, nueva)
        self.assertTrue(ok)
        self.assertIsNone(db.autenticar(self.email, self.clave))
        self.assertIsNotNone(db.autenticar(self.email, nueva))

        with self.assertRaises(db.ErrorUsuario) as ctx:
            db.restablecer_clave_con_token(token, "otraclave999")
        self.assertEqual(ctx.exception.codigo, "TOKEN_INVALIDO")

    def test_token_caducado_es_rechazado(self):
        token = db.crear_token_recuperacion(self.email)["token"]
        h = hashlib.sha256(token.encode("utf-8")).hexdigest()
        ayer = dt.datetime.now(dt.timezone.utc) - dt.timedelta(minutes=5)
        with db._conectar() as con, con.cursor() as cur:
            cur.execute(
                "UPDATE tokens_recuperacion SET expira = %s WHERE token_hash = %s",
                (ayer, h),
            )
            con.commit()

        self.assertFalse(db.validar_token_recuperacion(token))
        with self.assertRaises(db.ErrorUsuario) as ctx:
            db.restablecer_clave_con_token(token, "nuevaclave123")
        self.assertEqual(ctx.exception.codigo, "TOKEN_INVALIDO")
        self.assertIsNotNone(db.autenticar(self.email, self.clave))

    def test_clave_corta_rechazada_sin_consumir_token(self):
        token = db.crear_token_recuperacion(self.email)["token"]
        with self.assertRaises(db.ErrorUsuario) as ctx:
            db.restablecer_clave_con_token(token, "corta")
        self.assertIn("8 y 128", ctx.exception.errores[0])
        self.assertEqual(ctx.exception.codigo, "CLAVE_INVALIDA")

        # El token sigue siendo válido si el primer intento falló por validación de longitud.
        self.assertTrue(db.validar_token_recuperacion(token))
        self.assertTrue(db.restablecer_clave_con_token(token, "clavevalida123"))
        self.assertIsNotNone(db.autenticar(self.email, "clavevalida123"))


class RecuperacionFlujoRealTest(unittest.TestCase):
    """Pruebas end-to-end contra Flask + PostgreSQL real (mockeando solo el webhook externo n8n)."""

    CSRF = {"X-Capitalia-CSRF": "1"}

    def setUp(self):
        if not db.activo():
            self.skipTest("PostgreSQL no disponible")
        db.inicia()
        with servidor._AUTH_RATE_LOCK:
            servidor._INTENTOS_AUTH.clear()
        self.client = servidor.app.test_client()
        self.email = f"e2e-{uuid.uuid4().hex[:12]}@example.com"
        self.clave = "ClaveInicial123"
        self.uid = db.crear_usuario(self.email, "E2E Recuperacion", self.clave)["id"]
        self.config_patch = mock.patch.object(
            auth_mod,
            "_leer_config_n8n",
            return_value=("https://n8n.example.com/webhook/reset", "secret", "https://capitalia.example.com"),
        )
        self.config_patch.start()

    def tearDown(self):
        self.config_patch.stop()
        with servidor._AUTH_RATE_LOCK:
            servidor._INTENTOS_AUTH.clear()
        if getattr(self, "uid", None) and db.activo():
            with db._conectar() as con, con.cursor() as cur:
                cur.execute("DELETE FROM usuarios WHERE id = %s", (self.uid,))
                con.commit()

    def test_flujo_completo_y_un_solo_uso(self):
        capturado = {}

        def fake_webhook(webhook_url, webhook_secret, email, nombre, enlace, expira_minutos):
            capturado["email"] = email
            capturado["enlace"] = enlace

        with mock.patch.object(auth_mod, "_enviar_webhook_n8n_reset", side_effect=fake_webhook):
            resp = self.client.post(
                "/api/auth/recuperar",
                json={"email": self.email},
                headers=self.CSRF,
            )
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.get_json()["ok"])
        self.assertIn("/restablecer#token=", capturado["enlace"])
        token = _extraer_token_de_enlace(capturado["enlace"])
        self.assertTrue(token)

        # Validar token antes de mostrar formulario
        val = self.client.post(
            "/api/auth/restablecer/validar",
            json={"token": token},
            headers=self.CSRF,
        )
        self.assertEqual(val.status_code, 200)
        self.assertTrue(val.get_json()["ok"])

        # Contraseña corta devuelve CLAVE_INVALIDA y NO consume el token
        corta = self.client.post(
            "/api/auth/restablecer",
            json={"token": token, "clave": "123"},
            headers=self.CSRF,
        )
        self.assertEqual(corta.status_code, 400)
        self.assertEqual(corta.get_json()["codigo"], "CLAVE_INVALIDA")

        val2 = self.client.post(
            "/api/auth/restablecer/validar",
            json={"token": token},
            headers=self.CSRF,
        )
        self.assertEqual(val2.status_code, 200)
        self.assertTrue(val2.get_json()["ok"])

        # Restablecer con contraseña nueva válida
        nueva = "ClaveNueva456"
        ok = self.client.post(
            "/api/auth/restablecer",
            json={"token": token, "clave": nueva},
            headers=self.CSRF,
        )
        self.assertEqual(ok.status_code, 200)
        self.assertTrue(ok.get_json()["ok"])

        # Login con antigua falla, con nueva funciona
        login_vieja = self.client.post(
            "/api/auth/login",
            json={"email": self.email, "clave": self.clave},
            headers=self.CSRF,
        )
        self.assertEqual(login_vieja.status_code, 401)
        login_nueva = self.client.post(
            "/api/auth/login",
            json={"email": self.email, "clave": nueva},
            headers=self.CSRF,
        )
        self.assertEqual(login_nueva.status_code, 200)
        self.assertTrue(login_nueva.get_json()["ok"])

        # Reutilizar el mismo enlace debe fallar en validar y en restablecer
        val_usado = self.client.post(
            "/api/auth/restablecer/validar",
            json={"token": token},
            headers=self.CSRF,
        )
        self.assertEqual(val_usado.status_code, 400)
        self.assertEqual(val_usado.get_json()["codigo"], "TOKEN_INVALIDO")

        tercera = "TerceraClave789"
        reuso = self.client.post(
            "/api/auth/restablecer",
            json={"token": token, "clave": tercera},
            headers=self.CSRF,
        )
        self.assertEqual(reuso.status_code, 400)
        self.assertEqual(reuso.get_json()["codigo"], "TOKEN_INVALIDO")

        # La contraseña sigue siendo la segunda, no la tercera
        login_check = self.client.post(
            "/api/auth/login",
            json={"email": self.email, "clave": nueva},
            headers=self.CSRF,
        )
        self.assertEqual(login_check.status_code, 200)
        login_tercera = self.client.post(
            "/api/auth/login",
            json={"email": self.email, "clave": tercera},
            headers=self.CSRF,
        )
        self.assertEqual(login_tercera.status_code, 401)

    def test_token_caducado_en_flujo_http(self):
        enlaces = []

        def fake_webhook(webhook_url, webhook_secret, email, nombre, enlace, expira_minutos):
            enlaces.append(enlace)

        with mock.patch.object(auth_mod, "_enviar_webhook_n8n_reset", side_effect=fake_webhook):
            resp = self.client.post(
                "/api/auth/recuperar",
                json={"email": self.email},
                headers=self.CSRF,
            )
        self.assertEqual(resp.status_code, 200)
        token = _extraer_token_de_enlace(enlaces[0])
        h = hashlib.sha256(token.encode("utf-8")).hexdigest()

        with db._conectar() as con, con.cursor() as cur:
            cur.execute(
                "UPDATE tokens_recuperacion SET expira = now() - interval '1 minute' WHERE token_hash = %s",
                (h,),
            )
            con.commit()

        val = self.client.post(
            "/api/auth/restablecer/validar",
            json={"token": token},
            headers=self.CSRF,
        )
        self.assertEqual(val.status_code, 400)
        self.assertEqual(val.get_json()["codigo"], "TOKEN_INVALIDO")

        rst = self.client.post(
            "/api/auth/restablecer",
            json={"token": token, "clave": "ClaveCaducada999"},
            headers=self.CSRF,
        )
        self.assertEqual(rst.status_code, 400)
        self.assertEqual(rst.get_json()["codigo"], "TOKEN_INVALIDO")

        login_orig = self.client.post(
            "/api/auth/login",
            json={"email": self.email, "clave": self.clave},
            headers=self.CSRF,
        )
        self.assertEqual(login_orig.status_code, 200)

    def test_segundo_enlace_invalida_el_primero(self):
        enlaces = []

        def fake_webhook(webhook_url, webhook_secret, email, nombre, enlace, expira_minutos):
            enlaces.append(enlace)

        with mock.patch.object(auth_mod, "_enviar_webhook_n8n_reset", side_effect=fake_webhook):
            r1 = self.client.post("/api/auth/recuperar", json={"email": self.email}, headers=self.CSRF)
            r2 = self.client.post("/api/auth/recuperar", json={"email": self.email}, headers=self.CSRF)
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r2.status_code, 200)
        token_a = _extraer_token_de_enlace(enlaces[0])
        token_b = _extraer_token_de_enlace(enlaces[1])
        self.assertNotEqual(token_a, token_b)

        val_a = self.client.post("/api/auth/restablecer/validar", json={"token": token_a}, headers=self.CSRF)
        self.assertEqual(val_a.status_code, 400)
        self.assertEqual(val_a.get_json()["codigo"], "TOKEN_INVALIDO")

        rst_a = self.client.post(
            "/api/auth/restablecer",
            json={"token": token_a, "clave": "ClaveTokenA999"},
            headers=self.CSRF,
        )
        self.assertEqual(rst_a.status_code, 400)
        self.assertEqual(rst_a.get_json()["codigo"], "TOKEN_INVALIDO")

        val_b = self.client.post("/api/auth/restablecer/validar", json={"token": token_b}, headers=self.CSRF)
        self.assertEqual(val_b.status_code, 200)
        rst_b = self.client.post(
            "/api/auth/restablecer",
            json={"token": token_b, "clave": "ClaveTokenB999"},
            headers=self.CSRF,
        )
        self.assertEqual(rst_b.status_code, 200)

    def test_fallo_webhook_revoca_token(self):
        err = urllib.error.HTTPError(
            "https://n8n.example.com/webhook/reset", 500, "Error", {}, None
        )
        with mock.patch.object(auth_mod, "_enviar_webhook_n8n_reset", side_effect=err):
            resp = self.client.post(
                "/api/auth/recuperar",
                json={"email": self.email},
                headers=self.CSRF,
            )
        self.assertEqual(resp.status_code, 502)

        with db._conectar() as con, con.cursor() as cur:
            cur.execute(
                "SELECT count(*) AS total FROM tokens_recuperacion WHERE usuario_id = %s AND usado IS NULL",
                (self.uid,),
            )
            self.assertEqual(cur.fetchone()["total"], 0)

    def test_csrf_protege_validar_token(self):
        resp = self.client.post("/api/auth/restablecer/validar", json={"token": "cualquiera"})
        self.assertEqual(resp.status_code, 403)


if __name__ == "__main__":
    unittest.main()
