import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ToastService } from './toast.service';

describe('ToastService', () => {
  let service: ToastService;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({});
    service = TestBed.inject(ToastService);
  });

  afterEach(() => {
    service.limpiar();
    vi.useRealTimers();
  });

  it('añade toasts de las 4 variantes y respeta el límite máximo de 4 visibles', () => {
    service.exito('Primero');
    service.info('Segundo');
    service.aviso('Tercero');
    service.error('Cuarto');
    expect(service.toasts().map((t) => t.tipo)).toEqual(['exito', 'info', 'aviso', 'error']);

    service.exito('Quinto');
    expect(service.toasts().length).toBe(4);
    expect(service.toasts().map((t) => t.mensaje)).toEqual([
      'Segundo',
      'Tercero',
      'Cuarto',
      'Quinto',
    ]);
  });

  it('deduplica en sitio cuando coincide dedupeKey y reinicia el temporizador', () => {
    const id1 = service.info('Tema claro activado.', { dedupeKey: 'tema', duracionMs: 3000 });
    vi.advanceTimersByTime(2000);

    const id2 = service.info('Tema oscuro activado.', { dedupeKey: 'tema', duracionMs: 3000 });
    expect(id2).toBe(id1);
    expect(service.toasts().length).toBe(1);
    expect(service.toasts()[0].mensaje).toBe('Tema oscuro activado.');

    vi.advanceTimersByTime(2000);
    expect(service.toasts().length).toBe(1);

    vi.advanceTimersByTime(1000);
    expect(service.toasts()[0].cerrando).toBe(true);
    vi.advanceTimersByTime(200);
    expect(service.toasts().length).toBe(0);
  });

  it('pausa y reanuda el auto-cierre conservando el tiempo restante', () => {
    const id = service.exito('Guardado', { duracionMs: 4000 });

    vi.advanceTimersByTime(1500);
    service.pausar(id);
    expect(service.toasts()[0].pausado).toBe(true);

    vi.advanceTimersByTime(10000);
    expect(service.toasts().length).toBe(1);
    expect(service.toasts()[0].cerrando).toBe(false);

    service.reanudar(id);
    expect(service.toasts()[0].pausado).toBe(false);

    vi.advanceTimersByTime(2400);
    expect(service.toasts()[0].cerrando).toBe(false);

    vi.advanceTimersByTime(100);
    expect(service.toasts()[0].cerrando).toBe(true);

    vi.advanceTimersByTime(200);
    expect(service.toasts().length).toBe(0);
  });

  it('cierra manualmente un toast con transición de salida', () => {
    const id = service.aviso('Aviso manual', { duracionMs: 0 });
    expect(service.toasts().length).toBe(1);

    service.cerrar(id);
    expect(service.toasts()[0].cerrando).toBe(true);

    vi.advanceTimersByTime(200);
    expect(service.toasts().length).toBe(0);
  });
});
