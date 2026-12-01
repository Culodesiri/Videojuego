import { Codex } from './Codex.js';
import { SurvivalShop } from './SurvivalShop.js';
import { Achievements } from './Achievements.js';
import { Fighter } from './Fighter.js';
import { BattleSystem } from './BattleSystem.js';
import { EnemyAI } from './EnemyAI.js';
import { UIManager } from './UIManager.js?v=portrait3';
import { DialogueManager } from './DialogueManager.js';
import { AudioManager } from './AudioManager.js';
import { StoryManager } from './StoryManager.js';

// Orchestrates the game: title -> mode (tournament or story) -> fights -> result.
export class Game {
  constructor() {
    this.ui = new UIManager();
    this.audio = new AudioManager();
    this.dialogue = new DialogueManager(document.getElementById('screen-dialogue'));
    this.data = null;
    this.story = null;
    this.mode = 'tournament';
    this.onBattleEnd = null;
    this.player = null;
    this.opponents = [];
    this.fightIndex = 0;
    this.battle = null;
    this.busy = false;
    this.stats = {};
    this.runToken = 0;
    this.bossTimers = [];
    this.unlocked = new Set();
    try { for (const id of ["madara", "obito", "orochimaru", "pain", "minato", "hashirama", "gai", "kaguya"]) if (localStorage.getItem(`shinobi.${id}Unlocked`) === "true") this.unlocked.add(id); } catch {}
  }

  async init() {
    this.data = await this.loadJson('./data/game.json');
    this.story = new StoryManager(this, await this.loadJson('./data/story.json'));
    this.achievements = new Achievements(this, this.story.stories);
    this.codex = new Codex(this);
    this.on('btn-codex', () => { this.codex.open(); this.ui.show('codex'); document.getElementById('btn-menu').hidden = true; });
    this.on('btn-codex-back', () => this.returnMenu(false));
    this.on('btn-scrolls', () => { this.achievements.render(); this.ui.show('scrolls'); });
    this.on('btn-scroll-back', () => this.returnMenu(false));
    this.on('btn-survival', () => this.openRoster('survival'));
    this.on('btn-shop-next', () => { this.shop.close(); this.showSurvival(); });
    this.on('btn-survival-next', () => this.startSurvivalFight());
    this.on('btn-start', () => { this.audio.play('click'); this.openRoster('tournament'); });
    this.on('btn-story', () => { this.audio.play('click'); this.openRoster('story'); });
    this.on('btn-fight', () => { this.audio.play('click'); this.startFight(); });
    this.on('btn-again', () => this.returnMenu(false));
    this.on('btn-menu', () => this.returnMenu(true));
    this.on('btn-reset-progress', () => this.resetProgress());
    let secretClicks = 0;
    let lastSecretClick = 0;
    this.on('btn-secret', () => {
      const now = Date.now();
      if (now - lastSecretClick > 1500) secretClicks = 0;
      lastSecretClick = now;
      if (++secretClicks === 5) {
        secretClicks = 0;
        this.unlockAllForTesting();
      }
    });
    document.getElementById('btn-reset-progress').disabled = false;
    this.on('btn-mute', (e) => { e.target.textContent = this.audio.toggleMute() ? '🔇' : '🔊'; });
  }

  unlockAllForTesting() {
    const status = document.getElementById('reset-status');
    if (!window.confirm('¿Desbloquear todos los personajes para pruebas?')) return;
    let saved = true;
    for (const c of this.data.unlockables) {
      this.unlocked.add(c.id);
      // Testing access is temporary and does not award pergaminos.
    }
    status.textContent = 'Personajes disponibles para pruebas durante esta sesión. Recarga para recuperar los desbloqueos reales.';
  }

