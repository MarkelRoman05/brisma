import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { PortfolioStoreService } from './services/portfolio-store.service';

describe('App', () => {
  const cargandoInicial = signal(false);
  const autenticado = signal(false);
  const mensajeCarga = signal('Conectando con Capitalia…');
  const progresoCarga = signal(0);

  beforeEach(async () => {
    cargandoInicial.set(false);
    autenticado.set(false);
    mensajeCarga.set('Conectando con Capitalia…');
    progresoCarga.set(0);
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        {
          provide: PortfolioStoreService,
          useValue: {
            cargandoInicial,
            autenticado,
            mensajeCarga,
            progresoCarga,
            inicializarApp: () => Promise.resolve(),
          },
        },
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should render the router outlet once initial load finishes', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('router-outlet')).toBeTruthy();
  });

  it('should render progress bar from 0 to 100 and hide router outlet while loading', async () => {
    cargandoInicial.set(true);
    autenticado.set(true);
    mensajeCarga.set('Actualizando cotizaciones de mercado…');
    progresoCarga.set(64);

    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const bar = fixture.nativeElement.querySelector('[role="progressbar"]');
    expect(fixture.nativeElement.querySelector('.splash-screen')).toBeTruthy();
    expect(bar).toBeTruthy();
    expect(bar.getAttribute('aria-valuenow')).toBe('64');
    expect(fixture.nativeElement.textContent).toContain('64 %');
    expect(fixture.nativeElement.textContent).toContain('Actualizando cotizaciones de mercado…');
    expect(fixture.nativeElement.querySelector('router-outlet')).toBeNull();

    cargandoInicial.set(false);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.splash-screen')).toBeNull();
    expect(fixture.nativeElement.querySelector('router-outlet')).toBeTruthy();
  });
});
