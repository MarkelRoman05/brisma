import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PortfolioStoreService } from '../../services/portfolio-store.service';
import { IconComponent } from '../icon/icon.component';
import { ProGateComponent } from '../shared/pro-gate.component';
import { SectionSkeletonComponent } from '../skeleton/skeleton.component';

@Component({
  selector: 'cap-copias-subtab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, IconComponent, ProGateComponent, SectionSkeletonComponent],
  template: `
    <div class="dos-columnas bloque-seccion">
      <section class="panel-card">
        <h2 class="card-title">Copia de seguridad en archivo JSON</h2>
        <p class="card-sub">
          Tus datos están respaldados en nuestra base de datos, pero puedes descargar o restaurar un archivo
          JSON completo en cualquier momento.
        </p>
        <div class="header-btns copias-acciones">
          <a
            href="/api/copia/descargar"
            download
            class="btn-primario"
            (click)="store.notificarInfo('Descargando copia de seguridad (.json)…')"
          >
            Descargar cartera (.json)
          </a>
          <label class="btn-secundario">
            Restaurar desde archivo (.json)
            <input
              type="file"
              accept=".json"
              class="copias-file-input"
              (change)="onSubirCopiaJson($event)"
            />
          </label>
        </div>
      </section>

      <section class="panel-card">
        <h2 class="card-title">Exportar informe web interactivo (.html)</h2>
        <p class="card-sub">
          Genera un único archivo HTML autónomo que funciona sin conexión para guardar o compartir.
        </p>
        <cap-pro-gate
          feature="exportar_web"
          titulo="Informe web interactivo offline (.html)"
          descripcion="Exporta un panel autónomo con o sin importes en euros para compartir o archivar."
          [ocultarPreview]="true"
          [compacto]="true"
          class="copias-gate"
        >
          <label class="check-row">
            <input
              type="checkbox"
              [ngModel]="ocultarImportesWeb()"
              (ngModelChange)="ocultarImportesWeb.set(!!$event)"
            />
            <span
              >Modo discreto: ocultar todos los importes en euros (mostrar solo porcentajes y
              evolución base 100)</span
            >
          </label>
          <div class="copias-export-cta">
            <a
              [href]="'/api/exportar-web?ocultar=' + (ocultarImportesWeb() ? '1' : '0')"
              download
              class="btn-secundario"
              (click)="store.notificarInfo('Generando informe web interactivo (.html)…')"
            >
              Descargar página web interactiva (.html)
            </a>
          </div>
        </cap-pro-gate>
      </section>
    </div>

    <section class="panel-card bloque-seccion">
      <div class="card-header">
        <div>
          <h2 class="card-title">Puntos de restauración automáticos en nuestra base de datos</h2>
          <p class="card-sub">
            Brisma guarda una copia instantánea antes de cualquier importación, vaciado o
            restauración.
          </p>
        </div>
      </div>

      @if (store.cargandoCopias() && !store.copias().length) {
        <cap-section-skeleton
          variant="table"
          [minHeight]="180"
          label="Cargando copias de seguridad…"
        />
      } @else {
        <div
          class="tabla-scroll"
          tabindex="0"
          role="region"
          aria-label="Puntos de restauración automáticos"
        >
          <table class="tabla-datos">
            <thead>
              <tr>
                <th>Fecha y hora</th>
                <th>Motivo</th>
                <th class="num">Productos</th>
                <th class="num">Movimientos</th>
                <th class="num">Acción</th>
              </tr>
            </thead>
            <tbody>
              @for (cp of store.copias(); track cp.archivo; let idx = $index) {
                <tr>
                  <td class="mono">{{ cp.fecha }}</td>
                  <td>{{ cp.motivo }}</td>
                  <td class="num mono">{{ cp.productos }}</td>
                  <td class="num mono">{{ cp.movimientos }}</td>
                  <td class="num">
                    @if (!store.esPro() && idx >= 2) {
                      <a
                        [routerLink]="['/planes']"
                        [queryParams]="{ feature: 'copias_historial' }"
                        class="plan-badge plan-badge--pro"
                      >
                        Pro
                      </a>
                    } @else {
                      <button
                        type="button"
                        class="btn-tabla"
                        (click)="confirmarRecuperarCopia(cp.archivo, cp.fecha)"
                      >
                        Restaurar esta versión
                      </button>
                    }
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="5" class="vacio-celda">
                    Aún no se han generado copias automáticas de cambios previos.
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </section>

    <section class="panel-card bloque-seccion copias-danger-zone" aria-label="Zona de peligro">
      <div class="copias-danger-copy">
        <h2 class="card-title">Zona de peligro</h2>
        <p class="card-sub">
          Vacía todos los productos, movimientos y saldos de tu cartera. Antes de hacerlo se crea
          automáticamente un punto de restauración por si necesitas deshacerlo.
        </p>
      </div>
      <button
        type="button"
        class="btn-peligro-outline btn-sm"
        (click)="confirmarVaciarCartera()"
      >
        <cap-icon name="trash" [size]="14" />
        <span>Vaciar cartera</span>
      </button>
    </section>
  `,
})
export class CopiasSubtabComponent {
  readonly store = inject(PortfolioStoreService);
  readonly ocultarImportesWeb = signal<boolean>(false);

  async onSubirCopiaJson(ev: Event): Promise<void> {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const texto = await file.text();
      const json = JSON.parse(texto);
      await this.store.subirCopia(json);
    } catch {
      this.store.notificarError('El archivo seleccionado no es un JSON válido.');
    } finally {
      input.value = '';
    }
  }

  confirmarRecuperarCopia(archivo: string, fecha: string): void {
    this.store.pedirConfirmacion({
      titulo: 'Restaurar copia de seguridad',
      mensaje: `¿Seguro que quieres restaurar la cartera al estado del ${fecha}? Se guardará una copia de seguridad de tu cartera actual antes de restaurar.`,
      textoConfirmar: 'Restaurar versión',
      peligro: false,
      accion: async () => {
        await this.store.recuperarCopia(archivo);
      },
    });
  }

  confirmarVaciarCartera(): void {
    this.store.pedirConfirmacion({
      titulo: 'Vaciar toda la cartera',
      mensaje:
        '¿Estás seguro de que quieres vaciar todos los productos, movimientos y saldos? Se creará automáticamente una copia de seguridad en nuestra base de datos por si deseas deshacerlo.',
      textoConfirmar: 'Sí, vaciar cartera',
      peligro: true,
      accion: async () => {
        await this.store.reiniciarCartera();
      },
    });
  }
}