  resetProgress() {
    if (!window.confirm('¿Restablecer el progreso? Se perderán los personajes, pergaminos y finales guardados. Esta acción no se puede deshacer.')) return;
    const status = document.getElementById('reset-status');
    try {
      for (const c of this.data.unlockables) localStorage.removeItem(`shinobi.${c.id}Unlocked`);
    } catch {
      status.textContent = 'No se pudo borrar el progreso guardado. Comprueba los permisos del navegador.';
      return;
    }
    this.unlocked.clear();
    this.achievements.reset();
    this.returnMenu(false);
    status.textContent = 'Progreso restablecido correctamente.';
  }

  returnMenu(confirmExit) {
    if (confirmExit && !document.getElementById('screen-roster').classList.contains('active') && !document.getElementById('screen-result').classList.contains('active') && !window.confirm('¿Volver al menú? Se perderá el progreso de esta partida.')) return;
    this.runToken++;
    this.bossTimers.forEach(clearTimeout);
    this.bossTimers = [];
    this.dialogue.cancel();
    this.ui.cancelChapter();
    this.ui.eventToken++;
    document.getElementById('screen-dialogue').classList.remove('secret-interruption');
    document.getElementById('screen-champion').classList.remove('interrupted');
    this.busy = false;
    this.secretActive = false;
    this.battle = null;
    this.ui.show('title');
  }

  async loadJson(path) { return (await fetch(path, { cache: "no-store" })).json(); }

  on(id, handler) { document.getElementById(id).addEventListener('click', handler); }

  openRoster(mode) {
    document.getElementById('reset-status').textContent = '';
    this.mode = mode;
    const subtitle = mode === 'story' ? (character) => this.story.titleOf(character.id) : undefined;
    const roster = [...this.data.characters];
    roster.push(...this.data.unlockables.filter(c => this.unlocked.has(c.id)));
    this.ui.renderRoster(roster, (character) => this.startRun(character), subtitle);
    this.ui.show('roster');
  }

  startRun(chosen) {
    this.audio.play('click');
    this.player = Fighter.fromData(chosen, this.data, 1);
    this.stats = { rounds: 0, damage: 0, startedAt: Date.now() };
    if (this.mode === 'story') {
      this.story.start(this.player);
      return;
    }
    if (this.mode === 'survival') {
      this.survivalWins = 0; this.lastSurvival = null; this.shop = new SurvivalShop(this.player); this.showSurvival(); return;
    }
    this.opponents = this.pickOpponents(chosen);
    this.secretActive = false;
    this.fightIndex = 0;
    this.playDialogue(this.data.story.intro, () => this.showBracket());
  }

  showSurvival() {
    const p = this.player;
    document.getElementById('survival-info').textContent = `Ronda ${this.survivalWins + 1} · Victorias: ${this.survivalWins} · Ryō: ${this.shop.money} · Vida ${p.hp}/${p.maxHp} · Chakra ${p.chakra}/${p.maxChakra}`;
    document.getElementById('survival-record').textContent = `Récord personal: ${this.achievements.s.survivalBest} · ${((this.survivalWins + 1) % 5 === 0) ? '¡Se acerca un jefe de supervivencia!' : 'Rival desconocido'}`;
    this.ui.show('survival');
  }

