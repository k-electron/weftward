/**
 * Every menu works from the home row: F back, J on, Space choose. Arrows, Enter and Esc too.
 *
 * Put `data-nav` on anything focusable. Give an overlay `data-nav-scope`: the last scope in the
 * page wins, so what's under it can't be reached. `data-nav-first` gets focus when a scope appears.
 */
import { audio, back } from '../app/store.ts';
import { createQuietGate } from './quiet.ts';

let quietUntil = 0;
let off = false;
const typed = createQuietGate();

/**
 * Ignore choosing and going back briefly, so the end of a typed line can't do either by accident.
 * The highlight still moves: a move that goes unheeded would leave the next Space on the wrong one.
 */
export function guardNav(ms = 450): void {
  quietUntil = performance.now() + ms;
}

/** Ignore letters and Space until the typing has stopped for a moment. */
export function holdNav(): void {
  typed.close(performance.now());
}

/** Someone who has plainly stopped typing, and pressed Esc, is listened to at once. */
export function releaseNav(): void {
  typed.open();
}

/** Turn menu keys off while the player is typing a line. */
export function setNavEnabled(on: boolean): void {
  off = !on;
}

function scope(): ParentNode {
  const all = document.querySelectorAll('[data-nav-scope]');
  return all[all.length - 1] ?? document;
}

function items(): HTMLElement[] {
  return [...scope().querySelectorAll<HTMLElement>('[data-nav]')].filter(
    (el) => el.offsetParent !== null && !el.hasAttribute('disabled'),
  );
}

export function focusFirst(): void {
  const all = items();
  (all.find((el) => el.hasAttribute('data-nav-first')) ?? all[0])?.focus();
}

function step(by: number): void {
  const all = items();
  if (!all.length) return;
  const at = all.indexOf(document.activeElement as HTMLElement);
  const next = at < 0 ? (by > 0 ? 0 : all.length - 1) : (at + by + all.length) % all.length;
  all[next]?.focus();
  all[next]?.scrollIntoView({ block: 'nearest' });
  audio.value?.ui('move');
}

const TABBABLE = 'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

/** Tab goes round inside an open dialog, never to what is under it. */
function trapTab(e: KeyboardEvent): void {
  const open = document.querySelectorAll('[aria-modal="true"]');
  const box = open[open.length - 1];
  if (!box) return;
  e.preventDefault();
  const all = [...box.querySelectorAll<HTMLElement>(TABBABLE)].filter(
    (el) => el.offsetParent !== null && !el.hasAttribute('disabled'),
  );
  const at = all.indexOf(document.activeElement as HTMLElement);
  const by = e.shiftKey ? -1 : 1;
  const next = at < 0 ? (by > 0 ? 0 : all.length - 1) : (at + by + all.length) % all.length;
  all[next]?.focus();
}

function onKey(e: KeyboardEvent): void {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'Tab') trapTab(e);
  if (off) return;
  // A printed character, Space included. Arrows, Enter and Esc are never part of a line.
  if (e.key.length === 1 && typed.holds(performance.now())) {
    e.preventDefault();
    return;
  }
  const el = document.activeElement as HTMLElement | null;
  const typing = el?.matches('input:not([type=range]):not([type=checkbox]), textarea') ?? false;
  if (typing && e.code !== 'Escape' && e.code !== 'Enter') return;
  const slider = el?.matches('input[type=range]') ?? false;

  const move =
    e.code === 'KeyF' || e.code === 'ArrowUp' || (e.code === 'ArrowLeft' && !slider)
      ? -1
      : e.code === 'KeyJ' || e.code === 'ArrowDown' || (e.code === 'ArrowRight' && !slider)
        ? 1
        : 0;
  const choose = e.code === 'Space' || e.code === 'Enter';
  if (!move && !choose && e.code !== 'Escape') return;
  e.preventDefault();
  if (move) step(move);
  else if (performance.now() < quietUntil) return;
  if (move || e.repeat) return;
  if (e.code === 'Escape') {
    const close = scope().querySelector<HTMLElement>('[data-nav-back]');
    if (close) {
      audio.value?.ui('back');
      close.click();
    } else if (back()) audio.value?.ui('back');
    return;
  }
  if (el && items().includes(el)) el.click();
  else focusFirst();
}

export function startNav(): () => void {
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
}
