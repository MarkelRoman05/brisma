# Brisma — Guía para agentes (`GEMINI.md`)

Aplicación web de gestión patrimonial, gastos personales y fiscalidad.
- **Frontend:** Angular 22 (`@angular/core ^22.2.0`), TypeScript `~6.0.2`, SCSS modular, Vitest (`ng test`).
- **Backend:** Python 3.12+, Flask 3, `psycopg` 3 (PostgreSQL con respaldo/modo local JSON), `openpyxl`, `gunicorn`, `unittest`.
- **Nombres heredados:** la marca actual es **Brisma**, pero las variables de entorno usan el prefijo `CAPITALIA_*` y los componentes Angular usan mayoritariamente el selector `cap-` (no `app-`).

## Comandos

```bash
# Desarrollo completo (Flask en :8766 + Angular en :4200 con proxy /api)
npm run dev

# Solo frontend
npm start            # ng serve
npm run build        # build de producción en dist/brisma/browser
npm run watch        # build incremental en modo desarrollo

# Tests frontend (Vitest)
npm test             # ng test
npx ng test --watch=false

# Tests backend (unittest)
./.venv/bin/python -m unittest discover -s backend -p "test_*.py"
# Un archivo concreto:
./.venv/bin/python -m unittest backend.test_gastos

# Arranque tipo producción (usa dist/brisma/browser y .venv)
bash start.sh        # CAPITALIA_WSGI=gunicorn para servir con Gunicorn

# Formateo (Prettier: printWidth 100, singleQuote true, parser angular en HTML)
npx prettier --check <archivos>
```

## Estructura del proyecto

- `src/app/app.routes.ts` — rutas con *lazy loading* (`loadComponent`) y guards `authGuard` / `guestGuard`.
- `src/app/components/` — páginas/pestañas (`patrimonio-tab`, `mes-tab`, `gastos-tab`, `productos-tab`, `rendimiento-tab`, `fiscalidad-tab`, `datos-tab`, `ajustes`, `planes`, auth, legal), layout (`shell`, `navbar`, `footer`), utilidades (`icon`, `logo`, `skeleton`, `svg-chart`, `shared`) y `modals/`.
- `src/app/services/` — estado y acceso a API (`portfolio-store.service.ts`, `gastos-store.service.ts`, `*-api.service.ts`, `auth.service.ts`, `billing.service.ts`, `format.service.ts`, `product-theme.service.ts`, `toast.service.ts`, `chart.service.ts`, `csrf.interceptor.ts`).
- `src/app/models/` — tipos de dominio (`portfolio.model.ts`, `gastos.model.ts`).
- `src/styles/` — parciales SCSS (`_tokens.scss`, `_base.scss`, `_layout.scss`, `_components.scss`, `_modals.scss`, etc.) cargados desde `src/styles.scss`.
- `backend/servidor.py` — app Flask que sirve la SPA compilada y registra los Blueprints REST bajo `/api/*`.
- `backend/rutas/` — Blueprints modulares (`auth_bp.py`, `billing_bp.py`, `cartera_bp.py`, `gastos_bp.py`, `importar_bp.py`, `panel_bp.py`).
- `backend/` — lógica de dominio y persistencia (`db.py`, `almacen.py`, `motor.py`, `calculos.py`, `gastos.py`, `fiscalidad_regimenes.py`, `fuentes.py`, `buscar.py`, `importar.py`, `exportar.py`, `planes.py`, `carteras_catalogo.py`).
- `backend/test_*.py` — suite de pruebas unitarias y de integración (`unittest`).
- `proxy.conf.json` — redirige `/api` a `http://127.0.0.1:8766` en desarrollo.
- `Dockerfile` — build multi-stage (Node 22 → Python 3.12-slim, usuario no-root `brisma`, puerto `8766`).

## Convenciones TypeScript y Angular

