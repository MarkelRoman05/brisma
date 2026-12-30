import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, map, tap } from 'rxjs';
import { PortfolioStoreService, TabId } from '../../services/portfolio-store.service';
import { GastosStoreService } from '../../services/gastos-store.service';
import { LogoComponent } from '../logo/logo.component';
import { IconComponent } from '../icon/icon.component';
import { CapTooltipDirective } from '../../directives/tooltip.directive';

export interface NavItem {
  id: TabId;
  ruta: string;
  etiqueta: string;
  soloEscritorio?: boolean;
}

@Component({
  selector: 'cap-navbar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, RouterLink, RouterLinkActive, LogoComponent, IconComponent, CapTooltipDirective],
  styles: [':host { display: contents; }'],
  host: {
    '(document:click)': 'cerrarMenus()',
    '(document:keydown.escape)': 'alPulsarEscape()',
  },
  template: `
    <ng-template #navIcon let-id>
      <svg
        class="nav-ico"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.85"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        @switch (id) {
          @case ('patrimonio') {
            <path d="M3 20h18M6 20V10m6 10V4m6 16v-7" />
          }
          @case ('mes') {
            <rect x="4" y="5" width="16" height="15" rx="2" />
            <path d="M4 10h16M9 3v4m6-4v4" />
          }
          @case ('gastos') {
            <path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2V3Z" />
            <path d="M9 8h6M9 12h6M9 16h3" />
          }
          @case ('fondos') {
            <circle cx="12" cy="12" r="8" />
            <path d="M12 4v8l5.5 3.5" />
          }
          @case ('rendimiento') {
            <path d="M3 17l6-6 4 4 8-8M15 7h6v6" />
          }
          @case ('fiscalidad') {
            <path d="M12 3v18M5 8h14M6 8l-2 6h4l-2-6zm12 0l-2 6h4l-2-6zM8 21h8" />
          }
          @case ('datos') {
            <path
              d="M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm4 5h6m-6 4h6m-6 4h3"
            />
          }
        }
      </svg>
    </ng-template>

    <header class="topbar">
      <div class="topbar-inner">
        <a routerLink="/patrimonio" class="brand-group" aria-label="Ir a Patrimonio">
          <span class="brand-logo-wrap">
            <cap-logo class="brand-logo" [size]="30" />
          </span>
          <span class="brand-texts">
            <span class="brand-name">Brisma</span>
          </span>
        </a>

        <nav class="main-nav" aria-label="Navegación principal">
          @for (p of pestanasEscritorio; track p.id) {
            <a
              [routerLink]="p.ruta"
              routerLinkActive="on"
              #rla="routerLinkActive"
              class="nav-tab"
              [class.nav-tab--desktop-only]="p.soloEscritorio"
              [attr.aria-current]="rla.isActive ? 'page' : null"
              (click)="store.tabActiva.set(p.id)"
            >
              <ng-container
                [ngTemplateOutlet]="navIcon"
                [ngTemplateOutletContext]="{ $implicit: p.id }"
              />
              <span class="nav-label">{{ p.etiqueta }}</span>
            </a>
          }

          <div
            #masWrap
            class="nav-more-wrap nav-tab--mobile-only"
            (click)="$event.stopPropagation()"
            (focusout)="alPerderFocoMas($event, masWrap)"
          >
            <button
              #masTrigger
              type="button"
              class="nav-tab nav-more-btn"
              [class.on]="masActivo()"
              [attr.aria-expanded]="masAbierto()"
              aria-controls="nav-more-panel"
              (click)="alternarMas()"
            >
              <svg class="nav-ico" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle cx="5" cy="12" r="1.75" fill="currentColor" />
                <circle cx="12" cy="12" r="1.75" fill="currentColor" />
                <circle cx="19" cy="12" r="1.75" fill="currentColor" />
              </svg>
              <span class="nav-label">Más</span>
            </button>

            @if (masAbierto()) {
              <ul id="nav-more-panel" class="nav-more-panel" aria-label="Más secciones">
                @for (p of pestanasMas; track p.id) {
                  <li>
                    <a
                      [routerLink]="p.ruta"
                      routerLinkActive="on"
                      #rlaMas="routerLinkActive"
                      class="nav-more-item"
                      [attr.aria-current]="rlaMas.isActive ? 'page' : null"
                      (click)="seleccionarDesdeMas(p.id)"
                    >
                      <ng-container
                        [ngTemplateOutlet]="navIcon"
                        [ngTemplateOutletContext]="{ $implicit: p.id }"
                      />
                      <span class="nav-more-item-label">{{ p.etiqueta }}</span>
                      @if (rlaMas.isActive) {
                        <span class="nav-more-active-dot" aria-hidden="true"></span>
                      }
                    </a>
                  </li>
                }
              </ul>
            }
          </div>
        </nav>

        <div class="topbar-actions">
          <div class="quick-add-menu" (click)="$event.stopPropagation()">
            <button
              #quickAddTrigger
              type="button"
              class="btn-primario btn-sm topbar-btn quick-add-btn"
              aria-haspopup="menu"
              [attr.aria-expanded]="quickAddAbierto()"
              aria-controls="quick-add-panel"
              aria-label="Añadir nuevo registro"
              (click)="alternarQuickAdd()"
            >
              <cap-icon name="plus" [size]="15" />
              <span class="topbar-label">Nuevo</span>
            </button>

            @if (quickAddAbierto()) {
              <div id="quick-add-panel" class="user-menu-panel quick-add-panel" role="menu" aria-label="Acciones rápidas">
                <button
                  type="button"
                  class="user-menu-item"
                  role="menuitem"
                  (click)="accionRapidaGasto()"
                >
                  <cap-icon name="receipt" [size]="15" />
                  <span>Añadir gasto</span>
                </button>
                <button
                  type="button"
                  class="user-menu-item"
                  role="menuitem"
                  (click)="accionRapidaMovimiento()"
                >
                  <cap-icon name="arrow-right" [size]="15" />
                  <span>Registrar compra / venta</span>
                </button>
                <button
                  type="button"
                  class="user-menu-item"
                  role="menuitem"
                  (click)="accionRapidaSaldos()"
                >
                  <cap-icon name="piggy-bank" [size]="15" />
                  <span>Saldos en lote</span>
                </button>
              </div>
            }
          </div>

          <button
            type="button"
            class="btn-secundario btn-sm topbar-btn"
            [class.on]="store.modoPrivado()"
            [attr.aria-pressed]="store.modoPrivado()"
            (click)="store.alternarPrivado()"
            [attr.aria-label]="
              store.modoPrivado() ? 'Desactivar modo discreto' : 'Activar modo discreto'
            "
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.85"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              @if (store.modoPrivado()) {
                <path
                  d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"
                />
                <line x1="1" y1="1" x2="23" y2="23" />
              } @else {
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                <circle cx="12" cy="12" r="3" />
              }
            </svg>
            <span class="topbar-label">{{ store.modoPrivado() ? 'Discreto' : 'Visible' }}</span>
          </button>

          @if (store.usuario(); as u) {
            <div class="user-menu" (click)="$event.stopPropagation()">
              <button
                #userMenuTrigger
                type="button"
                class="user-menu-btn"
                [attr.aria-expanded]="menuAbierto()"
                aria-controls="user-menu-panel"
                aria-haspopup="menu"
                [attr.aria-label]="
                  'Cuenta de ' + (u.nombre || u.email) + ' (' + etiquetaPlanBadge() + ')'
                "
                (click)="alternarMenu()"
              >
                <svg
                  class="user-menu-ico"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.85"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" />
                </svg>
                <span class="user-menu-name">{{ u.nombre || u.email }}</span>
                <span
                  class="plan-badge user-menu-plan"
                  [class.plan-badge--pro]="store.esPro() && !store.enTrial()"
                  [class.plan-badge--trial]="store.enTrial()"
                  [class.plan-badge--free]="!store.esPro()"
                >
                  {{ etiquetaPlanBadge() }}
                </span>
                <cap-icon class="user-menu-caret" name="chevron-down" [size]="13" />
              </button>

              @if (menuAbierto()) {
                <div id="user-menu-panel" class="user-menu-panel" role="menu">
                  <div class="user-menu-head">
                    <span class="user-avatar" aria-hidden="true"
                      ><svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.85"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        width="14"
                        height="14"
                        aria-hidden="true"
                      >
                        <circle cx="12" cy="8" r="4" />
                        <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" /></svg
                    ></span>
                    <span class="user-menu-head-txt">
                      <strong class="user-menu-head-name">
                        {{ u.nombre || 'Sin nombre' }}
                        <span
                          class="plan-badge"
                          [class.plan-badge--fundador]="store.esFundador()"
                          [class.plan-badge--pro]="
                            store.esPro() && !store.enTrial() && !store.esFundador()
                          "
                          [class.plan-badge--trial]="store.enTrial()"
                          [class.plan-badge--free]="!store.esPro()"
                          >{{ etiquetaPlanDropdown() }}</span
                        >
                      </strong>
                      <small>{{ u.email }}</small>
                    </span>
                  </div>

                  <a
                    routerLink="/ajustes"
                    class="user-menu-item"
                    role="menuitem"
                    (click)="cerrarMenu()"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.85"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <circle cx="12" cy="12" r="3" />
                      <path
                        d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3 1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8 1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"
                      />
                    </svg>
                    Ajustes de cuenta
                  </a>

                  <button
                    type="button"
                    class="user-menu-item"
                    role="menuitem"
                    (click)="store.alternarPrivado()"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.85"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      @if (store.modoPrivado()) {
                        <path
                          d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"
                        />
                        <line x1="1" y1="1" x2="23" y2="23" />
                      } @else {
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                        <circle cx="12" cy="12" r="3" />
                      }
                    </svg>
                    Modo discreto
                    <span class="um-val">{{ store.modoPrivado() ? 'Activo' : 'Inactivo' }}</span>
                  </button>

                  <div class="user-menu-item user-menu-theme" role="group" aria-label="Tema">
                    <cap-icon [name]="iconoTemaActual()" [size]="16" />
                    <span>Tema</span>
                    <div class="um-theme-seg">
                      <button
                        type="button"
                        class="um-theme-btn"
                        [attr.aria-pressed]="store.temaPreferencia() === 'claro'"
                        aria-label="Tema claro"
                        capTooltip="Claro"
                        (click)="store.fijarTema('claro')"
                      >
                        <cap-icon name="sun" [size]="14" />
                      </button>
                      <button
                        type="button"
                        class="um-theme-btn"
                        [attr.aria-pressed]="store.temaPreferencia() === 'oscuro'"
                        aria-label="Tema oscuro"
                        capTooltip="Oscuro"
                        (click)="store.fijarTema('oscuro')"
                      >
                        <cap-icon name="moon" [size]="14" />
                      </button>
                      <button
                        type="button"
                        class="um-theme-btn"
                        [attr.aria-pressed]="store.temaPreferencia() === 'sistema'"
                        aria-label="Tema del sistema"
                        capTooltip="Sistema"
                        (click)="store.fijarTema('sistema')"
                      >
                        <cap-icon name="monitor" [size]="14" />
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    class="user-menu-item"
                    role="menuitem"
                    (click)="abrirAyuda()"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.85"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <circle cx="12" cy="12" r="9" />
                      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17h.01" />
                    </svg>
                    Ayuda y guía rápida
                  </button>

                  <div class="user-menu-sep"></div>

                  <button
                    type="button"
                    class="user-menu-item user-menu-danger"
                    role="menuitem"
                    (click)="cerrarMenu(); store.logout()"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.85"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M10 17l5-5-5-5M15 12H3M21 4v16a2 2 0 0 1-2 2H5" />
                    </svg>
                    Cerrar sesión
                  </button>
                </div>
              }
            </div>
          }
        </div>
      </div>
    </header>
  `,
})
export class NavbarComponent {
  readonly store = inject(PortfolioStoreService);
  private readonly gastosStore = inject(GastosStoreService);
  private readonly router = inject(Router);

