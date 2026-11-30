import { Skill } from './Skill.js';

// Combat state of one character: life, chakra, buffs and status effects.
export class Fighter {
  constructor(data, skills, hpScale = 1) {
    this.data = data;
    this.passive = data.passive || {};
    this.passiveId = this.passive.id;
    this.name = data.name;
    this.symbol = data.symbol;
    this.image = data.image;
    this.colors = data.colors;
    this.skills = skills;
    this.maxHp = Math.round(data.stats.hp * hpScale);
    this.maxChakra = data.stats.chakra;
    this.base = { attack: data.stats.attack, defense: data.stats.defense, speed: data.stats.speed };
    this.resetState();
  }

  static fromData(data, game, hpScale = 1) {
    const skills = [...data.skills, ...game.common].map((id) => new Skill(id, game.skills[id]));
    return new Fighter(data, skills, hpScale);
  }

  resetState() {
    this.hp = this.maxHp;
    this.chakra = this.maxChakra;
    this.clearStatus();
    this.resetUltimate();
  }

  resetUltimate() { this.ultimate = 0; this.ultimateUsed = false; this.passiveTurns = 0; this.revived = false; }
  gainUltimate(n) { if (!this.ultimateUsed) this.ultimate = Math.min(100, this.ultimate + n * (this.ultimateRate || 1) * (this.passiveId === "kaguya" ? 1.15 : 1)); }

  clearStatus() {
    this.buffs = [];
    this.burn = null;
    this.stunned = false;
    this.stunResist = 0;
    this.guarding = false;
  }

  get alive() { return this.hp > 0; }

  stat(name) {
    const bonus = this.buffs.filter((b) => b.stat === name).reduce((sum, b) => sum + b.amount, 0);
    let extra = 0;
    if (name === 'attack') {
      const ratio = this.hp / this.maxHp;
      if (this.passiveId === 'naruto' && ratio < .30) extra = .15;
      if (this.passiveId === 'madara' && ratio < .50) extra = .12;
      if (this.passiveId === 'gai' && ratio < .25) extra = .20;
      if (this.passiveId === 'lee') extra = Math.min(.15, this.passiveTurns * .03);
    }
    return this.base[name] * (1 + bonus) * (1 + extra);
  }

  skillCost(skill) { return this.passiveId === "kakashi" ? Math.round(skill.cost * .9) : skill.cost; }
  canUse(skill) { return !!skill && this.chakra >= this.skillCost(skill) && (!skill.ultimate || (!this.ultimateUsed && this.ultimate >= 100)); }
  takeDamage(amount) { this.hp = Math.max(0, this.hp - amount); if (!this.hp && this.passiveId === "orochimaru" && !this.revived) { this.revived = true; this.hp = Math.max(1, Math.round(this.maxHp * .1)); } this.gainUltimate(Math.min(20, Math.ceil(amount / 4))); }
  heal(amount) { this.hp = Math.min(this.maxHp, this.hp + amount); }
  gainChakra(amount) { this.chakra = Math.min(this.maxChakra, this.chakra + amount); }
  addBuff(stat, amount, turns) { this.buffs.push({ stat, amount, turns }); }

  // Permanent upgrades (used by the story mode): +10% attack is boostStat('attack', 0.1).
  boostStat(stat, ratio) { this.base[stat] *= 1 + ratio; }

  boostMaxHp(ratio) {
    this.maxHp = Math.round(this.maxHp * (1 + ratio));
    this.hp = this.maxHp;
  }

  tickBuffs() {
    this.buffs.forEach((b) => b.turns--);
    this.buffs = this.buffs.filter((b) => b.turns > 0);
  }

  recoverBetweenFights() {
    this.heal(Math.round(this.maxHp * 0.8));
    this.chakra = this.maxChakra;
    this.clearStatus();
  }

  snapshot() {
    return {
      hp: this.hp, maxHp: this.maxHp, chakra: this.chakra, maxChakra: this.maxChakra,
      ultimate: this.ultimate, ultimateUsed: this.ultimateUsed, buffs: this.buffs.map((b) => b.stat), burning: !!this.burn, stunned: this.stunned
    };
  }
}
