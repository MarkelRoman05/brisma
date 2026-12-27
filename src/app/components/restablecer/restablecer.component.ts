import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PortfolioStoreService } from '../../services/portfolio-store.service';
import { LogoComponent } from '../logo/logo.component';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'cap-restablecer',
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
            <span class="auth-kicker">SEGURIDAD</span>
            <h2 class="auth-title">Restablecer contraseña</h2>
            <p class="auth-sub">Introduce y confirma tu nueva clave de acceso a Capitalia.</p>
          </div>

          @if (estado() === 'validando') {
            <div
              role="status"
              style="display:flex;align-items:center;justify-content:center;gap:0.6rem;padding:1.25rem 0;color:var(--muted);font-size:0.9rem;"
            >
              <cap-icon name="spinner" [size]="16" [spin]="true" />
              <span>Comprobando enlace de recuperación…</span>
            </div>
          } @else if (estado() === 'invalido') {
            <div class="auth-alert" role="alert">
              <span>{{ motivoInvalido() }}</span>
            </div>
            <div class="auth-success-actions">
              <a routerLink="/recuperar" class="btn-primario auth-submit">Solicitar nuevo enlace</a>
              <a routerLink="/login" class="btn-link">Volver a iniciar sesión</a>
            </div>
          } @else {
            @if (store.errorGlobal()) {
              <div class="auth-alert" role="alert">
                <span>{{ store.errorGlobal() }}</span>
              </div>
            }

            <form class="auth-form" (ngSubmit)="enviar()">
              <div class="campo">
                <label for="rst-clave">Nueva contraseña (mínimo 8 caracteres)</label>
                <input
                  id="rst-clave"
                  type="password"
                  name="clave"
                  [(ngModel)]="clave"
                  placeholder="Introduce la nueva contraseña"
                  autocomplete="new-password"
                  minlength="8"
                  maxlength="128"
                  required
                />
              </div>

              <div class="campo">
                <label for="rst-clave2">Repetir nueva contraseña</label>
                <input
                  id="rst-clave2"
                  type="password"
                  name="claveConfirm"
                  [(ngModel)]="claveConfirm"
                  placeholder="Repite la nueva contraseña"
                  autocomplete="new-password"
                  minlength="8"
                  maxlength="128"
                  required
                />
              </div>

              <button type="submit" class="btn-primario auth-submit" [disabled]="enviando()">
                @if (enviando()) {
                  <cap-icon name="spinner" [size]="15" [spin]="true" />
                  <span>Guardando contraseña…</span>
                } @else {
                  <span>Guardar nueva contraseña</span>
                  <cap-icon name="arrow-right" [size]="15" />
                }
              </button>
            </form>

            <div class="auth-switch-prompt">
              <span>¿Necesitas otro enlace?</span>
              <a routerLink="/recuperar" class="btn-link">Solicitar recuperación</a>
            </div>
          }
        </div>
      </div>
    </div>
  `,
})
export class RestablecerComponent {
  readonly store = inject(PortfolioStoreService);
  readonly enviando = signal<boolean>(false);
  readonly token = signal<string>('');
  readonly estado = signal<'validando' | 'valido' | 'invalido'>('validando');
  readonly motivoInvalido = signal<string>('');

  clave = '';
  claveConfirm = '';

  constructor() {
    this.store.errorGlobal.set(null);
    this.extraerToken();
  }

  private extraerToken(): void {
    if (typeof window === 'undefined') {
      this.estado.set('invalido');
      this.motivoInvalido.set('Falta el token de recuperación o el enlace está incompleto.');
      return;
    }
    let tok = '';
    const hash = window.location.hash || '';
    if (hash.startsWith('#')) {
      tok = new URLSearchParams(hash.slice(1)).get('token') || '';
    }
    if (!tok && window.location.search) {
      tok = new URLSearchParams(window.location.search).get('token') || '';
    }
    const limpio = tok.trim();
    if (!limpio) {
      this.estado.set('invalido');
      this.motivoInvalido.set('Falta el token de recuperación o el enlace está incompleto.');
      return;
    }
    this.token.set(limpio);
    window.history.replaceState(null, '', '/restablecer');
    void this.validarToken(limpio);
  }

  private async validarToken(tok: string): Promise<void> {
    const res = await this.store.validarTokenRecuperacion(tok);
    if (res.valido) {
      this.estado.set('valido');
      return;
    }
    this.estado.set('invalido');
    this.motivoInvalido.set(
      res.error || 'El enlace de recuperación no es válido o ha caducado. Solicita uno nuevo.',
    );
  }

  async enviar(): Promise<void> {
    if (this.enviando() || !this.token() || this.estado() !== 'valido') return;
    if (this.clave.length < 8) {
      this.store.notificarError('La contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (this.clave.length > 128) {
      this.store.notificarError('La contraseña no puede superar los 128 caracteres.');
      return;
    }
    if (this.clave !== this.claveConfirm) {
      this.store.notificarError('Las dos contraseñas no coinciden.');
      return;
    }
    this.enviando.set(true);
    try {
      const res = await this.store.restablecerContrasena(this.token(), this.clave);
      if (!res.ok && res.codigo === 'TOKEN_INVALIDO') {
        this.store.errorGlobal.set(null);
        this.estado.set('invalido');
        this.motivoInvalido.set(
          res.error || 'El enlace de recuperación no es válido o ha caducado. Solicita uno nuevo.',
        );
      }
    } finally {
      this.enviando.set(false);
    }
  }
}
