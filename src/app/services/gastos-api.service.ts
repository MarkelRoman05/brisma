import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import {
  MediaRealGastos,
  PayloadCategoriaGasto,
  PayloadGasto,
  RespuestaCategoriasGasto,
  RespuestaCopiarRecurrentes,
  RespuestaGastosMes,
} from '../models/gastos.model';

@Injectable({ providedIn: 'root' })
export class GastosApiService {
  private readonly http = inject(HttpClient);

  obtenerMes(mes?: string): Promise<RespuestaGastosMes> {
    const params = mes ? new HttpParams().set('mes', mes) : undefined;
    return firstValueFrom(this.http.get<RespuestaGastosMes>('/api/gastos', { params }));
  }

  obtenerMedia(): Promise<{ ok: boolean; mediaReal3m: MediaRealGastos }> {
    return firstValueFrom(
      this.http.get<{ ok: boolean; mediaReal3m: MediaRealGastos }>('/api/gastos/media')
    );
  }

  crearGasto(payload: PayloadGasto): Promise<RespuestaGastosMes> {
    return firstValueFrom(this.http.post<RespuestaGastosMes>('/api/gastos', payload));
  }

  actualizarGasto(id: number, payload: PayloadGasto): Promise<RespuestaGastosMes> {
    return firstValueFrom(this.http.put<RespuestaGastosMes>(`/api/gastos/${id}`, payload));
  }

  eliminarGasto(id: number, mes: string): Promise<RespuestaGastosMes> {
    const params = new HttpParams().set('mes', mes);
    return firstValueFrom(this.http.delete<RespuestaGastosMes>(`/api/gastos/${id}`, { params }));
  }

  copiarRecurrentes(mesOrigen: string, mesDestino: string): Promise<RespuestaCopiarRecurrentes> {
    return firstValueFrom(
      this.http.post<RespuestaCopiarRecurrentes>('/api/gastos/copiar-recurrentes', {
        mesOrigen,
        mesDestino,
      })
    );
  }

  listarCategorias(): Promise<RespuestaCategoriasGasto> {
    return firstValueFrom(this.http.get<RespuestaCategoriasGasto>('/api/gastos/categorias'));
  }

  crearCategoria(payload: PayloadCategoriaGasto): Promise<RespuestaCategoriasGasto> {
    return firstValueFrom(
      this.http.post<RespuestaCategoriasGasto>('/api/gastos/categorias', payload)
    );
  }

  actualizarCategoria(id: number, payload: PayloadCategoriaGasto): Promise<RespuestaCategoriasGasto> {
    return firstValueFrom(
      this.http.put<RespuestaCategoriasGasto>(`/api/gastos/categorias/${id}`, payload)
    );
  }

  reordenarCategorias(orden: number[]): Promise<RespuestaCategoriasGasto> {
    return firstValueFrom(
      this.http.put<RespuestaCategoriasGasto>('/api/gastos/categorias/orden', { orden })
    );
  }

  eliminarCategoria(id: number, reasignarA?: number | null): Promise<RespuestaCategoriasGasto> {
    const params =
      reasignarA !== null && reasignarA !== undefined
        ? new HttpParams().set('reasignarA', String(reasignarA))
        : undefined;
    return firstValueFrom(
      this.http.delete<RespuestaCategoriasGasto>(`/api/gastos/categorias/${id}`, { params })
    );
  }

  urlExportarCsv(mes: string): string {
    return `/api/gastos/exportar-csv?mes=${encodeURIComponent(mes)}`;
  }
}
