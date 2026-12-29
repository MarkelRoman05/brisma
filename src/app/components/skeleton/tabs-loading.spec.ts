import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DeferBlockBehavior, DeferBlockState, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DatosPanel } from '../../models/portfolio.model';
import { AuthService } from '../../services/auth.service';
import { BillingService } from '../../services/billing.service';
import { PortfolioStoreService } from '../../services/portfolio-store.service';
import { AjustesComponent } from '../ajustes/ajustes.component';
import { FiscalidadTabComponent } from '../fiscalidad-tab/fiscalidad-tab.component';
import { MesTabComponent } from '../mes-tab/mes-tab.component';
import { PlanesComponent } from '../planes/planes.component';
import { ProductosTabComponent } from '../productos-tab/productos-tab.component';
import { RendimientoTabComponent } from '../rendimiento-tab/rendimiento-tab.component';
import { SvgChartComponent } from '../svg-chart/svg-chart.component';

function panelConDatos(): DatosPanel {
  return {
    generado: '2026-12-28T18:00:00Z',
    modo: 'propio',
    titular: 'Ana',
    moneda: 'EUR',
    fechaExtracto: '2026-12-28',
    fechas: ['2026-11-30', '2026-12-28'],
    productos: [
      {
        id: 'p1',
        nombre: 'Fondo MSCI World',
        corto: 'MSCI World',
        tipo: 'Fondo',
        valor: 1000,
        aportado: 800,
        plusvalia: 200,
        rentabilidad: 0.25,
        tir: 0.12,
        participaciones: 10,
        nav: 100,
        fuentePrecio: 'Morningstar',
        serie: [980, 1000],
        serieAportado: [800, 800],
        aportaciones: [{ fecha: '2026-12-27', importe: 800, participaciones: 10, precio: 80 }],
      },
    ],
    otrosActivos: [],
    pasivos: [],
    total: {
      patrimonio: 1000,
      aportado: 800,
      valorConCoste: 1000,
      plusvalia: 200,
      rentabilidad: 0.25,
      tir: 0.12,
      realizado: 0,
      serie: [980, 1000],
      serieAportado: [800, 800],
      porClase: [],
      porEntidad: [],
      porTipo: [],
      hitos: [],
      racha: 1,
      ritmoMensual: 400,
      numAportaciones: 1,
      diasInvertido: 2,
      caidaMaxima: 0,
      caidaMaximaFecha: null,
    },
    aportacionesMensuales: { meses: ['2026-12'], porProducto: { p1: [800] }, total: [800] },
    objetivo: null,
    comisiones: { lineas: [], anual: 0, base: 0, terPonderado: null, compraventaPagada: 0 },
    rentabilidadAnual: { anos: ['2026'], cartera: [0.1], parcial: [true], porProducto: {}, desde: {} },
    resumenMensual: [
      {
        mes: '2026-12',
        inicio: 900,
        aportado: 50,
        nuevo: 0,
        mercado: 50,
        fin: 1000,
        rentabilidad: 0.05,
        porProducto: {
          p1: { inicio: 900, aportado: 50, nuevo: 0, mercado: 50, fin: 1000 },
        },
      },
    ],
    comparador: [],
    comparacion: null,
    indiceCartera: [],
    vivo: null,
    avisos: [],
  };
}

