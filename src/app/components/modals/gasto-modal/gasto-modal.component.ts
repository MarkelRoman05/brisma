import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CategoriaGasto } from '../../../models/gastos.model';
import { GastosStoreService } from '../../../services/gastos-store.service';
import { PortfolioStoreService } from '../../../services/portfolio-store.service';
import { ProductThemeService } from '../../../services/product-theme.service';
import { IconComponent } from '../../icon/icon.component';

@Component({
  selector: 'cap-gasto-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, IconComponent],
  template: `
    <dialog
      #dialogEdit
      class="gastos-add-dialog"
      [attr.closedby]="'any'"
      aria-labelledby="modal-gasto-titulo"
      (close)="onDialogClose()"
      (pointerdown)="onDialogPointerDown($event)"
      (pointerup)="onDialogPointerUp($event)"
    >
      @if (gastosStore.modalGastoEditar(); as g) {
        <form (ngSubmit)="guardar(g.id)" class="gastos-add-form">
          <div class="gastos-add-header">
            <div>
              <span class="modal-kicker">Mis gastos</span>
              <h3 id="modal-gasto-titulo" class="card-title">Editar gasto</h3>
            </div>
            <button type="button" class="btn-cerrar" (click)="cerrar()" aria-label="Cerrar">
              <cap-icon name="close" [size]="16" />
            </button>
          </div>

          <div class="gastos-add-fields">
            <div class="campo gastos-field--imp">
              <label for="ed-gasto-imp">Importe</label>
              <div class="input-eur-wrap">
                <input
                  id="ed-gasto-imp"
                  type="text"
                  inputmode="decimal"
                  [(ngModel)]="importeTxt"
                  name="importe"
                  placeholder="0,00"
                  autocomplete="off"
                  required
                />
                <span class="input-eur-symbol" aria-hidden="true">€</span>
              </div>
            </div>

            <div class="campo gastos-field--nota">
              <label for="ed-gasto-nota">Nota (opcional)</label>
              <input
                id="ed-gasto-nota"
                type="text"
                maxlength="160"
                [(ngModel)]="nota"
                name="nota"
                placeholder="Ej.: Compra semanal, factura luz…"
              />
            </div>

            <div class="campo gastos-field--fecha">
              <label for="ed-gasto-fecha">Fecha</label>
              <input
                id="ed-gasto-fecha"
                type="date"
                [(ngModel)]="fecha"
                name="fecha"
                required
              />
            </div>
          </div>

          <div class="gastos-cat-section">
            <div class="gastos-cat-header">
              <span id="ed-gasto-cat-label" class="gastos-field-label">Categoría</span>
              <button
                type="button"
                class="gastos-edit-cats-btn"
                (click)="abrirEditarCategorias()"
              >
                <cap-icon name="edit" [size]="12" />
                <span>Editar categorías</span>
              </button>
            </div>

            <div class="gastos-cat-pills" role="radiogroup" aria-labelledby="ed-gasto-cat-label">
              @for (cat of categoriasDisponibles(); track cat.id) {
                <button
                  type="button"
                  class="gastos-cat-pill themed-product"
                  [style.--p-accent]="colorSlot(cat.slot)"
                  [class.on]="categoriaId === cat.id"
                  [class.gastos-cat-pill--arch]="cat.archivada"
                  role="radio"
                  [attr.aria-checked]="categoriaId === cat.id"
                  (click)="categoriaId = cat.id"
                >
                  <cap-icon [name]="cat.icono" [size]="14" />
                  <span class="gastos-cat-pill-txt">
                    {{ cat.nombre }}{{ cat.archivada ? ' (archivada)' : '' }}
                  </span>
                </button>
              }
            </div>
          </div>

          @if (errorLocal()) {
            <p class="gastos-error-inline" role="alert">{{ errorLocal() }}</p>
          }

          <div class="gastos-add-footer">
            <label class="gastos-fijo-check" for="ed-gasto-fijo">
              <input
                id="ed-gasto-fijo"
                type="checkbox"
                class="gastos-checkbox"
                [(ngModel)]="esRecurrente"
                name="esRecurrente"
              />
              <span class="gastos-fijo-check-text">
                <span class="gastos-fijo-check-title">Gasto fijo mensual</span>
                <span class="gastos-fijo-check-sub">Se añadirá automáticamente cada mes</span>
              </span>
            </label>

            <div class="gastos-edit-actions">
              <button type="button" class="btn-fantasma" (click)="cerrar()">Cancelar</button>
              <button type="submit" class="btn-primario" [disabled]="guardando()">
                @if (guardando()) {
                  <cap-icon name="spinner" [size]="15" [spin]="true" />
                  <span>Guardando…</span>
                } @else {
                  <span>Guardar cambios</span>
                }
              </button>
            </div>
          </div>
        </form>
      }
    </dialog>
  `,
})
export class GastoModalComponent {
  readonly gastosStore = inject(GastosStoreService);
  private readonly portfolioStore = inject(PortfolioStoreService);
  private readonly prodTheme = inject(ProductThemeService);

