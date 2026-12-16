// One match: owns the simulation, the AI, and the 3-D views of every entity, and translates
// simulation events into camera shakes, banners, sounds and effects.
import * as THREE from 'three';
import { ARENA, SIM_DT, MATCH, TEAMS, UNIT_VISUAL_SCALE } from '../config.js';
import { pickUpgrade } from '../sim/chaos.js';
import { World } from '../sim/world.js';
import { OnlineWorld } from './online-world.js';
import { Bot } from '../ai/bot.js';
import { createRival } from '../ai/neural-rival.js';
import { MatchLearning, describeMove } from '../ai/live-learning.js';
import { IDLE_STATE } from '../render/models/kit.js';
import { newMotion, reactToHit, attackTime, sampleMotion, exitPose } from '../render/motion.js';
import { createEntityView, createRuinView } from '../render/models/index.js';
import { UNITS, CARD_BY_ID } from '../data/cards.js';

// Team-coloured ground ring under every troop: tells the sides apart at a glance in a brawl.
const ringColors = TEAMS.map(team => new THREE.Color(team.glow).multiplyScalar(1.15));

class TroopRings {
  constructor(scene) {
    this.scene = scene;
    this.geometry = new THREE.RingGeometry(0.78, 1, 32);
    this.geometry.rotateX(-Math.PI / 2);
    this.material = new THREE.MeshBasicMaterial({
      transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false,
    });
    this.matrix = new THREE.Matrix4();
    this.mesh = null;
  }

  begin(capacity) {
    if (capacity && (!this.mesh || capacity > this.mesh.instanceMatrix.count)) {
      if (this.mesh) {
        this.scene.remove(this.mesh);
        this.mesh.dispose();
      }
      const size = Math.max(32, 2 ** Math.ceil(Math.log2(capacity)));
      const mesh = this.mesh = new THREE.InstancedMesh(this.geometry, this.material, size);
      mesh.name = 'Troop rings';
      mesh.setColorAt(0, ringColors[0]);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.renderOrder = 2;
      this.scene.add(mesh);
    }
    if (this.mesh) { this.mesh.count = 0; this.mesh.visible = false; }
  }

  add(team, x, z, radius) {
    const mesh = this.mesh;
    const i = mesh.count++;
    this.matrix.makeScale(radius, 1, radius).setPosition(x, 0.11, z);
    mesh.setMatrixAt(i, this.matrix);
    mesh.setColorAt(i, ringColors[team]);
  }

  finish() {
    const mesh = this.mesh;
    if (!mesh?.count) return;
    mesh.visible = true;
    for (const attr of [mesh.instanceMatrix, mesh.instanceColor]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, mesh.count * attr.itemSize);
      attr.needsUpdate = true;
    }
  }
}

export const PLAYER = 0;
export const ENEMY = 1;

const MAX_STEPS_PER_FRAME = 6;
const INTRO_TIME = 1.6;      // camera glide + "Battle!" banner before the clock starts
const TWO_PI = Math.PI * 2;

function dampAngle(from, to, rate, dt) {
  let d = (to - from) % TWO_PI;
  if (d > Math.PI) d -= TWO_PI;
  else if (d < -Math.PI) d += TWO_PI;
  return from + d * (1 - Math.exp(-rate * dt));
}

export class Battle {
  /**
   * @param ctx { stage, arena, fx, overlay, audio, ui, onEnd(result) }
   */
  constructor(ctx) {
    this.stage = ctx.stage;
    this.rings = new TroopRings(this.stage.scene);
    this.arena = ctx.arena;
    this.fx = ctx.fx;
    this.overlay = ctx.overlay;
    this.audio = ctx.audio;
    this.ui = ctx.ui;
    this.onEnd = ctx.onEnd || (() => {});
    this.learning = ctx.learning;

    this.player = PLAYER;
    this.online = null;
    this.world = null;
    this.bot = null;
    this.autoBot = null;      // debug: an AI playing the local player's hand (?autoplay)
    this.running = false;
    this.ended = false;
    this.speed = 1;
    this.acc = 0;
    this.alpha = 1;
    this.intro = 0;

    this.views = new Map();   // entity id → record
    this.dying = [];
    this.pendingMoves = new Map();
    this.ruins = [];
    this.stamp = 0;
    this.handSig = '';
    this.anim = {
      time: 0, state: 'idle', stateTime: 0, deployFrac: 1, moveSpeed: 0, attackT: -1, windup: 0.3, hitSpeed: 1,
      hpFrac: 1, frozen: false, stunned: false, slowed: false, hasted: false, active: true, aimYaw: null,
      lifeFrac: 1, charged: false, hop: 0, shieldFrac: 0, rampT: 0, beam: false,
    };
  }

