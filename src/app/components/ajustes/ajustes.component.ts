import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { PortfolioStoreService, TemaPreferencia } from '../../services/portfolio-store.service';
import { ProvinciaItem } from '../../models/portfolio.model';
import { IconComponent } from '../icon/icon.component';
import { SpinnerComponent, TabSkeletonComponent } from '../skeleton/skeleton.component';

@Component({
  selector: 'cap-ajustes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, IconComponent, TabSkeletonComponent, SpinnerComponent],
  styles: [
    `
      :host {
        display: block;
      }
      .aj {
        display: grid;
        grid-template-columns: 220px minmax(0, 1fr);
        gap: 2.5rem;
        max-width: 1080px;
        margin: 0 auto;
        padding: 1.5rem 0 3rem;
        align-items: start;
      }
      .aj-rail {
        position: sticky;
        top: calc(var(--topbar-h) + 1.5rem);
      }
      .aj-title {
        font-family: var(--font-display);
        font-size: 1.9rem;
        letter-spacing: -0.035em;
        line-height: 1.05;
        margin: 0.25rem 0 1.4rem;
        color: var(--txt);
      }
      .aj-body {
        display: flex;
        flex-direction: column;
        gap: 3rem;
        min-width: 0;
      }
      .aj-sec {
        scroll-margin-top: calc(var(--topbar-h) + 1.5rem);
      }
      .aj-sec-head {
        display: flex;
        align-items: baseline;
        gap: 0.8rem;
        border-bottom: 1px solid var(--border-strong);
        padding-bottom: 0.7rem;
      }
      .aj-sec-head h2 {
        font-family: var(--font-display);
        font-size: 1.25rem;
        letter-spacing: -0.02em;
        margin: 0;
        color: var(--txt);
      }
      .aj-sec-head p {
        margin: 0 0 0 auto;
        font-size: 0.82rem;
        color: var(--muted);
      }
      .aj-row {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 1.5rem;
        align-items: center;
        padding: 1.05rem 0;
        border-bottom: 1px solid var(--border);
      }
      .aj-row strong {
        display: block;
        font-weight: 600;
        color: var(--txt);
        font-size: 0.95rem;
      }
      .aj-row small {
        color: var(--muted);
        font-size: 0.82rem;
      }
      .aj-seg {
        display: inline-flex;
        border: 1px solid var(--border-strong);
        border-radius: var(--r-sm);
        overflow: hidden;
      }
      .aj-seg button {
        all: unset;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 0.45rem;
        padding: 0.4rem 0.85rem;
        font-size: 0.85rem;
        color: var(--txt-2);
        white-space: nowrap;
        transition:
          background 0.15s,
          color 0.15s;
      }
      .aj-seg button:hover {
        background: var(--surface-2);
        color: var(--txt);
      }
      .aj-seg button + button {
        border-left: 1px solid var(--border-strong);
      }
      .aj-seg button[aria-pressed='true'] {
        background: var(--primary);
        color: var(--on-primary);
        font-weight: 600;
      }
      .aj-seg button:focus-visible,
      .aj-switch:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
      }
      .aj-switch {
        all: unset;
        cursor: pointer;
        width: 42px;
        height: 24px;
        border-radius: 12px;
        border: 1px solid var(--border-strong);
        background: var(--surface-inset);
        position: relative;
        transition:
          background 0.18s,
          border-color 0.18s;
      }
      .aj-switch::after {
        content: '';
        position: absolute;
        top: 4px;
        left: 4px;
        width: 16px;
        height: 16px;
        border-radius: 50%;
        background: var(--muted);
        transition:
          transform 0.18s,
          background 0.18s;
      }
      .aj-switch[aria-checked='true'] {
        background: var(--primary);
        border-color: var(--primary);
      }
      .aj-switch[aria-checked='true']::after {
        transform: translateX(18px);
        background: var(--on-primary);
      }
      .aj-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 1px;
        background: var(--border);
        border: 1px solid var(--border);
        border-radius: var(--r-md);
        overflow: hidden;
        margin-top: 1.2rem;
      }
      .aj-cell {
        background: var(--surface);
        padding: 0.85rem 1rem 1rem;
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
      }
      .aj-cell.full {
        grid-column: 1 / -1;
      }
      .aj-cell label {
        font-size: 0.78rem;
        color: var(--muted);
      }
      .aj-cell input,
      .aj-cell select {
        background: transparent;
        border: 0;
        border-bottom: 1px solid var(--border-strong);
        border-radius: 0;
        padding: 0.3rem 0;
        color: var(--txt);
        font: inherit;
        font-size: 1rem;
        width: 100%;
      }
      .aj-cell input:focus,
      .aj-cell select:focus {
        outline: none;
        border-bottom-color: var(--accent);
      }
      .aj-cell select option {
        background: var(--surface);
      }
      .aj-years {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 0.8rem;
      }
      .aj-years div {
        display: flex;
        flex-direction: column;
        gap: 0.2rem;
      }
      .aj-years span {
        font-size: 0.75rem;
        color: var(--muted);
        font-variant-numeric: tabular-nums;
      }
      .aj-msg {
        margin: 1rem 0 0;
        font-size: 0.88rem;
      }
      .aj-msg.err {
        color: var(--neg);
      }
      .aj-msg.ok {
        color: var(--pos);
      }
      .aj-save {
        display: flex;
        justify-content: flex-end;
        margin-top: 1.2rem;
      }
      .aj-plan {
        margin-top: 1.2rem;
        border: 1px solid var(--border-strong);
        border-radius: var(--r-md);
        background: var(--surface);
        overflow: hidden;
      }
      .aj-plan--alerta {
        border-color: color-mix(in srgb, var(--neg) 50%, var(--border));
      }
      .aj-plan-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 1.5rem;
        padding: 1.4rem 1.5rem;
      }
      .aj-plan-id-txt {
        min-width: 0;
      }
      .aj-plan-meta {
        display: flex;
        align-items: center;
        gap: 0.55rem;
        flex-wrap: wrap;
        font-size: 0.78rem;
        color: var(--muted);
      }
      .aj-plan-sep {
        width: 3px;
        height: 3px;
        border-radius: 50%;
        background: var(--border-strong);
      }
      .aj-plan-st {
        font-weight: 500;
        color: var(--txt-2);
      }
      .aj-plan-st--warn {
        color: var(--neg);
      }
      .aj-plan-name {
        font: 700 1.6rem/1.12 var(--font-display);
        letter-spacing: -0.03em;
        color: var(--txt);
        margin: 0.25rem 0 0.25rem;
      }
      .aj-plan-desc {
        margin: 0;
        font-size: 0.87rem;
        line-height: 1.45;
        color: var(--txt-2);
        max-width: 48ch;
      }
      .aj-plan-tariff {
        flex: none;
        text-align: right;
        font-variant-numeric: tabular-nums;
      }
      .aj-plan-price {
        display: flex;
        align-items: baseline;
        justify-content: flex-end;
        gap: 0.3rem;
        line-height: 1;
      }
      .aj-plan-price strong {
        font: 700 1.5rem/1 var(--font-display);
        letter-spacing: -0.03em;
        color: var(--txt);
      }
      .aj-plan-price span,
      .aj-plan-cad {
        font-size: 0.8rem;
        color: var(--muted);
      }
      .aj-plan-cad {
        display: block;
        margin-top: 0.35rem;
      }
      .aj-plan-alert {
        display: flex;
        align-items: center;
        gap: 0.65rem;
        padding: 0.7rem 1.5rem;
        border-top: 1px solid color-mix(in srgb, var(--neg) 32%, var(--border));
        background: color-mix(in srgb, var(--neg) 7%, var(--surface));
        color: var(--txt);
        font-size: 0.83rem;
        line-height: 1.4;
      }
      .aj-plan-alert cap-icon { color: var(--neg); }
      .aj-plan-alert--info {
        border-top-color: var(--border);
        background: var(--surface-2);
      }
      .aj-plan-alert--info cap-icon { color: var(--accent); }
      .aj-plan-ledger {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 1px;
        background: var(--border);
        border-block: 1px solid var(--border);
      }
      .aj-plan-cell {
        background: var(--surface-2);
        padding: 0.95rem 1.5rem;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
      }
      .aj-plan-cell small {
        font-size: 0.76rem;
        color: var(--muted);
        font-variant-numeric: tabular-nums;
      }
      .aj-plan-val {
        font: 600 0.98rem/1.3 var(--font-display);
        letter-spacing: -0.015em;
        color: var(--txt);
        font-variant-numeric: tabular-nums;
      }
      .aj-plan-val span {
        font: 400 0.82rem/1 var(--font-body);
        color: var(--muted);
        margin-left: 0.2rem;
      }
      .aj-plan-meter {
        margin-top: 0.2rem;
        height: 3px;
        border-radius: 2px;
        background: var(--surface-inset);
        overflow: hidden;
      }
      .aj-plan-meter div {
        height: 100%;
        background: var(--txt-2);
      }
      .aj-plan-meter .full { background: var(--neg); }
      .aj-plan-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1.25rem;
        padding: 0.95rem 1.5rem;
        background: var(--surface);
      }
      .aj-plan-foot p {
        margin: 0;
        font-size: 0.8rem;
        color: var(--muted);
        line-height: 1.45;
      }
      .aj-plan-cta {
        display: inline-flex;
        align-items: center;
        gap: 0.45rem;
        text-decoration: none;
        white-space: nowrap;
        flex: none;
      }
      @media (max-width: 860px) {
        .aj {
          grid-template-columns: minmax(0, 1fr);
          gap: 1.5rem;
        }
        .aj-rail {
          position: static;
          min-width: 0;
        }
        .aj-title {
          font-size: 1.6rem;
          margin: 0 0 1rem;
        }
        .aj-sec {
          scroll-margin-top: calc(var(--topbar-h) + 1rem);
        }
      }
      @media (max-width: 720px) {
        .aj-row--tema {
          grid-template-columns: minmax(0, 1fr);
          gap: 0.75rem;
        }
        .aj-seg {
          width: 100%;
        }
        .aj-seg button {
          flex: 1 1 0;
          justify-content: center;
        }
        .aj-grid,
        .aj-years {
          grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        }
        .aj-grid {
          grid-template-columns: minmax(0, 1fr);
        }
        .aj-sec-head p {
          display: none;
        }
        .aj-plan-head { flex-direction: column; gap: 1rem; padding: 1.2rem; }
        .aj-plan-tariff { text-align: left; }
        .aj-plan-price { justify-content: flex-start; }
        .aj-plan-alert { padding: 0.7rem 1.2rem; }
        .aj-plan-ledger { grid-template-columns: minmax(0, 1fr); }
        .aj-plan-cell { padding: 0.85rem 1.2rem; }
        .aj-plan-foot { flex-direction: column; align-items: stretch; gap: 0.9rem; padding: 1rem 1.2rem; }
        .aj-plan-cta { justify-content: center; }
      }
    `,
  ],
  template: `
    @if (!store.usuario()) {
      <cap-tab-skeleton variant="productos" label="Cargando ajustes de cuenta…" />
    } @else {
    <div class="aj">
      <aside class="aj-rail">
        <h1 class="aj-title">Ajustes de cuenta</h1>
        <nav aria-label="Secciones de ajustes">
          <ul class="aj-index">
            <li>
              <button
                type="button"
                [class.activa]="seccionActiva() === 'aj-plan'"
                [attr.aria-current]="seccionActiva() === 'aj-plan' ? 'location' : null"
                (click)="ir('aj-plan')"
              >
                Plan y suscripción
              </button>
            </li>
            <li>
              <button
                type="button"
                [class.activa]="seccionActiva() === 'aj-app'"
                [attr.aria-current]="seccionActiva() === 'aj-app' ? 'location' : null"
                (click)="ir('aj-app')"
              >
                Aplicación
              </button>
            </li>
            <li>
              <button
                type="button"
                [class.activa]="seccionActiva() === 'aj-cuenta'"
                [attr.aria-current]="seccionActiva() === 'aj-cuenta' ? 'location' : null"
                (click)="ir('aj-cuenta')"
              >
                Cuenta y fiscalidad
              </button>
            </li>
            <li>
              <button
                type="button"
                [class.activa]="seccionActiva() === 'aj-seguridad'"
                [attr.aria-current]="seccionActiva() === 'aj-seguridad' ? 'location' : null"
                (click)="ir('aj-seguridad')"
              >
                Contraseña
              </button>
            </li>
            <li>
              <button
                type="button"
                class="aj-index-danger"
                [class.activa]="seccionActiva() === 'aj-eliminar'"
                [attr.aria-current]="seccionActiva() === 'aj-eliminar' ? 'location' : null"
                (click)="ir('aj-eliminar')"
              >
                Eliminar cuenta
              </button>
            </li>
          </ul>
        </nav>
      </aside>

      <div class="aj-body">
        <section class="aj-sec" id="aj-plan">
          <div class="aj-sec-head">
            <h2>Plan y suscripción</h2>
          </div>
          <div
            class="aj-plan"
            [class.aj-plan--alerta]="esPagoPendiente()"
          >
            <div class="aj-plan-head">
              <div class="aj-plan-id-txt">
                <div class="aj-plan-meta">
                  <span>Suscripción actual</span>
                  <span class="aj-plan-sep" aria-hidden="true"></span>
                  <span
                    class="aj-plan-st"
                    [class.aj-plan-st--warn]="estadoVisual() === 'warn'"
                  >
                    {{ estadoCortoPlan() }}
                  </span>
                </div>
                <p class="aj-plan-name">{{ etiquetaPlan() }}</p>
                <p class="aj-plan-desc">{{ detallePlan() }}</p>
              </div>

              @if (tarifaPlan(); as tarifa) {
                <div class="aj-plan-tariff">
                  <div class="aj-plan-price">
                    <strong>{{ tarifa.importe }}</strong>
                    @if (tarifa.periodo) {
                      <span>{{ tarifa.periodo }}</span>
                    }
                  </div>
                  <span class="aj-plan-cad">{{ tarifa.nota }}</span>
                </div>
              }
            </div>

            @if (esPagoPendiente()) {
              <div class="aj-plan-alert" role="alert">
                <cap-icon name="alert" [size]="15" />
                <span>
                  El último cobro está pendiente. Regulariza el pago para evitar perder el acceso
                  a las funciones Pro.
                </span>
              </div>
            } @else if (store.suscripcion()?.cancelarAlFinal) {
              <div class="aj-plan-alert aj-plan-alert--info" role="status">
                <cap-icon name="info" [size]="15" />
                <span>
                  Has cancelado la renovación automática. Conservarás el acceso actual hasta el
                  cierre del ciclo.
                </span>
              </div>
            }

            <div class="aj-plan-ledger">
              <div class="aj-plan-cell">
                <small>{{ cicloPlan().etiqueta }}</small>
                <span class="aj-plan-val">{{ cicloPlan().valor }}</span>
                <small>{{ cicloPlan().sub }}</small>
              </div>

              <div class="aj-plan-cell">
                <small>Productos registrados</small>
                @if (usoProductos(); as uso) {
                  <span class="aj-plan-val">
                    {{ uso.actual }}
                    @if (uso.maximo !== null) {
                      <span>/ {{ uso.maximo }}</span>
                    } @else {
                      <span>· ilimitados</span>
                    }
                  </span>
                  @if (uso.maximo !== null) {
                    <div
                      class="aj-plan-meter"
                      role="progressbar"
                      [attr.aria-valuenow]="uso.actual"
                      aria-valuemin="0"
                      [attr.aria-valuemax]="uso.maximo"
                      aria-label="Productos utilizados del plan Gratis"
                    >
                      <div
                        [class.full]="uso.actual >= uso.maximo"
                        [style.width.%]="uso.porcentaje"
                      ></div>
                    </div>
                  } @else {
                    <small>Carteras y activos sin tope</small>
                  }
                } @else {
                  <span class="aj-plan-val">{{ store.esPro() ? 'Ilimitados' : 'Hasta 8' }}</span>
                  <small>
                    {{ store.esPro() ? 'Carteras y activos sin tope' : 'Límite del plan Gratis' }}
                  </small>
                }
              </div>

              <div class="aj-plan-cell">
                <small>Nivel de acceso</small>
                <span class="aj-plan-val">{{ store.esPro() ? 'Completo' : 'Esencial' }}</span>
                <small>
                  {{
                    store.esPro()
                      ? 'Fiscalidad, X-Ray y tiempo real'
                      : 'Cierre de 3 meses y funciones base'
                  }}
                </small>
              </div>
            </div>

            <div class="aj-plan-foot">
              <p>
                @if (store.esPro()) {
                  Precios en vivo · IRPF Común y Foral · Dividendos 24m · Historial completo
                } @else {
                  Copia JSON siempre gratuita · Exportación abierta · Sin permanencia
                }
              </p>
              <a
                routerLink="/planes"
                class="aj-plan-cta"
                [class.btn-primario]="!store.esPro() || esPagoPendiente()"
                [class.btn-secundario]="store.esPro() && !esPagoPendiente()"
              >
                <span>{{ textoBotonPlan() }}</span>
                <cap-icon name="arrow-right" [size]="15" />
              </a>
            </div>
          </div>
        </section>

        <section class="aj-sec" id="aj-app">
          <div class="aj-sec-head">
            <h2>Aplicación</h2>
          </div>
          <div class="aj-row aj-row--tema">
            <div>
              <strong>Tema</strong>
              <small>Cómo se ve la interfaz</small>
            </div>
            <div class="aj-seg" role="group" aria-label="Tema">
              <button
                type="button"
                [attr.aria-pressed]="store.temaPreferencia() === 'claro'"
                (click)="fijarTema('claro')"
              >
                <cap-icon name="sun" [size]="15" />
                <span>Claro</span>
              </button>
              <button
                type="button"
                [attr.aria-pressed]="store.temaPreferencia() === 'oscuro'"
                (click)="fijarTema('oscuro')"
              >
                <cap-icon name="moon" [size]="15" />
                <span>Oscuro</span>
              </button>
              <button
                type="button"
                [attr.aria-pressed]="store.temaPreferencia() === 'sistema'"
                (click)="fijarTema('sistema')"
              >
                <cap-icon name="monitor" [size]="15" />
                <span>Sistema</span>
              </button>
            </div>
          </div>
          <div class="aj-row">
            <div>
              <strong>Modo discreto</strong>
              <small>Oculta los importes en pantalla</small>
            </div>
            <button
              type="button"
              class="aj-switch"
              role="switch"
              aria-label="Modo discreto"
              [attr.aria-checked]="store.modoPrivado()"
              (click)="store.alternarPrivado()"
            ></button>
          </div>
          <div class="aj-row">
            <div>
              <strong>Ayuda y guía rápida</strong>
              <small>Repasa cómo funciona cada sección</small>
            </div>
            <button
              type="button"
              class="btn-secundario btn-sm"
              (click)="store.modalAyudaAbierto.set(true)"
            >
              Abrir guía
            </button>
          </div>
        </section>

        <form class="aj-sec" id="aj-cuenta" (ngSubmit)="guardar()">
          <div class="aj-sec-head">
            <h2>Cuenta y fiscalidad</h2>
          </div>
          <div class="aj-grid">
            <div class="aj-cell">
              <label for="aj-nombre">Nombre o alias</label>
              <input id="aj-nombre" type="text" name="nombre" maxlength="80" [(ngModel)]="nombre" />
            </div>
            <div class="aj-cell">
              <label for="aj-email">Correo electrónico</label>
              <input id="aj-email" type="email" name="email" [(ngModel)]="email" />
            </div>
            @if (cambiaCorreo()) {
              <div class="aj-cell full">
                <label for="aj-ca">Contraseña actual (necesaria para cambiar el correo)</label>
                <input
                  id="aj-ca"
                  type="password"
                  name="ca"
                  autocomplete="current-password"
                  [(ngModel)]="claveActual"
                />
              </div>
            }
            <div class="aj-cell">
              <label for="aj-prov">Provincia de residencia fiscal</label>
              <select
                id="aj-prov"
                name="prov"
                [(ngModel)]="provincia"
                [disabled]="cargandoProvincias()"
              >
                @if (cargandoProvincias()) {
                  <option value="">Cargando provincias…</option>
                } @else {
                  <option value="">Sin especificar (Territorio Común)</option>
                  @for (p of provincias(); track p.codigo) {
                    <option [value]="p.codigo">{{ p.nombre }} ({{ p.comunidad }})</option>
                  }
                }
              </select>
              @if (cargandoProvincias()) {
                <span class="aj-select-loading" role="status" aria-live="polite">
                  <cap-spinner [size]="14" label="Cargando provincias" />
                  <span>Cargando listado de provincias…</span>
                </span>
              }
            </div>
            <div class="aj-cell">
              <label for="aj-marg">Tipo marginal IRPF (%), opcional</label>
              <input
                id="aj-marg"
                type="number"
                min="0"
                max="60"
                step="0.5"
                name="marg"
                [(ngModel)]="tipoMarginal"
                placeholder="Ej. 37"
              />
            </div>
            <div class="aj-cell full">
              <label>Pérdidas pendientes de ejercicios anteriores (€), opcional</label>
              <div class="aj-years">
                @for (anio of aniosPerdidas; track anio) {
                  <div>
                    <span>{{ anio }}</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      [name]="'perd_' + anio"
                      [(ngModel)]="perdidas[anio]"
                      [attr.aria-label]="'Pérdidas pendientes de ' + anio"
                      placeholder="0"
                    />
                  </div>
                }
              </div>
            </div>
          </div>
          @if (error()) {
            <p class="aj-msg err" role="alert">{{ error() }}</p>
          }
          @if (ok()) {
            <p class="aj-msg ok" role="status">Cambios guardados.</p>
          }
          <div class="aj-save">
            <button
              type="submit"
              class="btn-primario"
              [disabled]="guardando() || !puedeGuardarCuenta()"
            >
              <span class="btn-spinner-wrap">
                @if (guardando()) {
                  <cap-spinner [size]="14" label="Guardando cambios" />
                }
                <span>{{ guardando() ? 'Guardando…' : 'Guardar cambios' }}</span>
              </span>
            </button>
          </div>
        </form>

        <form class="aj-sec" id="aj-seguridad" (ngSubmit)="guardarClave()">
          <div class="aj-sec-head">
            <h2>Cambiar contraseña</h2>
          </div>
          <div class="aj-grid">
            <div class="aj-cell full">
              <label for="aj-pa">Contraseña actual</label>
              <input
                id="aj-pa"
                type="password"
                name="pa"
                autocomplete="current-password"
                [(ngModel)]="pwActual"
              />
            </div>
            <div class="aj-cell">
              <label for="aj-pn">Nueva contraseña</label>
              <input
                id="aj-pn"
                type="password"
                name="pn"
                autocomplete="new-password"
                [(ngModel)]="pwNueva"
                placeholder="Mínimo 8 caracteres"
              />
            </div>
            <div class="aj-cell">
              <label for="aj-pc">Confirmar contraseña nueva</label>
              <input
                id="aj-pc"
                type="password"
                name="pc"
                autocomplete="new-password"
                [(ngModel)]="pwConfirmacion"
                placeholder="Repite la nueva contraseña"
                [attr.aria-invalid]="clavesNoCoinciden() ? 'true' : null"
              />
            </div>
          </div>
          @if (errorClave()) {
            <p class="aj-msg err" role="alert">{{ errorClave() }}</p>
          } @else if (clavesNoCoinciden()) {
            <p class="aj-msg err" role="alert">Las contraseñas nuevas no coinciden.</p>
          }
          @if (okClave()) {
            <p class="aj-msg ok" role="status">Contraseña actualizada.</p>
          }
          <div class="aj-save">
            <button
              type="submit"
              class="btn-primario"
              [disabled]="guardandoClave() || !puedeGuardarClave()"
            >
              <span class="btn-spinner-wrap">
                @if (guardandoClave()) {
                  <cap-spinner [size]="14" label="Cambiando contraseña" />
                }
                <span>{{ guardandoClave() ? 'Guardando…' : 'Cambiar contraseña' }}</span>
              </span>
            </button>
          </div>
        </form>

        <section class="aj-sec aj-sec--danger" id="aj-eliminar">
          <div class="aj-sec-head">
            <h2>Eliminar cuenta</h2>
          </div>
          <div class="aj-danger-box">
            <div class="aj-danger-head">
              <div>
                <strong>Zona de peligro</strong>
                <p>
                  Al eliminar tu cuenta se borrarán de forma permanente tu perfil, carteras,
                  productos, movimientos, valoraciones, gastos e histórico. Esta acción no se puede
                  deshacer. Si quieres conservar tus datos, descarga antes una copia JSON desde
                  Datos.
                </p>
              </div>
              @if (!confirmarEliminarAbierto()) {
                <button
                  type="button"
                  class="btn-peligro-outline"
                  (click)="abrirEliminarCuenta()"
                >
                  <cap-icon name="trash" [size]="15" />
                  <span>Eliminar cuenta</span>
                </button>
              }
            </div>

            @if (confirmarEliminarAbierto()) {
              <form
                class="aj-danger-form"
                role="region"
                aria-label="Confirmación de eliminación de cuenta"
                (ngSubmit)="eliminarCuenta()"
              >
                <div class="aj-grid aj-danger-grid">
                  <div class="aj-cell">
                    <label for="aj-del-email">
                      Escribe tu correo ({{ store.usuario()?.email }}) para confirmar
                    </label>
                    <input
                      id="aj-del-email"
                      type="email"
                      name="delEmail"
                      autocomplete="off"
                      [(ngModel)]="delEmail"
                      [placeholder]="store.usuario()?.email || ''"
                    />
                  </div>
                  <div class="aj-cell">
                    <label for="aj-del-clave">Contraseña actual</label>
                    <input
                      id="aj-del-clave"
                      type="password"
                      name="delClave"
                      autocomplete="current-password"
                      [(ngModel)]="delClave"
                    />
                  </div>
                </div>

                <label class="aj-danger-check" for="aj-del-entendido">
                  <input
                    id="aj-del-entendido"
                    type="checkbox"
                    name="delEntendido"
                    [(ngModel)]="delEntendido"
                  />
                  <span>
                    Entiendo que esta acción es irreversible y que se eliminarán permanentemente
                    todos mis datos.
                  </span>
                </label>

                @if (errorEliminar()) {
                  <p class="aj-msg err aj-danger-msg" role="alert">{{ errorEliminar() }}</p>
                }

                <div class="aj-danger-actions">
                  <button
                    type="button"
                    class="btn-secundario"
                    [disabled]="eliminando()"
                    (click)="cancelarEliminarCuenta()"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    class="btn-peligro"
                    [disabled]="eliminando() || !puedeEliminarCuenta()"
                  >
                    <span class="btn-spinner-wrap">
                      @if (eliminando()) {
                        <cap-spinner [size]="14" label="Eliminando cuenta" />
                      }
                      <span>
                        {{ eliminando() ? 'Eliminando…' : 'Eliminar cuenta definitivamente' }}
                      </span>
                    </span>
                  </button>
                </div>
              </form>
            }
          </div>
        </section>
      </div>
    </div>
    }
  `,
})
export class AjustesComponent {
  readonly store = inject(PortfolioStoreService);
  private readonly auth = inject(AuthService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly route = inject(ActivatedRoute);

  private static readonly SECCIONES = [
    'aj-plan',
    'aj-app',
    'aj-cuenta',
    'aj-seguridad',
    'aj-eliminar',
  ] as const;

  private rafScroll: number | null = null;
  private ignorarScrollHasta = 0;

  private readonly fechaFmt = new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  readonly esPagoPendiente = computed<boolean>(() => {
    return this.store.suscripcion()?.estado === 'past_due';
  });

  readonly usoProductos = computed<{
    actual: number;
    maximo: number | null;
    porcentaje: number;
  } | null>(() => {
    const datos = this.store.datos();
    const cartera = this.store.cartera();
    if (!datos && !cartera) return null;
    const actual =
      cartera?.productos?.length ??
      (datos?.productos?.length ?? 0) +
        (datos?.otrosActivos?.length ?? 0) +
        (datos?.pasivos?.length ?? 0);
    const sub = this.store.suscripcion();
    if (sub?.esPro) {
      return { actual, maximo: null, porcentaje: 0 };
    }
    const rawLim = sub?.limites?.['maxProductos'];
    const maximo = typeof rawLim === 'number' && rawLim > 0 ? rawLim : 8;
    const porcentaje = Math.min(100, Math.round((actual / maximo) * 100));
    return { actual, maximo, porcentaje };
  });

  readonly provincias = signal<ProvinciaItem[]>([]);
  readonly cargandoProvincias = signal(true);
  readonly error = signal<string | null>(null);
  readonly ok = signal(false);
  readonly guardando = signal(false);
  readonly aniosPerdidas: string[] = (() => {
    const a = new Date().getFullYear();
    return [a - 4, a - 3, a - 2, a - 1].map(String);
  })();

  nombre = '';
  email = '';
  claveActual = '';
  claveNueva = '';
  provincia = '';
  tipoMarginal: number | string | null = '';
  perdidas: Record<string, number | string> = {};

  constructor() {
    const u = this.store.usuario();
    this.nombre = u?.nombre || '';
    this.email = u?.email || '';
    this.provincia = u?.provincia || '';
    this.tipoMarginal = u?.perfilFiscal?.tipoMarginalIrpf ?? '';
    const prev = u?.perfilFiscal?.perdidasAnteriores || {};
    for (const a of this.aniosPerdidas) this.perdidas[a] = prev[a] ? prev[a] : '';
    void this.auth
      .obtenerProvincias()
      .then((l) => {
        this.provincias.set(l);
      })
      .finally(() => {
        this.cargandoProvincias.set(false);
        this.cdr.markForCheck();
      });

    if (typeof window !== 'undefined') {
      const onScroll = (): void => {
        if (this.rafScroll !== null) return;
        this.rafScroll = window.requestAnimationFrame(() => {
          this.rafScroll = null;
          this.actualizarSeccionPorScroll();
        });
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      this.destroyRef.onDestroy(() => {
        window.removeEventListener('scroll', onScroll);
        if (this.rafScroll !== null) {
          window.cancelAnimationFrame(this.rafScroll);
          this.rafScroll = null;
        }
      });

      const frag = this.route.snapshot.fragment;
      if (frag && (AjustesComponent.SECCIONES as readonly string[]).includes(frag)) {
        this.seccionActiva.set(frag);
        this.ignorarScrollHasta = Date.now() + 900;
        setTimeout(() => {
          document.getElementById(frag)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 60);
      }
    }
  }

  readonly seccionActiva = signal<string>('aj-plan');

  ir(id: string): void {
    this.seccionActiva.set(id);
    this.ignorarScrollHasta = Date.now() + 700;
    this.centrarPestanaActiva(id);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  private actualizarSeccionPorScroll(): void {
    if (Date.now() < this.ignorarScrollHasta) return;
    const visibles = AjustesComponent.SECCIONES.map((id) => ({
      id,
      el: document.getElementById(id),
    })).filter((item): item is { id: (typeof AjustesComponent.SECCIONES)[number]; el: HTMLElement } => item.el !== null);
    if (!visibles.length) return;

    const alFinal =
      window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 24;
    let activa: string = visibles[0].id;
    if (alFinal) {
      activa = visibles[visibles.length - 1].id;
    } else {
      const umbral = 160;
      for (const item of visibles) {
        if (item.el.getBoundingClientRect().top <= umbral) {
          activa = item.id;
        }
      }
    }

    if (this.seccionActiva() !== activa) {
      this.seccionActiva.set(activa);
      this.centrarPestanaActiva(activa);
    }
  }

  private centrarPestanaActiva(id: string): void {
    const lista = this.host.nativeElement.querySelector('.aj-index') as HTMLElement | null;
    if (!lista || lista.scrollWidth <= lista.clientWidth) return;
    const idx = AjustesComponent.SECCIONES.indexOf(
      id as (typeof AjustesComponent.SECCIONES)[number],
    );
    const btn = lista.querySelectorAll('button')[idx] as HTMLElement | undefined;
    if (!btn) return;
    const targetLeft = btn.offsetLeft - (lista.clientWidth - btn.offsetWidth) / 2;
    lista.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
  }

  fijarTema(t: TemaPreferencia): void {
    this.store.fijarTema(t);
  }

  private formatearFecha(iso?: string | null): string | null {
    if (!iso) return null;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    return this.fechaFmt.format(d);
  }

  estadoVisual(): 'ok' | 'warn' | 'neutral' {
    const sub = this.store.suscripcion();
    if (sub?.estado === 'past_due' || sub?.cancelarAlFinal) return 'warn';
    if (sub?.esPro) return 'ok';
    return 'neutral';
  }

  estadoCortoPlan(): string {
    const sub = this.store.suscripcion();
    if (sub?.estado === 'past_due') return 'Pago pendiente';
    if (sub?.cancelarAlFinal) return 'Cancelación programada';
    if (sub?.enTrial) return 'En prueba';
    if (sub?.esFundador) return 'Activa';
    if (sub?.esPro) return 'Activa';
    return 'Plan base';
  }

  tarifaPlan(): { importe: string; periodo: string; nota: string } | null {
    const sub = this.store.suscripcion();
    if (sub?.enTrial) {
      return {
        importe: '0 €',
        periodo: '/ prueba',
        nota: `${sub.diasTrialRestantes} días restantes`,
      };
    }
    if (sub?.esFundador || sub?.plan === 'founding') {
      return { importe: '12 €', periodo: '/ año', nota: 'Equivale a 1 €/mes' };
    }
    if (sub?.esPro) {
      return { importe: '2,99 €', periodo: '/ mes', nota: 'Facturación mensual' };
    }
    return { importe: '0 €', periodo: '/ mes', nota: 'Sin coste' };
  }

  cicloPlan(): { etiqueta: string; valor: string; sub: string } {
    const sub = this.store.suscripcion();
    if (!sub || !sub.esPro) {
      return {
        etiqueta: 'Facturación',
        valor: 'Sin cobros',
        sub: 'Sin tarjeta requerida',
      };
    }
    if (sub.enTrial) {
      const fin = this.formatearFecha(sub.trialFin);
      return {
        etiqueta: 'Fin de prueba',
        valor: fin || `${sub.diasTrialRestantes} días`,
        sub: 'Después pasa a Gratis',
      };
    }
    const fin = this.formatearFecha(sub.periodoFin);
    const inicio = this.formatearFecha(sub.periodoInicio);
    if (fin) {
      return {
        etiqueta: sub.cancelarAlFinal ? 'Acceso hasta' : 'Próxima renovación',
        valor: fin,
        sub: inicio ? `Desde ${inicio}` : sub.cancelarAlFinal ? 'No se renovará' : 'Renovación automática',
      };
    }
    if (sub.esFundador) {
      return {
        etiqueta: 'Vigencia',
        valor: 'Miembro fundador',
        sub: inicio ? `Desde ${inicio}` : 'Acceso completo activo',
      };
    }
    return {
      etiqueta: 'Renovación',
      valor: 'Mensual',
      sub: inicio ? `Desde ${inicio}` : 'Sin permanencia',
    };
  }

  textoBotonPlan(): string {
    const sub = this.store.suscripcion();
    if (sub?.estado === 'past_due') return 'Regularizar pago';
    if (sub?.esPro) return 'Gestionar suscripción';
    return 'Ver planes y mejorar';
  }

  detallePlan(): string {
    const sub = this.store.suscripcion();
    if (sub?.enTrial) {
      return `Tienes acceso completo a Brisma Pro durante ${sub.diasTrialRestantes} días más.`;
    }
    if (sub?.esFundador) return 'Acceso completo a todas las prestaciones como miembro fundador.';
    if (sub?.esPro) return 'Todas las funciones Pro están habilitadas en tu cuenta.';
    return 'Desbloquea fiscalidad completa, X-Ray y analítica avanzada con Brisma Pro.';
  }

  etiquetaPlan(): string {
    const sub = this.store.suscripcion();
    if (!sub) return 'Gratis';
    if (sub.enTrial) return `Trial Pro (${sub.diasTrialRestantes} d)`;
    if (sub.esFundador) return 'Plan Fundador';
    if (sub.esPro) return sub.plan === 'pro_mensual' ? 'Pro Mensual' : 'Pro';
    return 'Gratis';
  }

  readonly errorClave = signal<string | null>(null);
  readonly okClave = signal(false);
  readonly guardandoClave = signal(false);
  pwActual = '';
  pwNueva = '';
  pwConfirmacion = '';

  cambiaCorreo(): boolean {
    const actual = this.store.usuario()?.email || '';
    return this.email.trim().toLowerCase() !== actual.toLowerCase();
  }

  private normalizarMarginal(val: number | string | null | undefined): number | null {
    if (val === '' || val == null) return null;
    const n = Number(val);
    return Number.isFinite(n) ? n : null;
  }

  private normalizarPerdida(val: number | string | null | undefined): number {
    if (val === '' || val == null) return 0;
    const n = Number(val);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  hayCambiosCuenta(): boolean {
    const u = this.store.usuario();
    if (!u) return false;
    if (this.nombre.trim() !== (u.nombre || '').trim()) return true;
    if (this.cambiaCorreo()) return true;
    if ((this.provincia || '') !== (u.provincia || '')) return true;
    if (
      this.normalizarMarginal(this.tipoMarginal) !==
      this.normalizarMarginal(u.perfilFiscal?.tipoMarginalIrpf)
    ) {
      return true;
    }
    const prev = u.perfilFiscal?.perdidasAnteriores || {};
    for (const a of this.aniosPerdidas) {
      if (this.normalizarPerdida(this.perdidas[a]) !== this.normalizarPerdida(prev[a])) {
        return true;
      }
    }
    return false;
  }

  puedeGuardarCuenta(): boolean {
    if (!this.hayCambiosCuenta()) return false;
    if (!this.email.trim()) return false;
    if (this.cambiaCorreo() && !this.claveActual) return false;
    return true;
  }

  clavesNoCoinciden(): boolean {
    return this.pwConfirmacion.length > 0 && this.pwNueva !== this.pwConfirmacion;
  }

  puedeGuardarClave(): boolean {
    return (
      this.pwActual.length > 0 &&
      this.pwNueva.length >= 8 &&
      this.pwConfirmacion.length > 0 &&
      this.pwNueva === this.pwConfirmacion
    );
  }

  private payload(email: string, nombre: string, passwordActual?: string, passwordNueva?: string) {
    const limpias: Record<string, number> = {};
    for (const a of this.aniosPerdidas) {
      const n = this.normalizarPerdida(this.perdidas[a]);
      if (n > 0) limpias[a] = n;
    }
    return {
      nombre,
      email,
      passwordActual: passwordActual || undefined,
      passwordNueva: passwordNueva || undefined,
      provincia: this.provincia,
      perfilFiscal: {
        tipoMarginalIrpf: this.normalizarMarginal(this.tipoMarginal),
        perdidasAnteriores: limpias,
      },
    };
  }

  async guardar(): Promise<void> {
    this.error.set(null);
    this.ok.set(false);
    const email = this.email.trim();
    if (!email) return this.error.set('Escribe tu correo electrónico.');
    if (this.cambiaCorreo() && !this.claveActual)
      return this.error.set('Escribe tu contraseña actual para cambiar el correo.');
    this.guardando.set(true);
    const fallo = await this.store.actualizarPerfil(
      this.payload(email, this.nombre.trim(), this.claveActual),
    );
    this.guardando.set(false);
    if (fallo === null) {
      this.claveActual = '';
      this.ok.set(true);
    } else {
      this.error.set(fallo);
    }
  }

  async guardarClave(): Promise<void> {
    this.errorClave.set(null);
    this.okClave.set(false);
    if (!this.pwActual) return this.errorClave.set('Escribe tu contraseña actual.');
    if (this.pwNueva.length < 8)
      return this.errorClave.set('La contraseña nueva debe tener al menos 8 caracteres.');
    if (this.pwNueva !== this.pwConfirmacion)
      return this.errorClave.set('Las contraseñas nuevas no coinciden.');
    const u = this.store.usuario();
    this.guardandoClave.set(true);
    const fallo = await this.store.actualizarPerfil(
      this.payload(u?.email || '', u?.nombre || '', this.pwActual, this.pwNueva),
    );
    this.guardandoClave.set(false);
    if (fallo === null) {
      this.pwActual = '';
      this.pwNueva = '';
      this.pwConfirmacion = '';
      this.okClave.set(true);
    } else {
      this.errorClave.set(fallo);
    }
  }

  readonly confirmarEliminarAbierto = signal(false);
  readonly errorEliminar = signal<string | null>(null);
  readonly eliminando = signal(false);
  delEmail = '';
  delClave = '';
  delEntendido = false;

  abrirEliminarCuenta(): void {
    this.errorEliminar.set(null);
    this.delEmail = '';
    this.delClave = '';
    this.delEntendido = false;
    this.confirmarEliminarAbierto.set(true);
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        document.getElementById('aj-del-email')?.focus();
      });
    }
  }

  cancelarEliminarCuenta(): void {
    this.errorEliminar.set(null);
    this.delEmail = '';
    this.delClave = '';
    this.delEntendido = false;
    this.confirmarEliminarAbierto.set(false);
  }

  puedeEliminarCuenta(): boolean {
    const actual = (this.store.usuario()?.email || '').trim().toLowerCase();
    return (
      Boolean(actual) &&
      this.delEmail.trim().toLowerCase() === actual &&
      this.delClave.length > 0 &&
      this.delEntendido
    );
  }

  async eliminarCuenta(): Promise<void> {
    this.errorEliminar.set(null);
    if (!this.puedeEliminarCuenta()) {
      return this.errorEliminar.set(
        'Confirma tu correo, escribe tu contraseña actual y marca la casilla de confirmación.',
      );
    }
    this.eliminando.set(true);
    const fallo = await this.store.eliminarCuenta(this.delClave, this.delEmail.trim());
    this.eliminando.set(false);
    if (fallo !== null) {
      this.errorEliminar.set(fallo);
    }
  }
}
