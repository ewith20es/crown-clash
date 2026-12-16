// Short, cosmetic-only cues. The match clock, score and hand remain authoritative.
import { h, retrigger } from './dom.js';
import { icon } from './icons.js';

function decorate(parent, node) {
  parent.append(node);
  node.addEventListener('animationend', event => {
    if (event.target === node) node.remove();
  });
}

export function faceOff(parent, info) {
  const ribbon = (side, name, title) => h('div', { class:'versus__team versus__' + side },
    h('span', { class:'versus__badge', html:icon('star') }),
    h('div', {}, h('b',{ text:name }), h('small',{ text:title })));
  const stage = h('div',{ class:'versus', 'aria-hidden':'true' },
    ribbon('foe',info.enemyName,info.enemyTitle),
    ribbon('you',info.playerName,'Challenger'),
    h('div',{ class:'versus__medal' },h('span',{ text:'VS' })));
  decorate(parent, stage);
}

export function collectCrowns(parent, stars, start, end, at) {
  if (!at || at.behind || start >= end || !parent.animate) return;
  for (let i=start; i<end; i++) {
    const star = stars[i];
    const slot = star.getBoundingClientRect();
    const dx = slot.left + slot.width/2 - at.x;
    const dy = slot.top + slot.height/2 - at.y;
    const bend = dx > 0 ? -1 : 1;
    const drift = Math.min(80,window.innerWidth*.1) * bend;
    const flier = h('div', { class:'flying-crown', 'aria-hidden':'true', html:icon('star') });
    flier.style.left = at.x+'px';
    flier.style.top = at.y+'px';
    parent.append(flier);
    star.classList.remove('is-new');
    star.classList.add('is-collecting');
    const path = flier.animate([
      { transform:'scale(.12)', opacity:0 },
      { transform:`translate(${drift*.27}px,-44px) rotate(${bend*16}deg) scale(1.23)`, opacity:1, offset:.24 },
      { transform:`translate(${drift*.5}px,-55px) rotate(${bend*-5}deg) scale(1)`, offset:.42 },
      { transform:`translate(${dx*.46+drift}px,${dy*.53-65}px) rotate(${bend*-19}deg) scale(.93)`, offset:.73 },
      { transform:`translate(${dx}px,${dy}px) scale(.36)`, opacity:1 },
    ], { duration:760, delay:(i-start)*110, easing:'ease-in-out', fill:'both' });
    const done = () => {
      flier.remove();
      star.classList.remove('is-collecting');
      if (star.classList.contains('is-on') && parent.isConnected) retrigger(star,'is-new');
    };
    path.onfinish = path.oncancel = done;
  }
}

export function confetti(parent) {
  const layer = h('div',{ class:'confetti', 'aria-hidden':'true' });
  for (let i=0; i<38; ++i) {
    // Fixed distribution avoids bunching. No timers, random draws or RAF loop.
    const x = (37*i)%100, delay = (91*i)%680;
    const piece = h('i',{ style:`left:${x}%; animation-delay:${delay}ms; --drift:${(i*73)%22-11}vw` });
    layer.append(piece);
  }
  decorate(parent,layer);
}

export function clearCues(parent) {
  for (const node of parent.querySelectorAll('.versus,.flying-crown,.confetti')) {
    for (const animation of node.getAnimations()) animation.cancel();
    node.remove();
  }
}
