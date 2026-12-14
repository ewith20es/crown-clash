// DOM-free helpers for the UI: formatting, deck editing, sorting and state normalisation.
// Kept free of `document` so they can be exercised from Node.
import { MATCH } from '../config.js';
import { DIFFICULTIES } from '../ai/profiles.js';
import { shareAfterSolo } from '../../multiplayer-config.js';
export { DIFFICULTIES };
import { COLLECTION_CARDS, CARD_BY_ID, FAMILY_FORMS, DEFAULT_DECK, isValidDeck, formForSlot } from '../data/cards.js';

export const TYPE_LABEL = Object.freeze({ troop: 'Troop', spell: 'Spell', building: 'Building', tower: 'Tower troop' });
export const RARITY_LABEL = Object.freeze({ common: 'Common', rare: 'Rare', epic: 'Epic', legendary: 'Legendary', champion: 'Champion' });
export const RARITY_ORDER = Object.freeze({ common: 0, rare: 1, epic: 2, legendary: 3, champion: 4 });
export const QUALITIES = Object.freeze(['low', 'medium', 'high']);
export const PHASES = Object.freeze(['regular', 'surge', 'overtime', 'ended']);
export const FILTERS = Object.freeze(['all', 'troop', 'spell', 'building', 'evolution', 'hero', 'champion']);

export function clampNum(v, lo, hi) {
  const n = Number(v);
  if (!Number.isFinite(n)) return lo;
  return n < lo ? lo : n > hi ? hi : n;
}

/** m:ss for a number of seconds (rounded up so "0:00" only shows when time is really up). */
export function formatClock(seconds) {
  const n = Number(seconds);
  const s = Number.isFinite(n) && n > 0 ? Math.ceil(n - 1e-6) : 0;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m + (r < 10 ? ':0' : ':') + r;
}

export function formatNumber(v) {
  const n = Math.round(Number(v) || 0);
  const sign = n < 0 ? '-' : '';
  return sign + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function formatDelta(v) {
  const n = Math.round(Number(v) || 0);
  return (n > 0 ? '+' : n < 0 ? '−' : '±') + formatNumber(Math.abs(n));
}

export function cardInitial(card) {
  const name = (card && card.name) || '?';
  return name.trim().charAt(0).toUpperCase() || '?';
}

/** Collection order for the deck builder. `filter`: all | troop | spell | building; `sort`: cost-asc | cost-desc. */
export function filterAndSort(cards = COLLECTION_CARDS, filter = 'all', sort = 'cost-asc', query = '') {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const list = cards.filter(c => {
    if (c.variant !== 'base') return false;
    const forms = FAMILY_FORMS[c.family];
    if (filter !== 'all' && filter !== c.type && filter !== c.rarity && !forms[filter]) return false;
    const terms = [c.name, c.type, c.rarity, ...Object.keys(forms)].join(' ').toLowerCase();
    return words.every(word => terms.includes(word));
  });
  const dir = sort === 'cost-desc' ? -1 : 1;
  const index = new Map(list.map((c, i) => [c.id, i]));
  list.sort((a, b) => (a.cost - b.cost) * dir
    || (RARITY_ORDER[a.rarity] ?? 0) - (RARITY_ORDER[b.rarity] ?? 0)
    || index.get(a.id) - index.get(b.id));
  return list;
}

/**
 * Put `cardId` into deck slot `slot`. When the card already sits in another slot the two slots
 * swap, so the deck always stays 8 distinct cards. Returns the new deck, or null for no-ops and
 * anything that would not be a valid deck.
 */
export function replaceInDeck(deck, slot, cardId, wildForm) {
  if (!Array.isArray(deck) || !CARD_BY_ID[cardId]) return null;
  if (!Number.isInteger(slot) || slot < 0 || slot >= deck.length) return null;
  const cur = deck.findIndex(id => CARD_BY_ID[id]?.family === CARD_BY_ID[cardId].family);
  const source = cur < 0 ? cardId : deck[cur];
  const next = deck.slice();
  if (cur >= 0 && cur !== slot) next[cur] = deck[slot];
  next[slot] = source;
  // Resolve the combined slot first. Moving the Queen can change both neighbours.
  next[2] = formForSlot(next[2], 2, slot === 2 ? wildForm : undefined);
  for (const i of new Set([0, 1, cur, slot])) {
    if (i >= 0 && i !== 2) next[i] = formForSlot(next[i], i, i === slot ? wildForm : undefined, next);
  }
  if (deck[slot] === next[slot]) return null;
  return isValidDeck(next) ? next : null;
}

export function swapSlots(deck, a, b) {
  if (!Array.isArray(deck) || a === b) return null;
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 || a >= deck.length || b >= deck.length) return null;
  return replaceInDeck(deck, b, deck[a]);
}

