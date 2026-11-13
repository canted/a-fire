import { expect, it } from 'vitest';
import { isContentControl, contentNavigationProps } from '../../../../frontend/src/lib/browserContentInteraction';
import { vi } from 'vitest';

it('opens prose while leaving nested links and media controls independent', () => {
  const card = document.createElement('div');
  card.innerHTML = '<p>Entry text</p><div role="button">Open note</div><a href="/app/note/1"><span>Note</span></a><button>Play</button><span role="link">Mention</span><div role="slider">Seek</div>';
  expect(isContentControl({ target: card.querySelector('p'), currentTarget: card })).toBe(false);
  for (const selector of ['a span', 'button', '[role="button"]', '[role="link"]', '[role="slider"]']) {
    expect(isContentControl({ target: card.querySelector(selector), currentTarget: card })).toBe(true);
  }
  card.setAttribute('role', 'button');
  expect(isContentControl({ target: card.querySelector('p'), currentTarget: card })).toBe(false);
  const button = card.querySelector('button')!;
  expect(isContentControl({ target: button, currentTarget: button })).toBe(false);
});

it('opens card whitespace, audio background and duration while leaving embedded controls independent', () => {
  const card = document.createElement('div');
  card.innerHTML = '<div data-area="audio"><span data-area="duration">1:31</span><button>Play</button><button data-waveform>Waveform</button></div><footer><button>Menu</button><span data-area="space"></span><button>Replies</button></footer>';
  const open = vi.fn();
  const handlers = contentNavigationProps(open);
  card.addEventListener('click', handlers.onClick);
  for (const target of [card, card.querySelector('[data-area="audio"]')!, card.querySelector('[data-area="duration"]')!, card.querySelector('[data-area="space"]')!]) {
    target.dispatchEvent(new MouseEvent('click', {bubbles: true}));
  }
  expect(open).toHaveBeenCalledTimes(4);
  for (const control of card.querySelectorAll('button')) control.click();
  expect(open).toHaveBeenCalledTimes(4);
  const cancelled = new MouseEvent('click', {bubbles: true, cancelable: true});
  cancelled.preventDefault(); card.dispatchEvent(cancelled);
  expect(open).toHaveBeenCalledTimes(4);
});