- **TypeScript estricto:** mantener `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `noImplicitReturns`, `noFallthroughCasesInSwitch`. Preferir inferencia cuando el tipo es obvio. Evitar `any`; usar `unknown` cuando el tipo sea incierto.
- **Componentes standalone:** no usar NgModules. No declarar `standalone: true` (es el valor por defecto en Angular v20+).
- **Change detection:** en Angular v22+ `OnPush` es el valor por defecto; en código nuevo no hace falta declararlo explícitamente salvo para mantener consistencia con un archivo existente.
- **Selectores:** respetar el prefijo `cap-` usado en el proyecto (53 componentes frente a 1 con `app-`).
- **Reactividad y estado:**
  - Usar `signal()` para estado local, `computed()` para estado derivado y `linkedSignal()` cuando un estado dependa de varias fuentes reactivas y deba mantenerse sincronizado.
  - No usar `mutate` en signals; usar `update` o `set`.
  - Mantener las transformaciones de estado puras y predecibles.
- **APIs de componente:** usar `input()`, `output()` y `model()` (para `[(prop)]`) en lugar de decoradores. No usar `@HostBinding` ni `@HostListener`; declararlos en el objeto `host` del decorador.
- **Plantillas:**
  - Usar control de flujo nativo (`@if`, `@for`, `@switch`), nunca `*ngIf`, `*ngFor` ni `*ngSwitch`.
  - No usar `ngClass` ni `ngStyle`; usar bindings `[class]` / `[style]`.
  - No importar `CommonModule`; importar solo las directivas o pipes que use la plantilla.
  - Preferir plantillas inline en componentes pequeños y rutas relativas cuando sean externas.
  - Usar `async` pipe para observables y no asumir globales (p. ej. `new Date()`) dentro de la plantilla.
  - Usar `NgOptimizedImage` para imágenes estáticas (no aplica a base64 inline).
- **Formularios:** preferir Signal Forms (`@angular/forms/signals`) en formularios nuevos; en el resto, Reactive Forms frente a Template-driven.
- **Servicios:** responsabilidad única, `inject()` en lugar de inyección por constructor. Los servicios actuales usan `@Injectable({ providedIn: 'root' })`; en nuevos singletons de Angular v22+ se puede preferir `@Service` si encaja con el módulo.

## Estilos, iconos y accesibilidad

- **Tokens de color y temas:** usar exclusivamente variables CSS de `src/styles/_tokens.scss` (`var(--bg)`, `var(--surface)`, `var(--border)`, `var(--p-accent)`, etc.), nunca colores hexadecimales hardcodeados para UI.
- Mantener paridad entre `html[data-theme='claro']` y `html[data-theme='oscuro']`, y aplicar `.themed-product` para la tematización por producto o plan.
- **Solo SVG para iconos de UI:** nunca usar emojis, glifos Unicode (`✕`, `✓`, `↻`, `→`, `‹`, `›`, `▸`, `▾`, `ℹ`, `⚠`, `✦`, `◎`, `−`) ni símbolos de texto (`+`, `-`) como iconos.
- Usar el componente compartido `<cap-icon>` (`src/app/components/icon/icon.component.ts`) para iconos estándar. Para iconos específicos de dominio, usar `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">`.
- **Accesibilidad:** cumplir mínimos **WCAG AA** (contraste, gestión de foco, atributos ARIA, navegación por teclado) y pasar comprobaciones **AXE**.

## Convenciones de backend (Flask / Python)

- Mantener los endpoints organizados por dominio en `backend/rutas/*_bp.py` y la lógica de negocio/validación fuera de la capa HTTP.
- Validar estrictamente entradas de usuario (tipos, rangos, `NaN`/`inf`, longitudes máximas, booleanos disfrazados de `int` en Python).
- Usar siempre consultas parametrizadas con `psycopg`; nunca interpolar datos en SQL.
- Preservar compatibilidad con la persistencia definida en `backend/db.py` y `backend/almacen.py` (PostgreSQL y JSON local).
- Añadir o actualizar pruebas en `backend/test_*.py` cuando cambie el dominio, persistencia o API.

## Seguridad

- **Nunca** escribir contraseñas, tokens, claves privadas ni el contenido de `.env` en código, tests o documentación.
- Mantener la protección CSRF en peticiones mutadoras (`src/app/services/csrf.interceptor.ts` y verificación en backend).
- No introducir `innerHTML` / bypasses de sanitización sin necesidad justificada y revisada.

## Presupuestos y estilo

- Budgets de producción en `angular.json`: bundle inicial `600kB` warning / `1MB` error; estilo por componente `4kB` warning / `8kB` error.
- Seguir `.prettierrc` (`printWidth: 100`, `singleQuote: true`).
- Idioma del proyecto: **español** para UI, mensajes de error, comentarios y documentación.

## Skills locales del repositorio

Antes de modificar UI, estilos, tokens o vistas financieras, consultar la skill correspondiente en `.agents/skills/`:
- `.agents/skills/ui-ux-design-system/SKILL.md` — tokens, temas claro/oscuro, tipografía, espaciado y paletas de Brisma.
- `.agents/skills/ux-fintech-dashboards/SKILL.md` — patrones UX para dashboards, KPIs, tablas financieras, modo privacidad y branding de entidades.
- `.agents/skills/ui-polish-and-accessibility/SKILL.md` — auditoría de plantillas Angular, CSS, accesibilidad WCAG AA, ergonomía móvil y seguridad frontend.

## Flujo de verificación antes de finalizar

- Si cambiaste código frontend: `npm run build` y/o `npx ng test --watch=false` (al menos las specs afectadas).
- Si cambiaste código backend: ejecutar los `backend/test_*.py` afectados con `./.venv/bin/python -m unittest ...`.
- Hacer cambios mínimos y enfocados; no refactorizar ni añadir dependencias no solicitadas.
