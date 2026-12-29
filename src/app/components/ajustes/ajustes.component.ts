import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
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
      .aj-kicker {
        font-size: 0.78rem;
        color: var(--muted);
      }
      .aj-title {
        font-family: var(--font-display);
        font-size: 1.9rem;
        letter-spacing: -0.035em;
        line-height: 1.05;
        margin: 0.25rem 0 1.4rem;
        color: var(--txt);
      }
      .aj-index {
        list-style: none;
        margin: 0;
        padding: 0;
        border-left: 1px solid var(--border);
        counter-reset: s;
      }
      .aj-index button {
        all: unset;
        box-sizing: border-box;
        cursor: pointer;
        display: flex;
        align-items: baseline;
        width: 100%;
        padding: 0.55rem 0 0.55rem 1rem;
        margin-left: -1px;
        border-left: 2px solid transparent;
        color: var(--txt-2);
        font-size: 0.92rem;
      }
      .aj-index button:hover {
        color: var(--txt);
        border-left-color: var(--border-strong);
      }
      .aj-index button:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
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
        transition: background 0.18s;
      }
      .aj-switch::after {
        content: '';
        position: absolute;
        top: 3px;
        left: 3px;
        width: 16px;
        height: 16px;
        border-radius: 50%;
        background: var(--muted);
        transition:
          transform 0.18s,
          background 0.18s;
      }
      .aj-switch[aria-checked='true'] {
        background: color-mix(in srgb, var(--accent) 25%, var(--surface-inset));
        border-color: var(--accent);
      }
      .aj-switch[aria-checked='true']::after {
        transform: translateX(18px);
        background: var(--accent);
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
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 1.5rem;
        align-items: center;
        padding: 1.4rem 1.5rem;
        border: 1px solid var(--border-strong);
        border-radius: var(--r-md);
        background: var(--surface);
      }
      .aj-plan-name {
        font-family: var(--font-display);
        font-size: 1.6rem;
        letter-spacing: -0.03em;
        color: var(--txt);
        margin: 0.2rem 0 0.1rem;
      }
      .aj-plan small {
        color: var(--muted);
      }
      .aj-plan a {
        text-decoration: none;
      }
      @media (max-width: 860px) {
        .aj {
          grid-template-columns: minmax(0, 1fr);
          gap: 1.5rem;
        }
        .aj-rail {
          position: static;
        }
        .aj-index {
          display: flex;
          flex-wrap: wrap;
          border-left: 0;
          gap: 0.2rem 1rem;
        }
        .aj-index button {
          padding: 0.3rem 0;
          border-left: 0;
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
        .aj-plan {
          grid-template-columns: minmax(0, 1fr);
        }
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
        <ul class="aj-index">
          <li><button type="button" (click)="ir('aj-plan')">Plan y suscripción</button></li>
          <li><button type="button" (click)="ir('aj-app')">Aplicación</button></li>
          <li><button type="button" (click)="ir('aj-cuenta')">Cuenta y fiscalidad</button></li>
          <li><button type="button" (click)="ir('aj-seguridad')">Contraseña</button></li>
        </ul>
      </aside>

      <div class="aj-body">
        <section class="aj-sec" id="aj-plan">
          <div class="aj-sec-head">
            <h2>Plan y suscripción</h2>
          </div>
          <div class="aj-plan">
            <div>
              <span class="aj-kicker">Tu plan actual</span>
              <p class="aj-plan-name">{{ etiquetaPlan() }}</p>
              <small>{{ detallePlan() }}</small>
            </div>
            <a routerLink="/planes" class="btn-secundario">Ver planes y gestionar</a>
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
              <label for="aj-nombre">Nombre</label>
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
            <button type="submit" class="btn-primario" [disabled]="guardando()">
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
            <div class="aj-cell">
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
          </div>
          @if (errorClave()) {
            <p class="aj-msg err" role="alert">{{ errorClave() }}</p>
          }
          @if (okClave()) {
            <p class="aj-msg ok" role="status">Contraseña actualizada.</p>
          }
          <div class="aj-save">
            <button type="submit" class="btn-primario" [disabled]="guardandoClave()">
              <span class="btn-spinner-wrap">
                @if (guardandoClave()) {
                  <cap-spinner [size]="14" label="Cambiando contraseña" />
                }
                <span>{{ guardandoClave() ? 'Guardando…' : 'Cambiar contraseña' }}</span>
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
    }
  `,
})
export class AjustesComponent {
  readonly store = inject(PortfolioStoreService);
  private readonly auth = inject(AuthService);
  private readonly cdr = inject(ChangeDetectorRef);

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
  }

  ir(id: string): void {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  fijarTema(t: TemaPreferencia): void {
    this.store.fijarTema(t);
  }

  detallePlan(): string {
    const sub = this.store.suscripcion();
    if (sub?.enTrial) return `Te quedan ${sub.diasTrialRestantes} días de prueba Pro.`;
    if (sub?.esFundador) return 'Acceso completo como miembro fundador.';
    if (sub?.esPro) return 'Todas las funciones Pro activas.';
    return 'Desbloquea fiscalidad completa, X-Ray y analítica avanzada con Pro.';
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

  cambiaCorreo(): boolean {
    const actual = this.store.usuario()?.email || '';
    return this.email.trim().toLowerCase() !== actual.toLowerCase();
  }

  private payload(email: string, nombre: string, passwordActual?: string, passwordNueva?: string) {
    const limpias: Record<string, number> = {};
    for (const a of this.aniosPerdidas) {
      const raw = this.perdidas[a];
      const n = raw !== '' && raw != null ? Number(raw) : 0;
      if (Number.isFinite(n) && n > 0) limpias[a] = n;
    }
    const marg =
      this.tipoMarginal !== '' && this.tipoMarginal != null ? Number(this.tipoMarginal) : null;
    return {
      nombre,
      email,
      passwordActual: passwordActual || undefined,
      passwordNueva: passwordNueva || undefined,
      provincia: this.provincia,
      perfilFiscal: {
        tipoMarginalIrpf: marg !== null && Number.isFinite(marg) ? marg : null,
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
    const u = this.store.usuario();
    this.guardandoClave.set(true);
    const fallo = await this.store.actualizarPerfil(
      this.payload(u?.email || '', u?.nombre || '', this.pwActual, this.pwNueva),
    );
    this.guardandoClave.set(false);
    if (fallo === null) {
      this.pwActual = '';
      this.pwNueva = '';
      this.okClave.set(true);
    } else {
      this.errorClave.set(fallo);
    }
  }
}