  readonly masTrigger = viewChild<ElementRef<HTMLButtonElement>>('masTrigger');
  readonly userMenuTrigger = viewChild<ElementRef<HTMLButtonElement>>('userMenuTrigger');
  readonly quickAddTrigger = viewChild<ElementRef<HTMLButtonElement>>('quickAddTrigger');

  readonly menuAbierto = signal(false);
  readonly masAbierto = signal(false);
  readonly quickAddAbierto = signal(false);

  readonly pestanasPrincipales: NavItem[] = [
    { id: 'patrimonio', ruta: '/patrimonio', etiqueta: 'Patrimonio' },
    { id: 'gastos', ruta: '/gastos', etiqueta: 'Gastos' },
    { id: 'fondos', ruta: '/productos', etiqueta: 'Productos' },
  ];

  readonly pestanaDatos: NavItem = { id: 'datos', ruta: '/datos', etiqueta: 'Mis datos' };

  readonly pestanasMas: NavItem[] = [
    { id: 'mes', ruta: '/mes', etiqueta: 'Este mes' },
    { id: 'rendimiento', ruta: '/rendimiento', etiqueta: 'Rendimiento' },
    { id: 'fiscalidad', ruta: '/fiscalidad', etiqueta: 'Fiscalidad' },
  ];

