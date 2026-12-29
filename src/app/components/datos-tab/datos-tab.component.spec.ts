import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { DeferBlockBehavior, DeferBlockState, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { CarteraConfig, ProductoCfg } from '../../models/portfolio.model';
import { AuthService } from '../../services/auth.service';
import { PortfolioStoreService } from '../../services/portfolio-store.service';
import { CopiasSubtabComponent } from './copias-subtab.component';
import { DatosTabComponent } from './datos-tab.component';
import { ProductosSubtabComponent } from './productos-subtab.component';

function productoDemo(i: number): ProductoCfg {
  return {
    id: `prod-${i}`,
    nombre: `Producto ${i}`,
    tipo: 'fondo',
    fuente: 'yahoo',
    moneda: 'EUR',
  };
}

function carteraDemo(numProductos = 1): CarteraConfig {
  return {
    version: 1,
    titular: 'Ana',
    productos: Array.from({ length: numProductos }, (_, i) => productoDemo(i + 1)),
    movimientos: [],
    valoraciones: [],
  };
}

describe('DatosTabComponent y ProductosSubtabComponent', () => {
  let store: PortfolioStoreService;
  let auth: AuthService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DatosTabComponent, ProductosSubtabComponent, CopiasSubtabComponent],
      deferBlockBehavior: DeferBlockBehavior.Manual,
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    store = TestBed.inject(PortfolioStoreService);
    auth = TestBed.inject(AuthService);
    vi.spyOn(store, 'cargarBancosIniciales').mockResolvedValue();
    store.subTabDatos.set('productos');
    auth.usuario.set({
      id: 1,
      email: 'user@ejemplo.com',
      nombre: 'Ana',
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
    });
  });

  it('muestra el FAB de Añadir producto y emite abrirProducto al pulsarlo', () => {
    store.cartera.set(carteraDemo(2));
    const fixture = TestBed.createComponent(ProductosSubtabComponent);
    const comp = fixture.componentInstance;
    const emitSpy = vi.spyOn(comp.abrirProducto, 'emit');

    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const fab = el.querySelector('.datos-fab') as HTMLButtonElement | null;
    const inlineAddBtn = el.querySelector('.datos-add-prod-inline') as HTMLButtonElement | null;
    const mobileAddBtn = el.querySelector('.datos-add-prod-mobile') as HTMLButtonElement | null;
    const searchWrap = el.querySelector('.datos-search-wrap');

    expect(el.textContent).not.toContain('Repartir colores');
    expect(inlineAddBtn).toBeTruthy();
    expect(inlineAddBtn!.textContent?.trim()).toContain('Añadir producto');
    expect(mobileAddBtn).toBeTruthy();
    expect(mobileAddBtn!.textContent?.trim()).toContain('Añadir producto');
    expect(mobileAddBtn!.parentElement?.classList.contains('datos-toolbar')).toBe(true);
    expect(mobileAddBtn!.nextElementSibling).toBe(searchWrap);
    expect(fab).toBeTruthy();
    expect(fab!.getAttribute('aria-label')).toBe('Añadir producto');
    expect(fab!.querySelector('.datos-fab-label')?.textContent?.trim()).toBe('Añadir producto');

    mobileAddBtn!.click();
    fixture.detectChanges();
    expect(emitSpy).toHaveBeenCalledTimes(1);
    expect(emitSpy).toHaveBeenCalledWith(undefined);

    fab!.click();
    fixture.detectChanges();

    expect(emitSpy).toHaveBeenCalledTimes(2);
    expect(emitSpy).toHaveBeenLastCalledWith(undefined);
  });

  it('bloquea el alta desde el FAB con notificarError cuando el plan Gratis alcanza 8 productos', () => {
    store.cartera.set(carteraDemo(8));
    const errorSpy = vi.spyOn(store, 'notificarError').mockImplementation(() => undefined);

    const fixture = TestBed.createComponent(ProductosSubtabComponent);
    const comp = fixture.componentInstance;
    const emitSpy = vi.spyOn(comp.abrirProducto, 'emit');

    fixture.detectChanges();
    const fab = fixture.nativeElement.querySelector('.datos-fab') as HTMLButtonElement | null;
    expect(fab).toBeTruthy();

    fab!.click();
    fixture.detectChanges();

    expect(emitSpy).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalledWith(
      'Has alcanzado el límite de 8 productos del plan Gratis. Pasa a Brisma Pro para productos ilimitados.',
      { feature: 'max_productos' },
    );
  });

  it('abre y cierra el menú móvil de tres puntos con click fuera y con Escape restaurando el foco', () => {
    store.cartera.set(carteraDemo(1));
    const confirmSpy = vi.spyOn(store, 'pedirConfirmacion').mockImplementation(() => undefined);

    const fixture = TestBed.createComponent(DatosTabComponent);
    const comp = fixture.componentInstance;
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const menuBtn = el.querySelector('.datos-mobile-menu-btn') as HTMLButtonElement | null;

    expect(menuBtn).toBeTruthy();
    expect(menuBtn!.getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('.datos-mobile-menu-panel')).toBeNull();

    // Abrir menú
    menuBtn!.click();
    fixture.detectChanges();
    expect(comp.menuMovilAbierto()).toBe(true);
    expect(menuBtn!.getAttribute('aria-expanded')).toBe('true');

    const panel = el.querySelector('.datos-mobile-menu-panel');
    expect(panel).toBeTruthy();
    expect(panel!.textContent).toContain('Vaciar cartera');

    // Cerrar con click fuera
    document.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();
    expect(comp.menuMovilAbierto()).toBe(false);
    expect(el.querySelector('.datos-mobile-menu-panel')).toBeNull();

    // Reabrir y cerrar con Escape restaurando el foco en el botón
    menuBtn!.click();
    fixture.detectChanges();
    expect(comp.menuMovilAbierto()).toBe(true);

    const focusSpy = vi.spyOn(menuBtn!, 'focus');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(comp.menuMovilAbierto()).toBe(false);
    expect(focusSpy).toHaveBeenCalledTimes(1);

    // Verificar acción Vaciar cartera desde el menú
    menuBtn!.click();
    fixture.detectChanges();
    const itemVaciar = el.querySelector('.datos-mobile-menu-item') as HTMLButtonElement | null;
    expect(itemVaciar).toBeTruthy();
    itemVaciar!.click();
    fixture.detectChanges();

    expect(comp.menuMovilAbierto()).toBe(false);
    expect(confirmSpy).toHaveBeenCalledTimes(1);
  });

  it('renderiza la nueva barra de acciones para producto cotizado y emite compra y movimientos', () => {
    const cartera = carteraDemo(1);
    cartera.movimientos = [
      {
        id: 'm1',
        fecha: '2026-12-01',
        producto: 'prod-1',
        tipo: 'compra',
        unidades: 10,
        importe: 1000,
      },
    ];
    store.cartera.set(cartera);

    const fixture = TestBed.createComponent(ProductosSubtabComponent);
    const comp = fixture.componentInstance;
    const compraSpy = vi.spyOn(comp.abrirMovimientoParaProducto, 'emit');
    const movsSpy = vi.spyOn(comp.verMovimientos, 'emit');
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const primaryBtn = el.querySelector('.datos-act-primary') as HTMLButtonElement | null;
    const secondaryBtn = el.querySelector('.datos-act-secondary') as HTMLButtonElement | null;
    const menuBtn = el.querySelector('.datos-act-menu-btn') as HTMLButtonElement | null;
    const countChip = secondaryBtn?.querySelector('.datos-act-count');

    expect(primaryBtn).toBeTruthy();
    expect(primaryBtn!.textContent?.trim()).toBe('Compra');
    expect(secondaryBtn).toBeTruthy();
    expect(secondaryBtn!.textContent).toContain('Movimientos');
    expect(countChip?.textContent?.trim()).toBe('1');
    expect(menuBtn).toBeTruthy();
    expect(menuBtn!.getAttribute('aria-expanded')).toBe('false');

    primaryBtn!.click();
    secondaryBtn!.click();
    expect(compraSpy).toHaveBeenCalledWith('prod-1');
    expect(movsSpy).toHaveBeenCalledWith('prod-1');
  });

  it('renderiza la nueva barra de acciones para producto manual y emite saldo y saldos', () => {
    store.cartera.set({
      version: 1,
      titular: 'Ana',
      productos: [
        {
          id: 'cuenta-1',
          nombre: 'Cuenta remunerada',
          tipo: 'efectivo',
          fuente: 'manual',
          moneda: 'EUR',
        },
      ],
      movimientos: [],
      valoraciones: [
        { id: 'v1', fecha: '2026-12-01', producto: 'cuenta-1', valor: 5000 },
        { id: 'v2', fecha: '2026-12-15', producto: 'cuenta-1', valor: 5200 },
      ],
    });

    const fixture = TestBed.createComponent(ProductosSubtabComponent);
    const comp = fixture.componentInstance;
    const saldoSpy = vi.spyOn(comp.abrirValoracionParaProducto, 'emit');
    const saldosSpy = vi.spyOn(comp.verSaldos, 'emit');
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const primaryBtn = el.querySelector('.datos-act-primary') as HTMLButtonElement | null;
    const secondaryBtn = el.querySelector('.datos-act-secondary') as HTMLButtonElement | null;
    const menuBtn = el.querySelector('.datos-act-menu-btn') as HTMLButtonElement | null;
    const countChip = secondaryBtn?.querySelector('.datos-act-count');

    expect(primaryBtn).toBeTruthy();
    expect(primaryBtn!.textContent?.trim()).toBe('Saldo');
    expect(secondaryBtn).toBeTruthy();
    expect(secondaryBtn!.textContent).toContain('Saldos');
    expect(countChip?.textContent?.trim()).toBe('2');
    expect(menuBtn).toBeTruthy();

    primaryBtn!.click();
    secondaryBtn!.click();
    expect(saldoSpy).toHaveBeenCalledWith('cuenta-1');
    expect(saldosSpy).toHaveBeenCalledWith('cuenta-1');
  });

  it('abre y navega el menú contextual de producto con clic, Escape, ArrowDown, editar y eliminar', async () => {
    store.cartera.set(carteraDemo(1));
    const confirmSpy = vi.spyOn(store, 'pedirConfirmacion').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(ProductosSubtabComponent);
    const comp = fixture.componentInstance;
    const openProdSpy = vi.spyOn(comp.abrirProducto, 'emit');
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const menuBtn = el.querySelector('.datos-act-menu-btn') as HTMLButtonElement;

    // Abrir con clic
    menuBtn.click();
    fixture.detectChanges();
    let panel = el.querySelector('.datos-card-menu-panel');
    expect(panel).toBeTruthy();
    expect(menuBtn.getAttribute('aria-expanded')).toBe('true');
    expect(panel!.textContent).toContain('Editar producto');
    expect(panel!.textContent).toContain('Eliminar producto');

    // Cerrar con clic fuera
    document.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();
    expect(el.querySelector('.datos-card-menu-panel')).toBeNull();
    expect(menuBtn.getAttribute('aria-expanded')).toBe('false');

    // Abrir con ArrowDown y comprobar navegación
    menuBtn.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    fixture.detectChanges();
    await Promise.resolve();
    panel = el.querySelector('.datos-card-menu-panel')!;
    const items = Array.from(panel.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]'));
    expect(items.length).toBe(2);
    expect(document.activeElement).toBe(items[0]);

    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(items[1]);

    // Cerrar con Escape restaurando foco al trigger
    const focusSpy = vi.spyOn(menuBtn, 'focus');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(el.querySelector('.datos-card-menu-panel')).toBeNull();
    expect(focusSpy).toHaveBeenCalledTimes(1);

    // Editar producto
    menuBtn.click();
    fixture.detectChanges();
    const btnEditar = el.querySelector('.datos-card-menu-item') as HTMLButtonElement;
    btnEditar.click();
    fixture.detectChanges();
    expect(el.querySelector('.datos-card-menu-panel')).toBeNull();
    expect(openProdSpy).toHaveBeenCalledWith(store.cartera()!.productos[0]);

    // Eliminar producto
    menuBtn.click();
    fixture.detectChanges();
    const btnEliminar = el.querySelector('.datos-card-menu-item--danger') as HTMLButtonElement;
    btnEliminar.click();
    fixture.detectChanges();
    expect(el.querySelector('.datos-card-menu-panel')).toBeNull();
    expect(confirmSpy).toHaveBeenCalledTimes(1);
  });

  it('renderiza acciones de cartera agrupada y permite eliminar cartera desde el menú contextual', () => {
    store.cartera.set({
      version: 1,
      titular: 'Ana',
      productos: [
        {
          id: 'f1',
          nombre: 'Fondo Indexado A',
          tipo: 'fondo',
          fuente: 'yahoo',
          moneda: 'EUR',
          grupoId: 'mi-cartera',
          grupoNombre: 'Cartera Metal',
        },
        {
          id: 'f2',
          nombre: 'Fondo Indexado B',
          tipo: 'fondo',
          fuente: 'yahoo',
          moneda: 'EUR',
          grupoId: 'mi-cartera',
          grupoNombre: 'Cartera Metal',
        },
      ],
      movimientos: [],
      valoraciones: [],
    });

    const confirmSpy = vi.spyOn(store, 'pedirConfirmacion').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(ProductosSubtabComponent);
    const comp = fixture.componentInstance;
    const importesSpy = vi.spyOn(comp.abrirPosicionesGrupo, 'emit');
    const importarSpy = vi.spyOn(comp.irAImportarGrupo, 'emit');
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const headActions = el.querySelector('.datos-group-head .datos-prod-actions')!;
    const primaryBtn = headActions.querySelector('.datos-act-primary') as HTMLButtonElement;
    const secondaryBtn = headActions.querySelector('.datos-act-secondary') as HTMLButtonElement;
    const menuBtn = headActions.querySelector('.datos-act-menu-btn') as HTMLButtonElement;

    expect(primaryBtn.textContent?.trim()).toBe('Importes');
    expect(secondaryBtn.textContent?.trim()).toBe('Importar');

    primaryBtn.click();
    secondaryBtn.click();
    expect(importesSpy).toHaveBeenCalledWith({ id: 'mi-cartera', nombre: 'Cartera Metal' });
    expect(importarSpy).toHaveBeenCalledTimes(1);

    menuBtn.click();
    fixture.detectChanges();
    const panel = el.querySelector('.datos-card-menu-panel')!;
    expect(panel.textContent).toContain('Eliminar cartera');
    expect(panel.textContent).not.toContain('Editar producto');

    const btnDel = panel.querySelector('.datos-card-menu-item--danger') as HTMLButtonElement;
    btnDel.click();
    fixture.detectChanges();
    expect(el.querySelector('.datos-card-menu-panel')).toBeNull();
    expect(confirmSpy).toHaveBeenCalledTimes(1);
  });

  it('muestra skeleton cuando cargandoDatos() es true y gestiona @defer placeholder/loading/complete/error en subtabs', async () => {
    store.cartera.set(carteraDemo(1));
    store.cargandoDatos.set(true);
    const fixture = TestBed.createComponent(DatosTabComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('cap-tab-skeleton')).toBeTruthy();

    store.cargandoDatos.set(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('cap-tab-skeleton')).toBeNull();

    // Subtab movimientos -> @defer placeholder -> loading -> complete
    store.subTabDatos.set('movimientos');
    fixture.detectChanges();
    await fixture.whenStable();
    const defers = await fixture.getDeferBlocks();
    expect(defers.length).toBeGreaterThanOrEqual(1);
    await defers[0].render(DeferBlockState.Placeholder);
    expect(fixture.nativeElement.querySelector('cap-section-skeleton')).toBeTruthy();

    await defers[0].render(DeferBlockState.Loading);
    expect(fixture.nativeElement.querySelector('cap-section-skeleton')).toBeTruthy();

    await defers[0].render(DeferBlockState.Complete);
    expect(fixture.nativeElement.querySelector('cap-movimientos-subtab')).toBeTruthy();

    // Error state en otra subtab (@defer saldos)
    store.subTabDatos.set('saldos');
    fixture.detectChanges();
    await fixture.whenStable();
    const defersSaldos = await fixture.getDeferBlocks();
    await defersSaldos[0].render(DeferBlockState.Error);
    expect(fixture.nativeElement.querySelector('.defer-error-card')).toBeTruthy();
  });

  it('CopiasSubtabComponent muestra skeleton mientras cargandoCopias() es true', async () => {
    store.copias.set([]);
    store.cargandoCopias.set(true);
    const fixture = TestBed.createComponent(CopiasSubtabComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('cap-section-skeleton')).toBeTruthy();
    expect(fixture.nativeElement.textContent).not.toContain('Aún no se han generado copias');

    store.cargandoCopias.set(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('cap-section-skeleton')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Aún no se han generado copias');
  });
});
