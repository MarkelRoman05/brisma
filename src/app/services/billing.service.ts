import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  DatosPanel,
  RespuestaBillingEstado,
  SuscripcionEstado,
  Usuario,
} from '../models/portfolio.model';
import { AuthService } from './auth.service';

export type AccionPlanPoc = 'free' | 'trialing' | 'founding' | 'pro_mensual' | 'past_due';

export interface RespuestaCambioPlan {
  ok: boolean;
  modo?: string;
  suscripcion: SuscripcionEstado;
  usuario?: Usuario;
  datos?: DatosPanel | null;
  error?: string;
}

@Injectable({ providedIn: 'root' })
export class BillingService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly estado = signal<RespuestaBillingEstado | null>(null);
  readonly cargando = signal<boolean>(false);
  readonly error = signal<string | null>(null);

  async cargarEstado(): Promise<RespuestaBillingEstado | null> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const resp = await firstValueFrom(
        this.http.get<RespuestaBillingEstado>('/api/billing/estado')
      );
      this.estado.set(resp);
      const u = this.auth.usuario();
      if (u && resp.suscripcion) {
        this.auth.usuario.set({ ...u, suscripcion: resp.suscripcion });
      }
      return resp;
    } catch {
      this.error.set('No se pudo cargar el estado de tu suscripción.');
      return null;
    } finally {
      this.cargando.set(false);
    }
  }

  async cambiarPlanPoc(accion: AccionPlanPoc): Promise<RespuestaCambioPlan | null> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const resp = await firstValueFrom(
        this.http.post<RespuestaCambioPlan>('/api/billing/poc/cambiar-plan', { accion })
      );
      if (resp.usuario) {
        this.auth.usuario.set(resp.usuario);
      } else if (resp.suscripcion && this.auth.usuario()) {
        this.auth.usuario.set({ ...this.auth.usuario()!, suscripcion: resp.suscripcion });
      }
      await this.cargarEstado();
      return resp;
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'error' in err
          ? (err as { error?: { error?: string } }).error?.error
          : undefined;
      this.error.set(msg || 'No se pudo cambiar el plan de prueba.');
      return null;
    } finally {
      this.cargando.set(false);
    }
  }

  async iniciarCheckout(plan: 'founding' | 'pro_mensual'): Promise<RespuestaCambioPlan | null> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const resp = await firstValueFrom(
        this.http.post<RespuestaCambioPlan>('/api/billing/checkout', { plan })
      );
      if (resp.usuario) {
        this.auth.usuario.set(resp.usuario);
      }
      await this.cargarEstado();
      return resp;
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'error' in err
          ? (err as { error?: { error?: string } }).error?.error
          : undefined;
      this.error.set(msg || 'No se pudo iniciar la suscripción en este momento.');
      return null;
    } finally {
      this.cargando.set(false);
    }
  }

  irAPlanes(feature?: string): void {
    void this.router.navigate(['/planes'], {
      queryParams: feature ? { feature } : undefined,
    });
  }
}
