import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnInit,
  ViewChild,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DesgloseCategoriaGasto, GastoItem } from '../../models/gastos.model';
import { AuthService } from '../../services/auth.service';
import { ChartRenderFn, ChartService } from '../../services/chart.service';
import { FormatService } from '../../services/format.service';
import { GastosStoreService, mesHoyIso } from '../../services/gastos-store.service';
import { PortfolioStoreService } from '../../services/portfolio-store.service';
import { ProductThemeService } from '../../services/product-theme.service';
import { IconComponent } from '../icon/icon.component';
import { CategoriasGastoModalComponent } from '../modals/categorias-gasto-modal/categorias-gasto-modal.component';
import { GastoModalComponent } from '../modals/gasto-modal/gasto-modal.component';
import { ProGateComponent } from '../shared/pro-gate.component';
import { LoadErrorCardComponent, TabSkeletonComponent } from '../skeleton/skeleton.component';
import { SvgChartComponent } from '../svg-chart/svg-chart.component';

function fechaDefectoParaMes(mes: string): string {
  const hoy = new Date();
  const mesHoy = mesHoyIso();
  if (mes === mesHoy) {
    return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
  }
  const [aStr, mStr] = mes.split('-');
  const anio = Number(aStr);
  const numMes = Number(mStr);
  const ultimoDia = new Date(anio, numMes, 0).getDate();
  return `${aStr}-${mStr}-${String(ultimoDia).padStart(2, '0')}`;
}

