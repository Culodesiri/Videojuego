// Economy and upgrades are local to a single survival run.
export class SurvivalShop {
  constructor(player) {
    this.player = player;
    this.money = 0;
    this.open = false;
    this.counts = {};
    this.initial = { hp: player.maxHp, attack: player.base.attack, defense: player.base.defense };
    this.items = [
      ['heal', 'Píldora medicinal', 'Recupera 25 % de vida', 40, 2],
      ['chakra', 'Píldora de chakra', 'Recupera 35 % de chakra', 35, 2],
      ['attack', 'Entrenamiento físico', '+3 % de ataque base (máx. 15 %)', 65, 5],
      ['defense', 'Armadura shinobi', '+3 % de defensa base (máx. 15 %)', 65, 5],
      ['hp', 'Resistencia Uzumaki', '+5 % de vida máxima base (máx. 20 %)', 80, 4],
      ['capacity', 'Control de chakra', '+5 de chakra máximo (máx. +20)', 70, 4],
      ['ultimate', 'Concentración', '+5 % de carga de ulti (máx. 15 %)', 90, 3]
    ];
  }
  reward(elite) { this.money += elite ? 50 : 35; }
  visit() { this.open = true; this.counts.heal = this.counts.chakra = 0; this.render(); }
  close() { this.open = false; }
  price(item) { return item[3] + (['heal', 'chakra'].includes(item[0]) ? 0 : 20 * (this.counts[item[0]] || 0)); }
  available(item) {
    const [id, , , , limit] = item;
    return this.open && (this.counts[id] || 0) < limit && this.money >= this.price(item) &&
      !(id === 'heal' && this.player.hp >= this.player.maxHp) && !(id === 'chakra' && this.player.chakra >= this.player.maxChakra);
  }
  buy(id) {
    const item = this.items.find(x => x[0] === id);
    if (!item || !this.available(item)) return false;
    this.money -= this.price(item);
    const n = this.counts[id] = (this.counts[id] || 0) + 1;
    const p = this.player;
    if (id === 'heal') p.heal(Math.round(p.maxHp * .25));
    if (id === 'chakra') p.gainChakra(Math.round(p.maxChakra * .35));
    if (id === 'attack' || id === 'defense') p.base[id] = this.initial[id] * (1 + .03 * n);
    if (id === 'hp') { const old = p.maxHp; p.maxHp = Math.round(this.initial.hp * (1 + .05 * n)); p.heal(p.maxHp - old); }
    if (id === 'capacity') { p.maxChakra += 5; p.gainChakra(5); }
    if (id === 'ultimate') p.ultimateRate = 1 + .05 * n;
    this.render(`${item[1]} adquirido.`);
    return true;
  }
  render(message = '') {
    const p = this.player;
    document.getElementById('shop-balance').textContent = `🪙 ${this.money} Ryō`;
    document.getElementById('shop-stats').textContent = `Vida ${p.hp}/${p.maxHp} · Chakra ${p.chakra}/${p.maxChakra} · Ataque ${p.base.attack.toFixed(1)} · Defensa ${p.base.defense.toFixed(1)}`;
    document.getElementById('shop-message').textContent = message;
    const holder = document.getElementById('shop-items');
    holder.replaceChildren();
    for (const item of this.items) {
      const [id, name, description, , limit] = item;
      const n = this.counts[id] || 0;
      const card = document.createElement('div'); card.className = 'shop-item';
      const title = document.createElement('h3'); title.textContent = name;
      const desc = document.createElement('p'); desc.textContent = description;
      const level = document.createElement('small'); level.textContent = `${n}/${limit}${['heal', 'chakra'].includes(id) ? ' por visita' : ' niveles'}`;
      const button = document.createElement('button'); button.className = 'primary';
      button.textContent = n >= limit ? 'Límite alcanzado' : `${this.price(item)} Ryō · Comprar`;
      button.disabled = !this.available(item); button.onclick = () => this.buy(id);
      card.append(title, desc, level, button); holder.append(card);
    }
  }
}
