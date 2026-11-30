// Pure battle rules. Each round returns an ordered list of events (with state snapshots)
// so the UI can replay them step by step without knowing any rule.
export class BattleSystem {
  constructor(player, enemy, ai, rng = Math.random) {
    this.player = player;
    this.enemy = enemy;
    this.ai = ai;
    this.rng = rng;
    this.round = 0;
    this.damageDealt = 0;
    this.secondPhase = false;
    this.finalPhase = false;
    this.secret = enemy.data.id === "secret";
    this.charging = false;
    this.exposed = false;
  }

  get state() { return { player: this.player.snapshot(), enemy: this.enemy.snapshot() }; }

  executeRound(playerSkill) {
    this.round++;
    const events = [];
    let enemySkill = this.ai.chooseSkill(this.enemy, this.player);
    const charged = this.secret && this.charging;
    const chargeNow = this.secret && !charged && this.round % (this.finalPhase ? 3 : 4) === 0;
    if (charged) enemySkill = this.enemy.skills.find(s => s.id === this.enemy.data.chargedSkill);
    else if (chargeNow) enemySkill = this.enemy.skills.find(s => s.type === 'focus');
    if (this.secret && playerSkill.type === 'guard' && !this.player.stunned) this.player.guarding = true;
    const turns = [[this.player, this.enemy, playerSkill], [this.enemy, this.player, enemySkill]];
    if (this.enemy.stat('speed') > this.player.stat('speed')) turns.reverse();

    for (const [actor, target, skill] of turns) {
      this.performTurn(actor, target, skill, events);
      if (!actor.alive || !target.alive) return this.finish(events);
    }
    for (const fighter of [this.player, this.enemy]) {
      this.endOfRound(fighter, events);
      if (!fighter.alive) break;
    }
    if (this.secret) {
      this.exposed = charged;
      this.charging = chargeNow;
      if (chargeNow) this.log(events, 'charge', this.enemy);
      if (charged) this.log(events, 'exposed', this.enemy);
    }
    return this.finish(events);
  }

  performTurn(actor, target, skill, events) {
    actor.guarding = false;
    if (actor.stunned) {
      actor.stunned = false;
      actor.stunResist = 2;
      this.log(events, 'stunned', actor);
      return;
    }
    if (!skill || (!actor.canUse(skill) && !(this.secret && actor === this.enemy && skill.id === actor.data.chargedSkill))) return;
    if (skill.ultimate) { actor.ultimateUsed = true; actor.ultimate = 0; this.log(events, "ultimate", actor, { skill }); }
    else actor.gainUltimate(skill.type === "damage" ? 18 : 10);
    actor.chakra = Math.max(0, actor.chakra - actor.skillCost(skill));
    this.log(events, 'use', actor, { skill });

    if (skill.type === 'guard') { actor.guarding = true; actor.gainChakra(10); }
    if (skill.type === 'focus') actor.gainChakra(35);
    if (skill.type === 'heal') {
      const before = actor.hp;
      actor.heal(skill.power);
      this.log(events, 'heal', actor, { amount: actor.hp - before });
    }
    if (skill.type === 'buff') {
      const fx = skill.effect;
      actor.addBuff(fx.stat, fx.amount, fx.turns);
      this.log(events, 'buff', actor, { stat: fx.stat });
    }
    if (skill.type === 'damage') this.attack(actor, target, skill, events);
    if (skill.selfDamage) {
      const amount = Math.min(skill.selfDamage, actor.hp - 1);
      actor.takeDamage(amount);
      this.log(events, 'recoil', actor, { amount });
    }
  }

