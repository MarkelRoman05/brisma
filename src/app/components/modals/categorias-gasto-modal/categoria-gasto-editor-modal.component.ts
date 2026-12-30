import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  CategoriaGasto,
  ICONOS_GASTO,
  ICONOS_GASTO_LABELS,
  IconoGasto,
  SLOTS_GASTO,
} from '../../../models/gastos.model';
import { AuthService } from '../../../services/auth.service';
import { FormatService, PALETA_NOMBRES } from '../../../services/format.service';
import { GastosStoreService } from '../../../services/gastos-store.service';
import { PortfolioStoreService } from '../../../services/portfolio-store.service';
import { ProductThemeService } from '../../../services/product-theme.service';
import { IconComponent } from '../../icon/icon.component';

@Component({
  selector: 'cap-categoria-gasto-editor-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, IconComponent],
  template: `
    @if (abierto()) {
      <div class="modal-backdrop gcat-editor-backdrop" (click)="cerrarModal()">
        <div
          class="modal-card pm-modal gcat-editor-modal"
          (click)="$event.stopPropagation()"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-cat-editor-titulo"
        >
          <div class="modal-header pm-header">
            <div class="modal-title-group">
              <span class="modal-kicker">Categoría de gasto</span>
              <h3 id="modal-cat-editor-titulo">
                {{ categoria() ? 'Editar categoría' : 'Nueva categoría' }}
              </h3>
            </div>
            <button
              type="button"
              class="btn-cerrar"
              (click)="cerrarModal()"
              aria-label="Cerrar editor"
            >
              <cap-icon name="close" [size]="16" />
            </button>
          </div>

          <form (ngSubmit)="guardar()" class="pm-body gcat-editor-body" id="gcat-editor-form">
            <div class="gcat-editor-preview-row">
              <span
                class="gcat-preview gcat-preview--lg themed-product"
                [style.--p-accent]="colorSlot(slot)"
              >
                <cap-icon [name]="icono" [size]="16" />
                <span>{{ nombre.trim() || 'Vista previa' }}</span>
              </span>
              @if (auth.esPro() && presupuestoPreview() !== null) {
                <small class="gcat-preview-meta">
                  Presupuesto <span class="valor-privado">{{ fmt.eur(presupuestoPreview(), 0) }}/mes</span>
                </small>
              }
            </div>

            <div class="gcat-form-grid">
              <div class="campo">
                <label for="gcat-ed-nombre">Nombre</label>
                <input
                  id="gcat-ed-nombre"
                  type="text"
                  maxlength="40"
                  [(ngModel)]="nombre"
                  name="nombre"
                  placeholder="Ej. Mascotas, Gimnasio, Viajes"
                  required
                />
              </div>

              <div class="campo">
                <label for="gcat-ed-presupuesto">
                  Presupuesto mensual
                  @if (!auth.esPro()) {
                    <span class="plan-badge plan-badge--pro gcat-pro-inline">PRO</span>
                  }
                </label>
                @if (auth.esPro()) {
                  <div class="input-eur-wrap">
                    <input
                      id="gcat-ed-presupuesto"
                      type="text"
                      inputmode="decimal"
                      [(ngModel)]="presupuestoTxt"
                      name="presupuesto"
                      placeholder="Opcional"
                    />
                    <span class="input-eur-symbol" aria-hidden="true">€</span>
                  </div>
                } @else {
                  <a
                    [routerLink]="['/planes']"
                    [queryParams]="{ feature: 'gastos_pro' }"
                    class="gcat-pro-link"
                    (click)="cerrarTodo()"
                  >
                    <cap-icon name="lock" [size]="13" />
                    <span>Disponible en Brisma Pro</span>
                  </a>
                }
              </div>
            </div>

            <div class="campo">
              <div class="gcat-field-head">
                <span class="gcat-field-label">Color</span>
                <span class="gcat-field-meta">
                  <strong>{{ nombreSlot(slot) }}</strong>
                  · {{ slotsDisponibles() }} {{ slotsDisponibles() === 1 ? 'disponible' : 'disponibles' }}
                </span>
              </div>
              <div class="gcat-slots-grid" role="group" aria-label="Color de la categoría">
                @for (s of slots; track s) {
                  <button
                    type="button"
                    class="gcat-slot-btn themed-product"
                    [style.--p-accent]="colorSlot(s)"
                    [class.on]="slot === s"
                    [class.is-used]="slotBloqueado(s)"
                    [disabled]="slotBloqueado(s)"
                    [attr.aria-label]="ariaLabelSlot(s)"
                    [attr.aria-pressed]="slot === s"
                    [title]="tituloSlot(s)"
                    (click)="seleccionarSlot(s)"
                  >
                    <span class="gcat-slot-dot" [style.background]="colorSlot(s)"></span>
                  </button>
                }
              </div>
            </div>

            <div class="campo">
              <div class="gcat-field-head">
                <span class="gcat-field-label">Icono</span>
                <span class="gcat-field-meta">
                  <strong>{{ etiquetaIcono(icono) }}</strong>
                  · {{ iconosDisponibles() }} {{ iconosDisponibles() === 1 ? 'disponible' : 'disponibles' }}
                </span>
              </div>
              <div class="gcat-iconos-grid" role="group" aria-label="Icono de la categoría">
                @for (ic of iconos; track ic) {
                  <button
                    type="button"
                    class="gcat-ico-btn themed-product"
                    [style.--p-accent]="colorSlot(slot)"
                    [class.on]="icono === ic"
                    [class.is-used]="iconoBloqueado(ic)"
                    [disabled]="iconoBloqueado(ic)"
                    [attr.aria-label]="ariaLabelIcono(ic)"
                    [attr.aria-pressed]="icono === ic"
                    [title]="tituloIcono(ic)"
                    (click)="seleccionarIcono(ic)"
                  >
                    <cap-icon [name]="ic" [size]="17" />
                  </button>
                }
              </div>
            </div>

            @if (errorLocal()) {
              <p class="gastos-error-inline" role="alert">{{ errorLocal() }}</p>
            }
          </form>

          <div class="modal-footer pm-footer gcat-editor-footer">
            <button type="button" class="btn-fantasma" (click)="cerrarModal()" [disabled]="guardando()">
              Cancelar
            </button>
            <button
              type="submit"
              form="gcat-editor-form"
              class="btn-primario"
              [disabled]="guardando()"
            >
              @if (guardando()) {
                <cap-icon name="spinner" [size]="14" [spin]="true" />
                <span>Guardando…</span>
              } @else {
                <span>{{ categoria() ? 'Guardar cambios' : 'Crear categoría' }}</span>
              }
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class CategoriaGastoEditorModalComponent {
  readonly gastosStore = inject(GastosStoreService);
  readonly auth = inject(AuthService);
  readonly fmt = inject(FormatService);
  private readonly portfolioStore = inject(PortfolioStoreService);
  private readonly prodTheme = inject(ProductThemeService);

  readonly abierto = input.required<boolean>();
  readonly categoria = input<CategoriaGasto | null>(null);
  readonly cerrar = output<void>();
  readonly guardado = output<void>();

  readonly slots = SLOTS_GASTO;
  readonly iconos = ICONOS_GASTO;

  readonly guardando = signal(false);
  readonly errorLocal = signal<string | null>(null);

  nombre = '';
  slot = 1;
  icono: IconoGasto = 'tag';
  presupuestoTxt = '';

  readonly slotsUsadosPor = computed<Map<number, string>>(() => {
    const editId = this.categoria()?.id ?? null;
    const mapa = new Map<number, string>();
    for (const c of this.gastosStore.categoriasActivas()) {
      if (editId !== null && c.id === editId) continue;
      if (!mapa.has(c.slot)) {
        mapa.set(c.slot, c.nombre);
      }
    }
    return mapa;
  });

  readonly iconosUsadosPor = computed<Map<IconoGasto, string>>(() => {
    const editId = this.categoria()?.id ?? null;
    const mapa = new Map<IconoGasto, string>();
    for (const c of this.gastosStore.categoriasActivas()) {
      if (editId !== null && c.id === editId) continue;
      if (!mapa.has(c.icono)) {
        mapa.set(c.icono, c.nombre);
      }
    }
    return mapa;
  });

  readonly todosSlotsUsados = computed(() => this.slotsUsadosPor().size >= this.slots.length);
  readonly todosIconosUsados = computed(() => this.iconosUsadosPor().size >= this.iconos.length);

  readonly slotsDisponibles = computed(() =>
    Math.max(0, this.slots.length - this.slotsUsadosPor().size)
  );
  readonly iconosDisponibles = computed(() =>
    Math.max(0, this.iconos.length - this.iconosUsadosPor().size)
  );

  constructor() {
    effect(() => {
      const open = this.abierto();
      const cat = this.categoria();
      if (!open) return;
      this.errorLocal.set(null);
      if (cat) {
        this.nombre = cat.nombre;
        this.slot = cat.slot;
        this.icono = cat.icono;
        this.presupuestoTxt =
          cat.presupuestoMensual !== null && cat.presupuestoMensual !== undefined
            ? String(cat.presupuestoMensual).replace('.', ',')
            : '';
      } else {
        this.nombre = '';
        this.presupuestoTxt = '';
        const usadosS = this.slotsUsadosPor();
        this.slot = this.slots.find((s) => !usadosS.has(s)) ?? 1;
        const usadosI = this.iconosUsadosPor();
        this.icono = this.iconos.find((ic) => !usadosI.has(ic)) ?? 'tag';
      }
    });
  }

  colorSlot(slot: number): string {
    return this.prodTheme.colorDeSlot(slot, this.portfolioStore.tema() === 'oscuro');
  }

  nombreSlot(slot: number): string {
    return PALETA_NOMBRES[slot] || `Color ${slot}`;
  }

  etiquetaIcono(ic: IconoGasto): string {
    return ICONOS_GASTO_LABELS[ic] || ic;
  }

  slotBloqueado(s: number): boolean {
    if (this.todosSlotsUsados()) return false;
    return this.slotsUsadosPor().has(s);
  }

  iconoBloqueado(ic: IconoGasto): boolean {
    if (this.todosIconosUsados()) return false;
    return this.iconosUsadosPor().has(ic);
  }

  tituloSlot(s: number): string {
    const dueño = this.slotsUsadosPor().get(s);
    if (dueño && !this.todosSlotsUsados()) {
      return `${this.nombreSlot(s)} — En uso por «${dueño}»`;
    }
    return this.nombreSlot(s);
  }

  ariaLabelSlot(s: number): string {
    return this.tituloSlot(s);
  }

  tituloIcono(ic: IconoGasto): string {
    const dueño = this.iconosUsadosPor().get(ic);
    if (dueño && !this.todosIconosUsados()) {
      return `${this.etiquetaIcono(ic)} — En uso por «${dueño}»`;
    }
    return this.etiquetaIcono(ic);
  }

  ariaLabelIcono(ic: IconoGasto): string {
    return this.tituloIcono(ic);
  }

  seleccionarSlot(s: number): void {
    if (this.slotBloqueado(s)) return;
    this.slot = s;
  }

  seleccionarIcono(ic: IconoGasto): void {
    if (this.iconoBloqueado(ic)) return;
    this.icono = ic;
  }

  presupuestoPreview(): number | null {
    const p = this.parsearPresupuesto();
    return p.ok ? p.valor : null;
  }

  cerrarModal(): void {
    if (this.guardando()) return;
    this.cerrar.emit();
  }

  cerrarTodo(): void {
    this.cerrar.emit();
    this.gastosStore.modalCategoriasAbierto.set(false);
  }

  private parsearPresupuesto(): { ok: boolean; valor: number | null } {
    if (!this.auth.esPro()) return { ok: true, valor: null };
    const t = this.presupuestoTxt.trim().replace(/\s+/g, '').replace('€', '');
    if (!t) return { ok: true, valor: null };
    const norm =
      t.includes(',') && t.includes('.') ? t.replace(/\./g, '').replace(',', '.') : t.replace(',', '.');
    const n = Number(norm);
    if (!Number.isFinite(n) || n < 0) {
      return { ok: false, valor: null };
    }
    return { ok: true, valor: n === 0 ? null : n };
  }

  async guardar(): Promise<void> {
    if (this.guardando()) return;
    const nom = this.nombre.trim();
    if (!nom) {
      this.errorLocal.set('Ponle un nombre a la categoría.');
      return;
    }
    if (this.slotBloqueado(this.slot)) {
      this.errorLocal.set('Ese color ya está en uso por otra categoría activa.');
      return;
    }
    if (this.iconoBloqueado(this.icono)) {
      this.errorLocal.set('Ese icono ya está en uso por otra categoría activa.');
      return;
    }
    const pRes = this.parsearPresupuesto();
    if (!pRes.ok) {
      this.errorLocal.set('El presupuesto mensual debe ser un número válido.');
      return;
    }

    this.errorLocal.set(null);
    this.guardando.set(true);
    try {
      const payload: {
        nombre: string;
        slot: number;
        icono: IconoGasto;
        presupuestoMensual?: number | null;
      } = {
        nombre: nom,
        slot: this.slot,
        icono: this.icono,
      };
      if (this.auth.esPro()) {
        payload.presupuestoMensual = pRes.valor;
      }

      const catEdit = this.categoria();
      const ok = catEdit
        ? await this.gastosStore.actualizarCategoria(catEdit.id, payload)
        : await this.gastosStore.crearCategoria(payload);
      if (ok) {
        this.guardado.emit();
      } else if (this.portfolioStore.errorGlobal()) {
        this.errorLocal.set(this.portfolioStore.errorGlobal());
      }
    } finally {
      this.guardando.set(false);
    }
  }
}
