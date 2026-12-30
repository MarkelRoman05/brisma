import { Injectable, computed, effect, inject, signal } from '@angular/core';
import {
  CategoriaGasto,
  EvolucionTeaserGastos,
  GastoItem,
  MediaRealGastos,
  PayloadCategoriaGasto,
  PayloadGasto,
  PuntoEvolucionGastos,
  RespuestaGastosMes,
  ResumenGastosMes,
} from '../models/gastos.model';
import { AuthService } from './auth.service';
import { GastosApiService } from './gastos-api.service';
import { PortfolioStoreService } from './portfolio-store.service';

export function mesHoyIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function mesAnteriorIso(ym: string): string {
  const [aStr, mStr] = ym.split('-');
  const anio = Number(aStr);
  const mes = Number(mStr);
  if (!Number.isFinite(anio) || !Number.isFinite(mes)) return mesHoyIso();
  const total = anio * 12 + (mes - 1) - 1;
  const nuevoAnio = Math.floor(total / 12);
  const nuevoMes = (total % 12) + 1;
  return `${nuevoAnio}-${String(nuevoMes).padStart(2, '0')}`;
}

@Injectable({ providedIn: 'root' })
export class GastosStoreService {
  private readonly api = inject(GastosApiService);
  private readonly auth = inject(AuthService);
  private readonly portfolioStore = inject(PortfolioStoreService);

  readonly mesActivo = signal<string>(mesHoyIso());
  readonly mesesDisponibles = signal<string[]>([]);
  readonly mesesOcultos = signal<number>(0);
  readonly categorias = signal<CategoriaGasto[]>([]);
  readonly gastos = signal<GastoItem[]>([]);
  readonly resumen = signal<ResumenGastosMes | null>(null);
  readonly evolucion = signal<PuntoEvolucionGastos[]>([]);
  readonly evolucionTeaser = signal<EvolucionTeaserGastos | null>(null);
  readonly mediaReal3m = signal<MediaRealGastos | null>(null);
  readonly bloqueadoPro = signal<boolean>(false);

  readonly cargado = signal<boolean>(false);
  readonly cargando = signal<boolean>(false);
  readonly guardando = signal<boolean>(false);
  readonly errorCarga = signal<string | null>(null);
  readonly abrirAltaPendiente = signal<boolean>(false);

  // Filtros locales del mes
  readonly filtroCategoriaId = signal<number | null>(null);
  readonly filtroSoloFijos = signal<boolean>(false);
  readonly busquedaNota = signal<string>('');

  // Modales locales de gastos
  readonly modalGastoEditar = signal<GastoItem | null>(null);
  readonly modalCategoriasAbierto = signal<boolean>(false);

  readonly categoriasActivas = computed<CategoriaGasto[]>(() =>
    this.categorias().filter((c) => !c.archivada)
  );

  readonly categoriasArchivadas = computed<CategoriaGasto[]>(() =>
    this.categorias().filter((c) => c.archivada)
  );

  readonly mapaCategorias = computed<Map<number, CategoriaGasto>>(() => {
    const mapa = new Map<number, CategoriaGasto>();
    for (const c of this.categorias()) {
      mapa.set(c.id, c);
    }
    return mapa;
  });

  readonly gastosFiltrados = computed<GastoItem[]>(() => {
    const catId = this.filtroCategoriaId();
    const soloFijos = this.filtroSoloFijos();
    const q = this.busquedaNota().trim().toLowerCase();
    const mapa = this.mapaCategorias();

    return this.gastos().filter((g) => {
      if (catId !== null && g.categoriaId !== catId) return false;
      if (soloFijos && !g.esRecurrente) return false;
      if (q) {
        const nota = (g.nota || '').toLowerCase();
        const catNom = (mapa.get(g.categoriaId)?.nombre || '').toLowerCase();
        if (!nota.includes(q) && !catNom.includes(q)) return false;
      }
      return true;
    });
  });

  readonly totalFiltrado = computed<number>(() =>
    this.gastosFiltrados().reduce((acc, g) => acc + g.importe, 0)
  );

  readonly hayFiltrosActivos = computed<boolean>(
    () =>
      this.filtroCategoriaId() !== null ||
      this.filtroSoloFijos() ||
      this.busquedaNota().trim().length > 0
  );

  constructor() {
    effect(() => {
      if (!this.auth.autenticado()) {
        this.limpiar();
      }
    });
  }

