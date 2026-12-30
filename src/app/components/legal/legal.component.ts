import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink, RouterLinkActive } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { LogoComponent } from '../logo/logo.component';
import { IconComponent } from '../icon/icon.component';

type SeccionLegal = 'terminos' | 'privacidad' | 'aviso-legal' | 'cookies';

const SECCIONES_VALIDAS: ReadonlySet<string> = new Set<SeccionLegal>([
  'terminos',
  'privacidad',
  'aviso-legal',
  'cookies',
]);

@Component({
  selector: 'cap-legal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, LogoComponent, IconComponent],
  template: `
    <div class="legal-page">
      <header class="legal-header">
        <div class="legal-header-inner">
          <a [routerLink]="enlaceInicio()" class="legal-brand">
            <cap-logo [size]="28" variant="dark" />
            <span class="legal-brand-name">Brisma</span>
          </a>

          <a [routerLink]="enlaceVolver()" class="btn-secundario btn-sm legal-back-btn">
            <cap-icon name="chevron-left" [size]="14" />
            <span>{{ auth.autenticado() ? 'Volver a mi cartera' : 'Volver al registro' }}</span>
          </a>
        </div>
      </header>

      <main class="legal-main">
        <div class="legal-hero">
          <span class="legal-kicker">Documentación legal</span>
          <h1 class="legal-title">{{ tituloActivo() }}</h1>
          <p class="legal-updated">Última actualización: 30 de diciembre de 2026</p>
        </div>

        <nav class="legal-tabs" aria-label="Secciones legales">
          <a
            routerLink="/legal/terminos"
            routerLinkActive="is-active"
            class="legal-tab"
            [class.is-active]="seccion() === 'terminos'"
          >
            Términos y condiciones
          </a>
          <a
            routerLink="/legal/privacidad"
            routerLinkActive="is-active"
            class="legal-tab"
            [class.is-active]="seccion() === 'privacidad'"
          >
            Privacidad (RGPD)
          </a>
          <a
            routerLink="/legal/aviso-legal"
            routerLinkActive="is-active"
            class="legal-tab"
            [class.is-active]="seccion() === 'aviso-legal'"
          >
            Aviso legal
          </a>
          <a
            routerLink="/legal/cookies"
            routerLinkActive="is-active"
            class="legal-tab"
            [class.is-active]="seccion() === 'cookies'"
          >
            Cookies
          </a>
        </nav>

        <article class="legal-card">
          @switch (seccion()) {
            @case ('terminos') {
              <section class="legal-section">
                <h2>1. Objeto y aceptación</h2>
                <p>
                  Los presentes Términos y Condiciones regulan el acceso y uso de
                  <strong>Brisma</strong>, una aplicación web orientada al seguimiento, análisis
                  patrimonial, control de gastos y simulación fiscal informativa. Al crear una
                  cuenta o utilizar el servicio, aceptas íntegramente estas condiciones.
                </p>
              </section>

              <section class="legal-section">
                <h2>2. Carácter informativo (no asesoramiento financiero ni fiscal)</h2>
                <p>
                  Brisma es una herramienta de software de análisis personal.
                  <strong>En ningún caso constituye asesoramiento financiero, de inversión, jurídico
                  ni fiscal personalizado</strong>, ni supone una recomendación de compra, venta o
                  mantenimiento de ningún producto financiero.
                </p>
                <p>
                  Los cálculos fiscales (incluyendo estimaciones de IRPF en Territorio Común y
                  regímenes forales del País Vasco y Navarra) tienen carácter meramente orientativo.
                  El usuario es el único responsable de verificar sus datos y cumplir sus
                  obligaciones ante la administración tributaria correspondiente.
                </p>
              </section>

              <section class="legal-section">
                <h2>3. Cuenta de usuario y seguridad</h2>
                <p>
                  Para utilizar Brisma debes facilitar una dirección de correo electrónico válida y
                  una contraseña de al menos 8 caracteres. Puedes identificarte mediante tu nombre o
                  un alias.
                </p>
                <ul>
                  <li>
                    Eres responsable de mantener la confidencialidad de tus credenciales y de toda
                    actividad realizada desde tu cuenta.
                  </li>
                  <li>
                    Debes notificarnos de inmediato cualquier uso no autorizado o sospecha de acceso
                    indebido.
                  </li>
                  <li>
                    Está prohibido usar el servicio para fines ilícitos, intentar vulnerar su
                    seguridad o realizar ingeniería inversa no autorizada.
                  </li>
                </ul>
              </section>

              <section class="legal-section">
                <h2>4. Planes, prueba gratuita y suscripciones</h2>
                <p>
                  Al registrarse, las cuentas nuevas pueden disfrutar de un periodo de prueba
                  gratuita del plan Pro de 14 días sin necesidad de introducir tarjeta bancaria.
                  Transcurrido dicho periodo, la cuenta pasará al plan gratuito salvo contratación
                  expresa de un plan de pago.
                </p>
                <p>
                  Las condiciones económicas, límites y prestaciones de cada plan están disponibles
                  en la sección de planes de la aplicación. Si se activa la facturación periódica,
                  el usuario podrá cancelar en cualquier momento antes del inicio del siguiente
                  ciclo de renovación.
                </p>
              </section>

              <section class="legal-section">
                <h2>5. Disponibilidad y exactitud de los datos de mercado</h2>
                <p>
                  Brisma puede mostrar cotizaciones, rentabilidades o exposiciones obtenidas de
                  proveedores externos (como Morningstar, Yahoo Finance, CoinGecko u otras fuentes
                  públicas). Aunque procuramos mantener la máxima exactitud y disponibilidad, no
                  garantizamos la ausencia total de retrasos, interrupciones o discrepancias en los
                  datos de terceros.
                </p>
              </section>

              <section class="legal-section">
                <h2>6. Propiedad intelectual y datos del usuario</h2>
                <p>
                  El código fuente, diseño, marca, logotipos y estructura de Brisma pertenecen a su
                  titular. Los datos patrimoniales, movimientos y registros introducidos por el
                  usuario siguen siendo de su exclusiva propiedad.
                </p>
              </section>

              <section class="legal-section">
                <h2>7. Limitación de responsabilidad</h2>
                <p>
                  En la medida permitida por la legislación vigente, Brisma no será responsable de
                  pérdidas económicas, decisiones de inversión, errores en declaraciones fiscales ni
                  daños indirectos derivados del uso o imposibilidad de uso del servicio.
                </p>
              </section>

              <section class="legal-section">
                <h2>8. Modificaciones y ley aplicable</h2>
                <p>
                  Podemos actualizar estos Términos y Condiciones para reflejar mejoras del
                  servicio o cambios legales. Cuando se produzcan cambios relevantes, lo
                  notificaremos dentro de la aplicación o por correo electrónico. Estos términos se
                  rigen por la legislación española y europea aplicable.
                </p>
              </section>
            }

            @case ('privacidad') {
              <section class="legal-section">
                <h2>1. Responsable del tratamiento</h2>
                <ul>
                  <li><strong>Titular:</strong> {{ titularLegal.nombre }}</li>
                  <li><strong>NIF/CIF:</strong> {{ titularLegal.identificacion }}</li>
                  <li><strong>Domicilio:</strong> {{ titularLegal.domicilio }}</li>
                  <li>
                    <strong>Correo de privacidad y derechos RGPD:</strong>
                    <a [href]="'mailto:' + titularLegal.correoPrivacidad">
                      {{ titularLegal.correoPrivacidad }}
                    </a>
                  </li>
                </ul>
              </section>

              <section class="legal-section">
                <h2>2. Qué datos personales tratamos</h2>
                <p>Aplicamos el principio de minimización de datos del RGPD:</p>
                <ul>
                  <li>
                    <strong>Datos de cuenta:</strong> nombre o alias, correo electrónico y
                    contraseña almacenada mediante hash criptográfico seguro (nunca en texto plano).
                  </li>
                  <li>
                    <strong>Datos fiscales básicos:</strong> provincia de residencia fiscal
                    (necesaria para determinar el régimen de IRPF aplicable) y, opcionalmente, los
                    parámetros que tú decidas configurar (tipo marginal o pérdidas pendientes).
                  </li>
                  <li>
                    <strong>Datos patrimoniales y de gastos:</strong> los productos, aportaciones,
                    valoraciones, categorías y movimientos que registras o importas manualmente en
                    la aplicación.
                  </li>
                  <li>
                    <strong>Datos técnicos de seguridad:</strong> dirección IP temporal para
                    prevención de abusos (rate limiting) y cookie técnica de sesión.
                  </li>
                </ul>
              </section>

              <section class="legal-section">
                <h2>3. Finalidad y base jurídica</h2>
                <ul>
                  <li>
                    <strong>Prestación del servicio y gestión de tu cuenta:</strong> ejecución de la
                    relación contractual (art. 6.1.b RGPD).
                  </li>
                  <li>
                    <strong>Seguridad, prevención de fraude y estabilidad técnica:</strong> interés
                    legítimo del responsable (art. 6.1.f RGPD).
                  </li>
                  <li>
                    <strong>Obligaciones legales o de facturación (cuando aplique):</strong>
                    cumplimiento de obligación legal (art. 6.1.c RGPD).
                  </li>
                  <li>
                    <strong>Comunicaciones informativas o comerciales (solo si las aceptas):</strong>
                    consentimiento expreso (art. 6.1.a RGPD), revocable en cualquier momento.
                  </li>
                </ul>
              </section>

              <section class="legal-section">
                <h2>4. Plazo de conservación</h2>
                <p>
                  Conservamos tus datos mientras mantengas activa tu cuenta en Brisma. Si solicitas
                  la eliminación de tu cuenta, procederemos a suprimir o anonimizar tus datos
                  personales y copias activas en un plazo máximo de 30 días, salvo aquellos que
                  deban conservarse bloqueados por obligación legal.
                </p>
              </section>

              <section class="legal-section">
                <h2>5. Destinatarios y encargados del tratamiento</h2>
                <p>
                  <strong>No vendemos ni cedemos tus datos personales a terceros con fines
                  publicitarios.</strong> Únicamente podrán acceder proveedores estrictamente
                  necesarios para operar el servicio (alojamiento en servidor/VPS, envío de correos
                  transaccionales de recuperación de contraseña y, si se habilitan planes de pago,
                  la pasarela de pago correspondiente), bajo los oportunos contratos de encargo de
                  tratamiento.
                </p>
                <p>
                  Las consultas de precios de mercado (como Yahoo Finance, Morningstar o CoinGecko)
                  se realizan únicamente con identificadores de activos (tickers o ISIN), sin
                  enviar tu identidad ni tu correo electrónico.
                </p>
              </section>

              <section class="legal-section">
                <h2>6. Tus derechos (RGPD y LOPDGDD)</h2>
                <p>
                  Puedes ejercer en cualquier momento tus derechos de <strong>acceso</strong>,
                  <strong>rectificación</strong>, <strong>supresión</strong>,
                  <strong>limitación del tratamiento</strong>, <strong>portabilidad</strong> y
                  <strong>oposición</strong> escribiendo a
                  <a [href]="'mailto:' + titularLegal.correoPrivacidad">
                    {{ titularLegal.correoPrivacidad }}</a
                  >.
                </p>
                <p>
                  También tienes derecho a presentar una reclamación ante la
                  <strong>Agencia Española de Protección de Datos (AEPD)</strong> en
                  <a href="https://www.aepd.es" target="_blank" rel="noopener noreferrer">
                    www.aepd.es
                  </a>
                  si consideras que el tratamiento no se ajusta a la normativa vigente.
                </p>
              </section>

              <section class="legal-section">
                <h2>7. Medidas de seguridad</h2>
                <p>
                  Aplicamos medidas técnicas y organizativas acordes al riesgo, incluyendo cifrado
                  en tránsito (HTTPS/TLS), almacenamiento seguro de contraseñas con hash,
                  aislamiento lógico de datos por usuario, límites de peticiones contra fuerza bruta
                  y sesiones protegidas.
                </p>
              </section>
            }

            @case ('aviso-legal') {
              <section class="legal-section">
                <h2>1. Datos identificativos</h2>
                <p>
                  En cumplimiento del artículo 10 de la Ley 34/2002, de 11 de julio, de Servicios
                  de la Sociedad de la Información y de Comercio Electrónico (LSSI-CE):
                </p>
                <ul>
                  <li><strong>Denominación del servicio:</strong> Brisma</li>
                  <li><strong>Titular:</strong> {{ titularLegal.nombre }}</li>
                  <li><strong>NIF/CIF:</strong> {{ titularLegal.identificacion }}</li>
                  <li><strong>Domicilio:</strong> {{ titularLegal.domicilio }}</li>
                  <li>
                    <strong>Contacto:</strong>
                    <a [href]="'mailto:' + titularLegal.correoContacto">
                      {{ titularLegal.correoContacto }}
                    </a>
                  </li>
                </ul>
              </section>

              <section class="legal-section">
                <h2>2. Objeto</h2>
                <p>
                  El presente sitio web ofrece una plataforma digital de seguimiento y análisis
                  personal de patrimonio, gastos y estimación fiscal. El acceso implica la
                  aceptación del presente Aviso Legal.
                </p>
              </section>

              <section class="legal-section">
                <h2>3. Propiedad intelectual e industrial</h2>
                <p>
                  Todos los contenidos propios de Brisma (interfaz, textos, logotipos, código,
                  gráficos y estructura) están protegidos por la normativa de propiedad intelectual
                  e industrial. Queda prohibida su reproducción o distribución sin autorización
                  previa.
                </p>
              </section>

              <section class="legal-section">
                <h2>4. Enlaces y servicios de terceros</h2>
                <p>
                  Brisma puede incluir referencias o enlaces a fuentes externas de información
                  financiera o fiscal. El titular no se responsabiliza del contenido, exactitud ni
                  políticas de privacidad de dichos sitios de terceros.
                </p>
              </section>

              <section class="legal-section">
                <h2>5. Legislación aplicable y jurisdicción</h2>
                <p>
                  Este Aviso Legal se rige por la legislación española. Para cualquier controversia
                  que pudiera derivarse del acceso o uso del sitio web, las partes se someterán a
                  los juzgados y tribunales competentes conforme a la normativa vigente en materia
                  de consumidores y usuarios.
                </p>
              </section>
            }

            @case ('cookies') {
              <section class="legal-section">
                <h2>1. ¿Qué son las cookies?</h2>
                <p>
                  Las cookies son pequeños archivos que se almacenan en tu navegador al visitar una
                  web y permiten recordar información necesaria para su funcionamiento (como tu
                  sesión iniciada o el tema visual elegido).
                </p>
              </section>

              <section class="legal-section">
                <h2>2. Cookies y almacenamiento que utiliza Brisma</h2>
                <p>
                  Brisma utiliza exclusivamente <strong>cookies técnicas estrictamente necesarias</strong>
                  para el funcionamiento del servicio. <strong>No utilizamos cookies publicitarias,
                  de perfilado ni de seguimiento de terceros.</strong>
                </p>
                <div class="legal-table-wrap">
                  <table class="legal-table">
                    <thead>
                      <tr>
                        <th>Nombre</th>
                        <th>Tipo</th>
                        <th>Finalidad</th>
                        <th>Duración</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>
                          <code>capitalia_sid</code> (o <code>__Host-capitalia_sid</code> bajo HTTPS)
                        </td>
                        <td>Técnica (propia)</td>
                        <td>Mantener tu sesión autenticada de forma segura.</td>
                        <td>Hasta 30 días (cookie técnica HttpOnly, SameSite=Lax)</td>
                      </tr>
                      <tr>
                        <td>Preferencias locales (<code>localStorage</code>)</td>
                        <td>Técnica (propia)</td>
                        <td>Guardar ajustes de interfaz como tema claro/oscuro o modo privacidad.</td>
                        <td>Persistente hasta borrar datos del navegador</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              <section class="legal-section">
                <h2>3. Base legal y gestión</h2>
                <p>
                  Al emplear únicamente almacenamiento técnico indispensable para prestar el
                  servicio solicitado por el usuario (exento conforme al art. 22.2 de la LSSI-CE),
                  no se requiere un banner de consentimiento publicitario. Puedes bloquear o
                  eliminar estas cookies desde la configuración de tu navegador, aunque en ese caso
                  no podrás mantener la sesión iniciada en Brisma.
                </p>
              </section>
            }
          }
        </article>
      </main>
    </div>
  `,
})
export class LegalComponent {
  private readonly route = inject(ActivatedRoute);
  readonly auth = inject(AuthService);

