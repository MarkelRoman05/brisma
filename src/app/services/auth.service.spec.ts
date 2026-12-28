import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('consulta la sesión actual en /api/auth/yo', async () => {
    const p = service.consultarSesion();
    const req = httpMock.expectOne('/api/auth/yo');
    expect(req.request.method).toBe('GET');
    req.flush({
      autenticado: true,
      modo: 'nube',
      usuario: { id: 1, email: 'ana@ejemplo.com', nombre: 'Ana' },
    });
    const resp = await p;
    expect(resp.autenticado).toBe(true);
    expect(resp.usuario?.email).toBe('ana@ejemplo.com');
  });

  it('envía login y limpia estado en logout', async () => {
    const pLogin = service.login('ana@ejemplo.com', 'clave-segura-123');
    const reqLogin = httpMock.expectOne('/api/auth/login');
    expect(reqLogin.request.method).toBe('POST');
    reqLogin.flush({
      ok: true,
      usuario: { id: 1, email: 'ana@ejemplo.com', nombre: 'Ana' },
    });
    const res = await pLogin;
    service.establecerSesion(res.usuario, true, 'nube');
    expect(service.autenticado()).toBe(true);
    expect(service.usuario()?.nombre).toBe('Ana');

    const pLogout = service.logout();
    const reqLogout = httpMock.expectOne('/api/auth/logout');
    expect(reqLogout.request.method).toBe('POST');
    reqLogout.flush({ ok: true });
    await pLogout;

    expect(service.autenticado()).toBe(false);
    expect(service.usuario()).toBeNull();
  });

  it('solicita recuperación de contraseña en /api/auth/recuperar', async () => {
    const p = service.solicitarRecuperacion('ana@ejemplo.com');
    const req = httpMock.expectOne('/api/auth/recuperar');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ email: 'ana@ejemplo.com' });
    req.flush({ ok: true, mensaje: 'Enviado' });
    const res = await p;
    expect(res.ok).toBe(true);
  });

  it('valida token de recuperación en /api/auth/restablecer/validar', async () => {
    const p = service.validarTokenRecuperacion('tok-abc');
    const req = httpMock.expectOne('/api/auth/restablecer/validar');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ token: 'tok-abc' });
    req.flush({ ok: true });
    const res = await p;
    expect(res.ok).toBe(true);
  });

  it('restablece contraseña en /api/auth/restablecer', async () => {
    const p = service.restablecerContrasena('tok-abc', 'NuevaClave123');
    const req = httpMock.expectOne('/api/auth/restablecer');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ token: 'tok-abc', clave: 'NuevaClave123' });
    req.flush({ ok: true, mensaje: 'Contraseña actualizada' });
    const res = await p;
    expect(res.ok).toBe(true);
  });

  it('obtiene provincias con caché en /api/auth/provincias y las envía en registro/perfil', async () => {
    const p1 = service.obtenerProvincias();
    const reqProv = httpMock.expectOne('/api/auth/provincias');
    reqProv.flush({
      ok: true,
      provincias: [{ codigo: 'bizkaia', nombre: 'Bizkaia', comunidad: 'País Vasco', regimen: 'pais_vasco_bizkaia' }],
    });
    const lista1 = await p1;
    expect(lista1.length).toBe(1);
    // Segunda llamada usa caché
    const lista2 = await service.obtenerProvincias();
    expect(lista2).toBe(lista1);

    const pReg = service.registro('Jon', 'jon@ejemplo.com', 'ClaveSegura1', 'bizkaia');
    const reqReg = httpMock.expectOne('/api/auth/registro');
    expect(reqReg.request.body).toEqual({
      nombre: 'Jon',
      email: 'jon@ejemplo.com',
      clave: 'ClaveSegura1',
      provincia: 'bizkaia',
    });
    reqReg.flush({
      ok: true,
      usuario: {
        id: 2,
        email: 'jon@ejemplo.com',
        nombre: 'Jon',
        provincia: 'bizkaia',
        regimenFiscal: 'pais_vasco_bizkaia',
        suscripcion: {
          plan: 'free',
          estado: 'trialing',
          proveedor: 'poc',
          esPro: true,
          enTrial: true,
          diasTrialRestantes: 14,
          esFundador: false,
          trialFin: null,
          periodoInicio: null,
          periodoFin: null,
          cancelarAlFinal: false,
        },
      },
    });
    const resReg = await pReg;
    service.establecerSesion(resReg.usuario, true, 'nube');
    expect(service.esPro()).toBe(true);
    expect(service.enTrial()).toBe(true);
    expect(service.diasTrialRestantes()).toBe(14);
    expect(service.esFundador()).toBe(false);
  });

  it('expone esPro=false en Free y esPro=true en modo local o Plan Fundador', () => {
    service.establecerSesion(
      {
        id: 3,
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
        },
      },
      true,
      'nube',
    );
    expect(service.esPro()).toBe(false);
    expect(service.esFundador()).toBe(false);

    service.establecerSesion(
      {
        id: 4,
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
        },
      },
      true,
      'nube',
    );
    expect(service.esPro()).toBe(true);
    expect(service.esFundador()).toBe(true);

    service.establecerSesion(null, true, 'local');
    expect(service.esPro()).toBe(true);
  });
});
