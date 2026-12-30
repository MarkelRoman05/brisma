import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AjustesComponent } from './ajustes.component';
import { AuthService } from '../../services/auth.service';
import { PortfolioStoreService } from '../../services/portfolio-store.service';
import { DatosPanel, Usuario } from '../../models/portfolio.model';

function crearUsuarioBase(overrides?: Partial<Usuario>): Usuario {
  return {
    id: 1,
    nombre: 'Markel',
    email: 'markel@example.com',
    provincia: 'bizkaia',
    regimenFiscal: 'pais_vasco_bizkaia',
    perfilFiscal: {
      tipoMarginalIrpf: 37,
      perdidasAnteriores: { '2024': 500 },
    },
    suscripcion: {
      plan: 'pro_mensual',
      estado: 'active',
      proveedor: 'manual',
      trialFin: null,
      periodoInicio: null,
      periodoFin: null,
      esPro: true,
      esFundador: false,
      enTrial: false,
      diasTrialRestantes: 0,
      cancelarAlFinal: false,
      limites: {},
      modoBilling: 'poc',
    },
    ...overrides,
  };
}

function setInput(fixture: ComponentFixture<AjustesComponent>, selector: string, value: string): HTMLInputElement {
  const input = fixture.nativeElement.querySelector(selector) as HTMLInputElement;
  expect(input).not.toBeNull();
  input.value = value;
  input.dispatchEvent(new Event('input'));
  fixture.detectChanges();
  return input;
}

function setSelect(fixture: ComponentFixture<AjustesComponent>, selector: string, value: string): HTMLSelectElement {
  const select = fixture.nativeElement.querySelector(selector) as HTMLSelectElement;
  expect(select).not.toBeNull();
  select.value = value;
  select.dispatchEvent(new Event('change'));
  fixture.detectChanges();
  return select;
}

function setCheckbox(fixture: ComponentFixture<AjustesComponent>, selector: string, checked: boolean): HTMLInputElement {
  const input = fixture.nativeElement.querySelector(selector) as HTMLInputElement;
  expect(input).not.toBeNull();
  input.checked = checked;
  input.dispatchEvent(new Event('change'));
  fixture.detectChanges();
  return input;
}

async function flush(fixture: ComponentFixture<AjustesComponent>): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}