  startSurvivalFight() {
    if (this.shop.open || !document.getElementById('screen-survival').classList.contains('active')) return;
    const round = this.survivalWins + 1;
    const elite = round % 5 === 0;
    const roster = [...this.data.characters, ...this.data.unlockables.filter(c => this.unlocked.has(c.id))];
    const candidates = elite ? this.data.unlockables : roster;
    const pool = candidates.filter(c => c.id !== this.player.data.id && c.id !== this.lastSurvival);
    const rival = pool[Math.floor(Math.random() * pool.length)];
    this.lastSurvival = rival.id;
    const growth = 1 + (round - 1) * 0.025;
    const opponent = {...rival, stats: {...rival.stats, attack: rival.stats.attack * growth * (elite ? 1.12 : 1), defense: rival.stats.defense * (1 + (round - 1) * .008) * (elite ? 1.06 : 1), chakra: rival.stats.chakra + (elite ? 15 : 0)}};
    this.beginBattle(opponent, (0.72 + (round - 1) * .035) * (elite ? 1.30 : 1), `Supervivencia · Ronda ${round}${elite ? ' · JEFE' : ''}`, elite ? '¡JEFE DE SUPERVIVENCIA!' : `¡Ronda ${round}!`, winner => {
      if (winner === 'enemy') {
        this.audio.play('lose');
        this.ui.showResult(false, this.stats, this.player.name);
        document.getElementById('result-title').textContent = 'Fin de la supervivencia';
        document.getElementById('result-text').textContent = `${this.player.name} · Combates superados: ${this.survivalWins} · Récord: ${this.achievements.s.survivalBest} · Daño causado: ${this.stats.damage}`;
        return;
      }
      this.audio.play('win');
      this.survivalWins++;
      this.shop.reward(elite);
      this.achievements.s.survivalBest = Math.max(this.achievements.s.survivalBest, this.survivalWins);
      this.achievements.update();
      this.player.heal(Math.round(this.player.maxHp * .50));
      this.player.gainChakra(Math.round(this.player.maxChakra * .50));
      this.player.clearStatus();
      this.shop.visit();
      this.ui.show('shop');
    });
  }

  // Random rivals (shuffled without bias), ordered from weakest to strongest rank.
  pickOpponents(chosen) {
    return this.data.characters
      .filter((c) => c.id !== chosen.id)
      .map((character) => ({ character, order: Math.random() }))
      .sort((a, b) => a.order - b.order)
      .slice(0, this.data.story.hpScale.length)
      .map((entry) => entry.character)
      .sort((a, b) => a.rank - b.rank);
  }

  playDialogue(lines, onDone) {
    this.ui.show('dialogue');
    this.dialogue.start(lines, onDone);
  }

  showBracket() {
    this.ui.renderBracket(this.player, this.opponents, this.fightIndex);
    this.ui.show('bracket');
  }

  // Tournament fight: rival taunt + reply, then the battle itself.
  startFight() {
    const opponent = this.opponents[this.fightIndex];
    if (!opponent || this.secretActive) return;
    this.playDialogue([
      { speaker: '???', text: opponent.taunt },
      { speaker: this.player.name, text: 'Esa forma de hablar me resulta familiar… Pronto descubriré quién eres.' }
    ], () => this.beginBattle(opponent, this.data.story.hpScale[this.fightIndex],
      `Combate ${this.fightIndex + 1} de ${this.opponents.length}`,
      `¡Combate ${this.fightIndex + 1}!`, (winner) => this.endFight(winner)));
  }

  surpriseBoss() {
    const pool = this.data.bosses.filter(b =>
      b.unlockId !== this.player.data.id && !this.unlocked.has(b.unlockId));
    if (!pool.length) {
      this.achievements.s.champions++; this.achievements.update();
      this.secretActive = false;
      this.ui.showResult(true, this.stats, this.player.name);
      return;
    }
    this.secretActive = true;
    const boss = pool[Math.floor(Math.random() * pool.length)];
    this.ui.show('champion');
    this.audio.play('win');
    const screen = document.getElementById('screen-champion');
    screen.classList.remove('interrupted');
    this.bossTimers.push(setTimeout(() => screen.classList.add('interrupted'), 3200));
    this.bossTimers.push(setTimeout(() => {
      this.player.resetState();
      const dialogue = document.getElementById('screen-dialogue');
      dialogue.classList.add('secret-interruption');
      this.playDialogue([
        { speaker: 'Narrador', text: 'Los vítores se apagan. Una presencia desconocida invade el campo de batalla.' },
        ...boss.intro.map(text => ({ speaker: '???', text })),
        { speaker: 'Narrador', text: 'Te preparas para luchar. Tu vida y chakra se han restaurado.' },
        { speaker: '???', text: 'El verdadero combate comienza ahora.' }
      ], () => {
        dialogue.classList.remove('secret-interruption');
        this.beginBattle(boss, 1, 'Combate final', `¡${boss.name}!`, (winner) => {
          this.secretActive = false;
          if (winner === 'enemy') {
            this.audio.play('lose');
            this.playDialogue([{ speaker: '???', text: 'Todavía te queda mucho por aprender.' }, ...this.data.story.defeat], () => this.ui.showResult(false, this.stats, this.player.name));
          } else {
            this.audio.play('win');
            const firstUnlock = !this.unlocked.has(boss.unlockId);
            this.unlocked.add(boss.unlockId);
            this.achievements.add("bosses", boss.unlockId); this.achievements.s.champions++; this.achievements.update();
            try { localStorage.setItem(`shinobi.${boss.unlockId}Unlocked`, 'true'); } catch {}
            this.playDialogue([{ speaker: boss.name, text: boss.defeat }, { speaker: 'Narrador', text: 'Esta vez, el torneo ha terminado.' }, ...(firstUnlock ? [{ speaker: '¡Personaje desbloqueado!', text: `${boss.name} ya está disponible en el torneo y en el modo historia.` }] : [])], () => this.ui.showResult(true, this.stats, this.player.name));
          }
        });
      });
    }, 4600));
  }

