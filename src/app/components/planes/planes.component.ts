import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { AccionPlanPoc, BillingService } from '../../services/billing.service';
import { PortfolioStoreService } from '../../services/portfolio-store.service';
import { IconComponent } from '../icon/icon.component';
import {
  LoadErrorCardComponent,
  SpinnerComponent,
  TabSkeletonComponent,
} from '../skeleton/skeleton.component';
import { PlanCatalogo } from '../../models/portfolio.model';

const ETIQUETAS_FEATURE: Record<string, string> = {
  max_productos: 'Productos y carteras ilimitadas',
  precios_vivo: 'Precios en tiempo real',
  exportar_web: 'Exportación a informe web HTML offline',
  cartera_lote: 'Alta en bloque de carteras indexadas',
  importador_myinvestor: 'Importador automático CSV de MyInvestor',
  copias_historial: 'Historial completo de copias en nuestra base de datos',
  fiscalidad_pro: 'Fiscalidad IRPF completa (Común + Foral)',
  dividendos_pro: 'Dividendos y calendario de próximos 12 meses',
  xray_pro: 'X-Ray completo de países, sectores y divisas',
  rendimiento_pro: 'Analítica avanzada de rendimiento y estrés',
  especializados_pro: 'Renta fija, EPSV/pensiones, hipotecas y rebalanceo',
  proyeccion_pro: 'Proyección avanzada con escenarios e inflación',
  gastos_pro: 'Evolución 12m, presupuestos por categoría y exportación CSV de gastos',
};

