import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RestablecerComponent } from './restablecer.component';
import { PortfolioStoreService } from '../../services/portfolio-store.service';

describe('RestablecerComponent', () => {
  const crearStoreMock = (overrides?: Partial<Record<string, unknown>>) => ({
    errorGlobal: signal<string | null>(null),
    notificarError: function (msg: string) {
      this.errorGlobal.set(msg);
    },
    validarTokenRecuperacion: () => Promise.resolve({ valido: true }),
    restablecerContrasena: () => Promise.resolve({ ok: true }),
    ...overrides,
  });

  afterEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('muestra estado inválido sin formulario cuando falta el token', async () => {
    window.history.replaceState(null, '', '/restablecer');
    const store = crearStoreMock();
    TestBed.configureTestingModule({
      imports: [RestablecerComponent],
      providers: [provideRouter([]), { provide: PortfolioStoreService, useValue: store }],
    });

    const fixture = TestBed.createComponent(RestablecerComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.estado()).toBe('invalido');
    expect(el.querySelector('form')).toBeNull();
    expect(el.textContent).toContain('Falta el token de recuperación');
    expect(el.querySelector('a[href="/recuperar"]')).not.toBeNull();
  });

  it('valida el token y muestra el formulario cuando es válido', async () => {
    window.history.replaceState(null, '', '/restablecer#token=tok-valido');
    let tokenValidado = '';
    const store = crearStoreMock({
      validarTokenRecuperacion: (tok: string) => {
        tokenValidado = tok;
        return Promise.resolve({ valido: true });
      },
    });
    TestBed.configureTestingModule({
      imports: [RestablecerComponent],
      providers: [provideRouter([]), { provide: PortfolioStoreService, useValue: store }],
    });

    const fixture = TestBed.createComponent(RestablecerComponent);
    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(tokenValidado).toBe('tok-valido');
    expect(window.location.hash).toBe('');
    expect(fixture.componentInstance.estado()).toBe('valido');
    expect(el.querySelector('form')).not.toBeNull();
  });

  it('oculta el formulario y muestra error persistente cuando el token está usado o caducado', async () => {
    window.history.replaceState(null, '', '/restablecer#token=tok-usado');
    const store = crearStoreMock({
      validarTokenRecuperacion: () =>
        Promise.resolve({
          valido: false,
          error: 'El enlace de recuperación no es válido o ha caducado. Solicita uno nuevo.',
        }),
    });
    TestBed.configureTestingModule({
      imports: [RestablecerComponent],
      providers: [provideRouter([]), { provide: PortfolioStoreService, useValue: store }],
    });

    const fixture = TestBed.createComponent(RestablecerComponent);
    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.estado()).toBe('invalido');
    expect(el.querySelector('form')).toBeNull();
    expect(el.textContent).toContain('no es válido o ha caducado');
    expect(el.querySelector('a[href="/recuperar"]')).not.toBeNull();
  });

  it('transiciona a estado inválido si el servidor devuelve TOKEN_INVALIDO al enviar', async () => {
    window.history.replaceState(null, '', '/restablecer#token=tok-expira-luego');
    const store = crearStoreMock({
      validarTokenRecuperacion: () => Promise.resolve({ valido: true }),
      restablecerContrasena: () =>
        Promise.resolve({
          ok: false,
          codigo: 'TOKEN_INVALIDO',
          error: 'El enlace de recuperación no es válido o ha caducado. Solicita uno nuevo.',
        }),
    });
    TestBed.configureTestingModule({
      imports: [RestablecerComponent],
      providers: [provideRouter([]), { provide: PortfolioStoreService, useValue: store }],
    });

    const fixture = TestBed.createComponent(RestablecerComponent);
    await fixture.whenStable();
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    expect(comp.estado()).toBe('valido');

    comp.clave = 'NuevaClave123';
    comp.claveConfirm = 'NuevaClave123';
    await comp.enviar();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(comp.estado()).toBe('invalido');
    expect(store.errorGlobal()).toBeNull();
    expect(el.querySelector('form')).toBeNull();
    expect(el.textContent).toContain('no es válido o ha caducado');
  });
});
