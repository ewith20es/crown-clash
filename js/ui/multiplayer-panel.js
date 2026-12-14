import { h } from './dom.js';
import { icon } from './icons.js';
import { MODES } from '../game/profile.js';

const button = (text, color, onclick) => h('button', { class: 'btn btn--' + color, type: 'button', onclick },
  h('span', { text }));

export const modes = {
  normal: { name: 'Normal Mode', icon: 'shield', summary: 'Classic 1v1' },
  chaos: { name: 'Chaos Mode', icon: 'bolt', summary: 'Choose card modifiers' },
};

export class MultiplayerPanel {
  constructor(start, close, browse) {
    this.browse = browse;
    this.available = h('select', { 'aria-label': 'Available for', onchange: () => {
      this.list(this.players || []);
      browse(this.available.value);
    } }, h('option', { value: 'both', text: 'Both modes' }),
    ...MODES.map(mode => h('option', { value: mode, text: modes[mode].name })));
    this.me = h('b', { class: 'lobby-name' });
    this.sections = {};
    const columns = MODES.map(mode => {
      const meta = modes[mode];
      const count = h('span', { class: 'lobby-count', text: '0' });
      const rows = h('div', { class: 'lobby-rows' });
      this.sections[mode] = { rows, count };
      return h('section', { class: 'lobby-group mode-' + mode, 'aria-label': meta.name },
        h('header', {}, h('span', { class: 'mode-icon', html: icon(meta.icon) }),
          h('div', {}, h('h3', { text: meta.name }), h('small', { text: meta.summary })), count), rows);
    });
    this.input = h('input', { id: 'room-code', maxlength: 6, autocomplete: 'off', autocapitalize: 'characters',
      spellcheck: 'false', placeholder: '6-character code', required: true, pattern: '[A-Za-z2-9]{6}' });
    const privateMode = h('select', { 'aria-label': 'Match mode' },
      ...MODES.map(mode => h('option', { value: mode, text: modes[mode].name })));
    this.extra = h('details', { class: 'lobby-extra' },
      h('summary', { text: 'Quick match & private rooms' }),
      h('div', { class: 'lobby-host' }, privateMode,
        button('Find a match', 'gold', () => start('find', privateMode.value)),
        button('Create room', 'azure', () => start('create', privateMode.value))),
      h('form', { class: 'online-join', onsubmit: ev => {
        ev.preventDefault();
        start('join', undefined, this.input.value.trim().toUpperCase());
      } }, h('label', { for: 'room-code', text: 'Join a friend' }), this.input,
      h('button', { class: 'btn btn--steel', type: 'submit' }, h('span', { text: 'Join' }))));
    this.choices = h('div', { class: 'online-choices' },
      h('div', { class: 'lobby-bar' }, this.me, h('label', {}, 'Available for ', this.available)),
      h('p', { class: 'lobby-tip', text: 'While you’re here, other players can start a match with you.' }),
      h('div', { class: 'lobby-groups' }, columns), this.extra);
    this.code = h('output', { class: 'online-code', 'aria-label': 'Room code' });
    this.back = button('Back to lobby', 'steel', () => start('lobby'));
    this.status = h('p', { class: 'online-status', role: 'status' });
    this.el = h('section', { class: 'panel panel--online', 'aria-labelledby': 'online-title' },
      h('header', { class: 'panel__head' }, h('h2', { id: 'online-title', class: 'panel__title', text: 'Multiplayer' }),
        h('button', { class: 'btn-round btn-round--sm', type: 'button', 'aria-label': 'Close multiplayer', html: icon('close'), onclick: close })),
      h('div', { class: 'panel__body' }, this.status, this.code, this.choices, this.back));
  }

  wait(message, code, browsing) {
    this.status.textContent = message;
    this.code.textContent = code || '';
    this.code.hidden = !code;
    this.choices.hidden = !browsing;
    this.back.hidden = !!browsing;
    if (browsing) {
      this.players = [];
      this.draw([], 'Connecting…');
    }
  }

  error(message) {
    this.wait(message, '', false);
  }

  list(players, message) {
    this.players = players;
    this.status.textContent = message || '';
    this.choices.hidden = false;
    this.back.hidden = true;
    this.code.hidden = true;
    this.draw(players);
  }

  draw(players, placeholder = '') {
    for (const mode of MODES) {
      const { rows, count } = this.sections[mode];
      const enabled = ['both', mode].includes(this.available.value);
      const peers = players.filter(p => p.available === 'both' || p.available === mode);
      const empty = placeholder || (!enabled ? 'Change availability to play' : 'Waiting for players…');
      const signature = JSON.stringify([enabled, empty, peers]);
      if (rows.signature === signature) continue;
      rows.signature = signature;
      count.textContent = String(peers.length);
      rows.replaceChildren(...peers.map(peer => {
        const play = button('Play', 'gold', () => {
          this.wait('Starting ' + modes[mode].name + ' with ' + peer.name + '…', '', false);
          this.browse(this.available.value, peer.id, mode);
        });
        play.disabled = !enabled;
        play.setAttribute('aria-label', 'Play ' + peer.name + ' in ' + modes[mode].name);
        return h('div', { class: 'lobby-player' },
          h('span', { class: 'lobby-avatar', text: Array.from(peer.name)[0].toUpperCase(), 'aria-hidden': 'true' }),
          h('b', { class: 'lobby-name', text: peer.name, title: peer.name }), play);
      }));
      if (!peers.length) rows.append(h('p', { class: 'lobby-empty', text: empty }));
    }
  }
}