  limpiar(): void {
    this.mesActivo.set(mesHoyIso());
    this.mesesDisponibles.set([]);
    this.mesesOcultos.set(0);
    this.categorias.set([]);
    this.gastos.set([]);
    this.resumen.set(null);
    this.evolucion.set([]);
    this.evolucionTeaser.set(null);
    this.mediaReal3m.set(null);
    this.bloqueadoPro.set(false);
    this.cargado.set(false);
    this.cargando.set(false);
    this.guardando.set(false);
    this.errorCarga.set(null);
    this.limpiarFiltros();
    this.modalGastoEditar.set(null);
    this.modalCategoriasAbierto.set(false);
  }

  limpiarFiltros(): void {
    this.filtroCategoriaId.set(null);
    this.filtroSoloFijos.set(false);
    this.busquedaNota.set('');
  }

  alternarFiltroCategoria(catId: number): void {
    this.filtroCategoriaId.update((actual) => (actual === catId ? null : catId));
  }

  private aplicarRespuesta(resp: RespuestaGastosMes): void {
    this.mesActivo.set(resp.mes);
    this.mesesDisponibles.set(resp.mesesDisponibles || [resp.mes]);
    this.mesesOcultos.set(resp.mesesOcultos || 0);
    this.categorias.set(resp.categorias || []);
    this.gastos.set(resp.gastos || []);
    this.resumen.set(resp.resumen || null);
    this.evolucion.set(resp.evolucionMensual || []);
    this.evolucionTeaser.set(resp.evolucionTeaser ?? null);
    this.mediaReal3m.set(resp.mediaReal3m ?? null);
    this.bloqueadoPro.set(Boolean(resp.bloqueadoPro));
    this.cargado.set(true);
    this.errorCarga.set(null);
  }

  async cargarMes(mes?: string): Promise<boolean> {
    this.cargando.set(true);
    this.errorCarga.set(null);
    try {
      const resp = await this.api.obtenerMes(mes);
      this.aplicarRespuesta(resp);
      const auto = resp.recurrentesAutoCreados ?? 0;
      if (auto > 0) {
        this.portfolioStore.notificarExito(
          auto === 1
            ? 'Se ha añadido automáticamente 1 gasto fijo del mes anterior.'
            : `Se han añadido automáticamente ${auto} gastos fijos del mes anterior.`
        );
      }
      return true;
    } catch (err: unknown) {
      const msg = this.extraerMensajeError(err, 'No se pudieron cargar tus gastos.');
      if (!this.cargado()) {
        this.errorCarga.set(msg);
      } else {
        this.portfolioStore.notificarError(msg);
      }
      return false;
    } finally {
      this.cargando.set(false);
    }
  }

  async cargarMediaColchon(): Promise<MediaRealGastos | null> {
    try {
      const resp = await this.api.obtenerMedia();
      this.mediaReal3m.set(resp.mediaReal3m ?? null);
      return resp.mediaReal3m ?? null;
    } catch {
      return null;
    }
  }

  async crearGasto(payload: PayloadGasto): Promise<boolean> {
    this.guardando.set(true);
    try {
      const resp = await this.api.crearGasto({
        ...payload,
        mesVista: payload.mesVista || this.mesActivo(),
      });
      this.aplicarRespuesta(resp);
      this.portfolioStore.notificarExito('Gasto añadido.');
      return true;
    } catch (err: unknown) {
      this.portfolioStore.notificarError(
        this.extraerMensajeError(err, 'No se pudo guardar el gasto.')
      );
      return false;
    } finally {
      this.guardando.set(false);
    }
  }

  async actualizarGasto(id: number, payload: PayloadGasto): Promise<boolean> {
    this.guardando.set(true);
    try {
      const resp = await this.api.actualizarGasto(id, {
        ...payload,
        mesVista: payload.mesVista || this.mesActivo(),
      });
      this.aplicarRespuesta(resp);
      this.portfolioStore.notificarExito('Gasto actualizado.');
      return true;
    } catch (err: unknown) {
      this.portfolioStore.notificarError(
        this.extraerMensajeError(err, 'No se pudo actualizar el gasto.')
      );
      return false;
    } finally {
      this.guardando.set(false);
    }
  }

  async eliminarGasto(id: number): Promise<boolean> {
    this.guardando.set(true);
    try {
      const resp = await this.api.eliminarGasto(id, this.mesActivo());
      this.aplicarRespuesta(resp);
      this.portfolioStore.notificarExito('Gasto eliminado.');
      return true;
    } catch (err: unknown) {
      this.portfolioStore.notificarError(
        this.extraerMensajeError(err, 'No se pudo eliminar el gasto.')
      );
      return false;
    } finally {
      this.guardando.set(false);
    }
  }