@Component({
  selector: 'cap-planes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent, TabSkeletonComponent, LoadErrorCardComponent, SpinnerComponent],
  template: `
    @if (billing.cargando() && !planesLista().length) {
      <cap-tab-skeleton variant="planes" label="Cargando planes y suscripción…" />
    } @else if (billing.error() && !planesLista().length) {
      <cap-load-error-card
        titulo="No se pudieron cargar los planes"
        [mensaje]="billing.error()!"
        (reintentar)="billing.cargarEstado()"
      />
    } @else {
    <nav class="planes-crumb" aria-label="Ruta de navegación">
      <a [routerLink]="origenBreadcrumb().ruta">{{ origenBreadcrumb().etiqueta }}</a>
      <span class="planes-crumb-sep" aria-hidden="true">/</span>
      <span aria-current="page">Planes y suscripción</span>
    </nav>

    <header class="planes-head">
      <div class="planes-head-main">
        <h1 class="planes-title">Planes y suscripción</h1>
        <p class="planes-sub">
          Usa Brisma gratis con funciones esenciales o desbloquea fiscalidad completa, X-Ray y
          precios en tiempo real con Brisma Pro.
        </p>
        @if (featureEtiqueta(); as ftxt) {
          <p class="pro-gate-teaser">
            Has llegado aquí para desbloquear: {{ ftxt }}
          </p>
        }
      </div>

      <div class="planes-status">
        <div class="planes-status-item">
          <small>Plan actual</small>
          <strong [class.planes-status-warn]="store.suscripcion()?.estado === 'past_due'">
            {{ estadoLegible() }}
          </strong>
        </div>
        @if (renovacionInfo(); as ren) {
          <div class="planes-status-item">
            <small>{{ ren.etiqueta }}</small>
            <strong>{{ ren.valor }}</strong>
          </div>
        }
      </div>
    </header>

    @if (billing.error()) {
      <div class="auth-alert bloque-seccion" role="alert">
        <span>{{ billing.error() }}</span>
      </div>
    }

    <div class="planes-grid bloque-seccion">
      @for (p of planesLista(); track p.id) {
        <article
          class="plan-card"
          [class.plan-card--destacado]="p.destacado"
          [class.plan-card--actual]="esPlanActual(p.id)"
        >
          <div class="plan-card-head">
            <span
              class="plan-card-eyebrow"
              [class.plan-card-eyebrow--accent]="p.destacado"
            >
              {{ etiquetaSuperior(p) }}
            </span>
            <h2 class="plan-card-name">{{ p.nombre }}</h2>
            <div class="plan-card-price-row">
              <span class="plan-card-price">{{ precioCorto(p) }}</span>
              <span class="plan-card-period">{{ periodoCorto(p) }}</span>
            </div>
            <span class="plan-card-eq">{{ notaFacturacion(p) }}</span>
            <p class="plan-card-desc">{{ p.descripcion }}</p>
          </div>

          <div class="plan-card-action">
            @if (esPlanActual(p.id)) {
              <button type="button" class="btn-secundario" disabled>Plan actual</button>
            } @else if (p.id === 'free') {
              @if (store.esPro()) {
                <button type="button" class="btn-fantasma" disabled>
                  Incluido en tu plan Pro
                </button>
              } @else {
                <a routerLink="/patrimonio" class="btn-fantasma">Seguir en Gratis</a>
              }
            } @else {
              <button
                type="button"
                [class.btn-primario]="p.destacado"
                [class.btn-secundario]="!p.destacado"
                [disabled]="billing.cargando()"
                (click)="elegirPlan(p.id)"
              >
                @if (billing.cargando()) {
                  <cap-spinner [size]="15" label="Procesando" />
                }
                <span>{{
                  p.id === 'founding'
                    ? 'Elegir Plan Fundador'
                    : 'Elegir Pro Mensual'
                }}</span>
              </button>
            }
          </div>

          <div class="plan-card-divider" aria-hidden="true"></div>

          <ul class="plan-features">
            @for (feat of p.prestaciones; track feat) {
              <li>
                <cap-icon name="check" [size]="14" />
                <span>{{ feat }}</span>
              </li>
            }
          </ul>
        </article>
      }
    </div>

    <section class="panel-card bloque-seccion">
      <div class="card-header">
        <div>
          <h3 class="card-title">Comparativa detallada Gratis vs. Brisma Pro</h3>
          <p class="card-sub">
            Sin letra pequeña: tu copia de seguridad en JSON siempre es tuya y gratuita.
          </p>
        </div>
      </div>

      <div
        class="tabla-scroll"
        tabindex="0"
        role="region"
        aria-label="Comparativa de prestaciones Gratis frente a Brisma Pro"
      >
        <table class="tabla-datos tabla-comparativa">
          <thead>
            <tr>
              <th>Prestación</th>
              <th>Gratis</th>
              <th>Brisma Pro</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Productos activos</td>
              <td>Hasta 8 productos</td>
              <td><strong>Ilimitados + carteras en bloque</strong></td>
            </tr>
            <tr>
              <td>Cierre mensual</td>
              <td>Últimos 3 meses</td>
              <td><strong>Histórico completo</strong></td>
            </tr>
            <tr>
              <td>Mis gastos</td>
              <td>Últimos 3 meses, hasta 20 categorías y gastos fijos</td>
              <td><strong>Histórico completo, evolución 12m, presupuestos y CSV</strong></td>
            </tr>
            <tr>
              <td>Rentabilidad año a año (TWR)</td>
              <td>Incluida</td>
              <td><strong>Incluida</strong></td>
            </tr>
            <tr>
              <td>Precios en tiempo real</td>
              <td>No incluido</td>
              <td><strong>Incluido (cada 15 s)</strong></td>
            </tr>
            <tr>
              <td>Fiscalidad IRPF (Común + Foral País Vasco y Navarra)</td>
              <td>Régimen detectado y teaser</td>
              <td><strong>Completa: FIFO, exención 1.500 € PV, 4 años y TLH</strong></td>
            </tr>
            <tr>
              <td>Dividendos y calendario próximos 12m</td>
              <td>Total anual estimado</td>
              <td><strong>24m, por producto y calendario futuro</strong></td>
            </tr>
            <tr>
              <td>X-Ray consolidado</td>
              <td>Top 3 empresas</td>
              <td><strong>Top 15, países, sectores, divisas y alertas</strong></td>
            </tr>
            <tr>
              <td>Rendimiento Pro (Heatmap, Benchmark, Drawdown, Estrés)</td>
              <td>Vista previa</td>
              <td><strong>Completo</strong></td>
            </tr>
            <tr>
              <td>Especializados (Renta fija, EPSV/pensiones, hipotecas, rebalanceo)</td>
              <td>Resumen</td>
              <td><strong>Completo + simulador amortización</strong></td>
            </tr>
            <tr>
              <td>Importador automático MyInvestor (CSV)</td>
              <td>No incluido</td>
              <td><strong>Incluido</strong></td>
            </tr>
            <tr>
              <td>Plantilla Excel/CSV y Prompt IA manual</td>
              <td>Incluido</td>
              <td><strong>Incluido</strong></td>
            </tr>
            <tr>
              <td>Copia JSON y puntos en nube</td>
              <td>JSON gratis + 2 copias</td>
              <td><strong>JSON + HTML offline + historial completo</strong></td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    @if (billing.estado()?.modoBilling === 'poc') {
      <section class="poc-panel bloque-seccion" aria-label="Panel de pruebas PoC">
        <div>
          <span class="plan-badge plan-badge--trial">Modo PoC activo</span>
          <p class="auth-microcopy">
            Cambia de estado al instante para comprobar bloqueos, teasers y desbloqueo sin pasar por
            pasarela de pago.
          </p>
        </div>
        <div class="poc-btns">
          <button
            type="button"
            class="btn-secundario btn-sm"
            [disabled]="billing.cargando()"
            (click)="simularPoc('free')"
          >
            Simular Gratis
          </button>
          <button
            type="button"
            class="btn-secundario btn-sm"
            [disabled]="billing.cargando()"
            (click)="simularPoc('trialing')"
          >
            Trial 14 días
          </button>
          <button
            type="button"
            class="btn-primario btn-sm"
            [disabled]="billing.cargando()"
            (click)="simularPoc('founding')"
          >
            Plan Fundador (12 €/año)
          </button>
          <button
            type="button"
            class="btn-secundario btn-sm"
            [disabled]="billing.cargando()"
            (click)="simularPoc('pro_mensual')"
          >
            Pro Mensual (2,99 €/mes)
          </button>
          <button
            type="button"
            class="btn-fantasma btn-sm"
            [disabled]="billing.cargando()"
            (click)="simularPoc('past_due')"
          >
            Pago pendiente
          </button>
        </div>
      </section>
    }
    }
  `,
})
export class PlanesComponent implements OnInit {
  readonly auth = inject(AuthService);
  readonly billing = inject(BillingService);
  readonly store = inject(PortfolioStoreService);
  private readonly route = inject(ActivatedRoute);

