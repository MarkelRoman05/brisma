import {
  LoadErrorCardComponent,
  SectionSkeletonComponent,
  TabSkeletonComponent,
} from '../skeleton/skeleton.component';
import { ChangeDetectionStrategy, Component, ElementRef, effect, inject, signal, viewChild } from '@angular/core';
import { PortfolioStoreService } from '../../services/portfolio-store.service';
import { IconComponent } from '../icon/icon.component';
import { ProductoModalComponent } from '../modals/producto-modal/producto-modal.component';
import { MovimientoModalComponent } from '../modals/movimiento-modal/movimiento-modal.component';
import { ValoracionModalComponent } from '../modals/valoracion-modal/valoracion-modal.component';
import { LoteSaldosModalComponent } from '../modals/lote-saldos-modal/lote-saldos-modal.component';
import { CarteraPosicionesModalComponent } from '../modals/cartera-posiciones-modal/cartera-posiciones-modal.component';
import { GrupoProductosDatos, ProductosSubtabComponent } from './productos-subtab.component';
import { FiltroMovTipo, MovimientosSubtabComponent } from './movimientos-subtab.component';
import { SaldosSubtabComponent } from './saldos-subtab.component';
import { GrupoImportarActivo, ImportarSubtabComponent } from './importar-subtab.component';
import { CopiasSubtabComponent } from './copias-subtab.component';
import { MovimientoCfg, ProductoCfg, ValoracionCfg } from '../../models/portfolio.model';

