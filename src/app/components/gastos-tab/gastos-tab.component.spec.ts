import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RespuestaGastosMes } from '../../models/gastos.model';
import { AuthService } from '../../services/auth.service';
import { PortfolioStoreService } from '../../services/portfolio-store.service';
import { GastosTabComponent } from './gastos-tab.component';

function panelGastosDemo(overrides: Partial<RespuestaGastosMes> = {}): RespuestaGastosMes {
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
        presupuestoMensual: 700,
        orden: 0,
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
        nota: 'Alquiler',
        esRecurrente: true,
      },
    ],
    resumen: {
      mes: '2026-12',
      total: 800,
      totalAnterior: 750,
      variacionAbs: 50,
      variacionPct: 0.0667,
      totalFijos: 800,
      totalVariables: 0,
      pctFijos: 1,
      numGastos: 1,
      mediaDiaria: 28.57,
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
          pesoPct: 1,
          presupuestoMensual: 700,
          progresoPresupuesto: 1.1429,
          superado: true,
        },
      ],
    },
    evolucionMensual: [{ mes: '2026-12', total: 800, fijos: 800, variables: 0 }],
    evolucionTeaser: null,
    mediaReal3m: { media: 775, mesesUsados: 2, meses: ['2026-11', '2026-12'] },
    bloqueadoPro: false,
    ...overrides,
  };
}

describe('GastosTabComponent', () => {
  let httpMock: HttpTestingController;
  let auth: AuthService;
  let portfolioStore: PortfolioStoreService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GastosTabComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    httpMock = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    portfolioStore = TestBed.inject(PortfolioStoreService);
    auth.autenticado.set(true);
    auth.modoAuth.set('nube');
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('muestra gastos Pro con presupuestos y oculta el importe del donut en modo discreto', async () => {
    auth.usuario.set({
      id: 1,
      email: 'pro@ejemplo.com',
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
      },
    });
    portfolioStore.modoPrivado.set(true);

    const fixture = TestBed.createComponent(GastosTabComponent);
    fixture.detectChanges();
    httpMock.expectOne('/api/gastos').flush(panelGastosDemo());
    await fixture.whenStable();
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Alquiler');
    expect(el.textContent).toContain('Superado');
    expect(el.querySelector('.pro-gate-overlay')).toBeNull();
    // Donut central oculto en modo discreto
    expect(el.querySelector('.donutValor')?.textContent?.trim()).toBe('••••');
  });

  it('muestra cap-pro-gate y aviso de meses ocultos para plan Gratis', async () => {
    auth.usuario.set({
      id: 2,
      email: 'free@ejemplo.com',
      nombre: 'Luis',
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
      },
    });

    const fixture = TestBed.createComponent(GastosTabComponent);
    fixture.detectChanges();
    httpMock.expectOne('/api/gastos').flush(
      panelGastosDemo({
        mesesOcultos: 2,
        bloqueadoPro: true,
        evolucionMensual: [],
        evolucionTeaser: { mesesConDatos: 4 },
      })
    );
    await fixture.whenStable();
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.banner-trial')).toBeTruthy();
    expect(el.textContent).toContain('2 meses anteriores');
    expect(el.querySelector('.pro-gate-overlay')).toBeTruthy();
    expect(el.textContent).toContain('Ya tienes datos en 4 meses');
  });
});
