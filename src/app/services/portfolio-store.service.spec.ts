import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { DatosPanel, ProductoCalculado } from '../models/portfolio.model';
import { AuthService } from './auth.service';
import { PortfolioStoreService } from './portfolio-store.service';

function crearProductoBase(overrides: Partial<ProductoCalculado>): ProductoCalculado {
  return {
    id: 'p1',
    nombre: 'Fondo Test',
    corto: 'Fondo Test',
    tipo: 'fondo',
    valor: 0,
    serie: [],
    ...overrides,
  };
}

function crearPanelBase(
  fechas: string[],
  productos: ProductoCalculado[],
  totalOverrides: Partial<DatosPanel['total']> = {},
  otrosActivos: ProductoCalculado[] = []
): DatosPanel {
  return {
    generado: fechas[fechas.length - 1] ?? '2025-01-10',
    modo: 'propio',
    titular: 'Test',
    moneda: 'EUR',
    fechaExtracto: fechas[fechas.length - 1] ?? '2025-01-10',
    fechas,
    productos,
    otrosActivos,
    pasivos: [],
    total: {
      patrimonio: 0,
      aportado: 0,
      valorConCoste: 0,
      plusvalia: 0,
      rentabilidad: null,
      tir: null,
      realizado: 0,
      serie: [],
      serieAportado: [],
      porClase: [],
      porEntidad: [],
      porTipo: [],
      hitos: [],
      racha: 0,
      ritmoMensual: 0,
      numAportaciones: 0,
      diasInvertido: fechas.length,
      caidaMaxima: 0,
      caidaMaximaFecha: null,
      ...totalOverrides,
    },
    aportacionesMensuales: { meses: [], porProducto: {}, total: [] },
    objetivo: null,
    comisiones: {
      lineas: [],
      anual: 0,
      base: 0,
      terPonderado: null,
      compraventaPagada: 0,
    },
    rentabilidadAnual: { anos: [], cartera: [], parcial: [], porProducto: {}, desde: {} },
    resumenMensual: [],
    comparador: [],
    comparacion: null,
    indiceCartera: [],
    vivo: null,
    avisos: [],
  };
}