  private readonly dialogEdit = viewChild<ElementRef<HTMLDialogElement>>('dialogEdit');
  private dialogPressedOutside = false;

  readonly guardando = signal(false);
  readonly errorLocal = signal<string | null>(null);

  categoriaId = 0;
  importeTxt = '';
  fecha = '';
  nota = '';
  esRecurrente = false;

  readonly categoriasDisponibles = computed<CategoriaGasto[]>(() => {
    const g = this.gastosStore.modalGastoEditar();
    const activas = this.gastosStore.categoriasActivas();
    const normales: CategoriaGasto[] = [];
    const otros: CategoriaGasto[] = [];
    for (const c of activas) {
      if (c.nombre.trim().toLowerCase() === 'otros') {
        otros.push(c);
      } else {
        normales.push(c);
      }
    }
    const ordenadas = [...normales, ...otros];
    if (!g) return ordenadas;
    const orig = this.gastosStore.mapaCategorias().get(g.categoriaId);
    if (orig && orig.archivada) {
      return [...ordenadas, orig];
    }
    return ordenadas;
  });

  constructor() {
    effect(() => {
      const g = this.gastosStore.modalGastoEditar();
      if (g) {
        this.errorLocal.set(null);
        this.guardando.set(false);
        this.categoriaId = g.categoriaId;
        this.importeTxt = g.importe.toFixed(2).replace('.', ',');
        this.fecha = g.fecha;
        this.nota = g.nota || '';
        this.esRecurrente = Boolean(g.esRecurrente);
      }
    });

    effect(() => {
      const dlg = this.dialogEdit()?.nativeElement;
      if (!dlg) return;
      const quiereAbierto =
        Boolean(this.gastosStore.modalGastoEditar()) && !this.gastosStore.modalCategoriasAbierto();
      if (quiereAbierto && !dlg.open) {
        this.mostrarDialogoNativo(dlg);
      } else if (!quiereAbierto && dlg.open) {
        this.cerrarDialogoNativo(dlg);
      }
    });
  }

  colorSlot(slot: number): string {
    return this.prodTheme.colorDeSlot(slot, this.portfolioStore.tema() === 'oscuro');
  }

  private mostrarDialogoNativo(dlg: HTMLDialogElement): void {
    if (typeof dlg.showModal === 'function') {
      dlg.showModal();
    } else {
      dlg.setAttribute('open', '');
    }
  }

  private cerrarDialogoNativo(dlg: HTMLDialogElement): void {
    if (typeof dlg.close === 'function') {
      dlg.close();
    } else {
      dlg.removeAttribute('open');
    }
  }

  abrirEditarCategorias(): void {
    this.gastosStore.modalCategoriasAbierto.set(true);
  }

  cerrar(): void {
    this.gastosStore.modalGastoEditar.set(null);
    const dlg = this.dialogEdit()?.nativeElement;
    if (dlg?.open) {
      this.cerrarDialogoNativo(dlg);
    }
  }

  onDialogClose(): void {
    const dlg = this.dialogEdit()?.nativeElement;
    if (dlg) {
      dlg.returnValue = '';
    }
    if (!this.gastosStore.modalCategoriasAbierto()) {
      this.gastosStore.modalGastoEditar.set(null);
    }
  }

  private estaFueraDelDialogo(ev: PointerEvent, dlg: HTMLDialogElement): boolean {
    const r = dlg.getBoundingClientRect();
    return ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom;
  }

  onDialogPointerDown(ev: PointerEvent): void {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    const dlg = this.dialogEdit()?.nativeElement;
    this.dialogPressedOutside = dlg ? this.estaFueraDelDialogo(ev, dlg) : false;
  }

  onDialogPointerUp(ev: PointerEvent): void {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    const dlg = this.dialogEdit()?.nativeElement;
    if (this.dialogPressedOutside && dlg && this.estaFueraDelDialogo(ev, dlg)) {
      this.cerrar();
    }
    this.dialogPressedOutside = false;
  }

  async guardar(id: number): Promise<void> {
    if (this.guardando()) return;
    const limpio = this.importeTxt.trim().replace(/\s+/g, '').replace('€', '');
    const normalizado =
      limpio.includes(',') && limpio.includes('.')
        ? limpio.replace(/\./g, '').replace(',', '.')
        : limpio.replace(',', '.');
    const importe = Number(normalizado);
    if (!Number.isFinite(importe) || importe <= 0) {
      this.errorLocal.set('Introduce un importe válido mayor que 0.');
      return;
    }
    if (!this.categoriaId) {
      this.errorLocal.set('Selecciona una categoría.');
      return;
    }
    this.errorLocal.set(null);
    this.guardando.set(true);
    try {
      const ok = await this.gastosStore.actualizarGasto(id, {
        categoriaId: Number(this.categoriaId),
        fecha: this.fecha,
        importe,
        nota: this.nota.trim(),
        esRecurrente: this.esRecurrente,
      });
      if (ok) {
        this.cerrar();
      } else if (this.portfolioStore.errorGlobal()) {
        this.errorLocal.set(this.portfolioStore.errorGlobal());
      }
    } finally {
      this.guardando.set(false);
    }
  }
}