@Component({
  selector: 'cap-datos-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TabSkeletonComponent,
    SectionSkeletonComponent,
    LoadErrorCardComponent,
    IconComponent,
    ProductoModalComponent,
    MovimientoModalComponent,
    ValoracionModalComponent,
    LoteSaldosModalComponent,
    CarteraPosicionesModalComponent,
    ProductosSubtabComponent,
    MovimientosSubtabComponent,
    SaldosSubtabComponent,
    ImportarSubtabComponent,
    CopiasSubtabComponent,
  ],
  host: {
    '(document:click)': 'cerrarMenuMovil()',
    '(document:keydown.escape)': 'cerrarMenuMovilConFoco()',
  },
  template: `
    @if (store.cargandoDatos()) {
      <cap-tab-skeleton />
    } @else if (store.errorCargaInicial(); as err) {
      <cap-load-error-card [mensaje]="err" (reintentar)="store.reintentarCargaInicial()" />
    } @else if (!store.cartera()) {
      <cap-tab-skeleton />
    } @else if (store.cartera(); as c) {
      <!-- SUB-NAVEGACIÓN DE MIS DATOS -->
      <div class="datos-subnav-bar">
        <nav class="datos-tabs" role="tablist" aria-label="Secciones de Mis datos">
          <button
            type="button"
            role="tab"
            class="datos-tab"
            [class.on]="store.subTabDatos() === 'productos'"
            [attr.aria-selected]="store.subTabDatos() === 'productos'"
            (click)="cambiarSubTab('productos')"
          >
            <svg
              class="datos-tab-ico"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.85"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <rect x="3" y="3" width="7" height="7" rx="1.5" />
              <rect x="14" y="3" width="7" height="7" rx="1.5" />
              <rect x="3" y="14" width="7" height="7" rx="1.5" />
              <rect x="14" y="14" width="7" height="7" rx="1.5" />
            </svg>
            <span>Productos</span>
            <span class="datos-tab-badge">{{ c.productos.length }}</span>
          </button>

          <button
            type="button"
            role="tab"
            class="datos-tab"
            [class.on]="store.subTabDatos() === 'movimientos'"
            [attr.aria-selected]="store.subTabDatos() === 'movimientos'"
            (click)="cambiarSubTab('movimientos')"
          >
            <svg
              class="datos-tab-ico"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.85"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M7 16V4m0 0L3 8m4-4l4 4M17 8v12m0 0l4-4m-4 4l-4-4" />
            </svg>
            <span>Compras y ventas</span>
            <span class="datos-tab-badge">{{ c.movimientos.length }}</span>
          </button>

          <button
            type="button"
            role="tab"
            class="datos-tab"
            [class.on]="store.subTabDatos() === 'saldos'"
            [attr.aria-selected]="store.subTabDatos() === 'saldos'"
            (click)="cambiarSubTab('saldos')"
          >
            <svg
              class="datos-tab-ico"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.85"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path
                d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"
              />
              <path d="M16 12h5v4h-5a2 2 0 0 1 0-4Z" />
            </svg>
            <span>Saldos y valores</span>
            <span class="datos-tab-badge">{{ c.valoraciones.length }}</span>
          </button>

          <button
            type="button"
            role="tab"
            class="datos-tab"
            [class.on]="store.subTabDatos() === 'importar'"
            [attr.aria-selected]="store.subTabDatos() === 'importar'"
            (click)="cambiarSubTab('importar')"
          >
            <svg
              class="datos-tab-ico"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.85"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <path d="M17 8l-5-5-5 5M12 3v12" />
            </svg>
            <span>Importar datos</span>
          </button>

          <button
            type="button"
            role="tab"
            class="datos-tab"
            [class.on]="store.subTabDatos() === 'copias'"
            [attr.aria-selected]="store.subTabDatos() === 'copias'"
            (click)="cambiarSubTab('copias')"
          >
            <svg
              class="datos-tab-ico"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.85"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6l7-3Z" />
              <path d="M9.5 12l1.8 1.8L15 10" />
            </svg>
            <span>Copias y web</span>
          </button>
        </nav>

        <div class="datos-acciones-globales">
          <button
            type="button"
            class="btn-peligro-outline btn-sm"
            (click)="confirmarVaciarCartera()"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.9"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />
            </svg>
            <span>Vaciar cartera</span>
          </button>
        </div>

        <div class="datos-mobile-menu" (click)="$event.stopPropagation()">
          <button
            #btnMenuMovil
            type="button"
            class="btn-icono datos-mobile-menu-btn"
            aria-label="Más opciones"
            aria-haspopup="menu"
            [attr.aria-expanded]="menuMovilAbierto()"
            (click)="alternarMenuMovil()"
          >
            <cap-icon name="more-vertical" [size]="18" />
          </button>

          @if (menuMovilAbierto()) {
            <div class="datos-mobile-menu-panel" role="menu" aria-label="Opciones de Mis datos">
              <button
                type="button"
                class="datos-mobile-menu-item datos-mobile-menu-item--danger"
                role="menuitem"
                (click)="vaciarCarteraDesdeMenuMovil()"
              >
                <cap-icon name="trash" [size]="15" />
                <span>Vaciar cartera</span>
              </button>
            </div>
          }
        </div>
      </div>

      @if (store.subTabDatos() === 'productos') {
        <cap-productos-subtab
          [(gruposExpandidos)]="gruposExpandidos"
          (abrirProducto)="abrirModalProducto($event)"
          (abrirMovimientoParaProducto)="abrirModalMovimiento(undefined, $event)"
          (abrirValoracionParaProducto)="abrirModalValoracion(undefined, $event)"
          (verMovimientos)="verMovimientosDeProducto($event)"
          (verSaldos)="verSaldosDeProducto($event)"
          (abrirPosicionesGrupo)="abrirModalPosicionesGrupo($event.id, $event.nombre)"
          (irAImportarGrupo)="irAImportarGrupo($event)"
        />
      }

      @if (store.subTabDatos() === 'movimientos') {
        @defer (when store.subTabDatos() === 'movimientos') {
          <cap-movimientos-subtab
            [(filtroMovProd)]="filtroMovProd"
            [(filtroMovTipo)]="filtroMovTipo"
            [(filtroMovTexto)]="filtroMovTexto"
            (abrirMovimiento)="abrirModalMovimiento($event)"
            (duplicarMovimiento)="duplicarMovimiento($event)"
          />
        } @placeholder {
          <cap-section-skeleton class="bloque-seccion" variant="table" [minHeight]="320" />
        } @loading (after 50ms; minimum 200ms) {
          <cap-section-skeleton class="bloque-seccion" variant="table" [minHeight]="320" />
        } @error {
          <div class="defer-error-card bloque-seccion" role="alert">
            <span>No se pudo cargar la sección de compras y ventas.</span>
          </div>
        }
      }

      @if (store.subTabDatos() === 'saldos') {
        @defer (when store.subTabDatos() === 'saldos') {
          <cap-saldos-subtab
            [(filtroValProd)]="filtroValProd"
            (abrirValoracion)="abrirModalValoracion($event)"
            (abrirLoteSaldos)="abrirModalLoteSaldos()"
          />
        } @placeholder {
          <cap-section-skeleton class="bloque-seccion" variant="table" [minHeight]="320" />
        } @loading (after 50ms; minimum 200ms) {
          <cap-section-skeleton class="bloque-seccion" variant="table" [minHeight]="320" />
        } @error {
          <div class="defer-error-card bloque-seccion" role="alert">
            <span>No se pudo cargar la sección de saldos y valores.</span>
          </div>
        }
      }

      @if (store.subTabDatos() === 'importar') {
        @defer (when store.subTabDatos() === 'importar') {
          <cap-importar-subtab [productos]="c.productos" [(importarGrupo)]="importarGrupoActivo" />
        } @placeholder {
          <cap-section-skeleton class="bloque-seccion" variant="cards" [minHeight]="320" />
        } @loading (after 50ms; minimum 200ms) {
          <cap-section-skeleton class="bloque-seccion" variant="cards" [minHeight]="320" />
        } @error {
          <div class="defer-error-card bloque-seccion" role="alert">
            <span>No se pudo cargar el importador de datos.</span>
          </div>
        }
      }

      @if (store.subTabDatos() === 'copias') {
        @defer (when store.subTabDatos() === 'copias') {
          <cap-copias-subtab />
        } @placeholder {
          <cap-section-skeleton class="bloque-seccion" variant="table" [minHeight]="320" />
        } @loading (after 50ms; minimum 200ms) {
          <cap-section-skeleton class="bloque-seccion" variant="table" [minHeight]="320" />
        } @error {
          <div class="defer-error-card bloque-seccion" role="alert">
            <span>No se pudo cargar la sección de copias y web.</span>
          </div>
        }
      }

      <!-- MODALES -->
      @defer (when modalProductoAbierto()) {
        <cap-producto-modal
          [abierto]="modalProductoAbierto()"
          [productoEditar]="prodEditando()"
          (cerrar)="modalProductoAbierto.set(false)"
          (creadoYAbrir)="onProductoCreadoYAbrir($event)"
          (carteraCreada)="onCarteraCreada($event)"
        />
      }
      @defer (when modalPosicionesAbierto()) {
        <cap-cartera-posiciones-modal
          [abierto]="modalPosicionesAbierto()"
          [grupoId]="modalPosicionesGrupo()?.id ?? null"
          [grupoNombre]="modalPosicionesGrupo()?.nombre ?? ''"
          (cerrar)="modalPosicionesAbierto.set(false)"
          (irAImportar)="onIrAImportarDesdePosiciones($event)"
        />
      }
      @defer (when modalMovimientoAbierto()) {
        <cap-movimiento-modal
          [abierto]="modalMovimientoAbierto()"
          [movimientoEditar]="movEditando()"
          [movimientoDuplicar]="movDuplicando()"
          [productoPreseleccionado]="movProductoPreseleccionado()"
          (cerrar)="modalMovimientoAbierto.set(false)"
        />
      }
      @defer (when modalValoracionAbierto()) {
        <cap-valoracion-modal
          [abierto]="modalValoracionAbierto()"
          [valoracionEditar]="valEditando()"
          [productoPreseleccionado]="valProductoPreseleccionado()"
          (cerrar)="modalValoracionAbierto.set(false)"
        />
      }
      @defer (when modalLoteSaldosAbierto()) {
        <cap-lote-saldos-modal
          [abierto]="modalLoteSaldosAbierto()"
          (cerrar)="modalLoteSaldosAbierto.set(false)"
        />
      }
    }
  `,
})
export class DatosTabComponent {
  readonly store = inject(PortfolioStoreService);

