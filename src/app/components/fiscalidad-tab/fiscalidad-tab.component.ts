import {
  LoadErrorCardComponent,
  SectionSkeletonComponent,
  TabSkeletonComponent,
} from '../skeleton/skeleton.component';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PortfolioStoreService } from '../../services/portfolio-store.service';
import { FormatService } from '../../services/format.service';
import { ChartRenderFn, ChartService } from '../../services/chart.service';
import { SvgChartComponent } from '../svg-chart/svg-chart.component';
import { IconComponent } from '../icon/icon.component';
import { ProGateComponent } from '../shared/pro-gate.component';
import { ResumenFiscalAnual } from '../../models/portfolio.model';

@Component({
  selector: 'cap-fiscalidad-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TabSkeletonComponent,
    SectionSkeletonComponent,
    LoadErrorCardComponent,
    RouterLink,
    SvgChartComponent,
    IconComponent,
    ProGateComponent,
  ],
  template: `
    @if (store.cargandoDatos()) {
      <cap-tab-skeleton />
    } @else if (store.errorCargaInicial(); as err) {
      <cap-load-error-card [mensaje]="err" (reintentar)="store.reintentarCargaInicial()" />
    } @else if (!store.datos()) {
      <cap-tab-skeleton />
    } @else if (store.datos(); as d) {
      <section class="panel-card bloque-seccion">
        <div class="fis-subnav">
          <div>
            <span class="hero-kicker">Planificación y Rentas</span>
            <h2 class="card-title">Fiscalidad IRPF y Dividendos</h2>
          </div>

          <div class="seg-group" role="tablist" aria-label="Vista fiscal">
            <button
              type="button"
              role="tab"
              class="seg-btn"
              [class.on]="subVista() === 'irpf'"
              [attr.aria-selected]="subVista() === 'irpf'"
              (click)="subVista.set('irpf')"
            >
              Fiscalidad IRPF
            </button>
            <button
              type="button"
              role="tab"
              class="seg-btn"
              [class.on]="subVista() === 'dividendos'"
              [attr.aria-selected]="subVista() === 'dividendos'"
              (click)="subVista.set('dividendos')"
            >
              Dividendos y Rentas
            </button>
          </div>
        </div>
      </section>

      @if (subVista() === 'irpf') {
        @if (d.fiscalidad; as fis) {
          <section class="panel-card bloque-seccion">
            <div class="card-header">
              <div>
                <h3 class="card-title">Resumen fiscal por ejercicio (IRPF Base del Ahorro)</h3>
                <p class="card-sub">{{ subtituloRegimen() }}</p>
              </div>

              @if (store.esPro() && fis.porAnio?.length) {
                <div class="seg-group" role="group" aria-label="Seleccionar ejercicio fiscal">
                  @for (r of fis.porAnio; track r.anio) {
                    <button
                      type="button"
                      class="seg-btn"
                      [class.on]="resumenAnioActivo()?.anio === r.anio"
                      (click)="anioSeleccionado.set(r.anio)"
                    >
                      {{ r.anio }}
                    </button>
                  }
                </div>
              }
            </div>

            @if (fis.regimen; as reg) {
              <div class="regimen-bar">
                <span
                  class="regimen-badge"
                  [class.regimen-badge--foral]="reg.esForal"
                  [class.regimen-badge--extranjero]="!reg.soportado"
                >
                  <cap-icon name="shield" [size]="14" />
                  <span>{{ reg.nombre }}</span>
                </span>
                <a
                  [routerLink]="['/ajustes']"
                  fragment="aj-cuenta"
                  class="btn-fantasma btn-sm"
                >
                  Cambiar provincia / ajustes fiscales
                </a>
              </div>

              @if (reg.sinConfigurar) {
                <div class="xray-alerta fisc-alerta" role="note">
                  <cap-icon name="info" [size]="15" />
                  <span>
                    Aún no has indicado tu provincia de residencia fiscal. Se está aplicando
                    Territorio Común (AEAT) por defecto; si resides en País Vasco o Navarra,
                    cámbiala en tu perfil para aplicar el Régimen Foral.
                  </span>
                </div>
              }

              @if (!reg.soportado) {
                <div class="xray-alerta fisc-alerta" role="note">
                  <cap-icon name="info" [size]="15" />
                  <span>
                    Estás configurado como residente fuera de España: se muestran tus ganancias,
                    pérdidas FIFO y dividendos brutos sin aplicar cuotas de IRPF español.
                  </span>
                </div>
              }
            }

            <cap-pro-gate
              feature="fiscalidad_pro"
              titulo="Desglose fiscal IRPF completo y tabla FIFO"
              [teaser]="teaserFiscal()"
              descripcion="Accede al cálculo anual exacto adaptado a tu hacienda (Común AEAT o Foral País Vasco/Navarra), compensación de pérdidas, arrastre de 4 años y operaciones FIFO."
              [ocultarPreview]="true"
              class="fisc-gate-top"
            >
              @if (resumenAnioActivo(); as res) {
                <div class="kpis-grid kpis-4">
                  <article class="kpi-card">
                    <span class="kpi-label">Saldo ganancias / pérdidas</span>
                    <div
                      class="kpi-val valor-privado"
                      [class.pos]="fmt.claseSigno(res.saldoGananciasPerdidas) === 'pos'"
                      [class.neg]="fmt.claseSigno(res.saldoGananciasPerdidas) === 'neg'"
                    >
                      {{ fmt.eurSigno(res.saldoGananciasPerdidas ?? 0, 2) }}
                    </div>
                    <span class="kpi-sub valor-privado">
                      +{{ fmt.eur(res.ganancias ?? 0, 0) }} ganancias · -{{
                        fmt.eur(res.perdidas ?? 0, 0)
                      }}
                      pérdidas
                      @if ((res.perdidasAnterioresAplicadas ?? 0) > 0) {
                        · Arrastre aplicado: {{ fmt.eur(res.perdidasAnterioresAplicadas ?? 0, 0) }}
                      }
                    </span>
                  </article>

                  <article class="kpi-card">
                    <span class="kpi-label">Dividendos brutos</span>
                    <div class="kpi-val valor-privado">
                      {{ fmt.eur(res.dividendosBrutos ?? 0, 2) }}
                    </div>
                    <span class="kpi-sub valor-privado">
                      Retenciones: {{ fmt.eur(res.retenciones ?? 0, 2) }}
                      @if ((res.exencionDividendosAplicada ?? 0) > 0) {
                        · Exento (acciones): {{ fmt.eur(res.exencionDividendosAplicada ?? 0, 0) }}
                      }
                      @if ((res.compensacionAplicada ?? 0) > 0) {
                        · Compensado {{ fmt.eur(res.compensacionAplicada ?? 0, 0) }}
                      }
                    </span>
                  </article>

                  <article class="kpi-card">
                    <span class="kpi-label">Impuesto estimado IRPF</span>
                    <div class="kpi-val valor-privado">
                      {{ res.impuestoEstimado !== null ? fmt.eur(res.impuestoEstimado, 2) : '—' }}
                    </div>
                    <span class="kpi-sub valor-privado">
                      @if (res.baseAhorroNeta !== null) {
                        Base ahorro: {{ fmt.eur(res.baseAhorroNeta, 0) }}
                        @if (res.cuotaDiferencial !== null) {
                          · Dif.:
                          <strong
                            [class.pos]="res.cuotaDiferencial < 0"
                            [class.neg]="res.cuotaDiferencial > 0"
                          >
                            {{ fmt.eurSigno(res.cuotaDiferencial, 2) }}
                          </strong>
                        }
                      } @else {
                        No aplica IRPF español
                      }
                    </span>
                  </article>

                  <article class="kpi-card">
                    <span class="kpi-label">Patrimonio neto tras impuestos latentes</span>
                    <div class="kpi-val valor-privado">
                      {{
                        fis.plusvaliaLatente.patrimonioNetoFiscal !== null
                          ? fmt.eur(fis.plusvaliaLatente.patrimonioNetoFiscal, 0)
                          : '—'
                      }}
                    </div>
                    <span class="kpi-sub valor-privado">
                      Latente: {{ fmt.eurSigno(fis.plusvaliaLatente.bruta, 0) }}
                      @if (fis.plusvaliaLatente.impuestoSiLiquidaHoy !== null) {
                        · IRPF si liquidas:
                        {{ fmt.eur(fis.plusvaliaLatente.impuestoSiLiquidaHoy, 0) }}
                      }
                    </span>
                  </article>
                </div>

                @if (
                  (res.exencionDividendosAplicada ?? 0) > 0 ||
                  ((res.perdidaArrastrable4Anios ?? 0) > 0 &&
                    (fis.perdidasPendientes?.total ?? 0) <= 0)
                ) {
                  <div class="xray-alerta fisc-alerta-top" role="note">
                    <cap-icon name="info" [size]="15" />
                    <span>
                      @if ((res.exencionDividendosAplicada ?? 0) > 0) {
                        <strong>Exención foral aplicada:</strong>&#32;<span class="valor-privado">{{
                          fmt.eur(res.exencionDividendosAplicada ?? 0, 2)
                        }}</span>
                        exentos sobre dividendos de acciones directas (excluye fondos y ETFs).
                      }
                      @if (
                        (res.perdidaArrastrable4Anios ?? 0) > 0 &&
                        (fis.perdidasPendientes?.total ?? 0) <= 0
                      ) {
                        <strong> Pérdida arrastrable (4 años):</strong>&#32;<span
                          class="valor-privado"
                          >{{ fmt.eur(res.perdidaArrastrable4Anios ?? 0, 2) }}</span
                        >
                        pendientes de compensar con ganancias futuras.
                      }
                    </span>
                  </div>
                }

                @if ((fis.perdidasPendientes?.total ?? 0) > 0) {
                  <div class="xray-alerta fisc-alerta-top" role="note">
                    <cap-icon name="info" [size]="15" />
                    <span>
                      <strong>Pérdidas pendientes de compensar (arrastre 4 años):</strong>&#32;<strong
                        class="mono valor-privado"
                        >{{ fmt.eur(fis.perdidasPendientes!.total, 2) }}</strong
                      >&#32;·&#32;@for (
                        pp of fis.perdidasPendientes!.porAnio;
                        track pp.anio;
                        let ultimo = $last
                      ) {<span>{{ pp.anio }}: <span class="mono valor-privado">{{ fmt.eur(pp.importe, 2) }}</span> (hasta {{ pp.caducaAnio }}){{ ultimo ? '' : ' · ' }}</span>}
                    </span>
                  </div>
                }

                <div
                  class="tabla-scroll fisc-tabla-ops"
                  tabindex="0"
                  role="region"
                  aria-label="Operaciones de venta con impacto fiscal FIFO"
                >
                  <table class="tabla-datos">
                    <thead>
                      <tr>
                        <th>Fecha</th>
                        <th>Producto</th>
                        <th class="num">Días tenencia</th>
                        <th class="num">Importe venta</th>
                        <th class="num">Coste FIFO</th>
                        <th class="num">Plusvalía</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (op of res.operaciones; track $index) {
                        <tr>
                          <td class="mono">{{ fmt.fechaCorta(op.fecha) }}</td>
                          <td>
                            <strong>{{ op.productoNombre }}</strong>
                            <small class="muted fisc-op-titulos">
                              {{ fmt.num(op.unidades, 4) }} títulos
                              @if (op.fechaAdquisicionMin) {
                                · desde {{ fmt.fechaCorta(op.fechaAdquisicionMin) }}
                              }
                            </small>
                          </td>
                          <td class="num mono">
                            {{
                              op.diasTenencia !== null ? fmt.entero(op.diasTenencia) + ' d' : '—'
                            }}
                          </td>
                          <td class="num mono valor-privado">{{ fmt.eur(op.importeVenta, 2) }}</td>
                          <td class="num mono valor-privado">{{ fmt.eur(op.costeFifo, 2) }}</td>
                          <td
                            class="num mono valor-privado"
                            [class.pos]="fmt.claseSigno(op.plusvalia) === 'pos'"
                            [class.neg]="fmt.claseSigno(op.plusvalia) === 'neg'"
                          >
                            <strong>{{ fmt.eurSigno(op.plusvalia, 2) }}</strong>
                          </td>
                        </tr>
                      } @empty {
                        <tr>
                          <td colspan="6" class="vacio-celda">
                            No hay ventas con impacto fiscal registradas en {{ res.anio }}.
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              } @else {
                <p class="vacio-celda">
                  Aún no hay operaciones fiscales (ventas o dividendos) registradas.
                </p>
                <div class="kpis-grid fisc-vacio-kpis">
                  <article class="kpi-card">
                    <span class="kpi-label">Patrimonio neto tras impuestos latentes</span>
                    <div class="kpi-val valor-privado">
                      {{
                        fis.plusvaliaLatente.patrimonioNetoFiscal !== null
                          ? fmt.eur(fis.plusvaliaLatente.patrimonioNetoFiscal, 0)
                          : '—'
                      }}
                    </div>
                    <span class="kpi-sub valor-privado">
                      Plusvalía latente: {{ fmt.eurSigno(fis.plusvaliaLatente.bruta, 0) }}
                      @if (fis.plusvaliaLatente.impuestoSiLiquidaHoy !== null) {
                        · IRPF estimado si liquidas hoy:
                        {{ fmt.eur(fis.plusvaliaLatente.impuestoSiLiquidaHoy, 0) }}
                      }
                    </span>
                  </article>
                </div>
              }
            </cap-pro-gate>

            <p class="fis-nota-legal">
              {{ notaLegalRegimen() }}
            </p>
          </section>

          @defer (on viewport; prefetch on idle) {
            <section class="panel-card bloque-seccion">
              <div class="card-header">
                <div>
                  <h3 class="card-title">Oportunidades de Tax-Loss Harvesting</h3>
                <p class="card-sub">
                  {{
                    fis.regimen?.pctCompensacionDividendos === 0
                      ? 'Posiciones con minusvalías latentes superiores a 50 €. En País Vasco las pérdidas patrimoniales solo compensan ganancias patrimoniales (este año y los 4 siguientes), no dividendos.'
                      : 'Posiciones con minusvalías latentes superiores a 50 € susceptibles de compensar ganancias o hasta el 25 % de rendimientos del capital mobiliario.'
                  }}
                </p>
              </div>
            </div>

            <cap-pro-gate
              feature="fiscalidad_pro"
              titulo="Detalle de oportunidades Tax-Loss Harvesting"
              [teaser]="teaserTlh()"
              descripcion="Consulta qué posiciones exactas acumulan minusvalías aflorables y su ahorro fiscal estimado respetando la regla antiaplicación de los 2 meses."
              [ocultarPreview]="true"
              [compacto]="true"
            >
              <div class="xray-alerta fisc-alerta-bottom" role="note">
                <cap-icon name="alert" [size]="15" />
                <span>
                  <strong>Regla antiaplicación de los 2 meses (LIRPF):</strong> si vendes un activo
                  con pérdidas para aflorar la minusvalía fiscal, no podrás volver a adquirir el
                  mismo activo ni valores homogéneos durante los 2 meses anteriores o posteriores a
                  la venta.
                </span>
              </div>

              @if (fis.taxLossHarvesting?.length) {
                <div class="fis-tlh-grid">
                  @for (item of fis.taxLossHarvesting; track item.id) {
                    <article class="fis-tlh-card">
                      <div class="fis-tlh-cab">
                        <strong>{{ item.nombre }}</strong>
                        <span class="mono neg valor-privado">
                          -{{ fmt.eur(item.minusvaliaLatente, 0) }}
                        </span>
                      </div>
                      <div class="fis-tlh-datos">
                        <span class="valor-privado">Valor: {{ fmt.eur(item.valor, 0) }}</span>
                        <span class="valor-privado">Aportado: {{ fmt.eur(item.aportado, 0) }}</span>
                      </div>
                      <div class="fis-tlh-datos">
                        <span>
                          {{
                            item.soloCompensaGanancias
                              ? 'Solo compensa ganancias:'
                              : 'Ahorro fiscal est.:'
                          }}
                        </span>
                        <strong class="mono pos valor-privado">
                          {{
                            item.ahorroFiscalEstimado !== null
                              ? '~' + fmt.eur(item.ahorroFiscalEstimado, 0)
                              : '—'
                          }}
                        </strong>
                      </div>
                      @if (item.ahorroFiscalEstimado !== null && tipoBaseAhorro() > 0) {
                        <small class="muted" style="font-size: 0.74rem">
                          Al {{ fmt.num(tipoBaseAhorro(), 0) }} % base ahorro · hasta 31 dic
                        </small>
                      }
                    </article>
                  }
                </div>
              } @else {
                <p class="vacio-celda">
                  No tienes posiciones con minusvalías latentes relevantes en este momento.
                </p>
              }
            </cap-pro-gate>
          </section>
          } @placeholder {
            <cap-section-skeleton class="bloque-seccion" variant="cards" [minHeight]="240" />
          } @loading (after 50ms; minimum 200ms) {
            <cap-section-skeleton class="bloque-seccion" variant="cards" [minHeight]="240" />
          } @error {
            <div class="defer-error-card bloque-seccion" role="alert">
              <span>No se pudieron cargar las oportunidades de Tax-Loss Harvesting.</span>
            </div>
          }
        } @else {
          <section class="panel-card vacio-bloque">
            <h3>Datos fiscales no disponibles</h3>
            <p>
              Actualiza la valoración o guarda un movimiento para recalcular el informe fiscal FIFO.
            </p>
          </section>
        }
      }

      @if (subVista() === 'dividendos') {
        @if (d.dividendos; as div) {
          @if (div.ingresosPasivos; as pas) {
            @if (pas.anualTotal > 0 && (pas.interesesRentaFija > 0 || pas.alquileresAnuales > 0)) {
              <section class="panel-card bloque-seccion">
                <div class="card-header">
                  <div>
                    <h3 class="card-title">Ingresos pasivos consolidados (estimación anual)</h3>
                    <p class="card-sub">
                      Suma de dividendos (últimos 12m), intereses de renta fija/cuentas remuneradas
                      y alquileres brutos.
                    </p>
                  </div>
                </div>

                <div class="kpis-grid kpis-4">
                  <article class="kpi-card">
                    <span class="kpi-label">Total ingresos pasivos / año</span>
                    <div class="kpi-val pos valor-privado">
                      {{ fmt.eur(pas.anualTotal, 0) }}/año
                    </div>
                    <span class="kpi-sub valor-privado">
                      Media: {{ fmt.eur(pas.mediaMensual, 0) }}/mes
                    </span>
                  </article>
                  <article class="kpi-card">
                    <span class="kpi-label">Dividendos (12m)</span>
                    <div class="kpi-val valor-privado">{{ fmt.eur(pas.dividendos12m, 0) }}</div>
                    <span class="kpi-sub">Acciones y ETFs de distribución</span>
                  </article>
                  <article class="kpi-card">
                    <span class="kpi-label">Intereses renta fija / cuentas</span>
                    <div class="kpi-val valor-privado">
                      {{ fmt.eur(pas.interesesRentaFija, 0) }}
                    </div>
                    <span class="kpi-sub">Bonos, depósitos y cuentas con TAE</span>
                  </article>
                  <article class="kpi-card">
                    <span class="kpi-label">Alquileres brutos</span>
                    <div class="kpi-val valor-privado">{{ fmt.eur(pas.alquileresAnuales, 0) }}</div>
                    <span class="kpi-sub">Inmuebles en arrendamiento</span>
                  </article>
                </div>
              </section>
            }
          }

          <section class="panel-card bloque-seccion">
            <div class="kpis-grid kpis-4">
              <article class="kpi-card">
                <span class="kpi-label">Últimos 12 meses (bruto)</span>
                <div class="kpi-val valor-privado">{{ fmt.eur(div.ultimos12Meses, 2) }}</div>
                <span class="kpi-sub valor-privado">
                  Año en curso: {{ fmt.eur(div.anioActual, 2) }}
                </span>
              </article>

              <article class="kpi-card">
                <span class="kpi-label">Media mensual (12m)</span>
                <div class="kpi-val valor-privado">{{ fmt.eur(div.mediaMensual12m, 2) }}/mes</div>
                <span class="kpi-sub valor-privado">
                  Histórico neto: {{ fmt.eur(div.totalNetoHistorico, 2) }}
                </span>
              </article>

              <article class="kpi-card">
                <span class="kpi-label">Dividend Yield</span>
                <div class="kpi-val">
                  {{ fmt.pct(div.yieldSobreInversion ?? div.yieldCartera, 2) }}
                </div>
                <span class="kpi-sub">
                  @if (div.yieldSobreInversion !== undefined) {
                    Sobre cartera financiera
                    @if (Math.abs(div.yieldSobreInversion - div.yieldCartera) > 0.0005) {
                      · {{ fmt.pct(div.yieldCartera, 2) }} s/ patrimonio neto
                    }
                  } @else {
                    Sobre valor actual de la cartera
                  }
                </span>
              </article>

              <article class="kpi-card">
                <span class="kpi-label">Yield on Cost</span>
                <div class="kpi-val pos">{{ fmt.pct(div.yieldOnCost, 2) }}</div>
                <span class="kpi-sub">Sobre el capital neto aportado</span>
              </article>
            </div>
          </section>

          @defer (on viewport; prefetch on idle) {
            <cap-pro-gate
              feature="dividendos_pro"
              titulo="Histórico, calendario de cobros y desglose por producto"
              descripcion="Visualiza tus dividendos de los últimos 24 meses, previsión de próximos 12 meses (dividendos, cupones y alquileres) y Yield on Cost por activo."
              [ocultarPreview]="true"
              class="fisc-gate-bottom"
            >
            <div class="fis-graficos-grid bloque-seccion">
              <section class="panel-card">
                <div class="card-header">
                  <div>
                    <h3 class="card-title">Dividendos mensuales (últimos 24 meses)</h3>
                    <p class="card-sub">Ingresos brutos mes a mes</p>
                  </div>
                </div>
                @if (div.porMes?.length) {
                  <cap-svg-chart
                    [renderFn]="renderDividendosMensualesFn()"
                    [minHeight]="240"
                    ariaLabel="Gráfico de barras de dividendos brutos mensuales en los últimos 24 meses"
                  />
                } @else {
                  <p class="vacio-celda">Aún no hay dividendos registrados para graficar.</p>
                }
              </section>

              <section class="panel-card">
                <div class="card-header">
                  <div>
                    <h3 class="card-title">Dividendos por año</h3>
                    <p class="card-sub">Evolución anual acumulada (bruto)</p>
                  </div>
                </div>
                @if (div.porAnio?.length) {
                  <cap-svg-chart
                    [renderFn]="renderDividendosAnualesFn()"
                    [minHeight]="240"
                    ariaLabel="Gráfico de barras de dividendos brutos anuales"
                  />
                } @else {
                  <p class="vacio-celda">Aún no hay historial anual de dividendos.</p>
                }
              </section>
            </div>

            @if (div.proximosCobros?.length) {
              <section class="panel-card bloque-seccion">
                <div class="card-header">
                  <div>
                    <h3 class="card-title">Calendario estimado de próximos cobros (12 meses)</h3>
                    <p class="card-sub">
                      Previsión combinada de dividendos recurrentes, cupones/vencimientos de renta
                      fija y alquileres.
                    </p>
                  </div>
                </div>

                @if (div.proximosCobrosPorMes?.length) {
                  <div class="fisc-cobros-chart">
                    <cap-svg-chart
                      [renderFn]="renderProximosCobrosMesFn()"
                      [minHeight]="220"
                      ariaLabel="Gráfico de barras de cobros pasivos estimados para los próximos 12 meses"
                    />
                  </div>
                }

                <div
                  class="tabla-scroll"
                  tabindex="0"
                  role="region"
                  aria-label="Calendario de próximos cobros pasivos estimados"
                >
                  <table class="tabla-datos">
                    <thead>
                      <tr>
                        <th>Fecha est.</th>
                        <th>Producto / Activo</th>
                        <th>Tipo</th>
                        <th>Detalle</th>
                        <th class="num">Importe est.</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (c of div.proximosCobros.slice(0, 24); track $index) {
                        <tr>
                          <td class="mono">{{ fmt.fechaCorta(c.fecha) }}</td>
                          <td>
                            <strong>{{ c.productoNombre }}</strong>
                          </td>
                          <td>
                            <span
                              class="tag"
                              [class.cobro-badge-div]="c.tipo === 'dividendo'"
                              [class.cobro-badge-rf]="
                                c.tipo === 'cupon' || c.tipo === 'vencimiento'
                              "
                              [class.cobro-badge-alq]="c.tipo === 'alquiler'"
                            >
                              {{ etiquetaTipoCobro(c.tipo) }}
                            </span>
                          </td>
                          <td class="muted">
                            {{
                              c.nota || (c.confianza === 'contractual' ? 'Contractual' : 'Estimado')
                            }}
                          </td>
                          <td class="num mono pos valor-privado">
                            <strong>+{{ fmt.eur(c.importeEstimado, 2) }}</strong>
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              </section>
            }

            <section class="panel-card bloque-seccion">
              <div class="card-header">
                <div>
                  <h3 class="card-title">Desglose de dividendos por producto</h3>
                  <p class="card-sub">
                    Total histórico bruto:
                    <strong class="valor-privado">{{ fmt.eur(div.totalHistorico, 2) }}</strong>
                    · Neto tras retenciones:
                    <strong class="valor-privado">{{ fmt.eur(div.totalNetoHistorico, 2) }}</strong>
                  </p>
                </div>
              </div>

              <div
                class="tabla-scroll"
                tabindex="0"
                role="region"
                aria-label="Desglose de dividendos por producto"
              >
                <table class="tabla-datos">
                  <thead>
                    <tr>
                      <th>Producto</th>
                      <th class="num">Bruto</th>
                      <th class="num">Retención</th>
                      <th class="num">Neto</th>
                      <th class="num">Yield</th>
                      <th class="num">Yield on Cost</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (p of div.porProducto; track p.id) {
                      <tr>
                        <td>
                          <div class="celda-prod-nombre">
                            <span class="dot" [style.background]="p.color || '#10b981'"></span>
                            <span>{{ p.nombre }}</span>
                          </div>
                        </td>
                        <td class="num mono valor-privado">{{ fmt.eur(p.bruto, 2) }}</td>
                        <td class="num mono muted valor-privado">
                          {{ fmt.eur(Math.max(0, p.bruto - p.neto), 2) }}
                        </td>
                        <td class="num mono pos valor-privado">
                          <strong>{{ fmt.eur(p.neto, 2) }}</strong>
                        </td>
                        <td class="num mono">
                          {{ p.yieldActual !== null ? fmt.pct(p.yieldActual, 2) : '—' }}
                        </td>
                        <td class="num mono">
                          {{ p.yieldOnCost !== null ? fmt.pct(p.yieldOnCost, 2) : '—' }}
                        </td>
                      </tr>
                    } @empty {
                      <tr>
                        <td colspan="6" class="vacio-celda">
                          No has registrado ningún dividendo todavía.
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </section>
          </cap-pro-gate>
          } @placeholder {
            <cap-section-skeleton class="bloque-seccion" variant="split" [minHeight]="320" />
          } @loading (after 50ms; minimum 200ms) {
            <cap-section-skeleton class="bloque-seccion" variant="split" [minHeight]="320" />
          } @error {
            <div class="defer-error-card bloque-seccion" role="alert">
              <span>No se pudieron cargar los gráficos y cobros de dividendos.</span>
            </div>
          }
        } @else {
          <section class="panel-card vacio-bloque">
            <h3>Resumen de dividendos no disponible</h3>
            <p>Actualiza la valoración de la cartera para generar el informe de dividendos.</p>
          </section>
        }
      }
    }
  `,
})
export class FiscalidadTabComponent {
  readonly store = inject(PortfolioStoreService);
  readonly fmt = inject(FormatService);
  private readonly chart = inject(ChartService);
  protected readonly Math = Math;