@Component({
  selector: 'cap-gastos-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    IconComponent,
    SvgChartComponent,
    ProGateComponent,
    TabSkeletonComponent,
    LoadErrorCardComponent,
    GastoModalComponent,
    CategoriasGastoModalComponent,
  ],
  template: `
    @if (!gastosStore.cargado()) {
      @if (gastosStore.errorCarga(); as err) {
        <cap-load-error-card [mensaje]="err" (reintentar)="gastosStore.cargarMes()" />
      } @else {
        <cap-tab-skeleton />
      }
    } @else {
      @if (gastosStore.mesesOcultos() > 0) {
        <div class="banner-trial" role="note">
          <span class="banner-trial-txt">
            <cap-icon name="lock" [size]="15" />
            <span>
              El plan Gratis muestra los últimos 3 meses de gastos. Hay
              <strong>
                {{ gastosStore.mesesOcultos() }}
                {{ gastosStore.mesesOcultos() === 1 ? 'mes anterior' : 'meses anteriores' }}
              </strong>
              disponibles en Capitalia Pro.
            </span>
          </span>
          <a
            [routerLink]="['/planes']"
            [queryParams]="{ feature: 'gastos_pro' }"
            class="btn-primario btn-sm"
            style="text-decoration: none"
          >
            Ver Capitalia Pro
          </a>
        </div>
      }

      <!-- CABECERA DEL MES -->
      <section class="panel-card bloque-seccion">
        <div class="gastos-header">
          <div>
            <span class="hero-kicker">Control de gastos</span>
            <h2 class="mes-titulo">{{ fmt.mesLargo(gastosStore.mesActivo()) }}</h2>
          </div>

          <div class="gastos-header-controls">
            <div class="mes-nav">
              <button
                type="button"
                class="btn-icono"
                [disabled]="indiceMesActual() <= 0 || gastosStore.cargando()"
                (click)="navegarMes(-1)"
                aria-label="Mes anterior"
              >
                <cap-icon name="chevron-left" [size]="16" />
              </button>
              <select
                class="input-select"
                [ngModel]="gastosStore.mesActivo()"
                (ngModelChange)="seleccionarMes($event)"
                aria-label="Seleccionar mes de gastos"
              >
                @for (m of gastosStore.mesesDisponibles(); track m) {
                  <option [value]="m">{{ fmt.mesLargo(m) }}</option>
                }
              </select>
              <button
                type="button"
                class="btn-icono"
                [disabled]="indiceMesActual() >= gastosStore.mesesDisponibles().length - 1 || gastosStore.cargando()"
                (click)="navegarMes(1)"
                aria-label="Mes siguiente"
              >
                <cap-icon name="chevron-right" [size]="16" />
              </button>
            </div>

            <div class="gastos-header-actions">
              <button
                type="button"
                class="btn-secundario btn-sm"
                [disabled]="gastosStore.guardando()"
                (click)="gastosStore.copiarFijosMesAnterior()"
              >
                <cap-icon name="repeat" [size]="14" />
                <span>Traer fijos</span>
                @if ((gastosStore.resumen()?.recurrentesMesAnterior ?? 0) > 0) {
                  <span class="gastos-count-badge">
                    {{ gastosStore.resumen()?.recurrentesMesAnterior }}
                  </span>
                }
              </button>

              <button
                type="button"
                class="btn-secundario btn-sm"
                (click)="gastosStore.modalCategoriasAbierto.set(true)"
              >
                <cap-icon name="tag" [size]="14" />
                <span>Categorías</span>
              </button>

              @if (auth.esPro()) {
                <a
                  [href]="gastosStore.urlExportarCsv()"
                  class="btn-secundario btn-sm gastos-csv-link"
                  download
                >
                  <cap-icon name="download" [size]="14" />
                  <span>CSV</span>
                </a>
              } @else {
                <a
                  [routerLink]="['/planes']"
                  [queryParams]="{ feature: 'gastos_pro' }"
                  class="btn-secundario btn-sm gastos-csv-link"
                >
                  <cap-icon name="lock" [size]="13" />
                  <span>CSV</span>
                </a>
              }
            </div>
          </div>
        </div>

        <!-- ALTA RÁPIDA -->
        <form (ngSubmit)="anotarRapido()" class="gastos-quick-card" aria-label="Añadir gasto rápido">
          <div class="gastos-quick-row">
            <div class="gastos-quick-imp">
              <label for="gasto-importe" class="sr-only">Importe en euros</label>
              <input
                #inputImporte
                id="gasto-importe"
                type="text"
                inputmode="decimal"
                [(ngModel)]="nuevoImporte"
                name="nuevoImporte"
                placeholder="Importe (€)"
                autocomplete="off"
                required
              />
            </div>

            <div class="gastos-quick-nota">
              <label for="gasto-nota" class="sr-only">Nota opcional</label>
              <input
                id="gasto-nota"
                type="text"
                maxlength="160"
                [(ngModel)]="nuevaNota"
                name="nuevaNota"
                placeholder="Nota breve (opcional, ej. Mercadona)"
              />
            </div>

            <div class="gastos-quick-fecha">
              <label for="gasto-fecha" class="sr-only">Fecha</label>
              <input
                id="gasto-fecha"
                type="date"
                [(ngModel)]="nuevaFecha"
                name="nuevaFecha"
                required
              />
            </div>

            <button
              type="button"
              class="btn-secundario btn-sm gastos-fijo-toggle"
              [class.on]="nuevoEsFijo"
              [attr.aria-pressed]="nuevoEsFijo"
              (click)="nuevoEsFijo = !nuevoEsFijo"
            >
              <cap-icon name="repeat" [size]="14" />
              <span>Fijo</span>
            </button>

            <button
              type="submit"
              class="btn-primario gastos-add-btn"
              [disabled]="gastosStore.guardando() || !gastosStore.categoriasActivas().length"
            >
              @if (gastosStore.guardando()) {
                <cap-icon name="spinner" [size]="15" [spin]="true" />
              } @else {
                <cap-icon name="plus" [size]="15" />
              }
              <span>Añadir</span>
            </button>
          </div>

          <div class="gastos-cat-pills" role="radiogroup" aria-label="Categoría del gasto">
            @for (cat of gastosStore.categoriasActivas(); track cat.id) {
              <button
                type="button"
                class="gastos-cat-pill themed-product"
                [style.--p-accent]="colorSlot(cat.slot)"
                [class.on]="nuevaCategoriaId === cat.id"
                role="radio"
                [attr.aria-checked]="nuevaCategoriaId === cat.id"
                (click)="nuevaCategoriaId = cat.id"
              >
                <cap-icon [name]="cat.icono" [size]="13" />
                <span>{{ cat.nombre }}</span>
              </button>
            }
          </div>

          @if (errorAlta()) {
            <p class="gastos-error-inline" role="alert">{{ errorAlta() }}</p>
          }
        </form>

        <!-- 4 KPIS DEL MES -->
        @if (gastosStore.resumen(); as res) {
          <div class="gastos-kpi-grid">
            <div class="mes-caja">
              <span class="kpi-label">Total del mes</span>
              <div class="kpi-val mono valor-privado">{{ fmt.eur(res.total, 2) }}</div>
              <span class="kpi-sub">
                @if (res.variacionPct !== null) {
                  <span
                    class="chip-rent"
                    [class.neg]="res.variacionAbs > 0.01"
                    [class.pos]="res.variacionAbs < -0.01"
                  >
                    {{ fmt.pctSigno(res.variacionPct, 1) }}
                  </span>
                  <span> vs. mes anterior</span>
                } @else {
                  <span>Sin gasto registrado el mes previo</span>
                }
              </span>
            </div>

            <div class="mes-caja">
              <span class="kpi-label">Fijos vs. variables</span>
              <div class="kpi-val mono valor-privado">{{ fmt.eur(res.totalFijos, 0) }}</div>
              <span class="kpi-sub valor-privado">
                {{ fmt.pct(res.pctFijos, 0) }} fijos · {{ fmt.eur(res.totalVariables, 0) }} variables
              </span>
            </div>

            <div class="mes-caja">
              <span class="kpi-label">Media diaria</span>
              <div class="kpi-val mono valor-privado">{{ fmt.eur(res.mediaDiaria, 2) }}</div>
              <span class="kpi-sub">
                {{ res.numGastos }} {{ res.numGastos === 1 ? 'movimiento' : 'movimientos' }}
              </span>
            </div>

            <div class="mes-caja">
              @if (ahorroMesPatrimonio(); as ah) {
                <span class="kpi-label">Ahorro aportado (cartera)</span>
                <div
                  class="kpi-val mono valor-privado"
                  [class.pos]="ah > 0"
                  [class.neg]="ah < 0"
                >
                  {{ fmt.eurSigno(ah, 0) }}
                </div>
                <span class="kpi-sub">
                  En {{ fmt.mesCorto(res.mes) }} ·
                  <a routerLink="/mes" class="btn-link">Ver Este mes</a>
                </span>
              } @else {
                <span class="kpi-label">Media últimos 3 meses</span>
                <div class="kpi-val mono valor-privado">
                  @if (gastosStore.mediaReal3m()?.media !== null && gastosStore.mediaReal3m()?.media !== undefined) {
                    {{ fmt.eur(gastosStore.mediaReal3m()!.media!, 0) }}
                  } @else {
                    —
                  }
                </div>
                <span class="kpi-sub">
                  @if ((gastosStore.mediaReal3m()?.mesesUsados ?? 0) > 0) {
                    Sobre {{ gastosStore.mediaReal3m()!.mesesUsados }}
                    {{ gastosStore.mediaReal3m()!.mesesUsados === 1 ? 'mes con datos' : 'meses con datos' }}
                  } @else {
                    Se usa como referencia del colchón
                  }
                </span>
              }
            </div>
          </div>
        }
      </section>

      <!-- DISTRIBUCIÓN Y EVOLUCIÓN 12M -->
      <div class="dos-columnas bloque-seccion">
        <section class="panel-card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Distribución por categoría</h3>
              <p class="card-sub">Pulsa en un segmento o fila para filtrar los gastos del mes</p>
            </div>
          </div>

          @if (gastosStore.resumen(); as res) {
            @if (!res.porCategoria.length || res.total <= 0 && !tienePresupuestos(res.porCategoria)) {
              <div class="gastos-empty-chart">
                <p>Aún no has anotado gastos en {{ fmt.mesLargo(res.mes) }}.</p>
              </div>
            } @else {
              <div class="gastos-donut-layout">
                <div class="gastos-donut-wrap">
                  <cap-svg-chart [renderFn]="renderDonutFn()" [minHeight]="220" />
                </div>

                <div class="gastos-cat-breakdown">
                  @for (row of res.porCategoria; track row.categoriaId) {
                    <button
                      type="button"
                      class="gastos-br-row themed-product"
                      [style.--p-accent]="colorSlot(row.slot)"
                      [class.on]="gastosStore.filtroCategoriaId() === row.categoriaId"
                      [attr.aria-pressed]="gastosStore.filtroCategoriaId() === row.categoriaId"
                      (click)="gastosStore.alternarFiltroCategoria(row.categoriaId)"
                    >
                      <div class="gastos-br-top">
                        <span class="gastos-br-name">
                          <cap-icon [name]="row.icono" [size]="14" />
                          <span>{{ row.nombre }}</span>
                        </span>
                        <span class="gastos-br-vals">
                          <strong class="mono valor-privado">{{ fmt.eur(row.total, 0) }}</strong>
                          <small class="mono">{{ fmt.pct(row.pesoPct, 0) }}</small>
                        </span>
                      </div>

                      <div class="gastos-br-track">
                        <div
                          class="gastos-br-fill"
                          [class.superado]="row.superado"
                          [style.width.%]="anchoBarra(row)"
                        ></div>
                      </div>

                      @if (auth.esPro() && row.presupuestoMensual !== null) {
                        <div class="gastos-br-budget">
                          <span [class.neg]="row.superado">
                            @if (row.superado) {
                              Superado · {{ fmt.pct(row.progresoPresupuesto ?? 0, 0) }} del límite
                            } @else {
                              {{ fmt.pct(row.progresoPresupuesto ?? 0, 0) }} del límite
                            }
                          </span>
                          <span class="valor-privado mono">
                            {{ fmt.eur(row.presupuestoMensual, 0) }}
                          </span>
                        </div>
                      }
                    </button>
                  }
                </div>
              </div>
            }
          }
        </section>

        <section class="panel-card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Evolución de los últimos 12 meses</h3>
              <p class="card-sub">Comparativa entre gastos fijos y variables mes a mes</p>
            </div>
            @if (auth.esPro()) {
              <div class="leyenda-inline">
                <span><i class="dot" [style.background]="colorSlot(1)"></i> Fijos</span>
                <span><i class="dot" [style.background]="colorSlot(4)"></i> Variables</span>
              </div>
            }
          </div>

          <cap-pro-gate
            titulo="Evolución de 12 meses y presupuestos"
            [teaser]="teaserEvolucionTexto()"
            descripcion="Visualiza tu tendencia de gastos fijos frente a variables, define límites mensuales por categoría y exporta tus gastos a CSV."
            feature="gastos_pro"
          >
            <div proPreview class="gastos-pro-preview-bars" aria-hidden="true">
              <span style="height: 45%"></span>
              <span style="height: 62%"></span>
              <span style="height: 55%"></span>
              <span style="height: 78%"></span>
              <span style="height: 66%"></span>
              <span style="height: 52%"></span>
              <span style="height: 71%"></span>
            </div>

            @if (evolucionTieneDatos()) {
              <cap-svg-chart [renderFn]="renderEvolucionFn()" [minHeight]="250" />
            } @else {
              <div class="gastos-empty-chart">
                <p>Cuando anotes gastos en uno o más meses verás aquí tu evolución anual.</p>
              </div>
            }
          </cap-pro-gate>
        </section>
      </div>

      <!-- LISTADO DEL MES -->
      <section class="panel-card bloque-seccion">
        <div class="card-header">
          <div>
            <h3 class="card-title">Gastos de {{ fmt.mesLargo(gastosStore.mesActivo()) }}</h3>
            <p class="card-sub">
              {{ gastosStore.gastosFiltrados().length }} de {{ gastosStore.gastos().length }}
              registros mostrados
            </p>
          </div>
        </div>

        <div class="gastos-filtros-bar">
          <div class="gastos-filtros-pills">
            <button
              type="button"
              class="gastos-filtro-pill"
              [class.on]="gastosStore.filtroCategoriaId() === null"
              [attr.aria-pressed]="gastosStore.filtroCategoriaId() === null"
              (click)="gastosStore.filtroCategoriaId.set(null)"
            >
              Todas
            </button>
            @for (cat of gastosStore.categoriasActivas(); track cat.id) {
              <button
                type="button"
                class="gastos-filtro-pill themed-product"
                [style.--p-accent]="colorSlot(cat.slot)"
                [class.on]="gastosStore.filtroCategoriaId() === cat.id"
                [attr.aria-pressed]="gastosStore.filtroCategoriaId() === cat.id"
                (click)="gastosStore.alternarFiltroCategoria(cat.id)"
              >
                <span class="dot" [style.background]="colorSlot(cat.slot)"></span>
                <span>{{ cat.nombre }}</span>
              </button>
            }
          </div>

          <div class="gastos-filtros-extra">
            <button
              type="button"
              class="btn-secundario btn-sm gastos-fijo-toggle"
              [class.on]="gastosStore.filtroSoloFijos()"
              [attr.aria-pressed]="gastosStore.filtroSoloFijos()"
              (click)="gastosStore.filtroSoloFijos.update((v) => !v)"
            >
              <cap-icon name="repeat" [size]="13" />
              <span>Solo fijos</span>
            </button>

            <div class="gastos-search-wrap">
              <span class="gastos-search-ico" aria-hidden="true">
                <cap-icon name="search" [size]="14" />
              </span>
              <input
                type="search"
                class="gastos-search-input"
                [ngModel]="gastosStore.busquedaNota()"
                (ngModelChange)="gastosStore.busquedaNota.set($event)"
                placeholder="Buscar por nota o categoría"
                aria-label="Buscar gastos por nota o categoría"
              />
            </div>

            @if (gastosStore.hayFiltrosActivos()) {
              <button
                type="button"
                class="btn-fantasma btn-sm"
                (click)="gastosStore.limpiarFiltros()"
              >
                Limpiar
              </button>
            }
          </div>
        </div>

        @if (!gastosStore.gastosFiltrados().length) {
          <div class="gastos-empty-table">
            @if (gastosStore.gastos().length > 0) {
              <p>Ningún gasto coincide con los filtros actuales.</p>
              <button type="button" class="btn-secundario btn-sm" (click)="gastosStore.limpiarFiltros()">
                Quitar filtros
              </button>
            } @else {
              <p>Todavía no hay gastos anotados en {{ fmt.mesLargo(gastosStore.mesActivo()) }}.</p>
            }
          </div>
        } @else {
          <div class="tabla-scroll" tabindex="0" role="region" aria-label="Lista de gastos del mes">
            <table class="tabla-datos">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Categoría</th>
                  <th>Nota</th>
                  <th class="num">Importe</th>
                  <th class="num">Acciones</th>
                </tr>
              </thead>
              <tbody>
                @for (g of gastosStore.gastosFiltrados(); track g.id) {
                  <tr>
                    <td class="mono">{{ fmt.fechaCorta(g.fecha) }}</td>
                    <td>
                      @if (categoriaDe(g.categoriaId); as cat) {
                        <span
                          class="gastos-cat-badge themed-product"
                          [style.--p-accent]="colorSlot(cat.slot)"
                        >
                          <cap-icon [name]="cat.icono" [size]="12" />
                          <span>{{ cat.nombre }}</span>
                        </span>
                      } @else {
                        <span>Sin categoría</span>
                      }
                    </td>
                    <td>
                      <div class="gastos-nota-celda">
                        <span>{{ g.nota || '—' }}</span>
                        @if (g.esRecurrente) {
                          <span class="gastos-fijo-chip">
                            <cap-icon name="repeat" [size]="11" />
                            <span>Fijo</span>
                          </span>
                        }
                      </div>
                    </td>
                    <td class="num mono valor-privado">{{ fmt.eur(g.importe, 2) }}</td>
                    <td class="num">
                      <div class="gastos-row-actions">
                        <button
                          type="button"
                          class="btn-icono"
                          [attr.aria-label]="'Editar gasto ' + (g.nota || fmt.eur(g.importe, 2))"
                          (click)="gastosStore.modalGastoEditar.set(g)"
                        >
                          <cap-icon name="edit" [size]="14" />
                        </button>
                        <button
                          type="button"
                          class="btn-icono gcat-btn-del"
                          [attr.aria-label]="'Eliminar gasto ' + (g.nota || fmt.eur(g.importe, 2))"
                          (click)="pedirBorrar(g)"
                        >
                          <cap-icon name="trash" [size]="14" />
                        </button>
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
              <tfoot>
                <tr>
                  <td colspan="3">
                    <strong>
                      {{ gastosStore.hayFiltrosActivos() ? 'Subtotal filtrado' : 'Total del mes' }}
                    </strong>
                  </td>
                  <td class="num mono valor-privado">
                    <strong>{{ fmt.eur(gastosStore.totalFiltrado(), 2) }}</strong>
                  </td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>
        }
      </section>
    }

    @defer (when gastosStore.modalGastoEditar()) {
      <cap-gasto-modal />
    }
    @defer (when gastosStore.modalCategoriasAbierto()) {
      <cap-categorias-gasto-modal />
    }
  `,
})
export class GastosTabComponent implements OnInit {
  readonly gastosStore = inject(GastosStoreService);
  readonly portfolioStore = inject(PortfolioStoreService);
  readonly auth = inject(AuthService);
  readonly fmt = inject(FormatService);
  private readonly prodTheme = inject(ProductThemeService);
  private readonly chart = inject(ChartService);

