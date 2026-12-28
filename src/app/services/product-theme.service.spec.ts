import { TestBed } from '@angular/core/testing';
import { PALETA_SLOTS } from './format.service';
import { ProductThemeService } from './product-theme.service';

describe('ProductThemeService', () => {
  let service: ProductThemeService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ProductThemeService);
  });

  it('resuelve el slot semántico por defecto para cada tipo de vehículo', () => {
    expect(service.slotPorDefectoTipo('fondo')).toBe(1);
    expect(service.slotPorDefectoTipo('etf')).toBe(2);
    expect(service.slotPorDefectoTipo('accion')).toBe(3);
    expect(service.slotPorDefectoTipo('pension')).toBe(5);
    expect(service.slotPorDefectoTipo('bono')).toBe(6);
    expect(service.slotPorDefectoTipo('efectivo')).toBe(7);
    expect(service.slotPorDefectoTipo('inmueble')).toBe(8);
    expect(service.slotPorDefectoTipo('deuda')).toBe(10);
    expect(service.slotPorDefectoTipo('cartera')).toBe(11);
    expect(service.slotPorDefectoTipo('desconocido')).toBe(12);
  });

  it('prioriza el slot asignado del producto sobre su tipo', () => {
    expect(service.colorDeProducto({ slot: 3, tipoClave: 'fondo' }, true)).toBe(PALETA_SLOTS[3][1]);
    expect(service.colorDeProducto({ slot: 3, tipoClave: 'fondo' }, false)).toBe(PALETA_SLOTS[3][0]);
  });

  it('usa el tipo como fallback cuando no hay slot', () => {
    expect(service.colorDeProducto({ tipoClave: 'pension' }, true)).toBe(PALETA_SLOTS[5][1]);
    expect(service.colorDeProducto({ tipoClave: 'pension' }, false)).toBe(PALETA_SLOTS[5][0]);
  });

  it('devuelve colores distintos por plan de suscripción', () => {
    const freeDark = service.colorDePlan('free', true);
    const foundingDark = service.colorDePlan('founding', true);
    const proDark = service.colorDePlan('pro_mensual', true);
    expect(freeDark).toBe(PALETA_SLOTS[7][1]);
    expect(foundingDark).toBe(PALETA_SLOTS[6][1]);
    expect(proDark).toBe(PALETA_SLOTS[1][1]);
    expect(service.colorDePlan('founding', false)).toBe(PALETA_SLOTS[6][0]);
  });

  it('devuelve nombres legibles de las paletas', () => {
    expect(service.nombreDeSlot(1)).toBe('Ultramar');
    expect(service.nombreDeSlot(5)).toBe('Esmeralda');
    expect(service.nombreDeSlot(6)).toBe('Oro soberano');
    expect(service.nombreDeSlot(99)).toBe('Ultramar');
  });
});
