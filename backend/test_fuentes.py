# -*- coding: utf-8 -*-
"""Pruebas unitarias offline de fuentes.py (Morningstar, FT, Yahoo FX) y buscar.probar."""

import json
import os
import tempfile
import unittest
from unittest.mock import patch

from . import buscar, fuentes


class _FakeResponse:
    def __init__(self, body):
        self._bytes = body.encode("utf-8") if isinstance(body, str) else body

    def read(self):
        return self._bytes

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        return False


class ClavesMorningstarTests(unittest.TestCase):
    def test_claves_morningstar_ts_env_validacion_y_dedup(self):
        with patch.dict(os.environ, {"MORNINGSTAR_TS_KEY": ""}, clear=False):
            self.assertEqual(fuentes.claves_morningstar_ts(), fuentes.MS_TS_CLAVES_DEFECTO)

        with patch.dict(os.environ, {"MORNINGSTAR_TS_KEY": "customKey1"}, clear=False):
            claves = fuentes.claves_morningstar_ts()
            self.assertEqual(claves[0], "customKey1")
            self.assertIn(fuentes.MS_TS_CLAVES_DEFECTO[0], claves)

        with patch.dict(
            os.environ,
            {"MORNINGSTAR_TS_KEY": " keyAlpha , bad/key, a, keyBeta, keyAlpha, fav18yujpm "},
            clear=False,
        ):
            self.assertEqual(
                fuentes.claves_morningstar_ts(),
                ("keyAlpha", "keyBeta", "fav18yujpm"),
            )

    def test_consultar_morningstar_ts_rotacion_y_cache_activa(self):
        xml_auth_fail = (
            "<WebServiceException><StatusCode>102</StatusCode>"
            "<StatusMessage>Authorization failed.</StatusMessage></WebServiceException>"
        )
        ok_json = json.dumps([[1796083200000, 12.392], [1796169600000, 12.426]])
        urls = []

        def fake_urlopen(req, timeout=30):
            url = req.full_url if hasattr(req, "full_url") else str(req)
            urls.append(url)
            if "/claveRevocada?" in url:
                return _FakeResponse(xml_auth_fail)
            if "/claveBuena?" in url:
                return _FakeResponse(ok_json)
            raise AssertionError(f"URL inesperada: {url}")

        with tempfile.TemporaryDirectory() as tmp:
            fuentes.configurar_entorno(tmp, sin_red=False, solo_faltan=False, limpiar=True)
            with (
                patch.dict(os.environ, {"MORNINGSTAR_TS_KEY": "claveRevocada,claveBuena"}, clear=False),
                patch.object(fuentes.urllib.request, "urlopen", side_effect=fake_urlopen),
            ):
                estado, payload = fuentes.consultar_morningstar_ts(
                    "F00001SELY", "]2]0]FOESP$$ALL", "2026-12-01", "2026-12-27"
                )
                self.assertEqual(estado, "ok")
                self.assertEqual(len(payload), 2)
                self.assertEqual(fuentes._MS_CLAVE_ACTIVA, "claveBuena")

                # Segunda llamada debe empezar directamente por claveBuena
                urls.clear()
                estado2, payload2 = fuentes.consultar_morningstar_ts(
                    "F00001SELY", "]2]0]FOESP$$ALL", "2026-12-01", "2026-12-27"
                )
                self.assertEqual(estado2, "ok")
                self.assertEqual(len(payload2), 2)
                self.assertEqual(len(urls), 1)
                self.assertIn("/claveBuena?", urls[0])

    def test_consultar_morningstar_ts_todas_fallan_auth(self):
        xml_auth_fail = "<WebServiceException><StatusCode>102</StatusCode></WebServiceException>"

        with tempfile.TemporaryDirectory() as tmp:
            fuentes.configurar_entorno(tmp, sin_red=False, solo_faltan=False, limpiar=True)
            with (
                patch.dict(os.environ, {"MORNINGSTAR_TS_KEY": "claveBad1"}, clear=False),
                patch.object(
                    fuentes.urllib.request,
                    "urlopen",
                    return_value=_FakeResponse(xml_auth_fail),
                ),
            ):
                # Hacer que ambas claves devuelvan XML inválido
                def fake_open(req, timeout=30):
                    return _FakeResponse(xml_auth_fail)

                with patch.object(fuentes.urllib.request, "urlopen", side_effect=fake_open):
                    estado, payload = fuentes.consultar_morningstar_ts(
                        "F00001SELY", "]2]0]FOESP$$ALL", "2026-12-01", "2026-12-27"
                    )
            self.assertEqual(estado, "auth_failed")
            self.assertIsNotNone(payload)


