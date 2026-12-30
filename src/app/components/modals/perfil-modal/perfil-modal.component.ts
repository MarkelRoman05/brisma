import { ChangeDetectionStrategy, ChangeDetectorRef, Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../services/auth.service';
import { PortfolioStoreService } from '../../../services/portfolio-store.service';
import { ProvinciaItem } from '../../../models/portfolio.model';
import { IconComponent } from '../../icon/icon.component';

@Component({
  selector: 'cap-perfil-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, IconComponent],
  host: {
    '(document:keydown.escape)': 'cerrar()',
  },
  template: `
    @if (store.modalPerfilAbierto()) {
      <div class="modal-backdrop" (click)="cerrar()">
        <div
          class="modal-card modal-sm"
          (click)="$event.stopPropagation()"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-perfil-titulo"
        >
          <div class="modal-header">
            <div>
              <span class="modal-kicker">Cuenta de usuario</span>
              <h3 id="modal-perfil-titulo">Modificar perfil</h3>
            </div>
            <button type="button" class="btn-cerrar" (click)="cerrar()" aria-label="Cerrar">
              <cap-icon name="close" [size]="16" />
            </button>
          </div>

          <form (ngSubmit)="guardar()" class="modal-body">
            @if (error) {
              <p class="modal-error" role="alert">{{ error }}</p>
            }

            <div class="campo">
              <label for="pf-nombre">Nombre</label>
              <input
                id="pf-nombre"
                type="text"
                [(ngModel)]="nombre"
                name="nombre"
                maxlength="80"
                placeholder="Tu nombre o alias"
              />
            </div>

            <div class="campo">
              <label for="pf-email">Correo electrónico</label>
              <input
                id="pf-email"
                type="email"
                [(ngModel)]="email"
                name="email"
                placeholder="nombre@dominio.com"
              />
            </div>

            <div class="campo">
              <label for="pf-clave-actual">Contraseña actual</label>
              <input
                id="pf-clave-actual"
                type="password"
                [(ngModel)]="claveActual"
                name="claveActual"
                autocomplete="current-password"
                placeholder="Obligatoria para cambiar correo o contraseña"
              />
            </div>

            <div class="campo">
              <label for="pf-clave-nueva">Nueva contraseña</label>
              <input
                id="pf-clave-nueva"
                type="password"
                [(ngModel)]="claveNueva"
                name="claveNueva"
                autocomplete="new-password"
                placeholder="Déjalo en blanco para no cambiarla"
              />
            </div>

            <p class="modal-desc-text">
              Se pide la contraseña actual solo si cambias el correo o la contraseña.
            </p>

            <div class="perfil-section">
              <h4 class="perfil-section-title">Residencia y configuración fiscal</h4>
              <div class="campo">
                <label for="pf-provincia">Provincia de residencia fiscal</label>
                <select
                  id="pf-provincia"
                  class="input-select"
                  [(ngModel)]="provincia"
                  name="provincia"
                >
                  <option value="">Sin especificar (Territorio Común por defecto)</option>
                  @for (p of provincias(); track p.codigo) {
                    <option [value]="p.codigo">{{ p.nombre }} ({{ p.comunidad }})</option>
                  }
                </select>
                <p class="auth-microcopy">
                  Determina los tramos IRPF del ahorro, la exención de dividendos de acciones en País Vasco (1.500 €) y el límite legal EPSV/pensiones.
                </p>
              </div>

              <div class="campo">
                <label for="pf-marginal">Tipo marginal IRPF (%) — opcional</label>
                <input
                  id="pf-marginal"
                  type="number"
                  min="0"
                  max="60"
                  step="0.5"
                  [(ngModel)]="tipoMarginal"
                  name="tipoMarginal"
                  placeholder="Ej. 37"
                />
              </div>

              <div class="campo">
                <label>Pérdidas pendientes de ejercicios anteriores — opcional</label>
                <div class="perfil-perdidas-grid">
                  @for (anio of aniosPerdidas; track anio) {
                    <div class="input-eur-wrap">
                      <input
                        type="number"
                        min="0"
                        step="1"
                        [(ngModel)]="perdidas[anio]"
                        [name]="'perd_' + anio"
                        [attr.aria-label]="'Pérdidas pendientes de ' + anio + ' en euros'"
                        [placeholder]="anio"
                      />
                      <span class="input-eur-symbol" aria-hidden="true">€</span>
                    </div>
                  }
                </div>
              </div>
            </div>

            <div class="perfil-section">
              <h4 class="perfil-section-title">Tu plan actual</h4>
              <div class="perfil-plan-row">
                <span
                  class="plan-badge"
                  [class.plan-badge--fundador]="store.esFundador()"
                  [class.plan-badge--pro]="store.esPro() && !store.enTrial() && !store.esFundador()"
                  [class.plan-badge--trial]="store.enTrial()"
                  [class.plan-badge--free]="!store.esPro()"
                >
                  @if (store.esPro()) {
                    <cap-icon name="crown" [size]="12" />
                  }
                  <span>{{ etiquetaPlanActual() }}</span>
                </span>
                <button type="button" class="btn-secundario btn-sm" (click)="irAPlanes()">
                  Ver planes / Gestionar
                </button>
              </div>
            </div>

            <div class="modal-footer">
              <button type="button" class="btn-fantasma" (click)="cerrar()">Cancelar</button>
              <button type="submit" class="btn-primario" [disabled]="guardando">
                @if (guardando) {
                  <cap-icon name="spinner" [size]="15" [spin]="true" />
                  <span>Guardando…</span>
                } @else {
                  <span>Guardar cambios</span>
                }
              </button>
            </div>
          </form>
        </div>
      </div>
    }
  `,
})
export class PerfilModalComponent {
  readonly store = inject(PortfolioStoreService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly provincias = signal<ProvinciaItem[]>([]);
  readonly aniosPerdidas: string[] = (() => {
    const actual = new Date().getFullYear();
    return [actual - 4, actual - 3, actual - 2, actual - 1].map(String);
  })();

  nombre = '';
  email = '';
  claveActual = '';
  claveNueva = '';
  provincia = '';
  tipoMarginal: number | string | null = '';
  perdidas: Record<string, number | string> = {};
  error: string | null = null;
  guardando = false;

  constructor() {
    effect(() => {
      if (this.store.modalPerfilAbierto()) {
        const u = this.store.usuario();
        this.nombre = u?.nombre || '';
        this.email = u?.email || '';
        this.claveActual = '';
        this.claveNueva = '';
        this.provincia = u?.provincia || '';
        this.tipoMarginal = u?.perfilFiscal?.tipoMarginalIrpf ?? '';
        const prev = u?.perfilFiscal?.perdidasAnteriores || {};
        const mapa: Record<string, number | string> = {};
        for (const a of this.aniosPerdidas) {
          mapa[a] = prev[a] ? prev[a] : '';
        }
        this.perdidas = mapa;
        this.error = null;
        if (!this.provincias().length) {
          void this.auth.obtenerProvincias().then((lista) => {
            this.provincias.set(lista);
            this.cdr.markForCheck();
          });
        }
        this.cdr.markForCheck();
      }
    });
  }

  etiquetaPlanActual(): string {
    const sub = this.store.suscripcion();
    if (!sub) return 'Gratis';
    if (sub.enTrial) return `Trial Pro (${sub.diasTrialRestantes} d)`;
    if (sub.esFundador) return 'Plan Fundador';
    if (sub.esPro) return sub.plan === 'pro_mensual' ? 'Pro Mensual' : 'Pro';
    return 'Gratis';
  }

  irAPlanes(): void {
    this.cerrar();
    void this.router.navigate(['/planes']);
  }

  cerrar(): void {
    this.store.modalPerfilAbierto.set(false);
  }

  async guardar(): Promise<void> {
    this.error = null;
    const email = this.email.trim();
    const actual = this.store.usuario()?.email || '';

    if (!email) {
      this.error = 'Escribe tu correo electrónico.';
      return;
    }
    if (this.claveNueva && this.claveNueva.length < 8) {
      this.error = 'La contraseña nueva debe tener al menos 8 caracteres.';
      return;
    }
    const cambiaCorreo = email.toLowerCase() !== actual.toLowerCase();
    if ((cambiaCorreo || this.claveNueva) && !this.claveActual) {
      this.error = 'Escribe tu contraseña actual para cambiar el correo o la contraseña.';
      return;
    }

    const perdidasLimpias: Record<string, number> = {};
    for (const a of this.aniosPerdidas) {
      const raw = this.perdidas[a];
      const num = raw !== '' && raw !== null && raw !== undefined ? Number(raw) : 0;
      if (Number.isFinite(num) && num > 0) {
        perdidasLimpias[a] = num;
      }
    }
    const margNum =
      this.tipoMarginal !== '' && this.tipoMarginal !== null && this.tipoMarginal !== undefined
        ? Number(this.tipoMarginal)
        : null;

    this.guardando = true;
    const fallo = await this.store.actualizarPerfil({
      nombre: this.nombre.trim(),
      email,
      passwordActual: this.claveActual || undefined,
      passwordNueva: this.claveNueva || undefined,
      provincia: this.provincia,
      perfilFiscal: {
        tipoMarginalIrpf: margNum !== null && Number.isFinite(margNum) ? margNum : null,
        perdidasAnteriores: perdidasLimpias,
      },
    });
    this.guardando = false;
    if (fallo === null) {
      this.cerrar();
    } else {
      this.error = fallo;
    }
    this.cdr.markForCheck();
  }
}
