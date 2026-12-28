import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { IconComponent } from '../icon/icon.component';

/** Bloque "skeleton" con shimmer para números, textos y tarjetas en carga. */
@Component({
  selector: 'cap-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'cap-skeleton',
    'aria-hidden': 'true',
    '[style.width]': 'width()',
    '[style.height]': 'height()',
    '[style.border-radius]': 'radius()',
  },
  template: '',
})
export class SkeletonComponent {
  readonly width = input('100%');
  readonly height = input('1rem');
  readonly radius = input('6px');
}

/** Spinner nativo indeterminado (<progress>) accesible y respetuoso con reduced-motion. */
@Component({
  selector: 'cap-spinner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'cap-spinner' },
  template: `<progress
    class="cap-spinner-progress"
    [attr.aria-label]="label()"
    [style.--spinner-size.px]="size()"
  ></progress>`,
})
export class SpinnerComponent {
  readonly size = input(34);
  readonly label = input('Cargando');
}

/** Esqueleto de una pestaña completa adaptado a su layout real. */
@Component({
  selector: 'cap-tab-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SkeletonComponent, SpinnerComponent],
  host: { 'aria-busy': 'true' },
  template: `
    <span class="sr-only" role="status" aria-live="polite">{{ label() }}</span>
    <div class="tab-skeleton" aria-hidden="true">
      @switch (variant()) {
        @case ('patrimonio') {
          <div class="tab-skeleton-hero">
            <div class="tab-skeleton-col">
              <cap-skeleton width="32%" height="0.8rem" />
              <cap-skeleton width="62%" height="2.75rem" />
              <cap-skeleton width="45%" height="1.25rem" />
              <cap-skeleton width="70%" height="0.8rem" />
            </div>
            <div class="tab-skeleton-col">
              <cap-skeleton width="55%" height="0.85rem" />
              <cap-skeleton width="100%" height="0.75rem" />
              <cap-skeleton width="48%" height="0.8rem" />
            </div>
          </div>
          <div class="tab-skeleton-kpis">
            @for (i of kpisSeis; track i) {
              <div class="tab-skeleton-card">
                <cap-skeleton width="50%" height="0.75rem" />
                <cap-skeleton width="72%" height="1.75rem" />
                <cap-skeleton width="60%" height="0.7rem" />
              </div>
            }
          </div>
          <div class="tab-skeleton-card">
            <cap-skeleton width="35%" height="1rem" />
            <div class="tab-skeleton-chart-body"><cap-spinner [size]="40" label="Cargando gráfico" /></div>
          </div>
        }
        @case ('productos') {
          <div class="tab-skeleton-sidebar-layout">
            <div class="tab-skeleton-card">
              <cap-skeleton width="48%" height="0.9rem" />
              @for (i of filas; track i) {
                <div class="tab-skeleton-row">
                  <cap-skeleton width="0.75rem" height="0.75rem" radius="50%" />
                  <cap-skeleton width="55%" height="0.9rem" />
                  <cap-skeleton width="25%" height="0.9rem" />
                </div>
              }
            </div>
            <div class="tab-skeleton-col">
              <div class="tab-skeleton-card">
                <cap-skeleton width="45%" height="1.5rem" />
                <cap-skeleton width="30%" height="2.2rem" />
                <div class="tab-skeleton-kpis">
                  @for (i of kpis; track i) {
                    <cap-skeleton width="100%" height="2.8rem" />
                  }
                </div>
              </div>
              <div class="tab-skeleton-card">
                <cap-skeleton width="32%" height="0.9rem" />
                <div class="tab-skeleton-chart-body"><cap-spinner [size]="38" label="Cargando gráfico" /></div>
              </div>
            </div>
          </div>
        }
        @case ('planes') {
          <div class="tab-skeleton-card">
            <cap-skeleton width="28%" height="0.8rem" />
            <cap-skeleton width="52%" height="1.6rem" />
            <cap-skeleton width="70%" height="0.85rem" />
          </div>
          <div class="tab-skeleton-planes">
            @for (i of planes; track i) {
              <div class="tab-skeleton-card">
                <cap-skeleton width="42%" height="1.2rem" />
                <cap-skeleton width="50%" height="2.1rem" />
                <cap-skeleton width="85%" height="0.8rem" />
                <cap-skeleton width="78%" height="0.8rem" />
                <cap-skeleton width="72%" height="0.8rem" />
                <cap-skeleton width="100%" height="2.4rem" />
              </div>
            }
          </div>
        }
        @default {
          <div class="tab-skeleton-kpis">
            @for (i of kpis; track i) {
              <div class="tab-skeleton-card">
                <cap-skeleton width="45%" height="0.75rem" />
                <cap-skeleton width="70%" height="1.9rem" />
                <cap-skeleton width="55%" height="0.75rem" />
              </div>
            }
          </div>
          <div class="tab-skeleton-card">
            <cap-skeleton width="30%" height="0.9rem" />
            <div class="tab-skeleton-chart-body"><cap-spinner [size]="40" label="Cargando gráfico" /></div>
          </div>
          <div class="tab-skeleton-card">
            @for (i of filas; track i) {
              <div class="tab-skeleton-row">
                <cap-skeleton width="2rem" height="2rem" radius="50%" />
                <cap-skeleton width="40%" height="0.9rem" />
                <cap-skeleton width="18%" height="0.9rem" />
              </div>
            }
          </div>
        }
      }
    </div>
  `,
})
export class TabSkeletonComponent {
  readonly variant = input<'default' | 'patrimonio' | 'productos' | 'planes'>('default');
  readonly label = input('Cargando datos de tu cartera…');
  readonly kpis = [1, 2, 3, 4];
  readonly kpisSeis = [1, 2, 3, 4, 5, 6];
  readonly filas = [1, 2, 3, 4];
  readonly planes = [1, 2, 3];
}