  @ViewChild('inputImporte') private inputImporte?: ElementRef<HTMLInputElement>;

  nuevoImporte = '';
  nuevaNota = '';
  nuevaFecha = fechaDefectoParaMes(mesHoyIso());
  nuevaCategoriaId: number | null = null;
  nuevoEsFijo = false;
  readonly errorAlta = signal<string | null>(null);

  readonly indiceMesActual = computed<number>(() => {
    const lista = this.gastosStore.mesesDisponibles();
    return lista.indexOf(this.gastosStore.mesActivo());
  });

  readonly ahorroMesPatrimonio = computed<number | null>(() => {
    const mes = this.gastosStore.mesActivo();
    const rm = this.portfolioStore.datos()?.resumenMensual;
    if (!rm || !rm.length) return null;
    const match = rm.find((x) => x.mes === mes);
    if (!match) return null;
    return match.aportado + match.nuevo;
  });

  readonly evolucionTieneDatos = computed<boolean>(() =>
    this.gastosStore.evolucion().some((p) => p.total > 0)
  );

  readonly teaserEvolucionTexto = computed<string>(() => {
    const n = this.gastosStore.evolucionTeaser()?.mesesConDatos ?? 0;
    if (n > 0) {
      return `Ya tienes datos en ${n} ${n === 1 ? 'mes' : 'meses'} de los últimos 12.`;
    }
    return '';
  });

