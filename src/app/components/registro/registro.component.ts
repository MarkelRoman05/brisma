import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PortfolioStoreService } from '../../services/portfolio-store.service';
import { LogoComponent } from '../logo/logo.component';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'cap-registro',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, LogoComponent, IconComponent],
  template: `
    <div class="auth-screen auth-screen--centered">
      <div class="auth-centered-shell">
        <div class="auth-centered-brand">
          <cap-logo [size]="34" variant="dark" />
          <span class="auth-centered-brand-name">Capitalia</span>
        </div>

        <div class="auth-card">
          <div class="auth-card-header">
            <h2 class="auth-title">Crear cuenta</h2>
            <p class="auth-sub">
              Registrate en Capitalia y empieza a auditar tu patrimonio con métricas profesionales de inversión.
            </p>
          </div>

          @if (store.errorGlobal()) {
            <div class="auth-alert" role="alert">
              <span>{{ store.errorGlobal() }}</span>
            </div>
          }

          <form class="auth-form" (ngSubmit)="enviar()">
            <div class="campo">
              <label for="reg-nombre">Nombre y apellidos</label>
              <input
                id="reg-nombre"
                type="text"
                name="nombre"
                [(ngModel)]="nombre"
                placeholder="Introduce tu nombre y apellidos"
                autocomplete="name"
                required
              />
            </div>

            <div class="campo">
              <label for="reg-email">Correo electrónico</label>
              <input
                id="reg-email"
                type="email"
                name="email"
                [(ngModel)]="email"
                placeholder="mail@ejemplo.com"
                autocomplete="email"
                required
              />
            </div>

            <div class="campo">
              <label for="reg-clave">Contraseña (mínimo 8 caracteres)</label>
              <input
                id="reg-clave"
                type="password"
                name="clave"
                [(ngModel)]="clave"
                placeholder="Introduce una contraseña"
                autocomplete="new-password"
                minlength="8"
                required
              />
            </div>

            <button type="submit" class="btn-primario auth-submit" [disabled]="enviando()">
              @if (enviando()) {
                <cap-icon name="spinner" [size]="15" [spin]="true" />
                <span>Creando tu cuenta…</span>
              } @else {
                <span>Crear cuenta en Capitalia</span>
              }
            </button>
          </form>

          <div class="auth-switch-prompt">
            <span>¿Ya tienes una cuenta?</span>
            <a routerLink="/login" class="btn-link">Iniciar sesión</a>
          </div>

        </div>
      </div>
    </div>
  `,
})
export class RegistroComponent {
  readonly store = inject(PortfolioStoreService);
  readonly enviando = signal<boolean>(false);

  nombre = '';
  email = '';
  clave = '';

  constructor() {
    this.store.errorGlobal.set(null);
  }

  async enviar(): Promise<void> {
    if (this.enviando()) return;
    const correo = this.email.trim();
    if (!correo || !this.clave) {
      this.store.notificarError(
        'Completa tu correo electrónico y una contraseña de al menos 8 caracteres.',
      );
      return;
    }
    if (this.clave.length < 8) {
      this.store.notificarError('La contraseña debe tener al menos 8 caracteres.');
      return;
    }
    this.enviando.set(true);
    try {
      await this.store.registro(this.nombre.trim(), correo, this.clave);
    } finally {
      this.enviando.set(false);
    }
  }
}
