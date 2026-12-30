import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { DeferBlockBehavior, DeferBlockState, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DatosPanel } from '../../models/portfolio.model';
import { PortfolioStoreService } from '../../services/portfolio-store.service';
import { PatrimonioTabComponent } from './patrimonio-tab.component';

function panelDemo(): DatosPanel {
  return {
    generado: '2026-12-28T18:00:00Z',
    modo: 'propio',
    titular: 'Ana',
    moneda: 'EUR',
    fechaExtracto: '2026-12-28',
    fechas: ['2026-12-27', '2026-12-28'],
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
    rentabilidadAnual: { anos: [], cartera: [], parcial: [], porProducto: {}, desde: {} },
    resumenMensual: [],
    comparador: [],
    comparacion: null,
    indiceCartera: [],
    vivo: null,
    avisos: [],
  };
}

describe('PatrimonioTabComponent · skeletons, live metrics y @defer', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PatrimonioTabComponent],
      deferBlockBehavior: DeferBlockBehavior.Manual,
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
  });

  it('muestra skeleton cuando datos() es null y tarjeta de error si errorCargaInicial() está activo', async () => {
    const store = TestBed.inject(PortfolioStoreService);
    const fixture = TestBed.createComponent(PatrimonioTabComponent);
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('cap-tab-skeleton')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('cap-load-error-card')).toBeNull();

    store.errorCargaInicial.set('Error de conexión con la API');
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('cap-load-error-card')).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('Error de conexión con la API');
  });

  it('actualiza píldoras, tarjeta y patrimonio al llegar preciosVivo', async () => {
    const store = TestBed.inject(PortfolioStoreService);
    store.datos.set(panelDemo());
    const fixture = TestBed.createComponent(PatrimonioTabComponent);
    await fixture.whenStable();

    const pillAntes = fixture.nativeElement.querySelector('.barra-filtro .pill-val')?.textContent || '';
    expect(pillAntes.trim()).toBe('1k €');
    const heroAntes = fixture.nativeElement.querySelector('.hero-cifra')?.textContent || '';
    expect(heroAntes).toContain('1.000,00');

    store.preciosVivo.set({ p1: 120 });
    await fixture.whenStable();

    const pillDespues = fixture.nativeElement.querySelector('.barra-filtro .pill-val')?.textContent || '';
    expect(pillDespues.trim()).toBe('1,2k €');
    const heroDespues = fixture.nativeElement.querySelector('.hero-cifra')?.textContent || '';
    expect(heroDespues).toContain('1.200,00');
    const cardText = fixture.nativeElement.querySelector('.prod-card')?.textContent || '';
    expect(cardText).toContain('1.200,00');
    expect(cardText).toContain('+400');
    expect(cardText).toContain('+50,0');
  });

  it('muestra skeleton cuando cargandoDatos() es true aunque datos() ya exista, y tarjeta de error si errorCargaInicial() está activo', async () => {
    const store = TestBed.inject(PortfolioStoreService);
    store.datos.set(panelDemo());
    store.cargandoDatos.set(true);
    const fixture = TestBed.createComponent(PatrimonioTabComponent);
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('cap-tab-skeleton')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('cap-hero-patrimonio')).toBeNull();

    store.cargandoDatos.set(false);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('cap-tab-skeleton')).toBeNull();
    expect(fixture.nativeElement.querySelector('cap-hero-patrimonio')).toBeTruthy();
  });

  it('muestra spinner en HeroPatrimonioComponent cuando actualizandoPrecios() es true', async () => {
    const store = TestBed.inject(PortfolioStoreService);
    store.datos.set(panelDemo());
    store.actualizandoPrecios.set(true);
    const fixture = TestBed.createComponent(PatrimonioTabComponent);
    await fixture.whenStable();

    const meta = fixture.nativeElement.querySelector('.actualizacion-meta');
    expect(meta).toBeTruthy();
    expect(meta.querySelector('cap-spinner')).toBeTruthy();
    expect(meta.textContent).toContain('Sincronizando mercado');

    store.actualizandoPrecios.set(false);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.actualizacion-meta cap-spinner')).toBeNull();
  });

  it('gestiona los estados Placeholder, Loading, Complete y Error de los bloques @defer', async () => {
    const store = TestBed.inject(PortfolioStoreService);
    const panel = panelDemo();
    panel.salud = {
      colchonMeses: 6,
      liquidez: 6000,
      gastoMensual: 1000,
      deudaTotal: 0,
      ratioDeudaPatrimonio: 0,
      patrimonioNeto: 1000,
      score: 80,
      estado: 'optimo',
      mensajes: [],
    } as unknown as DatosPanel['salud'];
    store.datos.set(panel);
    const fixture = TestBed.createComponent(PatrimonioTabComponent);
    await fixture.whenStable();

    const deferBlocks = await fixture.getDeferBlocks();
    // salud + 1 sparkline + 3 secciones principales + 1 modal objetivo = 6 defer blocks
    expect(deferBlocks.length).toBeGreaterThanOrEqual(5);

    // En Placeholder deben mostrarse 4 skeletons (salud + distribución + hitos + tabla) y no la tabla aún
    expect(fixture.nativeElement.querySelectorAll('cap-section-skeleton').length).toBe(4);
    expect(fixture.nativeElement.querySelector('cap-tabla-aportaciones')).toBeNull();

    // Salud financiera: Loading -> Complete
    const saludBlock = deferBlocks[0];
    await saludBlock.render(DeferBlockState.Loading);
    expect(fixture.nativeElement.querySelector('cap-section-skeleton')).toBeTruthy();
    await saludBlock.render(DeferBlockState.Complete);
    expect(fixture.nativeElement.querySelector('cap-salud-financiera-card')).toBeTruthy();

    // Pasar la sección de tabla de aportaciones a Loading y luego a Complete
    const tablaBlock = deferBlocks[deferBlocks.length - 2];
    await tablaBlock.render(DeferBlockState.Loading);
    expect(fixture.nativeElement.querySelector('cap-section-skeleton')).toBeTruthy();

    await tablaBlock.render(DeferBlockState.Complete);
    expect(fixture.nativeElement.querySelector('cap-tabla-aportaciones')).toBeTruthy();

    // Simular error en el bloque de hitos/proyección
    const hitosBlock = deferBlocks[deferBlocks.length - 3];
    await hitosBlock.render(DeferBlockState.Error);
    expect(fixture.nativeElement.querySelector('.defer-error-card')).toBeTruthy();
  });

  it('muestra 4 KPIs sin duplicar ganancia/rentabilidad del hero y alerta saldos manuales >45 días', async () => {
    const store = TestBed.inject(PortfolioStoreService);
    store.datos.set(panelDemo());
    store.cartera.set({
      version: 1,
      titular: 'Ana',
      productos: [
        { id: 'c1', nombre: 'Cuenta ahorro', tipo: 'efectivo', fuente: 'manual', moneda: 'EUR' },
      ],
      movimientos: [],
      valoraciones: [{ id: 'v1', fecha: '2026-09-01', producto: 'c1', valor: 5000 }],
    });
    const fixture = TestBed.createComponent(PatrimonioTabComponent);
    await fixture.whenStable();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('.kpis-grid .kpi-card').length).toBe(4);
    expect(el.querySelector('.hero-patrimonio')?.textContent).not.toContain('TIR:');
    expect(el.querySelector('.patrimonio-recordatorios')?.textContent).toContain(
      '1 saldo manual sin actualizar desde hace más de 45 días',
    );

    (el.querySelector('.recordatorio-cerrar') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(el.querySelector('.patrimonio-recordatorios')).toBeNull();
  });
});