  attack(actor, target, skill, events) {
    const exposedBoss = this.secret && target === this.enemy && this.exposed;
    if (!exposedBoss && this.rng() * 100 >= skill.acc) { this.log(events, 'miss', target); return; }

    const dodge = { sasuke: .10, obito: .12, minato: .15 }[target.passiveId] || 0;
    if (!exposedBoss && dodge && this.rng() < dodge) { this.log(events, 'passive', target, { detail: 'esquiva el ataque' }); return; }
    let damage = skill.power * (actor.stat('attack') / (target.stat('defense') * (actor.passiveId === 'pain' ? .85 : 1))) * (0.9 + this.rng() * 0.2);
    const crit = this.rng() < 0.1;
    if (crit) damage *= 1.5;
    if (target.passiveId === 'gaara') damage *= .88;
    if (target.guarding) damage *= 0.4;
    if (exposedBoss) damage *= 1.65;
    damage = Math.max(1, Math.round(damage));

    const revived = target.revived;
    target.takeDamage(damage);
    if (actor === this.player) this.damageDealt += damage;
    this.log(events, 'damage', target, { amount: damage, crit, skill });

    if (!revived && target.revived) this.log(events, 'passive', target, { detail: 'sobrevive al golpe mortal' });
    if (actor.passiveId === 'itachi' && target.alive && !target.stunned && !target.stunResist && this.rng() < .10) {
      target.stunned = true; this.log(events, 'passive', actor, { detail: 'aturde al rival' });
    }
    const fx = skill.effect;
    if (!fx || !target.alive) return;
    if (fx.kind === 'stun' && this.rng() < fx.chance && !target.stunned && target.stunResist === 0) {
      target.stunned = true;
      this.log(events, 'status', target, { status: 'stun' });
    }
    if (fx.kind === 'burn') {
      target.burn = { turns: fx.turns, damage: fx.damage };
      this.log(events, 'status', target, { status: 'burn' });
    }
  }

  endOfRound(fighter, events) {
    if (fighter.burn) {
      const revived = fighter.revived;
      fighter.takeDamage(fighter.burn.damage);
      if (!revived && fighter.revived) this.log(events, "passive", fighter, { detail: "sobrevive a las quemaduras" });
      this.log(events, 'burn', fighter, { amount: fighter.burn.damage });
      if (--fighter.burn.turns <= 0) fighter.burn = null;
    }
    if (!fighter.alive) return;
    fighter.passiveTurns++;
    const regen = { tsunade: .03, hashirama: .04 }[fighter.passiveId];
    if (regen && fighter.hp < fighter.maxHp) {
      const before = fighter.hp; fighter.heal(Math.round(fighter.maxHp * regen));
      this.log(events, 'passive', fighter, { detail: `recupera ${fighter.hp - before} de vida` });
    }
    if (fighter.passiveId === 'jiraiya') fighter.gainChakra(3);
    fighter.tickBuffs();
    fighter.gainChakra(8);
    if (fighter.stunResist > 0) fighter.stunResist--;
  }

  finish(events) {
    if (this.enemy.data.id === 'secret' && !this.secondPhase && this.enemy.alive && this.player.alive && this.enemy.hp <= this.enemy.maxHp / 2) {
      this.secondPhase = true;
      this.enemy.boostStat('attack', 0.15);
      this.enemy.stunned = false;
      this.enemy.stunResist = 2;
      this.enemy.gainChakra(40);
      this.log(events, 'awakening', this.enemy);
    }
    if (this.secret && !this.finalPhase && this.enemy.alive && this.player.alive && this.enemy.hp <= this.enemy.maxHp * 0.22) {
      this.finalPhase = true;
      this.enemy.boostStat('attack', 0.10);
      this.enemy.gainChakra(40);
      this.log(events, 'finalPhase', this.enemy);
    }
    this.log(events, 'roundEnd', this.player);
    const winner = !this.enemy.alive ? 'player' : !this.player.alive ? 'enemy' : null;
    return { events, winner };
  }

  log(events, type, actor, extra = {}) {
    events.push({ type, side: actor === this.player ? 'player' : 'enemy', name: actor.name, passiveName: actor.passive.name, ...extra, state: this.state });
  }
}