  readonly pestanasEscritorio: NavItem[] = [
    { id: 'patrimonio', ruta: '/patrimonio', etiqueta: 'Patrimonio' },
    { id: 'mes', ruta: '/mes', etiqueta: 'Este mes', soloEscritorio: true },
    { id: 'gastos', ruta: '/gastos', etiqueta: 'Gastos' },
    { id: 'fondos', ruta: '/productos', etiqueta: 'Productos' },
    { id: 'rendimiento', ruta: '/rendimiento', etiqueta: 'Rendimiento', soloEscritorio: true },
    { id: 'fiscalidad', ruta: '/fiscalidad', etiqueta: 'Fiscalidad', soloEscritorio: true },
    { id: 'datos', ruta: '/datos', etiqueta: 'Mis datos' },
  ];

  readonly pestanas: NavItem[] = [...this.pestanasEscritorio];

  private readonly rutaActual = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      tap(() => this.cerrarMenus()),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  readonly masActivo = computed(() => {
    const url = this.rutaActual();
    return this.pestanasMas.some(
      (p) => url === p.ruta || url.startsWith(`${p.ruta}/`) || url.startsWith(`${p.ruta}?`),
    );
  });

  readonly iconoTemaActual = computed(() => {
    const pref = this.store.temaPreferencia();
    if (pref === 'claro') return 'sun' as const;
    if (pref === 'oscuro') return 'moon' as const;
    return 'monitor' as const;
  });