  // ───────────────────────── lifecycle ─────────────────────────

  start({ mode, deck, towerTroop, opponent, difficulty, seed, autoplay = false, speed = 1 }) {
    this.cleanup();
    this.learning.beginSolo(autoplay);
    this.world = new World({ seed, mode, botTeams: autoplay ? [PLAYER, ENEMY] : [ENEMY],
      decks: [deck, opponent.deck], towerTroops: [towerTroop,'tower-princess'] });
    const head = this.learning.head();
    this.bot = createRival(this.world, ENEMY, { difficulty, seed: seed + 7, head });
    if (!autoplay && this.learning.enabled) this.lesson = new MatchLearning(head);
    this.autoBot = autoplay ? new Bot(this.world, PLAYER, { difficulty: 'hard', seed: seed + 13 }) : null;
    this.opponent = opponent;
    this.difficulty = difficulty;
    this.speed = speed;
    this.running = false;
    this.ended = false;
    this.acc = 0;
    this.alpha = 1;
    this.intro = INTRO_TIME;
    this.handSig = '';
    this.surrendered = false;
    this.refreshHud(true);
    this.prewarm([deck, opponent.deck]);
  }

  startOnline(packet, online) {
    this.cleanup();
    this.online = online;
    this.player = packet.team;
    this.world = new OnlineWorld();
    if (this.learning.enabled) this.lesson = new MatchLearning(this.learning.head());
    this.intro = 0;
    this.ended = false;
    this.surrendered = false;
    this.handSig = '';
    this.prewarm([packet.frame.players[this.player].deck]);
  }

  receive(packet) {
    const world = this.world;
    const ack = this.pendingMoves.get(packet.seq);
    const rejected = !!ack && !packet.accepted;
    if (this.upgradeSeq && (packet.seq >= this.upgradeSeq || rejected)) this.upgradeSeq = null;
    const elapsed = packet.frame.time - world.time;
    // When an update arrives early, blend from the pose currently on screen.
    // After a long disconnect, catch up immediately to the live positions.
    const sameTick = elapsed === 0 && world.motionTime !== undefined;
    // A command can arrive between simulation ticks. Preserve the interpolation
    // interval of projectiles already in flight while applying the new troops.
    const blendFrom = sameTick ? 0 : elapsed > .5 ? 1 : this.alpha;
    world.apply(packet.frame, blendFrom, ack && packet);
    if (ack && packet.accepted) {
      if (ack.signal) this.lesson?.record(ack.signal);
      if (ack.placement) this.settlePlacement(packet, ack.placement);
    }
    for (const [seq, move] of this.pendingMoves) {
      if (seq > packet.seq && !rejected && world.phase !== 'ended') continue;
      this.clearPlacement(move.placement);
      this.pendingMoves.delete(seq);
    }
    world.syncElixir(packet, this.pendingMoves.values(), rejected);
    if (!sameTick) {
      this.snapshotInterval = elapsed > .5 ? SIM_DT : Math.max(SIM_DT, elapsed);
      this.alpha = elapsed > .5 ? 1 : 0;
    }
    this.running = packet.live && world.phase !== 'ended';
    this.handleEvents(packet.events);
    this.ui.setStars(world.players[this.player].stars, world.players[1 - this.player].stars);
    if (world.phase === 'ended') this.finish({ winner: world.winner,
      stars: world.players.map(p => p.stars), reason: world.endReason });
    this.refreshHud(false);
  }

