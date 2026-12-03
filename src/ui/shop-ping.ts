export const SHOP_PING_KEYS = 'Alt+Enter Control+Enter';

export function mountShopPing(
  root: HTMLElement,
  selector: string,
  ping: (button: HTMLButtonElement) => void
) {
  const control = (event: Event) =>
    event.target instanceof Element ? event.target.closest<HTMLButtonElement>(selector) : null;
  const modified = (event: MouseEvent | KeyboardEvent) =>
    (event.altKey || event.ctrlKey) && !event.metaKey && !event.shiftKey;
  const intercept = (event: Event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  let contextPing: HTMLButtonElement | null = null;
  let firstClickPing: HTMLButtonElement | null = null;

  root.addEventListener(
    'pointerdown',
    () => {
      contextPing = null;
    },
    true
  );
  root.addEventListener(
    'contextmenu',
    (event) => {
      const button = control(event);
      if (!button || !modified(event)) return;
      intercept(event);
      // macOS translates Ctrl+primary into a context menu. WebKit also emits a click.
      if (event.ctrlKey && event.button === 0) {
        firstClickPing = contextPing = button;
        ping(button);
      }
    },
    true
  );
  root.addEventListener(
    'click',
    (event) => {
      const button = control(event);
      const alreadyPinged = event.detail > 0 && button === contextPing;
      const pingClick = modified(event) || alreadyPinged;
      const repeatedPing = event.detail > 1 && button === firstClickPing;
      if (event.detail <= 1) firstClickPing = pingClick ? button : null;
      if (!button || !pingClick) return;
      intercept(event);
      if (!alreadyPinged && !repeatedPing) ping(button);
    },
    true
  );
  root.addEventListener(
    'dblclick',
    (event) => {
      const button = control(event);
      if (button && (modified(event) || button === firstClickPing)) intercept(event);
    },
    true
  );
  root.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Enter' || event.isComposing || !modified(event)) return;
      const button = control(event);
      if (!button) return;
      intercept(event);
      if (!event.repeat) ping(button);
    },
    true
  );
}
