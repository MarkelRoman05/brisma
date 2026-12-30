import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RespuestaGastosMes } from '../models/gastos.model';
import { AuthService } from './auth.service';
import { GastosStoreService } from './gastos-store.service';
import { PortfolioStoreService } from './portfolio-store.service';

function respuestaMesDemo(overrides: Partial<RespuestaGastosMes> = {}): RespuestaGastosMes {
  return {
    ok: true,
    mes: '2026-12',
    mesesDisponibles: ['2026-11', '2026-12'],
    mesesOcultos: 0,
    categorias: [
      {
        id: 1,
        nombre: 'Vivienda',
        slot: 1,
        icono: 'home',
        presupuestoMensual: 900,
        orden: 0,
        archivada: false,
        numGastos: 1,
      },
      {
        id: 2,
        nombre: 'Supermercado',
        slot: 5,
        icono: 'cart',
        presupuestoMensual: null,
        orden: 1,
        archivada: false,
        numGastos: 1,
      },
    ],
    gastos: [
      {
        id: 10,
        categoriaId: 1,
        fecha: '2026-12-01',
        importe: 800,
        nota: 'Alquiler piso',
        esRecurrente: true,
      },
      {
        id: 11,
        categoriaId: 2,
        fecha: '2026-12-05',
        importe: 65.5,
        nota: 'Mercadona semanal',
        esRecurrente: false,
      },
    ],
    resumen: {
      mes: '2026-12',
      total: 865.5,
      totalAnterior: 800,
      variacionAbs: 65.5,
      variacionPct: 0.0819,
      totalFijos: 800,
      totalVariables: 65.5,
      pctFijos: 0.9243,
      numGastos: 2,
      mediaDiaria: 30.91,
      recurrentesMesAnterior: 1,
      porCategoria: [
        {
          categoriaId: 1,
          nombre: 'Vivienda',
          slot: 1,
          icono: 'home',
          archivada: false,
          total: 800,
          numGastos: 1,
          pesoPct: 0.9243,
          presupuestoMensual: 900,
          progresoPresupuesto: 0.8889,
          superado: false,
        },
        {
          categoriaId: 2,
          nombre: 'Supermercado',
          slot: 5,
          icono: 'cart',
          archivada: false,
          total: 65.5,
          numGastos: 1,
          pesoPct: 0.0757,
          presupuestoMensual: null,
          progresoPresupuesto: null,
          superado: false,
        },
      ],
    },
    evolucionMensual: [{ mes: '2026-12', total: 865.5, fijos: 800, variables: 65.5 }],
    evolucionTeaser: null,
    mediaReal3m: { media: 820, mesesUsados: 2, meses: ['2026-11', '2026-12'] },
    bloqueadoPro: false,
    ...overrides,
  };
}