  constructor() {
    effect(() => {
      const activas = this.gastosStore.categoriasActivas();
      if (activas.length && (!this.nuevaCategoriaId || !activas.some((c) => c.id === this.nuevaCategoriaId))) {
        this.nuevaCategoriaId = activas[0].id;
      }
    });

    effect(() => {
      const mes = this.gastosStore.mesActivo();
      this.nuevaFecha = fechaDefectoParaMes(mes);
    });
  }

  ngOnInit(): void {
    this.portfolioStore.tabActiva.set('gastos');
    if (!this.gastosStore.cargado() && !this.gastosStore.cargando()) {
      void this.gastosStore.cargarMes();
    }
  }

  colorSlot(slot: number): string {
    return this.prodTheme.colorDeSlot(slot, this.portfolioStore.tema() === 'oscuro');
  }

  categoriaDe(id: number) {
    return this.gastosStore.mapaCategorias().get(id) ?? null;
  }

  tienePresupuestos(lista: DesgloseCategoriaGasto[]): boolean {
    return lista.some((x) => x.presupuestoMensual !== null && x.presupuestoMensual > 0);
  }

  anchoBarra(row: DesgloseCategoriaGasto): number {
    if (this.auth.esPro() && row.progresoPresupuesto !== null) {
      return Math.min(100, Math.max(0, row.progresoPresupuesto * 100));
    }
    return Math.min(100, Math.max(0, row.pesoPct * 100));
  }

