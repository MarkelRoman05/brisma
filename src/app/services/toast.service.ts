import { Injectable, OnDestroy, signal } from '@angular/core';

export type ToastTipo = 'exito' | 'error' | 'aviso' | 'info';

export interface ToastAccion {
  etiqueta: string;
  ruta?: string[];
  queryParams?: Record<string, string>;
  callback?: () => void;
}

export interface ToastOpciones {
  descripcion?: string;
  accion?: ToastAccion;
  duracionMs?: number;
  dedupeKey?: string;
}

export interface ToastItem {
  id: number;
  tipo: ToastTipo;
  mensaje: string;
  descripcion?: string;
  accion?: ToastAccion;
  duracionMs: number;
  cerrando: boolean;
  dedupeKey?: string;
  pausado: boolean;
  creadoEn: number;
}

const MAX_TOASTS = 4;
const SALIDA_MS = 180;

const DURACION_POR_TIPO: Record<ToastTipo, number> = {
  exito: 4200,
  info: 3600,
  aviso: 5500,
  error: 7000,
};

interface TimerEstado {
  handle: ReturnType<typeof setTimeout> | null;
  restanteMs: number;
  iniciadoEn: number;
}

interface DocumentConAriaNotify extends Document {
  ariaNotify?: (mensaje: string, opciones?: { priority?: 'normal' | 'high' }) => void;
}

@Injectable({ providedIn: 'root' })
export class ToastService implements OnDestroy {
  readonly toasts = signal<ToastItem[]>([]);

  private siguienteId = 1;
  private readonly timers = new Map<number, TimerEstado>();
  private readonly timersSalida = new Map<number, ReturnType<typeof setTimeout>>();

  ngOnDestroy(): void {
    this.limpiarTimers();
  }

  mostrar(tipo: ToastTipo, mensaje: string, opciones?: ToastOpciones): number {
    const duracionMs = opciones?.duracionMs ?? DURACION_POR_TIPO[tipo];
    const ahora = Date.now();
    const dedupeKey = opciones?.dedupeKey;

    if (dedupeKey) {
      const existente = this.toasts().find((t) => !t.cerrando && t.dedupeKey === dedupeKey);
      if (existente) {
        this.toasts.update((lista) =>
          lista.map((item) =>
            item.id === existente.id
              ? {
                  ...item,
                  tipo,
                  mensaje,
                  descripcion: opciones?.descripcion,
                  accion: opciones?.accion,
                  duracionMs,
                  pausado: false,
                  creadoEn: ahora,
                }
              : item,
          ),
        );
        this.programarAutoCierre(existente.id, duracionMs);
        this.anunciar(tipo, mensaje, opciones);
        return existente.id;
      }
    }

    const id = this.siguienteId++;
    const nuevo: ToastItem = {
      id,
      tipo,
      mensaje,
      descripcion: opciones?.descripcion,
      accion: opciones?.accion,
      duracionMs,
      cerrando: false,
      dedupeKey,
      pausado: false,
      creadoEn: ahora,
    };

    const actuales = this.toasts();
    const activos = actuales.filter((t) => !t.cerrando);
    const idsAQuitar = new Set<number>();
    if (activos.length >= MAX_TOASTS) {
      const exceso = activos.length - MAX_TOASTS + 1;
      for (const viejo of activos.slice(0, exceso)) {
        idsAQuitar.add(viejo.id);
        this.limpiarTimer(viejo.id);
        this.limpiarTimerSalida(viejo.id);
      }
    }

    this.toasts.set([...actuales.filter((t) => !idsAQuitar.has(t.id)), nuevo]);
    this.programarAutoCierre(id, duracionMs);
    this.anunciar(tipo, mensaje, opciones);
    return id;
  }

  exito(mensaje: string, opciones?: ToastOpciones): number {
    return this.mostrar('exito', mensaje, opciones);
  }

  error(mensaje: string, opciones?: ToastOpciones): number {
    return this.mostrar('error', mensaje, opciones);
  }

  aviso(mensaje: string, opciones?: ToastOpciones): number {
    return this.mostrar('aviso', mensaje, opciones);
  }

