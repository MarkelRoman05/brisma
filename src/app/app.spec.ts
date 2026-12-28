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
  });
});