  navegarMes(delta: number): void {
    const lista = this.gastosStore.mesesDisponibles();
    const nextIdx = this.indiceMesActual() + delta;
    if (nextIdx >= 0 && nextIdx < lista.length) {
      void this.seleccionarMes(lista[nextIdx]);
    }
  }

  async seleccionarMes(mes: string): Promise<void> {
    this.gastosStore.limpiarFiltros();
    await this.gastosStore.cargarMes(mes);
  }

  async anotarRapido(): Promise<void> {
    if (this.gastosStore.guardando()) return;
    const raw = this.nuevoImporte.trim().replace(/\s+/g, '').replace('€', '');
    const norm =
      raw.includes(',') && raw.includes('.')
        ? raw.replace(/\./g, '').replace(',', '.')
        : raw.replace(',', '.');
    const importe = Number(norm);
    if (!Number.isFinite(importe) || importe <= 0) {
      this.errorAlta.set('Introduce un importe mayor que 0.');
      return;
    }
    if (!this.nuevaCategoriaId) {
      this.errorAlta.set('Elige una categoría.');
      return;
    }
    this.errorAlta.set(null);

    const ok = await this.gastosStore.crearGasto({
      categoriaId: this.nuevaCategoriaId,
      fecha: this.nuevaFecha || fechaDefectoParaMes(this.gastosStore.mesActivo()),
      importe,
      nota: this.nuevaNota.trim(),
      esRecurrente: this.nuevoEsFijo,
      mesVista: this.gastosStore.mesActivo(),
    });
    if (ok) {
      this.nuevoImporte = '';
      this.nuevaNota = '';
      this.inputImporte?.nativeElement.focus();
    }
  }

