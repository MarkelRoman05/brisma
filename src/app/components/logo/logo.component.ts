import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'cap-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    `
      :host {
        display: inline-flex;
        flex: none;
        line-height: 0;
      }
      svg {
        display: block;
      }
    `,
  ],
  template: `
    <svg
      [attr.width]="size()"
      [attr.height]="size()"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
    >
      @if (variant() === 'dark') {
        <rect
          x="0.5"
          y="0.5"
          width="31"
          height="31"
          rx="7"
          fill="#1b1b1d"
          stroke="#36363b"
          stroke-width="1"
        />
        <!-- Spine monolith (alabaster) -->
        <polygon points="8,7 13.6,7 13.6,25 8,25" fill="#f2f1ec" />
        <!-- Upper prism facet (brushed steel) -->
        <polygon points="15.4,7 22.8,7 25,11.2 21.8,15.2 15.4,15.2" fill="#8fa4bd" />
        <!-- Lower refracted facet (sovereign brass) -->
        <polygon points="15.4,16.9 23.2,16.9 25.6,20.8 22.6,25 15.4,25" fill="#cfa968" />
      } @else {
        <rect
          x="0.5"
          y="0.5"
          width="31"
          height="31"
          rx="7"
          fill="currentColor"
          fill-opacity="0.08"
          stroke="currentColor"
          stroke-opacity="0.2"
          stroke-width="1"
        />
        <!-- Spine monolith -->
        <polygon points="8,7 13.6,7 13.6,25 8,25" fill="currentColor" />
        <!-- Upper prism facet -->
        <polygon
          points="15.4,7 22.8,7 25,11.2 21.8,15.2 15.4,15.2"
          fill="currentColor"
          fill-opacity="0.55"
        />
        <!-- Lower refracted facet -->
        <polygon points="15.4,16.9 23.2,16.9 25.6,20.8 22.6,25 15.4,25" fill="var(--gold, #cfa968)" />
      }
    </svg>
  `,
})
export class LogoComponent {
  size = input<number>(32);
  variant = input<'auto' | 'dark'>('auto');
}