  readonly subVista = signal<'irpf' | 'dividendos'>('irpf');
  readonly anioSeleccionado = signal<string>('');

  readonly resumenAnioActivo = computed<ResumenFiscalAnual | null>(() => {
    const lista = this.store.datos()?.fiscalidad?.porAnio || [];
    if (!lista.length) return null;
    const sel = this.anioSeleccionado();
    return lista.find((r) => r.anio === sel) || lista[0];
  });

  readonly tipoBaseAhorro = computed<number>(() => {
    const tramos = this.resumenAnioActivo()?.tramosAplicados;
    if (tramos?.length && typeof tramos[0]?.[1] === 'number') {
      return tramos[0][1] <= 1 ? tramos[0][1] * 100 : tramos[0][1];
    }
    const cod = this.store.datos()?.fiscalidad?.regimen?.codigo;
    return cod === 'navarra' ? 20 : 19;
  });

  readonly subtituloRegimen = computed<string>(() => {
    const reg = this.store.datos()?.fiscalidad?.regimen;
    if (!reg) {
      return 'Cálculo FIFO sobre ventas realizadas, compensación de pérdidas con dividendos e impacto fiscal latente.';
    }
    if (!reg.soportado) {
      return 'Resumen de operaciones FIFO y dividendos brutos (sin cálculo de cuota IRPF española).';
    }
    if (reg.pctCompensacionDividendos === 0) {
      return 'Cálculo FIFO adaptado a Régimen Foral: exención de hasta 1.500 €/año en dividendos de acciones directas y sin compensación cruzada de pérdidas con dividendos (arrastre 4 años).';
    }
    return `Cálculo FIFO sobre ventas realizadas, compensación de pérdidas con dividendos (hasta ${Math.round(reg.pctCompensacionDividendos * 100)} %) e impacto fiscal latente.`;
  });

