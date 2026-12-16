// The reusable card component. One markup for every size so art and frames stay consistent:
//   size: 'hand' | 'next' | 'slot' | 'coll' | 'detail' | 'mini' | 'proxy'
import { cardArtUrl } from '../data/royale-art.js';
import { CARD_BY_ID } from '../data/cards.js';
import { escapeHtml } from './dom.js';
import { cardInitial } from './format.js';

const SHOW_COUNT = new Set(['coll', 'detail', 'slot']);

// Portrait layers use the same local art cache as the collection and hand.
function portraitLayers(id) {
  if (id === 'barbarian-king') return `<svg class="ember-crest" viewBox="0 0 100 58" aria-hidden="true">
    <path fill="#ffcb51" stroke="#682937" stroke-width="3" d="M4 15 26 27 33 9 43 18 53 3 66 21 75 13 78 29 96 19 85 51Q49 42 16 51Z"/>
    <path fill="#fff2a8" d="M9 20 26 30 33 12 43 22 53 6 54 34 17 39Z"/>
    <path fill="#973750" d="M15 40Q50 30 88 40L85 47Q48 39 17 48Z"/>
    <path fill="#ff7544" stroke="#fff095" stroke-width="3" d="M53 19 65 35 52 51 40 34Z"/>
    <path fill="#fff" d="m53 23-8 11 7 2Z"/>
  </svg>`;
  if (id === 'archer-queen-evolution') return `<span class="escort-portraits" aria-hidden="true">
    <img draggable="false" alt="" src="${cardArtUrl('scouts')}"><img draggable="false" alt="" src="${cardArtUrl('scouts')}">
  </span>`;
  return '';
}

/** Builds a card element. Unknown ids produce an empty placeholder card (never throws). */
export function createCard(cardId, size = 'coll', thumbs) {
  const card = CARD_BY_ID[cardId];
  const el = document.createElement('div');
  if (!card) {
    el.className = `card card--${size} card--empty`;
    el.innerHTML = '<div class="card__frame"><div class="card__art"></div></div>';
    return el;
  }
  // The badge already identifies the form. Keep the title readable in a hand.
  const title = size === 'hand' ? card.name.replace(/ (Evolution|Hero)$/, '')
    : card.id === 'archer-queen-evolution' ? 'Archer Queen' : card.name;
  const len = title.length;
  const fit = len > 13 ? ' card--xlong' : len > 10 ? ' card--long' : '';
  el.className = `card card--${size} card--${card.type} rarity--${card.rarity}${fit}`;
  el.dataset.card = card.id;
  el.dataset.variant = card.variant === 'base' && card.rarity === 'champion' ? 'champion' : card.variant;
  const count = card.count > 1 && SHOW_COUNT.has(size) ? `<span class="card__count">×${card.count}</span>` : '';
  el.innerHTML = '<div class="card__frame">'
    + `<div class="card__art"><span class="card__initial">${escapeHtml(cardInitial(card))}</span>`
    + '<img class="card__img" alt="" draggable="false" decoding="async">' + portraitLayers(card.id) + '</div>'
    + '<div class="card__shine"></div>'
    + (card.variant && card.variant !== 'base' ? `<span class="card__variant card__variant--${card.variant}">${card.variant === 'evolution' ? 'EVO' : 'HERO'}</span>` : card.rarity === 'champion' ? '<span class="card__variant card__variant--champion">CHAMPION</span>' : '')
    + `${count}<div class="card__name">${escapeHtml(title)}</div>`
    + '</div>'
    + `<div class="card__cost" aria-hidden="true"><span>${card.cost}</span></div>`;
  if (size === 'coll') el.querySelector('.card__img').loading = 'lazy';
  applyCardArt(el, thumbs);
  return el;
}

/** (Re)apply the rendered thumbnail of a card element, falling back to the initial placeholder. */
export function applyCardArt(el, thumbs) {
  const id = el && el.dataset ? el.dataset.card : null;
  if (!id) return;
  const img = el.querySelector('.card__img');
  const art = el.querySelector('.card__art');
  if (!img || !art) return;
  const fallback = thumbs && typeof thumbs[id] === 'string' ? thumbs[id] : '';
  const url = cardArtUrl(id) || fallback;
  if (url) {
    if (img.getAttribute('src') !== url) {
      art.classList.remove('has-img');
      img.onload = () => art.classList.add('has-img');
      img.onerror = () => {
        if (fallback && img.getAttribute('src') !== fallback) img.src = fallback;
        else { art.classList.remove('has-img'); img.removeAttribute('src'); }
      };
      img.src = url;
    }
    if (img.complete && img.naturalWidth) art.classList.add('has-img');
  } else {
    art.classList.remove('has-img');
    if (img.hasAttribute('src')) img.removeAttribute('src');
  }
}

/** Re-apply art to every card element below `root`. */
export function applyArtAll(root, thumbs) {
  if (!root) return;
  const list = root.querySelectorAll('.card[data-card]');
  for (let i = 0; i < list.length; i++) applyCardArt(list[i], thumbs);
}
