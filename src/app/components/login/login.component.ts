import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PortfolioStoreService } from '../../services/portfolio-store.service';
import { LogoComponent } from '../logo/logo.component';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'cap-login',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, LogoComponent, IconComponent],
  template: `
    <div class="auth-screen auth-screen--centered">
      <div class="auth-centered-shell">
        <div class="auth-centered-brand">
          <cap-logo [size]="34" variant="dark" />
          <span class="auth-centered-brand-name">Brisma</span>
        </div>

        <div class="auth-card">
          <div class="auth-card-header">
            <h2 class="auth-title">Iniciar sesión</h2>
            <p class="auth-sub">
              Accede a tu área privada de Brisma para gestionar tu patrimonio y analizar tus
              inversiones.
            </p>
          </div>

          @if (store.mensajeExito()) {
            <div class="auth-success" role="status">
              <cap-icon name="check" [size]="15" />
              <span>{{ store.mensajeExito() }}</span>
            </div>
          }

          @if (store.errorGlobal()) {
            <div class="auth-alert" role="alert">
              <span>{{ store.errorGlobal() }}</span>
            </div>
          }

          <form class="auth-form" (ngSubmit)="enviar()">
            <div class="campo">
              <label for="auth-email">Correo electrónico</label>
              <input
                id="auth-email"
                type="email"
                name="email"
                [(ngModel)]="email"
                placeholder="mail@ejemplo.com"
                autocomplete="email"
                required
              />
            </div>

            <div class="campo">
              <div class="campo-label-row">
                <label for="auth-clave">Contraseña</label>
                <a routerLink="/recuperar" class="auth-forgot-link">¿Olvidaste tu contraseña?</a>
              </div>
              <input
                id="auth-clave"
                type="password"
                name="clave"
                [(ngModel)]="clave"
                placeholder="Introduce tu contraseña"
                autocomplete="current-password"
                required
              />
            </div>

            <button type="submit" class="btn-primario auth-submit" [disabled]="enviando()">
              @if (enviando()) {
                <cap-icon name="spinner" [size]="15" [spin]="true" />
                <span>Verificando credenciales…</span>
              } @else {
                <span>Iniciar sesión</span>
              }
            </button>
          </form>

          <div class="auth-switch-prompt">
            <span>¿Todavía no tienes cuenta en Brisma?</span>
            <a routerLink="/registro" class="btn-link">Crea una cuenta gratis</a>
            <small class="auth-microcopy">
              Explora una cartera demo con datos reales de mercado antes de añadir tus propios datos.
            </small>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class LoginComponent {
  readonly store = inject(PortfolioStoreService);
  readonly enviando = signal<boolean>(false);

  email = '';
  clave = '';

  constructor() {
    this.store.errorGlobal.set(null);
  }

  async enviar(): Promise<void> {
    if (this.enviando()) return;
    const correo = this.email.trim();
    if (!correo || !this.clave) {
      this.store.notificarError('Introduce tu correo electrónico y contraseña.');
      return;
    }
    this.enviando.set(true);
    try {
      await this.store.login(correo, this.clave);
    } finally {
      this.enviando.set(false);
    }
  }
}
