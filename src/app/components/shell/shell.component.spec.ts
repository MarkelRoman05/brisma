import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  RouteConfigLoadEnd,
  RouteConfigLoadStart,
  Router,
  provideRouter,
} from '@angular/router';
import { Subject } from 'rxjs';
import { ShellComponent } from './shell.component';

describe('ShellComponent · transición lazy de rutas', () => {
  it('muestra barra de progreso y skeleton con la variante correcta al cargar chunks lazy y oculta al terminar sin desmontar router-outlet', async () => {
    await TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    const router = TestBed.inject(Router);
    const events$ = new Subject<unknown>();
    Object.defineProperty(router, 'events', { value: events$.asObservable() });

    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.route-progress-bar')).toBeNull();
    expect(el.querySelector('main cap-tab-skeleton')).toBeNull();
    expect(el.querySelector('router-outlet')).toBeTruthy();

    // Patrimonio
    events$.next(new RouteConfigLoadStart({ path: 'patrimonio' }));
    fixture.detectChanges();
    expect(el.querySelector('.route-progress-bar')).toBeTruthy();
    expect(el.querySelector('main cap-tab-skeleton')).toBeTruthy();
    expect(el.querySelector('.tab-skeleton-hero')).toBeTruthy();
    expect(el.querySelector('router-outlet')?.parentElement?.hasAttribute('hidden')).toBe(true);

    events$.next(new RouteConfigLoadEnd({ path: 'patrimonio' }));
    fixture.detectChanges();
    expect(el.querySelector('.route-progress-bar')).toBeNull();
    expect(el.querySelector('main cap-tab-skeleton')).toBeNull();
    expect(el.querySelector('router-outlet')?.parentElement?.hasAttribute('hidden')).toBe(false);

    // Productos -> variant productos
    events$.next(new RouteConfigLoadStart({ path: 'productos' }));
    fixture.detectChanges();
    expect(el.querySelector('.tab-skeleton-sidebar-layout')).toBeTruthy();
    events$.next(new NavigationEnd(1, '/productos', '/productos'));
    fixture.detectChanges();
    expect(el.querySelector('.route-progress-bar')).toBeNull();

    // Planes -> variant planes
    events$.next(new RouteConfigLoadStart({ path: 'planes' }));
    fixture.detectChanges();
    expect(el.querySelector('.tab-skeleton-planes')).toBeTruthy();
    events$.next(new NavigationCancel(2, '/planes', 'cancel'));
    fixture.detectChanges();
    expect(el.querySelector('.route-progress-bar')).toBeNull();

    // Ajustes -> variant productos + NavigationError limpia estado
    events$.next(new RouteConfigLoadStart({ path: 'ajustes' }));
    fixture.detectChanges();
    expect(el.querySelector('.tab-skeleton-sidebar-layout')).toBeTruthy();
    events$.next(new NavigationError(3, '/ajustes', new Error('chunk error')));
    fixture.detectChanges();
    expect(el.querySelector('.route-progress-bar')).toBeNull();
    expect(el.querySelector('router-outlet')).toBeTruthy();
  });
});