class FinancialTimesTests(unittest.TestCase):
    def test_parsear_tabla_ft(self):
        html_tabla = (
            '<tr><td><span class="mod-ui-hide-small-below">Wednesday, December 23, 2026</span>'
            '<span class="mod-ui-hide-medium-above">Wed, Dec 23, 2026</span></td>'
            "<td>2,700.00</td><td>2,710.00</td><td>2,695.00</td><td>2,702.10</td><td>0</td></tr>"
            "<tr><td>Tuesday, December 22, 2026</td><td>--</td><td>--</td><td>--</td><td>--</td><td>0</td></tr>"
            "<tr><td>Monday, January 05, 2026</td><td>12.40</td><td>12.40</td><td>12.40</td><td>12.40</td><td>0</td></tr>"
            "<tr><td>Fila incompleta</td><td>10.00</td></tr>"
        )
        res = fuentes._parsear_tabla_ft(html_tabla)
        self.assertEqual(res, {"2026-12-23": 2702.1, "2026-01-05": 12.4})

    def test_descargar_ft_resuelve_xid_y_cachea(self):
        page_html = (
            '<div data-mod-config="{&quot;xid&quot;:&quot;1009267362&quot;,'
            '&quot;symbol&quot;:&quot;IE000N51F726:EUR&quot;}"></div>'
        )
        ajax_json = json.dumps({
            "data": {},
            "html": (
                "<tr><td>Wednesday, December 23, 2026</td>"
                "<td>12.57</td><td>12.57</td><td>12.57</td><td>12.57</td><td>0</td></tr>"
            ),
        })

        def fake_urlopen(req, timeout=20):
            url = req.full_url if hasattr(req, "full_url") else str(req)
            if "tearsheet/historical" in url:
                return _FakeResponse(page_html)
            if "get-historical-prices" in url and "symbol=1009267362" in url:
                return _FakeResponse(ajax_json)
            raise AssertionError(f"URL inesperada: {url}")

        with tempfile.TemporaryDirectory() as tmp:
            fuentes.configurar_entorno(tmp, sin_red=False, solo_faltan=False, limpiar=True)
            with patch.object(fuentes.urllib.request, "urlopen", side_effect=fake_urlopen):
                precios, moneda = fuentes.descargar_ft("IE000N51F726")
            self.assertEqual(moneda, "EUR")
            self.assertEqual(precios, {"2026-12-23": 12.57})
            cache_ft = os.path.join(tmp, "FT_IE000N51F726.json")
            self.assertTrue(os.path.exists(cache_ft))
            with open(cache_ft, "r", encoding="utf-8") as f:
                guardado = json.load(f)
            self.assertEqual(guardado, {"moneda": "EUR", "precios": {"2026-12-23": 12.57}})
            mapa_xid = fuentes.lee_cache(os.path.join(tmp, "_isin_ft.json"))
            self.assertEqual(mapa_xid["IE000N51F726"], {"xid": "1009267362", "moneda": "EUR"})


