import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { PortfolioStoreService } from '../../services/portfolio-store.service';
import { NavbarComponent } from '../navbar/navbar.component';
import { FooterComponent } from '../footer/footer.component';
import { ConfirmModalComponent } from '../modals/confirm-modal/confirm-modal.component';
import { PerfilModalComponent } from '../modals/perfil-modal/perfil-modal.component';
import { AyudaModalComponent } from '../modals/ayuda-modal/ayuda-modal.component';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'cap-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    RouterOutlet,
    NavbarComponent,
    FooterComponent,
    ConfirmModalComponent,
    PerfilModalComponent,
    AyudaModalComponent,
    IconComponent,
  ],
  template: `
    <div class="app-shell">
      <cap-navbar />

      <div class="contenedor-principal">
        @if (store.mensajeExito() || store.errorGlobal()) {
          <div class="toast-stack">
            @if (store.mensajeExito()) {
              <div class="toast toast-exito" role="status">
                <span class="toast-msg">
                  <cap-icon name="check" [size]="17" />
                  <span>{{ store.mensajeExito() }}</span>
                </span>
                <button
                  type="button"
                  class="toast-close"
                  (click)="store.mensajeExito.set(null)"
                  aria-label="Cerrar aviso"
                >
                  <cap-icon name="close" [size]="14" />
                </button>
              </div>
            }

            @if (store.errorGlobal()) {
              <div class="toast toast-error" role="alert">
                <span class="toast-msg">
                  <cap-icon name="alert" [size]="17" />
                  <span>{{ store.errorGlobal() }}</span>
                  @if (store.alertaPro(); as ap) {
                    <a
                      [routerLink]="['/planes']"
                      [queryParams]="ap.feature ? { feature: ap.feature } : null"
                      class="toast-action"
                      (click)="store.errorGlobal.set(null); store.alertaPro.set(null)"
                    >
                      Ver Capitalia Pro
                    </a>
                  }
                </span>
                <button
                  type="button"
                  class="toast-close"
                  (click)="store.errorGlobal.set(null); store.alertaPro.set(null)"
                  aria-label="Cerrar error"
                >
                  <cap-icon name="close" [size]="14" />
                </button>
              </div>
            }
          </div>
        }

        @if (mostrarBannerTrial()) {
          <div
            class="banner-trial"
            [class.banner-trial--alerta]="store.suscripcion()?.estado === 'past_due'"
            role="status"
          >
            <span class="banner-trial-txt">
              <cap-icon name="alert" [size]="15" />
              @if (store.suscripcion()?.estado === 'past_due') {
                <span
                  >Tu pago está pendiente. Actualiza tu plan para no perder el acceso a Capitalia
                  Pro.</span
                >
              } @else {
                <span>
                  Tu prueba Pro gratuita termina en {{ store.diasTrialRestantes() }}
                  {{ store.diasTrialRestantes() === 1 ? 'día' : 'días' }}. Activa el Plan Fundador
                  (12 €/año) para conservar tu acceso.
                </span>
              }
            </span>
            <a routerLink="/planes" class="btn-primario btn-sm" style="text-decoration: none">
              Ver planes
            </a>
          </div>
        }

        @if (store.datos()?.avisos?.length) {
          <div class="avisos-motor">
            @for (av of avisosVisibles(); track $index) {
              <div class="aviso-linea">
                <cap-icon name="info" [size]="15" />
                <span>{{ av }}</span>
              </div>
            }
            @if (store.datos()!.avisos.length > maxAvisos) {
              <button
                type="button"
                class="aviso-toggle"
                [attr.aria-expanded]="avisosAbiertos()"
                (click)="avisosAbiertos.set(!avisosAbiertos())"
              >
                {{
                  avisosAbiertos()
                    ? 'Mostrar menos'
                    : 'Ver los ' + store.datos()!.avisos.length + ' avisos'
                }}
              </button>
            }
          </div>
        }

        <main class="main-content">
          <router-outlet />
        </main>

        <cap-footer />
      </div>
    </div>

    @defer (when store.confirmacionActiva()) {
      <cap-confirm-modal />
    }
    @defer (when store.modalPerfilAbierto()) {
      <cap-perfil-modal />
    }
    @defer (when store.modalAyudaAbierto()) {
      <cap-ayuda-modal />
    }
  `,
})
export class ShellComponent {
  readonly store = inject(PortfolioStoreService);
  readonly maxAvisos = 3;
  readonly avisosAbiertos = signal(false);
  readonly avisosVisibles = computed(() => {
    const todos = this.store.datos()?.avisos ?? [];
    return this.avisosAbiertos() ? todos : todos.slice(0, this.maxAvisos);
  });
  readonly mostrarBannerTrial = computed(() => {
    const sub = this.store.suscripcion();
    if (!sub) return false;
    if (sub.estado === 'past_due') return true;
    return sub.enTrial && sub.diasTrialRestantes <= 3;
  });
}
