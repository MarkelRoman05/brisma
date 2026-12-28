import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CategoriaGasto, ICONOS_GASTO, IconoGasto } from '../../../models/gastos.model';
import { AuthService } from '../../../services/auth.service';
import { FormatService, PALETA_NOMBRES } from '../../../services/format.service';
import { GastosStoreService } from '../../../services/gastos-store.service';
import { PortfolioStoreService } from '../../../services/portfolio-store.service';
import { ProductThemeService } from '../../../services/product-theme.service';
import { IconComponent } from '../../icon/icon.component';

@Component({
  selector: 'cap-categorias-gasto-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, IconComponent],
  host: {
    '(document:keydown.escape)': 'cerrarSiAbierto()',
  },
  template: `
    @if (gastosStore.modalCategoriasAbierto()) {
      <div class="modal-backdrop" (click)="cerrar()">
        <div
          class="modal-card modal-lg pm-modal"
          (click)="$event.stopPropagation()"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-cat-titulo"
        >
          <div class="modal-header pm-header">
            <div class="modal-title-group">
              <span class="modal-kicker">Personalización</span>
              <h3 id="modal-cat-titulo">Categorías de gasto</h3>
            </div>
            <button type="button" class="btn-cerrar" (click)="cerrar()" aria-label="Cerrar">
              <cap-icon name="close" [size]="16" />
            </button>
          </div>

          <div class="pm-body">
            <!-- FORMULARIO ALTA / EDICIÓN -->
            <form (ngSubmit)="guardarCategoria()" class="gcat-form-card">
              <div class="gcat-form-head">
                <strong>{{ editandoId() ? 'Editar categoría' : 'Nueva categoría' }}</strong>
                @if (editandoId()) {
                  <button type="button" class="btn-fantasma btn-sm" (click)="resetFormulario()">
                    Cancelar edición
                  </button>
                }
              </div>

              <div class="gcat-form-grid">
                <div class="campo">
                  <label for="gcat-nombre">Nombre</label>
                  <input
                    id="gcat-nombre"
                    type="text"
                    maxlength="40"
                    [(ngModel)]="nombre"
                    name="nombre"
                    placeholder="Ej. Mascotas, Gimnasio, Viajes"
                    required
                  />
                </div>

                <div class="campo">
                  <label for="gcat-presupuesto">
                    Presupuesto mensual (€)
                    @if (!auth.esPro()) {
                      <span class="plan-badge plan-badge--pro gcat-pro-inline">PRO</span>
                    }
                  </label>
                  @if (auth.esPro()) {
                    <input
                      id="gcat-presupuesto"
                      type="text"
                      inputmode="decimal"
                      [(ngModel)]="presupuestoTxt"
                      name="presupuesto"
                      placeholder="Opcional"
                    />
                  } @else {
                    <a
                      [routerLink]="['/planes']"
                      [queryParams]="{ feature: 'gastos_pro' }"
                      class="gcat-pro-link"
                      (click)="cerrar()"
                    >
                      <cap-icon name="lock" [size]="13" />
                      <span>Disponible en Capitalia Pro</span>
                    </a>
                  }
                </div>
              </div>

              <div class="campo">
                <span class="gcat-field-label">Color</span>
                <div class="gcat-slots-grid" role="group" aria-label="Color de la categoría">
                  @for (s of slots; track s) {
                    <button
                      type="button"
                      class="gcat-slot-btn themed-product"
                      [style.--p-accent]="colorSlot(s)"
                      [class.on]="slot === s"
                      [attr.aria-label]="nombreSlot(s)"
                      [attr.aria-pressed]="slot === s"
                      [title]="nombreSlot(s)"
                      (click)="slot = s"
                    >
                      <span class="gcat-slot-dot" [style.background]="colorSlot(s)"></span>
                    </button>
                  }
                </div>
              </div>

              <div class="campo">
                <span class="gcat-field-label">Icono</span>
                <div class="gcat-iconos-grid" role="group" aria-label="Icono de la categoría">
                  @for (ic of iconos; track ic) {
                    <button
                      type="button"
                      class="gcat-ico-btn themed-product"
                      [style.--p-accent]="colorSlot(slot)"
                      [class.on]="icono === ic"
                      [attr.aria-label]="'Icono ' + ic"
                      [attr.aria-pressed]="icono === ic"
                      (click)="icono = ic"
                    >
                      <cap-icon [name]="ic" [size]="16" />
                    </button>
                  }
                </div>
              </div>

              @if (errorLocal()) {
                <p class="gastos-error-inline" role="alert">{{ errorLocal() }}</p>
              }

              <div class="gcat-form-actions">
                <span
                  class="gcat-preview themed-product"
                  [style.--p-accent]="colorSlot(slot)"
                >
                  <cap-icon [name]="icono" [size]="14" />
                  <span>{{ nombre.trim() || 'Vista previa' }}</span>
                </span>
                <button type="submit" class="btn-primario btn-sm" [disabled]="guardando()">
                  @if (guardando()) {
                    <cap-icon name="spinner" [size]="14" [spin]="true" />
                    <span>Guardando…</span>
                  } @else {
                    <span>{{ editandoId() ? 'Guardar cambios' : 'Crear categoría' }}</span>
                  }
                </button>
              </div>
            </form>

            <!-- LISTA DE CATEGORÍAS ACTIVAS -->
            <div class="gcat-list-section">
              <div class="gcat-list-head">
                <strong>Activas ({{ gastosStore.categoriasActivas().length }})</strong>
              </div>

              <div class="gcat-list">
                @for (cat of gastosStore.categoriasActivas(); track cat.id) {
                  <div class="gcat-item themed-product" [style.--p-accent]="colorSlot(cat.slot)">
                    <span class="gcat-item-ico">
                      <cap-icon [name]="cat.icono" [size]="15" />
                    </span>
                    <div class="gcat-item-info">
                      <strong>{{ cat.nombre }}</strong>
                      <small>
                        {{ cat.numGastos }} {{ cat.numGastos === 1 ? 'gasto' : 'gastos' }}
                        @if (auth.esPro() && cat.presupuestoMensual !== null) {
                          · Presupuesto
                          <span class="valor-privado">{{ fmt.eur(cat.presupuestoMensual, 0) }}/mes</span>
                        }
                      </small>
                    </div>
                    <div class="gcat-item-actions">
                      <button
                        type="button"
                        class="btn-icono"
                        [attr.aria-label]="'Editar ' + cat.nombre"
                        (click)="cargarEdicion(cat)"
                      >
                        <cap-icon name="edit" [size]="14" />
                      </button>
                      <button
                        type="button"
                        class="btn-fantasma btn-sm"
                        (click)="toggleArchivar(cat)"
                      >
                        Archivar
                      </button>
                      <button
                        type="button"
                        class="btn-icono gcat-btn-del"
                        [attr.aria-label]="'Eliminar ' + cat.nombre"
                        (click)="iniciarEliminacion(cat)"
                      >
                        <cap-icon name="trash" [size]="14" />
                      </button>
                    </div>
                  </div>

                  @if (eliminandoCatId() === cat.id) {
                    <div class="gcat-del-panel" role="region" [attr.aria-label]="'Confirmar borrado de ' + cat.nombre">
                      @if (cat.numGastos > 0) {
                        <p>
                          Esta categoría tiene <strong>{{ cat.numGastos }}</strong>
                          {{ cat.numGastos === 1 ? 'gasto' : 'gastos' }}. Elige otra categoría para
                          reasignarlos antes de borrarla:
                        </p>
                        <div class="gcat-del-row">
                          <select
                            [(ngModel)]="reasignarAId"
                            [name]="'reasignar-' + cat.id"
                            aria-label="Categoría de destino"
                          >
                            @for (dest of destinosReasignar(); track dest.id) {
                              <option [ngValue]="dest.id">{{ dest.nombre }}</option>
                            }
                          </select>
                          <button
                            type="button"
                            class="btn-peligro btn-sm"
                            [disabled]="!reasignarAId || guardando()"
                            (click)="confirmarEliminacion(cat)"
                          >
                            Reasignar y borrar
                          </button>
                          <button
                            type="button"
                            class="btn-fantasma btn-sm"
                            (click)="eliminandoCatId.set(null)"
                          >
                            Cancelar
                          </button>
                        </div>
                      } @else {
                        <div class="gcat-del-row">
                          <span>¿Eliminar «{{ cat.nombre }}»?</span>
                          <button
                            type="button"
                            class="btn-peligro btn-sm"
                            [disabled]="guardando()"
                            (click)="confirmarEliminacion(cat)"
                          >
                            Eliminar
                          </button>
                          <button
                            type="button"
                            class="btn-fantasma btn-sm"
                            (click)="eliminandoCatId.set(null)"
                          >
                            Cancelar
                          </button>
                        </div>
                      }
                    </div>
                  }
                }
              </div>
            </div>

            <!-- ARCHIVADAS -->
            @if (gastosStore.categoriasArchivadas().length > 0) {
              <div class="gcat-list-section">
                <button
                  type="button"
                  class="gcat-arch-toggle"
                  [attr.aria-expanded]="mostrarArchivadas()"
                  (click)="mostrarArchivadas.update((v) => !v)"
                >
                  <span>Archivadas ({{ gastosStore.categoriasArchivadas().length }})</span>
                  <cap-icon name="chevron-down" [size]="14" />
                </button>
                @if (mostrarArchivadas()) {
                  <div class="gcat-list">
                    @for (cat of gastosStore.categoriasArchivadas(); track cat.id) {
                      <div class="gcat-item gcat-item--arch themed-product" [style.--p-accent]="colorSlot(cat.slot)">
                        <span class="gcat-item-ico">
                          <cap-icon [name]="cat.icono" [size]="15" />
                        </span>
                        <div class="gcat-item-info">
                          <strong>{{ cat.nombre }}</strong>
                          <small>{{ cat.numGastos }} {{ cat.numGastos === 1 ? 'gasto' : 'gastos' }}</small>
                        </div>
                        <div class="gcat-item-actions">
                          <button
                            type="button"
                            class="btn-secundario btn-sm"
                            (click)="toggleArchivar(cat)"
                          >
                            Restaurar
                          </button>
                          <button
                            type="button"
                            class="btn-icono gcat-btn-del"
                            [attr.aria-label]="'Eliminar ' + cat.nombre"
                            (click)="iniciarEliminacion(cat)"
                          >
                            <cap-icon name="trash" [size]="14" />
                          </button>
                        </div>
                      </div>

                      @if (eliminandoCatId() === cat.id) {
                        <div class="gcat-del-panel">
                          @if (cat.numGastos > 0) {
                            <p>
                              Reasigna los <strong>{{ cat.numGastos }}</strong> gastos antes de
                              borrar «{{ cat.nombre }}»:
                            </p>
                            <div class="gcat-del-row">
                              <select [(ngModel)]="reasignarAId" [name]="'reasignar-arch-' + cat.id">
                                @for (dest of destinosReasignar(); track dest.id) {
                                  <option [ngValue]="dest.id">{{ dest.nombre }}</option>
                                }
                              </select>
                              <button
                                type="button"
                                class="btn-peligro btn-sm"
                                [disabled]="!reasignarAId || guardando()"
                                (click)="confirmarEliminacion(cat)"
                              >
                                Reasignar y borrar
                              </button>
                              <button
                                type="button"
                                class="btn-fantasma btn-sm"
                                (click)="eliminandoCatId.set(null)"
                              >
                                Cancelar
                              </button>
                            </div>
                          } @else {
                            <div class="gcat-del-row">
                              <span>¿Eliminar «{{ cat.nombre }}»?</span>
                              <button
                                type="button"
                                class="btn-peligro btn-sm"
                                (click)="confirmarEliminacion(cat)"
                              >
                                Eliminar
                              </button>
                              <button
                                type="button"
                                class="btn-fantasma btn-sm"
                                (click)="eliminandoCatId.set(null)"
                              >
                                Cancelar
                              </button>
                            </div>
                          }
                        </div>
                      }
                    }
                  </div>
                }
              </div>
            }
          </div>

          <div class="modal-footer pm-footer">
            <button type="button" class="btn-secundario" (click)="cerrar()">Listo</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class CategoriasGastoModalComponent {
  readonly gastosStore = inject(GastosStoreService);
  readonly auth = inject(AuthService);
  readonly fmt = inject(FormatService);
  private readonly portfolioStore = inject(PortfolioStoreService);
  private readonly prodTheme = inject(ProductThemeService);

  readonly slots = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  readonly iconos = ICONOS_GASTO;

  readonly editandoId = signal<number | null>(null);
  readonly eliminandoCatId = signal<number | null>(null);
  readonly guardando = signal(false);
  readonly errorLocal = signal<string | null>(null);
  readonly mostrarArchivadas = signal(false);

  nombre = '';
  slot = 1;
  icono: IconoGasto = 'tag';
  presupuestoTxt = '';
  reasignarAId: number | null = null;

  readonly destinosReasignar = computed<CategoriaGasto[]>(() => {
    const idDel = this.eliminandoCatId();
    return this.gastosStore.categoriasActivas().filter((c) => c.id !== idDel);
  });

  constructor() {
    effect(() => {
      if (this.gastosStore.modalCategoriasAbierto()) {
        this.resetFormulario();
        this.eliminandoCatId.set(null);
      }
    });
  }

  colorSlot(slot: number): string {
    return this.prodTheme.colorDeSlot(slot, this.portfolioStore.tema() === 'oscuro');
  }

  nombreSlot(slot: number): string {
    return PALETA_NOMBRES[slot] || `Color ${slot}`;
  }

  cerrarSiAbierto(): void {
    if (this.gastosStore.modalCategoriasAbierto()) {
      this.cerrar();
    }
  }

  cerrar(): void {
    this.gastosStore.modalCategoriasAbierto.set(false);
  }

  resetFormulario(): void {
    this.editandoId.set(null);
    this.nombre = '';
    this.slot = ((this.gastosStore.categoriasActivas().length) % 12) + 1;
    this.icono = 'tag';
    this.presupuestoTxt = '';
    this.errorLocal.set(null);
  }

  cargarEdicion(cat: CategoriaGasto): void {
    this.eliminandoCatId.set(null);
    this.editandoId.set(cat.id);
    this.nombre = cat.nombre;
    this.slot = cat.slot;
    this.icono = cat.icono;
    this.presupuestoTxt =
      cat.presupuestoMensual !== null && cat.presupuestoMensual !== undefined
        ? String(cat.presupuestoMensual).replace('.', ',')
        : '';
    this.errorLocal.set(null);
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

  async guardarCategoria(): Promise<void> {
    if (this.guardando()) return;
    const nom = this.nombre.trim();
    if (!nom) {
      this.errorLocal.set('Ponle un nombre a la categoría.');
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

      const idEdit = this.editandoId();
      const ok = idEdit
        ? await this.gastosStore.actualizarCategoria(idEdit, payload)
        : await this.gastosStore.crearCategoria(payload);
      if (ok) {
        this.resetFormulario();
      } else if (this.portfolioStore.errorGlobal()) {
        this.errorLocal.set(this.portfolioStore.errorGlobal());
      }
    } finally {
      this.guardando.set(false);
    }
  }

  async toggleArchivar(cat: CategoriaGasto): Promise<void> {
    if (this.guardando()) return;
    this.eliminandoCatId.set(null);
    this.guardando.set(true);
    try {
      await this.gastosStore.actualizarCategoria(cat.id, { archivada: !cat.archivada });
    } finally {
      this.guardando.set(false);
    }
  }

  iniciarEliminacion(cat: CategoriaGasto): void {
    this.eliminandoCatId.set(cat.id);
    const destinos = this.gastosStore.categoriasActivas().filter((c) => c.id !== cat.id);
    this.reasignarAId = destinos.length ? destinos[0].id : null;
  }

  async confirmarEliminacion(cat: CategoriaGasto): Promise<void> {
    if (this.guardando()) return;
    this.guardando.set(true);
    try {
      const ok = await this.gastosStore.eliminarCategoria(
        cat.id,
        cat.numGastos > 0 ? this.reasignarAId : null
      );
      if (ok) {
        this.eliminandoCatId.set(null);
        if (this.editandoId() === cat.id) {
          this.resetFormulario();
        }
      }
    } finally {
      this.guardando.set(false);
    }
  }
}
