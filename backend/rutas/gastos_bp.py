# -*- coding: utf-8 -*-
"""Rutas REST para el módulo Mis gastos."""

import datetime as dt
import re

from flask import Blueprint, Response, jsonify, request

from .. import almacen, db, gastos as mod_gastos, planes

gastos_bp = Blueprint("gastos", __name__)


def _error_respuesta(exc):
    errs = getattr(exc, "errores", [str(exc)])
    msg = errs[0] if errs else "Error de validación."
    codigo = getattr(exc, "codigo", None)
    status = 404 if codigo == "NO_ENCONTRADO" else 400
    return jsonify(ok=False, error=msg, errores=errs), status


def _meses_permitidos_free(gastos_todos, mes_hoy=None):
    mes_hoy = mes_hoy or mod_gastos.mes_de_fecha()
    todos = {mes_hoy}
    for g in gastos_todos:
        ym = str(g.get("fecha") or "")[:7]
        if mod_gastos.RE_MES.fullmatch(ym):
            todos.add(ym)
    ordenados = sorted(todos)
    return set(ordenados[-planes.LIMITES_FREE["maxMesesGastos"]:])


def _comprobar_mes_free(mes, gastos_todos, sub):
    if sub["esPro"]:
        return None
    permitidos = _meses_permitidos_free(gastos_todos)
    if mes not in permitidos:
        return planes.respuesta_requiere_pro(
            "gastos_pro",
            "El histórico de gastos anterior a los últimos 3 meses está incluido en Brisma Pro.",
        )
    return None


def _construir_respuesta_mes(store, mes, sub):
    cats = store.asegurar_categorias()
    todos = store.listar_gastos()
    payload = mod_gastos.construir_payload_mes(todos, cats, mes)
    return planes.aplicar_gating_gastos(payload, sub)


@gastos_bp.get("/api/gastos")
def api_gastos_listar():
    from .. import servidor as srv

    mes_raw = request.args.get("mes")
    if mes_raw is not None and mes_raw.strip():
        mes = mod_gastos.normalizar_mes(mes_raw, defecto_hoy=False)
        if not mes:
            return jsonify(ok=False, error="El mes indicado no es válido.", errores=["El mes indicado no es válido."]), 400
    else:
        mes = mod_gastos.mes_de_fecha()

    uid = srv.uid_actual()
    sub = srv.suscripcion_actual(uid)
    store = mod_gastos.obtener_store_gastos(uid, srv.DATOS_BASE)
    with srv._obtener_cerrojo_gastos(uid):
        cats = store.asegurar_categorias()
        todos = store.listar_gastos()
        if mes_raw is not None and mes_raw.strip():
            bloqueo = _comprobar_mes_free(mes, todos, sub)
            if bloqueo is not None:
                return bloqueo
        auto_creados = mod_gastos.sincronizar_recurrentes_hasta(store, mes)
        if auto_creados > 0:
            todos = store.listar_gastos()
        payload = mod_gastos.construir_payload_mes(todos, cats, mes)
        resp = planes.aplicar_gating_gastos(payload, sub)
    return jsonify(ok=True, recurrentesAutoCreados=auto_creados, **resp)


@gastos_bp.get("/api/gastos/media")
def api_gastos_media():
    from .. import servidor as srv

    uid = srv.uid_actual()
    store = mod_gastos.obtener_store_gastos(uid, srv.DATOS_BASE)
    with srv._obtener_cerrojo_gastos(uid):
        todos = store.listar_gastos()
    return jsonify(ok=True, mediaReal3m=mod_gastos.calcular_media_real_3m(todos))


@gastos_bp.post("/api/gastos")
def api_gastos_crear():
    from .. import servidor as srv

    datos = request.get_json(silent=True) or {}
    limpio, errores = mod_gastos.validar_gasto(datos)
    if errores:
        return jsonify(ok=False, error=errores[0], errores=errores), 400

    uid = srv.uid_actual()
    sub = srv.suscripcion_actual(uid)
    store = mod_gastos.obtener_store_gastos(uid, srv.DATOS_BASE)
    try:
        with srv._obtener_cerrojo_gastos(uid):
            store.asegurar_categorias()
            creado = store.crear_gasto(
                categoria_id=limpio["categoriaId"],
                fecha=limpio["fecha"],
                importe=limpio["importe"],
                nota=limpio["nota"],
                es_recurrente=limpio["esRecurrente"],
            )
            mes_vista = mod_gastos.normalizar_mes(datos.get("mesVista"), defecto_hoy=False) or limpio["fecha"][:7]
            resp = _construir_respuesta_mes(store, mes_vista, sub)
    except (db.ErrorUsuario, almacen.ErrorValidacion) as exc:
        return _error_respuesta(exc)
    return jsonify(ok=True, gasto=creado, **resp), 201


