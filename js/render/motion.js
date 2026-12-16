// Presentation only. Nothing here changes a collision, target or combat timer.
// The simulation stops attackT at contact. A view has to finish the stroke.
export function recoveryTime(windup, hitSpeed) {
  return Math.max(.14, Math.min(.48, ((hitSpeed || 1) - windup) * .64));
}

export function newMotion() {
  return {
    release:false, recovering:-1, winding:false, beam:false, turn:0,
    hit:0, age:1, side:1, previousDeploy:1, walk:0, landed:false, step:false,
  };
}

export function reactToHit(m, damage, maxHp) {
  // Keep rapid swarms from shaking their target off its feet.
  const force = Math.min(1, .18 + Math.sqrt(damage / Math.max(1,maxHp)));
  if (m.age < .07 && force <= m.hit) return;
  m.hit = force;
  m.age = 0;
  m.side = -m.side;
}

export function attackTime(m, e, dt, ahead) {
  const windup = Math.max(.04, e.def.windup || 0);
  const duration = recoveryTime(windup, e.def.hitSpeed);
  const rate = e.frozen > 0 ? 0 : e.slowT > 0 ? .68 : e.hasteT > 0 ? 1.35 : 1;
  const stopped = e.stunned > 0 || e.state === 'getaway';
  // Release events cover instantaneous strikes and windups that fell entirely
  // between network frames. A cancelled windup has no release or cooldown.
  const landed = m.release || (m.winding && e.attackT < 0 && e.cooldown > 0)
    || (e.beam && !m.beam);
  m.release = false;
  m.beam = !!e.beam;
  m.winding = e.attackT >= 0;
  if (landed) {
    m.recovering = 0;
    return windup;
  }
  if (m.winding && !stopped) {
    m.recovering = -1;
    return Math.min(windup - .001, e.attackT + ahead * rate);
  }
  if (m.recovering >= 0) {
    m.recovering += dt * rate;
    if (m.recovering < duration) return windup + m.recovering;
    m.recovering = -1;
  }
  return -1;
}

export function sampleMotion(m, s, dt, facingDelta, reduced) {
  m.age += dt;
  const strength = reduced ? .22 : 1;
  const age = m.age;
  // A short recoil, slight overshoot, then a much softer settling motion.
  s.flinch = age < .38 ? m.hit * strength * Math.sin(age*28) * Math.exp(-age*10) * 1.65 : 0;
  s.flinchSide = m.side;
  const bank = Math.sin(facingDelta) * Math.min(1,s.moveSpeed) * strength;
  m.turn += (bank - m.turn) * (1 - Math.exp(-13*dt));
  s.turn = m.turn;
  m.landed = m.previousDeploy < .5 && s.deployFrac >= .5;
  m.previousDeploy = s.deployFrac;
  // Emit dust by distance travelled, independent of monitor refresh rate.
  m.step = false;
  if (s.moveSpeed > .15 && !s.frozen && s.deployFrac >= 1) {
    m.walk += dt * s.moveSpeed;
    if (m.walk >= .66) { m.walk %= .66; m.step = true; }
  }
}

export function exitPose(rec, k, reduced) {
  const root = rec.view.root;
  const motion = reduced ? 0 : 1;
  const side = rec.motion.side;
  if (rec.kind === 'unit') {
    const arc = 4*k*(1-k);
    const sx = Math.max(.001,1-k*k) * rec.base;
    root.position.y = rec.y + motion * .57 * arc;
    root.position.x = rec.x + side * motion * k * .3;
    root.rotation.z = side * motion * k * .8;
    root.rotation.x = motion * k * -.42;
    root.scale.set(sx, sx * (1 + .22 * arc), sx);
    if (rec.view.shadow) rec.view.shadow.visible = false;
    return;
  }
  const fall = Math.max(0,(k-.13)/.87);
  const tremor = Math.sin(rec.t*56)*.052*(1-k) * motion;
  const scale = Math.max(.001,1-fall*fall);
  root.rotation.z = motion * side * .19 * fall;
  root.position.set(rec.x+tremor,rec.y-fall*fall*1.24,rec.z);
  root.scale.set(1-.26*fall,scale,1-.26*fall);
}
