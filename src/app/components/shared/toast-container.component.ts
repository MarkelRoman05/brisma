import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ToastItem, ToastService } from '../../services/toast.service';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'cap-toast-container',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent],
  template: `
    <div
      #stack
      class="toast-stack"
      popover="manual"
      role="region"
      aria-label="Notificaciones"
    >
      @for (t of toastService.toasts(); track t.id) {
        <div
          class="toast-card"
          [class.toast-card--exito]="t.tipo === 'exito'"
          [class.toast-card--error]="t.tipo === 'error'"
          [class.toast-card--aviso]="t.tipo === 'aviso'"
          [class.toast-card--info]="t.tipo === 'info'"
          [class.toast-card--saliendo]="t.cerrando"
          [class.toast-card--pausado]="t.pausado"
          [class.toast-card--con-detalle]="!!(t.descripcion || t.accion)"
          [attr.role]="t.tipo === 'error' || t.tipo === 'aviso' ? 'alert' : 'status'"
          [attr.aria-live]="t.tipo === 'error' || t.tipo === 'aviso' ? 'assertive' : 'polite'"
          [attr.data-toast-id]="t.id"
          (mouseenter)="toastService.pausar(t.id)"
          (mouseleave)="toastService.reanudar(t.id)"
          (focusin)="toastService.pausar(t.id)"
          (focusout)="alSalirFoco($event, t.id)"
        >
          <span class="toast-ico" aria-hidden="true">
            @switch (t.tipo) {
              @case ('exito') {
                <cap-icon name="check" [size]="16" />
              }
              @case ('error') {
                <cap-icon name="alert" [size]="16" />
              }
              @case ('aviso') {
                <cap-icon name="alert" [size]="16" />
              }
              @default {
                <cap-icon name="info" [size]="16" />
              }
            }
          </span>

          <div class="toast-body">
            <span class="toast-title">{{ t.mensaje }}</span>
            @if (t.descripcion) {
              <span class="toast-desc">{{ t.descripcion }}</span>
            }
            @if (t.accion; as acc) {
              @if (acc.ruta) {
                <a
                  [routerLink]="acc.ruta"
                  [queryParams]="acc.queryParams ?? null"
                  class="toast-action-btn"
                  (click)="ejecutarAccion(t)"
                >
                  {{ acc.etiqueta }}
                </a>
              } @else {
                <button
                  type="button"
                  class="toast-action-btn"
                  (click)="ejecutarAccion(t)"
                >
                  {{ acc.etiqueta }}
                </button>
              }
            }
          </div>

          <button
            type="button"
            class="toast-close"
            (click)="cerrarConFoco($event, t.id)"
            [attr.aria-label]="'Cerrar notificación: ' + t.mensaje"
          >
            <cap-icon name="close" [size]="14" />
          </button>

          @if (t.duracionMs > 0) {
            <div class="toast-progress-track" aria-hidden="true">
              <div
                class="toast-progress"
                [attr.data-key]="t.creadoEn"
                [style.animation-duration.ms]="t.duracionMs"
              ></div>
            </div>
          }
        </div>
      }
    </div>
  `,
})
export class ToastContainerComponent {
  readonly toastService = inject(ToastService);
  private readonly stackRef = viewChild<ElementRef<HTMLElement>>('stack');

  constructor() {
    effect(() => {
      const hayToasts = this.toastService.toasts().length > 0;
      const el = this.stackRef()?.nativeElement;
      if (!el || typeof el.showPopover !== 'function' || typeof el.hidePopover !== 'function') {
        return;
      }
      try {
        if (hayToasts) {
          if (!el.matches(':popover-open')) {
            el.showPopover();
          }
        } else if (el.matches(':popover-open')) {
          el.hidePopover();
        }
      } catch {
        // Entornos sin soporte completo de Popover API (p. ej. jsdom o navegadores antiguos)
      }
    });
  }

  alSalirFoco(event: FocusEvent, id: number): void {
    const contenedor = event.currentTarget as HTMLElement | null;
    const siguiente = event.relatedTarget as Node | null;
    if (contenedor && siguiente && contenedor.contains(siguiente)) {
      return;
    }
    this.toastService.reanudar(id);
  }

  ejecutarAccion(toast: ToastItem): void {
    toast.accion?.callback?.();
    this.toastService.cerrar(toast.id);
  }

  cerrarConFoco(event: MouseEvent, id: number): void {
    const btn = event.currentTarget as HTMLElement | null;
    const teniaFoco =
      typeof document !== 'undefined' &&
      btn !== null &&
      (document.activeElement === btn || Boolean(btn.closest('.toast-card')?.contains(document.activeElement)));

    if (teniaFoco) {
      const stack = this.stackRef()?.nativeElement;
      const botones = stack
        ? Array.from(stack.querySelectorAll<HTMLButtonElement>('.toast-close')).filter(
            (b) => b !== btn && !b.closest('.toast-card--saliendo'),
          )
        : [];
      if (botones.length > 0) {
        botones[0].focus();
      }
    }

    this.toastService.cerrar(id);
  }
}