  upgrade(round, id) {
    if (!this.running || this.ended || this.autoBot || !this.world?.choosing) return;
    if (this.online) {
      if (this.upgradeSeq) return;
      this.upgradeSeq = this.online.send({ type: 'upgrade', round, id });
      if (this.upgradeSeq) this.pendingMoves.set(this.upgradeSeq, { cost: 0 });
    } else pickUpgrade(this.world, this.player, round, id);
    this.refreshHud(false);
  }

  activateAbility(id) {
    if (!this.canPlayerAct()) return;
    if (this.online) {
      const ability = this.world.abilities(this.player).find(a => a.id === id);
      if (!ability?.ready) return;
      const seq = this.online.send({ type: 'ability', id });
      if (!seq) return;
      const move = { cost: ability.cost };
      this.pendingMoves.set(seq, move);
      this.world.spend(this.player, move);
      this.refreshHud(false);
    } else this.world.activateAbility(this.player, id);
  }

  /**
   * Builds every model the two decks can produce (and compiles their shaders) during the intro,
   * so the first appearance of a unit mid-fight doesn't stutter.
   */
  prewarm(decks) {
    this.audio.preloadCards?.(decks.flat());
    const types = new Set(['spire', 'citadel']);
    const addType = (t) => {
      const u = UNITS[t];
      if (!u || types.has(t)) return;
      types.add(t);
      if (u.spawn) addType(u.spawn.unit);
      if (u.deathSpawn) addType(u.deathSpawn.unit);
    };
    for (const deck of decks) {
      for (const id of deck) {
        const c = CARD_BY_ID[id];
        if (!c) continue;
        if (c.baseId && CARD_BY_ID[c.baseId]?.unit) addType(CARD_BY_ID[c.baseId].unit);
        for (const group of c.groups || []) addType(group.unit);
        if (c.unit) addType(c.unit);
        if (c.spell && c.spell.unit) addType(c.spell.unit);
        if (c.spell) this.fx.props.prepare(c.baseId || c.id);
      }
    }
    const scene = this.stage.scene;
    const temp = [];
    try {
      for (const t of types) {
        for (const team of [0, 1]) {
          const v = createEntityView(t, team);
          v.root.position.set(0, -50, 0);       // far below the island: compiled, never seen
          scene.add(v.root);
          temp.push(v);
        }
      }
      this.stage.renderer.compile(scene, this.stage.camera);
    } catch (err) {
      console.warn('[battle] prewarm failed', err);
    }
    for (const v of temp) { scene.remove(v.root); v.dispose(); }
  }

  /** Remove every view and effect. Safe to call at any time. */
  cleanup() {
    if (this.world && !this.online) this.learning.endSolo();
    for (const move of this.pendingMoves.values()) this.clearPlacement(move.placement);
    this.pendingMoves.clear();
    this.upgradeSeq = null;
    const scene = this.stage.scene;
    for (const rec of this.views.values()) {
      scene.remove(rec.view.root);
      rec.view.dispose();
    }
    this.views.clear();
    this.rings.begin(0);
    for (const rec of this.dying) { scene.remove(rec.view.root); rec.view.dispose(); }
    this.dying.length = 0;
    for (const r of this.ruins) scene.remove(r);
    this.ruins.length = 0;
    this.fx.reset();
    this.lesson = null;
    this.overlay.reset();
    this.player = PLAYER;
    this.online = null;
    this.world = null;
    this.bot = null;
    this.autoBot = null;
    this.running = false;
  }

  canPlayerAct() {
    return !!this.world && this.running && !this.ended && !this.autoBot && !this.world.choosing;
  }

