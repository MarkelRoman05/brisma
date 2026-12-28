# Tokens, Superficies y Paletas por Producto — Capitalia

## Paleta Global y Capas de Superficie

### Tema Oscuro — Negro Carbón Mate (`html[data-theme='oscuro']`)
- `--bg`: `#161617` (sin gradiente radial).
- `--surface`: `#1e1e20` (paneles principales, hero, celdas de matriz KPI).
- `--surface-2`: `#252528` (cabeceras de tabla, panel derecho del hero, botones secundarios).
- `--surface-hover`: `#2d2d31` (hover interactivo).
- `--surface-inset`: `#121213` (inputs, carriles de progreso, controles segmentados, `ProGate`).
- `--border`: `#2e2e32` | `--border-strong`: `#44444a` | `--border-subtle`: `#252529`.
- `--surface-highlight`: `inset 0 1px 0 rgba(255, 255, 255, 0.03)`.
- `--shadow`: `none` | `--shadow-popover`: `0 16px 40px rgba(0, 0, 0, 0.45)`.
- `--txt`: `#f2f1ec` | `--txt-2`: `#b8b7b2` | `--muted`: `#878681`.
- `--primary`: `#eae8e1` | `--primary-hover`: `#ffffff` | `--on-primary`: `#161617`.
- `--accent` / `--gold`: `#cfa968`.
- `--pos`: `#4fc98a` (`--pos-bg`: `rgba(79, 201, 138, 0.11)`).
- `--neg`: `#e66a6a` (`--neg-bg`: `rgba(230, 106, 106, 0.11)`).

### Tema Claro — Papel Arquitectónico (`html[data-theme='claro']`)
- `--bg`: `#f1f0eb` | `--surface`: `#faf9f6` | `--surface-2`: `#eae8e1` | `--surface-hover`: `#e1dfd7` | `--surface-inset`: `#e5e3db`.
- `--border`: `#d6d4cc` | `--border-strong`: `#a8a69e` | `--border-subtle`: `#e3e1d9`.
- `--shadow`: `none` | `--shadow-popover`: `0 14px 34px rgba(22, 22, 23, 0.14)`.
- `--txt`: `#161617` | `--txt-2`: `#3f3e3b` | `--muted`: `#65645e`.
- `--primary`: `#161617` | `--primary-hover`: `#2b2b2e` | `--on-primary`: `#faf9f6`.
- `--accent` / `--gold`: `#8f6720`.
- `--pos`: `#147a4b` | `--neg`: `#c43232`.

## 12 Paletas por Producto, Plan y Cuenta (`PALETA_SLOTS` / `backend/calculos.py`)

| Slot | Nombre | Tipo por defecto | Oscuro | Claro |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Ultramar | `fondo` / `pro_mensual` | `#5E9BFF` | `#2459B8` |
| 2 | Turquesa | `etf` | `#3AC5D6` | `#0F7A8A` |
| 3 | Cobre | `accion` | `#EE8A4E` | `#B8521A` |
| 4 | Amatista | `cripto` | `#B088FA` | `#6D3EC9` |
| 5 | Esmeralda | `pension` | `#48C796` | `#167B54` |
| 6 | Oro soberano | `bono` / `founding` | `#D9B25F` | `#8F6818` |
| 7 | Acero | `efectivo` / `free` | `#96ABC4` | `#465E78` |
| 8 | Siena | `inmueble` | `#DA7B6B` | `#A64234` |
| 9 | Bronce | `commodity` | `#E09F3E` | `#9A6412` |
| 10 | Granate | `deuda` | `#E6687A` | `#B52B40` |
| 11 | Jade salvia | `cartera` | `#73C7B8` | `#1F7A6B` |
| 12 | Piedra | `otro` | `#ABA69E` | `#5E5A53` |

## Clase Utilitaria `.themed-product`
A partir de `--p-accent` (inyectado con `[style.--p-accent]="..."`):
- `--p-surface`: tinte ambiental del 6.5% en oscuro (5% en claro) sobre `--surface`.
- `--p-surface-2`: tinte del 12% en oscuro (10% en claro) sobre `--surface`.
- `--p-border`: borde perimetral mezclado al 32% (34% en claro) con `--border`.
- `--p-border-strong`: borde activo/hover mezclado al 72% con `--border-strong`.
- `--p-badge-bg` / `--p-badge-border`: badges propios del producto.

## Reglas de Elevación por Bordes
- Nivel 0: `body` (`--bg`).
- Nivel 1: `.panel-card`, `.hero-patrimonio`, matrices `.kpis-grid` / `.mes-hero-grid` / `.datos-kpi-strip` (`border: 1px solid var(--border)`).
- Nivel 2: `.prod-card`, `.prod-tab-card`, `.datos-prod-row`, `.plan-card` (`.themed-product` con borde uniforme `1px solid var(--p-border)` y tinte sutil `--p-surface`, sin bandas laterales o superiores gruesas).
- Nivel 3 (flotantes): `.toast-stack`, `.user-menu-panel`, `.gtt`, `.modal-card` (`--border-strong` + `--shadow-popover`).
