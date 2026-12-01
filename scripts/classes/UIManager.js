import { portraits } from './Portraits.js';
// Everything that touches the DOM during menus and battles.
export class UIManager {
  constructor() {
    this.eventToken = 0;
    this.sceneBag = [];
    this.lastScene = null;
    this.screens = document.querySelectorAll('.screen');
    this.defaultFx = { buff: '✨', guard: '🛡️', focus: '💠' };
    document.addEventListener('keydown', (e) => {
      if (!this.$('screen-choice').classList.contains('active') && !this.$('screen-battle').classList.contains('active')) return;
      const selector = this.$('screen-choice').classList.contains('active') ? '#choice-options .choice' : '#skills .skill';
      document.querySelectorAll(selector)[Number(e.key) - 1]?.click();
    });
  }

  $(id) { return document.getElementById(id); }

  show(name) {
    this.$('btn-menu').hidden = name === 'title' || name === 'champion' || name === 'result';
    this.screens.forEach((s) => s.classList.toggle('active', s.id === `screen-${name}`));
  }

  renderRoster(characters, onPick, getSubtitle = () => '') {
    const holder = this.$('roster');
    holder.innerHTML = '';
    characters.forEach((c, index) => {
      const card = document.createElement('button');
      card.className = 'card';
      card.style.setProperty('--i', index);
      card.innerHTML = `<div class="portrait"></div><h3>${c.name}</h3>
        ${getSubtitle(c) ? `<p class="story-title">📖 ${getSubtitle(c)}</p>` : ''}
        ${c.passive ? `<p class="passive-info"><strong>Pasiva: ${c.passive.name}</strong><br>${c.passive.desc}</p>` : ""}
        <p>Vida ${c.stats.hp} · Ataque ${c.stats.attack}<br>Defensa ${c.stats.defense} · Velocidad ${c.stats.speed}</p>`;
      this.renderPortrait(card.querySelector('.portrait'), c);
      card.addEventListener('click', () => onPick(c));
      holder.appendChild(card);
    });
  }

  // Shows the character image; the kanji on a color gradient stays as fallback if the file is missing.
  renderPortrait(element, character) {
    element.style.background = `linear-gradient(135deg,${character.colors[0]},${character.colors[1]})`;
    element.textContent = character.symbol;
    const request = Symbol('portrait');
    element.portraitRequest = request;
    const data = character.data || character;
    const identity = data.unlockId || data.id;
    const paths = [...new Set([portraits[identity], character.image, data.image, data.imageFallback].filter(Boolean))];
    const load = (index) => {
      if (element.portraitRequest !== request || index >= paths.length) return;
      const image = new Image();
      image.alt = character.name;
      image.onload = () => {
        if (element.portraitRequest !== request) return;
        element.replaceChildren(image);
      };
      image.onerror = () => load(index + 1);
      image.src = paths[index];
    };
    load(0);
  }

  // Tournament path: the player, every rival in order (done / current / pending) and the trophy.
  renderBracket(player, opponents, current) {
    const holder = this.$('bracket');
    holder.innerHTML = '';
    const labels = { player: 'Tu shinobi', done: 'Vencido', current: '¡Ahora!', pending: 'Pendiente' };
    const entries = [{ character: player, state: 'player' }, ...opponents.map((character, i) => ({
      character, state: i < current ? 'done' : i === current ? 'current' : 'pending'
    }))];
    entries.forEach(({ character, state }, index) => {
      const node = document.createElement('div');
      node.className = `node ${state}`;
      node.style.setProperty('--i', index);
      const hidden = state === 'current' || state === 'pending';
      node.innerHTML = `<div class="portrait"></div><strong>${hidden ? '???' : character.name}</strong><small>${labels[state]}</small>`;
      if (hidden) {
        const portrait = node.querySelector('.portrait');
        portrait.textContent = '?';
        portrait.style.background = 'linear-gradient(135deg,#242638,#10111a)';
      } else this.renderPortrait(node.querySelector('.portrait'), character);
      holder.appendChild(node);
    });
    const trophy = document.createElement('div');
    trophy.className = 'node trophy';
    trophy.innerHTML = '<div class="portrait">🏆</div><strong>Campeón</strong>';
    holder.appendChild(trophy);
    this.$('bracket-info').textContent = `Combate ${current + 1} de ${opponents.length}: rival desconocido`;
  }

