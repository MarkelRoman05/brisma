import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NavbarComponent } from './navbar.component';
import { PortfolioStoreService, TabId } from '../../services/portfolio-store.service';

describe('NavbarComponent', () => {
  const modoPrivado = signal(false);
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
    tema.set('oscuro');
    await TestBed.configureTestingModule({
      imports: [NavbarComponent],
      providers: [
        provideRouter([]),
        {
          provide: PortfolioStoreService,
          useValue: {
            modoPrivado,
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

  it('mantiene 6 pestañas principales incluyendo Gastos, acceso a Mis datos en topbar y modo discreto', async () => {
    const fixture = TestBed.createComponent(NavbarComponent);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const enlacesNav = Array.from(el.querySelectorAll('.main-nav a.nav-tab')) as HTMLAnchorElement[];
    expect(enlacesNav.length).toBe(6);
    expect(enlacesNav.some((a) => a.getAttribute('href') === '/gastos')).toBe(true);
    expect(enlacesNav.some((a) => a.getAttribute('href') === '/datos')).toBe(false);

    const enlaceDatos = el.querySelector('.topbar-actions a[href="/datos"]') as HTMLAnchorElement;
    expect(enlaceDatos).toBeTruthy();
    expect(enlaceDatos.getAttribute('aria-label')).toBe('Mis datos');

    const btnPrivado = el.querySelector('.topbar-actions button.topbar-btn') as HTMLButtonElement;
    expect(btnPrivado).toBeTruthy();
    expect(btnPrivado.getAttribute('aria-pressed')).toBe('false');
    btnPrivado.click();
    await fixture.whenStable();
    expect(btnPrivado.getAttribute('aria-pressed')).toBe('true');
  });
});
