import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CategoriaGasto } from '../../../models/gastos.model';
import { AuthService } from '../../../services/auth.service';
import { FormatService } from '../../../services/format.service';
import { GastosStoreService } from '../../../services/gastos-store.service';
import { PortfolioStoreService } from '../../../services/portfolio-store.service';
import { ProductThemeService } from '../../../services/product-theme.service';
import { IconComponent } from '../../icon/icon.component';
import { CategoriaGastoEditorModalComponent } from './categoria-gasto-editor-modal.component';

@Component({
  selector: 'cap-categorias-gasto-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, IconComponent, CategoriaGastoEditorModalComponent],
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
            <!-- LISTA DE CATEGORÍAS ACTIVAS -->
            <div class="gcat-list-section">
              <div class="gcat-list-head">
                <div class="gcat-list-head-text">
                  <strong>Activas ({{ categoriasActivasOrdenadas().length }})</strong>
                  <small class="gcat-list-hint">Arrastra o usa las flechas para ordenar</small>
                </div>
                <button type="button" class="btn-primario btn-sm" (click)="abrirCreacion()">
                  <cap-icon name="plus" [size]="14" />
                  <span>Nueva categoría</span>
                </button>
              </div>

              <div class="gcat-list" #listaActivas>
                @for (cat of categoriasActivasOrdenadas(); track cat.id; let idx = $index; let last = $last) {
                  <div
                    class="gcat-item themed-product"
                    [style.--p-accent]="colorSlot(cat.slot)"
                    [attr.data-gcat-id]="cat.id"
                    [class.is-dragging]="arrastrandoId() === cat.id"
                  >
                    <button
                      type="button"
                      class="gcat-drag-handle"
                      [attr.aria-label]="'Reordenar ' + cat.nombre + ' (arrastra o usa flechas arriba y abajo)'"
                      title="Arrastra para reordenar"
                      (pointerdown)="iniciarArrastre($event, cat.id)"
                      (pointermove)="moverArrastre($event)"
                      (pointerup)="finalizarArrastre($event)"
                      (pointercancel)="cancelarArrastre($event)"
                      (keydown)="onHandleKeydown($event, idx)"
                    >
                      <cap-icon name="grip-vertical" [size]="15" />
                    </button>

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
                      <div class="gcat-order-btns">
                        <button
                          type="button"
                          class="btn-icono gcat-order-btn"
                          [disabled]="idx === 0 || guardando()"
                          [attr.aria-label]="'Subir ' + cat.nombre"
                          title="Subir"
                          (click)="moverCategoria(idx, -1)"
                        >
                          <cap-icon name="chevron-up" [size]="14" />
                        </button>
                        <button
                          type="button"
                          class="btn-icono gcat-order-btn"
                          [disabled]="last || guardando()"
                          [attr.aria-label]="'Bajar ' + cat.nombre"
                          title="Bajar"
                          (click)="moverCategoria(idx, 1)"
                        >
                          <cap-icon name="chevron-down" [size]="14" />
                        </button>
                      </div>
                      <button
                        type="button"
                        class="btn-icono"
                        [attr.aria-label]="'Editar ' + cat.nombre"
                        title="Editar"
                        (click)="abrirEdicion(cat)"
                      >
                        <cap-icon name="edit" [size]="14" />
                      </button>
                      <button
                        type="button"
                        class="btn-fantasma btn-sm"
                        [disabled]="guardando()"
                        (click)="toggleArchivar(cat)"
                      >
                        Archivar
                      </button>
                      <button
                        type="button"
                        class="btn-icono gcat-btn-del"
                        [attr.aria-label]="'Eliminar ' + cat.nombre"
                        title="Eliminar"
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
                  <cap-icon [name]="mostrarArchivadas() ? 'chevron-up' : 'chevron-down'" [size]="14" />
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
                            [disabled]="guardando()"
                            (click)="toggleArchivar(cat)"
                          >
                            Restaurar
                          </button>
                          <button
                            type="button"
                            class="btn-icono gcat-btn-del"
                            [attr.aria-label]="'Eliminar ' + cat.nombre"
                            title="Eliminar"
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

      <cap-categoria-gasto-editor-modal
        [abierto]="editorAbierto()"
        [categoria]="categoriaEnEdicion()"
        (cerrar)="cerrarEditor()"
        (guardado)="cerrarEditor()"
      />
    }
  `,
})
export class CategoriasGastoModalComponent {
  readonly gastosStore = inject(GastosStoreService);
  readonly auth = inject(AuthService);
  readonly fmt = inject(FormatService);
  private readonly portfolioStore = inject(PortfolioStoreService);
  private readonly prodTheme = inject(ProductThemeService);

  readonly editorAbierto = signal(false);
  readonly categoriaEnEdicion = signal<CategoriaGasto | null>(null);
  readonly eliminandoCatId = signal<number | null>(null);
  readonly guardando = signal(false);
  readonly mostrarArchivadas = signal(false);

  // Estado de reordenación drag-and-drop con Pointer Events
  readonly arrastrandoId = signal<number | null>(null);
  readonly ordenVisualIds = signal<number[] | null>(null);
  private ordenInicialArrastre: number[] = [];
  private activePointerId: number | null = null;
  private dragListEl: HTMLElement | null = null;

  readonly categoriasActivasOrdenadas = computed<CategoriaGasto[]>(() => {
    const activas = this.gastosStore.categoriasActivas();
    const ordenIds = this.ordenVisualIds();
    if (!ordenIds) return activas;
    const porId = new Map<number, CategoriaGasto>();
    for (const c of activas) {
      porId.set(c.id, c);
    }
    const resultado: CategoriaGasto[] = [];
    for (const id of ordenIds) {
      const cat = porId.get(id);
      if (cat) {
        resultado.push(cat);
        porId.delete(id);
      }
    }
    for (const rest of porId.values()) {
      resultado.push(rest);
    }
    return resultado;
  });

  readonly destinosReasignar = computed<CategoriaGasto[]>(() => {
    const idDel = this.eliminandoCatId();
    return this.gastosStore.categoriasActivas().filter((c) => c.id !== idDel);
  });

  reasignarAId: number | null = null;

  constructor() {
    effect(() => {
      if (this.gastosStore.modalCategoriasAbierto()) {
        this.editorAbierto.set(false);
        this.categoriaEnEdicion.set(null);
        this.eliminandoCatId.set(null);
        this.limpiarEstadoArrastre();
      }
    });
  }

  colorSlot(slot: number): string {
    return this.prodTheme.colorDeSlot(slot, this.portfolioStore.tema() === 'oscuro');
  }

  cerrarSiAbierto(): void {
    if (!this.gastosStore.modalCategoriasAbierto()) return;
    if (this.editorAbierto()) {
      this.cerrarEditor();
      return;
    }
    this.cerrar();
  }

  cerrar(): void {
    this.limpiarEstadoArrastre();
    this.editorAbierto.set(false);
    this.categoriaEnEdicion.set(null);
    this.gastosStore.modalCategoriasAbierto.set(false);
  }

  abrirCreacion(): void {
    this.eliminandoCatId.set(null);
    this.categoriaEnEdicion.set(null);
    this.editorAbierto.set(true);
  }

  abrirEdicion(cat: CategoriaGasto): void {
    this.eliminandoCatId.set(null);
    this.categoriaEnEdicion.set(cat);
    this.editorAbierto.set(true);
  }

  cerrarEditor(): void {
    this.editorAbierto.set(false);
    this.categoriaEnEdicion.set(null);
  }

  iniciarArrastre(ev: PointerEvent, catId: number): void {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    if (this.gastosStore.categoriasActivas().length < 2) return;
    const handle = ev.currentTarget as HTMLElement | null;
    if (!handle) return;
    const listEl = handle.closest('.gcat-list') as HTMLElement | null;
    if (!listEl) return;

    ev.preventDefault();
    this.eliminandoCatId.set(null);
    this.activePointerId = ev.pointerId;
    this.dragListEl = listEl;
    const idsActuales = this.gastosStore.categoriasActivas().map((c) => c.id);
    this.ordenInicialArrastre = [...idsActuales];
    this.ordenVisualIds.set([...idsActuales]);
    this.arrastrandoId.set(catId);
    try {
      handle.setPointerCapture(ev.pointerId);
    } catch {
      // Ignorar si el navegador no soporta captura en este puntero
    }
  }

  moverArrastre(ev: PointerEvent): void {
    if (this.activePointerId !== ev.pointerId) return;
    const draggedId = this.arrastrandoId();
    const listEl = this.dragListEl;
    const ordenActual = this.ordenVisualIds();
    if (draggedId === null || !listEl || !ordenActual) return;

    const filas = Array.from(listEl.querySelectorAll<HTMLElement>('[data-gcat-id]'));
    if (!filas.length) return;

    let idxDestino = ordenActual.length - 1;
    for (let i = 0; i < filas.length; i++) {
      const rect = filas[i].getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      if (ev.clientY < midY) {
        idxDestino = i;
        break;
      }
    }

    const idxActual = ordenActual.indexOf(draggedId);
    if (idxActual === -1 || idxActual === idxDestino) return;

    const siguiente = [...ordenActual];
    siguiente.splice(idxActual, 1);
    siguiente.splice(idxDestino, 0, draggedId);
    this.ordenVisualIds.set(siguiente);
  }

  async finalizarArrastre(ev: PointerEvent): Promise<void> {
    if (this.activePointerId !== ev.pointerId) return;
    const handle = ev.currentTarget as HTMLElement | null;
    if (handle) {
      try {
        handle.releasePointerCapture(ev.pointerId);
      } catch {
        // Ignorar
      }
    }
    const nuevoOrden = this.ordenVisualIds();
    const inicial = this.ordenInicialArrastre;
    this.limpiarEstadoArrastre();

    if (
      nuevoOrden &&
      nuevoOrden.length === inicial.length &&
      nuevoOrden.some((id, idx) => id !== inicial[idx])
    ) {
      await this.gastosStore.reordenarCategorias(nuevoOrden);
    }
  }

  cancelarArrastre(ev: PointerEvent): void {
    if (this.activePointerId !== ev.pointerId) return;
    const handle = ev.currentTarget as HTMLElement | null;
    if (handle) {
      try {
        handle.releasePointerCapture(ev.pointerId);
      } catch {
        // Ignorar
      }
    }
    this.limpiarEstadoArrastre();
  }

  private limpiarEstadoArrastre(): void {
    this.activePointerId = null;
    this.dragListEl = null;
    this.arrastrandoId.set(null);
    this.ordenVisualIds.set(null);
    this.ordenInicialArrastre = [];
  }

  onHandleKeydown(ev: KeyboardEvent, idx: number): void {
    if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      void this.moverCategoria(idx, -1);
    } else if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      void this.moverCategoria(idx, 1);
    }
  }

  async moverCategoria(idx: number, delta: -1 | 1): Promise<void> {
    const lista = this.gastosStore.categoriasActivas();
    const destino = idx + delta;
    if (destino < 0 || destino >= lista.length) return;
    const ids = lista.map((c) => c.id);
    const [item] = ids.splice(idx, 1);
    ids.splice(destino, 0, item);
    await this.gastosStore.reordenarCategorias(ids);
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
        if (this.categoriaEnEdicion()?.id === cat.id) {
          this.cerrarEditor();
        }
      }
    } finally {
      this.guardando.set(false);
    }
  }
}
