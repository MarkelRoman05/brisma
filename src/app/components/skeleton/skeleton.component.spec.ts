import { TestBed } from '@angular/core/testing';
import {
  LoadErrorCardComponent,
  SectionSkeletonComponent,
  SkeletonComponent,
  SpinnerComponent,
  TabSkeletonComponent,
} from './skeleton.component';

describe('Skeleton and loading components', () => {
  it('SkeletonComponent aplica dimensiones y aria-hidden', async () => {
    await TestBed.configureTestingModule({ imports: [SkeletonComponent] }).compileComponents();
    const fixture = TestBed.createComponent(SkeletonComponent);
    fixture.componentRef.setInput('width', '60%');
    fixture.componentRef.setInput('height', '2rem');
    fixture.componentRef.setInput('radius', '8px');
    await fixture.whenStable();

    const host: HTMLElement = fixture.nativeElement;
    expect(host.getAttribute('aria-hidden')).toBe('true');
    expect(host.style.width).toBe('60%');
    expect(host.style.height).toBe('2rem');
    expect(host.style.borderRadius).toBe('8px');
  });

  it('SpinnerComponent usa un elemento nativo <progress> indeterminado con aria-label', async () => {
    await TestBed.configureTestingModule({ imports: [SpinnerComponent] }).compileComponents();
    const fixture = TestBed.createComponent(SpinnerComponent);
    fixture.componentRef.setInput('size', 42);
    fixture.componentRef.setInput('label', 'Cargando gráfico de evolución');
    await fixture.whenStable();

    const progress = fixture.nativeElement.querySelector('progress') as HTMLProgressElement;
    expect(progress).toBeTruthy();
    expect(progress.hasAttribute('value')).toBe(false);
    expect(progress.getAttribute('aria-label')).toBe('Cargando gráfico de evolución');
    expect(progress.style.getPropertyValue('--spinner-size')).toBe('42px');
  });

  it('TabSkeletonComponent renderiza todas las variantes con aria-busy y estado accesible', async () => {
    await TestBed.configureTestingModule({ imports: [TabSkeletonComponent] }).compileComponents();
    const fixture = TestBed.createComponent(TabSkeletonComponent);
    for (const variant of ['default', 'patrimonio', 'productos', 'planes'] as const) {
      fixture.componentRef.setInput('variant', variant);
      await fixture.whenStable();
      expect(fixture.nativeElement.getAttribute('aria-busy')).toBe('true');
      expect(fixture.nativeElement.querySelector('[role="status"]')).toBeTruthy();
      expect(fixture.nativeElement.querySelectorAll('.cap-skeleton').length).toBeGreaterThan(0);
    }
  });

  it('SectionSkeletonComponent aplica minHeight y variantes de @defer placeholder', async () => {
    await TestBed.configureTestingModule({ imports: [SectionSkeletonComponent] }).compileComponents();
    const fixture = TestBed.createComponent(SectionSkeletonComponent);
    fixture.componentRef.setInput('variant', 'split');
    fixture.componentRef.setInput('minHeight', 360);
    await fixture.whenStable();

    expect(fixture.nativeElement.style.minHeight).toBe('360px');
    expect(fixture.nativeElement.querySelector('.section-skeleton-split')).toBeTruthy();
    expect(fixture.nativeElement.querySelectorAll('progress.cap-spinner-progress').length).toBe(2);

    fixture.componentRef.setInput('variant', 'table');
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelectorAll('.tab-skeleton-row').length).toBe(5);
  });

  it('LoadErrorCardComponent muestra el error y emite reintentar al pulsar el botón', async () => {
    await TestBed.configureTestingModule({ imports: [LoadErrorCardComponent] }).compileComponents();
    const fixture = TestBed.createComponent(LoadErrorCardComponent);
    let reintentos = 0;
    fixture.componentInstance.reintentar.subscribe(() => reintentos++);
    fixture.componentRef.setInput('mensaje', 'Fallo de red');
    await fixture.whenStable();

    expect(fixture.nativeElement.getAttribute('role')).toBe('alert');
    expect(fixture.nativeElement.textContent).toContain('Fallo de red');
    (fixture.nativeElement.querySelector('button') as HTMLButtonElement).click();
    expect(reintentos).toBe(1);
  });
});
