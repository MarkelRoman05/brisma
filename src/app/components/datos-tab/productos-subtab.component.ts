import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PortfolioStoreService } from '../../services/portfolio-store.service';
import { FormatService } from '../../services/format.service';
import { IconComponent } from '../icon/icon.component';
import { CapTooltipDirective } from '../../directives/tooltip.directive';
import { ProductoCalculado, ProductoCfg } from '../../models/portfolio.model';
import { ProductThemeService } from '../../services/product-theme.service';

export interface GrupoProductosDatos {
  tipo: 'grupo';
  grupoId: string;
  grupoNombre: string;
  entidad: string;
  productos: ProductoCfg[];
  valorTotal: number;
  aportadoTotal: number;
  plusvaliaTotal: number | null;
  rentabilidadTotal: number | null;
  numMovsTotal: number;
  color: string;
}

interface ItemProductoSueltoDatos {
  tipo: 'producto';
  producto: ProductoCfg;
}

type ElementoListaDatos = GrupoProductosDatos | ItemProductoSueltoDatos;

type MenuCardObjetivo =
  | { tipo: 'producto'; clave: string; producto: ProductoCfg }
  | { tipo: 'grupo'; clave: string; grupo: GrupoProductosDatos };

interface MenuCardActivo {
  objetivo: MenuCardObjetivo;
  top: number;
  bottom: number;
  right: number;
  arriba: boolean;
}