describe('AjustesComponent', () => {
  function setup(opciones?: {
    usuario?: Usuario;
    actualizarPerfil?: (datos: Record<string, unknown>) => Promise<string | null>;
    eliminarCuenta?: (clave: string, email: string) => Promise<string | null>;
  }) {
    const usuarioSig = signal<Usuario | null>(opciones?.usuario ?? crearUsuarioBase());
    const storeMock = {
      usuario: usuarioSig,
      datos: signal<DatosPanel | null>(null),
      cartera: signal(null),
      suscripcion: signal(usuarioSig()?.suscripcion ?? null),
      esPro: signal(true),
      temaPreferencia: signal<'claro' | 'oscuro' | 'sistema'>('oscuro'),
      modoPrivado: signal(false),
      modalAyudaAbierto: signal(false),
      fijarTema: () => {},
      alternarPrivado: () => {},
      actualizarPerfil:
        opciones?.actualizarPerfil ??
        (async (datos: Record<string, unknown>) => {
          const actual = usuarioSig()!;
          usuarioSig.set({
            ...actual,
            nombre: typeof datos['nombre'] === 'string' ? datos['nombre'] : actual.nombre,
            email: typeof datos['email'] === 'string' ? datos['email'] : actual.email,
            provincia:
              typeof datos['provincia'] === 'string' ? datos['provincia'] : actual.provincia,
            perfilFiscal: datos['perfilFiscal'] as Usuario['perfilFiscal'],
          });
          return null;
        }),
      eliminarCuenta: opciones?.eliminarCuenta ?? (async () => null),
    };

    const authMock = {
      obtenerProvincias: async () => [
        { codigo: 'bizkaia', nombre: 'Bizkaia / Vizcaya', comunidad: 'País Vasco', regimen: 'pais_vasco_bizkaia' },
        { codigo: 'madrid', nombre: 'Madrid', comunidad: 'Comunidad de Madrid', regimen: 'comun' },
      ],
    };

    TestBed.configureTestingModule({
      imports: [AjustesComponent],
      providers: [
        provideRouter([]),
        { provide: PortfolioStoreService, useValue: storeMock },
        { provide: AuthService, useValue: authMock },
      ],
    });

    const fixture = TestBed.createComponent(AjustesComponent);
    fixture.detectChanges();
    return { fixture, comp: fixture.componentInstance, el: fixture.nativeElement as HTMLElement, usuarioSig };
  }

  describe('Cuenta y fiscalidad', () => {
    it('mantiene Guardar cambios deshabilitado hasta modificar un campo y lo desactiva al revertir', async () => {
      const { fixture, el } = setup();
      await fixture.whenStable();
      fixture.detectChanges();

      const btn = el.querySelector('#aj-cuenta button[type="submit"]') as HTMLButtonElement;
      expect(btn.disabled).toBe(true);

      setInput(fixture, '#aj-nombre', 'Markel Editado');
      expect(btn.disabled).toBe(false);

      setInput(fixture, '#aj-nombre', 'Markel');
      expect(btn.disabled).toBe(true);
    });

    it('detecta cambios en provincia, tipo marginal y pérdidas anteriores', async () => {
      const { fixture, el } = setup();
      await flush(fixture);

      const btn = el.querySelector('#aj-cuenta button[type="submit"]') as HTMLButtonElement;
      expect(btn.disabled).toBe(true);

      setSelect(fixture, '#aj-prov', 'madrid');
      expect(btn.disabled).toBe(false);
      setSelect(fixture, '#aj-prov', 'bizkaia');
      expect(btn.disabled).toBe(true);

      setInput(fixture, '#aj-marg', '45');
      expect(btn.disabled).toBe(false);
      setInput(fixture, '#aj-marg', '37');
      expect(btn.disabled).toBe(true);

      setInput(fixture, 'input[aria-label="Pérdidas pendientes de 2024"]', '1200');
      expect(btn.disabled).toBe(false);
      setInput(fixture, 'input[aria-label="Pérdidas pendientes de 2024"]', '500');
      expect(btn.disabled).toBe(true);
    });

    it('exige contraseña actual al cambiar el correo y guarda correctamente', async () => {
      let ultimoPayload: Record<string, unknown> | null = null;
      const { fixture, comp, el, usuarioSig } = setup({
        actualizarPerfil: async (datos) => {
          ultimoPayload = datos;
          const actual = usuarioSig()!;
          usuarioSig.set({ ...actual, email: String(datos['email']), nombre: String(datos['nombre']) });
          return null;
        },
      });
      await fixture.whenStable();
      fixture.detectChanges();

      const btn = el.querySelector('#aj-cuenta button[type="submit"]') as HTMLButtonElement;
      setInput(fixture, '#aj-email', 'nuevo@example.com');
      await flush(fixture);
      expect(el.querySelector('#aj-ca')).not.toBeNull();
      expect(btn.disabled).toBe(true);

      setInput(fixture, '#aj-ca', 'secreto123');
      expect(btn.disabled).toBe(false);

      await comp.guardar();
      fixture.detectChanges();

      expect(ultimoPayload).toMatchObject({
        email: 'nuevo@example.com',
        passwordActual: 'secreto123',
      });
      expect(comp.claveActual).toBe('');
      expect(comp.ok()).toBe(true);
      expect(el.querySelector('#aj-cuenta .aj-msg.ok')?.textContent).toContain('Cambios guardados');
      expect(btn.disabled).toBe(true);
    });

    it('muestra el error del servidor si falla guardar cambios', async () => {
      const { fixture, comp, el } = setup({
        actualizarPerfil: async () => 'La contraseña actual no es correcta.',
      });
      await fixture.whenStable();
      fixture.detectChanges();

      setInput(fixture, '#aj-nombre', 'Otro');
      await comp.guardar();
      fixture.detectChanges();

      expect(comp.ok()).toBe(false);
      expect(el.querySelector('#aj-cuenta .aj-msg.err')?.textContent).toContain(
        'contraseña actual no es correcta',
      );
    });
  });

  describe('Cambiar contraseña', () => {
    it('mantiene el botón deshabilitado hasta que las contraseñas sean válidas y coincidan', async () => {
      const { fixture, el } = setup();
      await fixture.whenStable();
      fixture.detectChanges();

      const btn = el.querySelector('#aj-seguridad button[type="submit"]') as HTMLButtonElement;
      const confirmInput = el.querySelector('#aj-pc') as HTMLInputElement;
      expect(confirmInput).not.toBeNull();
      expect(btn.disabled).toBe(true);

      setInput(fixture, '#aj-pa', 'claveactual1');
      setInput(fixture, '#aj-pn', 'corta');
      setInput(fixture, '#aj-pc', 'corta');
      expect(btn.disabled).toBe(true);

      setInput(fixture, '#aj-pn', 'nuevaclave123');
      setInput(fixture, '#aj-pc', 'otraclave456');
      expect(btn.disabled).toBe(true);
      expect(confirmInput.getAttribute('aria-invalid')).toBe('true');
      expect(el.querySelector('#aj-seguridad .aj-msg.err')?.textContent).toContain(
        'no coinciden',
      );

      setInput(fixture, '#aj-pc', 'nuevaclave123');
      expect(confirmInput.getAttribute('aria-invalid')).toBeNull();
      expect(btn.disabled).toBe(false);
    });

    it('envía el cambio de contraseña y limpia los tres campos al completarse', async () => {
      let ultimoPayload: Record<string, unknown> | null = null;
      const { fixture, comp, el } = setup({
        actualizarPerfil: async (datos) => {
          ultimoPayload = datos;
          return null;
        },
      });
      await fixture.whenStable();
      fixture.detectChanges();

      setInput(fixture, '#aj-pa', 'claveactual1');
      setInput(fixture, '#aj-pn', 'nuevaclave123');
      setInput(fixture, '#aj-pc', 'nuevaclave123');

      await comp.guardarClave();
      fixture.detectChanges();

      expect(ultimoPayload).toMatchObject({
        passwordActual: 'claveactual1',
        passwordNueva: 'nuevaclave123',
      });
      expect(comp.pwActual).toBe('');
      expect(comp.pwNueva).toBe('');
      expect(comp.pwConfirmacion).toBe('');
      expect(comp.okClave()).toBe(true);
      expect(el.querySelector('#aj-seguridad .aj-msg.ok')?.textContent).toContain(
        'Contraseña actualizada',
      );
      const btn = el.querySelector('#aj-seguridad button[type="submit"]') as HTMLButtonElement;
      expect(btn.disabled).toBe(true);
    });
  });

  describe('Eliminar cuenta', () => {
    it('mantiene el formulario oculto hasta abrirlo y exige correo, clave y casilla', async () => {
      const llamadas: Array<{ clave: string; email: string }> = [];
      const { fixture, comp, el } = setup({
        eliminarCuenta: async (clave, email) => {
          llamadas.push({ clave, email });
          return null;
        },
      });
      await fixture.whenStable();
      fixture.detectChanges();

      expect(el.querySelector('#aj-eliminar form')).toBeNull();

      const abrirBtn = el.querySelector('#aj-eliminar button.btn-peligro-outline') as HTMLButtonElement;
      abrirBtn.click();
      await flush(fixture);

      const submitBtn = el.querySelector('#aj-eliminar button[type="submit"]') as HTMLButtonElement;
      expect(submitBtn.disabled).toBe(true);

      setInput(fixture, '#aj-del-email', 'otro@example.com');
      setInput(fixture, '#aj-del-clave', 'clave1234');
      setCheckbox(fixture, '#aj-del-entendido', true);
      expect(submitBtn.disabled).toBe(true);

      setInput(fixture, '#aj-del-email', '  MARKEL@example.com ');
      setInput(fixture, '#aj-del-clave', '');
      expect(submitBtn.disabled).toBe(true);

      setInput(fixture, '#aj-del-clave', 'clave1234');
      setCheckbox(fixture, '#aj-del-entendido', false);
      expect(submitBtn.disabled).toBe(true);

      setCheckbox(fixture, '#aj-del-entendido', true);
      expect(submitBtn.disabled).toBe(false);

      await comp.eliminarCuenta();
      expect(llamadas).toEqual([{ clave: 'clave1234', email: 'MARKEL@example.com' }]);
    });

    it('cancela y limpia el formulario de eliminación', async () => {
      const { fixture, comp, el } = setup();
      await fixture.whenStable();
      fixture.detectChanges();

      const abrirBtn = el.querySelector('#aj-eliminar button.btn-peligro-outline') as HTMLButtonElement;
      abrirBtn.click();
      fixture.detectChanges();

      setInput(fixture, '#aj-del-email', 'markel@example.com');
      setInput(fixture, '#aj-del-clave', 'clave1234');
      setCheckbox(fixture, '#aj-del-entendido', true);

      const cancelBtn = el.querySelector('#aj-eliminar button.btn-secundario') as HTMLButtonElement;
      cancelBtn.click();
      fixture.detectChanges();

      expect(el.querySelector('#aj-eliminar form')).toBeNull();
      expect(comp.delEmail).toBe('');
      expect(comp.delClave).toBe('');
      expect(comp.delEntendido).toBe(false);
    });

    it('muestra error si el backend rechaza la eliminación', async () => {
      const { fixture, comp, el } = setup({
        eliminarCuenta: async () => 'La contraseña actual no es correcta.',
      });
      await fixture.whenStable();
      fixture.detectChanges();

      const abrirBtn = el.querySelector('#aj-eliminar button.btn-peligro-outline') as HTMLButtonElement;
      abrirBtn.click();
      await flush(fixture);

      setInput(fixture, '#aj-del-email', 'markel@example.com');
      setInput(fixture, '#aj-del-clave', 'incorrecta');
      setCheckbox(fixture, '#aj-del-entendido', true);

      await comp.eliminarCuenta();
      fixture.detectChanges();

      expect(el.querySelector('#aj-eliminar .aj-msg.err')?.textContent).toContain(
        'contraseña actual no es correcta',
      );
    });
  });
});
