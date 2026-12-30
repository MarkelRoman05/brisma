import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DeferBlockBehavior, DeferBlockState, TestBed } from '@angular/core/testing';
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
      deferBlockBehavior: DeferBlockBehavior.Manual,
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
    const defers = await fixture.getDeferBlocks();
    await defers[0].render(DeferBlockState.Complete);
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
    const defers = await fixture.getDeferBlocks();
    await defers[0].render(DeferBlockState.Complete);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.banner-trial')).toBeTruthy();
    expect(el.textContent).toContain('2 meses anteriores');
    expect(el.querySelector('.pro-gate-overlay')).toBeTruthy();
    expect(el.textContent).toContain('Ya tienes datos en 4 meses');
  });

  it('mueve Añadir gasto a un modal nativo, añade botón encima de la tabla y FAB, y quita Traer fijos', async () => {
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

    const fixture = TestBed.createComponent(GastosTabComponent);
    fixture.detectChanges();
    httpMock.expectOne('/api/gastos').flush(panelGastosDemo());
    await fixture.whenStable();
    fixture.detectChanges();
    const defers = await fixture.getDeferBlocks();
    await defers[0].render(DeferBlockState.Complete);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const comp = fixture.componentInstance;
    const filtros = el.querySelector('.gastos-filtros-bar');
    const tableBar = el.querySelector('.gastos-table-bar');
    const listCount = el.querySelector('.gastos-list-count');
    const tabla = el.querySelector('.gastos-tabla');
    const graficos = el.querySelector('.dos-columnas');
    const tableAddBtn = el.querySelector('.gastos-table-add-btn') as HTMLButtonElement | null;
    const fab = el.querySelector('.gastos-fab') as HTMLButtonElement | null;
    const dialog = el.querySelector('dialog.gastos-add-dialog') as HTMLDialogElement | null;
    const menuBtn = el.querySelector('.gastos-mobile-menu-btn') as HTMLButtonElement | null;

    expect(tabla).toBeTruthy();
    expect(graficos).toBeTruthy();
    expect(el.querySelector('.gastos-add-card')).toBeNull();
    expect(el.querySelector('.gastos-list-title')).toBeNull();
    expect(el.textContent).not.toContain('Gastos de Diciembre 2026');
    expect(graficos!.compareDocumentPosition(tabla!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // Orden: filtros -> barra con "Mostrando X de X registros" y botón Añadir gasto -> tabla
    expect(filtros).toBeTruthy();
    expect(tableBar).toBeTruthy();
    expect(listCount?.textContent?.trim()).toBe('Mostrando 1 de 1 registros');
    expect(tableAddBtn).toBeTruthy();
    expect(tableAddBtn!.textContent?.trim()).toContain('Añadir gasto');
    expect(filtros!.compareDocumentPosition(tableBar!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(tableBar!.compareDocumentPosition(tabla!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(fab).toBeTruthy();
    expect(fab!.getAttribute('aria-label')).toBe('Añadir gasto');
    expect(fab!.querySelector('.gastos-fab-label')?.textContent?.trim()).toBe('Añadir gasto');

    // Menú móvil de tres puntitos con Descargar CSV
    expect(menuBtn).toBeTruthy();
    expect(menuBtn!.getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('.gastos-mobile-menu-panel')).toBeNull();

    menuBtn!.click();
    fixture.detectChanges();
    expect(comp.menuMovilAbierto()).toBe(true);
    expect(menuBtn!.getAttribute('aria-expanded')).toBe('true');
    const menuPanel = el.querySelector('.gastos-mobile-menu-panel');
    expect(menuPanel).toBeTruthy();
    expect(menuPanel!.textContent).toContain('Descargar CSV');

    // Cerrar con click fuera
    document.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();
    expect(comp.menuMovilAbierto()).toBe(false);
    expect(el.querySelector('.gastos-mobile-menu-panel')).toBeNull();

    // Reabrir y cerrar con Escape
    menuBtn!.click();
    fixture.detectChanges();
    expect(comp.menuMovilAbierto()).toBe(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(comp.menuMovilAbierto()).toBe(false);

    // Menú de tres puntitos en cada fila de la tabla (Editar / Eliminar)
    expect(el.querySelector('.gastos-row-actions')).toBeNull();
    const rowMenuBtn = el.querySelector('.gastos-row-menu-btn') as HTMLButtonElement | null;
    expect(rowMenuBtn).toBeTruthy();
    expect(rowMenuBtn!.getAttribute('aria-expanded')).toBe('false');

    rowMenuBtn!.click();
    fixture.detectChanges();
    expect(rowMenuBtn!.getAttribute('aria-expanded')).toBe('true');
    const rowMenuPanel = el.querySelector('.gastos-row-menu-panel');
    expect(rowMenuPanel).toBeTruthy();
    const rowBtns = Array.from(rowMenuPanel!.querySelectorAll('button'));
    expect(rowBtns.map((b) => b.textContent?.trim())).toEqual(['Editar', 'Eliminar']);

    // Pulsar Editar cierra el menú y abre modalGastoEditar
    rowBtns[0].click();
    fixture.detectChanges();
    expect(el.querySelector('.gastos-row-menu-panel')).toBeNull();
    expect(comp.gastosStore.modalGastoEditar()?.id).toBe(10);
    comp.gastosStore.modalGastoEditar.set(null);
    fixture.detectChanges();

    // Reabrir y pulsar Eliminar cierra el menú y abre confirmación
    rowMenuBtn!.click();
    fixture.detectChanges();
    const delBtn = el.querySelector('.gastos-row-menu-item--danger') as HTMLButtonElement | null;
    expect(delBtn).toBeTruthy();
    delBtn!.click();
    fixture.detectChanges();
    expect(el.querySelector('.gastos-row-menu-panel')).toBeNull();
    expect(portfolioStore.confirmacionActiva()).toBeTruthy();
    portfolioStore.cerrarConfirmacion();
    fixture.detectChanges();

    // Dialog cerrado inicialmente
    expect(dialog).toBeTruthy();
    expect(dialog!.hasAttribute('open')).toBe(false);
    expect(comp.modalAltaAbierto()).toBe(false);

    // Abrir desde el FAB
    fab!.click();
    fixture.detectChanges();
    expect(comp.modalAltaAbierto()).toBe(true);
    expect(dialog!.hasAttribute('open')).toBe(true);

    // Contenido del formulario dentro del modal
    expect(dialog!.querySelector('#gastos-add-titulo')?.textContent?.trim()).toBe('Añadir gasto');
    const inputImporte = dialog!.querySelector('#gasto-importe') as HTMLInputElement | null;
    expect(inputImporte).toBeTruthy();
    const checkbox = dialog!.querySelector('#gasto-fijo') as HTMLInputElement | null;
    expect(checkbox).toBeTruthy();
    expect(checkbox!.type).toBe('checkbox');

    const editCatsBtn = dialog!.querySelector('.gastos-edit-cats-btn') as HTMLButtonElement | null;
    const catPills = dialog!.querySelector('.gastos-cat-pills');
    expect(editCatsBtn?.textContent?.trim()).toContain('Editar categorías');
    expect(catPills).toBeTruthy();
    expect(
      editCatsBtn!.compareDocumentPosition(catPills!) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();

    // Editar categorías cierra temporalmente el dialog y lo reabre al cerrar categorías
    editCatsBtn!.click();
    fixture.detectChanges();
    expect(comp.gastosStore.modalCategoriasAbierto()).toBe(true);
    expect(dialog!.hasAttribute('open')).toBe(false);

    comp.gastosStore.modalCategoriasAbierto.set(false);
    fixture.detectChanges();
    expect(comp.modalAltaAbierto()).toBe(true);
    expect(dialog!.hasAttribute('open')).toBe(true);

    // Cerrar y volver a abrir desde el botón encima de la tabla
    const closeBtn = dialog!.querySelector('.btn-cerrar') as HTMLButtonElement | null;
    expect(closeBtn).toBeTruthy();
    closeBtn!.click();
    fixture.detectChanges();
    expect(comp.modalAltaAbierto()).toBe(false);
    expect(dialog!.hasAttribute('open')).toBe(false);

    tableAddBtn!.click();
    fixture.detectChanges();
    expect(comp.modalAltaAbierto()).toBe(true);
    expect(dialog!.hasAttribute('open')).toBe(true);

    // Enviar gasto válido: POST, reseteo y cierre del modal
    comp.nuevoImporte = '42,50';
    comp.nuevaNota = 'Compra';
    comp.nuevoEsFijo = true;
    const promesaAlta = comp.anotarRapido();
    const req = httpMock.expectOne('/api/gastos');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.importe).toBe(42.5);
    expect(req.request.body.nota).toBe('Compra');
    expect(req.request.body.esRecurrente).toBe(true);
    req.flush(panelGastosDemo());
    await promesaAlta;
    await fixture.whenStable();
    fixture.detectChanges();

    expect(comp.nuevoImporte).toBe('');
    expect(comp.nuevaNota).toBe('');
    expect(comp.nuevoEsFijo).toBe(false);
    expect(comp.modalAltaAbierto()).toBe(false);
    expect(dialog!.hasAttribute('open')).toBe(false);

    // No existe el botón Traer fijos
    expect(el.textContent).not.toContain('Traer fijos');
  });

  it('muestra skeleton inicial, error card, spinner al cambiar de mes y estados @defer en gráficos', async () => {
    const fixture = TestBed.createComponent(GastosTabComponent);
    fixture.detectChanges();

    // Carga inicial: skeleton visible
    expect(fixture.nativeElement.querySelector('cap-tab-skeleton')).toBeTruthy();

    // Error inicial: load-error-card visible
    httpMock
      .expectOne('/api/gastos')
      .flush({ error: 'Sin conexión' }, { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('cap-load-error-card')).toBeTruthy();

    // Reintentar y completar carga
    const pRetry = fixture.componentInstance.gastosStore.cargarMes();
    httpMock.expectOne('/api/gastos').flush(panelGastosDemo());
    await pRetry;
    await fixture.whenStable();
    fixture.detectChanges();

    // Defer de gráficos inferiores: Placeholder -> Loading -> Complete
    const defers = await fixture.getDeferBlocks();
    expect(defers.length).toBeGreaterThanOrEqual(1);
    expect(fixture.nativeElement.querySelector('cap-section-skeleton')).toBeTruthy();

    await defers[0].render(DeferBlockState.Loading);
    expect(fixture.nativeElement.querySelector('cap-section-skeleton')).toBeTruthy();

    await defers[0].render(DeferBlockState.Complete);
    expect(fixture.nativeElement.querySelector('.dos-columnas')).toBeTruthy();

    // Recarga de otro mes: spinner y aria-busy / is-reloading
    const pMes = fixture.componentInstance.gastosStore.cargarMes('2026-11');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.gastos-reloading-badge cap-spinner')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.gastos-list-section.is-reloading')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.panel-card')?.getAttribute('aria-busy')).toBe('true');

    httpMock.expectOne('/api/gastos?mes=2026-11').flush(panelGastosDemo({ mes: '2026-11' }));
    await pMes;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.gastos-reloading-badge')).toBeNull();
    expect(fixture.nativeElement.querySelector('.gastos-list-section.is-reloading')).toBeNull();

    // Estado Error en @defer (en fixture limpio)
    const fixtureErr = TestBed.createComponent(GastosTabComponent);
    fixtureErr.detectChanges();
    const defersErr = await fixtureErr.getDeferBlocks();
    await defersErr[0].render(DeferBlockState.Error);
    expect(fixtureErr.nativeElement.querySelector('.defer-error-card')).toBeTruthy();
  });

  it('sitúa los KPIs por delante de la tabla y muestra la Tasa de ahorro real con ingresoMensual', async () => {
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
    portfolioStore.cartera.set({
      version: 1,
      titular: 'Ana',
      productos: [],
      movimientos: [],
      valoraciones: [],
      ingresoMensual: 2000,
    });

    const fixture = TestBed.createComponent(GastosTabComponent);
    fixture.detectChanges();
    httpMock.expectOne('/api/gastos').flush(panelGastosDemo());
    await fixture.whenStable();
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const kpiGrid = el.querySelector('.gastos-kpi-grid');
    const tabla = el.querySelector('.gastos-tabla');
    expect(kpiGrid).toBeTruthy();
    expect(tabla).toBeTruthy();
    expect(kpiGrid!.compareDocumentPosition(tabla!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(kpiGrid!.textContent).toContain('Tasa de ahorro real');
    expect(kpiGrid!.textContent).toContain('+60,0');
  });
});