  nextScene() {
    if (!this.sceneBag.length) {
      this.sceneBag = ['forest','valley','ruins','desert','snow','rain','coast'];
      for (let i = this.sceneBag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.sceneBag[i], this.sceneBag[j]] = [this.sceneBag[j], this.sceneBag[i]];
      }
      if (this.sceneBag[0] === this.lastScene) this.sceneBag.push(this.sceneBag.shift());
    }
    return this.lastScene = this.sceneBag.shift();
  }

  setupBattle(player, enemy, label, banner) {
    this.$('arena').classList.toggle('secret-arena', enemy.data.id === 'secret');
    this.$('arena').classList.remove('secret-phase');
    this.$('arena').dataset.scene = enemy.data.id === 'secret' ? 'moon' : this.nextScene();
    this.$('fight-label').textContent = label;
    this.$('log').innerHTML = '';
    this.showBanner(banner);
    [['player', player], ['enemy', enemy]].forEach(([side, fighter]) => {
      this.$(`${side}-name`).textContent = fighter.name;
      const info = this.$(`${side}-name`);
      let passive = info.parentElement.querySelector('.battle-passive');
      if (!passive) { passive = document.createElement('small'); passive.className = 'battle-passive'; info.after(passive); }
      passive.textContent = fighter.passive.name || '';
      passive.title = fighter.passive.desc || '';
      this.renderPortrait(this.$(`${side}-portrait`), fighter);
      this.$(`${side}-panel`).classList.remove('faint');
      this.flash(this.$(`${side}-panel`), 'enter', 900);
    });
  }

  updateState(state) {
    for (const side of ['player', 'enemy']) {
      const s = state[side];
      this.$(`${side}-panel`).classList.toggle('faint', s.hp === 0);
      this.$(`${side}-hp`).classList.toggle('low', s.hp > 0 && s.hp / s.maxHp < 0.25);
      this.$(`${side}-hp`).style.width = `${(100 * s.hp) / s.maxHp}%`;
      this.$(`${side}-hp-text`).textContent = `Vida ${s.hp} / ${s.maxHp}`;
      this.$(`${side}-chakra`).style.width = `${(100 * s.chakra) / s.maxChakra}%`;
      this.$(`${side}-chakra-text`).textContent = `Chakra ${s.chakra} / ${s.maxChakra}`;
      this.$(`${side}-ultimate`).style.width = `${s.ultimate}%`;
      this.$(`${side}-ultimate-text`).textContent = s.ultimateUsed ? "Ulti utilizada" : `Ulti ${s.ultimate}%`;
      const icons = s.buffs.map((b) => (b === 'attack' ? '⚔️↑' : '🛡️↑'));
      if (s.burning) icons.push('🔥');
      if (s.stunned) icons.push('💫');
      this.$(`${side}-status`).textContent = icons.join(' ');
    }
  }

  renderSkills(skills, chakra, onChoose, fighter) {
    const holder = this.$('skills');
    holder.innerHTML = '';
    skills.forEach((skill, i) => {
      const button = document.createElement('button');
      button.className = 'skill';
      const cost = fighter ? fighter.skillCost(skill) : skill.cost;
      button.disabled = fighter ? !fighter.canUse(skill) : chakra < cost || skill.ultimate;
      if (skill.ultimate) button.classList.add('ultimate-skill');
      button.innerHTML = `<strong>${i + 1}. ${skill.name}</strong><small>${cost ? `${cost} chakra` : 'Gratis'} · ${skill.desc}</small>`;
      button.addEventListener('click', () => onChoose(skill));
      holder.appendChild(button);
    });
  }

  async playEvents(events, audio) {
    const token = this.eventToken;
    for (const event of events) {
      if (token !== this.eventToken) return;
      this.addLog(this.describe(event));
      this.updateState(event.state);
      this.animate(event, audio);
      await new Promise((resolve) => setTimeout(resolve, event.type === 'roundEnd' ? 150 : 650));
    }
  }

  animate(event, audio) {
    const sprite = this.$(`${event.side}-panel`);
    const skillFx = event.skill?.fx;
    switch (event.type) {
      case 'ultimate':
        this.showBanner(event.skill.name); this.flash(this.$('arena'), 'ulti-flash', 1000); this.showFx(sprite, '🌟'); break;
      case 'charge':
        this.showBanner('¡Una energía aterradora! Prepárate para defenderte.');
        break;
      case 'exposed':
        this.showBanner('¡El enemigo está expuesto durante el próximo turno!');
        break;
      case 'finalPhase':
        this.showBanner('¡Última fase!');
        this.flash(this.$('arena'), 'shake');
        break;
      case 'awakening':
        this.$('arena').classList.add('secret-phase');
        this.showBanner('¡El poder oculto despierta!');
        this.flash(this.$('arena'), 'shake');
        break;
      case 'use':
        if (event.skill.type === 'damage') this.flash(sprite, 'attack');
        else if (event.skill.type !== 'heal') this.showFx(sprite, skillFx || this.defaultFx[event.skill.type]);
        break;
      case 'damage':
        this.flash(sprite, 'hit');
        this.showFx(sprite, skillFx || '💥');
        this.floatText(sprite, `-${event.amount}${event.crit ? '!' : ''}`, 'dmg');
        if (event.crit) {
          this.flash(this.$('arena'), 'shake');
          this.floatText(sprite, '¡CRÍTICO!', 'crit');
        }
        audio.play(event.crit ? 'crit' : 'hit');
        break;
      case 'miss':
        this.flash(sprite, 'dodge');
        this.floatText(sprite, 'Esquiva', 'miss');
        audio.play('miss');
        break;
      case 'heal':
        this.showFx(sprite, '💚');
        this.floatText(sprite, `+${event.amount}`, 'heal');
        audio.play('heal');
        break;
      case 'status':
        this.showFx(sprite, event.status === 'stun' ? '💫' : '🔥');
        break;
      case 'stunned':
        this.showFx(sprite, '💤');
        this.floatText(sprite, 'Aturdido', 'miss');
        break;
      case 'burn':
        this.showFx(sprite, '🔥');
        this.floatText(sprite, `-${event.amount}`, 'dmg');
        break;
      case 'recoil':
        this.floatText(sprite, `-${event.amount}`, 'dmg');
        break;
    }
  }

  // Adds a CSS class for a short time, restarting the animation if it was already running.
  flash(element, className, duration = 400) {
    element.classList.remove(className);
    void element.offsetWidth;
    element.classList.add(className);
    setTimeout(() => element.classList.remove(className), duration);
  }

  showFx(sprite, emoji) {
    const effect = document.createElement('span');
    effect.className = 'fx';
    effect.textContent = emoji;
    sprite.appendChild(effect);
    setTimeout(() => effect.remove(), 700);
  }

  showBanner(text) {
    const banner = this.$('banner');
    banner.textContent = text;
    this.flash(banner, 'show', 1600);
  }

  async celebrate(winner) {
    this.flash(this.$(`${winner}-panel`), 'victory', 1300);
    this.showBanner(winner === 'player' ? '¡Victoria!' : 'Derrota');
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }

  floatText(panel, text, cls) {
    const span = document.createElement('span');
    span.className = `float ${cls}`;
    span.textContent = text;
    panel.appendChild(span);
    setTimeout(() => span.remove(), 900);
  }

  describe(e) {
    switch (e.type) {
      case 'passive': return `${e.name} · ${e.passiveName}: ${e.detail}.`;
      case 'ultimate': return `${e.name}: ${e.skill.quote} ¡${e.skill.name}!`;
      case 'charge': return '???: Contempla el abismo. (Ataque devastador el próximo turno: usa Defensa).';
      case 'exposed': return 'La figura queda vulnerable durante el próximo turno. ¡Ataca ahora!';
      case 'finalPhase': return '???: No permitiré que esto termine así. Su poder vuelve a aumentar.';
      case 'awakening': return '???: Hasta ahora solo estaba jugando contigo. Su poder aumenta.';
      case 'use': return `${e.name} usa ${e.skill.name}.`;
      case 'damage': return `${e.name} recibe ${e.amount} de daño${e.crit ? ' (¡crítico!)' : ''}.`;
      case 'miss': return `¡El ataque falla contra ${e.name}!`;
      case 'heal': return `${e.name} recupera ${e.amount} de vida.`;
      case 'buff': return `${e.name} potencia su ${e.stat === 'attack' ? 'ataque' : 'defensa'}.`;
      case 'status': return e.status === 'stun' ? `${e.name} queda aturdido.` : `${e.name} empieza a arder.`;
      case 'stunned': return `${e.name} está aturdido y pierde el turno.`;
      case 'burn': return `${e.name} sufre ${e.amount} de daño por quemaduras.`;
      case 'recoil': return `${e.name} sufre ${e.amount} de daño por el esfuerzo.`;
      default: return null;
    }
  }

  addLog(text) {
    if (!text) return;
    const log = this.$('log');
    const line = document.createElement('p');
    line.textContent = text;
    log.appendChild(line);
    log.scrollTop = log.scrollHeight;
  }

  cancelChapter() { clearTimeout(this.chapterTimer); this.$('screen-chapter').onclick = null; }

  showChapter(number, title, onDone) {
    this.$('chapter-number').textContent = `Capítulo ${number}`;
    this.$('chapter-title').textContent = title;
    this.show('chapter');
    const screen = this.$('screen-chapter');
    const finish = () => {
      this.cancelChapter();
      screen.onclick = null;
      onDone();
    };
    this.chapterTimer = setTimeout(finish, 3500);
    screen.onclick = finish;
  }

  renderChoices(prompt, options, onPick) {
    this.$('choice-prompt').textContent = prompt;
    const holder = this.$('choice-options');
    holder.innerHTML = '';
    options.forEach((option, index) => {
      const button = document.createElement('button');
      button.className = 'choice';
      button.disabled = Boolean(option.disabled);
      button.textContent = `${index + 1}. ${option.text}`;
      button.addEventListener('click', () => onPick(index));
      holder.appendChild(button);
    });
    this.show('choice');
  }

  showEnding(title, summary, stats) {
    const seconds = Math.round((Date.now() - stats.startedAt) / 1000);
    this.$('result-title').textContent = title;
    this.$('result-text').textContent = `${summary}. Rondas: ${stats.rounds} · Daño causado: ${stats.damage} · Tiempo: ${seconds} s`;
    this.show('result');
  }

  showResult(victory, stats, name) {
    const seconds = Math.round((Date.now() - stats.startedAt) / 1000);
    this.$('result-title').textContent = victory ? '¡Victoria!' : 'Derrota';
    this.$('result-text').textContent = `${name} ${victory ? 'se proclama campeón del torneo' : 'cae en combate'}. Rondas: ${stats.rounds} · Daño causado: ${stats.damage} · Tiempo: ${seconds} s`;
    this.show('result');
  }
}