class CascadaYDivisaTests(unittest.TestCase):
    def test_yahoo_por_secid_prioriza_ticker_dot_f(self):
        search_json = json.dumps({
            "quotes": [
                {"symbol": "0P0001COSJ", "quoteType": "MUTUALFUND", "exchange": "PNK"},
                {"symbol": "0P0001EURF.F", "quoteType": "MUTUALFUND", "exchange": "FRA"},
            ]
        })

        with tempfile.TemporaryDirectory() as tmp:
            fuentes.configurar_entorno(tmp, sin_red=False, solo_faltan=False, limpiar=True)
            with (
                patch.object(fuentes, "_ms_info_secid", return_value={"isin": "IE00BDZVHT63", "moneda": "USD"}),
                patch.object(fuentes.urllib.request, "urlopen", return_value=_FakeResponse(search_json)),
            ):
                tk = fuentes._yahoo_por_secid("F0000103YN")
            self.assertEqual(tk, "0P0001EURF.F")

    def test_descarga_series_convierte_divisa_yahoo_usd_a_eur(self):
        xml_auth_fail = "<WebServiceException><StatusCode>102</StatusCode></WebServiceException>"
        ts = 1798070400  # 2026-12-24 UTC
        yahoo_fund = json.dumps({
            "chart": {
                "result": [{
                    "meta": {"currency": "USD"},
                    "timestamp": [ts],
                    "indicators": {"quote": [{"close": [10.0]}]},
                }]
            }
        })
        yahoo_fx = json.dumps({
            "chart": {
                "result": [{
                    "meta": {"currency": "EUR"},
                    "timestamp": [ts],
                    "indicators": {"quote": [{"close": [0.9]}]},
                }]
            }
        })

        def fake_urlopen(req, timeout=30):
            url = req.full_url if hasattr(req, "full_url") else str(req)
            if "timeseries_price" in url:
                return _FakeResponse(xml_auth_fail)
            if "0P0001COSJ" in url:
                return _FakeResponse(yahoo_fund)
            if "USDEUR%3DX" in url or "USDEUR=X" in url:
                return _FakeResponse(yahoo_fx)
            raise AssertionError(f"URL inesperada: {url}")

        with tempfile.TemporaryDirectory() as tmp:
            fuentes.configurar_entorno(tmp, sin_red=False, solo_faltan=False, limpiar=True)
            fuentes.guarda_cache(os.path.join(tmp, "_isin_yahoo.json"), {"F0000103YN": "0P0001COSJ"})
            productos = [{
                "id": "p_usd",
                "corto": "Fidelity Pac USD",
                "fuente": "morningstar",
                "codigo": "F0000103YN",
                "moneda": "EUR",
            }]
            with (
                patch.object(fuentes.urllib.request, "urlopen", side_effect=fake_urlopen),
                patch.object(fuentes, "_ms_info_secid", return_value={"isin": "IE00BDZVHT63", "moneda": "USD"}),
                patch.object(fuentes, "descargar_ft", return_value=({}, None)),
                patch.object(fuentes, "_ms_ultimo_vl_detalle", return_value=None),
            ):
                series = fuentes.descarga_series(productos)

            valores = list(series["MS:F0000103YN"].values())
            self.assertEqual(len(valores), 1)
            self.assertAlmostEqual(valores[0], 9.0, places=4)

    def test_cascada_ft_cubre_morningstar_sin_avisos(self):
        with tempfile.TemporaryDirectory() as tmp:
            fuentes.configurar_entorno(tmp, sin_red=False, solo_faltan=False, limpiar=True)
            productos = [{
                "id": "p_eur",
                "corto": "iShares Dev World",
                "fuente": "morningstar",
                "codigo": "F00001SELY",
                "identificador": "IE000N51F726",
                "moneda": "EUR",
            }]

            def fake_descargar_ms(secid, universo="]2]0]FOESP$$ALL", anos=30, avisar_caida=True):
                fuentes._MS_SERIES_CAIDA = True
                return {}

            with (
                patch.object(fuentes, "descargar_morningstar", side_effect=fake_descargar_ms),
                patch.object(fuentes, "_ms_info_secid", return_value={"isin": "IE000N51F726", "moneda": "EUR"}),
                patch.object(fuentes, "descargar_ft", return_value=({"2026-12-23": 12.57}, "EUR")),
                patch.object(fuentes, "_yahoo_por_secid", return_value=None),
            ):
                series = fuentes.descarga_series(productos)

            self.assertEqual(series["MS:F00001SELY"], {"2026-12-23": 12.57})
            self.assertEqual(fuentes.AVISOS, [])

    def test_cascada_pension_sin_respaldo_emite_aviso_y_conserva_vl(self):
        with tempfile.TemporaryDirectory() as tmp:
            fuentes.configurar_entorno(tmp, sin_red=False, solo_faltan=False, limpiar=True)
            productos = [{
                "id": "p_pen",
                "corto": "Indexa Empleo PP",
                "tipo": "pension",
                "fuente": "morningstar",
                "codigo": "F00001SHHR",
                "moneda": "EUR",
            }]

            def fake_descargar_ms(secid, universo="]2]0]FOESP$$ALL", anos=30, avisar_caida=True):
                self.assertEqual(universo, "]2]0]FOESP$$PEN")
                fuentes._MS_SERIES_CAIDA = True
                return {"2026-12-23": 13.469}

            with (
                patch.object(fuentes, "descargar_morningstar", side_effect=fake_descargar_ms),
                patch.object(fuentes, "_ms_info_secid", return_value={}),
                patch.object(fuentes, "_yahoo_por_secid", return_value=None),
            ):
                series = fuentes.descarga_series(productos)

            self.assertEqual(series["MS:F00001SHHR"], {"2026-12-23": 13.469})
            self.assertEqual(len(fuentes.AVISOS), 1)
            self.assertIn("Indexa Empleo PP", fuentes.AVISOS[0])
            self.assertIn("Financial Times", fuentes.AVISOS[0])


