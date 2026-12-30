import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { ToastService } from '../../services/toast.service';
import { ToastContainerComponent } from './toast-container.component';

@Component({ template: '' })
class DummyPlanesComponent {}

describe('ToastContainerComponent', () => {
  let toastService: ToastService;

  beforeEach(async () => {
    vi.useFakeTimers();
    await TestBed.configureTestingModule({
      imports: [ToastContainerComponent],
      providers: [provideRouter([{ path: 'planes', component: DummyPlanesComponent }])],
    }).compileComponents();
    toastService = TestBed.inject(ToastService);
  });

  afterEach(() => {
    toastService.limpiar();
    vi.useRealTimers();
  });

  it('renderiza las variantes con sus roles ARIA, descripción, acción y botón de cierre', () => {
    const fixture = TestBed.createComponent(ToastContainerComponent);
    const callback = vi.fn();

    toastService.exito('Cambios guardados.');
    toastService.info('Modo discreto activado.', {
      descripcion: 'Los importes quedan ocultos en pantalla.',
    });
    toastService.aviso('Límite próximo');
    toastService.error('Función Pro', {
      accion: { etiqueta: 'Ver Brisma Pro', ruta: ['/planes'], callback },
    });

    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;

    const region = el.querySelector('.toast-stack');
    expect(region?.getAttribute('role')).toBe('region');
    expect(region?.getAttribute('aria-label')).toBe('Notificaciones');

    const cards = Array.from(el.querySelectorAll('.toast-card'));
    expect(cards.length).toBe(4);
    expect(cards[0].getAttribute('role')).toBe('status');
    expect(cards[0].classList.contains('toast-card--con-detalle')).toBe(false);
    expect(cards[1].getAttribute('role')).toBe('status');
    expect(cards[1].classList.contains('toast-card--con-detalle')).toBe(true);
    expect(cards[1].textContent).toContain('Los importes quedan ocultos en pantalla.');
    expect(cards[2].getAttribute('role')).toBe('alert');
    expect(cards[2].classList.contains('toast-card--con-detalle')).toBe(false);
    expect(cards[3].getAttribute('role')).toBe('alert');
    expect(cards[3].classList.contains('toast-card--con-detalle')).toBe(true);
    expect(cards[3].querySelector('a.toast-action-btn')?.textContent?.trim()).toBe(
      'Ver Brisma Pro',
    );

    const closeBtn = cards[0].querySelector<HTMLButtonElement>('.toast-close');
    expect(closeBtn?.getAttribute('aria-label')).toBe('Cerrar notificación: Cambios guardados.');
    closeBtn?.click();
    fixture.detectChanges();
    expect(cards[0].classList.contains('toast-card--saliendo')).toBe(true);

    vi.advanceTimersByTime(200);
    fixture.detectChanges();
    expect(el.querySelectorAll('.toast-card').length).toBe(3);

    const actionEl = el.querySelector<HTMLAnchorElement>('a.toast-action-btn');
    actionEl?.click();
    expect(callback).toHaveBeenCalledTimes(1);
  });
});
