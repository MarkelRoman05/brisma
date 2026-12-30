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
  | 'repeat'
  | 'coffee'
  | 'beer'
  | 'pizza'
  | 'shirt'
  | 'shopping-bag'
  | 'plane'
  | 'train'
  | 'fuel'
  | 'bike'
  | 'dumbbell'
  | 'pill'
  | 'paw'
  | 'graduation-cap'
  | 'book'
  | 'music'
  | 'gamepad'
  | 'film'
  | 'gift'
  | 'smartphone'
  | 'wifi'
  | 'zap'
  | 'droplet'
  | 'wrench'
  | 'briefcase'
  | 'baby'
  | 'scissors'
  | 'piggy-bank';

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
  'coffee',
  'beer',
  'pizza',
  'shirt',
  'shopping-bag',
  'plane',
  'train',
  'fuel',
  'bike',
  'dumbbell',
  'pill',
  'paw',
  'graduation-cap',
  'book',
  'music',
  'gamepad',
  'film',
  'gift',
  'smartphone',
  'wifi',
  'zap',
  'droplet',
  'wrench',
  'briefcase',
  'baby',
  'scissors',
  'piggy-bank',
] as const;

export const ICONOS_GASTO_LABELS: Record<IconoGasto, string> = {
  home: 'Vivienda',
  cart: 'Supermercado',
  utensils: 'Comida',
  car: 'Coche',
  heart: 'Salud',
  tv: 'Suscripciones',
  receipt: 'Recibos',
  tag: 'Etiqueta',
  repeat: 'Recurrente',
  coffee: 'Café',
  beer: 'Copas',
  pizza: 'Comida rápida',
  shirt: 'Ropa',
  'shopping-bag': 'Compras',
  plane: 'Viajes',
  train: 'Transporte público',
  fuel: 'Gasolina',
  bike: 'Bicicleta',
  dumbbell: 'Gimnasio',
  pill: 'Farmacia',
  paw: 'Mascotas',
  'graduation-cap': 'Educación',
  book: 'Libros',
  music: 'Música',
  gamepad: 'Videojuegos',
  film: 'Cine',
  gift: 'Regalos',
  smartphone: 'Teléfono',
  wifi: 'Internet',
  zap: 'Electricidad',
  droplet: 'Agua',
  wrench: 'Reparaciones',
  briefcase: 'Trabajo',
  baby: 'Familia',
  scissors: 'Peluquería',
  'piggy-bank': 'Ahorro',
};

export const SLOTS_GASTO: readonly number[] = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
  13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24,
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