  readonly featureParam = signal<string>('');

  readonly featureEtiqueta = computed<string>(() => {
    const f = this.featureParam();
    return f ? ETIQUETAS_FEATURE[f] || f : '';
  });

  readonly origenBreadcrumb = computed<{ ruta: string; etiqueta: string }>(() => {
    const f = this.featureParam();
    if (f === 'gastos_pro') return { ruta: '/gastos', etiqueta: 'Mis gastos' };
    if (f === 'fiscalidad_pro' || f === 'dividendos_pro') {
      return { ruta: '/fiscalidad', etiqueta: 'Fiscalidad' };
    }
    if (f === 'rendimiento_pro' || f === 'xray_pro') {
      return { ruta: '/rendimiento', etiqueta: 'Rendimiento' };
    }
    if (f === 'especializados_pro') return { ruta: '/productos', etiqueta: 'Productos' };
    if (f === 'proyeccion_pro' || f === 'precios_vivo') {
      return { ruta: '/patrimonio', etiqueta: 'Patrimonio' };
    }
    if (
      f === 'max_productos' ||
      f === 'exportar_web' ||
      f === 'cartera_lote' ||
      f === 'importador_myinvestor' ||
      f === 'copias_historial'
    ) {
      return { ruta: '/datos', etiqueta: 'Mis datos' };
    }
    return { ruta: '/ajustes', etiqueta: 'Ajustes de cuenta' };
  });

  readonly planesLista = computed<PlanCatalogo[]>(() => {
    return this.billing.estado()?.planes ?? [];
  });