describe('GastosStoreService', () => {
  let httpMock: HttpTestingController;
  let store: GastosStoreService;
  let auth: AuthService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    httpMock = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    auth.autenticado.set(true);
    store = TestBed.inject(GastosStoreService);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('carga un mes, aplica filtros locales y calcula el total filtrado', async () => {
    const p = store.cargarMes('2026-12');
    const req = httpMock.expectOne('/api/gastos?mes=2026-12');
    expect(req.request.method).toBe('GET');
    req.flush(respuestaMesDemo());
    expect(await p).toBe(true);

    expect(store.gastosFiltrados().length).toBe(2);
    expect(store.totalFiltrado()).toBeCloseTo(865.5, 2);

    store.alternarFiltroCategoria(1);
    expect(store.gastosFiltrados().length).toBe(1);
    expect(store.totalFiltrado()).toBe(800);

    store.alternarFiltroCategoria(1);
    store.filtroSoloFijos.set(true);
    expect(store.gastosFiltrados().length).toBe(1);

    store.limpiarFiltros();
    store.busquedaNota.set('mercadona');
    expect(store.gastosFiltrados().length).toBe(1);
    expect(store.gastosFiltrados()[0].id).toBe(11);
  });

  it('crea un gasto y actualiza el estado con la respuesta del servidor', async () => {
    const resp = respuestaMesDemo();
    const p = store.crearGasto({
      categoriaId: 2,
      fecha: '2026-12-06',
      importe: 25,
      nota: 'Fruta',
      esRecurrente: false,
      mesVista: '2026-12',
    });
    const req = httpMock.expectOne('/api/gastos');
    expect(req.request.method).toBe('POST');
    req.flush(resp);
    expect(await p).toBe(true);
    expect(store.cargado()).toBe(true);
    expect(store.gastos().length).toBe(2);
  });

  it('limpia el estado al cerrar sesión', async () => {
    const p = store.cargarMes('2026-12');
    httpMock.expectOne('/api/gastos?mes=2026-12').flush(respuestaMesDemo());
    await p;
    expect(store.gastos().length).toBe(2);

    auth.autenticado.set(false);
    TestBed.flushEffects();

    expect(store.cargado()).toBe(false);
    expect(store.gastos().length).toBe(0);
    expect(store.categorias().length).toBe(0);
    expect(store.mediaReal3m()).toBeNull();
  });

  it('notifica cuando el backend añade gastos fijos automáticamente al cargar un mes', async () => {
    const portfolioStore = TestBed.inject(PortfolioStoreService);
    const spy = vi.spyOn(portfolioStore, 'notificarExito');

    const p = store.cargarMes('2026-12');
    httpMock
      .expectOne('/api/gastos?mes=2026-12')
      .flush(respuestaMesDemo({ recurrentesAutoCreados: 1 }));
    expect(await p).toBe(true);
    expect(spy).toHaveBeenCalledWith('Se ha añadido automáticamente 1 gasto fijo del mes anterior.');

    const p2 = store.cargarMes('2026-12');
    httpMock
      .expectOne('/api/gastos?mes=2026-12')
      .flush(respuestaMesDemo({ recurrentesAutoCreados: 3 }));
    expect(await p2).toBe(true);
    expect(spy).toHaveBeenCalledWith('Se han añadido automáticamente 3 gastos fijos del mes anterior.');
  });

  it('reordena categorías de forma optimista y revierte si falla la API', async () => {
    const pLoad = store.cargarMes('2026-12');
    httpMock.expectOne('/api/gastos?mes=2026-12').flush(respuestaMesDemo());
    await pLoad;
    expect(store.categoriasActivas().map((c) => c.id)).toEqual([1, 2]);

    // Éxito: actualiza de inmediato y persiste con PUT
    const pOk = store.reordenarCategorias([2, 1]);
    expect(store.categoriasActivas().map((c) => c.id)).toEqual([2, 1]);
    const reqOk = httpMock.expectOne('/api/gastos/categorias/orden');
    expect(reqOk.request.method).toBe('PUT');
    expect(reqOk.request.body).toEqual({ orden: [2, 1] });
    reqOk.flush({
      ok: true,
      categorias: [
        { ...respuestaMesDemo().categorias[1], orden: 0 },
        { ...respuestaMesDemo().categorias[0], orden: 1 },
      ],
    });
    expect(await pOk).toBe(true);
    expect(store.categoriasActivas().map((c) => c.id)).toEqual([2, 1]);

    // Error: revierte al orden anterior
    const pFail = store.reordenarCategorias([1, 2]);
    expect(store.categoriasActivas().map((c) => c.id)).toEqual([1, 2]);
    const reqFail = httpMock.expectOne('/api/gastos/categorias/orden');
    reqFail.flush({ ok: false, error: 'Error de red' }, { status: 500, statusText: 'Error' });
    expect(await pFail).toBe(false);
    expect(store.categoriasActivas().map((c) => c.id)).toEqual([2, 1]);
  });
});