  readonly titularLegal = {
    nombre: 'Brisma',
    identificacion: 'Disponible previa solicitud acreditada en privacidad@brisma.es',
    domicilio: 'España (dirección fiscal disponible previa solicitud en hola@brisma.es)',
    correoPrivacidad: 'privacidad@brisma.es',
    correoContacto: 'hola@brisma.es',
  } as const;

  readonly seccion = toSignal(
    this.route.paramMap.pipe(
      map((params): SeccionLegal => {
        const raw = params.get('seccion') ?? 'terminos';
        return SECCIONES_VALIDAS.has(raw) ? (raw as SeccionLegal) : 'terminos';
      }),
    ),
    { initialValue: 'terminos' as SeccionLegal },
  );

  readonly tituloActivo = computed<string>(() => {
    switch (this.seccion()) {
      case 'privacidad':
        return 'Política de Privacidad (RGPD)';
      case 'aviso-legal':
        return 'Aviso Legal';
      case 'cookies':
        return 'Política de Cookies';
      default:
        return 'Términos y Condiciones de Uso';
    }
  });

  readonly enlaceInicio = computed<string>(() =>
    this.auth.autenticado() ? '/patrimonio' : '/login',
  );

  readonly enlaceVolver = computed<string>(() =>
    this.auth.autenticado() ? '/patrimonio' : '/registro',
  );
}
