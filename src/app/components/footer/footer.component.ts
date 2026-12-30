import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PortfolioStoreService } from '../../services/portfolio-store.service';
import { FormatService } from '../../services/format.service';
import { LogoComponent } from '../logo/logo.component';

@Component({
  selector: 'cap-footer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, LogoComponent],
  styles: [':host { display: block; }'],
  template: `
    <footer class="app-footer">
      <div class="footer-brand-info">
        <div class="footer-logo-row">
          <cap-logo class="footer-logo" [size]="20" />
          <strong>Brisma</strong>
        </div>
        @if (store.datos()?.fechaExtracto) {
          <span class="footer-meta">
            Series valoradas al cierre del
            <strong>{{ fmt.fechaCorta(store.datos()!.fechaExtracto) }}</strong>
            @if (store.datos()?.preciosActualizados) {
              · Sincronizado con Morningstar, Yahoo Finance y CoinGecko
            }
          </span>
        }
      </div>

      <div class="footer-right">
        <div class="footer-links">
          <a routerLink="/patrimonio">Patrimonio</a>
          <a routerLink="/gastos">Gastos</a>
          <a routerLink="/rendimiento">Rendimiento</a>
          <a routerLink="/datos">Mis datos</a>
          <button
            type="button"
            class="footer-link-btn"
            (click)="store.modalAyudaAbierto.set(true)"
          >
            Ayuda
          </button>
          <a routerLink="/legal/terminos">Términos</a>
          <a routerLink="/legal/privacidad">Privacidad</a>
          <a routerLink="/legal/aviso-legal">Aviso legal</a>
        </div>
      </div>
    </footer>
  `,
})
export class FooterComponent {
  readonly store = inject(PortfolioStoreService);
  readonly fmt = inject(FormatService);
}
