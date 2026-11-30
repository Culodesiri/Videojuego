// Read-only encyclopedia: uses the same data and costs as playable fighters.
import { Fighter } from './Fighter.js';
export class Codex {
  constructor(game) {
    this.game = game;
    this.$ = id => document.getElementById(id);
    this.$('codex-search').addEventListener('input', () => this.render());
  }
  open() {
    this.$('codex-search').value = '';
    this.$('codex-detail').hidden = true;
    this.$('codex-detail').replaceChildren();
    this.render();
  }
  render() {
    const { data, unlocked } = this.game;
    const available = [...data.characters, ...data.unlockables.filter(c => unlocked.has(c.id))];
    const query = this.$('codex-search').value.toLocaleLowerCase().trim();
    const holder = this.$('codex-roster');
    holder.replaceChildren();
    this.$('codex-count').textContent = `${available.length} / ${data.characters.length + data.unlockables.length} fichas disponibles`;
    for (const c of available.filter(c => c.name.toLocaleLowerCase().includes(query))) {
      const button = document.createElement('button');
      button.className = 'codex-card';
      button.innerHTML = `<div class="portrait"></div><strong>${c.name}</strong>`;
      this.game.ui.renderPortrait(button.querySelector('.portrait'), c);
      button.onclick = () => this.detail(c);
      holder.append(button);
    }
    if (!query) for (const c of data.unlockables.filter(c => !unlocked.has(c.id))) {
      const locked = document.createElement('div'); locked.className = 'codex-card codex-locked';
      locked.textContent = '🔒 ???'; holder.append(locked);
    }
    if (!holder.children.length) holder.textContent = 'No hay personajes disponibles con ese nombre.';
  }
  detail(c) {
    const f = Fighter.fromData(c, this.game.data);
    const panel = this.$('codex-detail');
    panel.hidden = false;
    const labels = { damage: 'Ataque', buff: 'Mejora', heal: 'Curación', guard: 'Defensa', focus: 'Concentración' };
    const skillCard = s => `<div class="codex-skill ${s.ultimate ? 'codex-ultimate' : ''}"><h4>${s.fx || '忍'} ${s.name}</h4><small>${s.ultimate ? 'Técnica definitiva · 100 % de energía · 1 uso por combate' : labels[s.type] || s.type} · Chakra: ${f.skillCost(s)}</small><p>${s.desc || ''}</p><small>${s.type === 'damage' ? `Potencia base: ${s.power} · Precisión base: ${s.acc}%` : s.type === 'heal' ? `Curación base: ${s.power} PV` : ''}${s.selfDamage ? ` · Daño propio: ${s.selfDamage} PV` : ''}</small></div>`;
    panel.innerHTML = `<header class="codex-header"><div class="portrait"></div><div><h2>${c.name}</h2><p>Vida ${c.stats.hp} · Chakra ${c.stats.chakra}</p><p>Ataque ${c.stats.attack} · Defensa ${c.stats.defense} · Velocidad ${c.stats.speed}</p></div></header><div class="codex-passive"><h3>Pasiva: ${c.passive?.name || 'Ninguna'}</h3><p>${c.passive?.desc || ''}</p></div><h3>Técnicas propias</h3><div class="codex-skills">${f.skills.filter(s => !this.game.data.common.includes(s.id)).map(skillCard).join('')}</div><h3>Acciones comunes</h3><div class="codex-skills">${f.skills.filter(s => this.game.data.common.includes(s.id)).map(skillCard).join('')}</div><p class="codex-note">Valores de la versión jugable. El daño final depende del combate, las defensas y las pasivas.</p>`;
    this.game.ui.renderPortrait(panel.querySelector('.portrait'), c);
    panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}