class BuscarProbarMorningstarTests(unittest.TestCase):
    def test_probar_morningstar_exito_timeseries(self):
        with patch.object(
            fuentes,
            "consultar_morningstar_ts",
            return_value=("ok", [[1797984000000, 12.574]]),
        ):
            info = buscar.probar("morningstar", "F00001SELY")
        self.assertEqual(
            info,
            {
                "precio": 12.574,
                "moneda": "EUR",
                "mercado": "Morningstar ES",
                "fecha": "2026-12-23",
            },
        )

    def test_yahoo_range_max_mensual_reintenta_diario(self):
        urls = []
        ts_diario = [1797984000, 1798070400]
        resp_mensual = json.dumps({
            "chart": {
                "result": [{
                    "meta": {"currency": "EUR", "dataGranularity": "1mo"},
                    "timestamp": [1796083200],
                    "indicators": {"quote": [{"close": [0.92]}]},
                }]
            }
        })
        resp_diaria = json.dumps({
            "chart": {
                "result": [{
                    "meta": {"currency": "EUR", "dataGranularity": "1d"},
                    "timestamp": ts_diario,
                    "indicators": {"quote": [{"close": [0.931, 0.9342]}]},
                }]
            }
        })

        def fake_urlopen(req, timeout=30):
            url = req.full_url if hasattr(req, "full_url") else str(req)
            urls.append(url)
            if "range=max" in url:
                return _FakeResponse(resp_mensual)
            if "period1=" in url and "period2=" in url and "interval=1d" in url:
                return _FakeResponse(resp_diaria)
            raise AssertionError(f"URL inesperada: {url}")

        with tempfile.TemporaryDirectory() as tmp:
            fuentes.configurar_entorno(tmp, sin_red=False, solo_faltan=False, limpiar=True)
            with patch.object(fuentes.urllib.request, "urlopen", side_effect=fake_urlopen):
                serie = fuentes.descargar_serie("USDEUR=X")
            self.assertEqual(len(urls), 2)
            self.assertEqual(len(serie), 2)
            self.assertAlmostEqual(serie[max(serie)], 0.9342, places=4)

    def test_combinar_vl_yahoo_conserva_4_decimales_sobre_ft(self):
        yh = {"2026-12-23": 12.5740, "2026-12-22": 12.5704}
        ft = {"2026-12-23": 12.57, "2026-12-22": 12.57, "2026-12-19": 12.40}
        combinada = fuentes.combinar_vl(yh, ft, "Test", fuente_prim="Yahoo", fuente_sec="FT")
        self.assertEqual(combinada, {
            "2026-12-23": 12.5740,
            "2026-12-22": 12.5704,
            "2026-12-19": 12.40,
        })

    def test_ms_ultimo_vl_no_contamina_cache_con_usd(self):
        with patch.object(
            fuentes,
            "_ms_ultimo_vl_detalle",
            return_value=("2026-12-24", 7.8896, "FOESP$$ALL", "USD"),
        ):
            self.assertIsNone(fuentes._ms_ultimo_vl("F0000103YN", {}))

        with patch.object(
            fuentes,
            "_ms_ultimo_vl_detalle",
            return_value=("2026-12-23", 13.46934, "FOESP$$PEN", "EUR"),
        ):
            self.assertEqual(fuentes._ms_ultimo_vl("F00001SHHR", {}), ("2026-12-23", 13.46934))

    def test_probar_morningstar_fallback_screener_tras_auth_failed(self):
        with (
            patch.object(fuentes, "consultar_morningstar_ts", return_value=("auth_failed", None)),
            patch.object(
                fuentes,
                "_ms_ultimo_vl_detalle",
                return_value=("2026-12-23", 13.46934, "FOESP$$PEN", "EUR"),
            ),
        ):
            info = buscar.probar("morningstar", "F00001SHHR")
        self.assertEqual(
            info,
            {
                "precio": 13.4693,
                "moneda": "EUR",
                "mercado": "Morningstar Pensiones",
                "fecha": "2026-12-23",
            },
        )

        with (
            patch.object(fuentes, "consultar_morningstar_ts", return_value=("auth_failed", None)),
            patch.object(
                fuentes,
                "_ms_ultimo_vl_detalle",
                return_value=("2026-12-24", 7.8896, "FOESP$$ALL", "USD"),
            ),
        ):
            info_usd = buscar.probar("morningstar", "F0000103YN")
        self.assertEqual(
            info_usd,
            {
                "precio": 7.8896,
                "moneda": "USD",
                "mercado": "Morningstar ES",
                "fecha": "2026-12-24",
            },
        )