  readonly teaserFiscal = computed<string>(() => {
    const fis = this.store.datos()?.fiscalidad;
    const anios = fis?.porAnio?.length || 0;
    const ops = (fis?.porAnio || []).reduce(
      (acc, a) => acc + (a.numOperaciones ?? a.operaciones?.length ?? 0),
      0,
    );
    if (anios > 0) {
      return `${anios} ${anios === 1 ? 'ejercicio' : 'ejercicios'} y ${ops} ${ops === 1 ? 'operación fiscal' : 'operaciones fiscales'} listas para revisar`;
    }
    return 'Plusvalía latente actual: ' + this.fmt.eurSigno(fis?.plusvaliaLatente?.bruta ?? 0, 0);
  });

  readonly teaserTlh = computed<string>(() => {
    const t = this.store.datos()?.fiscalidad?.tlhTeaser;
    if (!t || !t.cantidad) return '';
    const extra = t.ahorroEstimadoTotal
      ? ` (~${this.fmt.eur(t.ahorroEstimadoTotal, 0)} estimados)`
      : '';
    return `Hemos detectado ${t.cantidad} ${t.cantidad === 1 ? 'oportunidad' : 'oportunidades'} de Tax-Loss Harvesting${extra}`;
  });

  readonly notaLegalRegimen = computed<string>(() => {
    const reg = this.store.datos()?.fiscalidad?.regimen;
    const programa = reg?.programaOficial || 'Renta Web (AEAT)';
    if (reg && !reg.soportado) {
      return 'Estimación informativa de operaciones FIFO y dividendos brutos. Al residir fuera de España, consulta la normativa fiscal de tu país de residencia.';
    }
    return `Estimación orientativa según los tramos de la Base del Ahorro vigentes (${reg?.nombre || 'Territorio Común'}). Los traspasos entre fondos inscritos se procesan como operaciones fiscalmente neutras heredando el coste y la fecha FIFO de origen. No sustituye ${programa} ni asesoramiento fiscal profesional.`;
  });

