// Independent, persistent record of earned feats. Testing unlocks do not count as boss victories.
export class Achievements {
  constructor(game, stories) {
    this.game = game;
    this.key = 'shinobi.scrolls.v1';
    this.endings = Object.entries(stories).flatMap(([id, story]) => {
      const titles = new Set();
      const walk = x => { if (!x || typeof x !== 'object') return; if (x.type === 'ending') titles.add(x.title); Object.values(x).forEach(walk); };
      walk(story); return [...titles].map(title => ({ id, title }));
    });
    this.reset(false);
    try { const saved = JSON.parse(localStorage.getItem(this.key)); if (saved) this.s = { ...this.s, ...saved }; } catch { }
    this.defs = [
      ['D', 'Primer paso', 'Gana un combate', () => this.s.wins, 1],
      ['D', 'Voluntad de fuego', 'Gana 10 combates', () => this.s.wins, 10],
      ['D', 'Poder oculto', 'Ejecuta una técnica definitiva', () => this.s.ultis, 1],
      ['D', 'Primera crónica', 'Descubre un final de historia', () => this.s.finals.length, 1],
      ['C', 'Camino del guerrero', 'Gana 25 combates', () => this.s.wins, 25],
      ['C', 'Campeón de la arena', 'Supera los cinco rivales del torneo', () => this.s.tournaments, 1],
      ['C', 'Maestro del chakra', 'Ejecuta 10 técnicas definitivas', () => this.s.ultis, 10],
      ['C', 'Contra todo pronóstico', 'Gana con un 10 % de vida o menos', () => this.s.close, 1],
      ['B', 'Cazador de leyendas', 'Derrota a un jefe secreto', () => this.s.bosses.length, 1],
      ['B', 'Veterano shinobi', 'Gana 50 combates', () => this.s.wins, 50],
      ['B', 'Caminos cruzados', 'Descubre 12 finales distintos', () => this.s.finals.length, 12],
      ['B', 'Versatilidad', 'Gana con 8 personajes distintos', () => this.s.fighters.length, 8],
      ['A', 'Sombras vencidas', 'Derrota a cuatro jefes secretos distintos', () => this.s.bosses.length, 4],
      ['A', 'Cronista de Konoha', 'Completa la historia de cada personaje al menos una vez', () => new Set(this.s.finals.map(x => JSON.parse(x)[0])).size, 16],
      ['A', 'Maestro de técnicas', 'Ejecuta 30 técnicas definitivas', () => this.s.ultis, 30],
      ['A', 'Cien batallas', 'Gana 100 combates', () => this.s.wins, 100],
      ['S', 'Ocho leyendas', 'Derrota a los ocho jefes secretos', () => this.s.bosses.length, 8],
      ['S', 'Todos los caminos', 'Descubre todos los finales distintos', () => this.s.finals.length, this.endings.length],
      ['S', 'Maestro shinobi', 'Gana con los 16 personajes', () => this.s.fighters.length, 16],
      ['S', 'Rey de la arena', 'Supera cinco torneos completos, incluyendo el jefe si aparece', () => this.s.champions, 5],
      ['C', 'Resistencia shinobi', 'Supera 5 combates seguidos en supervivencia', () => this.s.survivalBest, 5],
      ['A', 'Voluntad inquebrantable', 'Supera 10 combates seguidos en supervivencia', () => this.s.survivalBest, 10],
      ['S', 'El último shinobi', 'Supera 20 combates seguidos en supervivencia', () => this.s.survivalBest, 20]
    ];
    this.update(false);
  }
  reset(save = true) { this.s = { survivalBest: 0, wins: 0, ultis: 0, tournaments: 0, champions: 0, close: 0, bosses: [], fighters: [], finals: [], earned: [] }; if (save) this.save(); }
  save() { try { localStorage.setItem(this.key, JSON.stringify(this.s)); } catch { } }
  add(list, value) { if (!this.s[list].includes(value)) this.s[list].push(value); }
  round(events, winner, battle) {
    this.s.ultis += events.filter(e => e.type === 'ultimate' && e.side === 'player').length;
    if (winner === 'player') { this.s.wins++; this.add('fighters', battle.player.data.id); if (battle.player.hp / battle.player.maxHp <= .1) this.s.close = 1; }
    this.update();
  }
  ending(id, title) { this.add('finals', JSON.stringify([id, title])); this.update(); }
  update(notify = true) {
    const newly = [];
    this.defs.forEach((d, i) => { if (d[3]() >= d[4] && !this.s.earned.includes(i)) { this.s.earned.push(i); newly.push(d[1]); } });
    if (!this.defs.every((_, i) => this.s.earned.includes(i))) this.s.earned = this.s.earned.filter(x => x !== 'master');
    if (this.defs.every((_, i) => this.s.earned.includes(i)) && !this.s.earned.includes('master')) { this.s.earned.push('master'); newly.push('Pergamino de los Seis Caminos'); }
    this.save();
    if (notify && newly.length) { const toast = document.getElementById('scroll-toast'); toast.textContent = '📜 Pergamino desbloqueado: ' + newly.join(' · '); toast.hidden = false; clearTimeout(this.timer); this.timer = setTimeout(() => toast.hidden = true, 4500); }
  }
  render() {
    const n = this.defs.filter((_, i) => this.s.earned.includes(i)).length;
    document.getElementById('scroll-progress').textContent = `${n} / ${this.defs.length} pergaminos · ${this.s.finals.length} / ${this.endings.length} finales`;
    const list = document.getElementById('scroll-list'); list.replaceChildren();
    const card = (rank, title, desc, value, max, done) => { const el = document.createElement('article'); el.className = 'scroll-card rank-' + rank + (done ? ' earned' : ''); const icon = document.createElement('span'); icon.className = 'scroll-icon'; icon.textContent = '忍'; const body = document.createElement('div'); const h = document.createElement('h3'); h.textContent = title; const p = document.createElement('p'); p.textContent = desc; const bar = document.createElement('progress'); bar.max = max; bar.value = Math.min(value, max); const small = document.createElement('small'); small.textContent = done ? 'Desbloqueado' : `${Math.min(value, max)} / ${max}`; body.append(h, p, bar, small); el.append(icon, body); list.append(el); };
    card('X', 'Pergamino de los Seis Caminos', 'Consigue todos los demás pergaminos', n, this.defs.length, this.s.earned.includes('master'));
    this.defs.forEach((d, i) => card(d[0], d[1], `Rango ${d[0]} · ${d[2]}`, d[3](), d[4], this.s.earned.includes(i)));
    const gallery = document.getElementById('ending-gallery'); gallery.replaceChildren();
    for (const [id, story] of Object.entries(this.game.story.stories)) { const row = document.createElement('p'); const c = [...this.game.data.characters, ...this.game.data.unlockables].find(c => c.id === id); const titles = this.endings.filter(e => e.id === id); row.textContent = (this.game.unlocked.has(id) || this.game.data.characters.some(c => c.id === id) ? c.name : '???') + ' · ' + titles.map(e => this.s.finals.includes(JSON.stringify([id, e.title])) ? e.title : '🔒 Final oculto').join(' / '); gallery.append(row); }
  }
}
