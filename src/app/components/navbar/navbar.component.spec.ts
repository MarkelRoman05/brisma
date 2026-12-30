import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { NavbarComponent } from './navbar.component';
import { PortfolioStoreService, TabId, TemaPreferencia } from '../../services/portfolio-store.service';

@Component({ template: '' })
class DummyRouteComponent {}

describe('NavbarComponent', () => {
  const modoPrivado = signal(false);
  const temaPreferencia = signal<TemaPreferencia>('sistema');
  const tema = signal<'oscuro' | 'claro'>('oscuro');
  const tabActiva = signal<TabId>('patrimonio');
  const usuario = signal({ id: 1, email: 'ana@ejemplo.com', nombre: 'Ana' });
  const suscripcion = signal({
    plan: 'founding',
    estado: 'active',
    proveedor: 'poc',
    esPro: true,
    enTrial: false,
    diasTrialRestantes: 0,
    esFundador: true,
    modoBilling: 'poc',
  });

  beforeEach(async () => {
    modoPrivado.set(false);
    temaPreferencia.set('sistema');
    tema.set('oscuro');
    tabActiva.set('patrimonio');
    await TestBed.configureTestingModule({
      imports: [NavbarComponent],
      providers: [
        provideRouter([
          { path: 'patrimonio', component: DummyRouteComponent },
          { path: 'mes', component: DummyRouteComponent },
          { path: 'gastos', component: DummyRouteComponent },
          { path: 'productos', component: DummyRouteComponent },
          { path: 'rendimiento', component: DummyRouteComponent },
          { path: 'fiscalidad', component: DummyRouteComponent },
          { path: 'datos', component: DummyRouteComponent },
        ]),
        {
          provide: PortfolioStoreService,
          useValue: {
            modoPrivado,
            temaPreferencia,
            tema,
            tabActiva,
            usuario,
            suscripcion,
            esPro: signal(true),
            enTrial: signal(false),
            esFundador: signal(true),
            modalPerfilAbierto: signal(false),
            modalAyudaAbierto: signal(false),
            alternarPrivado: () => modoPrivado.update((v) => !v),
            fijarTema: (pref: TemaPreferencia) => {
              temaPreferencia.set(pref);
              if (pref === 'claro' || pref === 'oscuro') tema.set(pref);
            },
            alternarTema: () => tema.update((v) => (v === 'oscuro' ? 'claro' : 'oscuro')),
            logout: () => Promise.resolve(),
          },
        },
      ],
    }).compileComponents();
  });

  it('no renderiza ningún botón de actualizar precios en la barra superior', async () => {
    const fixture = TestBed.createComponent(NavbarComponent);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const botones = Array.from(el.querySelectorAll('button'));
    const botonActualizar = botones.find((b) => {
      const aria = (b.getAttribute('aria-label') || '').toLowerCase();
      const texto = (b.textContent || '').toLowerCase();
      return aria.includes('actualizar') || aria.includes('sincroniz') || texto.includes('actualizar');
    });
    expect(botonActualizar).toBeUndefined();
  });

  it('muestra 7 pestañas en escritorio incluyendo Mis datos, sin duplicarlo en topbar ni en el menú de usuario', async () => {
    const fixture = TestBed.createComponent(NavbarComponent);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const enlacesNav = Array.from(el.querySelectorAll('.main-nav a.nav-tab')) as HTMLAnchorElement[];
    expect(enlacesNav.length).toBe(7);
    expect(enlacesNav.map((a) => a.textContent?.trim())).toEqual([
      'Patrimonio',
      'Este mes',
      'Gastos',
      'Productos',
      'Rendimiento',
      'Fiscalidad',
      'Mis datos',
    ]);
    expect(enlacesNav.some((a) => a.getAttribute('href') === '/gastos')).toBe(true);
    expect(enlacesNav.some((a) => a.getAttribute('href') === '/datos')).toBe(true);

    expect(el.querySelector('.topbar-actions a[href="/datos"]')).toBeNull();

    const userMenuBtn = el.querySelector('.user-menu-btn') as HTMLButtonElement;
    userMenuBtn.click();
    await fixture.whenStable();
    const userMenuPanel = el.querySelector('.user-menu-panel') as HTMLElement;
    expect(userMenuPanel).toBeTruthy();
    expect(userMenuPanel.querySelector('a[href="/datos"]')).toBeNull();

    const btnPrivado = el.querySelector('.topbar-actions button.btn-secundario.topbar-btn') as HTMLButtonElement;
    expect(btnPrivado).toBeTruthy();
    expect(btnPrivado.getAttribute('aria-pressed')).toBe('false');
    btnPrivado.click();
    await fixture.whenStable();
    expect(btnPrivado.getAttribute('aria-pressed')).toBe('true');
  });

  it('muestra en móvil los 5 elementos en orden: Patrimonio, Gastos, Productos, Mis datos y Más', async () => {
    const fixture = TestBed.createComponent(NavbarComponent);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;

    const itemsMovil = Array.from(el.querySelectorAll('.main-nav > :not(.nav-tab--desktop-only)'));
    expect(itemsMovil.length).toBe(5);
    expect(itemsMovil.map((n) => n.querySelector('.nav-label')?.textContent?.trim())).toEqual([
      'Patrimonio',
      'Gastos',
      'Productos',
      'Mis datos',
      'Más',
    ]);
    expect(itemsMovil[0].getAttribute('href')).toBe('/patrimonio');
    expect(itemsMovil[1].getAttribute('href')).toBe('/gastos');
    expect(itemsMovil[2].getAttribute('href')).toBe('/productos');
    expect(itemsMovil[3].getAttribute('href')).toBe('/datos');
    expect(itemsMovil[4].querySelector('.nav-more-btn')).toBeTruthy();
  });

  it('abre el panel Más con Este mes, Rendimiento y Fiscalidad, actualiza tabActiva y cierra al seleccionar', async () => {
    const fixture = TestBed.createComponent(NavbarComponent);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;

    const masBtn = el.querySelector('.nav-more-btn') as HTMLButtonElement;
    expect(masBtn.getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('#nav-more-panel')).toBeNull();

    masBtn.click();
    await fixture.whenStable();

    expect(masBtn.getAttribute('aria-expanded')).toBe('true');
    const panel = el.querySelector('#nav-more-panel') as HTMLElement;
    expect(panel).toBeTruthy();

    const enlacesMas = Array.from(panel.querySelectorAll('a.nav-more-item')) as HTMLAnchorElement[];
    expect(enlacesMas.length).toBe(3);
    expect(enlacesMas.map((a) => a.textContent?.trim())).toEqual([
      'Este mes',
      'Rendimiento',
      'Fiscalidad',
    ]);
    expect(enlacesMas.map((a) => a.getAttribute('href'))).toEqual([
      '/mes',
      '/rendimiento',
      '/fiscalidad',
    ]);

    enlacesMas[2].click();
    await fixture.whenStable();

    expect(tabActiva()).toBe('fiscalidad');
    expect(el.querySelector('#nav-more-panel')).toBeNull();
    expect(masBtn.getAttribute('aria-expanded')).toBe('false');
  });

  it('abre el menú rápido + Nuevo con Añadir gasto, Registrar compra / venta y Saldos en lote', async () => {
    const fixture = TestBed.createComponent(NavbarComponent);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;

    const quickBtn = el.querySelector('.quick-add-btn') as HTMLButtonElement;
    expect(quickBtn).toBeTruthy();
    expect(quickBtn.getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('#quick-add-panel')).toBeNull();

    quickBtn.click();
    await fixture.whenStable();
    expect(quickBtn.getAttribute('aria-expanded')).toBe('true');

    const items = Array.from(el.querySelectorAll('#quick-add-panel button[role="menuitem"]'));
    expect(items.length).toBe(3);
    expect(items.map((i) => i.textContent?.trim())).toEqual([
      'Añadir gasto',
      'Registrar compra / venta',
      'Saldos en lote',
    ]);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(el.querySelector('#quick-add-panel')).toBeNull();
    expect(document.activeElement).toBe(quickBtn);
  });

  it('cierra el panel Más con Escape (restaurando foco), clic fuera y al abrir el menú de usuario', async () => {
    const fixture = TestBed.createComponent(NavbarComponent);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const masBtn = el.querySelector('.nav-more-btn') as HTMLButtonElement;

    // Escape restaura foco
    masBtn.click();
    await fixture.whenStable();
    expect(el.querySelector('#nav-more-panel')).toBeTruthy();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(el.querySelector('#nav-more-panel')).toBeNull();
    expect(document.activeElement).toBe(masBtn);

    // Clic fuera cierra el panel
    masBtn.click();
    await fixture.whenStable();
    expect(el.querySelector('#nav-more-panel')).toBeTruthy();

    document.body.click();
    await fixture.whenStable();
    expect(el.querySelector('#nav-more-panel')).toBeNull();

    // Abrir menú de usuario cierra el panel Más
    masBtn.click();
    await fixture.whenStable();
    expect(el.querySelector('#nav-more-panel')).toBeTruthy();

    const userMenuBtn = el.querySelector('.user-menu-btn') as HTMLButtonElement;
    userMenuBtn.click();
    await fixture.whenStable();
    expect(el.querySelector('#nav-more-panel')).toBeNull();
    expect(el.querySelector('.user-menu-panel')).toBeTruthy();
  });

  it('marca el botón Más como activo en /mes, /rendimiento y /fiscalidad, y lo desmarca en /patrimonio', async () => {
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(NavbarComponent);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const masBtn = el.querySelector('.nav-more-btn') as HTMLButtonElement;

    await router.navigateByUrl('/mes');
    fixture.detectChanges();
    expect(masBtn.classList.contains('on')).toBe(true);

    await router.navigateByUrl('/rendimiento');
    fixture.detectChanges();
    expect(masBtn.classList.contains('on')).toBe(true);

    await router.navigateByUrl('/fiscalidad');
    fixture.detectChanges();
    expect(masBtn.classList.contains('on')).toBe(true);

    await router.navigateByUrl('/patrimonio');
    fixture.detectChanges();
    expect(masBtn.classList.contains('on')).toBe(false);
  });

  it('renderiza el botón de usuario sin .user-avatar interno, con aria-controls/aria-label y restaura el foco al pulsar Escape', async () => {
    const fixture = TestBed.createComponent(NavbarComponent);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;

    const userMenuBtn = el.querySelector('.user-menu-btn') as HTMLButtonElement;
    expect(userMenuBtn).toBeTruthy();
    expect(userMenuBtn.querySelector('.user-avatar')).toBeNull();
    expect(userMenuBtn.querySelector('.user-menu-ico')).toBeTruthy();
    expect(userMenuBtn.querySelector('.user-menu-name')?.textContent?.trim()).toBe('Ana');
    expect(userMenuBtn.querySelector('.user-menu-plan')?.textContent?.trim()).toBe('PRO');
    expect(userMenuBtn.getAttribute('aria-controls')).toBe('user-menu-panel');
    expect(userMenuBtn.getAttribute('aria-label')).toBe('Cuenta de Ana (PRO)');

    userMenuBtn.click();
    await fixture.whenStable();
    expect(el.querySelector('#user-menu-panel')).toBeTruthy();
    expect(userMenuBtn.getAttribute('aria-expanded')).toBe('true');
    expect(el.querySelector('#user-menu-panel .plan-badge')?.textContent?.trim()).toBe('PRO - Fundador');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(el.querySelector('#user-menu-panel')).toBeNull();
    expect(userMenuBtn.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(userMenuBtn);
  });

  it('muestra en el menú de usuario el selector de tema con solo iconos SVG para claro, oscuro y sistema', async () => {
    const fixture = TestBed.createComponent(NavbarComponent);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;

    const userMenuBtn = el.querySelector('.user-menu-btn') as HTMLButtonElement;
    userMenuBtn.click();
    await fixture.whenStable();

    const btns = Array.from(el.querySelectorAll('.um-theme-btn')) as HTMLButtonElement[];
    expect(btns.length).toBe(3);
    expect(btns.map((b) => b.getAttribute('aria-label'))).toEqual([
      'Tema claro',
      'Tema oscuro',
      'Tema del sistema',
    ]);
    expect(btns.every((b) => b.querySelector('svg') !== null)).toBe(true);
    expect(btns.every((b) => (b.textContent || '').trim() === '')).toBe(true);
    expect(btns[2].getAttribute('aria-pressed')).toBe('true');

    btns[0].click();
    await fixture.whenStable();
    expect(temaPreferencia()).toBe('claro');
    expect(tema()).toBe('claro');
    expect(btns[0].getAttribute('aria-pressed')).toBe('true');

    btns[1].click();
    await fixture.whenStable();
    expect(temaPreferencia()).toBe('oscuro');
    expect(tema()).toBe('oscuro');
    expect(btns[1].getAttribute('aria-pressed')).toBe('true');
  });
});
