import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'cap-pro-gate',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent],
  template: `
    @if (auth.esPro()) {
      <ng-content />
    } @else {
      <div class="pro-gate" [class.pro-gate--compact]="compacto()">
        @if (!ocultarPreview()) {
          <div class="pro-gate-preview" aria-hidden="true">
            <ng-content select="[proPreview]" />
          </div>
        }
        <div class="pro-gate-overlay" role="region" [attr.aria-label]="titulo()">
          <span class="plan-badge plan-badge--pro">
            <cap-icon name="crown" [size]="12" />
            <span>Capitalia Pro</span>
          </span>
          <h4 class="pro-gate-titulo">{{ titulo() }}</h4>
          @if (teaser()) {
            <p class="pro-gate-teaser">{{ teaser() }}</p>
          }
          @if (descripcion()) {
            <p class="pro-gate-desc">{{ descripcion() }}</p>
          }
          <a
            [routerLink]="['/planes']"
            [queryParams]="feature() ? { feature: feature() } : null"
            class="btn-primario btn-sm pro-gate-cta"
          >
            <cap-icon name="lock" [size]="14" />
            <span>{{ ctaTexto() }}</span>
          </a>
        </div>
      </div>
    }
  `,
})
export class ProGateComponent {
  readonly auth = inject(AuthService);

  readonly titulo = input.required<string>();
  readonly descripcion = input<string>('');
  readonly teaser = input<string>('');
  readonly feature = input<string>('');
  readonly ctaTexto = input<string>('Desbloquear con Plan Fundador · 1 €/mes (12 €/año)');
  readonly ocultarPreview = input<boolean>(false);
  readonly compacto = input<boolean>(false);
}