@gastos_bp.put("/api/gastos/<int:gasto_id>")
def api_gastos_actualizar(gasto_id):
    from .. import servidor as srv

    datos = request.get_json(silent=True) or {}
    limpio, errores = mod_gastos.validar_gasto(datos)
    if errores:
        return jsonify(ok=False, error=errores[0], errores=errores), 400

    uid = srv.uid_actual()
    sub = srv.suscripcion_actual(uid)
    store = mod_gastos.obtener_store_gastos(uid, srv.DATOS_BASE)
    try:
        with srv._obtener_cerrojo_gastos(uid):
            store.asegurar_categorias()
            actualizado = store.actualizar_gasto(
                gasto_id=gasto_id,
                categoria_id=limpio["categoriaId"],
                fecha=limpio["fecha"],
                importe=limpio["importe"],
                nota=limpio["nota"],
                es_recurrente=limpio["esRecurrente"],
            )
            if not actualizado:
                return jsonify(ok=False, error="Gasto no encontrado.", errores=["Gasto no encontrado."]), 404
            mes_vista = mod_gastos.normalizar_mes(datos.get("mesVista"), defecto_hoy=False) or limpio["fecha"][:7]
            resp = _construir_respuesta_mes(store, mes_vista, sub)
    except (db.ErrorUsuario, almacen.ErrorValidacion) as exc:
        return _error_respuesta(exc)
    return jsonify(ok=True, gasto=actualizado, **resp)


@gastos_bp.delete("/api/gastos/<int:gasto_id>")
def api_gastos_eliminar(gasto_id):
    from .. import servidor as srv

    mes_raw = request.args.get("mes")
    mes = mod_gastos.normalizar_mes(mes_raw, defecto_hoy=True) if mes_raw is not None else mod_gastos.mes_de_fecha()
    if not mes:
        mes = mod_gastos.mes_de_fecha()

    uid = srv.uid_actual()
    sub = srv.suscripcion_actual(uid)
    store = mod_gastos.obtener_store_gastos(uid, srv.DATOS_BASE)
    with srv._obtener_cerrojo_gastos(uid):
        eliminado = store.eliminar_gasto(gasto_id)
        if not eliminado:
            return jsonify(ok=False, error="Gasto no encontrado.", errores=["Gasto no encontrado."]), 404
        resp = _construir_respuesta_mes(store, mes, sub)
    return jsonify(ok=True, **resp)


@gastos_bp.post("/api/gastos/copiar-recurrentes")
def api_gastos_copiar_recurrentes():
    from .. import servidor as srv

    datos = request.get_json(silent=True) or {}
    mes_destino = mod_gastos.normalizar_mes(datos.get("mesDestino"), defecto_hoy=True)
    if not mes_destino:
        return jsonify(ok=False, error="El mes de destino no es válido.", errores=["El mes de destino no es válido."]), 400
    mes_origen_raw = datos.get("mesOrigen")
    if mes_origen_raw:
        mes_origen = mod_gastos.normalizar_mes(mes_origen_raw, defecto_hoy=False)
        if not mes_origen:
            return jsonify(ok=False, error="El mes de origen no es válido.", errores=["El mes de origen no es válido."]), 400
    else:
        mes_origen = mod_gastos.mes_anterior(mes_destino)

    if mes_origen == mes_destino:
        return jsonify(ok=False, error="El mes de origen y destino deben ser distintos.", errores=["El mes de origen y destino deben ser distintos."]), 400

    uid = srv.uid_actual()
    sub = srv.suscripcion_actual(uid)
    store = mod_gastos.obtener_store_gastos(uid, srv.DATOS_BASE)
    with srv._obtener_cerrojo_gastos(uid):
        store.asegurar_categorias()
        todos = store.listar_gastos()
        if not sub["esPro"]:
            permitidos = _meses_permitidos_free(todos)
            if mes_destino not in permitidos:
                return planes.respuesta_requiere_pro(
                    "gastos_pro",
                    "El histórico de gastos anterior a los últimos 3 meses está incluido en Brisma Pro.",
                )
        creados, omitidos = store.copiar_recurrentes(mes_origen, mes_destino)
        resp = _construir_respuesta_mes(store, mes_destino, sub)
    return jsonify(ok=True, creados=creados, omitidos=omitidos, **resp)


# ---------------------------------------------------------------- categorías


def _categorias_con_gating(cats, sub):
    if sub["esPro"]:
        return cats
    out = []
    for c in cats:
        copia = dict(c)
        copia["presupuestoMensual"] = None
        out.append(copia)
    return out