  readonly renderDividendosMensualesFn = computed<ChartRenderFn>(() => {
    const div = this.store.datos()?.dividendos;
    const tema = this.store.tema();
    void tema;
    return (el: HTMLElement) => {
      const lista = div?.porMes || [];
      if (!lista.length) return;
      const etiquetas = lista.map((m, i) =>
        lista.length > 12 && i % 3 !== 0 && i !== lista.length - 1 ? '' : this.fmt.mesCorto(m.mes),
      );
      this.chart.barrasSimples(el, {
        etiquetas,
        valores: lista.map((m) => m.bruto),
        esPorcentaje: false,
        color: '#10b981',
        formatoValor: (v) => (v > 0 ? this.fmt.eur(v, 0) : ''),
        altura: 240,
      });
    };
  });

  readonly renderDividendosAnualesFn = computed<ChartRenderFn>(() => {
    const div = this.store.datos()?.dividendos;
    const tema = this.store.tema();
    void tema;
    return (el: HTMLElement) => {
      const lista = div?.porAnio || [];
      if (!lista.length) return;
      this.chart.barrasSimples(el, {
        etiquetas: lista.map((a) => a.anio),
        valores: lista.map((a) => a.bruto),
        esPorcentaje: false,
        color: '#10b981',
        formatoValor: (v) => this.fmt.eur(v, 2),
        altura: 240,
      });
    };
  });

  readonly renderProximosCobrosMesFn = computed<ChartRenderFn>(() => {
    const div = this.store.datos()?.dividendos;
    const tema = this.store.tema();
    void tema;
    return (el: HTMLElement) => {
      const lista = div?.proximosCobrosPorMes || [];
      if (!lista.length) return;
      this.chart.barrasSimples(el, {
        etiquetas: lista.map((m) => this.fmt.mesCorto(m.mes)),
        valores: lista.map((m) => m.total),
        esPorcentaje: false,
        color: '#38bdf8',
        formatoValor: (v) => (v > 0 ? this.fmt.eur(v, 0) : ''),
        altura: 220,
      });
    };
  });

  etiquetaTipoCobro(tipo: string): string {
    const mapa: Record<string, string> = {
      dividendo: 'Dividendo',
      cupon: 'Cupón / Interés',
      vencimiento: 'Vencimiento',
      alquiler: 'Alquiler',
    };
    return mapa[tipo] || tipo;
  }
}