  // Shared cross-subtab filter & group expansion state
  readonly filtroMovProd = signal<string>('todos');
  readonly filtroMovTipo = signal<FiltroMovTipo>('todos');
  readonly filtroMovTexto = signal<string>('');
  readonly filtroValProd = signal<string>('todos');
  readonly gruposExpandidos = signal<Set<string>>(new Set());

  // Product modal state
  readonly modalProductoAbierto = signal<boolean>(false);
  readonly prodEditando = signal<ProductoCfg | null>(null);

  // Group portfolio positions modal & contextual MyInvestor import banner
  readonly modalPosicionesAbierto = signal<boolean>(false);
  readonly modalPosicionesGrupo = signal<{ id: string; nombre: string } | null>(null);
  readonly importarGrupoActivo = signal<GrupoImportarActivo | null>(null);

  // Movement modal state
  readonly modalMovimientoAbierto = signal<boolean>(false);
  readonly movEditando = signal<MovimientoCfg | null>(null);
  readonly movDuplicando = signal<MovimientoCfg | null>(null);
  readonly movProductoPreseleccionado = signal<string | undefined>(undefined);

  // Balance modal state
  readonly modalValoracionAbierto = signal<boolean>(false);
  readonly valEditando = signal<ValoracionCfg | null>(null);
  readonly valProductoPreseleccionado = signal<string | undefined>(undefined);

  // Batch Balances modal state
  readonly modalLoteSaldosAbierto = signal<boolean>(false);

  // Mobile overflow menu state
  private readonly btnMenuMovil = viewChild<ElementRef<HTMLButtonElement>>('btnMenuMovil');
  readonly menuMovilAbierto = signal<boolean>(false);

