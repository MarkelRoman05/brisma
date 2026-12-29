import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { RespuestaGastosMes } from '../../../models/gastos.model';
import { AuthService } from '../../../services/auth.service';
import { GastosStoreService } from '../../../services/gastos-store.service';
import { GastoModalComponent } from './gasto-modal.component';

function respuestaDemo(): RespuestaGastosMes {
  return {
    ok: true,
    mes: '2026-12',
    mesesDisponibles: ['2026-12'],
    mesesOcultos: 0,
    categorias: [
      {
        id: 1,
        nombre: 'Otros',
        slot: 12,
        icono: 'tag',
        presupuestoMensual: null,
        orden: 0,
        archivada: false,
        numGastos: 0,
      },
      {
        id: 2,
        nombre: 'Suscripciones',
        slot: 4,
        icono: 'tv',
        presupuestoMensual: null,
        orden: 1,
        archivada: false,
        numGastos: 1,
      },
      {
        id: 3,
        nombre: 'Antigua',
        slot: 7,
        icono: 'receipt',
        presupuestoMensual: null,
        orden: 2,
        archivada: true,
        numGastos: 1,
      },
    ],
    gastos: [],
    resumen: {
      mes: '2026-12',
      total: 0,
      totalAnterior: 0,
      variacionAbs: 0,
      variacionPct: null,
      totalFijos: 0,
      totalVariables: 0,
      pctFijos: 0,
      numGastos: 0,
      mediaDiaria: 0,
      recurrentesMesAnterior: 0,
      porCategoria: [],
    },
    evolucionMensual: [],
    evolucionTeaser: null,
    mediaReal3m: { media: null, mesesUsados: 0, meses: [] },
    bloqueadoPro: false,
  };
}

describe('GastoModalComponent', () => {
  let httpMock: HttpTestingController;
  let gastosStore: GastosStoreService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GastoModalComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    httpMock = TestBed.inject(HttpTestingController);
    const auth = TestBed.inject(AuthService);
    auth.autenticado.set(true);
    auth.modoAuth.set('nube');
    gastosStore = TestBed.inject(GastosStoreService);
    gastosStore.categorias.set(respuestaDemo().categorias);
    gastosStore.mesActivo.set('2026-12');
  });

  afterEach(() => {
    gastosStore.modalGastoEditar.set(null);
    gastosStore.modalCategoriasAbierto.set(false);
    httpMock.verify();
  });

  it('usa píldoras de categoría sin select, muestra categoría archivada y checkbox estilizado', async () => {
    const fixture = TestBed.createComponent(GastoModalComponent);
    gastosStore.modalGastoEditar.set({
      id: 10,
      categoriaId: 3,
      fecha: '2026-12-24',
      importe: 5.49,
      nota: 'Google One',
      esRecurrente: true,
    });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const dialog = el.querySelector('dialog.gastos-add-dialog') as HTMLDialogElement | null;
    expect(dialog).toBeTruthy();
    expect(dialog!.hasAttribute('open')).toBe(true);
    expect(dialog!.querySelector('select')).toBeNull();

    const pills = Array.from(dialog!.querySelectorAll('.gastos-cat-pill'));
    expect(pills.length).toBe(3);
    // "Otros" va después de las categorías normales y la archivada al final
    expect(pills[0].textContent?.trim()).toBe('Suscripciones');
    expect(pills[1].textContent?.trim()).toBe('Otros');
    expect(pills[2].textContent?.trim()).toContain('Antigua (archivada)');
    expect(pills[2].classList.contains('gastos-cat-pill--arch')).toBe(true);
    expect(pills[2].getAttribute('aria-checked')).toBe('true');

    const checkbox = dialog!.querySelector('#ed-gasto-fijo') as HTMLInputElement | null;
    expect(checkbox).toBeTruthy();
    expect(checkbox!.classList.contains('gastos-checkbox')).toBe(true);
    expect(checkbox!.checked).toBe(true);
  });

  it('permite editar con píldoras, enviar PUT y coordinar Editar categorías sin perder cambios', async () => {
    const fixture = TestBed.createComponent(GastoModalComponent);
    const comp = fixture.componentInstance;
    gastosStore.modalGastoEditar.set({
      id: 10,
      categoriaId: 2,
      fecha: '2026-12-24',
      importe: 5.49,
      nota: 'Google One',
      esRecurrente: false,
    });
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const dialog = el.querySelector('dialog.gastos-add-dialog') as HTMLDialogElement;

    comp.importeTxt = '9,99';
    comp.nota = 'Google One 2TB';
    comp.esRecurrente = true;

    // Abrir Editar categorías oculta temporalmente el dialog y al volver conserva el importe
    const editCatsBtn = dialog.querySelector('.gastos-edit-cats-btn') as HTMLButtonElement;
    editCatsBtn.click();
    fixture.detectChanges();
    expect(gastosStore.modalCategoriasAbierto()).toBe(true);
    expect(dialog.hasAttribute('open')).toBe(false);

    gastosStore.modalCategoriasAbierto.set(false);
    fixture.detectChanges();
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(comp.importeTxt).toBe('9,99');

    // Cambiar categoría pulsando la píldora de Otros
    const pills = Array.from(dialog.querySelectorAll('.gastos-cat-pill')) as HTMLButtonElement[];
    pills[1].click();
    fixture.detectChanges();
    expect(comp.categoriaId).toBe(1);

    const promesa = comp.guardar(10);
    const req = httpMock.expectOne('/api/gastos/10');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.categoriaId).toBe(1);
    expect(req.request.body.importe).toBe(9.99);
    expect(req.request.body.nota).toBe('Google One 2TB');
    expect(req.request.body.esRecurrente).toBe(true);
    req.flush(respuestaDemo());
    await promesa;
    fixture.detectChanges();

    expect(gastosStore.modalGastoEditar()).toBeNull();
    expect(dialog.hasAttribute('open')).toBe(false);
  });
});
