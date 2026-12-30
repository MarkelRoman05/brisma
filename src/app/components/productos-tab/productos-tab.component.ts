import {
  LoadErrorCardComponent,
  SectionSkeletonComponent,
  TabSkeletonComponent,
} from '../skeleton/skeleton.component';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PortfolioStoreService } from '../../services/portfolio-store.service';
import { FormatService } from '../../services/format.service';
import { ChartRenderFn, ChartService } from '../../services/chart.service';
import { SvgChartComponent } from '../svg-chart/svg-chart.component';
import { IconComponent } from '../icon/icon.component';
import { EspecializadosDatos, ProductoCalculado } from '../../models/portfolio.model';
import { ProductThemeService } from '../../services/product-theme.service';
import { EspecializadosPanelComponent } from './especializados-panel.component';
import { ProGateComponent } from '../shared/pro-gate.component';
import {
  calcularRebalanceoAportacion,
  RebalanceoResultado,
} from '../../services/portfolio-metrics.util';

interface SelectorGrupoProductos {
  esGrupo: true;
  grupoId: string;
  nombre: string;
  entidad?: string;
  color: string;
  colorPar: [string, string];
  miembros: ProductoCalculado[];
  valor: number;
  aportado: number | null;
  plusvalia: number | null;
  rentabilidad: number | null;
}

interface SelectorItemProducto {
  esGrupo: false;
  comp: ProductoCalculado;
}

type SelectorElementoProductos = SelectorGrupoProductos | SelectorItemProducto;

