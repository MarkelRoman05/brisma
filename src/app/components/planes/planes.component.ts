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
import { ProductThemeService } from '../../services/product-theme.service';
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
    <section class="panel-card bloque-seccion">
      <div class="planes-hero">
        <div>
          <span class="hero-kicker">Suscripción Brisma</span>
          <h2 class="card-title">Planes y acceso a Brisma Pro</h2>
          <p class="card-sub">
            Puedes usar Brisma gratis, pero con limitaciones. Con Brisma Pro o Fundador
            desbloqueas todas las prestaciones y ayudas a mantener la aplicación.
          </p>
          @if (featureEtiqueta(); as ftxt) {
            <p class="pro-gate-teaser" style="margin-top: 0.55rem">
              Has llegado aquí para desbloquear: {{ ftxt }}
            </p>
          }
        </div>

        <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 0.45rem">
          <span
            class="plan-badge"
            [class.plan-badge--fundador]="store.esFundador()"
            [class.plan-badge--pro]="store.esPro() && !store.enTrial() && !store.esFundador()"
            [class.plan-badge--trial]="store.enTrial()"
            [class.plan-badge--free]="!store.esPro()"
            [class.plan-badge--alerta]="store.suscripcion()?.estado === 'past_due'"
          >
            @if (store.esPro()) {
              <cap-icon name="crown" [size]="12" />
            }
            <span>{{ estadoLegible() }}</span>
          </span>
          @if (billing.estado()?.uso; as uso) {
            <span
              class="usage-pill"
              [class.usage-pill--limit]="
                uso.maxProductos !== null && uso.productosActuales >= uso.maxProductos
              "
            >
              @if (uso.maxProductos !== null) {
                {{ uso.productosActuales }} / {{ uso.maxProductos }} productos usados
              } @else {
                {{ uso.productosActuales }} productos · ilimitados
              }
            </span>
          }
        </div>
      </div>
    </section>

    @if (billing.error()) {
      <div class="auth-alert bloque-seccion" role="alert">
        <span>{{ billing.error() }}</span>
      </div>
    }

    @if (mensajeOk()) {
      <div class="toast toast-exito bloque-seccion" role="status">
        <span class="toast-msg">
          <cap-icon name="check" [size]="16" />
          <span>{{ mensajeOk() }}</span>
        </span>
      </div>
    }

    <div class="planes-grid bloque-seccion">
      @for (p of planesLista(); track p.id) {
        <article
          class="plan-card themed-product"
          [style.--p-accent]="prodTheme.colorDePlan(p.id, store.tema() === 'oscuro')"
          [class.plan-card--destacado]="p.destacado"
        >
          <div class="plan-card-head">
            @if (p.badge) {
              <span class="plan-badge plan-badge--fundador" style="align-self: flex-start">
                <cap-icon name="star" [size]="11" />
                <span>{{ p.badge }}</span>
              </span>
            }
            <h3 class="plan-card-name">{{ p.nombre }}</h3>
            <div class="plan-card-price-row">
              <span class="plan-card-price">{{ p.precioTexto }}</span>
              <span class="plan-card-period">{{ p.periodicidad }}</span>
            </div>
            @if (p.equivalente) {
              <span class="plan-card-eq">{{ p.equivalente }}</span>
            }
            <p class="plan-card-desc">{{ p.descripcion }}</p>
          </div>

          <ul class="plan-features">
            @for (feat of p.prestaciones; track feat) {
              <li>
                <cap-icon name="check" [size]="15" />
                <span>{{ feat }}</span>
              </li>
            }
          </ul>

          @if (esPlanActual(p.id)) {
            <button type="button" class="btn-secundario" disabled>Plan actual</button>
          } @else if (p.id === 'free') {
            <a
              routerLink="/patrimonio"
              class="btn-fantasma"
              style="text-align: center; text-decoration: none"
            >
              Seguir en Gratis
            </a>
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
                  ? 'Elegir Plan Fundador · 12 €/año'
                  : 'Elegir Pro Mensual · 2,99 €/mes'
              }}</span>
            </button>
          }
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
          <p class="auth-microcopy" style="margin-top: 0.35rem">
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
  readonly prodTheme = inject(ProductThemeService);
  private readonly route = inject(ActivatedRoute);

  readonly mensajeOk = signal<string | null>(null);
  readonly featureParam = signal<string>('');

  readonly featureEtiqueta = computed<string>(() => {
    const f = this.featureParam();
    return f ? ETIQUETAS_FEATURE[f] || f : '';
  });

  readonly planesLista = computed<PlanCatalogo[]>(() => {
    return this.billing.estado()?.planes ?? [];
  });

  readonly estadoLegible = computed<string>(() => {
    const sub = this.store.suscripcion();
    if (!sub) return 'Gratis';
    if (sub.estado === 'past_due') return 'Pago pendiente (gracia)';
    if (sub.enTrial) return `Prueba Pro · quedan ${sub.diasTrialRestantes} d`;
    if (sub.esFundador) return 'Plan Fundador activo';
    if (sub.esPro)
      return sub.plan === 'pro_mensual' ? 'Pro Mensual activo' : 'Brisma Pro activo';
    return 'Plan Gratis';
  });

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
    this.mensajeOk.set(null);
    const resp = await this.billing.iniciarCheckout(planId);
    if (resp?.ok) {
      this.store.aplicarPanelDesdeBilling(resp.datos);
      this.mensajeOk.set(
        planId === 'founding'
          ? 'Plan Fundador activado en modo PoC. Todas las funciones Pro están desbloqueadas.'
          : 'Pro Mensual activado en modo PoC. Todas las funciones Pro están desbloqueadas.',
      );
    }
  }

  async simularPoc(accion: AccionPlanPoc): Promise<void> {
    this.mensajeOk.set(null);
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
      this.mensajeOk.set(`Estado simulado actualizado a: ${nombres[accion]}.`);
    }
  }
}
