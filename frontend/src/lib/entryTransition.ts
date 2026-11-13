let activeEntryTransition: ViewTransition | undefined;
let entrySequence = 0;
let cancelEntryWait: (() => void) | undefined;

/** Project card-to-page morph. Route adapters own the synchronous commit. */
export function transitionEntry(from: string, to: string, update: () => void, commit: (update: () => void) => void) {
  cancelEntryWait?.();
  activeEntryTransition?.skipTransition();
  activeEntryTransition = undefined;
  const sequence = ++entrySequence;
  const clear = () => {
    if (typeof document === 'undefined' || sequence !== entrySequence) return;
    document.querySelectorAll('[data-entry-transition]').forEach(node => node.removeAttribute('data-entry-transition'));
    delete document.documentElement.dataset.entryNavigation;
    activeEntryTransition = undefined;
  };
  const list = /^\/app\/projects\/(\d+)\/?$/;
  const detail = /^\/app\/projects\/(\d+)\/entries\/(\d+)\/?$/;
  const opening = list.exec(from), destination = detail.exec(to);
  const closing = detail.exec(from), parent = list.exec(to);
  const entry = opening && destination && opening[1] === destination[1] ? destination[2] : closing && parent && closing[1] === parent[1] ? closing[2] : undefined;
  if (!entry || typeof document === 'undefined' || !document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { clear(); update(); return; }
  const mark = () => {
    document.querySelectorAll('[data-entry-transition]').forEach(node => node.removeAttribute('data-entry-transition'));
    const target = Array.from(document.querySelectorAll<HTMLElement>(`[id="entry-${entry}"]`))
      .findLast(node => node.getClientRects().length > 0 && getComputedStyle(node).visibility !== 'hidden');
    target?.setAttribute('data-entry-transition', 'true');
    return target;
  };
  const source = mark();
  document.documentElement.dataset.entryNavigation = 'true';
  try {
    const transition = document.startViewTransition(async () => {
      if (sequence !== entrySequence) return;
      commit(update);
      // Expo may mount the destination after the navigation commit. Never snapshot the page shell.
      const ready = () => {
        if (sequence !== entrySequence) return true;
        const target = mark();
        return Boolean(target && target !== source);
      };
      if (!ready()) await new Promise<void>(resolve => {
        const finish = () => {
          observer.disconnect(); clearTimeout(timer);
          if (cancelEntryWait === finish) cancelEntryWait = undefined;
          resolve();
        };
        const observer = new MutationObserver(() => { if (ready()) finish(); });
        const timer = setTimeout(finish, 1800);
        cancelEntryWait = finish;
        observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'aria-hidden'] });
      });
    });
    activeEntryTransition = transition;
    void transition.ready?.catch(() => {});
    void transition.finished.then(clear, clear);
  } catch {
    clear(); update();
  }
}