@Component({
  selector: 'cap-productos-subtab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, FormsModule, RouterLink, IconComponent, CapTooltipDirective],
  host: {
    '(document:click)': 'cerrarMenuCard()',
    '(document:keydown.escape)': 'cerrarMenuCardConFoco()',
    '(window:scroll)': 'cerrarMenuCard()',
    '(window:resize)': 'cerrarMenuCard()',
  },
  template: `
    @if (store.cartera(); as c) {
      <section class="panel-card bloque-seccion datos-productos-card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Productos, cuentas, inmuebles y deudas</h2>
            <p class="card-sub datos-card-sub">
              Configura cada activo de tu patrimonio. Los fondos, ETFs, acciones y cripto actualizan
              su cotización automáticamente.
            </p>
          </div>
          <div class="header-btns">
            @if (!store.esPro()) {
              <span class="usage-pill" [class.usage-pill--limit]="c.productos.length >= 8">
                {{ c.productos.length }} / 8 productos
              </span>
            }
            <button
              type="button"
              class="btn-primario datos-add-prod-inline"
              (click)="onIntentarAnadirProducto(c.productos.length)"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.2"
                stroke-linecap="round"
                aria-hidden="true"
              >
                <path d="M12 5v14M5 12h14" />
              </svg>
              <span>Añadir producto</span>
            </button>
          </div>
        </div>

        @if (!store.esPro() && c.productos.length >= 8) {
          <div class="banner-trial" role="note" style="margin-bottom: 1rem">
            <span class="banner-trial-txt">
              <cap-icon name="lock" [size]="15" />
              <span>
                Has alcanzado el límite de 8 productos del plan Gratis. Puedes seguir editando los
                existentes o pasar a Capitalia Pro para productos ilimitados.
              </span>
            </span>
            <a
              [routerLink]="['/planes']"
              [queryParams]="{ feature: 'max_productos' }"
              class="btn-primario btn-sm"
              style="text-decoration: none"
            >
              Ver planes
            </a>
          </div>
        }

        @if (c.productos.length) {
          <div class="datos-kpi-strip">
            <div class="datos-kpi">
              <span>Total activos</span>
              <strong class="mono">{{ productosStats().total }}</strong>
            </div>
            <div class="datos-kpi">
              <span>Cotización automática</span>
              <strong class="mono">{{ productosStats().cotizados }}</strong>
            </div>
            <div class="datos-kpi">
              <span>Saldos manuales</span>
              <strong class="mono">{{ productosStats().manuales }}</strong>
            </div>
            <div class="datos-kpi">
              <span>Valor neto actual</span>
              <strong class="mono valor-privado">{{
                fmt.eur(productosStats().valorTotal, 2)
              }}</strong>
            </div>
          </div>

          <div class="datos-toolbar">
            <button
              type="button"
              class="btn-primario datos-add-prod-mobile"
              (click)="onIntentarAnadirProducto(c.productos.length)"
            >
              <cap-icon name="plus" [size]="16" />
              <span>Añadir producto</span>
            </button>

            <div class="datos-search-wrap">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                type="text"
                [ngModel]="filtroProdTexto()"
                (ngModelChange)="filtroProdTexto.set($event)"
                placeholder="Buscar por nombre, ISIN, banco o clase…"
                aria-label="Filtrar productos"
              />
              @if (filtroProdTexto()) {
                <button
                  type="button"
                  class="pm-search-clear"
                  (click)="filtroProdTexto.set('')"
                  aria-label="Limpiar filtro"
                >
                  <cap-icon name="close" [size]="13" />
                </button>
              }
            </div>

            <div class="seg-group" role="group" aria-label="Filtrar por tipo de seguimiento">
              <button
                type="button"
                class="seg-btn"
                [class.on]="filtroProdModo() === 'todos'"
                (click)="filtroProdModo.set('todos')"
              >
                Todos ({{ productosStats().total }})
              </button>
              <button
                type="button"
                class="seg-btn"
                [class.on]="filtroProdModo() === 'cotizado'"
                (click)="filtroProdModo.set('cotizado')"
              >
                Cotizados ({{ productosStats().cotizados }})
              </button>
              <button
                type="button"
                class="seg-btn"
                [class.on]="filtroProdModo() === 'manual'"
                (click)="filtroProdModo.set('manual')"
              >
                Manuales ({{ productosStats().manuales }})
              </button>
            </div>
          </div>
        }

        <div class="datos-prod-list">
          <ng-template #filaProdTpl let-p let-grupoTotal="grupoTotal" let-enGrupo="enGrupo">
            @let calc = infoCalculadaProducto(p.id);
            @let logo = logoEntidad(p.entidad);
            <article
              class="datos-prod-row themed-product"
              [style.--p-accent]="colorProducto(p.id)"
              [class.datos-group-child]="enGrupo"
            >
              <div class="datos-prod-main">
                <div class="datos-prod-title-line">
                  <span class="dot" [style.background]="colorProducto(p.id)"></span>
                  <strong class="datos-prod-name">{{ p.nombre }}</strong>
                  <span [class]="'pm-type-badge pm-type-' + (p.tipo || 'otro')">
                    {{ etiquetaTipo(p.tipo) }}
                  </span>
                  @if (p.pesoObjetivo !== null && p.pesoObjetivo !== undefined) {
                    <span class="tag pm-tag-isin mono">
                      Obj. {{ fmt.num(p.pesoObjetivo, 1) }}%
                    </span>
                  }
                  @if (enGrupo && grupoTotal > 0) {
                    <span class="tag pos mono">
                      Real {{ fmt.pct(valorActualProducto(p.id) / grupoTotal, 1) }}
                    </span>
                  }
                  @if (p.largoPlazo) {
                    <span class="tag tag-lp">LP</span>
                  }
                </div>

                <div class="datos-prod-meta">
                  @if (!enGrupo && p.entidad) {
                    <span class="datos-prod-bank">
                      @if (logo) {
                        <img
                          [src]="logo"
                          [alt]="p.entidad"
                          loading="lazy"
                          (error)="marcarLogoFallido(logo)"
                        />
                      }
                      <span>{{ p.entidad }}</span>
                    </span>
                  }
                  <span class="datos-meta-inline">
                    @if (p.identificador || p.codigo) {
                      <span class="datos-meta-item mono">{{ p.identificador || p.codigo }}</span>
                    }
                    <span class="datos-meta-item">{{ p.fuente }}</span>
                    @if (p.clase) {
                      <span class="datos-meta-item">{{ p.clase }}</span>
                    }
                    @if (p.ter !== null && p.ter !== undefined && p.ter > 0) {
                      <span class="datos-meta-item">TER {{ fmt.pct(p.ter, 2) }}</span>
                    }
                  </span>
                </div>
              </div>

              <div class="datos-prod-metrics">
                <div class="datos-prod-val-block">
                  <strong class="datos-prod-val mono valor-privado">
                    {{ fmt.eur(valorActualProducto(p.id), 2) }}
                  </strong>
                  @if (
                    esProductoCotizado(p) &&
                    calc?.plusvalia !== null &&
                    calc?.plusvalia !== undefined
                  ) {
                    <span
                      class="datos-prod-pnl mono valor-privado"
                      [class.pos]="(calc!.plusvalia ?? 0) >= 0"
                      [class.neg]="(calc!.plusvalia ?? 0) < 0"
                    >
                      {{ fmt.eurSigno(calc!.plusvalia, 0) }}
                      @if (calc!.rentabilidad !== null && calc!.rentabilidad !== undefined) {
                        ({{ fmt.pctSigno(calc!.rentabilidad, 1) }})
                      }
                    </span>
                  } @else {
                    <span class="datos-prod-subcount">
                      {{
                        esProductoCotizado(p)
                          ? numMovimientos(p.id) + ' operac.'
                          : numValoraciones(p.id) + ' saldos'
                      }}
                    </span>
                  }
                </div>

                <div class="datos-prod-actions">
                  @if (esProductoCotizado(p)) {
                    <button
                      type="button"
                      class="datos-act-btn datos-act-primary"
                      (click)="abrirMovimientoParaProducto.emit(p.id)"
                      capTooltip="Anotar compra, venta o dividendo"
                    >
                      <cap-icon name="plus" [size]="14" />
                      <span class="datos-act-label">Compra</span>
                    </button>
                    <button
                      type="button"
                      class="datos-act-btn datos-act-secondary"
                      (click)="verMovimientos.emit(p.id)"
                      capTooltip="Ver operaciones de este producto"
                    >
                      <cap-icon name="list" [size]="14" />
                      <span class="datos-act-label">Movimientos</span>
                      <span class="datos-act-count mono">{{ numMovimientos(p.id) }}</span>
                    </button>
                  } @else {
                    <button
                      type="button"
                      class="datos-act-btn datos-act-primary"
                      (click)="abrirValoracionParaProducto.emit(p.id)"
                      capTooltip="Anotar saldo o valoración"
                    >
                      <cap-icon name="plus" [size]="14" />
                      <span class="datos-act-label">Saldo</span>
                    </button>
                    <button
                      type="button"
                      class="datos-act-btn datos-act-secondary"
                      (click)="verSaldos.emit(p.id)"
                      capTooltip="Ver saldos de este producto"
                    >
                      <cap-icon name="list" [size]="14" />
                      <span class="datos-act-label">Saldos</span>
                      <span class="datos-act-count mono">{{ numValoraciones(p.id) }}</span>
                    </button>
                  }
                  <button
                    type="button"
                    class="datos-act-menu-btn"
                    aria-haspopup="menu"
                    [attr.aria-expanded]="esMenuCardAbierto('prod:' + p.id)"
                    [attr.aria-label]="'Más acciones para ' + p.nombre"
                    capTooltip="Editar o eliminar"
                    (click)="alternarMenuProducto($event, p)"
                    (keydown.arrowdown)="abrirMenuProductoDesdeTeclado($event, p)"
                  >
                    <cap-icon name="more-vertical" [size]="16" />
                  </button>
                </div>
              </div>
            </article>
          </ng-template>

          @for (
            el of elementosProductos();
            track el.tipo === 'grupo' ? 'grp-' + el.grupoId : el.producto.id
          ) {
            @if (el.tipo === 'grupo') {
              <article class="datos-group-card themed-product" [style.--p-accent]="el.color">
                <div class="datos-group-head">
                  <button
                    type="button"
                    class="datos-group-toggle"
                    [attr.aria-expanded]="esGrupoExpandido(el.grupoId)"
                    (click)="alternarGrupoDatos(el.grupoId)"
                  >
                    <cap-icon
                      [name]="esGrupoExpandido(el.grupoId) ? 'chevron-down' : 'chevron-right'"
                      [size]="16"
                    />
                    <div class="datos-prod-main">
                      <div class="datos-prod-title-line">
                        <span class="dot" [style.background]="el.color"></span>
                        <strong class="datos-prod-name">{{ el.grupoNombre }}</strong>
                        <span class="pm-type-badge pm-type-cartera">
                          Cartera · {{ el.productos.length }} productos
                        </span>
                      </div>
                      <div class="datos-prod-meta">
                        @if (el.entidad) {
                          @let logoGrp = logoEntidad(el.entidad);
                          <span class="datos-prod-bank">
                            @if (logoGrp) {
                              <img
                                [src]="logoGrp"
                                [alt]="el.entidad"
                                loading="lazy"
                                (error)="marcarLogoFallido(logoGrp)"
                              />
                            }
                            <span>{{ el.entidad }}</span>
                          </span>
                        }
                        <span class="datos-meta-inline">
                          <span class="datos-meta-item">{{ el.numMovsTotal }} operac.</span>
                        </span>
                      </div>
                    </div>
                  </button>

                  <div class="datos-prod-metrics">
                    <div class="datos-prod-val-block">
                      <strong class="datos-prod-val mono valor-privado">
                        {{ fmt.eur(el.valorTotal, 2) }}
                      </strong>
                      @if (el.plusvaliaTotal !== null && el.aportadoTotal > 0) {
                        <span
                          class="datos-prod-pnl mono valor-privado"
                          [class.pos]="el.plusvaliaTotal >= 0"
                          [class.neg]="el.plusvaliaTotal < 0"
                        >
                          {{ fmt.eurSigno(el.plusvaliaTotal, 0) }}
                          @if (el.rentabilidadTotal !== null) {
                            ({{ fmt.pctSigno(el.rentabilidadTotal, 1) }})
                          }
                        </span>
                      } @else {
                        <span class="datos-prod-subcount">
                          {{ el.valorTotal > 0 ? 'Con posiciones' : 'Sin importes aún' }}
                        </span>
                      }
                    </div>

                    <div class="datos-prod-actions">
                      <button
                        type="button"
                        class="datos-act-btn datos-act-primary"
                        (click)="
                          abrirPosicionesGrupo.emit({ id: el.grupoId, nombre: el.grupoNombre })
                        "
                        capTooltip="Indicar exactamente cuánto tienes en cada producto"
                      >
                        <cap-icon name="plus" [size]="14" />
                        <span class="datos-act-label">Importes</span>
                      </button>
                      <button
                        type="button"
                        class="datos-act-btn datos-act-secondary"
                        (click)="irAImportarGrupo.emit(el)"
                        capTooltip="Importar extractos CSV/Excel de MyInvestor"
                      >
                        <cap-icon name="upload" [size]="14" />
                        <span class="datos-act-label">Importar</span>
                      </button>
                      <button
                        type="button"
                        class="datos-act-menu-btn"
                        aria-haspopup="menu"
                        [attr.aria-expanded]="esMenuCardAbierto('grp:' + el.grupoId)"
                        [attr.aria-label]="'Más acciones para ' + el.grupoNombre"
                        capTooltip="Más acciones"
                        (click)="alternarMenuGrupo($event, el)"
                        (keydown.arrowdown)="abrirMenuGrupoDesdeTeclado($event, el)"
                      >
                        <cap-icon name="more-vertical" [size]="16" />
                      </button>
                    </div>
                  </div>
                </div>

                @if (esGrupoExpandido(el.grupoId)) {
                  <div class="datos-group-body">
                    @for (p of el.productos; track p.id) {
                      <ng-container
                        [ngTemplateOutlet]="filaProdTpl"
                        [ngTemplateOutletContext]="{
                          $implicit: p,
                          grupoTotal: el.valorTotal,
                          enGrupo: true,
                        }"
                      />
                    }
                  </div>
                }
              </article>
            } @else {
              <ng-container
                [ngTemplateOutlet]="filaProdTpl"
                [ngTemplateOutletContext]="{
                  $implicit: el.producto,
                  grupoTotal: 0,
                  enGrupo: false,
                }"
              />
            }
          } @empty {
            <div class="datos-empty-box">
              @if (!c.productos.length) {
                <p>
                  Aún no has añadido ningún producto. Pulsa «Añadir producto» para configurar tu
                  primer activo, cuenta o inmueble.
                </p>
                <button type="button" class="btn-primario" (click)="abrirProducto.emit(undefined)">
                  <cap-icon name="plus" [size]="15" />
                  <span>Añadir mi primer producto</span>
                </button>
              } @else {
                <p>No hay productos que coincidan con el filtro aplicado.</p>
                <button
                  type="button"
                  class="btn-secundario btn-sm"
                  (click)="filtroProdTexto.set(''); filtroProdModo.set('todos')"
                >
                  Restablecer filtros
                </button>
              }
            </div>
          }
        </div>
      </section>

      @if (menuCardActivo(); as menu) {
        <div
          #panelMenuCard
          class="datos-card-menu-panel"
          role="menu"
          [attr.aria-label]="
            menu.objetivo.tipo === 'producto'
              ? 'Acciones de ' + menu.objetivo.producto.nombre
              : 'Acciones de ' + menu.objetivo.grupo.grupoNombre
          "
          [style.top.px]="menu.arriba ? null : menu.top"
          [style.bottom.px]="menu.arriba ? menu.bottom : null"
          [style.right.px]="menu.right"
          (click)="$event.stopPropagation()"
          (keydown)="onMenuCardKeydown($event)"
        >
          @if (menu.objetivo.tipo === 'producto') {
            <button
              type="button"
              class="datos-card-menu-item"
              role="menuitem"
              (click)="editarDesdeMenuCard(menu.objetivo.producto)"
            >
              <cap-icon name="edit" [size]="15" />
              <span>Editar producto</span>
            </button>
            <hr class="datos-card-menu-sep" aria-hidden="true" />
            <button
              type="button"
              class="datos-card-menu-item datos-card-menu-item--danger"
              role="menuitem"
              (click)="borrarProductoDesdeMenuCard(menu.objetivo.producto)"
            >
              <cap-icon name="trash" [size]="15" />
              <span>Eliminar producto</span>
            </button>
          } @else {
            <button
              type="button"
              class="datos-card-menu-item datos-card-menu-item--danger"
              role="menuitem"
              (click)="borrarGrupoDesdeMenuCard(menu.objetivo.grupo)"
            >
              <cap-icon name="trash" [size]="15" />
              <span>Eliminar cartera</span>
            </button>
          }
        </div>
      }

      <button
        type="button"
        class="datos-fab"
        aria-label="Añadir producto"
        (click)="onIntentarAnadirProducto(c.productos.length)"
      >
        <cap-icon name="plus" [size]="20" />
        <span class="datos-fab-label">Añadir producto</span>
      </button>
    }
  `,
})
export class ProductosSubtabComponent {
  readonly store = inject(PortfolioStoreService);
  readonly fmt = inject(FormatService);
  private readonly prodTheme = inject(ProductThemeService);

