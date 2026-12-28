import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { ProGateComponent } from './pro-gate.component';

@Component({
  imports: [ProGateComponent],
  template: `
    <cap-pro-gate
      titulo="Test Pro Gate"
      teaser="2 oportunidades detectadas"
      feature="fiscalidad_pro"
      [ocultarPreview]="true"
    >
      <div class="contenido-protegido">Secreto Pro</div>
    </cap-pro-gate>
  `,
})
class HostComponent {}

describe('ProGateComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
  });

  it('muestra overlay, teaser y enlace a /planes cuando el usuario es Gratis', () => {
    const auth = TestBed.inject(AuthService);
    auth.establecerSesion(
      {
        id: 1,
        email: 'free@ejemplo.com',
        nombre: 'Free',
        suscripcion: {
          plan: 'free',
          estado: 'expired',
          proveedor: 'poc',
          esPro: false,
          enTrial: false,
          diasTrialRestantes: 0,
          esFundador: false,
          trialFin: null,
          periodoInicio: null,
          periodoFin: null,
          cancelarAlFinal: false,
        },
      },
      true,
      'nube',
    );
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.contenido-protegido')).toBeNull();
    expect(el.textContent).toContain('Test Pro Gate');
    expect(el.textContent).toContain('2 oportunidades detectadas');
    const link = el.querySelector('a.pro-gate-cta') as HTMLAnchorElement | null;
    expect(link).not.toBeNull();
    expect(link?.getAttribute('href')).toContain('/planes');
    expect(link?.getAttribute('href')).toContain('feature=fiscalidad_pro');
  });

  it('renderiza el contenido proyectado cuando el usuario es Pro', () => {
    const auth = TestBed.inject(AuthService);
    auth.establecerSesion(
      {
        id: 2,
        email: 'pro@ejemplo.com',
        nombre: 'Pro',
        suscripcion: {
          plan: 'founding',
          estado: 'active',
          proveedor: 'poc',
          esPro: true,
          enTrial: false,
          diasTrialRestantes: 0,
          esFundador: true,
          trialFin: null,
          periodoInicio: null,
          periodoFin: null,
          cancelarAlFinal: false,
        },
      },
      true,
      'nube',
    );
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.contenido-protegido')?.textContent).toContain('Secreto Pro');
    expect(el.querySelector('.pro-gate-overlay')).toBeNull();
  });
});