  /** Try to play a card for the local player. Gives UI/audio feedback either way. */
  playCard(handIndex, x, z) {
    if (!this.canPlayerAct()) return false;
    const res = this.world.canPlay(this.player, handIndex, x, z);
    if (!res.ok) {
      this.ui.flashCard(handIndex, 'denied');
      this.audio.play('error');
      if (res.reason === 'aether') this.ui.hint('Not enough elixir yet');
      if (res.reason === 'space') this.ui.hint('No free deployment tile');
      return false;
    }
    if (this.online) {
      const command = { type: 'card', card: res.card.id, index: handIndex, x, z };
      if (res.card.dualForm) command.boosted = res.cost === res.card.dualForm.cost;
      const seq = this.online.send(command);
      if (!seq) return false;
      const move = { handIndex, card: res.card, cost: res.cost,
        signal: this.lesson && describeMove(this.world, this.player, handIndex, res, this.lesson.head) };
      this.pendingMoves.set(seq, move);
      this.world.spend(this.player, move);
      this.refreshHud(false);
      this.world.previewFlight(seq, this.player, res);
      move.placement = this.startPlacement(res, handIndex);
      const sounds = [{ type: 'cardPlayed', cardId: res.deployment.id, team: this.player, x: res.x }];
      if (res.deployment.type === 'spell') sounds.push({ type: 'spellCast', team: this.player, x: res.x });
      this.audio.handleEvents(sounds, this.world, this.player);
    } else {
      const signal = this.lesson && describeMove(this.world, this.player, handIndex, res, this.lesson.head);
      if (!this.world.playCard(this.player, handIndex, x, z)) return false;
      this.lesson?.record(signal);
    }
    this.ui.flashCard(handIndex, 'played');
    this.ui.hint(null);
    return true;
  }

  // These views are local to the renderer. The server supplies every actual
  // entity, including its ID, final placement, and the tick it can start acting.
  startPlacement(move, handIndex) {
    const card = move.deployment;
    if (card.type === 'spell' || UNITS[card.unit].deployAnywhere) {
      // Acknowledge the tapped tile while the server schedules its spell or tunnel.
      this.fx.shockwave(move.x, move.z, .9, ringColors[this.player].toArray(), .3);
      return;
    }
    const team = this.player, facing = team === PLAYER ? Math.PI : 0;
    const members = this.world.deploymentPositions(card, team, move.x, move.z);
    for (const member of members) {
      const def = UNITS[member.unit];
      member.rec = this.createView(member.unit, team, facing);
      member.rec.view.root.position.set(member.x, def.flying ? ARENA.FLY_HEIGHT : 0, member.z);
      member.duration = def.deployTime + member.delay;
    }
    const placement = { handIndex, cardId: card.id, members, age: 0 };
    this.animatePlacement(placement, 0, 0);
    return placement;
  }

  animatePlacement(placement, dt, time) {
    placement.age += dt;
    const pose = this.deployPose ??= { ...IDLE_STATE, state: 'deploy' };
    pose.time = time;
    pose.stateTime = placement.age;
    for (const { rec, duration } of placement.members) {
      pose.deployFrac = duration > 0 ? Math.min(1, placement.age / duration) : 1;
      rec.view.update(dt, pose);
    }
  }

  settlePlacement(packet, p) {
    // Direct deployments emit cardPlayed followed by each formation member's
    // spawn. If history expired on reconnect, rebuild from the current frame.
    const played = packet.events.findIndex(e => e.type === 'cardPlayed' && e.team === this.player &&
      e.handIndex === p.handIndex && e.cardId === p.cardId);
    if (played < 0) return;
    for (let i = 0; i < p.members.length; i++) {
      const member = p.members[i];
      const spawn = packet.events[played + 1 + i];
      if (spawn?.type !== 'spawn' || spawn.team !== this.player || spawn.entType !== member.unit) break;
      const e = this.world.getEntity(spawn.id);
      if (!e || e.cardId !== p.cardId || this.views.has(e.id)) continue;
      const rec = member.rec;
      rec.x = e.x; rec.y = e.y; rec.z = e.z;
      const left = e.deployLeft;
      if (left > 0) rec.deployLead = Math.min(1, Math.max(0, (p.age - (e.deployTime - left)) / left));
      this.views.set(e.id, rec);
      member.rec = null;
    }
  }

  clearPlacement(placement) {
    if (!placement) return;
    for (const { rec } of placement.members) {
      if (!rec) continue;
      this.stage.scene.remove(rec.view.root);
      rec.view.dispose();
    }
  }

  surrender() {
    if (!this.world || this.ended) return;
    if (this.online) { this.online.surrender(); return; }
    this.surrendered = true;
    this.finish({ winner: ENEMY, stars: [this.world.players[0].stars, this.world.players[1].stars], reason: 'surrender' });
  }

  // ───────────────────────── per frame ─────────────────────────