/** Placeholder de raíz única para bloques @defer (on viewport) que evita saltos de layout. */
@Component({
  selector: 'cap-section-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SkeletonComponent, SpinnerComponent],
  host: {
    class: 'section-skeleton',
    'aria-busy': 'true',
    '[style.min-height.px]': 'minHeight()',
  },
  template: `
    <span class="sr-only" role="status" aria-live="polite">{{ label() }}</span>
    <div aria-hidden="true">
      @switch (variant()) {
        @case ('split') {
          <div class="section-skeleton-split">
            <div class="tab-skeleton-card" [style.min-height.px]="minHeight()">
              <cap-skeleton width="48%" height="1rem" />
              <cap-skeleton width="70%" height="0.75rem" />
              <div class="tab-skeleton-chart-body"><cap-spinner [size]="34" label="Cargando" /></div>
            </div>
            <div class="tab-skeleton-card" [style.min-height.px]="minHeight()">
              <cap-skeleton width="48%" height="1rem" />
              <cap-skeleton width="65%" height="0.75rem" />
              <div class="tab-skeleton-chart-body"><cap-spinner [size]="34" label="Cargando" /></div>
            </div>
          </div>
        }
        @case ('cards') {
          <div class="tab-skeleton-card" [style.min-height.px]="minHeight()">
            <cap-skeleton width="38%" height="1rem" />
            <cap-skeleton width="62%" height="0.75rem" />
            <div class="section-skeleton-cards">
              @for (i of tarjetas; track i) {
                <div class="section-skeleton-inner-card">
                  <cap-skeleton width="55%" height="0.85rem" />
                  <cap-skeleton width="78%" height="1.4rem" />
                  <cap-skeleton width="65%" height="0.7rem" />
                </div>
              }
            </div>
          </div>
        }
        @case ('table') {
          <div class="tab-skeleton-card" [style.min-height.px]="minHeight()">
            <cap-skeleton width="36%" height="1rem" />
            <cap-skeleton width="58%" height="0.75rem" />
            @for (i of filas; track i) {
              <div class="tab-skeleton-row">
                <cap-skeleton width="18%" height="0.85rem" />
                <cap-skeleton width="38%" height="0.85rem" />
                <cap-skeleton width="16%" height="0.85rem" />
                <cap-skeleton width="16%" height="0.85rem" />
              </div>
            }
          </div>
        }
        @default {
          <div class="tab-skeleton-card" [style.min-height.px]="minHeight()">
            <cap-skeleton width="42%" height="1rem" />
            <cap-skeleton width="68%" height="0.75rem" />
            <div class="tab-skeleton-chart-body"><cap-spinner [size]="36" label="Cargando gráfico" /></div>
          </div>
        }
      }
    </div>
  `,
})
export class SectionSkeletonComponent {
  readonly variant = input<'chart' | 'cards' | 'table' | 'split'>('chart');
  readonly minHeight = input(280);
  readonly label = input('Cargando sección…');
  readonly tarjetas = [1, 2, 3];
  readonly filas = [1, 2, 3, 4, 5];
}

/** Tarjeta de error con botón de reintento cuando falla la carga inicial. */
@Component({
  selector: 'cap-load-error-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { role: 'alert' },
  template: `
    <section class="load-error-card">
      <span class="load-error-icon" aria-hidden="true">
        <cap-icon name="alert" [size]="22" />
      </span>
      <h2>{{ titulo() }}</h2>
      <p>{{ mensaje() }}</p>
      <button type="button" class="btn-primario btn-sm" (click)="reintentar.emit()">
        Reintentar
      </button>
    </section>
  `,
})
export class LoadErrorCardComponent {
  readonly titulo = input('No se pudieron cargar tus datos');
  readonly mensaje = input(
    'Comprueba tu conexión a internet o inténtalo de nuevo en unos instantes.',
  );
  readonly reintentar = output<void>();
}
