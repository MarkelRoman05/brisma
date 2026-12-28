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
        <rect width="32" height="32" rx="6" fill="#1e1e20" stroke="#3c3c42" stroke-width="1" />
        <path
          d="M 16.84 11.76 A 6 6 0 1 0 16.84 20.24"
          stroke="#f2f1ec"
          stroke-width="2.8"
          stroke-linecap="round"
        />
        <path d="M 20.4 20.4 V 15.2" stroke="#96abc4" stroke-width="2.5" stroke-linecap="round" />
        <path d="M 24.8 20.4 V 10.6" stroke="#cfa968" stroke-width="2.5" stroke-linecap="round" />
      } @else {
        <rect
          width="32"
          height="32"
          rx="6"
          fill="currentColor"
          opacity="0.1"
          stroke="currentColor"
          stroke-opacity="0.22"
          stroke-width="1"
        />
        <path
          d="M 16.84 11.76 A 6 6 0 1 0 16.84 20.24"
          stroke="currentColor"
          stroke-width="2.8"
          stroke-linecap="round"
        />
        <path
          d="M 20.4 20.4 V 15.2"
          stroke="currentColor"
          stroke-width="2.5"
          stroke-linecap="round"
          opacity="0.72"
        />
        <path
          d="M 24.8 20.4 V 10.6"
          stroke="var(--gold, #e0b163)"
          stroke-width="2.5"
          stroke-linecap="round"
        />
      }
    </svg>
  `,
})
export class LogoComponent {
  size = input<number>(32);
  variant = input<'auto' | 'dark'>('auto');
}