  readonly gruposExpandidos = model<Set<string>>(new Set());

  readonly abrirProducto = output<ProductoCfg | undefined>();
  readonly abrirMovimientoParaProducto = output<string>();
  readonly abrirValoracionParaProducto = output<string>();
  readonly verMovimientos = output<string>();
  readonly verSaldos = output<string>();
  readonly abrirPosicionesGrupo = output<{ id: string; nombre: string }>();
  readonly irAImportarGrupo = output<GrupoProductosDatos>();

  readonly filtroProdTexto = signal<string>('');
  readonly filtroProdModo = signal<'todos' | 'cotizado' | 'manual'>('todos');
  readonly logosFallidos = signal<Set<string>>(new Set());
  readonly menuCardActivo = signal<MenuCardActivo | null>(null);
  private ultimoBtnMenuCard: HTMLButtonElement | null = null;
  private readonly panelMenuCard = viewChild<ElementRef<HTMLDivElement>>('panelMenuCard');

  private readonly mapaLogosBancos = computed<Map<string, string>>(() => {
    const m = new Map<string, string>();
    for (const b of [...this.store.bancosCatalogo(), ...this.store.bancosRecientes()]) {
      if (b.nombre && b.logo && !m.has(b.nombre.toLowerCase())) {
        m.set(b.nombre.toLowerCase(), b.logo);
      }
    }
    return m;
  });