class PreciosVivoTests(unittest.TestCase):
    def test_obtener_precios_vivo_todos_los_tipos_y_fx(self):
        llamadas = []

        def fake_urlopen(req, timeout=5):
            url = req.full_url if hasattr(req, "full_url") else str(req)
            llamadas.append(url)
            if "finance.yahoo.com/v8/finance/chart/VWCE.DE" in url:
                return _FakeResponse(json.dumps({
                    "chart": {"result": [{"meta": {"regularMarketPrice": 125.5}}]}
                }))
            if "finance.yahoo.com/v8/finance/chart/AAPL" in url:
                return _FakeResponse(json.dumps({
                    "chart": {"result": [{"meta": {"regularMarketPrice": 200.0}}]}
                }))
            if "finance.yahoo.com/v8/finance/chart/USDEUR%3DX" in url or "USDEUR=X" in url:
                return _FakeResponse(json.dumps({
                    "chart": {"result": [{"meta": {"regularMarketPrice": 0.9}}]}
                }))
            if "api.coingecko.com/api/v3/simple/price" in url:
                return _FakeResponse(json.dumps({"bitcoin": {"eur": 85000.0}}))
            if "security/screener" in url and "F00001EUR" in url:
                return _FakeResponse(json.dumps({
                    "rows": [{
                        "SecId": "F00001EUR",
                        "ClosePrice": 14.25,
                        "ClosePriceDate": "2026-12-27",
                        "Universe": "FOESP$$ALL",
                        "PriceCurrency": "EUR",
                    }]
                }))
            if "security/screener" in url and "F00001USD" in url:
                return _FakeResponse(json.dumps({
                    "rows": [{
                        "SecId": "F00001USD",
                        "ClosePrice": 100.0,
                        "ClosePriceDate": "2026-12-27",
                        "Universe": "FOESP$$ALL",
                        "PriceCurrency": "USD",
                    }]
                }))
            raise AssertionError(f"URL inesperada: {url}")

        productos = [
            {"id": "yh_eur", "fuente": "yahoo", "codigo": "VWCE.DE", "moneda": "EUR"},
            {"id": "yh_usd", "fuente": "yahoo", "codigo": "AAPL", "moneda": "USD"},
            {"id": "cg_btc", "fuente": "coingecko", "codigo": "bitcoin", "moneda": "EUR"},
            {"id": "ms_eur", "fuente": "morningstar", "codigo": "F00001EUR", "moneda": "EUR"},
            {"id": "ms_usd", "fuente": "morningstar", "codigo": "F00001USD", "moneda": "EUR"},
            {"id": "manual_1", "fuente": "manual", "codigo": "", "moneda": "EUR"},
        ]

        with tempfile.TemporaryDirectory() as tmp:
            fuentes.configurar_entorno(tmp, sin_red=False, solo_faltan=False, limpiar=True)
            with patch.object(fuentes.urllib.request, "urlopen", side_effect=fake_urlopen):
                precios = fuentes.obtener_precios_vivo(productos)

        self.assertEqual(precios["yh_eur"], 125.5)
        self.assertEqual(precios["yh_usd"], 180.0)
        self.assertEqual(precios["cg_btc"], 85000.0)
        self.assertEqual(precios["ms_eur"], 14.25)
        # El fondo Morningstar que reporta USD debe convertirse siempre con USDEUR=X
        self.assertEqual(precios["ms_usd"], 90.0)
        self.assertNotIn("manual_1", precios)

    def test_obtener_precios_vivo_cache_ttl_y_stale_fallback(self):
        contador = {"yh": 0}
        reloj = {"t": 1000.0}

        def fake_urlopen(req, timeout=5):
            contador["yh"] += 1
            if contador["yh"] == 1:
                return _FakeResponse(json.dumps({
                    "chart": {"result": [{"meta": {"regularMarketPrice": 111.25}}]}
                }))
            raise OSError("network down")

        productos = [{"id": "yh1", "fuente": "yahoo", "codigo": "IWDA.AS", "moneda": "EUR"}]

        with tempfile.TemporaryDirectory() as tmp:
            fuentes.configurar_entorno(tmp, sin_red=False, solo_faltan=False, limpiar=True)
            with (
                patch.object(fuentes.time, "monotonic", side_effect=lambda: reloj["t"]),
                patch.object(fuentes.urllib.request, "urlopen", side_effect=fake_urlopen),
            ):
                p1 = fuentes.obtener_precios_vivo(productos)
                self.assertEqual(p1, {"yh1": 111.25})
                self.assertEqual(contador["yh"], 1)

                # Dentro del TTL no debe golpear la red
                reloj["t"] = 1005.0
                p2 = fuentes.obtener_precios_vivo(productos)
                self.assertEqual(p2, {"yh1": 111.25})
                self.assertEqual(contador["yh"], 1)

                # Expirado el TTL y con red caída, conserva último valor válido (stale-while-error)
                reloj["t"] = 1000.0 + fuentes.LIVE_TTL_YAHOO + 5.0
                p3 = fuentes.obtener_precios_vivo(productos)
                self.assertEqual(p3, {"yh1": 111.25})
                self.assertEqual(contador["yh"], 2)

    def test_coingecko_fallback_binance_en_error(self):
        def fake_urlopen(req, timeout=5):
            url = req.full_url if hasattr(req, "full_url") else str(req)
            if "api.coingecko.com" in url:
                raise OSError("HTTP 429")
            if "api.binance.com" in url and "BTCEUR" in url:
                return _FakeResponse(json.dumps({"symbol": "BTCEUR", "price": "88000.50"}))
            if "api.binance.com" in url and "ETHEUR" in url:
                return _FakeResponse(json.dumps({"symbol": "ETHEUR", "price": "3200.25"}))
            raise AssertionError(f"URL inesperada: {url}")

        with tempfile.TemporaryDirectory() as tmp:
            fuentes.configurar_entorno(tmp, sin_red=False, solo_faltan=False, limpiar=True)
            with patch.object(fuentes.urllib.request, "urlopen", side_effect=fake_urlopen):
                precios = fuentes.precios_coingecko_vivo(["bitcoin", "ethereum"])

        self.assertEqual(precios, {"bitcoin": 88000.5, "ethereum": 3200.25})

    def test_endpoint_precios_vivo_incluye_morningstar_para_pro(self):
        from . import servidor as srv

        cfg_mock = {
            "productos": [
                {"id": "ms1", "fuente": "morningstar", "codigo": "F00001EUR", "moneda": "EUR"},
                {"id": "yh1", "fuente": "yahoo", "codigo": "VWCE.DE", "moneda": "EUR"},
            ]
        }
        client = srv.app.test_client()
        with (
            patch.object(srv.db, "activo", return_value=False),
            patch.object(srv, "obtener_estado_usuario", return_value=("propio", cfg_mock, None, {})),
            patch.object(srv.motor, "obtener_precios_vivo", return_value={"ms1": 14.25, "yh1": 125.5}) as m_vivo,
        ):
            r = client.get("/api/precios-vivo")
        self.assertEqual(r.status_code, 200)
        body = r.get_json()
        self.assertTrue(body["ok"])
        self.assertEqual(body["precios"], {"ms1": 14.25, "yh1": 125.5})
        m_vivo.assert_called_once_with(cfg_mock["productos"])


if __name__ == "__main__":
    unittest.main()