  alternarMenu(): void {
    this.masAbierto.set(false);
    this.quickAddAbierto.set(false);
    this.menuAbierto.update((v) => !v);
  }

  cerrarMenu(): void {
    this.menuAbierto.set(false);
  }

  alternarMas(): void {
    this.menuAbierto.set(false);
    this.quickAddAbierto.set(false);
    this.masAbierto.update((v) => !v);
  }

  cerrarMas(): void {
    this.masAbierto.set(false);
  }

  alternarQuickAdd(): void {
    this.menuAbierto.set(false);
    this.masAbierto.set(false);
    this.quickAddAbierto.update((v) => !v);
  }

  cerrarMenus(): void {
    this.menuAbierto.set(false);
    this.masAbierto.set(false);
    this.quickAddAbierto.set(false);
  }

  accionRapidaGasto(): void {
    this.cerrarMenus();
    this.gastosStore.abrirAltaPendiente.set(true);
    void this.router.navigateByUrl('/gastos');
  }

  accionRapidaMovimiento(): void {
    this.cerrarMenus();
    this.store.subTabDatos.set('movimientos');
    this.store.accionRapidaPendiente.set('movimiento');
    void this.router.navigateByUrl('/datos');
  }

  accionRapidaSaldos(): void {
    this.cerrarMenus();
    this.store.subTabDatos.set('saldos');
    this.store.accionRapidaPendiente.set('lote_saldos');
    void this.router.navigateByUrl('/datos');
  }

  seleccionarDesdeMas(id: TabId): void {
    this.store.tabActiva.set(id);
    this.cerrarMas();
  }

  alPulsarEscape(): void {
    const estabaMasAbierto = this.masAbierto();
    const estabaMenuAbierto = this.menuAbierto();
    const estabaQuickAddAbierto = this.quickAddAbierto();
    this.cerrarMenus();
    if (estabaMasAbierto) {
      this.masTrigger()?.nativeElement.focus();
    } else if (estabaMenuAbierto) {
      this.userMenuTrigger()?.nativeElement.focus();
    } else if (estabaQuickAddAbierto) {
      this.quickAddTrigger()?.nativeElement.focus();
    }
  }

  alPerderFocoMas(event: FocusEvent, contenedor: HTMLElement): void {
    if (!this.masAbierto()) return;
    if (event.relatedTarget instanceof Node && !contenedor.contains(event.relatedTarget)) {
      this.cerrarMas();
    }
  }

  abrirAyuda(): void {
    this.cerrarMenu();
    this.store.modalAyudaAbierto.set(true);
  }

  etiquetaPlanBadge(): string {
    const sub = this.store.suscripcion();
    if (!sub) return 'Gratis';
    if (sub.enTrial) return `Trial ${sub.diasTrialRestantes}d`;
    if (sub.esPro) return 'PRO';
    return 'Gratis';
  }

  etiquetaPlanDropdown(): string {
    const sub = this.store.suscripcion();
    if (!sub) return 'Gratis';
    if (sub.enTrial) return `Trial ${sub.diasTrialRestantes}d`;
    if (sub.esFundador) return 'PRO - Fundador';
    if (sub.esPro) return 'PRO';
    return 'Gratis';
  }
}
