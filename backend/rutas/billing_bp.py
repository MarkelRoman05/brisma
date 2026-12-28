# -*- coding: utf-8 -*-
"""Rutas de planes, suscripciones, simulación PoC y webhook de facturación."""

import datetime as dt
import hashlib
import hmac
import logging
import os
import uuid

from flask import Blueprint, jsonify, request, session

from .. import planes

billing_bp = Blueprint("billing", __name__)

_ACCIONES_POC_VALIDAS = {"free", "trialing", "founding", "pro_mensual", "past_due"}


def _aplicar_transicion_poc(srv, uid, accion):
    ahora = dt.datetime.now(dt.timezone.utc)
    if accion == "free":
        sub = srv.db.actualizar_suscripcion(
            uid, plan="free", estado="expired", proveedor="poc",
            trial_fin=None, periodo_inicio=None, periodo_fin=None, precio_id=None,
        )
    elif accion == "trialing":
        fin = ahora + dt.timedelta(days=14)
        sub = srv.db.actualizar_suscripcion(
            uid, plan="free", estado="trialing", proveedor="poc",
            trial_fin=fin, periodo_inicio=ahora, periodo_fin=fin, precio_id=None,
        )
    elif accion == "founding":
        sub = srv.db.actualizar_suscripcion(
            uid, plan="founding", estado="active", proveedor="poc",
            trial_fin=None, periodo_inicio=ahora, periodo_fin=ahora + dt.timedelta(days=365),
            precio_id="poc_founding_12eur_anio",
        )
    elif accion == "pro_mensual":
        sub = srv.db.actualizar_suscripcion(
            uid, plan="pro_mensual", estado="active", proveedor="poc",
            trial_fin=None, periodo_inicio=ahora, periodo_fin=ahora + dt.timedelta(days=30),
            precio_id="poc_pro_299eur_mes",
        )
    elif accion == "past_due":
        sub = srv.db.actualizar_suscripcion(
            uid, plan="pro_mensual", estado="past_due", proveedor="poc",
            trial_fin=None, periodo_inicio=ahora - dt.timedelta(days=30), periodo_fin=ahora,
            precio_id="poc_pro_299eur_mes",
        )
    else:
        raise ValueError("Acción PoC no válida.")

    srv.db.registrar_evento_pago(
        evento_id=f"poc_{uuid.uuid4().hex}",
        proveedor="poc",
        tipo=f"poc.{accion}",
        usuario_id=uid,
        payload={"accion": accion},
    )
    return sub


@billing_bp.get("/api/billing/planes")
def api_billing_planes():
    return jsonify(
        ok=True,
        planes=planes.CATALOGO_PLANES,
        modoBilling=planes.modo_billing(),
    )


@billing_bp.get("/api/billing/estado")
def api_billing_estado():
    from .. import servidor as srv

    uid = srv.uid_actual()
    sub = srv.suscripcion_actual(uid)
    _, cfg, _, _ = srv.obtener_estado_usuario()
    num_prods = len((cfg or {}).get("productos") or [])
    max_prods = None if sub["esPro"] else planes.LIMITES_FREE["maxProductos"]
    return jsonify(
        ok=True,
        suscripcion=sub,
        planes=planes.CATALOGO_PLANES,
        uso={
            "productosActuales": num_prods,
            "maxProductos": max_prods,
        },
        modoBilling=planes.modo_billing(),
    )


