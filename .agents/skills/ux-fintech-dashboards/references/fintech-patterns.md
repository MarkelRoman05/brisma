# Patrones Fintech y Flujos Operativos en Capitalia

## Anatomía del Hero Patrimonial
- Izquierda: saludo contextual → kicker + píldora `En vivo` → cifra gigante `--font-display` con `.valor-privado` → badges de plusvalía y TIR → línea de contexto (`aportado` + rango de fechas).
- Derecha: indicador de última sincronización (`.actualizacion-meta`) + widget de objetivo patrimonial (`.objetivo-box`) con barra de progreso lineal y estimación temporal.

## Anatomía de Tarjeta de Producto (`.prod-card`)
- Borde perimetral hairline uniforme (`1px solid var(--border)`, `var(--border-strong)` en hover) + indicador circular de color del activo (`--prod-color`) junto al nombre, sin bordes laterales gruesos.
- Cabecera: indicador visual + nombre + entidad con mini-logo si existe + metadatos inline discretos (`·`) y badge solo para estado relevante (`Largo plazo`, `Cartera · N productos`) + valor actual y peso a la derecha.
- Cuerpo: sparkline SVG ligero de 44px con relleno degradado sutil y recorte de `null` iniciales para aprovechar todo el ancho.
- Pie (grid 4 columnas): `Invertido` | `Ganancia` | `Rentab.` | `TIR` + indicador sutil de detalle (`Ver ficha →`).

## Flujo de Entrada de Datos (`Mis datos`)
- KPI strip superior contextual por sub-pestaña.
- Toolbar con buscador y filtros alineados antes de las listas/tablas.
- Encadenamiento tras alta: ofrecer «Crear y anotar compra» / «Crear y anotar saldo» para minimizar clics desde la creación del producto hasta el primer asiento.
- Confirmaciones y formularios siempre en modales Angular nativos (`.modal-card`), nunca diálogos del navegador.
