import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  RouteConfigLoadEnd,
  RouteConfigLoadStart,
  Router,
  RouterLink,
  RouterOutlet,
} from '@angular/router';
import { PortfolioStoreService } from '../../services/portfolio-store.service';
import { NavbarComponent } from '../navbar/navbar.component';
import { FooterComponent } from '../footer/footer.component';
import { ConfirmModalComponent } from '../modals/confirm-modal/confirm-modal.component';
import { PerfilModalComponent } from '../modals/perfil-modal/perfil-modal.component';
import { AyudaModalComponent } from '../modals/ayuda-modal/ayuda-modal.component';
import { IconComponent } from '../icon/icon.component';
import { TabSkeletonComponent } from '../skeleton/skeleton.component';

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
    TabSkeletonComponent,
  ],
  template: `
    <div class="app-shell">
      <cap-navbar />
      @if (cargandoRuta()) {
        <div class="route-progress-bar" aria-hidden="true"></div>
      }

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
                      Ver Brisma Pro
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
                  >Tu pago está pendiente. Actualiza tu plan para no perder el acceso a Brisma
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
          @if (cargandoRuta()) {
            <cap-tab-skeleton [variant]="skeletonRutaVariant()" label="Cargando sección…" />
          }
          <div [hidden]="cargandoRuta()">
            <router-outlet />
          </div>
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
  private readonly router = inject(Router);
  readonly cargandoRuta = signal(false);
  readonly skeletonRutaVariant = signal<'default' | 'patrimonio' | 'productos' | 'planes'>(
    'default',
  );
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

  constructor() {
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof RouteConfigLoadStart) {
        const path = event.route.path ?? '';
        if (path === 'patrimonio') {
          this.skeletonRutaVariant.set('patrimonio');
        } else if (path === 'productos' || path === 'ajustes') {
          this.skeletonRutaVariant.set('productos');
        } else if (path === 'planes') {
          this.skeletonRutaVariant.set('planes');
        } else {
          this.skeletonRutaVariant.set('default');
        }
        this.cargandoRuta.set(true);
      } else if (
        event instanceof RouteConfigLoadEnd ||
        event instanceof NavigationEnd ||
        event instanceof NavigationCancel ||
        event instanceof NavigationError
      ) {
        this.cargandoRuta.set(false);
      }
    });
  }
}