  constructor() {
    void this.store.cargarBancosIniciales();
    effect(() => {
      if (this.store.subTabDatos() === 'copias') {
        this.store.cargarCopias();
      }
    });
  }

  cambiarSubTab(sub: 'productos' | 'movimientos' | 'saldos' | 'importar' | 'copias'): void {
    this.store.subTabDatos.set(sub);
  }

  verMovimientosDeProducto(id: string): void {
    this.filtroMovProd.set(id);
    this.filtroMovTipo.set('todos');
    this.filtroMovTexto.set('');
    this.store.subTabDatos.set('movimientos');
  }

  verSaldosDeProducto(id: string): void {
    this.filtroValProd.set(id);
    this.store.subTabDatos.set('saldos');
  }

  onProductoCreadoYAbrir(ev: { id: string; accion: 'movimiento' | 'saldo' }): void {
    if (ev.accion === 'movimiento') {
      this.abrirModalMovimiento(undefined, ev.id);
    } else {
      this.abrirModalValoracion(undefined, ev.id);
    }
  }

  onCarteraCreada(ev: { grupoId: string; grupoNombre: string }): void {
    this.gruposExpandidos.update((prev) => {
      const next = new Set(prev);
      next.add(ev.grupoId);
      return next;
    });
    this.abrirModalPosicionesGrupo(ev.grupoId, ev.grupoNombre);
  }

  abrirModalPosicionesGrupo(id: string, nombre: string): void {
    this.modalPosicionesGrupo.set({ id, nombre });
    this.modalPosicionesAbierto.set(true);
  }

  onIrAImportarDesdePosiciones(grupoId: string): void {
    const prods = (this.store.cartera()?.productos || []).filter(
      (p) => (p.grupoId || '').trim().toLowerCase() === grupoId.trim().toLowerCase(),
    );
    const nombre = prods[0]?.grupoNombre || grupoId;
    const isins = prods
      .map((p) => (p.identificador || p.codigo || '').trim().toUpperCase())
      .filter(Boolean);
    this.importarGrupoActivo.set({ id: grupoId, nombre, isins });
    this.store.subTabDatos.set('importar');
  }

  irAImportarGrupo(grp: GrupoProductosDatos): void {
    const isins = grp.productos
      .map((p) => (p.identificador || p.codigo || '').trim().toUpperCase())
      .filter(Boolean);
    this.importarGrupoActivo.set({ id: grp.grupoId, nombre: grp.grupoNombre, isins });
    this.store.subTabDatos.set('importar');
  }

  abrirModalProducto(p?: ProductoCfg): void {
    this.prodEditando.set(p ?? null);
    this.modalProductoAbierto.set(true);
  }

  abrirModalMovimiento(
    m?: MovimientoCfg,
    productoPreseleccionado?: string,
    duplicar?: MovimientoCfg,
  ): void {
    this.movEditando.set(m ?? null);
    this.movDuplicando.set(duplicar ?? null);
    this.movProductoPreseleccionado.set(productoPreseleccionado);
    this.modalMovimientoAbierto.set(true);
  }

  duplicarMovimiento(m: MovimientoCfg): void {
    this.abrirModalMovimiento(undefined, undefined, m);
  }

  abrirModalValoracion(v?: ValoracionCfg, productoPreseleccionado?: string): void {
    this.valEditando.set(v ?? null);
    this.valProductoPreseleccionado.set(productoPreseleccionado);
    this.modalValoracionAbierto.set(true);
  }

  abrirModalLoteSaldos(): void {
    this.modalLoteSaldosAbierto.set(true);
  }

  alternarMenuMovil(): void {
    this.menuMovilAbierto.update((v) => !v);
  }

  cerrarMenuMovil(): void {
    this.menuMovilAbierto.set(false);
  }

  cerrarMenuMovilConFoco(): void {
    if (!this.menuMovilAbierto()) return;
    this.menuMovilAbierto.set(false);
    this.btnMenuMovil()?.nativeElement.focus();
  }

  vaciarCarteraDesdeMenuMovil(): void {
    this.cerrarMenuMovil();
    this.confirmarVaciarCartera();
  }

  confirmarVaciarCartera(): void {
    this.store.pedirConfirmacion({
      titulo: 'Vaciar toda la cartera',
      mensaje:
        '¿Estás seguro de que quieres vaciar todos los productos, movimientos y saldos? Se creará automáticamente una copia de seguridad en nuestra base de datos por si deseas deshacerlo.',
      textoConfirmar: 'Sí, vaciar cartera',
      peligro: true,
      accion: async () => {
        await this.store.reiniciarCartera();
      },
    });
  }
}
