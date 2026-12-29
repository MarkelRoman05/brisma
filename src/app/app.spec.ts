import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { PortfolioStoreService } from './services/portfolio-store.service';

describe('App', () => {
  const cargandoInicial = signal(false);
  const autenticado = signal(false);

  beforeEach(async () => {
    cargandoInicial.set(false);
    autenticado.set(false);
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        {
          provide: PortfolioStoreService,
          useValue: {
            cargandoInicial,
            autenticado,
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
    expect(fixture.nativeElement.querySelector('.app-boot-loader')).toBeNull();
  });

  it('should show boot loader spinner while cargandoInicial is true and hide it once false', async () => {
    cargandoInicial.set(true);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.app-boot-loader')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.app-boot-loader cap-spinner')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('router-outlet')).toBeTruthy();

    cargandoInicial.set(false);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.app-boot-loader')).toBeNull();
    expect(fixture.nativeElement.querySelector('router-outlet')).toBeTruthy();
  });
});