  // Shared by every mode: builds the battle and calls onEnd(winner) when it finishes.
  beginBattle(opponent, hpScale, label, banner, onEnd) {
    this.player.resetUltimate();
    // Ajuste exclusivo del torneo, incluidos los jefes secretos.
    const tournament = this.mode === 'tournament';
    const balancedOpponent = tournament
      ? { ...opponent, stats: { ...opponent.stats, attack: opponent.stats.attack * 0.95 } }
      : opponent;
    const enemy = Fighter.fromData(balancedOpponent, this.data, hpScale * (tournament ? 0.95 : 1));
    this.battle = new BattleSystem(this.player, enemy, new EnemyAI());
    this.onBattleEnd = onEnd;
    this.ui.show('battle');
    this.ui.setupBattle(this.player, enemy, label, banner);
    this.ui.updateState(this.battle.state);
    this.refreshSkills();
  }

  refreshSkills() {
    this.ui.renderSkills(this.player.skills, this.player.chakra, (skill) => this.playRound(skill), this.player);
  }

  async playRound(skill) {
    if (this.busy || !this.battle || !this.player.canUse(skill)) return;
    const token = this.runToken;
    this.busy = true;
    this.audio.play('click');
    this.ui.renderSkills(this.player.skills, -1, () => {});
    const { events, winner } = this.battle.executeRound(skill);
    await this.ui.playEvents(events, this.audio);
    if (token !== this.runToken) return;
    this.achievements.round(events, winner, this.battle);
    if (winner) {
      await this.ui.celebrate(winner);
      if (token !== this.runToken) return;
      this.busy = false;
      this.recordStats();
      this.onBattleEnd(winner);
    } else {
      this.busy = false;
      this.refreshSkills();
    }
  }

  recordStats() {
    this.stats.rounds += this.battle.round;
    this.stats.damage += this.battle.damageDealt;
  }

  endFight(winner) {
    const story = this.data.story;
    const opponent = this.opponents[this.fightIndex];

    if (winner === 'enemy') {
      this.audio.play('lose');
      this.playDialogue(story.defeat, () => this.ui.showResult(false, this.stats, this.player.name));
      return;
    }
    this.audio.play('win');
    const defeatLine = { speaker: opponent.name, text: opponent.defeat };
    this.fightIndex++;
    if (this.fightIndex >= this.opponents.length) {
      this.achievements.s.tournaments++; this.achievements.update();
      this.playDialogue([defeatLine, ...story.victory], () => this.surpriseBoss());
    } else {
      this.player.recoverBetweenFights();
      this.playDialogue([defeatLine, ...story.between], () => this.showBracket());
    }
  }
}
