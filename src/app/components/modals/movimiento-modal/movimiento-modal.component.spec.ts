import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MovimientoModalComponent } from './movimiento-modal.component';
import { PortfolioStoreService } from '../../../services/portfolio-store.service';
import {
  MovimientoCfg,
  ProductoCalculado,
  ProductoCfg,
} from '../../../models/portfolio.model';

describe('MovimientoModalComponent', () => {
  const productos: ProductoCfg[] = [
    {
      id: 'fondo-a',
      nombre: 'Neuberger Short Dur Er Bd EURIAcc',
      tipo: 'fondo',
      fuente: 'morningstar',
      entidad: 'MyInvestor',
    },
    {
      id: 'fondo-b',
      nombre: 'Vanguard Global Stock Index',
      tipo: 'fondo',
      fuente: 'morningstar',
      entidad: 'MyInvestor',
    },
    {
      id: 'fondo-c',
      nombre: 'Fidelity S&P 500 Index',
      tipo: 'fondo',
      fuente: 'morningstar',
      entidad: 'MyInvestor',
    },
  ];

  const componentes: ProductoCalculado[] = [
    {
      id: 'fondo-a',
      nombre: 'Neuberger Short Dur Er Bd EURIAcc',
      corto: 'Neuberger',
      tipo: 'fondo',
      entidad: 'MyInvestor',
      valor: 1184.1,
      participaciones: 10,
      nav: 118.41,
      serie: [],
    },
    {
      id: 'fondo-b',
      nombre: 'Vanguard Global Stock Index',
      corto: 'Vanguard',
      tipo: 'fondo',
      entidad: 'MyInvestor',
      valor: 2500,
      participaciones: 20,
      nav: 125,
      serie: [],
    },
    {
      id: 'fondo-c',
      nombre: 'Fidelity S&P 500 Index',
      corto: 'Fidelity',
      tipo: 'fondo',
      entidad: 'MyInvestor',
      valor: 1000,
      participaciones: 50,
      nav: 20,
      serie: [],
    },
  ];

  const precios = new Map<string, number>([
    ['fondo-a', 118.41],
    ['fondo-b', 125],
    ['fondo-c', 20],
  ]);

  const cartera = signal<{ productos: ProductoCfg[] }>({ productos });
  const todosComponentes = signal<ProductoCalculado[]>(componentes);
  let guardarMovimientoSpy: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    precios.set('fondo-a', 118.41);
    precios.set('fondo-b', 125);
    precios.set('fondo-c', 20);
    cartera.set({ productos });
    todosComponentes.set(componentes);
    guardarMovimientoSpy = vi.fn().mockResolvedValue(true);

    await TestBed.configureTestingModule({
      imports: [MovimientoModalComponent],
      providers: [
        {
          provide: PortfolioStoreService,
          useValue: {
            cartera,
            todosComponentes,
            precioProductoConVivo: (p: ProductoCalculado) => precios.get(p.id) ?? p.nav ?? null,
            guardarMovimiento: guardarMovimientoSpy,
          },
        },
      ],
    }).compileComponents();
  });

  function crearFixture(opts?: {
    editar?: MovimientoCfg | null;
    duplicar?: MovimientoCfg | null;
    preseleccionado?: string;
  }) {
    const fixture = TestBed.createComponent(MovimientoModalComponent);
    fixture.componentRef.setInput('abierto', true);
    fixture.componentRef.setInput('movimientoEditar', opts?.editar ?? null);
    fixture.componentRef.setInput('movimientoDuplicar', opts?.duplicar ?? null);
    if (opts?.preseleccionado) {
      fixture.componentRef.setInput('productoPreseleccionado', opts.preseleccionado);
    }
    fixture.detectChanges();
    return fixture;
  }

  it('precarga la cotización actual y calcula participaciones al introducir solo el importe', () => {
    const fixture = crearFixture();
    const cmp = fixture.componentInstance;

    expect(cmp.precioUnitario()).toBe(118.41);
    expect(cmp.unidades()).toBeNull();
    expect(cmp.formularioValido()).toBe(false);

    cmp.alCambiarImporte(500);
    fixture.detectChanges();

    expect(cmp.importe()).toBe(500);
    expect(cmp.unidades()).toBe(Math.round((500 / 118.41) * 1e6) / 1e6);
    expect(cmp.formularioValido()).toBe(true);
  });

  it('mantiene el importe y recalcula el precio unitario al ajustar participaciones manualmente', () => {
    const fixture = crearFixture();
    const cmp = fixture.componentInstance;

    cmp.alCambiarImporte(500);
    cmp.alCambiarUnidades(4);
    fixture.detectChanges();

    expect(cmp.importe()).toBe(500);
    expect(cmp.unidades()).toBe(4);
    expect(cmp.precioUnitario()).toBe(125);
  });

  it('actualiza el precio y recalcula participaciones al cambiar de producto en nueva compra', () => {
    const fixture = crearFixture();
    const cmp = fixture.componentInstance;

    cmp.alCambiarImporte(500);
    expect(cmp.unidades()).toBe(Math.round((500 / 118.41) * 1e6) / 1e6);

    cmp.seleccionarProducto('fondo-b');
    fixture.detectChanges();

    expect(cmp.precioUnitario()).toBe(125);
    expect(cmp.importe()).toBe(500);
    expect(cmp.unidades()).toBe(4);
  });

  it('calcula participaciones de origen y destino en traspaso al poner solo el importe y recalcula destino al cambiarlo', () => {
    const fixture = crearFixture();
    const cmp = fixture.componentInstance;

    cmp.cambiarTipo('traspaso');
    fixture.detectChanges();

    cmp.alCambiarImporteTraspaso(1000);
    fixture.detectChanges();

    expect(cmp.unidades()).toBe(Math.round((1000 / 118.41) * 1e6) / 1e6);
    expect(cmp.unidadesDestino()).toBe(8);
    expect(cmp.formularioValido()).toBe(true);

    cmp.seleccionarProductoDestino('fondo-c');
    fixture.detectChanges();

    expect(cmp.unidadesDestino()).toBe(50);
  });

  it('preserva los valores guardados al editar una operación existente sin sobrescribir con la cotización actual', () => {
    const mov: MovimientoCfg = {
      id: 'mov-1',
      fecha: '2026-10-15',
      producto: 'fondo-a',
      tipo: 'compra',
      unidades: 5,
      importe: 500,
    };

    const fixture = crearFixture({ editar: mov });
    const cmp = fixture.componentInstance;

    expect(cmp.unidades()).toBe(5);
    expect(cmp.importe()).toBe(500);
    expect(cmp.precioUnitario()).toBe(100);
    expect(cmp.formularioValido()).toBe(true);
    expect(cmp.mostrarCamposAvanzados()).toBe(true);
  });

  it('muestra modo simple por defecto en nueva compra y permite desplegar el ajuste manual', () => {
    const fixture = crearFixture();
    const cmp = fixture.componentInstance;
    const el: HTMLElement = fixture.nativeElement;

    expect(cmp.mostrarCamposAvanzados()).toBe(false);
    expect(el.querySelector('#mv-importe')).not.toBeNull();
    expect(el.querySelector('#mv-precio')).toBeNull();
    expect(el.querySelector('#mv-unidades')).toBeNull();
    expect(el.querySelector('.mv-auto-preview')).not.toBeNull();
    expect(el.querySelector('.mv-auto-preview--activo')).toBeNull();

    cmp.alCambiarImporte(500);
    fixture.detectChanges();
    expect(el.querySelector('.mv-auto-preview--activo')).not.toBeNull();
    expect(el.querySelector('.mv-auto-preview')?.textContent).toContain('participaciones');

    cmp.ajusteManual.set(true);
    fixture.detectChanges();
    expect(cmp.mostrarCamposAvanzados()).toBe(true);
    expect(el.querySelector('#mv-precio')).not.toBeNull();
    expect(el.querySelector('#mv-unidades')).not.toBeNull();
  });

  it('abre automáticamente los campos manuales si el producto no tiene cotización en vivo', () => {
    precios.delete('fondo-a');
    todosComponentes.set(
      componentes.map((c) => (c.id === 'fondo-a' ? { ...c, nav: null } : c)),
    );

    const fixture = crearFixture();
    const cmp = fixture.componentInstance;
    const el: HTMLElement = fixture.nativeElement;

    expect(cmp.mostrarCamposAvanzados()).toBe(true);
    expect(el.querySelector('#mv-precio')).not.toBeNull();
    expect(el.querySelector('#mv-unidades')).not.toBeNull();
  });

  it('en nuevo traspaso oculta los campos de participaciones en modo simple y muestra el resumen', () => {
    const fixture = crearFixture();
    const cmp = fixture.componentInstance;
    const el: HTMLElement = fixture.nativeElement;

    cmp.cambiarTipo('traspaso');
    fixture.detectChanges();

    expect(cmp.mostrarCamposAvanzados()).toBe(false);
    expect(el.querySelector('#mv-tr-u-origen')).toBeNull();
    expect(el.querySelector('#mv-tr-u-dest')).toBeNull();
    expect(el.querySelector('.mv-auto-preview')).not.toBeNull();
  });
});