describe('PortfolioStoreService', () => {
  let store: PortfolioStoreService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    store = TestBed.inject(PortfolioStoreService);
  });

  describe('xirr()', () => {
    it('devuelve null si hay menos de 2 flujos o todos tienen el mismo signo', () => {
      expect(store.xirr([])).toBeNull();
      expect(store.xirr([['2024-01-01', -1000]])).toBeNull();
      expect(
        store.xirr([
          ['2024-01-01', -1000],
          ['2025-01-01', -500],
        ])
      ).toBeNull();
      expect(
        store.xirr([
          ['2024-01-01', 1000],
          ['2025-01-01', 500],
        ])
      ).toBeNull();
    });

    it('calcula correctamente la TIR anualizada para un flujo simple a 1 año', () => {
      const tir = store.xirr([
        ['2024-01-01', -1000],
        ['2024-12-31', 1100],
      ]);
      expect(tir).not.toBeNull();
      expect(tir!).toBeCloseTo(0.1, 2);
    });

    it('calcula correctamente la TIR ponderada por fechas con múltiples aportaciones', () => {
      const tir = store.xirr([
        ['2024-01-01', -1000],
        ['2024-07-02', -1000],
        ['2025-01-01', 2150],
      ]);
      expect(tir).not.toBeNull();
      expect(tir!).toBeCloseTo(0.1008, 2);
    });
  });

  describe('calcularMetricas() · Max Drawdown sin sesgo de aportaciones', () => {
    it('usa caidaMaxima del backend cuando no hay filtros activos', () => {
      const fechas = ['2025-01-01', '2025-01-02', '2025-01-03'];
      const p1 = crearProductoBase({
        id: 'p1',
        valor: 11000,
        aportado: 11000,
        serie: [1000, 10800, 11000],
        serieAportado: [1000, 11000, 11000],
      });
      store.datos.set(
        crearPanelBase(fechas, [p1], {
          caidaMaxima: -0.225,
          caidaMaximaFecha: '2025-01-02',
        })
      );

      const m = store.calcularMetricas(store.todosComponentes());
      expect(m.caida).toBe(-0.225);
      expect(m.caidaFecha).toBe('2025-01-02');
    });

    it('calcula el Max DD sobre navSerie cuando está filtrado a 1 producto con NAV válido', () => {
      const fechas = ['2025-01-01', '2025-01-02', '2025-01-03', '2025-01-04'];
      const fondo = crearProductoBase({
        id: 'fondo',
        valor: 11000,
        aportado: 11000,
        // El valor bruto sube por una aportación masiva el 2025-01-03 pese a caer el VL un 25 %
        serie: [1000, 1200, 10900, 11000],
        serieAportado: [1000, 1000, 11000, 11000],
        navSerie: [100, 120, 90, 95],
      });
      const cash = crearProductoBase({
        id: 'cash',
        tipo: 'efectivo',
        valor: 2000,
        serie: [2000, 2000, 2000, 2000],
      });
      store.datos.set(
        crearPanelBase(fechas, [fondo], { caidaMaxima: -0.1, caidaMaximaFecha: '2025-01-03' }, [
          cash,
        ])
      );

      const m = store.calcularMetricas([fondo]);
      expect(m.caida).toBeCloseTo(-0.25, 4);
      expect(m.caidaFecha).toBe('2025-01-03');
    });

    it('usa TWR diario aproximado en subconjuntos para que una gran aportación no oculte la caída', () => {
      const fechas = ['2025-01-01', '2025-01-02', '2025-01-03', '2025-01-04'];
      // Sin navSerie (p. ej. combinación de 2 fondos o producto sin navSerie):
      // Día 0: 1000 € invertidos -> valor 1000 €
      // Día 1: mercado cae -30 % (de 1000 a 700) y el usuario aporta +5000 € -> valor 5700 €, aportado 6000 €
      // Día 2: mercado cae otro -10 % -> valor 5130 €
      // TWR acumulado: 100 -> 70 -> 63 => Max DD = -37 % el 2025-01-03
      const p1 = crearProductoBase({
        id: 'p1',
        valor: 3000,
        aportado: 3500,
        serie: [500, 2850, 2565, 2700],
        serieAportado: [500, 3000, 3000, 3000],
      });
      const p2 = crearProductoBase({
        id: 'p2',
        valor: 3000,
        aportado: 3500,
        serie: [500, 2850, 2565, 2700],
        serieAportado: [500, 3000, 3000, 3000],
      });
      const p3 = crearProductoBase({
        id: 'p3',
        valor: 1000,
        aportado: 1000,
        serie: [1000, 1000, 1000, 1000],
        serieAportado: [1000, 1000, 1000, 1000],
      });
      store.datos.set(crearPanelBase(fechas, [p1, p2, p3]));

      const m = store.calcularMetricas([p1, p2]);
      expect(m.caida).toBeCloseTo(-0.37, 4);
      expect(m.caidaFecha).toBe('2025-01-03');
    });

    it('hace fallback a serie bruta solo cuando no hay flujos de inversión', () => {
      const fechas = ['2025-01-01', '2025-01-02', '2025-01-03'];
      const inmueble = crearProductoBase({
        id: 'casa',
        tipo: 'inmueble',
        valor: 90000,
        serie: [100000, 85000, 90000],
      });
      const otro = crearProductoBase({
        id: 'cash',
        tipo: 'efectivo',
        valor: 5000,
        serie: [5000, 5000, 5000],
      });
      store.datos.set(crearPanelBase(fechas, [], {}, [inmueble, otro]));

      const m = store.calcularMetricas([inmueble]);
      expect(m.caida).toBeCloseTo(-0.15, 4);
      expect(m.caidaFecha).toBe('2025-01-02');
    });
  });

  describe('restablecerContrasena()', () => {
    it('limpia la sesión local al restablecer contraseña estando autenticado', async () => {
      const auth = TestBed.inject(AuthService);
      const httpMock = TestBed.inject(HttpTestingController);
      const router = TestBed.inject(Router);
      let navegacion: unknown[] | null = null;
      const origNavigate = router.navigate.bind(router);
      router.navigate = (commands: unknown[]) => {
        navegacion = commands;
        return Promise.resolve(true);
      };

      try {
        auth.establecerSesion({ id: 1, email: 'ana@ejemplo.com', nombre: 'Ana' }, true, 'nube');
        store.preciosVivo.set({ btc: 90000 });
        store.ultimaActualizacion.set('2026-12-27T16:00:00Z');

        const promesa = store.restablecerContrasena('tok-valido', 'NuevaClave123');
        const req = httpMock.expectOne('/api/auth/restablecer');
        req.flush({ ok: true, mensaje: 'Contraseña actualizada.' });

        const res = await promesa;
        expect(res.ok).toBe(true);
        expect(store.autenticado()).toBe(false);
        expect(store.usuario()).toBeNull();
        expect(store.preciosVivo()).toEqual({});
        expect(store.ultimaActualizacion()).toBeNull();
        expect(store.datos()).toBeNull();
        expect(store.cartera()).toBeNull();
        expect(navegacion).toEqual(['/login']);
      } finally {
        router.navigate = origNavigate;
        httpMock.verify();
      }
    });
  });

  describe('inicializarApp() y actualización en vivo', () => {
    it('libera cargandoDatos tras GET /api/panel sin bloquearse por POST /api/actualizar', async () => {
      const httpMock = TestBed.inject(HttpTestingController);
      const router = TestBed.inject(Router);
      const origNavigate = router.navigate.bind(router);
      router.navigate = () => Promise.resolve(true);
      const esperar = () => new Promise<void>((r) => setTimeout(r, 0));
      const panelInicial = crearPanelBase(['2026-12-23'], [
        crearProductoBase({
          id: 'p1',
          valor: 1000,
          aportado: 800,
          plusvalia: 200,
          rentabilidad: 0.25,
          participaciones: 10,
          nav: 100,
          fuentePrecio: 'Morningstar',
          serie: [1000],
        }),
      ]);
      const panelActualizado = crearPanelBase(['2026-12-24'], [
        crearProductoBase({
          id: 'p1',
          valor: 1050,
          aportado: 800,
          plusvalia: 250,
          rentabilidad: 0.3125,
          participaciones: 10,
          nav: 105,
          fuentePrecio: 'Morningstar',
          serie: [1050],
        }),
      ]);

      try {
        const initPromise = store.inicializarApp();
        expect(store.cargandoInicial()).toBe(true);

        const reqYo = httpMock.expectOne('/api/auth/yo');
        reqYo.flush({
          ok: true,
          autenticado: true,
          modo: 'nube',
          usuario: {
            id: 1,
            email: 'ana@ejemplo.com',
            nombre: 'Ana',
            suscripcion: {
              plan: 'founding',
              estado: 'active',
              proveedor: 'poc',
              esPro: true,
              enTrial: false,
              diasTrialRestantes: 0,
              esFundador: true,
              trialFin: null,
              periodoInicio: null,
              periodoFin: null,
              cancelarAlFinal: false,
              modoBilling: 'poc',
            },
          },
        });
        await initPromise;
        expect(store.cargandoInicial()).toBe(false);
        await esperar();

        expect(store.cargandoDatos()).toBe(true);
        const reqPanel = httpMock.expectOne('/api/panel');
        reqPanel.flush({
          ok: true,
          datos: panelInicial,
          cartera: {
            titular: 'Ana',
            productos: [{ id: 'p1', fuente: 'morningstar' }],
            movimientos: [],
            valoraciones: [],
          },
        });
        await esperar();

        // Al llegar /api/panel (con cartera incluida), skeletons se quitan de inmediato
        // y no debe pedirse un GET /api/cartera redundante.
        httpMock.expectNone('/api/cartera');
        expect(store.cargandoDatos()).toBe(false);
        expect(store.datos()?.productos[0].valor).toBe(1000);
        expect(store.actualizandoPrecios()).toBe(true);
        expect(store.hayActivosEnVivo()).toBe(true);

        // Tanto /api/actualizar como /api/precios-vivo corren en segundo plano en paralelo
        const reqAct = httpMock.expectOne('/api/actualizar');
        const reqVivo = httpMock.expectOne('/api/precios-vivo');
        reqVivo.flush({ ok: true, actualizado: '2026-12-28T19:00:00Z', precios: { p1: 108 } });
        reqAct.flush({
          ok: true,
          panel: panelActualizado,
          cartera: {
            titular: 'Ana',
            productos: [{ id: 'p1', fuente: 'morningstar' }],
            movimientos: [],
            valoraciones: [],
          },
        });
        await esperar();

        // No debe haber GET /api/cartera redundante si POST /api/actualizar devolvió cartera
        httpMock.expectNone('/api/cartera');
        expect(store.actualizandoPrecios()).toBe(false);
        expect(store.datos()?.productos[0].valor).toBe(1050);
        expect(store.preciosVivo()).toEqual({ p1: 108 });

        const logoutPromise = store.logout();
        httpMock.expectOne('/api/auth/logout').flush({ ok: true });
        await logoutPromise;
      } finally {
        router.navigate = origNavigate;
        httpMock.verify();
      }
    });

    it('detecta morningstar, yahoo y coingecko en hayActivosEnVivo() y excluye manual/Free', () => {
      const auth = TestBed.inject(AuthService);
      auth.establecerSesion(
        {
          id: 1,
          email: 'pro@ejemplo.com',
          nombre: 'Pro',
          suscripcion: {
            plan: 'founding',
            estado: 'active',
            proveedor: 'poc',
            esPro: true,
            enTrial: false,
            diasTrialRestantes: 0,
            esFundador: true,
            trialFin: null,
            periodoInicio: null,
            periodoFin: null,
            cancelarAlFinal: false,
            modoBilling: 'poc',
          },
        },
        true,
        'nube'
      );

      for (const fuentePrecio of ['Morningstar', 'Yahoo Finance', 'CoinGecko']) {
        store.datos.set(
          crearPanelBase(['2026-12-28'], [
            crearProductoBase({ id: 'p1', participaciones: 5, fuentePrecio }),
          ])
        );
        expect(store.hayActivosEnVivo()).toBe(true);
      }

      store.datos.set(
        crearPanelBase(['2026-12-28'], [
          crearProductoBase({ id: 'm1', participaciones: 5, fuentePrecio: 'Valor anotado a mano' }),
        ])
      );
      expect(store.hayActivosEnVivo()).toBe(false);

      // En plan Gratis no debe activar precios en vivo
      auth.establecerSesion(
        {
          id: 1,
          email: 'free@ejemplo.com',
          nombre: 'Free',
          suscripcion: {
            plan: 'free',
            estado: 'expired',
            proveedor: 'poc',
            esPro: false,
            enTrial: false,
            diasTrialRestantes: 0,
            esFundador: false,
            trialFin: null,
            periodoInicio: null,
            periodoFin: null,
            cancelarAlFinal: false,
            modoBilling: 'poc',
          },
        },
        true,
        'nube'
      );
      store.datos.set(
        crearPanelBase(['2026-12-28'], [
          crearProductoBase({ id: 'p1', participaciones: 5, fuentePrecio: 'Morningstar' }),
        ])
      );
      expect(store.hayActivosEnVivo()).toBe(false);
    });

    it('calcula valor, plusvalía y rentabilidad en vivo de forma coherente', () => {
      const prod = crearProductoBase({
        id: 'etf',
        valor: 1000,
        aportado: 800,
        plusvalia: 200,
        rentabilidad: 0.25,
        participaciones: 10,
        nav: 100,
      });
      store.preciosVivo.set({ etf: 120 });

      expect(store.valorProductoConVivo(prod)).toBe(1200);
      expect(store.ajusteVivoProducto(prod)).toBe(200);
      expect(store.plusvaliaProductoConVivo(prod)).toBe(400);
      expect(store.rentabilidadProductoConVivo(prod)).toBeCloseTo(0.5, 6);
    });

    it('fusiona precios parciales sin perder precios válidos, deduplica y se detiene en 402', async () => {
      const auth = TestBed.inject(AuthService);
      const httpMock = TestBed.inject(HttpTestingController);
      try {
        auth.establecerSesion(
          {
            id: 1,
            email: 'pro@ejemplo.com',
            nombre: 'Pro',
            suscripcion: {
              plan: 'founding',
              estado: 'active',
              proveedor: 'poc',
              esPro: true,
              enTrial: false,
              diasTrialRestantes: 0,
              esFundador: true,
              trialFin: null,
              periodoInicio: null,
              periodoFin: null,
              cancelarAlFinal: false,
              modoBilling: 'poc',
            },
          },
          true,
          'nube'
        );
        store.datos.set(
          crearPanelBase(['2026-12-28'], [
            crearProductoBase({ id: 'a', participaciones: 1, fuentePrecio: 'Yahoo Finance' }),
            crearProductoBase({ id: 'b', participaciones: 2, fuentePrecio: 'Morningstar' }),
          ])
        );
        store.preciosVivo.set({ a: 50, b: 20, borrado: 99 });

        // Dos llamadas concurrentes deben compartir una sola petición HTTP
        const p1 = store.actualizarPrecioVivo();
        const p2 = store.actualizarPrecioVivo();
        const req1 = httpMock.expectOne('/api/precios-vivo');
        req1.flush({ ok: true, actualizado: '2026-12-28T19:01:00Z', precios: { a: 55 } });
        await Promise.all([p1, p2]);

        expect(store.preciosVivo()).toEqual({ a: 55, b: 20 });

        // Si el backend devuelve 402, se detiene el polling vivo hasta que cambie el plan
        const p402 = store.actualizarPrecioVivo();
        httpMock.expectOne('/api/precios-vivo').flush({ ok: false }, { status: 402, statusText: 'Payment Required' });
        await p402;

        await store.actualizarPrecioVivo();
        httpMock.expectNone('/api/precios-vivo');
      } finally {
        httpMock.verify();
      }
    });

    it('expone errorCargaInicial si falla /api/panel y permite reintentar', async () => {
      const httpMock = TestBed.inject(HttpTestingController);
      const auth = TestBed.inject(AuthService);
      try {
        auth.establecerSesion({ id: 1, email: 'ana@ejemplo.com', nombre: 'Ana' }, true, 'nube');

        const pFail = store.reintentarCargaInicial();
        httpMock
          .expectOne('/api/panel')
          .flush({ error: 'Servidor temporalmente no disponible.' }, { status: 503, statusText: 'Service Unavailable' });
        await pFail;

        expect(store.cargandoDatos()).toBe(false);
        expect(store.datos()).toBeNull();
        expect(store.errorCargaInicial()).toBe('Servidor temporalmente no disponible.');

        const pRetry = store.reintentarCargaInicial();
        httpMock.expectOne('/api/panel').flush({
          ok: true,
          datos: crearPanelBase(['2026-12-28'], []),
          cartera: { titular: 'Ana', productos: [], movimientos: [], valoraciones: [] },
        });
        await pRetry;

        expect(store.errorCargaInicial()).toBeNull();
        expect(store.datos()).not.toBeNull();
        expect(store.cargandoDatos()).toBe(false);
      } finally {
        httpMock.verify();
      }
    });

    it('activa cargandoCopias en cargarCopias y cargandoDatos en cargarEjemplo, empezarConMiCartera y reiniciarCartera', async () => {
      const httpMock = TestBed.inject(HttpTestingController);
      const router = TestBed.inject(Router);
      vi.spyOn(router, 'navigate').mockResolvedValue(true);
      try {
        // cargarCopias
        const pCopias = store.cargarCopias();
        expect(store.cargandoCopias()).toBe(true);
        httpMock.expectOne('/api/copias').flush({ ok: true, copias: [] });
        await pCopias;
        expect(store.cargandoCopias()).toBe(false);

        // cargarEjemplo
        const pEjemplo = store.cargarEjemplo();
        expect(store.cargandoDatos()).toBe(true);
        httpMock
          .expectOne('/api/cargar-ejemplo')
          .flush({ ok: true, panel: crearPanelBase(['2026-12-28'], []) });
        await Promise.resolve();
        httpMock
          .match('/api/cartera')
          .forEach((req) =>
            req.flush({ ok: true, cartera: { titular: 'Demo', productos: [], movimientos: [], valoraciones: [] } }),
          );
        await pEjemplo;
        expect(store.cargandoDatos()).toBe(false);

        // empezarConMiCartera
        const pEmpezar = store.empezarConMiCartera();
        expect(store.cargandoDatos()).toBe(true);
        httpMock
          .expectOne('/api/empezar')
          .flush({ ok: true, panel: crearPanelBase(['2026-12-28'], []) });
        await Promise.resolve();
        httpMock
          .match('/api/cartera')
          .forEach((req) =>
            req.flush({ ok: true, cartera: { titular: 'Yo', productos: [], movimientos: [], valoraciones: [] } }),
          );
        await pEmpezar;
        expect(store.cargandoDatos()).toBe(false);

        // reiniciarCartera
        const pReiniciar = store.reiniciarCartera();
        expect(store.cargandoDatos()).toBe(true);
        httpMock
          .expectOne('/api/reiniciar')
          .flush({ ok: true, panel: crearPanelBase(['2026-12-28'], []) });
        await Promise.resolve();
        httpMock
          .match('/api/cartera')
          .forEach((req) =>
            req.flush({ ok: true, cartera: { titular: 'Yo', productos: [], movimientos: [], valoraciones: [] } }),
          );
        await pReiniciar;
        expect(store.cargandoDatos()).toBe(false);
      } finally {
        httpMock.verify();
      }
    });
  });
});