  async copiarFijosMesAnterior(): Promise<boolean> {
    const mesDestino = this.mesActivo();
    const mesOrigen = mesAnteriorIso(mesDestino);
    this.guardando.set(true);
    try {
      const resp = await this.api.copiarRecurrentes(mesOrigen, mesDestino);
      this.aplicarRespuesta(resp);
      if (resp.creados > 0) {
        const suf = resp.omitidos > 0 ? ` (${resp.omitidos} ya estaban)` : '';
        this.portfolioStore.notificarExito(
          `Se han traído ${resp.creados} gasto(s) fijo(s)${suf}.`
        );
      } else if (resp.omitidos > 0) {
        this.portfolioStore.notificarInfo('Todos los gastos fijos del mes anterior ya están copiados.');
      } else {
        this.portfolioStore.notificarInfo('No había gastos fijos en el mes anterior.');
      }
      return true;
    } catch (err: unknown) {
      this.portfolioStore.notificarError(
        this.extraerMensajeError(err, 'No se pudieron traer los gastos fijos.')
      );
      return false;
    } finally {
      this.guardando.set(false);
    }
  }

  async crearCategoria(payload: PayloadCategoriaGasto): Promise<boolean> {
    this.guardando.set(true);
    try {
      const resp = await this.api.crearCategoria(payload);
      this.categorias.set(resp.categorias || []);
      this.portfolioStore.notificarExito('Categoría creada.');
      await this.cargarMes(this.mesActivo());
      return true;
    } catch (err: unknown) {
      this.portfolioStore.notificarError(
        this.extraerMensajeError(err, 'No se pudo crear la categoría.')
      );
      return false;
    } finally {
      this.guardando.set(false);
    }
  }

  async actualizarCategoria(id: number, payload: PayloadCategoriaGasto): Promise<boolean> {
    this.guardando.set(true);
    try {
      const resp = await this.api.actualizarCategoria(id, payload);
      this.categorias.set(resp.categorias || []);
      this.portfolioStore.notificarExito('Categoría actualizada.');
      await this.cargarMes(this.mesActivo());
      return true;
    } catch (err: unknown) {
      this.portfolioStore.notificarError(
        this.extraerMensajeError(err, 'No se pudo actualizar la categoría.')
      );
      return false;
    } finally {
      this.guardando.set(false);
    }
  }

  async eliminarCategoria(id: number, reasignarA?: number | null): Promise<boolean> {
    this.guardando.set(true);
    try {
      const resp = await this.api.eliminarCategoria(id, reasignarA);
      this.categorias.set(resp.categorias || []);
      if (this.filtroCategoriaId() === id) {
        this.filtroCategoriaId.set(null);
      }
      this.portfolioStore.notificarExito('Categoría eliminada.');
      await this.cargarMes(this.mesActivo());
      return true;
    } catch (err: unknown) {
      this.portfolioStore.notificarError(
        this.extraerMensajeError(err, 'No se pudo eliminar la categoría.')
      );
      return false;
    } finally {
      this.guardando.set(false);
    }
  }

  async reordenarCategorias(ordenIds: number[]): Promise<boolean> {
    if (!ordenIds.length) return false;
    const previas = this.categorias();
    const posMapa = new Map<number, number>();
    ordenIds.forEach((id, idx) => posMapa.set(id, idx));
    const base = ordenIds.length;
    const optimistas = previas
      .map((c, idx) => ({
        ...c,
        orden: posMapa.has(c.id) ? (posMapa.get(c.id) as number) : base + idx,
      }))
      .sort((a, b) => {
        if (a.archivada !== b.archivada) return a.archivada ? 1 : -1;
        if (a.orden !== b.orden) return a.orden - b.orden;
        return a.id - b.id;
      });
    this.categorias.set(optimistas);

    try {
      const resp = await this.api.reordenarCategorias(ordenIds);
      this.categorias.set(resp.categorias || []);
      return true;
    } catch (err: unknown) {
      this.categorias.set(previas);
      this.portfolioStore.notificarError(
        this.extraerMensajeError(err, 'No se pudo guardar el nuevo orden de categorías.')
      );
      return false;
    }
  }

  urlExportarCsv(): string {
    return this.api.urlExportarCsv(this.mesActivo());
  }

  private extraerMensajeError(err: unknown, porDefecto: string): string {
    if (err && typeof err === 'object' && 'error' in err) {
      const inner = (
        err as {
          error?: { codigo?: string; feature?: string; error?: string; errores?: string[] };
        }
      ).error;
      const msg =
        inner && typeof inner.error === 'string' && inner.error
          ? inner.error
          : inner && Array.isArray(inner.errores) && inner.errores.length
            ? inner.errores[0]
            : porDefecto;
      if (inner?.codigo === 'REQUIERE_PRO') {
        this.portfolioStore.alertaPro.set({ mensaje: msg, feature: inner.feature });
      }
      return msg;
    }
    return porDefecto;
  }
}