export function normalizeSettings(s, base) {
  const out = { quality: 'medium', sfx: true, music: true, learning: true, soloTrainingServer: shareAfterSolo, ...(base || {}) };
  if (s && typeof s === 'object') {
    if (QUALITIES.includes(s.quality)) out.quality = s.quality;
    if (typeof s.sfx === 'boolean') out.sfx = s.sfx;
    if (typeof s.music === 'boolean') out.music = s.music;
    if (typeof s.learning === 'boolean') out.learning = s.learning;
    if (typeof s.soloTrainingServer === 'boolean') out.soloTrainingServer = s.soloTrainingServer;
  }
  return out;
}

/** A defensive copy of the UI-relevant part of the game state. */
export function normalizeState(s, base) {
  const prev = base || {
    deck: [...DEFAULT_DECK], trophies: 0, difficulty: 'normal',
    settings: normalizeSettings(null), firstRun: false,
  };
  const out = { ...prev, deck: prev.deck.slice(), settings: { ...prev.settings } };
  if (!s || typeof s !== 'object') return out;
  if (isValidDeck(s.deck)) out.deck = s.deck.slice();
  if (Number.isFinite(Number(s.trophies)) && s.trophies !== null && s.trophies !== '') out.trophies = Math.max(0, Math.round(Number(s.trophies)));
  if (DIFFICULTIES.includes(s.difficulty)) out.difficulty = s.difficulty;
  if (['tower-princess','cannoneer','dagger-duchess','royal-chef'].includes(s.towerTroop)) out.towerTroop=s.towerTroop;
  if (s.settings) out.settings = normalizeSettings(s.settings, out.settings);
  if (typeof s.firstRun === 'boolean') out.firstRun = s.firstRun;
  return out;
}

const REASONS = {
  citadel: { win: 'Their King Tower has fallen', lose: 'Your King Tower has fallen', draw: 'Both King Towers fell' },
  disconnect: { win: 'Your opponent disconnected', lose: 'Your connection timed out', draw: 'Both players disconnected' },
  surrender: { win: 'Your rival withdrew', lose: 'You left the battle', draw: 'The battle was abandoned' },
  stars: { win: 'More Princess Towers toppled at the bell', lose: 'They toppled more Princess Towers', draw: 'Neither side broke through' },
  time: { win: 'More Princess Towers toppled at the bell', lose: 'They toppled more Princess Towers', draw: 'Neither side broke through' },
  timeout: { win: 'More Princess Towers toppled at the bell', lose: 'They toppled more Princess Towers', draw: 'Neither side broke through' },
  overtime: { win: 'Sudden-death strike!', lose: 'Struck down in overtime', draw: 'Overtime ran dry' },
  suddenDeath: { win: 'Sudden-death strike!', lose: 'Struck down in overtime', draw: 'Overtime ran dry' },
  health: { win: 'Your towers stood stronger', lose: 'Their towers stood stronger', draw: 'Perfectly matched' },
  tiebreak: { win: 'Your towers stood stronger', lose: 'Their towers stood stronger', draw: 'Perfectly matched' },
};
const DEFAULT_REASON = { win: 'The skies are yours, commander', lose: 'Regroup and fly again', draw: 'An even match' };

/** A short human sentence for the result screen. Unknown codes fall back to a generic line. */
export function reasonText(reason, outcome) {
  const o = outcome === 'win' || outcome === 'lose' ? outcome : 'draw';
  if (typeof reason === 'string' && REASONS[reason]) return REASONS[reason][o];
  if (typeof reason === 'string' && /\s/.test(reason.trim()) && reason.length <= 80) return reason.trim();
  return DEFAULT_REASON[o];
}

const STAT_ROWS = [
  ['damageDealt', 'Damage dealt'],
  ['towerDamage', 'Tower damage'],
  ['cardsPlayed', 'Cards played'],
  ['aetherSpent', 'Elixir spent'],
];

export function resultStatRows(stats) {
  const s = stats && typeof stats === 'object' ? stats : {};
  return STAT_ROWS.map(([key, label]) => ({ key, label, value: formatNumber(Number.isFinite(Number(s[key])) ? s[key] : 0) }));
}

/** Splits "Charge: after 2.5 tiles ..." into { head: 'Charge', body: 'after 2.5 tiles ...' }. */
export function splitAbility(sentence) {
  const s = String(sentence || '');
  const i = s.indexOf(':');
  if (i > 0 && i < 18) return { head: s.slice(0, i), body: s.slice(i + 1).trim() };
  return { head: '', body: s };
}

export const HAND_SIZE = MATCH.HAND_SIZE;
export const DECK_SIZE = MATCH.DECK_SIZE;
