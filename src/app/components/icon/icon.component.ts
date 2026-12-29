import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type IconName =
  | 'close'
  | 'check'
  | 'plus'
  | 'minus'
  | 'spinner'
  | 'arrow-right'
  | 'chevron-left'
  | 'chevron-right'
  | 'chevron-down'
  | 'info'
  | 'alert'
  | 'sparkle'
  | 'target'
  | 'star'
  | 'lock'
  | 'crown'
  | 'shield'
  | 'home'
  | 'cart'
  | 'utensils'
  | 'car'
  | 'heart'
  | 'tv'
  | 'receipt'
  | 'tag'
  | 'repeat'
  | 'edit'
  | 'trash'
  | 'download'
  | 'search'
  | 'more-vertical'
  | 'list'
  | 'upload'
  | 'sun'
  | 'moon'
  | 'monitor';

@Component({
  selector: 'cap-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    ':host { display: inline-flex; align-items: center; justify-content: center; flex: none; line-height: 0; }',
  ],
  template: `
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      [attr.width]="size()"
      [attr.height]="size()"
      [class.girando]="spin()"
      aria-hidden="true"
    >
      @switch (name()) {
        @case ('close') {
          <path d="M18 6 6 18" />
          <path d="m6 6 12 12" />
        }
        @case ('check') {
          <path d="M20 6 9 17l-5-5" />
        }
        @case ('plus') {
          <path d="M12 5v14" />
          <path d="M5 12h14" />
        }
        @case ('minus') {
          <path d="M5 12h14" />
        }
        @case ('spinner') {
          <path d="M21 12a9 9 0 1 1-6.219-8.56" />
        }
        @case ('arrow-right') {
          <path d="M5 12h14" />
          <path d="m12 5 7 7-7 7" />
        }
        @case ('chevron-left') {
          <path d="m15 18-6-6 6-6" />
        }
        @case ('chevron-right') {
          <path d="m9 18 6-6-6-6" />
        }
        @case ('chevron-down') {
          <path d="m6 9 6 6 6-6" />
        }
        @case ('info') {
          <circle cx="12" cy="12" r="9" />
          <path d="M12 16v-4" />
          <path d="M12 8h.01" />
        }
        @case ('alert') {
          <circle cx="12" cy="12" r="9" />
          <path d="M12 8v5" />
          <path d="M12 16h.01" />
        }
        @case ('sparkle') {
          <path
            d="m12 3 1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3Z"
          />
        }
        @case ('target') {
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="4" />
        }
        @case ('star') {
          <polygon
            points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"
            fill="currentColor"
          />
        }
        @case ('lock') {
          <rect x="4" y="11" width="16" height="10" rx="2" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        }
        @case ('crown') {
          <path d="m2 18 2-11 5 4 3-6 3 6 5-4 2 11H2Z" />
          <path d="M4 21h16" />
        }
        @case ('shield') {
          <path d="M12 3 4 6v6c0 5 3.5 8.5 8 9.5 4.5-1 8-4.5 8-9.5V6l-8-3Z" />
        }
        @case ('home') {
          <path d="m3 10.5 9-7.5 9 7.5" />
          <path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5" />
        }
        @case ('cart') {
          <circle cx="9" cy="20" r="1.5" />
          <circle cx="18" cy="20" r="1.5" />
          <path d="M2 3h3l2.6 11.5a1 1 0 0 0 1 .8h9.7a1 1 0 0 0 1-.8L21 7H6" />
        }
        @case ('utensils') {
          <path d="M4 3v7a3 3 0 0 0 6 0V3" />
          <path d="M7 3v18" />
          <path d="M18 21V3a4 4 0 0 0-4 4v5a2 2 0 0 0 2 2h2" />
        }
        @case ('car') {
          <path d="M5 17h14v-5l-2-5H7l-2 5v5Z" />
          <path d="M5 17v2m14-2v2M8 14h.01M16 14h.01" />
        }
        @case ('heart') {
          <path
            d="M12 20s-7.5-4.6-9.2-9C1.5 7.5 4 4 7.5 4c2 0 3.5 1.1 4.5 2.5C13 5.1 14.5 4 16.5 4 20 4 22.5 7.5 21.2 11c-1.7 4.4-9.2 9-9.2 9Z"
          />
        }
        @case ('tv') {
          <rect x="3" y="7" width="18" height="12" rx="2" />
          <path d="m8 3 4 4 4-4" />
        }
        @case ('receipt') {
          <path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2V3Z" />
          <path d="M9 8h6M9 12h6M9 16h3" />
        }
        @case ('tag') {
          <path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z" />
          <circle cx="8" cy="8" r="1.2" fill="currentColor" />
        }
        @case ('repeat') {
          <path d="m17 2 4 4-4 4" />
          <path d="M3 11V9a4 4 0 0 1 4-4h14" />
          <path d="m7 22-4-4 4-4" />
          <path d="M21 13v2a4 4 0 0 1-4 4H3" />
        }
        @case ('edit') {
          <path d="M12 20h9" />
          <path d="m16.5 3.5 4 4L8 20l-4 1 1-4L16.5 3.5Z" />
        }
        @case ('trash') {
          <path d="M3 6h18" />
          <path d="M8 6V4h8v2" />
          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
          <path d="M10 11v6M14 11v6" />
        }
        @case ('download') {
          <path d="M12 3v12" />
          <path d="m7 10 5 5 5-5" />
          <path d="M5 21h14" />
        }
        @case ('search') {
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        }
        @case ('more-vertical') {
          <circle cx="12" cy="5" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="12" cy="19" r="1.5" fill="currentColor" stroke="none" />
        }
        @case ('list') {
          <path d="M8 6h13M8 12h13M8 18h13" />
          <path d="M3 6h.01M3 12h.01M3 18h.01" />
        }
        @case ('upload') {
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <path d="M17 8l-5-5-5 5" />
          <path d="M12 3v12" />
        }
        @case ('sun') {
          <circle cx="12" cy="12" r="4.5" />
          <path
            d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19"
          />
        }
        @case ('moon') {
          <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" />
        }
        @case ('monitor') {
          <rect x="2" y="3" width="20" height="14" rx="2" />
          <path d="M8 21h8M12 17v4" />
        }
      }
    </svg>
  `,
})
export class IconComponent {
  readonly name = input.required<IconName>();
  readonly size = input<number>(16);
  readonly spin = input<boolean>(false);
}