  private readonly fechaFmt = new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  readonly renovacionInfo = computed<{ etiqueta: string; valor: string } | null>(() => {
    const sub = this.store.suscripcion();
    if (!sub || !sub.esPro) return null;
    if (sub.enTrial) {
      const fin = this.formatearFecha(sub.trialFin);
      return {
        etiqueta: 'Fin de prueba',
        valor: fin || `${sub.diasTrialRestantes} días`,
      };
    }
    const fin = this.formatearFecha(sub.periodoFin);
    if (!fin) return null;
    return {
      etiqueta: sub.cancelarAlFinal ? 'Acceso hasta' : 'Próxima renovación',
      valor: fin,
    };
  });

  private formatearFecha(iso?: string | null): string | null {
    if (!iso) return null;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    return this.fechaFmt.format(d);
  }

  readonly estadoLegible = computed<string>(() => {
    const sub = this.store.suscripcion();
    if (!sub) return 'Gratis';
    if (sub.estado === 'past_due') return 'Pago pendiente';
    if (sub.enTrial) return `Trial Pro · ${sub.diasTrialRestantes} d`;
    if (sub.esFundador) return 'Plan Fundador';
    if (sub.esPro)
      return sub.plan === 'pro_mensual' ? 'Pro Mensual' : 'Brisma Pro';
    return 'Gratis';
  });

  etiquetaSuperior(p: PlanCatalogo): string {
    if (this.esPlanActual(p.id)) return 'Tu plan actual';
    if (p.badge) return p.badge;
    if (p.id === 'free') return 'Plan base';
    if (p.id === 'pro_mensual') return 'Flexible';
    return 'Brisma Pro';
  }

  precioCorto(p: PlanCatalogo): string {
    return (p.precioTexto || '').replace(/\/(año|mes)$/i, '').trim() || p.precioTexto;
  }

  periodoCorto(p: PlanCatalogo): string {
    if (p.id === 'founding') return '/ año';
    if (p.id === 'pro_mensual') return '/ mes';
    return 'para siempre';
  }

  notaFacturacion(p: PlanCatalogo): string {
    if (p.id === 'founding') return p.equivalente ? `${p.equivalente} · facturación anual` : 'Facturación anual';
    if (p.id === 'pro_mensual') return 'Facturación mensual · sin permanencia';
    return 'Sin coste ni tarjeta';
  }

  ngOnInit(): void {
    const f = this.route.snapshot.queryParamMap.get('feature') || '';
    this.featureParam.set(f);
    void this.billing.cargarEstado();
  }

  esPlanActual(id: string): boolean {
    const sub = this.store.suscripcion();
    if (!sub) return id === 'free';
    if (sub.enTrial) return false;
    if (!sub.esPro) return id === 'free';
    return sub.plan === id;
  }

  async elegirPlan(planId: string): Promise<void> {
    if (planId !== 'founding' && planId !== 'pro_mensual') return;
    const resp = await this.billing.iniciarCheckout(planId);
    if (resp?.ok) {
      this.store.aplicarPanelDesdeBilling(resp.datos);
      this.store.notificarExito(
        planId === 'founding'
          ? 'Plan Fundador activado en modo PoC. Todas las funciones Pro están desbloqueadas.'
          : 'Pro Mensual activado en modo PoC. Todas las funciones Pro están desbloqueadas.',
      );
    }
  }

  async simularPoc(accion: AccionPlanPoc): Promise<void> {
    const resp = await this.billing.cambiarPlanPoc(accion);
    if (resp?.ok) {
      this.store.aplicarPanelDesdeBilling(resp.datos);
      const nombres: Record<AccionPlanPoc, string> = {
        free: 'Gratis (bloqueos activos)',
        trialing: 'Trial Pro de 14 días',
        founding: 'Plan Fundador (12 €/año)',
        pro_mensual: 'Pro Mensual (2,99 €/mes)',
        past_due: 'Pago pendiente (periodo de gracia)',
      };
      this.store.notificarExito(`Estado simulado actualizado a: ${nombres[accion]}.`);
    }
  }
}