  update(dt, time) {
    const world = this.world;
    if (!world) return;

    if (this.intro > 0) {
      this.intro -= dt;
      if (this.intro <= 0) {
        this.running = true;
        this.ui.banner('BATTLE!', { kind: 'good', duration: .68 });
        this.audio.play('start');
      }
    }

    if (this.online) {
      if (!world.choosing) world.updateMovement(dt);
      if (this.running && !world.choosing) {
        const before = Math.floor(world.players[this.player].aether);
        world.refillElixir(this.player);
        const balance = world.players[this.player].aether;
        if (before !== Math.floor(balance)) this.refreshHud(false);
        else this.ui.setAether(balance, MATCH.AETHER_MAX);
      }
      for (const move of this.pendingMoves.values()) {
        if (move.placement) this.animatePlacement(move.placement, dt, time);
      }
      this.alpha = Math.min(1, this.alpha + dt / this.snapshotInterval);
    } else if (this.running) {
      this.acc += dt * this.speed;
      let steps = 0;
      while (this.acc >= SIM_DT && steps < MAX_STEPS_PER_FRAME * Math.max(1, this.speed)) {
        if (world.phase !== 'ended' && !world.choosing) {
          this.bot.update(SIM_DT);
          if (this.autoBot) this.autoBot.update(SIM_DT);
        }
        world.step(SIM_DT);
        this.acc -= SIM_DT;
        steps++;
      }
      if (this.acc >= SIM_DT) this.acc = 0;   // drop the backlog after a long stall
      const events = world.drainEvents();
      if (events.length) this.handleEvents(events);
      this.alpha = world.phase === 'ended' ? 1 : this.acc / SIM_DT;
    } else {
      this.alpha = 1;
    }

    this.syncViews(dt, time, this.alpha);
    this.fx.sync(world, this.alpha, time);
    if (!this.online) this.refreshHud(false);
  }

  refreshHud(force) {
    const world = this.world;
    if (!world) return;
    const p = world.players[this.player];
    this.ui.setAether(p.aether, MATCH.AETHER_MAX);
    this.ui.setAbilities(world.abilities(this.player));
    this.ui.setTimer(world.timeLeft, world.phase);
    const sig = p.hand.join(',') + '|' + p.next;
    if (force || sig !== this.handSig) {
      this.handSig = sig;
      this.ui.setHand(p.hand, p.next);
    }
    const costs = p.hand.map(id => world.cardCost(this.player, CARD_BY_ID[id]));
    const cycles = p.hand.map(id => {
      const card = CARD_BY_ID[id];
      if (card.variant !== 'evolution') return null;
      const played = p.cycles[id] || 0;
      return played >= card.cycles ? 'READY' : `${played}/${card.cycles}`;
    });
    this.ui.setHandCosts(costs, cycles);
    this.ui.setChaos(world.phase === 'ended' ? null : p.chaos, world.time, this.upgradeSeq || this.autoBot, p.hand);
    if (force) this.ui.setStars(world.players[this.player].stars, world.players[1 - this.player].stars);
  }

  createView(type, team, facing) {
    const view = createEntityView(type, team);
    const kind = UNITS[type].kind;
    const base = kind === 'unit' ? UNIT_VISUAL_SCALE : 1;
    if (kind === 'unit') view.root.scale.setScalar(base);
    view.root.rotation.y = kind === 'unit' ? facing : team === PLAYER ? Math.PI : 0;
    this.stage.scene.add(view.root);
    return { view, yaw: facing, kind, base, motion: newMotion() };
  }