@Component({
  selector: 'cap-productos-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TabSkeletonComponent,
    SectionSkeletonComponent,
    LoadErrorCardComponent,
    FormsModule,
    NgTemplateOutlet,
    SvgChartComponent,
    IconComponent,
    RouterLink,
    EspecializadosPanelComponent,
    ProGateComponent,
  ],
  template: `
    @if (store.cargandoDatos()) {
      <cap-tab-skeleton variant="productos" />
    } @else if (store.errorCargaInicial(); as err) {
      <cap-load-error-card [mensaje]="err" (reintentar)="store.reintentarCargaInicial()" />
    } @else if (!store.datos()) {
      <cap-tab-skeleton variant="productos" />
    } @else if (store.datos(); as d) {
      @if (!d.productos?.length && !hayEspecializados(d.especializados)) {
        <section class="panel-card vacio-bloque">
          <h2>No hay fondos, ETFs ni acciones con seguimiento de compras</h2>
          <p>Ve a la pestaña «Mis datos» para añadir tus primeros productos de inversión.</p>
          <a routerLink="/datos" class="btn-primario" (click)="store.tabActiva.set('datos')">
            Ir a Mis datos
          </a>
        </section>
      }
      @if (d.productos?.length && hayEspecializados(d.especializados)) {
        <div class="prod-vista-switch bloque-seccion">
          <div class="seg-group" role="tablist" aria-label="Vista de productos">
            <button
              type="button"
              role="tab"
              class="seg-btn"
              [class.on]="vistaProductos() === 'posiciones'"
              [attr.aria-selected]="vistaProductos() === 'posiciones'"
              (click)="vistaProductos.set('posiciones')"
            >
              Posiciones ({{ d.productos.length }})
            </button>
            <button
              type="button"
              role="tab"
              class="seg-btn"
              [class.on]="vistaProductos() === 'especializados'"
              [attr.aria-selected]="vistaProductos() === 'especializados'"
              (click)="vistaProductos.set('especializados')"
            >
              Renta fija, Pensiones e Hipoteca
              @if (numProximosVencimientos(d.especializados) > 0) {
                <span class="prod-vista-badge mono">{{ numProximosVencimientos(d.especializados) }}</span>
              }
            </button>
          </div>
        </div>
      }
      @if (d.productos?.length && (vistaProductos() === 'posiciones' || !hayEspecializados(d.especializados))) {
        <div class="prod-master-detail">
          <!-- COLUMNA IZQUIERDA: SIDEBAR DE POSICIONES (MASTER) -->
          <div class="prod-nav-col">
            <button
              type="button"
              class="prod-mobile-trigger themed-product"
              [style.--p-accent]="resumenActivoMovil().color"
              [attr.aria-expanded]="selectorMovilAbierto()"
              (click)="selectorMovilAbierto.set(!selectorMovilAbierto())"
            >
              <span class="prod-mobile-trigger-left">
                <span class="dot" [style.background]="resumenActivoMovil().color"></span>
                <span class="prod-mobile-trigger-name">{{ resumenActivoMovil().nombre }}</span>
                @if (logoEntidad(resumenActivoMovil().entidad); as logoMovil) {
                  <img
                    class="prod-nav-bank-logo"
                    [src]="logoMovil"
                    [title]="resumenActivoMovil().entidad || ''"
                    width="16"
                    height="16"
                    decoding="async"
                    alt=""
                    (error)="marcarLogoFallido(logoMovil)"
                  />
                }
                <span class="prod-mobile-trigger-val mono valor-privado">
                  {{ fmt.eurCompacto(resumenActivoMovil().valor) }}
                </span>
              </span>
              <span class="prod-mobile-trigger-right">
                @if (
                  resumenActivoMovil().rentabilidad !== null &&
                  resumenActivoMovil().rentabilidad !== undefined
                ) {
                  <span
                    class="prod-nav-rent mono"
                    [class.pos]="fmt.claseSigno(resumenActivoMovil().rentabilidad) === 'pos'"
                    [class.neg]="fmt.claseSigno(resumenActivoMovil().rentabilidad) === 'neg'"
                  >
                    {{ fmt.pctSigno(resumenActivoMovil().rentabilidad, 1) }}
                  </span>
                }
                <cap-icon class="prod-mobile-caret" name="chevron-down" [size]="15" />
              </span>
            </button>

            <aside
              class="prod-sidebar"
              [class.abierto-movil]="selectorMovilAbierto()"
              aria-label="Posiciones de inversión"
            >
              <div class="prod-sidebar-head">
                <span>Posiciones</span>
                <span class="prod-sidebar-count mono">{{ productosConColor().length }}</span>
              </div>

              @if (productosConColor().length > 6) {
                <div class="prod-sidebar-search">
                  <input
                    type="text"
                    [ngModel]="filtroSidebar()"
                    (ngModelChange)="filtroSidebar.set($event)"
                    placeholder="Buscar posición…"
                    aria-label="Buscar posición"
                  />
                  @if (filtroSidebar()) {
                    <button
                      type="button"
                      class="prod-sidebar-clear"
                      (click)="filtroSidebar.set('')"
                      aria-label="Limpiar búsqueda"
                    >
                      <cap-icon name="close" [size]="12" />
                    </button>
                  }
                </div>
              }

              <div class="prod-sidebar-list" role="tablist" aria-label="Productos y carteras">
                @for (
                  el of elementosFiltrados();
                  track el.esGrupo ? 'grp-' + el.grupoId : el.comp.id
                ) {
                  @if (el.esGrupo) {
                    @let activoGrpResumen =
                      grupoActivo()?.grupoId === el.grupoId && !productoActivo();
                    <div class="prod-nav-group-wrap">
                      <button
                        type="button"
                        role="tab"
                        class="prod-nav-item"
                        [class.on]="activoGrpResumen"
                        [class.themed-product]="activoGrpResumen"
                        [style.--p-accent]="el.color"
                        [attr.aria-selected]="activoGrpResumen"
                        (click)="seleccionarGrupo(el.grupoId)"
                      >
                        <span class="prod-nav-top">
                          <span class="dot" [style.background]="el.color"></span>
                          <span class="prod-nav-name">{{ el.nombre }}</span>
                          @if (logoEntidad(el.entidad); as logoGrp) {
                            <img
                              class="prod-nav-bank-logo"
                              [src]="logoGrp"
                              [title]="el.entidad || ''"
                              width="16"
                              height="16"
                              decoding="async"
                              alt=""
                              (error)="marcarLogoFallido(logoGrp)"
                            />
                          }
                          <span class="prod-nav-count mono">{{ el.miembros.length }}</span>
                          <span
                            class="prod-nav-expand"
                            role="button"
                            tabindex="0"
                            [attr.aria-expanded]="esGrupoExpandido(el.grupoId)"
                            [attr.aria-label]="
                              esGrupoExpandido(el.grupoId) ? 'Contraer cartera' : 'Expandir cartera'
                            "
                            (click)="toggleGrupoSidebar($event, el.grupoId)"
                            (keydown.enter)="toggleGrupoSidebar($event, el.grupoId)"
                            (keydown.space)="toggleGrupoSidebar($event, el.grupoId)"
                          >
                            <cap-icon
                              [name]="
                                esGrupoExpandido(el.grupoId) ? 'chevron-down' : 'chevron-right'
                              "
                              [size]="13"
                            />
                          </span>
                        </span>
                        <span class="prod-nav-bottom">
                          <strong class="prod-nav-val mono valor-privado">
                            {{ fmt.eurCompacto(el.valor) }}
                          </strong>
                          @if (el.rentabilidad !== null && el.rentabilidad !== undefined) {
                            <span
                              class="prod-nav-rent mono"
                              [class.pos]="fmt.claseSigno(el.rentabilidad) === 'pos'"
                              [class.neg]="fmt.claseSigno(el.rentabilidad) === 'neg'"
                            >
                              {{ fmt.pctSigno(el.rentabilidad, 1) }}
                            </span>
                          }
                        </span>
                      </button>

                      @if (esGrupoExpandido(el.grupoId)) {
                        <div
                          class="prod-nav-tree"
                          role="group"
                          [attr.aria-label]="'Productos de ' + el.nombre"
                        >
                          @for (m of el.miembros; track m.id) {
                            @let activoSub = productoActivo()?.id === m.id;
                            <button
                              type="button"
                              role="tab"
                              class="prod-nav-subitem"
                              [class.on]="activoSub"
                              [class.themed-product]="activoSub"
                              [style.--p-accent]="colorPrimario(m)"
                              [attr.aria-selected]="activoSub"
                              (click)="seleccionarProducto(m.id)"
                            >
                              <span class="prod-nav-sub-left">
                                <span class="dot" [style.background]="colorPrimario(m)"></span>
                                <span class="prod-nav-sub-name">{{ m.corto || m.nombre }}</span>
                                @if (m.entidad && m.entidad !== el.entidad) {
                                  @if (logoEntidad(m.entidad); as logoSub) {
                                    <img
                                      class="prod-nav-bank-logo prod-nav-bank-logo-sm"
                                      [src]="logoSub"
                                      [title]="m.entidad"
                                      width="16"
                                      height="16"
                                      decoding="async"
                                      alt=""
                                      (error)="marcarLogoFallido(logoSub)"
                                    />
                                  }
                                }
                              </span>
                              <span class="prod-nav-sub-val mono valor-privado">
                                {{ fmt.eurCompacto(store.valorProductoConVivo(m)) }}
                              </span>
                            </button>
                          }
                        </div>
                      }
                    </div>
                  } @else {
                    @let comp = el.comp;
                    @let activoProd = !grupoActivo() && productoActivo()?.id === comp.id;
                    <button
                      type="button"
                      role="tab"
                      class="prod-nav-item"
                      [class.on]="activoProd"
                      [class.themed-product]="activoProd"
                      [style.--p-accent]="colorPrimario(comp)"
                      [attr.aria-selected]="activoProd"
                      (click)="seleccionarProducto(comp.id)"
                    >
                      <span class="prod-nav-top">
                        <span class="dot" [style.background]="colorPrimario(comp)"></span>
                        <span class="prod-nav-name">{{ comp.corto || comp.nombre }}</span>
                        @if (logoEntidad(comp.entidad); as logoProd) {
                          <img
                            class="prod-nav-bank-logo"
                            [src]="logoProd"
                            [title]="comp.entidad || ''"
                            width="16"
                            height="16"
                            decoding="async"
                            alt=""
                            (error)="marcarLogoFallido(logoProd)"
                          />
                        }
                      </span>
                      <span class="prod-nav-bottom">
                        <strong class="prod-nav-val mono valor-privado">
                          {{ fmt.eurCompacto(store.valorProductoConVivo(comp)) }}
                        </strong>
                        @let rentNav = store.rentabilidadProductoConVivo(comp);
                        @if (rentNav !== null && rentNav !== undefined) {
                          <span
                            class="prod-nav-rent mono"
                            [class.pos]="fmt.claseSigno(rentNav) === 'pos'"
                            [class.neg]="fmt.claseSigno(rentNav) === 'neg'"
                          >
                            {{ fmt.pctSigno(rentNav, 1) }}
                          </span>
                        }
                      </span>
                    </button>
                  }
                } @empty {
                  <p class="prod-sidebar-empty">Sin coincidencias</p>
                }
              </div>
            </aside>
          </div>

          <!-- COLUMNA DERECHA: ESPACIO DE TRABAJO (DETAIL) -->
          <div class="prod-detail-pane">
            @if (!productoActivo() && grupoActivo(); as grp) {
              <!-- VISTA CONSOLIDADA DE CARTERA AGRUPADA -->
              <div class="producto-workspace themed-product" [style.--p-accent]="grp.color">
                <section class="panel-card bloque-seccion ficha-producto">
                  <div class="prod-tags ficha-tags">
                    <span class="pm-type-badge prod-type-pill">Cartera indexada agrupada</span>
                    <span class="tag">{{ grp.miembros.length }} productos incluidos</span>
                    @if (grp.entidad) {
                      <span class="tag prod-bank-tag">
                        @if (logoEntidad(grp.entidad); as logoUrl) {
                          <img
                            [src]="logoUrl"
                            width="16"
                            height="16"
                            decoding="async"
                            alt=""
                            (error)="marcarLogoFallido(logoUrl)"
                          />
                        }
                        {{ grp.entidad }}
                      </span>
                    }
                  </div>
                  <div class="ficha-cab">
                    <div class="ficha-ident">
                      <h2 class="ficha-titulo">{{ grp.nombre }}</h2>
                    </div>

                    <div class="ficha-valor-der">
                      <span class="ficha-valor-etq">Valor total de la cartera</span>
                      <div class="ficha-cifra mono valor-privado">{{ fmt.eur(grp.valor, 2) }}</div>
                      <div class="ficha-valor-badges">
                        @if (grp.plusvalia !== null && grp.plusvalia !== undefined) {
                          <span
                            class="chip-rent"
                            [class.pos]="fmt.claseSigno(grp.plusvalia) === 'pos'"
                            [class.neg]="fmt.claseSigno(grp.plusvalia) === 'neg'"
                          >
                            <span class="valor-privado">{{ fmt.eurSigno(grp.plusvalia, 2) }}</span>
                            @if (grp.rentabilidad !== null && grp.rentabilidad !== undefined) {
                              ({{ fmt.pctSigno(grp.rentabilidad, 2) }})
                            }
                          </span>
                        }
                      </div>
                    </div>
                  </div>

                  <div class="ficha-kpis-grid">
                    <div class="ficha-kpi">
                      <span>Capital invertido total</span>
                      <strong class="mono valor-privado">
                        {{ grp.aportado !== null ? fmt.eur(grp.aportado, 2) : '—' }}
                      </strong>
                    </div>
                    <div class="ficha-kpi">
                      <span>Fondos activos</span>
                      <strong class="mono">{{ grp.miembros.length }}</strong>
                    </div>
                    <div class="ficha-kpi">
                      <span>Peso sobre patrimonio</span>
                      <strong class="mono">
                        {{
                          d.total.patrimonio > 0 ? fmt.pct(grp.valor / d.total.patrimonio, 2) : '—'
                        }}
                      </strong>
                      @if (d.total.patrimonio > 0) {
                        <div class="ficha-peso-bar" aria-hidden="true">
                          <div
                            class="ficha-peso-fill"
                            [style.width.%]="clampPct((grp.valor / d.total.patrimonio) * 100)"
                          ></div>
                        </div>
                      }
                    </div>
                  </div>
                </section>

                <section class="panel-card bloque-seccion">
                  <div class="card-header">
                    <div>
                      <h3 class="card-title">Evolución conjunta de {{ grp.nombre }}</h3>
                      <p class="card-sub">
                        Suma diaria del valor de todos los fondos de la cartera frente al capital
                        invertido.
                      </p>
                    </div>
                  </div>
                  <cap-svg-chart [renderFn]="renderGraficoGrupoFn()" [minHeight]="330" />
                </section>

                <section class="panel-card bloque-seccion">
                  <div class="card-header">
                    <div>
                      <h3 class="card-title">
                        Productos incluidos y distribución real frente a objetivo
                      </h3>
                      <p class="card-sub">
                        Pulsa en cualquiera para inspeccionar sus participaciones, cotización y
                        compras.
                      </p>
                    </div>
                    <a
                      routerLink="/datos"
                      class="btn-secundario btn-sm"
                      (click)="irAPonerImportes(grp.grupoId)"
                    >
                      Gestionar importes en Mis datos
                    </a>
                  </div>

                  <div
                    class="tabla-scroll"
                    tabindex="0"
                    role="region"
                    aria-label="Productos incluidos y desviación respecto al peso objetivo"
                  >
                    <table class="tabla-datos">
                      <thead>
                        <tr>
                          <th>Producto</th>
                          <th class="num">Peso objetivo</th>
                          <th class="num">Peso real</th>
                          <th class="num">Desviación (Drift)</th>
                          <th class="num">Participaciones</th>
                          <th class="num">Valor actual</th>
                          <th class="num">Plusvalía</th>
                          <th class="num">Ficha</th>
                        </tr>
                      </thead>
                      <tbody>
                        @for (m of grp.miembros; track m.id) {
                          @let valM = store.valorProductoConVivo(m);
                          @let pesoRealM = grp.valor > 0 ? valM / grp.valor : 0;
                          @let driftM = driftGrupoMapa().get(m.id);
                          <tr>
                            <td>
                              <div class="celda-prod-nombre">
                                <span class="dot" [style.background]="colorPrimario(m)"></span>
                                <span>{{ m.nombre }}</span>
                              </div>
                            </td>
                            <td class="num mono">
                              {{
                                m.pesoObjetivo !== null && m.pesoObjetivo !== undefined
                                  ? fmt.num(m.pesoObjetivo, 1) + '%'
                                  : '—'
                              }}
                            </td>
                            <td class="num mono">
                              {{ grp.valor > 0 ? fmt.pct(pesoRealM, 1) : '—' }}
                            </td>
                            <td class="num mono">
                              @if (driftM && driftM.pesoObjetivo !== null) {
                                <div class="drift-celda">
                                  <span
                                    [class.pos]="driftM.driftActualPp > 0.05"
                                    [class.neg]="driftM.driftActualPp < -0.05"
                                  >
                                    {{ fmtPpSigno(driftM.driftActualPp) }}
                                  </span>
                                  <small class="muted valor-privado">
                                    ({{ fmt.eurSigno(driftM.driftActualEur, 0) }})
                                  </small>
                                  @if (Math.abs(driftM.driftActualPp) >= 5) {
                                    <span class="tag tag-alerta">≥ 5 pp</span>
                                  }
                                </div>
                              } @else {
                                <span class="muted">—</span>
                              }
                            </td>
                            <td class="num mono">
                              {{ (m.titulos ?? m.participaciones) && (m.titulos ?? m.participaciones)! > 0 ? fmt.num((m.titulos ?? m.participaciones)!, 4) : '—' }}
                            </td>
                            <td class="num mono valor-privado">
                              <strong>{{ fmt.eur(valM, 2) }}</strong>
                            </td>
                            @let plusM = store.plusvaliaProductoConVivo(m);
                            <td
                              class="num mono valor-privado"
                              [class.pos]="fmt.claseSigno(plusM) === 'pos'"
                              [class.neg]="fmt.claseSigno(plusM) === 'neg'"
                            >
                              {{
                                plusM !== null && plusM !== undefined
                                  ? fmt.eurSigno(plusM, 2)
                                  : '—'
                              }}
                            </td>
                            <td class="num">
                              <button
                                type="button"
                                class="btn-tabla"
                                (click)="seleccionarProducto(m.id)"
                              >
                                <span>Ver ficha</span>
                                <cap-icon name="arrow-right" [size]="12" />
                              </button>
                            </td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                </section>

                @if (grupoTieneObjetivos()) {
                  @defer (on viewport; prefetch on idle) {
                    <ng-container
                      [ngTemplateOutlet]="rebalanceoTpl"
                      [ngTemplateOutletContext]="{
                        $implicit: filasRebalanceoGrupo(),
                        titulo: 'Asistente de rebalanceo por aportación (sin vender)',
                        contexto: 'grupo',
                      }"
                    />
                  } @placeholder {
                    <cap-section-skeleton class="bloque-seccion" variant="table" [minHeight]="240" />
                  } @loading (after 50ms; minimum 200ms) {
                    <cap-section-skeleton class="bloque-seccion" variant="table" [minHeight]="240" />
                  } @error {
                    <div class="defer-error-card bloque-seccion" role="alert">
                      <span>No se pudo cargar el asistente de rebalanceo.</span>
                    </div>
                  }
                }
              </div>
            }

            @if (productoActivo(); as p) {
              <!-- FICHA TÉCNICA Y MÉTRICAS DEL PRODUCTO -->
              <div class="producto-workspace themed-product" [style.--p-accent]="colorPrimario(p)">
                <section class="panel-card bloque-seccion ficha-producto">
                  <div class="prod-tags ficha-tags">
                    <span class="pm-type-badge prod-type-pill">{{ p.tipo }}</span>
                    @if (p.identificador || p.isin) {
                      <span class="tag mono">{{ p.identificador || p.isin }}</span>
                    }
                    @if (p.entidad) {
                      <span class="tag prod-bank-tag">
                        @if (logoEntidad(p.entidad); as logoUrl) {
                          <img
                            [src]="logoUrl"
                            width="16"
                            height="16"
                            decoding="async"
                            alt=""
                            (error)="marcarLogoFallido(logoUrl)"
                          />
                        }
                        {{ p.entidad }}
                      </span>
                    }
                    @if (p.gestora) {
                      <span class="tag">{{ p.gestora }}</span>
                    }
                    @if (p.clase) {
                      <span class="tag">{{ p.clase }}</span>
                    }
                    @if (p.ter) {
                      <span class="tag">TER {{ fmt.pct(p.ter, 2) }}</span>
                    }
                    @if (p.riesgo) {
                      <span class="tag">Riesgo {{ p.riesgo }}/7</span>
                    }
                  </div>
                  <div class="ficha-cab">
                    <div class="ficha-ident">
                      <h2 class="ficha-titulo">{{ p.nombre }}</h2>
                      @if (p.papel || p.indiceDetalle) {
                        <p class="ficha-desc">{{ p.papel || p.indiceDetalle }}</p>
                      }
                    </div>

                    <div class="ficha-valor-der">
                      <span class="ficha-valor-etq">Valor actual de la posición</span>
                      <div class="ficha-cifra mono valor-privado">
                        {{ fmt.eur(store.valorProductoConVivo(p), 2) }}
                      </div>
                      <div class="ficha-valor-badges">
                        @let plusProd = store.plusvaliaProductoConVivo(p);
                        @let rentProd = store.rentabilidadProductoConVivo(p);
                        @if (plusProd !== null && plusProd !== undefined) {
                          <span
                            class="chip-rent"
                            [class.pos]="fmt.claseSigno(plusProd) === 'pos'"
                            [class.neg]="fmt.claseSigno(plusProd) === 'neg'"
                          >
                            <span class="valor-privado">{{ fmt.eurSigno(plusProd, 2) }}</span>
                            @if (rentProd !== null && rentProd !== undefined) {
                              ({{ fmt.pctSigno(rentProd, 2) }})
                            }
                          </span>
                        }
                        @if (p.tir !== null && p.tir !== undefined) {
                          <span class="chip-neutro">TIR {{ fmt.pctSigno(p.tir, 2) }}</span>
                        }
                      </div>
                    </div>
                  </div>

                  <div class="ficha-kpis-grid">
                    <div class="ficha-kpi">
                      <span>Capital invertido</span>
                      <strong class="mono valor-privado">{{ fmt.eur(p.aportado ?? 0, 2) }}</strong>
                    </div>
                    <div class="ficha-kpi">
                      <span>{{ p.etqUnidades || 'Participaciones' }}</span>
                      <strong class="mono">{{
                        (p.titulos ?? p.participaciones) && (p.titulos ?? p.participaciones)! > 0
                          ? fmt.num((p.titulos ?? p.participaciones)!, 4)
                          : '—'
                      }}</strong>
                    </div>
                    <div class="ficha-kpi">
                      <span>Precio medio de compra</span>
                      <strong class="mono valor-privado">
                        {{ p.precioMedio ? fmt.eur(p.precioMedio, 2) : '—' }}
                      </strong>
                    </div>
                    <div class="ficha-kpi">
                      <span>{{ p.etqPrecio || 'Cotización actual' }}</span>
                      <strong class="mono valor-privado">
                        {{
                          store.precioProductoConVivo(p)
                            ? fmt.eur(store.precioProductoConVivo(p), 2)
                            : '—'
                        }}
                      </strong>
                      @if (store.preciosVivo()[p.id]) {
                        <small class="muted">en tiempo real</small>
                      } @else if (p.navFecha) {
                        <small class="muted">al {{ fmt.fechaCorta(p.navFecha) }}</small>
                      }
                    </div>
                    <div class="ficha-kpi">
                      <span>Peso en cartera</span>
                      <strong class="mono">{{ fmt.pct(p.peso ?? 0, 2) }}</strong>
                      <div class="ficha-peso-bar" aria-hidden="true">
                        <div
                          class="ficha-peso-fill"
                          [style.width.%]="clampPct((p.peso ?? 0) * 100)"
                        ></div>
                      </div>
                    </div>
                    <div class="ficha-kpi">
                      <span>Fuente de precios</span>
                      <strong>{{ p.fuenteTexto || p.fuentePrecio || 'Manual' }}</strong>
                    </div>
                  </div>

                  <!-- VENTANAS DE RENTABILIDAD -->
                  @if (p.ventanas) {
                    <div class="ventanas-box">
                      <span class="ventanas-titulo">
                        {{ p.etqVentanas || 'Variación de cotización por periodo' }}
                      </span>
                      <div class="ventanas-grid">
                        @for (v of clavesVentanas; track v.clave) {
                          <div
                            class="ventana-celda"
                            [class.pos-tint]="(p.ventanas[v.clave] ?? 0) > 0.0001"
                            [class.neg-tint]="(p.ventanas[v.clave] ?? 0) < -0.0001"
                          >
                            <span class="ventana-etq">{{ v.etiqueta }}</span>
                            <strong
                              class="mono"
                              [class.pos]="fmt.claseSigno(p.ventanas[v.clave] ?? null) === 'pos'"
                              [class.neg]="fmt.claseSigno(p.ventanas[v.clave] ?? null) === 'neg'"
                            >
                              {{
                                p.ventanas[v.clave] !== null && p.ventanas[v.clave] !== undefined
                                  ? fmt.pctSigno(p.ventanas[v.clave]!, 2)
                                  : '—'
                              }}
                            </strong>
                          </div>
                        }
                      </div>
                    </div>
                  }

                  <!-- DESGLOSE EFECTO ACTIVO VS. EFECTO DIVISA (FX) -->
                  @if (p.desgloseFx; as fx) {
                    <div class="fx-atrib-box">
                      <div class="fx-atrib-head">
                        <span class="ventanas-titulo">
                          Atribución de plusvalía: Efecto activo vs. Efecto divisa ({{
                            fx.moneda
                          }}/EUR)
                        </span>
                        <span class="tag mono">
                          Cambio medio: {{ fmt.num(fx.fxCompraMedio, 4) }} → Actual:
                          {{ fmt.num(fx.fxActual, 4) }} ({{ fmt.pctSigno(fx.variacionFxPct, 2) }})
                        </span>
                      </div>
                      <div class="fx-atrib-grid">
                        <div class="fx-atrib-item">
                          <span>Efecto activo ({{ fx.moneda }})</span>
                          <strong
                            class="mono valor-privado"
                            [class.pos]="fmt.claseSigno(fx.efectoActivoEur) === 'pos'"
                            [class.neg]="fmt.claseSigno(fx.efectoActivoEur) === 'neg'"
                          >
                            {{ fmt.eurSigno(fx.efectoActivoEur, 2) }}
                          </strong>
                          <small class="muted mono"
                            >{{ fmt.pctSigno(fx.efectoActivoPct, 2) }} sobre coste</small
                          >
                        </div>
                        <div class="fx-atrib-item">
                          <span>Efecto divisa (FX)</span>
                          <strong
                            class="mono valor-privado"
                            [class.pos]="fmt.claseSigno(fx.efectoDivisaEur) === 'pos'"
                            [class.neg]="fmt.claseSigno(fx.efectoDivisaEur) === 'neg'"
                          >
                            {{ fmt.eurSigno(fx.efectoDivisaEur, 2) }}
                          </strong>
                          <small class="muted mono"
                            >{{ fmt.pctSigno(fx.efectoDivisaPct, 2) }} sobre coste</small
                          >
                        </div>
                        <div class="fx-atrib-item">
                          <span>Plusvalía total (EUR)</span>
                          <strong
                            class="mono valor-privado"
                            [class.pos]="fmt.claseSigno(fx.plusvaliaTotalEur) === 'pos'"
                            [class.neg]="fmt.claseSigno(fx.plusvaliaTotalEur) === 'neg'"
                          >
                            {{ fmt.eurSigno(fx.plusvaliaTotalEur, 2) }}
                          </strong>
                          <small class="muted">Efecto activo + efecto divisa</small>
                        </div>
                      </div>
                    </div>
                  }
                </section>

                <!-- GRÁFICO DEL PRODUCTO: POSICIÓN VS PRECIO CON COMPRAS -->
                <section class="panel-card bloque-seccion">
                  <div class="card-header">
                    <div>
                      <h3 class="card-title">
                        {{
                          modoGraficoProd() === 'valor'
                            ? 'Evolución de tu posición (€) frente a capital aportado'
                            : 'Evolución del ' + (p.etqPrecio || 'precio') + ' y momentos de compra'
                        }}
                      </h3>
                      <p class="card-sub">
                        @if (modoGraficoProd() === 'valor') {
                          Comparativa diaria entre el valor de mercado de tus participaciones y el
                          coste acumulado.
                        } @else {
                          Cada círculo marca una compra sobre la cotización oficial; la línea
                          discontinua indica tu precio medio de adquisición.
                        }
                      </p>
                    </div>

                    <div class="seg-group">
                      <button
                        type="button"
                        class="seg-btn"
                        [class.on]="modoGraficoProd() === 'valor'"
                        (click)="modoGraficoProd.set('valor')"
                      >
                        Valor posición (€)
                      </button>
                      <button
                        type="button"
                        class="seg-btn"
                        [class.on]="modoGraficoProd() === 'vl'"
                        (click)="modoGraficoProd.set('vl')"
                      >
                        {{ p.etqPrecio || 'Precio' }} y compras
                      </button>
                    </div>
                  </div>

                  @if (
                    modoGraficoProd() === 'vl' &&
                    p.tramos &&
                    p.tramos.n >= 3 &&
                    p.tramos.p33 !== null
                  ) {
                    <div class="leyenda-tramos">
                      <span>Tamaño de tus compras:</span>
                      <span>
                        <i class="dot dot--tramo-peq"></i>
                        Pequeña (&le;
                        <span class="valor-privado">{{ fmt.eur(p.tramos.p33, 0) }}</span>)
                      </span>
                      <span>
                        <i class="dot dot--tramo-hab"></i>
                        Habitual (<span class="valor-privado">{{ fmt.eur(p.tramos.p33, 0) }}</span>
                        – <span class="valor-privado">{{ fmt.eur(p.tramos.p67!, 0) }}</span>)
                      </span>
                      <span>
                        <i class="dot dot--tramo-ext"></i>
                        Extraordinaria (&gt;
                        <span class="valor-privado">{{ fmt.eur(p.tramos.p67!, 0) }}</span>)
                      </span>
                    </div>
                  }

                  <cap-svg-chart [renderFn]="renderGraficoProductoFn()" [minHeight]="330" />
                </section>

                <!-- EXPOSICIÓN DEL ÍNDICE (SI APLICA) -->
                @if (p.exposicion; as exp) {
                  @defer (on viewport; prefetch on idle) {
                    <section class="panel-card bloque-seccion">
                      <div class="card-header">
                        <div>
                          <h3 class="card-title">
                            Radiografía del índice subyacente ({{ p.indiceDetalle || p.nombre }})
                          </h3>
                          <p class="card-sub">
                            Fuente: {{ exp.fuente }} · Actualizado en {{ exp.actualizado }}
                            @if (exp.constituyentes) {
                              · {{ fmt.entero(exp.constituyentes) }} empresas en cartera
                            }
                          </p>
                        </div>
                      </div>

                      <div class="exposicion-grid">
                        <div>
                          <h4 class="sub-bloque-titulo">Distribución geográfica</h4>
                          <cap-svg-chart [renderFn]="crearBarrasExpoFn(exp.paises, p)" />
                        </div>
                        <div>
                          <h4 class="sub-bloque-titulo">Distribución sectorial</h4>
                          <cap-svg-chart [renderFn]="crearBarrasExpoFn(exp.sectores, p)" />
                        </div>
                        @if (exp.top10 && exp.top10.length) {
                          <div>
                            <h4 class="sub-bloque-titulo">Principales posiciones (Top 10)</h4>
                            <cap-svg-chart [renderFn]="crearBarrasExpoFn(exp.top10, p)" />
                          </div>
                        }
                      </div>
                    </section>
                  } @placeholder {
                    <cap-section-skeleton class="bloque-seccion" variant="cards" [minHeight]="280" />
                  } @loading (after 50ms; minimum 200ms) {
                    <cap-section-skeleton class="bloque-seccion" variant="cards" [minHeight]="280" />
                  } @error {
                    <div class="defer-error-card bloque-seccion" role="alert">
                      <span>No se pudo cargar la exposición del índice.</span>
                    </div>
                  }
                }

                <!-- HISTORIAL DE COMPRAS DEL PRODUCTO -->
                @defer (on viewport; prefetch on idle) {
                  <section class="panel-card bloque-seccion">
                    <div class="card-header">
                      <div>
                        <h3 class="card-title">Compras registradas en {{ p.corto || p.nombre }}</h3>
                        <p class="card-sub">
                          {{ aportacionesReales(p).length }}
                          {{ aportacionesReales(p).length === 1 ? 'aportación' : 'aportaciones' }} ·
                          Importe medio:
                          <span class="valor-privado">{{
                            p.tramos?.media || p.tramos?.mediana
                              ? fmt.eur((p.tramos!.media ?? p.tramos!.mediana)!, 0)
                              : '—'
                          }}</span>
                        </p>
                      </div>
                    </div>

                    <div
                      class="tabla-scroll"
                      tabindex="0"
                      role="region"
                      aria-label="Historial de compras registradas del producto"
                    >
                      <table class="tabla-datos">
                        <thead>
                          <tr>
                            <th>Fecha</th>
                            <th>Clasificación</th>
                            <th class="num">{{ p.etqUnidades || 'Participaciones' }}</th>
                            <th class="num">{{ p.etqPrecio || 'Precio compra' }}</th>
                            <th class="num">Importe</th>
                          </tr>
                        </thead>
                        <tbody>
                          @for (a of aportacionesOrdenadas(p); track $index) {
                            <tr>
                              <td class="mono">{{ fmt.fechaCorta(a.fecha) }}</td>
                              <td>
                                <span class="tag" [class.tag-lp]="a.nivel === 2">
                                  {{ etiquetaNivelAportacion(a.nivel) }}
                                </span>
                              </td>
                              <td class="num mono">
                                {{ a.participaciones ? fmt.num(a.participaciones, 4) : '—' }}
                              </td>
                              <td class="num mono valor-privado">
                                {{ a.precio ? fmt.eur(a.precio, 2) : '—' }}
                              </td>
                              <td class="num mono valor-privado">{{ fmt.eur(a.importe, 2) }}</td>
                            </tr>
                          } @empty {
                            <tr>
                              <td colspan="5" class="vacio-celda">
                                No hay compras registradas en este producto.
                              </td>
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  </section>
                } @placeholder {
                  <cap-section-skeleton class="bloque-seccion" variant="table" [minHeight]="260" />
                } @loading (after 50ms; minimum 200ms) {
                  <cap-section-skeleton class="bloque-seccion" variant="table" [minHeight]="260" />
                } @error {
                  <div class="defer-error-card bloque-seccion" role="alert">
                    <span>No se pudo cargar el historial de compras.</span>
                  </div>
                }

                @if (!p.grupoId && filasRebalanceoSueltos().length) {
                  @defer (on viewport; prefetch on idle) {
                    <ng-container
                      [ngTemplateOutlet]="rebalanceoTpl"
                      [ngTemplateOutletContext]="{
                        $implicit: filasRebalanceoSueltos(),
                        titulo: 'Distribución objetivo y rebalanceo por aportación (sin vender)',
                        contexto: 'sueltos',
                      }"
                    />
                  } @placeholder {
                    <cap-section-skeleton class="bloque-seccion" variant="table" [minHeight]="240" />
                  } @loading (after 50ms; minimum 200ms) {
                    <cap-section-skeleton class="bloque-seccion" variant="table" [minHeight]="240" />
                  } @error {
                    <div class="defer-error-card bloque-seccion" role="alert">
                      <span>No se pudo cargar el asistente de rebalanceo.</span>
                    </div>
                  }
                }
              </div>
            }
          </div>
        </div>
      }

      @if (d.especializados; as esp) {
        @if (hayEspecializados(esp) && (vistaProductos() === 'especializados' || !d.productos?.length)) {
          @defer (on viewport; prefetch on idle) {
            <cap-especializados-panel [especializados]="esp" />
          } @placeholder {
            <cap-section-skeleton class="bloque-seccion" variant="cards" [minHeight]="320" />
          } @loading (after 50ms; minimum 200ms) {
            <cap-section-skeleton class="bloque-seccion" variant="cards" [minHeight]="320" />
          } @error {
            <div class="defer-error-card bloque-seccion" role="alert">
              <span>No se pudieron cargar los módulos especializados.</span>
            </div>
          }
        }
      }
    }

    <ng-template #rebalanceoTpl let-filas let-titulo="titulo" let-contexto="contexto">
      <section class="panel-card bloque-seccion">
        <div class="card-header">
          <div>
            <h3 class="card-title">{{ titulo }}</h3>
            <p class="card-sub">
              Algoritmo water-filling: reparte tu próxima compra para acercarte al peso objetivo sin
              vender participaciones (0 peaje fiscal).
            </p>
          </div>
          @if (store.esPro()) {
            <div class="reb-control">
              <label [for]="'reb-importe-' + contexto">Importe a aportar (€)</label>
              <input
                [id]="'reb-importe-' + contexto"
                type="number"
                min="0"
                step="50"
                [ngModel]="importeRebalanceo()"
                (ngModelChange)="actualizarImporteRebalanceo($event)"
              />
            </div>
          }
        </div>

        <cap-pro-gate
          feature="especializados_pro"
          titulo="Asistente de rebalanceo por aportación"
          descripcion="Calcula cuánto aportar a cada fondo para corregir desviaciones respecto a tu peso objetivo sin generar peaje fiscal."
          [ocultarPreview]="true"
          [compacto]="true"
        >
          <div
            class="tabla-scroll"
            tabindex="0"
            role="region"
            aria-label="Asistente de rebalanceo por aportación"
          >
            <table class="tabla-datos">
              <thead>
                <tr>
                  <th>Producto</th>
                  <th class="num">Objetivo</th>
                  <th class="num">Peso actual</th>
                  <th class="num">Drift actual</th>
                  <th class="num">Aportar (€)</th>
                  <th class="num">Nuevo peso</th>
                  <th class="num">Drift resultante</th>
                </tr>
              </thead>
              <tbody>
                @for (f of filas; track f.id) {
                  <tr>
                    <td>
                      <div class="celda-prod-nombre">
                        <span class="dot" [style.background]="f.color"></span>
                        <span>{{ f.nombre }}</span>
                      </div>
                    </td>
                    <td class="num mono">
                      {{ f.pesoObjetivo !== null ? fmt.num(f.pesoObjetivo, 1) + '%' : '—' }}
                    </td>
                    <td class="num mono">{{ fmt.num(f.pesoActualPct, 1) }}%</td>
                    <td class="num mono">
                      @if (f.pesoObjetivo !== null) {
                        <div class="drift-celda">
                          <span
                            [class.pos]="f.driftActualPp > 0.05"
                            [class.neg]="f.driftActualPp < -0.05"
                          >
                            {{ fmtPpSigno(f.driftActualPp) }}
                          </span>
                          <small class="muted valor-privado">
                            ({{ fmt.eurSigno(f.driftActualEur, 0) }})
                          </small>
                          @if (Math.abs(f.driftActualPp) >= 5) {
                            <span class="tag tag-alerta">≥ 5 pp</span>
                          }
                        </div>
                      } @else {
                        <span class="muted">—</span>
                      }
                    </td>
                    <td class="num mono valor-privado">
                      <strong [class.pos]="f.aportar > 0">{{ fmt.eur(f.aportar, 2) }}</strong>
                    </td>
                    <td class="num mono">{{ fmt.num(f.nuevoPesoPct, 1) }}%</td>
                    <td class="num mono">
                      @if (f.pesoObjetivo !== null) {
                        <span
                          [class.pos]="Math.abs(f.driftResultantePp) < Math.abs(f.driftActualPp)"
                        >
                          {{ fmtPpSigno(f.driftResultantePp) }}
                        </span>
                      } @else {
                        <span class="muted">—</span>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </cap-pro-gate>
      </section>
    </ng-template>
  `,
})
export class ProductosTabComponent {
  readonly store = inject(PortfolioStoreService);
  readonly fmt = inject(FormatService);
  private readonly prodTheme = inject(ProductThemeService);
  private readonly chart = inject(ChartService);
  private readonly route = inject(ActivatedRoute);
  protected readonly Math = Math;

