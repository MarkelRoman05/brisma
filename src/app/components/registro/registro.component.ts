import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { PortfolioStoreService } from '../../services/portfolio-store.service';
import { ProvinciaItem } from '../../models/portfolio.model';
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
          <span class="auth-centered-brand-name">Brisma</span>
        </div>

        <div class="auth-card">
          <div class="auth-card-header">
            <h2 class="auth-title">Crear cuenta</h2>
            <p class="auth-sub">
              Registrate en Brisma y empieza a auditar tu patrimonio con métricas profesionales de
              inversión.
            </p>
          </div>

          @if (store.errorGlobal()) {
            <div class="auth-alert" role="alert">
              <span>{{ store.errorGlobal() }}</span>
            </div>
          }

          <form class="auth-form" (ngSubmit)="enviar()">
            <div class="campo">
              <label for="reg-nombre">Nombre o alias</label>
              <input
                id="reg-nombre"
                type="text"
                name="nombre"
                [(ngModel)]="nombre"
                placeholder="Introduce tu nombre o alias"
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

            <div class="campo">
              <label for="reg-provincia">Provincia de residencia fiscal</label>
              <select
                id="reg-provincia"
                class="input-select"
                name="provincia"
                [(ngModel)]="provincia"
                required
              >
                <option value="">Selecciona tu provincia…</option>
                @for (p of provincias(); track p.codigo) {
                  <option [value]="p.codigo">{{ p.nombre }} ({{ p.comunidad }})</option>
                }
              </select>
              <p class="auth-microcopy">
                Usamos tu provincia únicamente para aplicar los tramos y normas del IRPF
                correspondientes (Territorio Común o Régimen Foral en País Vasco y Navarra). Incluye
                14 días de prueba Pro gratis sin tarjeta.
              </p>
            </div>

            <label class="auth-checkbox-row" for="reg-terminos">
              <input
                id="reg-terminos"
                type="checkbox"
                name="aceptaTerminos"
                [(ngModel)]="aceptaTerminos"
                required
              />
              <span>
                He leído y acepto los
                <a routerLink="/legal/terminos" target="_blank" rel="noopener">
                  Términos y condiciones</a
                >
                y la
                <a routerLink="/legal/privacidad" target="_blank" rel="noopener">
                  Política de privacidad</a
                >.
              </span>
            </label>

            <button type="submit" class="btn-primario auth-submit" [disabled]="enviando()">
              @if (enviando()) {
                <cap-icon name="spinner" [size]="15" [spin]="true" />
                <span>Creando tu cuenta…</span>
              } @else {
                <span>Crear cuenta en Brisma</span>
              }
            </button>
          </form>

          <div class="auth-switch-prompt">
            <span>¿Ya tienes una cuenta?</span>
            <a routerLink="/login" class="btn-link">Iniciar sesión</a>
          </div>
        </div>

        <nav class="auth-legal-links" aria-label="Información legal">
          <a routerLink="/legal/terminos">Términos</a>
          <span aria-hidden="true">·</span>
          <a routerLink="/legal/privacidad">Privacidad (RGPD)</a>
          <span aria-hidden="true">·</span>
          <a routerLink="/legal/aviso-legal">Aviso legal</a>
          <span aria-hidden="true">·</span>
          <a routerLink="/legal/cookies">Cookies</a>
        </nav>
      </div>
    </div>
  `,
})
export class RegistroComponent implements OnInit {
  private readonly auth = inject(AuthService);
  readonly store = inject(PortfolioStoreService);
  readonly enviando = signal<boolean>(false);
  readonly provincias = signal<ProvinciaItem[]>([]);

  nombre = '';
  email = '';
  clave = '';
  provincia = '';
  aceptaTerminos = false;

  constructor() {
    this.store.errorGlobal.set(null);
  }

  async ngOnInit(): Promise<void> {
    try {
      this.provincias.set(await this.auth.obtenerProvincias());
    } catch {
      this.provincias.set([]);
    }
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
    if (!this.provincia) {
      this.store.notificarError('Selecciona tu provincia de residencia fiscal.');
      return;
    }
    if (!this.aceptaTerminos) {
      this.store.notificarError(
        'Debes aceptar los Términos y Condiciones y la Política de Privacidad para crear tu cuenta.',
      );
      return;
    }
    this.enviando.set(true);
    try {
      await this.store.registro(this.nombre.trim(), correo, this.clave, this.provincia);
    } finally {
      this.enviando.set(false);
    }
  }
}