@gastos_bp.get("/api/gastos/categorias")
def api_gastos_categorias_listar():
    from .. import servidor as srv

    uid = srv.uid_actual()
    sub = srv.suscripcion_actual(uid)
    store = mod_gastos.obtener_store_gastos(uid, srv.DATOS_BASE)
    with srv._obtener_cerrojo_gastos(uid):
        cats = store.asegurar_categorias()
    return jsonify(ok=True, categorias=_categorias_con_gating(cats, sub))


@gastos_bp.post("/api/gastos/categorias")
def api_gastos_categorias_crear():
    from .. import servidor as srv

    datos = request.get_json(silent=True) or {}
    limpio, errores = mod_gastos.validar_categoria(datos)
    if errores:
        return jsonify(ok=False, error=errores[0], errores=errores), 400

    uid = srv.uid_actual()
    sub = srv.suscripcion_actual(uid)
    if not sub["esPro"] and limpio.get("presupuestoMensual") is not None:
        return planes.respuesta_requiere_pro(
            "gastos_pro",
            "Los presupuestos mensuales por categoría están incluidos en Brisma Pro.",
        )

    store = mod_gastos.obtener_store_gastos(uid, srv.DATOS_BASE)
    try:
        with srv._obtener_cerrojo_gastos(uid):
            store.asegurar_categorias()
            if not sub["esPro"] and store.contar_categorias_activas() >= planes.LIMITES_FREE["maxCategoriasGastos"]:
                return planes.respuesta_requiere_pro(
                    "gastos_pro",
                    f"El plan Gratis permite hasta {planes.LIMITES_FREE['maxCategoriasGastos']} categorías activas. Pásate a Brisma Pro para crear categorías ilimitadas.",
                )
            cat, cats = store.crear_categoria(
                nombre=limpio["nombre"],
                slot=limpio["slot"],
                icono=limpio["icono"],
                presupuesto_mensual=limpio.get("presupuestoMensual") if sub["esPro"] else None,
            )
    except (db.ErrorUsuario, almacen.ErrorValidacion) as exc:
        return _error_respuesta(exc)

    return jsonify(
        ok=True,
        categoria=_categorias_con_gating([cat], sub)[0],
        categorias=_categorias_con_gating(cats, sub),
    ), 201


@gastos_bp.put("/api/gastos/categorias/orden")
def api_gastos_categorias_reordenar():
    from .. import servidor as srv

    datos = request.get_json(silent=True) or {}
    orden_raw = datos.get("orden")
    if not isinstance(orden_raw, list) or len(orden_raw) == 0:
        msg = "El orden de categorías no es válido."
        return jsonify(ok=False, error=msg, errores=[msg]), 400

    orden_ids = []
    vistos = set()
    for item in orden_raw:
        if isinstance(item, bool) or not isinstance(item, int) or item <= 0:
            msg = "Los identificadores de categoría no son válidos."
            return jsonify(ok=False, error=msg, errores=[msg]), 400
        if item in vistos:
            msg = "No se pueden repetir categorías en el orden."
            return jsonify(ok=False, error=msg, errores=[msg]), 400
        vistos.add(item)
        orden_ids.append(item)

    uid = srv.uid_actual()
    sub = srv.suscripcion_actual(uid)
    store = mod_gastos.obtener_store_gastos(uid, srv.DATOS_BASE)
    try:
        with srv._obtener_cerrojo_gastos(uid):
            store.asegurar_categorias()
            cats = store.reordenar_categorias(orden_ids)
    except (db.ErrorUsuario, almacen.ErrorValidacion) as exc:
        return _error_respuesta(exc)

    return jsonify(ok=True, categorias=_categorias_con_gating(cats, sub))