  readonly vistaProductos = signal<'posiciones' | 'especializados'>('posiciones');
  readonly modoGraficoProd = signal<'valor' | 'vl'>('valor');
  readonly importeRebalanceo = signal<number>(1000);
  readonly filtroSidebar = signal<string>('');
  readonly selectorMovilAbierto = signal<boolean>(false);
  readonly gruposExpandidos = signal<Set<string>>(new Set());
  readonly logosFallidos = signal<Set<string>>(new Set());

  readonly logosBancos = computed<Map<string, string>>(() => {
    const mapa = new Map<string, string>();
    for (const lista of [this.store.bancosCatalogo(), this.store.bancosRecientes()]) {
      for (const b of lista) {
        if (b.logo) {
          mapa.set(b.nombre.trim().toLowerCase(), b.logo);
        }
      }
    }
    return mapa;
  });

  constructor() {
    void this.store.cargarBancosIniciales();
    const vistaParam = this.route.snapshot.queryParamMap.get('vista');
    if (vistaParam === 'especializados') {
      this.vistaProductos.set('especializados');
    }
  }

  logoEntidad(entidad?: string | null): string | null {
    const clave = (entidad || '').trim().toLowerCase();
    if (!clave) return null;
    const url = this.logosBancos().get(clave) || null;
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

  readonly clavesVentanas = [
    { clave: '1m', etiqueta: '1 mes' },
    { clave: '3m', etiqueta: '3 meses' },
    { clave: '6m', etiqueta: '6 meses' },
    { clave: 'ytd', etiqueta: 'Este año (YTD)' },
    { clave: '1a', etiqueta: '1 año' },
    { clave: 'total', etiqueta: 'Desde inicio' },
  ];

  readonly productosConColor = computed<ProductoCalculado[]>(() => {
    const prods = this.store.datos()?.productos || [];
    return prods.map((p) => {
      const dark = this.prodTheme.colorDeProducto(p, true);
      const light = this.prodTheme.colorDeProducto(p, false);
      return {
        ...p,
        color: [dark, light] as [string, string],
      };
    });
  });

  readonly elementosSelector = computed<SelectorElementoProductos[]>(() => {
    const prods = this.productosConColor();
    const grupos = new Map<string, ProductoCalculado[]>();
    const orden: ({ esGrupo: true; gid: string } | { esGrupo: false; comp: ProductoCalculado })[] =
      [];

    for (const p of prods) {
      const gid = (p.grupoId || '').trim().toLowerCase();
      if (!gid) {
        orden.push({ esGrupo: false, comp: p });
        continue;
      }
      if (!grupos.has(gid)) {
        grupos.set(gid, []);
        orden.push({ esGrupo: true, gid });
      }
      grupos.get(gid)!.push(p);
    }

    return orden.map((entry) => {
      if (!entry.esGrupo) return { esGrupo: false, comp: entry.comp };
      const miembros = grupos
        .get(entry.gid)!
        .slice()
        .sort((a, b) => (b.pesoObjetivo ?? -1) - (a.pesoObjetivo ?? -1));
      const primero = miembros[0];
      const valor = miembros.reduce((s, m) => s + this.store.valorProductoConVivo(m), 0);
      const conAport = miembros.filter((m) => m.aportado !== null && m.aportado !== undefined);
      const aportado = conAport.length ? conAport.reduce((s, m) => s + (m.aportado || 0), 0) : null;
      const conPlus = miembros.filter((m) => m.plusvalia !== null && m.plusvalia !== undefined);
      const plusvalia = conPlus.length
        ? conPlus.reduce((s, m) => s + (m.plusvalia || 0) + this.store.ajusteVivoProducto(m), 0)
        : null;
      const rentabilidad =
        aportado && aportado > 0 && plusvalia !== null ? plusvalia / aportado : null;
      const oscuro = this.store.tema() === 'oscuro';
      const color = primero.slot
        ? this.prodTheme.colorDeSlot(primero.slot, oscuro)
        : this.prodTheme.colorDeTipo('cartera', oscuro);
      const colorPar = [
        this.prodTheme.colorDeSlot(primero.slot ?? 11, true),
        this.prodTheme.colorDeSlot(primero.slot ?? 11, false),
      ] as [string, string];
      return {
        esGrupo: true,
        grupoId: entry.gid,
        nombre: primero.grupoNombre || entry.gid,
        entidad: primero.entidad,
        color,
        colorPar,
        miembros,
        valor,
        aportado,
        plusvalia,
        rentabilidad,
      };
    });
  });

  readonly grupoActivo = computed<SelectorGrupoProductos | null>(() => {
    const els = this.elementosSelector();
    const gidSel = (this.store.grupoSeleccionadoId() || '').trim().toLowerCase();
    if (gidSel) {
      const match = els.find((e) => e.esGrupo && e.grupoId === gidSel);
      if (match && match.esGrupo) return match;
    }
    const prodSel = this.store.productoSeleccionadoId();
    if (prodSel) {
      const parent = els.find((e) => e.esGrupo && e.miembros.some((m) => m.id === prodSel));
      if (parent && parent.esGrupo) return parent;
    }
    if (!prodSel && els[0]?.esGrupo) {
      return els[0];
    }
    return null;
  });

  readonly productoActivo = computed<ProductoCalculado | null>(() => {
    const lista = this.productosConColor();
    if (!lista.length) return null;
    const sel = this.store.productoSeleccionadoId();
    if (sel) {
      return lista.find((p) => p.id === sel) || null;
    }
    if (this.grupoActivo()) return null;
    return lista[0];
  });

  readonly elementosFiltrados = computed<SelectorElementoProductos[]>(() => {
    const q = this.filtroSidebar().trim().toLowerCase();
    const todos = this.elementosSelector();
    if (!q) return todos;
    return todos
      .map((el): SelectorElementoProductos | null => {
        if (!el.esGrupo) {
          const texto =
            `${el.comp.corto || ''} ${el.comp.nombre} ${el.comp.entidad || ''} ${el.comp.tipo || ''}`.toLowerCase();
          return texto.includes(q) ? el : null;
        }
        const matchGrupo = `${el.nombre} ${el.entidad || ''}`.toLowerCase().includes(q);
        if (matchGrupo) return el;
        const miembrosMatch = el.miembros.filter((m) =>
          `${m.corto || ''} ${m.nombre} ${m.entidad || ''}`.toLowerCase().includes(q),
        );
        if (!miembrosMatch.length) return null;
        return { ...el, miembros: miembrosMatch };
      })
      .filter((x): x is SelectorElementoProductos => x !== null);
  });

  readonly resumenActivoMovil = computed(() => {
    const p = this.productoActivo();
    if (p) {
      return {
        nombre: p.corto || p.nombre,
        entidad: p.entidad || null,
        color: this.colorPrimario(p),
        valor: this.store.valorProductoConVivo(p),
        rentabilidad: this.store.rentabilidadProductoConVivo(p) ?? null,
      };
    }
    const g = this.grupoActivo();
    if (g) {
      return {
        nombre: g.nombre,
        entidad: g.entidad || null,
        color: g.color,
        valor: g.valor,
        rentabilidad: g.rentabilidad ?? null,
      };
    }
    return {
      nombre: 'Seleccionar posición',
      entidad: null as string | null,
      color: this.prodTheme.colorDeTipo('fondo', this.store.tema() === 'oscuro'),
      valor: 0,
      rentabilidad: null as number | null,
    };
  });

  esGrupoExpandido(gid: string): boolean {
    return (
      this.grupoActivo()?.grupoId === gid ||
      this.gruposExpandidos().has(gid) ||
      Boolean(this.filtroSidebar().trim())
    );
  }

  toggleGrupoSidebar(ev: Event, gid: string): void {
    ev.stopPropagation();
    ev.preventDefault();
    this.gruposExpandidos.update((prev) => {
      const next = new Set(prev);
      if (next.has(gid)) next.delete(gid);
      else next.add(gid);
      return next;
    });
  }

  seleccionarGrupo(gid: string): void {
    this.store.grupoSeleccionadoId.set(gid);
    this.store.productoSeleccionadoId.set(null);
    this.selectorMovilAbierto.set(false);
  }

  seleccionarProducto(id: string): void {
    const p = this.productosConColor().find((x) => x.id === id);
    const gid = (p?.grupoId || '').trim().toLowerCase() || null;
    this.store.grupoSeleccionadoId.set(gid);
    this.store.productoSeleccionadoId.set(id);
    this.selectorMovilAbierto.set(false);
  }

  irAPonerImportes(grupoId: string): void {
    void grupoId;
    this.store.subTabDatos.set('productos');
    this.store.tabActiva.set('datos');
  }

  readonly renderGraficoGrupoFn = computed<ChartRenderFn>(() => {
    const d = this.store.datos();
    const grp = this.grupoActivo();
    const tema = this.store.tema();
    void tema;

    return (el: HTMLElement) => {
      if (!d || !grp || !d.fechas.length) return;
      const n = d.fechas.length;
      const valComb: (number | null)[] = new Array(n).fill(null);
      const apComb: (number | null)[] = new Array(n).fill(null);

      for (let i = 0; i < n; i++) {
        let sVal = 0;
        let hayVal = false;
        let sAp = 0;
        let hayAp = false;
        for (const m of grp.miembros) {
          const v = m.serie?.[i];
          if (v !== null && v !== undefined) {
            sVal += v;
            hayVal = true;
          }
          const a = m.serieAportado?.[i];
          if (a !== null && a !== undefined) {
            sAp += a;
            hayAp = true;
          }
        }
        valComb[i] = hayVal ? Math.round(sVal * 100) / 100 : null;
        apComb[i] = hayAp ? Math.round(sAp * 100) / 100 : null;
      }

      let ini = valComb.findIndex((v) => v !== null && v > 0);
      if (ini < 0) ini = 0;

      this.chart.lineaConEventos(el, {
        fechas: d.fechas.slice(ini),
        valores: valComb.slice(ini),
        secundaria: apComb.slice(ini),
        etiquetaPri: 'Valor cartera',
        etiquetaSec: 'Capital invertido',
        color: grp.colorPar,
        altura: 330,
      });
    };
  });

  colorPrimario(p: ProductoCalculado): string {
    return this.prodTheme.colorDeProducto(p, this.store.tema() === 'oscuro');
  }

  clampPct(val: number): number {
    if (!Number.isFinite(val)) return 0;
    return Math.min(100, Math.max(0, val));
  }

  readonly renderGraficoProductoFn = computed<ChartRenderFn>(() => {
    const d = this.store.datos();
    const p = this.productoActivo();
    const modo = this.modoGraficoProd();
    const tema = this.store.tema();
    void tema;

    return (el: HTMLElement) => {
      if (!d || !p || !d.fechas.length) return;
      const colorPar = [
        this.prodTheme.colorDeProducto(p, true),
        this.prodTheme.colorDeProducto(p, false),
      ] as [string, string];

      // Cut leading zeros so the chart starts when the product or series starts
      const serieBase = modo === 'vl' && p.navSerie ? p.navSerie : p.serie;
      let ini = serieBase.findIndex((v) => v !== null && v > 0);
      if (ini < 0) ini = 0;

      const fechas = d.fechas.slice(ini);
      if (modo === 'valor') {
        const valores = (p.serie || []).slice(ini);
        const aportado = (p.serieAportado || []).slice(ini);
        const eventos = this.aportacionesReales(p)
          .filter((a) => a.fecha >= fechas[0])
          .map((a) => ({
            fecha: a.fecha,
            importe: a.importe,
            nivel: a.nivel,
            texto: `Compra: ${this.fmt.eur(a.importe, 2)}`,
          }));

        this.chart.lineaConEventos(el, {
          fechas,
          valores,
          secundaria: aportado,
          etiquetaPri: 'Valor posición',
          etiquetaSec: 'Capital invertido',
          color: colorPar,
          eventos,
          altura: 330,
        });
      } else {
        const navs = (p.navSerie || p.serie || []).slice(ini);
        const eventos = this.aportacionesReales(p)
          .filter((a) => a.fecha >= fechas[0])
          .map((a) => ({
            fecha: a.fecha,
            importe: a.importe,
            precio: a.precio,
            nivel: a.nivel,
            texto: a.precio
              ? `${this.fmt.eur(a.importe, 0)} a ${this.fmt.eur(a.precio, 2)}`
              : this.fmt.eur(a.importe, 0),
          }));

        const lineaRef =
          p.precioMedio && p.precioMedio > 0
            ? {
                valor: p.precioMedio,
                etiqueta: `Precio medio: ${this.fmt.eur(p.precioMedio, 2)}`,
                color: '#f59e0b',
              }
            : null;

        this.chart.lineaConEventos(el, {
          fechas,
          valores: navs,
          etiquetaPri: p.etqPrecio || 'Cotización',
          color: colorPar,
          eventos,
          eventosEnPrecio: true,
          lineaRef,
          formatoY: (v) => this.fmt.eur(v, 2),
          altura: 330,
        });
      }
    };
  });

  crearBarrasExpoFn(items: [string, number][], p: ProductoCalculado): ChartRenderFn {
    const color = this.colorPrimario(p);
    return (el: HTMLElement) => {
      this.chart.barrasHorizontales(el, items, color);
    };
  }

  aportacionesReales(p: ProductoCalculado) {
    return (p.aportaciones || []).filter(
      (a) =>
        a.importe !== null &&
        a.importe !== undefined &&
        a.importe > 0 &&
        a.tipo !== 'snapshot',
    );
  }

  aportacionesOrdenadas(p: ProductoCalculado) {
    return [...this.aportacionesReales(p)].sort((a, b) => b.fecha.localeCompare(a.fecha));
  }

  etiquetaNivelAportacion(nivel?: number): string {
    if (nivel === 2) return 'Extraordinaria';
    if (nivel === 0) return 'Pequeña';
    return 'Habitual';
  }

  actualizarImporteRebalanceo(val: number | string): void {
    const num = Number(val);
    this.importeRebalanceo.set(Number.isFinite(num) && num >= 0 ? num : 0);
  }

  fmtPpSigno(pp: number): string {
    const signo = pp > 0.05 ? '+' : '';
    return `${signo}${this.fmt.num(pp, 1)} pp`;
  }

  private construirRebalanceo(lista: ProductoCalculado[]): RebalanceoResultado[] {
    return calcularRebalanceoAportacion(
      lista.map((m) => ({
        id: m.id,
        nombre: m.corto || m.nombre,
        color: this.colorPrimario(m),
        valorActual: this.store.valorProductoConVivo(m),
        pesoObjetivo: m.pesoObjetivo,
      })),
      this.importeRebalanceo(),
    );
  }

  readonly filasRebalanceoGrupo = computed<RebalanceoResultado[]>(() => {
    const grp = this.grupoActivo();
    if (!grp) return [];
    return this.construirRebalanceo(grp.miembros);
  });

  readonly driftGrupoMapa = computed<Map<string, RebalanceoResultado>>(() => {
    return new Map(this.filasRebalanceoGrupo().map((r) => [r.id, r]));
  });

  readonly grupoTieneObjetivos = computed<boolean>(() => {
    const grp = this.grupoActivo();
    return Boolean(grp?.miembros.some((m) => (m.pesoObjetivo ?? 0) > 0));
  });

  readonly filasRebalanceoSueltos = computed<RebalanceoResultado[]>(() => {
    const sueltos = this.productosConColor().filter((p) => !p.grupoId);
    const conObj = sueltos.filter((p) => (p.pesoObjetivo ?? 0) > 0);
    if (!conObj.length) return [];
    const sumaObj = conObj.reduce((s, p) => s + (p.pesoObjetivo || 0), 0);
    return this.construirRebalanceo(sumaObj >= 95 ? conObj : sueltos);
  });

  numProximosVencimientos(esp?: EspecializadosDatos | null): number {
    if (!esp?.rentaFija?.length) return 0;
    return esp.rentaFija.filter((rf) => Boolean(rf.proximoVencimiento)).length;
  }

  hayEspecializados(esp?: EspecializadosDatos | null): boolean {
    if (!esp) return false;
    return Boolean(
      esp.rentaFija?.length ||
      esp.pensiones?.items?.length ||
      esp.inmobiliario?.inmuebles?.length ||
      esp.inmobiliario?.hipotecasSueltas?.length ||
      (esp.bloqueadoPro &&
        ((esp.numRentaFija ?? 0) > 0 ||
          (esp.numPensiones ?? 0) > 0 ||
          (esp.numInmuebles ?? 0) > 0)),
    );
  }
}
