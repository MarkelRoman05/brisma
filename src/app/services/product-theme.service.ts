import { Injectable } from '@angular/core';
import { PALETA_NOMBRES, PALETA_SLOTS } from './format.service';

export const SLOT_POR_TIPO: Record<string, number> = {
  fondo: 1,
  etf: 2,
  accion: 3,
  cripto: 4,
  pension: 5,
  bono: 6,
  efectivo: 7,
  inmueble: 8,
  commodity: 9,
  deuda: 10,
  cartera: 11,
  otro: 12,
};

type ProductoTematizable = {
  slot?: number;
  tipoClave?: string;
  tipo?: string;
  slotColor?: [string, string];
  color?: [string, string];
};

@Injectable({ providedIn: 'root' })
export class ProductThemeService {
  /** Devuelve el slot semántico (1..12) por defecto según el tipo de producto. */
  slotPorDefectoTipo(tipo?: string | null): number {
    const clave = String(tipo ?? '').trim().toLowerCase();
    return SLOT_POR_TIPO[clave] ?? SLOT_POR_TIPO['otro'];
  }

  /** Color hex calibrado (oscuro o claro) para una categoría de producto/plan/cuenta. */
  colorDeTipo(tipo: string | null | undefined, oscuro: boolean): string {
    const slot = this.slotPorDefectoTipo(tipo);
    const par = PALETA_SLOTS[slot] ?? PALETA_SLOTS[12];
    return oscuro ? par[1] : par[0];
  }

  /** Color hex calibrado para un slot concreto (1..12). */
  colorDeSlot(slot: number | null | undefined, oscuro: boolean): string {
    const idx = slot && PALETA_SLOTS[slot] ? slot : 1;
    const par = PALETA_SLOTS[idx];
    return oscuro ? par[1] : par[0];
  }

  /**
   * Resuelve el color de acento de un producto o cuenta:
   * 1) Slot manual/asignado (1..12) si existe en PALETA_SLOTS.
   * 2) Tipo semántico (`tipoClave` o `tipo`).
   * 3) Fallback a `slotColor` / `color` o slot 1.
   */
  colorDeProducto(p: ProductoTematizable | null | undefined, oscuro: boolean): string {
    if (!p) return this.colorDeSlot(1, oscuro);
    if (p.slot && PALETA_SLOTS[p.slot]) {
      return oscuro ? PALETA_SLOTS[p.slot][1] : PALETA_SLOTS[p.slot][0];
    }
    const claveRaw = 'tipoClave' in p && p.tipoClave ? p.tipoClave : p.tipo;
    const clave = String(claveRaw ?? '').trim().toLowerCase();
    if (clave && SLOT_POR_TIPO[clave]) {
      return this.colorDeTipo(clave, oscuro);
    }
    if ('slotColor' in p && Array.isArray(p.slotColor) && p.slotColor.length >= 2) {
      return oscuro ? p.slotColor[0] : p.slotColor[1];
    }
    if ('color' in p && Array.isArray(p.color) && p.color.length >= 2) {
      return oscuro ? p.color[0] : p.color[1];
    }
    return this.colorDeSlot(1, oscuro);
  }

  /** Paleta propia de cada plan de suscripción en `/planes`. */
  colorDePlan(planId: string, oscuro: boolean): string {
    const id = String(planId ?? '').trim().toLowerCase();
    if (id === 'founding') return this.colorDeSlot(6, oscuro); // Oro soberano
    if (id === 'pro_mensual' || id === 'pro') return this.colorDeSlot(1, oscuro); // Ultramar
    return this.colorDeSlot(7, oscuro); // Acero bruñido (free / default)
  }

  /** Nombre legible de la paleta asociada a un slot (1..12). */
  nombreDeSlot(slot?: number | null): string {
    if (slot && PALETA_NOMBRES[slot]) {
      return PALETA_NOMBRES[slot];
    }
    return PALETA_NOMBRES[1];
  }
}