  syncViews(dt, time, alpha) {
    const world = this.world;
    const scene = this.stage.scene;
    const stamp = ++this.stamp;
    const s = this.anim;
    s.time = time;
    const reduced = this.stage.reducedMotion;
    const ahead = this.online ? Math.min(.1, world.elapsedSinceFrame || 0) : alpha * SIM_DT;
    const motionDt = world.choosing ? 0 : dt * this.speed;

    const ents = world.entities;
    this.rings.begin(ents.length);
    for (let i = 0; i < ents.length; i++) {
      const e = ents[i];
      let rec = this.views.get(e.id);
      if (!rec) {
        rec = this.createView(e.type, e.team, e.facing);
        this.views.set(e.id, rec);
      }
      rec.stamp = stamp;

      const x = e.drawX ?? e.px + (e.x - e.px) * alpha;
      const z = e.drawZ ?? e.pz + (e.z - e.pz) * alpha;
      const y = e.drawY ?? e.py + (e.y - e.py) * alpha;
      rec.x = x; rec.y = y; rec.z = z;
      const root = rec.view.root;
      root.visible = e.state !== 'getaway';
      if (!root.visible) continue;
      root.position.set(x, y, z);
      let dep = 1;
      if (e.deployLeft > 0 && e.deployTime > 0) {
        const elapsed = this.online && !(e.frozen > 0 || e.stunned > 0) ? Math.min(.1, world.elapsedSinceFrame) : 0;
        dep = Math.max(0, Math.min(1, 1 - (e.deployLeft - elapsed) / e.deployTime));
        // Taper the local head start to zero at the authoritative end of deploy.
        if (this.online) dep = rec.deployShown = Math.max(rec.deployShown || 0, dep + (1 - dep) * (rec.deployLead || 0));
      }
      if (e.kind === 'unit') {
        rec.yaw = dampAngle(rec.yaw, e.drawFacing ?? e.facing, 16, dt);
        root.rotation.y = rec.yaw;
        if (dep > 0.05) {
          const radius = Math.max(0.3, e.radius * UNIT_VISUAL_SCALE * 1.05);
          this.rings.add(e.team, x, z, radius * (0.6 + 0.4 * dep));
        }
      }

      const def = e.def;
      s.state = e.state;
      s.stateTime = e.stateTime;
      s.deployFrac = dep;
      s.moveSpeed = e.drawSpeed ?? e.speedNow ?? 0;
      s.attackT = attackTime(rec.motion, e, motionDt, ahead);
      s.windup = Math.max(.04, def.windup || 0);
      s.hitSpeed = def.hitSpeed || 1;
      s.hpFrac = e.maxHp > 0 ? e.hp / e.maxHp : 1;
      s.frozen = e.frozen > 0;
      s.stunned = e.stunned > 0;
      s.slowed = e.slowT > 0;
      s.hasted = e.hasteT > 0 || e.championState === 'rage';
      s.cloaked = e.championState === 'cloak';
      const cast = def.ability?.cast && world.pending.find(p => p.kind === 'championCast' && p.targetId === e.id);
      s.casting = cast ? 1 - cast.timeLeft / cast.duration : 0;
      s.active = e.active !== false;
      s.lifeFrac = e.lifeMax > 0 ? Math.max(0, e.lifeLeft / e.lifeMax) : 1;
      s.charged = !!e.charged;
      s.hop = e.hop || 0;
      s.shieldFrac = e.maxShield > 0 ? Math.max(0, e.shield / e.maxShield) : 0;
      s.rampT = e.rampT || 0;
      s.beam = !!e.beam;
      s.aimYaw = null;
      if (e.targetId) {
        const t = world.getEntity(e.targetId);
        if (t) s.aimYaw = Math.atan2((t.drawX ?? t.x) - x, (t.drawZ ?? t.z) - z);
      }
      sampleMotion(rec.motion, s, motionDt, (e.drawFacing ?? e.facing) - rec.yaw, reduced);
      rec.view.update(world.choosing ? 0 : dt, s);
      if (!reduced && e.kind === 'unit' && !e.flying && (rec.motion.landed || rec.motion.step)) {
        this.fx.footfall(e, x, z, rec.motion.landed);
      }
    }

    this.rings.finish();

    // Entities that left the simulation this frame start their exit animation.
    for (const [id, rec] of this.views) {
      if (rec.stamp !== stamp) {
        this.views.delete(id);
        rec.t = 0;
        rec.dur = rec.kind === 'tower' ? .74 : rec.kind === 'building' ? .47 : .295;
        this.dying.push(rec);
      }
    }
    for (let i = this.dying.length - 1; i >= 0; i--) {
      const rec = this.dying[i];
      rec.t += dt;
      const k = Math.min(1, rec.t / rec.dur);
      const root = rec.view.root;
      exitPose(rec, k, reduced);
      if (k >= 1) {
        scene.remove(root);
        rec.view.dispose();
        this.dying.splice(i, 1);
      }
    }
  }