@billing_bp.post("/api/billing/poc/cambiar-plan")
def api_billing_poc_cambiar_plan():
    from .. import servidor as srv

    if planes.modo_billing() != "poc":
        return jsonify(
            ok=False,
            error="El cambio de plan de prueba solo está habilitado en modo PoC.",
            errores=["El cambio de plan de prueba solo está habilitado en modo PoC."],
        ), 403
    if not srv.db.activo():
        return jsonify(ok=False, error="El cambio de plan PoC requiere conexión activa con nuestra base de datos."), 400
    uid = session.get("usuario_id")
    if not uid:
        return jsonify(ok=False, error="Tu sesión ha caducado. Inicia sesión de nuevo."), 401

    body = request.get_json(silent=True) or {}
    accion = (body.get("accion") or body.get("plan") or "").strip().lower()
    if accion not in _ACCIONES_POC_VALIDAS:
        return jsonify(ok=False, error="Acción de plan PoC no válida."), 400

    try:
        sub = _aplicar_transicion_poc(srv, uid, accion)
        usuario, _ = srv.db.obtener_contexto_usuario(uid)
        _, cfg, calc, _ = srv.obtener_estado_usuario()
        if calc is None and (cfg.get("productos") or cfg.get("movimientos") or cfg.get("valoraciones")):
            calc = srv.recalcula(descargar="faltan")
        datos_resp = planes.aplicar_gating_panel(calc, sub)
    except Exception:
        logging.exception("Error cambiando plan PoC para usuario %s", uid)
        return jsonify(ok=False, error="No se pudo cambiar el plan de prueba."), 500

    return jsonify(ok=True, suscripcion=sub, usuario=usuario, datos=datos_resp)


@billing_bp.post("/api/billing/checkout")
def api_billing_checkout():
    from .. import servidor as srv

    body = request.get_json(silent=True) or {}
    plan = (body.get("plan") or "").strip().lower()
    if plan not in ("founding", "pro_mensual"):
        return jsonify(ok=False, error="Plan no válido para checkout."), 400

    modo = planes.modo_billing()
    if modo != "poc":
        return jsonify(
            ok=False,
            modo=modo,
            error="La pasarela de pago externa todavía no está activada en este entorno.",
        ), 501

    if not srv.db.activo():
        return jsonify(ok=False, error="El checkout simulado requiere conexión activa con nuestra base de datos."), 400
    uid = session.get("usuario_id")
    if not uid:
        return jsonify(ok=False, error="Tu sesión ha caducado. Inicia sesión de nuevo."), 401

    sub = _aplicar_transicion_poc(srv, uid, plan)
    usuario, _ = srv.db.obtener_contexto_usuario(uid)
    _, _, calc, _ = srv.obtener_estado_usuario()
    datos_resp = planes.aplicar_gating_panel(calc, sub)
    return jsonify(ok=True, modo="poc", suscripcion=sub, usuario=usuario, datos=datos_resp)


@billing_bp.post("/api/billing/portal")
def api_billing_portal():
    modo = planes.modo_billing()
    if modo == "poc":
        return jsonify(
            ok=True,
            modo="poc",
            mensaje="Gestión de suscripción disponible desde el selector PoC en /planes.",
        )
    return jsonify(
        ok=False,
        modo=modo,
        error="El portal de facturación externo todavía no está activado.",
    ), 501


@billing_bp.post("/api/billing/webhook")
def api_billing_webhook():
    # TODO(security): Endpoint público autenticado por firma HMAC-SHA256 del proveedor (exento de sesión y CSRF).
    from .. import servidor as srv

    secret = (os.environ.get("CAPITALIA_BILLING_WEBHOOK_SECRET") or "").strip()
    if not secret:
        return jsonify(ok=False, error="Webhook de pagos no configurado."), 501

    cuerpo = request.get_data() or b""
    firma_recibida = (request.headers.get("X-Capitalia-Signature") or "").strip()
    firma_esperada = hmac.new(secret.encode("utf-8"), cuerpo, hashlib.sha256).hexdigest()
    if not firma_recibida or not hmac.compare_digest(firma_recibida, firma_esperada):
        return jsonify(ok=False, error="Firma de webhook inválida."), 401

    evento = request.get_json(silent=True) or {}
    evento_id = str(evento.get("id") or "").strip()
    tipo = str(evento.get("type") or "").strip()
    if not evento_id or not tipo:
        return jsonify(ok=False, error="Payload de webhook incompleto."), 400

    if not srv.db.activo():
        return jsonify(ok=True, duplicado=False)

    nuevo = srv.db.registrar_evento_pago(
        evento_id=evento_id,
        proveedor=planes.modo_billing(),
        tipo=tipo,
        usuario_id=None,
        payload=evento.get("data") if isinstance(evento.get("data"), dict) else {},
    )
    return jsonify(ok=True, duplicado=(not nuevo))