@gastos_bp.put("/api/gastos/categorias/<int:cat_id>")
def api_gastos_categorias_actualizar(cat_id):
    from .. import servidor as srv

    datos = request.get_json(silent=True) or {}
    uid = srv.uid_actual()
    sub = srv.suscripcion_actual(uid)
    store = mod_gastos.obtener_store_gastos(uid, srv.DATOS_BASE)

    with srv._obtener_cerrojo_gastos(uid):
        store.asegurar_categorias()
        actual = store.obtener_categoria(cat_id)
        if not actual:
            return jsonify(ok=False, error="Categoría no encontrada.", errores=["Categoría no encontrada."]), 404

        combinado = {
            "nombre": datos.get("nombre", actual["nombre"]),
            "slot": datos.get("slot", actual["slot"]),
            "icono": datos.get("icono", actual["icono"]),
            "archivada": datos.get("archivada", actual["archivada"]),
        }
        if "presupuestoMensual" in datos:
            combinado["presupuestoMensual"] = datos.get("presupuestoMensual")
        if "orden" in datos:
            combinado["orden"] = datos.get("orden")

        limpio, errores = mod_gastos.validar_categoria(combinado)
        if errores:
            return jsonify(ok=False, error=errores[0], errores=errores), 400

        if not sub["esPro"] and "presupuestoMensual" in limpio and limpio["presupuestoMensual"] is not None:
            return planes.respuesta_requiere_pro(
                "gastos_pro",
                "Los presupuestos mensuales por categoría están incluidos en Brisma Pro.",
            )

        if (
            not sub["esPro"]
            and actual["archivada"]
            and not limpio["archivada"]
            and store.contar_categorias_activas() >= planes.LIMITES_FREE["maxCategoriasGastos"]
        ):
            return planes.respuesta_requiere_pro(
                "gastos_pro",
                f"El plan Gratis permite hasta {planes.LIMITES_FREE['maxCategoriasGastos']} categorías activas.",
            )

        # No borrar el presupuesto guardado si un usuario Free renombra su categoría
        if not sub["esPro"] and "presupuestoMensual" in limpio:
            limpio.pop("presupuestoMensual", None)

        try:
            cat, cats = store.actualizar_categoria(cat_id, limpio)
        except (db.ErrorUsuario, almacen.ErrorValidacion) as exc:
            return _error_respuesta(exc)

    if not cat:
        return jsonify(ok=False, error="Categoría no encontrada.", errores=["Categoría no encontrada."]), 404
    return jsonify(
        ok=True,
        categoria=_categorias_con_gating([cat], sub)[0],
        categorias=_categorias_con_gating(cats, sub),
    )


@gastos_bp.delete("/api/gastos/categorias/<int:cat_id>")
def api_gastos_categorias_eliminar(cat_id):
    from .. import servidor as srv

    reasignar_raw = request.args.get("reasignarA")
    reasignar_a = None
    if reasignar_raw is not None and reasignar_raw.strip():
        try:
            reasignar_a = int(reasignar_raw)
            if reasignar_a <= 0:
                raise ValueError()
        except ValueError:
            return jsonify(ok=False, error="La categoría de destino no es válida.", errores=["La categoría de destino no es válida."]), 400

    uid = srv.uid_actual()
    sub = srv.suscripcion_actual(uid)
    store = mod_gastos.obtener_store_gastos(uid, srv.DATOS_BASE)
    try:
        with srv._obtener_cerrojo_gastos(uid):
            store.asegurar_categorias()
            ok, cats = store.eliminar_categoria(cat_id, reasignar_a=reasignar_a)
    except (db.ErrorUsuario, almacen.ErrorValidacion) as exc:
        return _error_respuesta(exc)

    if not ok:
        return jsonify(ok=False, error="Categoría no encontrada.", errores=["Categoría no encontrada."]), 404
    return jsonify(ok=True, categorias=_categorias_con_gating(cats, sub))


# ---------------------------------------------------------------- exportación CSV (Pro)


@gastos_bp.get("/api/gastos/exportar-csv")
def api_gastos_exportar_csv():
    from .. import servidor as srv

    uid = srv.uid_actual()
    sub = srv.suscripcion_actual(uid)
    if not sub["esPro"]:
        return planes.respuesta_requiere_pro(
            "gastos_pro",
            "La exportación de gastos a CSV está incluida en Brisma Pro.",
        )

    anio_raw = (request.args.get("anio") or "").strip()
    mes_raw = (request.args.get("mes") or "").strip()
    if anio_raw:
        if not re.fullmatch(r"\d{4}", anio_raw) or not (1950 <= int(anio_raw) <= 2150):
            return jsonify(ok=False, error="El año indicado no es válido.", errores=["El año indicado no es válido."]), 400
        filtro = anio_raw
        nombre = f"brisma_gastos_{anio_raw}.csv"
    else:
        mes = mod_gastos.normalizar_mes(mes_raw, defecto_hoy=True)
        if not mes:
            return jsonify(ok=False, error="El mes indicado no es válido.", errores=["El mes indicado no es válido."]), 400
        filtro = mes
        nombre = f"brisma_gastos_{mes}.csv"

    store = mod_gastos.obtener_store_gastos(uid, srv.DATOS_BASE)
    with srv._obtener_cerrojo_gastos(uid):
        cats = store.asegurar_categorias()
        todos = store.listar_gastos()
    filtrados = [g for g in todos if str(g.get("fecha") or "").startswith(filtro)]
    cats_map = {int(c["id"]): c for c in cats}
    contenido = mod_gastos.generar_csv_gastos(filtrados, cats_map)
    return Response(
        contenido.encode("utf-8"),
        mimetype="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{nombre}"',
            "X-Content-Type-Options": "nosniff",
        },
    )