  // ───────────────────────── events ─────────────────────────

  handleEvents(events) {
    const world = this.world;
    const { ui, stage, audio } = this;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      switch (ev.type) {
        case 'shoot':
        case 'impact': {
          const actor = this.views.get(ev.type === 'shoot' ? ev.id : ev.sourceId);
          if (actor) actor.motion.release = true;
          break;
        }
        case 'damage': {
          const rec = this.views.get(ev.id);
          if (rec) {
            rec.view.flash();
            reactToHit(rec.motion, ev.amount, world.getEntity(ev.id)?.maxHp || ev.amount);
          }
          break;
        }
        case 'towerDown': {
          const origin = stage.worldToScreen(ev.x, 2.7, ev.z);
          ui.setStars(world.players[this.player].stars, world.players[1 - this.player].stars, origin);
          stage.shake(ev.slot === 'citadel' ? 1.0 : 0.65, ev.slot === 'citadel' ? 0.9 : 0.6);
          const ruin = createRuinView(ev.slot === 'citadel' ? 'citadel' : 'spire', ev.team);
          ruin.position.set(ev.x, 0, ev.z);
          ruin.rotation.y = ev.team === PLAYER ? Math.PI : 0;
          stage.scene.add(ruin);
          this.ruins.push(ruin);
          if (ev.slot !== 'citadel') {
            if (ev.team !== this.player) ui.banner('TOWER DESTROYED', { kind: 'good', sub: 'Deploy farther up this lane', duration: 1.25 });
            else ui.banner('TOWER LOST', { kind: 'bad', sub: 'Your King Tower is active', duration: 1.25 });
          }
          break;
        }
        case 'citadelWake':
          if (ev.team !== this.player && !events.some(other => other.type === 'towerDown' && other.team === ev.team)) {
            ui.banner('KING TOWER ACTIVE', { kind: 'info', duration: 1.2 });
          }
          break;
        case 'phase':
          if (ev.phase === 'surge') ui.banner('DOUBLE ELIXIR', { kind: 'surge', sub: 'Elixir flows twice as fast' });
          else if (ev.phase === 'overtime') ui.banner('OVERTIME', { kind: 'overtime', sub: 'Sudden death — next tower wins' });
          audio.music(ev.phase);
          break;
        case 'spellImpact':
          if (ev.kind === 'comet') stage.shake(0.5, 0.4);
          else if (ev.kind === 'skyfork') stage.shake(0.3, 0.25);
          break;
        case 'landing':
          stage.shake(0.55, 0.45);
          break;
        case 'blast':
          stage.shake(0.6, 0.45);
          break;
        case 'end':
          this.finish(ev);
          break;
        default:
          break;
      }
    }
    this.fx.handleEvents(events, world);
    this.overlay.handleEvents(events, world);
    // The local player already heard placement and launch on release.
    const sounds = this.online && events.some(e => e.type === 'cardPlayed' && e.team === this.player)
      ? events.filter(e => e.team !== this.player || (e.type !== 'cardPlayed' && e.type !== 'spellCast')) : events;
    audio.handleEvents(sounds, world, this.player);
  }

  finish(ev) {
    if (this.ended) return;
    this.ended = true;
    const world = this.world;
    const outcome = ev.winner === this.player ? 'win' : ev.winner === 1 - this.player ? 'lose' : 'draw';
    if (!this.online) this.learning.endSolo();
    const gradient = this.lesson?.finish(outcome,ev.reason);
    if (gradient) void this.learning.learn(gradient);
    this.ui.setStars(world.players[this.player].stars, world.players[1 - this.player].stars);
    if (this.surrendered) this.running = false;
    this.onEnd({
      outcome,
      reason: ev.reason,
      stars: [ev.stars[this.player], ev.stars[1 - this.player]],
      stats: world.stats ? { ...world.stats[this.player] } : {},
      surrendered: this.surrendered || ev.reason === 'surrender' || ev.reason === 'disconnect',
    });
  }
}