  pedirBorrar(g: GastoItem): void {
    const catNom = this.categoriaDe(g.categoriaId)?.nombre || 'Gasto';
    const desc = g.nota ? `«${g.nota}»` : `${catNom} (${this.fmt.eur(g.importe, 2)})`;
    this.portfolioStore.pedirConfirmacion({
      titulo: 'Eliminar gasto',
      mensaje: `¿Seguro que quieres eliminar ${desc}? Esta acción no se puede deshacer.`,
      textoConfirmar: 'Eliminar',
      peligro: true,
      accion: async () => {
        await this.gastosStore.eliminarGasto(g.id);
      },
    });
  }

  readonly renderDonutFn = computed<ChartRenderFn>(() => {
    const res = this.gastosStore.resumen();
    const privado = this.portfolioStore.modoPrivado();
    const oscuro = this.portfolioStore.tema() === 'oscuro';
    return (el: HTMLElement) => {
      if (!res) return;
      const datos = res.porCategoria
        .filter((c) => c.total > 0)
        .map((c) => ({
          id: String(c.categoriaId),
          nombre: c.nombre,
          valor: c.total,
          color: this.prodTheme.colorDeSlot(c.slot, oscuro),
        }));
      this.chart.donut(el, {
        datos,
        centroSub: 'Total',
        centroValor: privado ? '••••' : this.fmt.eurCompacto(res.total),
        alto: 220,
        onSelect: (d) => {
          const cid = Number(d.id);
          if (Number.isFinite(cid) && cid > 0) {
            this.gastosStore.alternarFiltroCategoria(cid);
          }
        },
      });
    };
  });

  readonly renderEvolucionFn = computed<ChartRenderFn>(() => {
    const evo = this.gastosStore.evolucion();
    const oscuro = this.portfolioStore.tema() === 'oscuro';
    const colFijos = this.prodTheme.colorDeSlot(1, oscuro);
    const colVars = this.prodTheme.colorDeSlot(4, oscuro);
    return (el: HTMLElement) => {
      if (!evo.length) return;
      this.chart.barrasApiladas(el, {
        categorias: evo.map((p) => p.mes),
        series: [
          { nombre: 'Fijos', color: colFijos, valores: evo.map((p) => p.fijos) },
          { nombre: 'Variables', color: colVars, valores: evo.map((p) => p.variables) },
        ],
        alto: 250,
      });
    };
  });
}