  info(mensaje: string, opciones?: ToastOpciones): number {
    return this.mostrar('info', mensaje, opciones);
  }

  cerrar(id: number): void {
    const objetivo = this.toasts().find((t) => t.id === id);
    if (!objetivo || objetivo.cerrando) return;

    this.limpiarTimer(id);

    if (this.prefiereReducirMovimiento()) {
      this.eliminarDefinitivo(id);
      return;
    }

    this.toasts.update((lista) =>
      lista.map((item) => (item.id === id ? { ...item, cerrando: true } : item)),
    );

    const handle = setTimeout(() => {
      this.timersSalida.delete(id);
      this.eliminarDefinitivo(id);
    }, SALIDA_MS);
    this.timersSalida.set(id, handle);
  }

  pausar(id: number): void {
    const estado = this.timers.get(id);
    const item = this.toasts().find((t) => t.id === id);
    if (!estado || !item || item.cerrando || item.pausado) return;

    if (estado.handle !== null) {
      clearTimeout(estado.handle);
      estado.handle = null;
      const transcurrido = Date.now() - estado.iniciadoEn;
      estado.restanteMs = Math.max(0, estado.restanteMs - transcurrido);
    }

    this.toasts.update((lista) =>
      lista.map((t) => (t.id === id ? { ...t, pausado: true } : t)),
    );
  }

  reanudar(id: number): void {
    const estado = this.timers.get(id);
    const item = this.toasts().find((t) => t.id === id);
    if (!estado || !item || item.cerrando || !item.pausado) return;

    this.toasts.update((lista) =>
      lista.map((t) => (t.id === id ? { ...t, pausado: false } : t)),
    );

    if (estado.restanteMs <= 0) {
      this.cerrar(id);
      return;
    }

    estado.iniciadoEn = Date.now();
    estado.handle = setTimeout(() => {
      this.cerrar(id);
    }, estado.restanteMs);
  }

  limpiar(): void {
    this.limpiarTimers();
    this.toasts.set([]);
  }

  private programarAutoCierre(id: number, duracionMs: number): void {
    this.limpiarTimer(id);
    if (duracionMs <= 0) return;

    const handle = setTimeout(() => {
      this.cerrar(id);
    }, duracionMs);

    this.timers.set(id, {
      handle,
      restanteMs: duracionMs,
      iniciadoEn: Date.now(),
    });
  }

  private eliminarDefinitivo(id: number): void {
    this.limpiarTimer(id);
    this.limpiarTimerSalida(id);
    this.toasts.update((lista) => lista.filter((t) => t.id !== id));
  }

  private limpiarTimer(id: number): void {
    const estado = this.timers.get(id);
    if (estado?.handle !== null && estado?.handle !== undefined) {
      clearTimeout(estado.handle);
    }
    this.timers.delete(id);
  }

  private limpiarTimerSalida(id: number): void {
    const handle = this.timersSalida.get(id);
    if (handle !== undefined) {
      clearTimeout(handle);
      this.timersSalida.delete(id);
    }
  }

  private limpiarTimers(): void {
    for (const estado of this.timers.values()) {
      if (estado.handle !== null) {
        clearTimeout(estado.handle);
      }
    }
    this.timers.clear();
    for (const handle of this.timersSalida.values()) {
      clearTimeout(handle);
    }
    this.timersSalida.clear();
  }

  private anunciar(tipo: ToastTipo, mensaje: string, opciones?: ToastOpciones): void {
    if (typeof document === 'undefined') return;
    const doc = document as DocumentConAriaNotify;
    if (typeof doc.ariaNotify !== 'function') return;

    const partes = [mensaje];
    if (opciones?.descripcion) partes.push(opciones.descripcion);
    let texto = partes.join('. ');
    if (opciones?.accion) {
      texto = texto.endsWith('.') ? `${texto} Acciones disponibles.` : `${texto}. Acciones disponibles.`;
    }
    try {
      doc.ariaNotify(texto, { priority: tipo === 'error' ? 'high' : 'normal' });
    } catch {
      // Fallback silencioso a aria-live / role en el DOM
    }
  }

  private prefiereReducirMovimiento(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
}
