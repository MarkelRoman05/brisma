import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CategoriaGasto } from '../../../models/gastos.model';
import { GastosStoreService } from '../../../services/gastos-store.service';
import { PortfolioStoreService } from '../../../services/portfolio-store.service';
import { IconComponent } from '../../icon/icon.component';

@Component({
  selector: 'cap-gasto-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, IconComponent],
  host: {
    '(document:keydown.escape)': 'cerrarSiAbierto()',
  },
  template: `
    @if (gastosStore.modalGastoEditar(); as g) {
      <div class="modal-backdrop" (click)="cerrar()">
        <div
          class="modal-card modal-sm"
          (click)="$event.stopPropagation()"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-gasto-titulo"
        >
          <div class="modal-header">
            <div>
              <span class="modal-kicker">Mis gastos</span>
              <h3 id="modal-gasto-titulo">Editar gasto</h3>
            </div>
            <button type="button" class="btn-cerrar" (click)="cerrar()" aria-label="Cerrar">
              <cap-icon name="close" [size]="16" />
            </button>
          </div>

          <form (ngSubmit)="guardar(g.id)" class="modal-body">
            <div class="campo">
              <label for="ed-gasto-cat">Categoría</label>
              <select
                id="ed-gasto-cat"
                [(ngModel)]="categoriaId"
                name="categoriaId"
                required
              >
                @for (cat of categoriasDisponibles(); track cat.id) {
                  <option [ngValue]="cat.id">
                    {{ cat.nombre }}{{ cat.archivada ? ' (archivada)' : '' }}
                  </option>
                }
              </select>
            </div>

            <div class="gastos-modal-row">
              <div class="campo">
                <label for="ed-gasto-imp">Importe (€)</label>
                <input
                  id="ed-gasto-imp"
                  type="text"
                  inputmode="decimal"
                  [(ngModel)]="importeTxt"
                  name="importe"
                  placeholder="0,00"
                  required
                />
              </div>

              <div class="campo">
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

            <div class="campo">
              <label for="ed-gasto-nota">Nota (opcional)</label>
              <input
                id="ed-gasto-nota"
                type="text"
                maxlength="160"
                [(ngModel)]="nota"
                name="nota"
                placeholder="Ej. Compra semanal, factura luz…"
              />
            </div>

            <label class="check-row" style="margin-bottom: 0.75rem">
              <input type="checkbox" [(ngModel)]="esRecurrente" name="esRecurrente" />
              <span>Gasto fijo / recurrente (se puede traer al siguiente mes)</span>
            </label>

            @if (errorLocal()) {
              <p class="gastos-error-inline" role="alert">{{ errorLocal() }}</p>
            }

            <div class="modal-footer">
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
          </form>
        </div>
      </div>
    }
  `,
})
export class GastoModalComponent {
  readonly gastosStore = inject(GastosStoreService);
  private readonly portfolioStore = inject(PortfolioStoreService);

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
    if (!g) return activas;
    const orig = this.gastosStore.mapaCategorias().get(g.categoriaId);
    if (orig && orig.archivada) {
      return [...activas, orig];
    }
    return activas;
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
  }

  cerrarSiAbierto(): void {
    if (this.gastosStore.modalGastoEditar()) {
      this.cerrar();
    }
  }

  cerrar(): void {
    this.gastosStore.modalGastoEditar.set(null);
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
