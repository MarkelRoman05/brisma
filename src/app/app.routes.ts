import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './guards/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    title: 'Acceder · Brisma',
    canActivate: [guestGuard],
    loadComponent: () => import('./components/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'registro',
    title: 'Crear cuenta · Brisma',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./components/registro/registro.component').then((m) => m.RegistroComponent),
  },
  {
    path: 'recuperar',
    title: 'Recuperar contraseña · Brisma',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./components/recuperar/recuperar.component').then((m) => m.RecuperarComponent),
  },
  {
    path: 'restablecer',
    title: 'Restablecer contraseña · Brisma',
    loadComponent: () =>
      import('./components/restablecer/restablecer.component').then((m) => m.RestablecerComponent),
  },
  {
    path: 'legal',
    redirectTo: 'legal/terminos',
    pathMatch: 'full',
  },
  {
    path: 'legal/:seccion',
    title: 'Información legal · Brisma',
    loadComponent: () => import('./components/legal/legal.component').then((m) => m.LegalComponent),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./components/shell/shell.component').then((m) => m.ShellComponent),
    children: [
      {
        path: 'patrimonio',
        title: 'Patrimonio · Brisma',
        loadComponent: () =>
          import('./components/patrimonio-tab/patrimonio-tab.component').then(
            (m) => m.PatrimonioTabComponent,
          ),
      },
      {
        path: 'mes',
        title: 'Este mes · Brisma',
        loadComponent: () =>
          import('./components/mes-tab/mes-tab.component').then((m) => m.MesTabComponent),
      },
      {
        path: 'gastos',
        title: 'Mis gastos · Brisma',
        loadComponent: () =>
          import('./components/gastos-tab/gastos-tab.component').then((m) => m.GastosTabComponent),
      },
      {
        path: 'productos',
        title: 'Productos · Brisma',
        loadComponent: () =>
          import('./components/productos-tab/productos-tab.component').then(
            (m) => m.ProductosTabComponent,
          ),
      },
      {
        path: 'rendimiento',
        title: 'Rendimiento · Brisma',
        loadComponent: () =>
          import('./components/rendimiento-tab/rendimiento-tab.component').then(
            (m) => m.RendimientoTabComponent,
          ),
      },
      {
        path: 'fiscalidad',
        title: 'Fiscalidad y Rentas · Brisma',
        loadComponent: () =>
          import('./components/fiscalidad-tab/fiscalidad-tab.component').then(
            (m) => m.FiscalidadTabComponent,
          ),
      },
      {
        path: 'datos',
        title: 'Mis datos · Brisma',
        loadComponent: () =>
          import('./components/datos-tab/datos-tab.component').then((m) => m.DatosTabComponent),
      },
      {
        path: 'ajustes',
        title: 'Ajustes de cuenta · Brisma',
        loadComponent: () =>
          import('./components/ajustes/ajustes.component').then((m) => m.AjustesComponent),
      },
      {
        path: 'planes',
        title: 'Planes y suscripción · Brisma',
        loadComponent: () =>
          import('./components/planes/planes.component').then((m) => m.PlanesComponent),
      },
      {
        path: 'ayuda',
        redirectTo: 'patrimonio',
        pathMatch: 'full',
      },
      { path: '', pathMatch: 'full', redirectTo: 'patrimonio' },
    ],
  },
  { path: '**', redirectTo: '' },
];
