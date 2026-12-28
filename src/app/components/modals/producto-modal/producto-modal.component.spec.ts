import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ProductoModalComponent } from './producto-modal.component';
import { PortfolioStoreService } from '../../../services/portfolio-store.service';
import { ProductoCfg, ResultadoBusqueda } from '../../../models/portfolio.model';

describe('ProductoModalComponent', () => {
  const cartera = signal<{ productos: ProductoCfg[] }>({ productos: [] });
  const tema = signal<'oscuro' | 'claro'>('oscuro');
  const bancosCatalogo = signal([]);
  const bancosRecientes = signal([]);

  let guardarProductoSpy: ReturnType<typeof vi.fn>;
  let registrarUsoBancoSpy: ReturnType<typeof vi.fn>;

  const mockFondo: ResultadoBusqueda = {
    fuente: 'morningstar',
    codigo: 'F00001019G',
    nombre: 'Fidelity S&P 500 Index EUR P Acc',
    tipo: 'fondo',
    identificador: 'IE00BYX5MX67',
    isin: 'IE00BYX5MX67',
    politica: 'Acumulación',
    precio: 17.189,
    fecha: '2026-12-27',
    moneda: 'EUR',
    rentabilidad1a: 18.8,
    ficha: {
      gestora: 'Fidelity International',
      clase: 'RV USA Cap. Grande Blend',
      ter: 0.06,
      riesgo: 6,
    },
  };

  beforeEach(async () => {
    cartera.set({ productos: [] });
    tema.set('oscuro');
    guardarProductoSpy = vi.fn().mockResolvedValue({ id: 'prod-1' });
    registrarUsoBancoSpy = vi.fn().mockResolvedValue(undefined);

    await TestBed.configureTestingModule({
      imports: [ProductoModalComponent],
      providers: [
        {
          provide: PortfolioStoreService,
          useValue: {
            cartera,
            tema,
            bancosCatalogo,
            bancosRecientes,
            cargarBancosIniciales: vi.fn().mockResolvedValue(undefined),
            buscarBancos: vi.fn().mockResolvedValue({ entidades: [], online: [] }),
            buscarProductos: vi.fn().mockResolvedValue([]),
            obtenerDetalleCarteraModelo: vi.fn().mockResolvedValue(null),
            guardarProducto: guardarProductoSpy,
            guardarProductosLote: vi.fn().mockResolvedValue(null),
            registrarUsoBanco: registrarUsoBancoSpy,
          },
        },
      ],
    }).compileComponents();
  });

  function crearFixture(productoEditar: ProductoCfg | null = null) {
    const fixture = TestBed.createComponent(ProductoModalComponent);
    fixture.componentRef.setInput('abierto', true);
    fixture.componentRef.setInput('productoEditar', productoEditar);
    return fixture;
  }

  it('bloquea los datos oficiales y oculta la configuración técnica al elegir desde el buscador', async () => {
    const fixture = crearFixture();
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;

    // Sin activo seleccionado no se muestra el formulario, campos técnicos ni enlace manual
    expect(el.querySelector('#pr-fuente')).toBeNull();
    expect(el.querySelector('#pr-codigo')).toBeNull();
    expect(el.querySelector('form#form-producto')).toBeNull();
    expect(el.textContent).not.toContain('Añadir código manualmente');

    // Al seleccionar un producto del buscador
    const cmp = fixture.componentInstance;
    cmp.activoSeleccionado.set(mockFondo);
    cmp.onResultadoSeleccionado(mockFondo);
    fixture.detectChanges();
    await fixture.whenStable();

    // Datos oficiales y configuración técnica ocultos/no editables
    for (const id of [
      '#pr-nombre',
      '#pr-tipo',
      '#pr-clase',
      '#pr-ident',
      '#pr-gestora',
      '#pr-ter',
      '#pr-riesgo',
      '#pr-fuente',
      '#pr-codigo',
    ]) {
      expect(el.querySelector(id)).toBeNull();
    }

    // Solo entidad y nombre para mostrar editables
    expect(el.querySelector('cap-banco-selector')).toBeTruthy();
    expect(el.querySelector('#pr-corto')).toBeTruthy();
    expect(el.textContent).not.toContain('Añadir código manualmente');
  });

  it('exige entidad obligatoria y conserva los datos oficiales al guardar un activo del buscador', async () => {
    const fixture = crearFixture();
    await fixture.whenStable();
    const cmp = fixture.componentInstance;
    const el: HTMLElement = fixture.nativeElement;

    cmp.activoSeleccionado.set(mockFondo);
    cmp.onResultadoSeleccionado(mockFondo);
    fixture.detectChanges();
    await fixture.whenStable();

    // Sin entidad no guarda y muestra alerta
    await cmp.guardar();
    fixture.detectChanges();
    expect(guardarProductoSpy).not.toHaveBeenCalled();
    expect(el.querySelector('[role="alert"]')).toBeTruthy();

    // Con entidad y nombre corto personalizado sí guarda manteniendo datos oficiales
    cmp.onEntidadChange('MyInvestor');
    cmp.formProd.corto = 'Mi S&P 500';
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')).toBeNull();

    await cmp.guardar();
    expect(guardarProductoSpy).toHaveBeenCalledTimes(1);
    const [payload] = guardarProductoSpy.mock.calls[0];
    expect(payload).toMatchObject({
      nombre: mockFondo.nombre,
      identificador: mockFondo.isin,
      fuente: 'morningstar',
      codigo: mockFondo.codigo,
      moneda: 'EUR',
      gestora: 'Fidelity International',
      ter: 0.06,
      riesgo: 6,
      entidad: 'MyInvestor',
      corto: 'Mi S&P 500',
    });
  });

  it('bloquea datos oficiales al editar un producto cotizado existente y exige entidad', async () => {
    const existente: ProductoCfg = {
      id: 'fid-sp500',
      nombre: 'Fidelity S&P 500 Index EUR P Acc',
      corto: 'Fidelity S&P 500',
      tipo: 'fondo',
      identificador: 'IE00BYX5MX67',
      fuente: 'morningstar',
      codigo: 'F00001019G',
      moneda: 'EUR',
      entidad: 'MyInvestor',
      clase: 'RV USA Cap. Grande Blend',
      gestora: 'Fidelity International',
      ter: 0.0006,
      riesgo: 6,
      slot: 1,
      largoPlazo: true,
    };

    const fixture = crearFixture(existente);
    await fixture.whenStable();
    const cmp = fixture.componentInstance;
    const el: HTMLElement = fixture.nativeElement;

    // Ficha oficial de solo lectura visible
    expect(el.textContent).toContain('Datos oficiales');
    expect(el.textContent).toContain(existente.nombre);
    expect(el.querySelector('#pr-corto')).toBeTruthy();

    for (const id of [
      '#pr-nombre',
      '#pr-tipo',
      '#pr-clase',
      '#pr-ident',
      '#pr-gestora',
      '#pr-ter',
      '#pr-riesgo',
      '#pr-fuente',
      '#pr-codigo',
    ]) {
      expect(el.querySelector(id)).toBeNull();
    }

    // Limpiar entidad bloquea el guardado
    cmp.onEntidadChange('');
    await cmp.guardar();
    fixture.detectChanges();
    expect(guardarProductoSpy).not.toHaveBeenCalled();
    expect(el.querySelector('[role="alert"]')).toBeTruthy();
  });

  it('filtra los tipos de saldo manual sin configuración técnica y enlaza desde búsqueda vacía', async () => {
    const fixture = crearFixture();
    await fixture.whenStable();
    const cmp = fixture.componentInstance;
    const el: HTMLElement = fixture.nativeElement;

    // Modo saldo manual
    cmp.cambiarModoModalProd('manual');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(el.querySelector('#pr-nombre')).toBeTruthy();
    expect(el.querySelector('#pr-fuente')).toBeNull();
    expect(el.querySelector('#pr-codigo')).toBeNull();

    const selectTipo = el.querySelector('#pr-tipo') as HTMLSelectElement;
    const valoresTipo = Array.from(selectTipo.options).map((o) => o.value);
    expect(valoresTipo).toEqual(['efectivo', 'bono', 'inmueble', 'deuda', 'otro']);

    cmp.formProd.nombre = 'Cuenta corriente';
    await cmp.guardar();
    fixture.detectChanges();
    expect(guardarProductoSpy).not.toHaveBeenCalled();
    expect(el.querySelector('[role="alert"]')).toBeTruthy();

    // Volver a cotizado y simular búsqueda sin resultados -> enlaza a saldo manual
    cmp.cambiarModoModalProd('cotizado');
    fixture.detectChanges();
    await fixture.whenStable();

    const inputBusq = el.querySelector('#busq-input') as HTMLInputElement;
    inputBusq.value = 'NoExisteXYZ';
    inputBusq.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    const btnBuscar = el.querySelector('.pm-search-btn') as HTMLButtonElement;
    expect(btnBuscar.disabled).toBe(false);
    btnBuscar.click();
    await fixture.whenStable();
    fixture.detectChanges();

    const btnSaldoManual = Array.from(el.querySelectorAll('.pm-search-empty button')).find((b) =>
      b.textContent?.includes('añádelo como saldo manual'),
    ) as HTMLButtonElement | undefined;
    expect(btnSaldoManual).toBeTruthy();
    btnSaldoManual!.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(cmp.modoModalProd()).toBe('manual');
    expect(el.querySelector('form#form-producto')).toBeTruthy();
    expect(el.querySelector('#pr-fuente')).toBeNull();
    expect(el.querySelector('#pr-codigo')).toBeNull();
  });
});
