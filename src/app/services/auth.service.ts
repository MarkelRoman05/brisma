import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import {
  DatosPanel,
  PerfilFiscalUsuario,
  ProvinciaItem,
  RespuestaAuthYo,
  SuscripcionEstado,
  Usuario,
} from '../models/portfolio.model';

export interface RespuestaAuthAccion {
  ok: boolean;
  usuario: Usuario;
  datos?: DatosPanel | null;
  error?: string;
  errores?: string[];
}

export interface RespuestaMensajeAuth {
  ok: boolean;
  mensaje?: string;
  codigo?: string;
  error?: string;
  errores?: string[];
}

export interface RespuestaProvincias {
  ok: boolean;
  provincias: ProvinciaItem[];
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private provinciasCache: ProvinciaItem[] | null = null;

  readonly cargandoInicial = signal<boolean>(true);
  readonly autenticado = signal<boolean>(false);
  readonly modoAuth = signal<'local' | 'nube'>('nube');
  readonly usuario = signal<Usuario | null>(null);

  readonly suscripcion = computed<SuscripcionEstado | null>(() => {
    return this.usuario()?.suscripcion ?? null;
  });

  readonly esPro = computed<boolean>(() => {
    if (this.modoAuth() === 'local') return true;
    const sub = this.suscripcion();
    if (!sub) return false;
    return Boolean(sub.esPro);
  });

  readonly enTrial = computed<boolean>(() => {
    return Boolean(this.suscripcion()?.enTrial);
  });

  readonly diasTrialRestantes = computed<number>(() => {
    return this.suscripcion()?.diasTrialRestantes ?? 0;
  });

  readonly esFundador = computed<boolean>(() => {
    return Boolean(this.suscripcion()?.esFundador);
  });

  readonly modoBilling = computed<string>(() => {
    return this.suscripcion()?.modoBilling ?? 'poc';
  });

  consultarSesion(): Promise<RespuestaAuthYo> {
    return firstValueFrom(this.http.get<RespuestaAuthYo>('/api/auth/yo'));
  }

  async obtenerProvincias(): Promise<ProvinciaItem[]> {
    if (this.provinciasCache) return this.provinciasCache;
    const resp = await firstValueFrom(this.http.get<RespuestaProvincias>('/api/auth/provincias'));
    this.provinciasCache = resp.provincias || [];
    return this.provinciasCache;
  }

  login(email: string, clave: string): Promise<RespuestaAuthAccion> {
    return firstValueFrom(
      this.http.post<RespuestaAuthAccion>('/api/auth/login', { email, clave })
    );
  }

  registro(
    nombre: string,
    email: string,
    clave: string,
    provincia = ''
  ): Promise<RespuestaAuthAccion> {
    return firstValueFrom(
      this.http.post<RespuestaAuthAccion>('/api/auth/registro', { nombre, email, clave, provincia })
    );
  }

  actualizarPerfil(datos: {
    nombre?: string;
    email?: string;
    passwordActual?: string;
    passwordNueva?: string;
    provincia?: string;
    perfilFiscal?: Partial<PerfilFiscalUsuario>;
  }): Promise<RespuestaAuthAccion> {
    return firstValueFrom(this.http.post<RespuestaAuthAccion>('/api/auth/perfil', datos));
  }

  eliminarCuenta(passwordActual: string, email: string): Promise<RespuestaMensajeAuth> {
    return firstValueFrom(
      this.http.post<RespuestaMensajeAuth>('/api/auth/cuenta/eliminar', {
        passwordActual,
        email,
      })
    );
  }

  solicitarRecuperacion(email: string): Promise<RespuestaMensajeAuth> {
    return firstValueFrom(
      this.http.post<RespuestaMensajeAuth>('/api/auth/recuperar', { email })
    );
  }

  validarTokenRecuperacion(token: string): Promise<RespuestaMensajeAuth> {
    return firstValueFrom(
      this.http.post<RespuestaMensajeAuth>('/api/auth/restablecer/validar', { token })
    );
  }

  restablecerContrasena(token: string, clave: string): Promise<RespuestaMensajeAuth> {
    return firstValueFrom(
      this.http.post<RespuestaMensajeAuth>('/api/auth/restablecer', { token, clave })
    );
  }

  async logout(): Promise<void> {
    try {
      await firstValueFrom(this.http.post('/api/auth/logout', {}));
    } catch {
      // ignore network errors on logout
    } finally {
      this.limpiarEstado();
    }
  }

  establecerSesion(usuario: Usuario | null, autenticado: boolean, modo?: 'local' | 'nube'): void {
    if (modo) this.modoAuth.set(modo);
    this.autenticado.set(autenticado);
    this.usuario.set(usuario);
  }

  limpiarEstado(): void {
    this.autenticado.set(false);
    this.usuario.set(null);
  }
}
