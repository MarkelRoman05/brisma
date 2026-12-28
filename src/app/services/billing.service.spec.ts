import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from './auth.service';
import { BillingService } from './billing.service';

describe('BillingService', () => {
  let service: BillingService;
  let auth: AuthService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    service = TestBed.inject(BillingService);
    auth = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
    auth.establecerSesion(
      {
        id: 1,
        email: 'test@ejemplo.com',
        nombre: 'Test',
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
      },
      true,
      'nube',
    );
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('carga estado de suscripción y sincroniza usuario en AuthService', async () => {
    const p = service.cargarEstado();
    const req = httpMock.expectOne('/api/billing/estado');
    expect(req.request.method).toBe('GET');
    req.flush({
      ok: true,
      modoBilling: 'poc',
      planes: [],
      uso: { productosActuales: 7, maxProductos: 8 },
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
    const res = await p;
    expect(res?.uso.productosActuales).toBe(7);
    expect(auth.esPro()).toBe(true);
    expect(auth.esFundador()).toBe(true);
  });

  it('cambia plan PoC en /api/billing/poc/cambiar-plan y refresca estado', async () => {
    const p = service.cambiarPlanPoc('founding');
    const reqPost = httpMock.expectOne('/api/billing/poc/cambiar-plan');
    expect(reqPost.request.method).toBe('POST');
    expect(reqPost.request.body).toEqual({ accion: 'founding' });
    reqPost.flush({
      ok: true,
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

    // El servicio recarga /api/billing/estado tras el cambio
    await Promise.resolve();
    const reqGet = httpMock.expectOne('/api/billing/estado');
    reqGet.flush({
      ok: true,
      modoBilling: 'poc',
      planes: [],
      uso: { productosActuales: 7, maxProductos: null },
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

    const resp = await p;
    expect(resp?.ok).toBe(true);
    expect(auth.esFundador()).toBe(true);
  });
});