  readonly productosStats = computed(() => {
    const prods = this.store.cartera()?.productos || [];
    let cotizados = 0;
    let manuales = 0;
    let valorTotal = 0;
    for (const p of prods) {
      if (this.esProductoCotizado(p)) cotizados++;
      else manuales++;
      valorTotal += this.valorActualProducto(p.id);
    }
    return { total: prods.length, cotizados, manuales, valorTotal };
  });

  readonly productosFiltrados = computed<ProductoCfg[]>(() => {
    const prods = this.store.cartera()?.productos || [];
    const modo = this.filtroProdModo();
    const q = this.filtroProdTexto().trim().toLowerCase();
    return prods.filter((p) => {
      const esCot = this.esProductoCotizado(p);
      if (modo === 'cotizado' && !esCot) return false;
      if (modo === 'manual' && esCot) return false;
      if (!q) return true;
      const texto = [
        p.nombre,
        p.corto,
        p.identificador,
        p.codigo,
        p.entidad,
        p.clase,
        p.gestora,
        p.grupoNombre,
        this.etiquetaTipo(p.tipo),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return texto.includes(q);
    });
  });

  readonly elementosProductos = computed<ElementoListaDatos[]>(() => {
    const filtrados = this.productosFiltrados();
    const grupos = new Map<string, ProductoCfg[]>();
    const orden: ({ tipo: 'grupo'; gid: string } | { tipo: 'producto'; p: ProductoCfg })[] = [];

    for (const p of filtrados) {
      const gid = (p.grupoId || '').trim().toLowerCase();
      if (!gid) {
        orden.push({ tipo: 'producto', p });
        continue;
      }
      if (!grupos.has(gid)) {
        grupos.set(gid, []);
        orden.push({ tipo: 'grupo', gid });
      }
      grupos.get(gid)!.push(p);
    }

    return orden.map((entry) => {
      if (entry.tipo === 'producto') {
        return { tipo: 'producto', producto: entry.p };
      }
      const miembros = grupos
        .get(entry.gid)!
        .slice()
        .sort((a, b) => (b.pesoObjetivo ?? -1) - (a.pesoObjetivo ?? -1));
      const primero = miembros[0];
      let valorTotal = 0;
      let aportadoTotal = 0;
      let plusvaliaSum = 0;
      let hayPlusvalia = false;
      let numMovsTotal = 0;

      for (const m of miembros) {
        const calc = this.infoCalculadaProducto(m.id);
        valorTotal += calc ? this.store.valorProductoConVivo(calc) : 0;
        if (calc?.aportado !== null && calc?.aportado !== undefined) {
          aportadoTotal += calc.aportado;
        }
        if (calc?.plusvalia !== null && calc?.plusvalia !== undefined) {
          plusvaliaSum += calc.plusvalia + this.store.ajusteVivoProducto(calc);
          hayPlusvalia = true;
        }
        numMovsTotal += this.numMovimientos(m.id);
      }

      const rentabilidadTotal =
        hayPlusvalia && aportadoTotal > 0 ? plusvaliaSum / aportadoTotal : null;

      return {
        tipo: 'grupo',
        grupoId: entry.gid,
        grupoNombre: primero.grupoNombre || entry.gid,
        entidad: primero.entidad || '',
        productos: miembros,
        valorTotal,
        aportadoTotal,
        plusvaliaTotal: hayPlusvalia ? plusvaliaSum : null,
        rentabilidadTotal,
        numMovsTotal,
        color: this.colorProducto(primero.id),
      };
    });
  });

  etiquetaTipo(clave: string): string {
    const mapa = this.store.tipos();
    return mapa[clave]?.[0] || clave;
  }

  esTipoInversion(tipo: string): boolean {
    return ['fondo', 'etf', 'accion', 'cripto', 'commodity', 'pension'].includes(tipo);
  }

  esProductoCotizado(p: ProductoCfg): boolean {
    return this.esTipoInversion(p.tipo) && p.fuente !== 'manual';
  }

  logoEntidad(entidad?: string): string | null {
    const clave = (entidad || '').trim().toLowerCase();
    if (!clave) return null;
    const url = this.mapaLogosBancos().get(clave);
    if (!url || this.logosFallidos().has(url)) return null;
    return url;
  }

  marcarLogoFallido(url: string): void {
    this.logosFallidos.update((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  }

  infoCalculadaProducto(id: string): ProductoCalculado | undefined {
    return this.store.todosComponentes().find((c) => c.id === id);
  }

  valorActualProducto(id: string): number {
    const comp = this.infoCalculadaProducto(id);
    return comp ? comp.valor : 0;
  }

  numMovimientos(id: string): number {
    return (this.store.cartera()?.movimientos || []).filter((m) => m.producto === id).length;
  }

  numValoraciones(id: string): number {
    return (this.store.cartera()?.valoraciones || []).filter((v) => v.producto === id).length;
  }

  colorProducto(id: string): string {
    const oscuro = this.store.tema() === 'oscuro';
    const calc = this.infoCalculadaProducto(id);
    if (calc) return this.prodTheme.colorDeProducto(calc, oscuro);
    const cfg = (this.store.cartera()?.productos || []).find((p) => p.id === id);
    return this.prodTheme.colorDeProducto(cfg, oscuro);
  }

  esGrupoExpandido(grupoId: string): boolean {
    return this.gruposExpandidos().has(grupoId);
  }

  alternarGrupoDatos(grupoId: string): void {
    this.gruposExpandidos.update((prev) => {
      const next = new Set(prev);
      if (next.has(grupoId)) next.delete(grupoId);
      else next.add(grupoId);
      return next;
    });
  }

  onIntentarAnadirProducto(totalActual: number): void {
    if (!this.store.esPro() && totalActual >= 8) {
      this.store.notificarError(
        'Has alcanzado el límite de 8 productos del plan Gratis. Pasa a Capitalia Pro para productos ilimitados.',
        { feature: 'max_productos' },
      );
      return;
    }
    this.abrirProducto.emit(undefined);
  }

  esMenuCardAbierto(clave: string): boolean {
    return this.menuCardActivo()?.objetivo.clave === clave;
  }

  alternarMenuProducto(ev: MouseEvent, producto: ProductoCfg): void {
    this.abrirOAlternarMenu(
      ev,
      { tipo: 'producto', clave: `prod:${producto.id}`, producto },
      ev.detail === 0,
    );
  }

  abrirMenuProductoDesdeTeclado(ev: Event, producto: ProductoCfg): void {
    ev.preventDefault();
    const clave = `prod:${producto.id}`;
    if (this.esMenuCardAbierto(clave)) {
      this.enfocarItemMenuCard(0);
      return;
    }
    this.abrirOAlternarMenu(ev, { tipo: 'producto', clave, producto }, true);
  }

  alternarMenuGrupo(ev: MouseEvent, grupo: GrupoProductosDatos): void {
    this.abrirOAlternarMenu(
      ev,
      { tipo: 'grupo', clave: `grp:${grupo.grupoId}`, grupo },
      ev.detail === 0,
    );
  }

  abrirMenuGrupoDesdeTeclado(ev: Event, grupo: GrupoProductosDatos): void {
    ev.preventDefault();
    const clave = `grp:${grupo.grupoId}`;
    if (this.esMenuCardAbierto(clave)) {
      this.enfocarItemMenuCard(0);
      return;
    }
    this.abrirOAlternarMenu(ev, { tipo: 'grupo', clave, grupo }, true);
  }

  private abrirOAlternarMenu(
    ev: Event,
    objetivo: MenuCardObjetivo,
    enfocarPrimero: boolean,
  ): void {
    ev.stopPropagation();
    if (!enfocarPrimero && this.esMenuCardAbierto(objetivo.clave)) {
      this.cerrarMenuCard();
      return;
    }
    const btn = ev.currentTarget as HTMLButtonElement | null;
    const rect = btn?.getBoundingClientRect();
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
    const margenInferior = vw <= 900 ? 76 : 12;
    const menuAlturaAprox = objetivo.tipo === 'producto' ? 112 : 64;
    const espacioAbajo = rect ? vh - margenInferior - rect.bottom : menuAlturaAprox;
    const arriba = rect ? espacioAbajo < menuAlturaAprox && rect.top > menuAlturaAprox : false;
    const top = rect ? Math.min(vh - menuAlturaAprox, rect.bottom + 6) : 0;
    const bottom = rect ? Math.max(margenInferior, vh - rect.top + 6) : margenInferior;
    const right = rect ? Math.max(12, vw - rect.right) : 12;
    this.ultimoBtnMenuCard = btn;
    this.menuCardActivo.set({ objetivo, top, bottom, right, arriba });
    if (enfocarPrimero) {
      queueMicrotask(() => this.enfocarItemMenuCard(0));
    }
  }

  private enfocarItemMenuCard(indice: number): void {
    const panel = this.panelMenuCard()?.nativeElement;
    if (!panel) return;
    const items = Array.from(panel.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]'));
    if (!items.length) return;
    const target = items[((indice % items.length) + items.length) % items.length];
    target.focus();
  }

  onMenuCardKeydown(ev: KeyboardEvent): void {
    if (ev.key === 'Tab') {
      this.cerrarMenuCard();
      return;
    }
    const panel = this.panelMenuCard()?.nativeElement;
    if (!panel) return;
    const items = Array.from(panel.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]'));
    if (!items.length) return;
    const idx = items.indexOf(document.activeElement as HTMLButtonElement);
    if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      this.enfocarItemMenuCard(idx + 1);
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      this.enfocarItemMenuCard(idx < 0 ? items.length - 1 : idx - 1);
    } else if (ev.key === 'Home') {
      ev.preventDefault();
      this.enfocarItemMenuCard(0);
    } else if (ev.key === 'End') {
      ev.preventDefault();
      this.enfocarItemMenuCard(items.length - 1);
    }
  }

  cerrarMenuCard(): void {
    this.menuCardActivo.set(null);
    this.ultimoBtnMenuCard = null;
  }

  cerrarMenuCardConFoco(): void {
    if (!this.menuCardActivo()) return;
    const btn = this.ultimoBtnMenuCard;
    this.cerrarMenuCard();
    btn?.focus();
  }

  editarDesdeMenuCard(p: ProductoCfg): void {
    this.cerrarMenuCard();
    this.abrirProducto.emit(p);
  }

  borrarProductoDesdeMenuCard(p: ProductoCfg): void {
    this.cerrarMenuCard();
    this.confirmarBorrarProducto(p);
  }

  borrarGrupoDesdeMenuCard(grp: GrupoProductosDatos): void {
    this.cerrarMenuCard();
    this.confirmarBorrarGrupo(grp);
  }

  confirmarBorrarProducto(p: ProductoCfg): void {
    this.store.pedirConfirmacion({
      titulo: 'Eliminar producto',
      mensaje: `¿Seguro que quieres eliminar «${p.nombre}» y todas sus compras y saldos asociados? Se guardará una copia automática antes de borrar.`,
      textoConfirmar: 'Sí, eliminar producto',
      peligro: true,
      accion: async () => {
        await this.store.borrarProducto(p.id);
      },
    });
  }

  confirmarBorrarGrupo(grp: GrupoProductosDatos): void {
    this.store.pedirConfirmacion({
      titulo: 'Eliminar cartera agrupada',
      mensaje: `¿Seguro que quieres eliminar «${grp.grupoNombre}» junto con sus ${grp.productos.length} productos y todas sus operaciones? Se guardará una copia automática antes de borrar.`,
      textoConfirmar: 'Sí, eliminar cartera',
      peligro: true,
      accion: async () => {
        await this.store.borrarGrupoProductos(grp.grupoId, grp.grupoNombre);
      },
    });
  }
}
