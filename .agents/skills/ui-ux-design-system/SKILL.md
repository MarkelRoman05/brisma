---
name: ui-ux-design-system
description: >-
  Guides the visual design system of Capitalia with Carbono Arquitectónico & Libro Cromático aesthetics.
  Use when designing or styling components, updating CSS tokens, adjusting light/dark themes,
  product palettes, typography, borders, spacing, or semantic color palettes.
---

# UI/UX Design System — Capitalia (Carbono Arquitectónico y Libro Cromático)

Sistema de diseño contemporáneo inspirado en instrumentación de precisión y arquitectura editorial. La carcasa de la web se mantiene neutra (negro carbón mate, alabastro y latón) con jerarquía gobernada por bordes de `1px`, mientras cada producto de inversión, plan o cuenta proyecta su propia micro-paleta cromática.

## Principios Fundamentales

1. **Negro Carbón Mate y arquitectura por bordes**:
   - Lienzo oscuro neutro (`--bg: #161617`, sin tinte azul ni negro puro `#000`), superficies mate (`--surface: #1e1e20`, `--surface-2: #252528`, `--surface-inset: #121213`).
   - La jerarquía y profundidad se construyen mediante bordes `1px solid` (`--border`, `--border-strong`, `--border-subtle`) y matrices compartidas (`gap: 1px; background: var(--border)`), sin sombras difusas en tarjetas estáticas.
   - Paridad estricta con tema claro arquitectónico (`--bg: #f1f0eb`, `--surface: #faf9f6`, `--border: #d6d4cc`).
2. **Tematización cromática por producto, plan y cuenta (`.themed-product`)**:
   - Usar `ProductThemeService` (`src/app/services/product-theme.service.ts`) para asignar `--p-accent` según el `slot` manual (1..12) o el tipo semántico del vehículo (`fondo`, `etf`, `accion`, `cripto`, `pension`, `bono`, `efectivo`, `inmueble`, `commodity`, `deuda`, `cartera`, `otro`).
   - La clase `.themed-product` deriva automáticamente `--p-surface`, `--p-surface-2`, `--p-border`, `--p-border-strong`, `--p-badge-bg` y `--p-badge-border` vía `color-mix()`.
   - Cada plan de suscripción en `/planes` usa su propia paleta (`free` → Acero, `founding` → Oro soberano, `pro_mensual` → Ultramar).
3. **Tipografía dual, sentence case y cifras tabulares**:
   - **Display (`--font-display`)**: `Archivo` para títulos de sección, cifras hero de patrimonio y KPIs clave (`letter-spacing: -0.02em` a `-0.035em`).
   - **Cuerpo y tablas (`--font-body`)**: `Instrument Sans` con `font-variant-numeric: tabular-nums` en toda cifra, porcentaje, fecha o celda tabular (`.num`, `.mono`).
   - Etiquetas y cabeceras en **sentence case** limpio; evitar `text-transform: uppercase` con tracking ancho.
4. **Geometría diferenciada**:
   - `--r-xs: 4px` (badges/tags), `--r-sm: 6px` (botones, inputs, controles segmentados, tooltips), `--r-md: 8px` (tarjetas de producto y subbloques), `--r-lg: 10px` (paneles principales y modales), `--topbar-h: 56px`.
5. **Contraste WCAG AA y consistencia**:
   - Todo token debe cumplir contraste ≥ 4.5:1 en texto normal y ≥ 3:1 en texto grande/bordes interactivos tanto en oscuro como en claro.
   - Consulta las definiciones exactas de tokens y las 12 paletas de producto en [tokens-and-surfaces.md](./references/tokens-and-surfaces.md).

## Checklist al Estilar un Componente

- Usar exclusivamente variables CSS (`var(--surface)`, `var(--border)`, `var(--p-accent)`, etc.); nunca hexadecimales hardcoded para fondos o textos de interfaz.
- Mantener la coherencia con la jerarquía de botones global (`.btn-primario`, `.btn-secundario`, `.btn-fantasma`, `.btn-peligro`, `.btn-peligro-outline`, `.btn-tabla`).
- Aplicar `.themed-product` + `[style.--p-accent]="..."` en tarjetas, filas, pestañas y vistas de detalle vinculadas a un producto, cuenta o plan.
- Usar **siempre iconos SVG** (`<cap-icon>` de `src/app/components/icon/icon.component.ts` o `<svg viewBox="0 0 24 24" aria-hidden="true">`); prohibido emplear emojis, glifos Unicode o `+`/`-` textuales como iconos de interfaz.
- Verificar en escritorio y bajo `@media (max-width: 720px)` que no hay desbordes ni saltos de layout.
