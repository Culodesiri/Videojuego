const VARIABLE_NAMES = { bond: 'Lazos', power: 'Poder' };
const BATTLE_BANNER = '¡Combate!';

// Runs the story mode: chapters made of dialogue, choices, battles and branches described in data/story.json.
export class StoryManager {
  constructor(game, data) {
    this.game = game;
    this.stories = data.stories;
    this.title = '';
    this.chapters = [];
    this.storyRoles = {};
    this.player = null;
    this.roles = {};
    this.state = { bond: 0, power: 0 };
    this.chapterIndex = 0;
  }

  titleOf(characterId) { return this.stories[characterId]?.title ?? ''; }

  // Every character has its own story: its own title, cast, chapters and endings.
  start(player) {
    const story = this.stories[player.data.id];
    this.player = player;
    this.title = story.title;
    this.chapters = story.chapters;
    this.state = { bond: 0, power: 0 };
    this.chapterIndex = 0;
    this.roles = Object.fromEntries(Object.entries(story.roles).map(([role, id]) => [
      role, [...this.game.data.characters, ...this.game.data.unlockables].find((character) => character.id === id)
    ]));
    this.playChapter();
  }

  playChapter() {
    const chapter = this.chapters[this.chapterIndex];
    this.game.ui.showChapter(this.chapterIndex + 1, chapter.title, () => {
      this.runSteps(chapter.steps, () => this.nextChapter());
    });
  }

  nextChapter() {
    this.chapterIndex++;
    if (this.chapterIndex >= this.chapters.length) return;
    this.player.recoverBetweenFights();
    this.playChapter();
  }

  runSteps(steps, onDone) {
    const [step, ...rest] = steps;
    if (!step) { onDone(); return; }
    this.runStep(step, () => this.runSteps(rest, onDone));
  }

  runStep(step, next) {
    switch (step.type) {
      case 'dialogue': this.game.playDialogue(this.formatLines(step.lines), next); break;
      case 'choice': this.runChoice(step, next); break;
      case 'battle': this.runBattle(step, next); break;
      case 'branch': this.runBranch(step, next); break;
      case 'ending': this.showEnding(step); break;
      default: throw new Error(`Unknown story step: ${step.type}`);
    }
  }

  runChoice(step, next) {
    const options = step.options.map((option) => ({
      text: this.fill(option.text) + this.describeRequirement(option.requires),
      disabled: !this.meets(option.requires)
    }));
    this.game.ui.renderChoices(this.fill(step.prompt), options, (index) => {
      const option = step.options[index];
      const summary = this.applyEffects(option.effects);
      const lines = [...this.formatLines(option.reply ?? [])];
      if (summary) lines.push({ speaker: 'Narrador', text: summary });
      const after = () => this.runSteps(option.steps ?? [], next);
      if (lines.length) this.game.playDialogue(lines, after);
      else after();
    });
  }

  runBattle(step, next) {
    const opponent = this.roles[step.opponent];
    const label = `Capítulo ${this.chapterIndex + 1} · ${opponent.name}`;
    const fight = () => this.game.beginBattle(opponent, step.hpScale, label, BATTLE_BANNER,
      (winner) => this.onBattleEnd(winner, next, fight));
    fight();
  }

  onBattleEnd(winner, next, retry) {
    if (winner === 'player') {
      this.game.audio.play('win');
      next();
      return;
    }
    this.game.audio.play('lose');
    this.player.resetState();
    this.game.ui.renderChoices('Has caído en combate…', [
      { text: '🔁 Reintentar el combate' },
      { text: '🏠 Abandonar la historia' }
    ], (index) => (index === 0 ? retry() : this.game.returnMenu(false)));
  }

  runBranch(step, next) {
    const match = step.cases.find((branchCase) => this.meets(branchCase.if));
    this.runSteps(match ? match.steps : step.else ?? [], next);
  }

  showEnding(step) {
    this.game.audio.play('win');
    this.game.playDialogue(this.formatLines(step.lines), () => {
      this.game.achievements.ending(this.player.data.id, step.title);
      const summary = `${this.player.name}: ${this.title} · Lazos ${this.state.bond} · Poder ${this.state.power}`;
      this.game.ui.showEnding(step.title, summary, this.game.stats);
    });
  }

  // Requirements are minimum values: { bond: 1 } means "Lazos >= 1".
  meets(requirements = {}) {
    return Object.entries(requirements).every(([variable, minimum]) => this.state[variable] >= minimum);
  }

  describeRequirement(requirements) {
    if (!requirements || this.meets(requirements)) return '';
    const needed = Object.entries(requirements).map(([variable, minimum]) => `${VARIABLE_NAMES[variable]} ${minimum}`);
    return ` 🔒 Requiere ${needed.join(', ')}`;
  }

  applyEffects({ bond = 0, power = 0, attack = 0, defense = 0, hp = 0 } = {}) {
    const parts = [];
    if (bond) { this.state.bond += bond; parts.push(`Lazos +${bond}`); }
    if (power) { this.state.power += power; parts.push(`Poder +${power}`); }
    if (attack) { this.player.boostStat('attack', attack); parts.push(`Ataque +${Math.round(attack * 100)}%`); }
    if (defense) { this.player.boostStat('defense', defense); parts.push(`Defensa +${Math.round(defense * 100)}%`); }
    if (hp) { this.player.boostMaxHp(hp); parts.push(`Vida +${Math.round(hp * 100)}%`); }
    return parts.length ? `✨ ${parts.join(' · ')}` : '';
  }

  formatLines(lines) {
    return lines.map((line) => ({ speaker: this.resolveSpeaker(line.speaker), text: this.fill(line.text) }));
  }

  resolveSpeaker(key) {
    if (key === 'narrator') return 'Narrador';
    if (key === 'player') return this.player.name;
    return this.roles[key]?.name ?? key;
  }

  // Replaces {player} and {role} placeholders with character names.
  fill(text) {
    return text.replace(/\{(\w+)\}/g, (_, key) => (key === 'player' ? this.player.name : this.roles[key]?.name ?? key));
  }
}
