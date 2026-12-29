import { PlanAccesoPanel } from './portfolio.model';

export type IconoGasto =
  | 'home'
  | 'cart'
  | 'utensils'
  | 'car'
  | 'heart'
  | 'tv'
  | 'receipt'
  | 'tag'
  | 'repeat';

export const ICONOS_GASTO: readonly IconoGasto[] = [
  'home',
  'cart',
  'utensils',
  'car',
  'heart',
  'tv',
  'receipt',
  'tag',
  'repeat',
] as const;

export interface CategoriaGasto {
  id: number;
  nombre: string;
  slot: number;
  icono: IconoGasto;
  presupuestoMensual: number | null;
  orden: number;
  archivada: boolean;
  numGastos: number;
}

export interface GastoItem {
  id: number;
  categoriaId: number;
  fecha: string;
  importe: number;
  nota: string;
  esRecurrente: boolean;
  origenRecurrenteId?: number | null;
}

export interface DesgloseCategoriaGasto {
  categoriaId: number;
  nombre: string;
  slot: number;
  icono: IconoGasto;
  archivada: boolean;
  total: number;
  numGastos: number;
  pesoPct: number;
  presupuestoMensual: number | null;
  progresoPresupuesto: number | null;
  superado: boolean;
}

export interface ResumenGastosMes {
  mes: string;
  total: number;
  totalAnterior: number;
  variacionAbs: number;
  variacionPct: number | null;
  totalFijos: number;
  totalVariables: number;
  pctFijos: number;
  numGastos: number;
  mediaDiaria: number;
  recurrentesMesAnterior: number;
  porCategoria: DesgloseCategoriaGasto[];
}

export interface PuntoEvolucionGastos {
  mes: string;
  total: number;
  fijos: number;
  variables: number;
}

export interface MediaRealGastos {
  media: number | null;
  mesesUsados: number;
  meses: string[];
}

export interface EvolucionTeaserGastos {
  mesesConDatos: number;
}

export interface RespuestaGastosMes {
  ok: boolean;
  mes: string;
  mesesDisponibles: string[];
  mesesOcultos: number;
  categorias: CategoriaGasto[];
  gastos: GastoItem[];
  resumen: ResumenGastosMes;
  evolucionMensual: PuntoEvolucionGastos[];
  evolucionTeaser: EvolucionTeaserGastos | null;
  mediaReal3m: MediaRealGastos;
  bloqueadoPro: boolean;
  planAcceso?: PlanAccesoPanel;
  gasto?: GastoItem;
  recurrentesAutoCreados?: number;
}

export interface RespuestaCopiarRecurrentes extends RespuestaGastosMes {
  creados: number;
  omitidos: number;
}

export interface RespuestaCategoriasGasto {
  ok: boolean;
  categoria?: CategoriaGasto;
  categorias: CategoriaGasto[];
}

export interface PayloadGasto {
  categoriaId: number;
  fecha: string;
  importe: number;
  nota: string;
  esRecurrente: boolean;
  mesVista?: string;
}

export interface PayloadCategoriaGasto {
  nombre?: string;
  slot?: number;
  icono?: IconoGasto;
  presupuestoMensual?: number | null;
  archivada?: boolean;
  orden?: number;
}