describe('Estados de carga estandarizados en pestañas y componentes', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        MesTabComponent,
        ProductosTabComponent,
        RendimientoTabComponent,
        FiscalidadTabComponent,
        PlanesComponent,
        AjustesComponent,
        SvgChartComponent,
      ],
      deferBlockBehavior: DeferBlockBehavior.Manual,
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
  });

  it('SvgChartComponent muestra cap-spinner cuando no tiene renderFn ni config y lo oculta al renderizar', async () => {
    const fixture = TestBed.createComponent(SvgChartComponent);
    fixture.componentRef.setInput('minHeight', 200);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.svg-chart-loading cap-spinner')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.envGraf')?.hasAttribute('hidden')).toBe(true);

    fixture.componentRef.setInput('renderFn', (el: HTMLElement) => {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      el.replaceChildren(svg);
    });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.svg-chart-loading')).toBeNull();
    expect(fixture.nativeElement.querySelector('.envGraf')?.hasAttribute('hidden')).toBe(false);
    expect(fixture.nativeElement.querySelector('svg')).toBeTruthy();
  });

  it('MesTabComponent muestra skeleton con cargandoDatos(), error card y gestiona @defer', async () => {
    const store = TestBed.inject(PortfolioStoreService);
    store.datos.set(panelConDatos());
    store.cargandoDatos.set(true);
    const fixture = TestBed.createComponent(MesTabComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('cap-tab-skeleton')).toBeTruthy();

    store.datos.set(null);
    store.cargandoDatos.set(false);
    store.errorCargaInicial.set('Error mes');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('cap-load-error-card')).toBeTruthy();

    store.errorCargaInicial.set(null);
    store.datos.set(panelConDatos());
    fixture.detectChanges();

    const defers = await fixture.getDeferBlocks();
    expect(defers.length).toBeGreaterThanOrEqual(1);
    expect(fixture.nativeElement.querySelector('cap-section-skeleton')).toBeTruthy();
    await defers[0].render(DeferBlockState.Loading);
    expect(fixture.nativeElement.querySelector('cap-section-skeleton')).toBeTruthy();
    await defers[0].render(DeferBlockState.Complete);
    expect(fixture.nativeElement.textContent).toContain('Tu esfuerzo frente al mercado');

    const fixtureErr = TestBed.createComponent(MesTabComponent);
    fixtureErr.detectChanges();
    const defersErr = await fixtureErr.getDeferBlocks();
    await defersErr[0].render(DeferBlockState.Error);
    expect(fixtureErr.nativeElement.querySelector('.defer-error-card')).toBeTruthy();
  });

  it('ProductosTabComponent, RendimientoTabComponent y FiscalidadTabComponent respetan cargandoDatos() y errorCargaInicial()', async () => {
    const store = TestBed.inject(PortfolioStoreService);
    for (const [cmp, hasSidebar] of [
      [ProductosTabComponent, true],
      [RendimientoTabComponent, false],
      [FiscalidadTabComponent, false],
    ] as const) {
      store.datos.set(panelConDatos());
      store.cargandoDatos.set(true);
      store.errorCargaInicial.set(null);
      const fixture = TestBed.createComponent(cmp as typeof ProductosTabComponent);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('cap-tab-skeleton')).toBeTruthy();
      if (hasSidebar) {
        expect(fixture.nativeElement.querySelector('.tab-skeleton-sidebar-layout')).toBeTruthy();
      }

      store.cargandoDatos.set(false);
      store.datos.set(null);
      store.errorCargaInicial.set('Fallo de red');
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('cap-load-error-card')).toBeTruthy();
      fixture.destroy();
    }
  });

  it('PlanesComponent muestra skeleton, load-error-card y spinner en botones durante carga', async () => {
    const httpMock = TestBed.inject(HttpTestingController);
    const billing = TestBed.inject(BillingService);
    const fixture = TestBed.createComponent(PlanesComponent);
    fixture.detectChanges();

    // Cargando inicial -> skeleton de planes
    expect(fixture.nativeElement.querySelector('cap-tab-skeleton')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.tab-skeleton-planes')).toBeTruthy();

    // Error inicial sin planes -> load-error-card
    httpMock
      .expectOne('/api/billing/estado')
      .flush({ error: 'boom' }, { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('cap-load-error-card')).toBeTruthy();

    // Cargar planes correctamente
    const pReload = billing.cargarEstado();
    httpMock.expectOne('/api/billing/estado').flush({
      ok: true,
      modoBilling: 'poc',
      planes: [
        {
          id: 'founding',
          nombre: 'Plan Fundador',
          precioTexto: '12 €/año',
          descripcion: 'Todo incluido',
          caracteristicas: ['Fiscalidad'],
          destacado: true,
        },
      ],
      suscripcion: {
        plan: 'free',
        estado: 'active',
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
      uso: { productosActuales: 1, maxProductos: 8 },
    });
    await pReload;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('cap-load-error-card')).toBeNull();
    expect(fixture.nativeElement.querySelector('cap-tab-skeleton')).toBeNull();

    // Botón con spinner cuando billing.cargando() está activo
    billing.cargando.set(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('article.plan-card button cap-spinner')).toBeTruthy();
    httpMock.verify();
  });

  it('AjustesComponent muestra skeleton sin usuario y estado de carga para provincias', async () => {
    const httpMock = TestBed.inject(HttpTestingController);
    const auth = TestBed.inject(AuthService);

    // Con usuario: muestra formulario y estado de carga de provincias antes de resolver HTTP
    auth.usuario.set({
      id: 1,
      email: 'ana@ejemplo.com',
      nombre: 'Ana',
    });
    const fixture2 = TestBed.createComponent(AjustesComponent);
    fixture2.detectChanges();
    await Promise.resolve();
    fixture2.detectChanges();
    expect(fixture2.nativeElement.querySelector('cap-tab-skeleton')).toBeNull();
    expect(fixture2.nativeElement.querySelector('.aj-select-loading cap-spinner')).toBeTruthy();
    expect((fixture2.nativeElement.querySelector('#aj-prov') as HTMLSelectElement).disabled).toBe(true);

    httpMock.expectOne('/api/auth/provincias').flush({
      ok: true,
      provincias: [{ codigo: '28', nombre: 'Madrid', comunidad: 'Comunidad de Madrid' }],
    });
    await new Promise((r) => setTimeout(r, 0));
    await fixture2.whenStable();
    fixture2.detectChanges();
    expect(fixture2.nativeElement.querySelector('.aj-select-loading')).toBeNull();
    expect((fixture2.nativeElement.querySelector('#aj-prov') as HTMLSelectElement).disabled).toBe(false);
    fixture2.destroy();

    // Sin usuario: muestra skeleton
    auth.usuario.set(null);
    const fixture1 = TestBed.createComponent(AjustesComponent);
    fixture1.detectChanges();
    expect(fixture1.nativeElement.querySelector('cap-tab-skeleton')).toBeTruthy();
    await fixture1.whenStable();
    fixture1.destroy();
    httpMock.verify();
  });
});
