import { AXES, PRODUCERS } from '../config/balance';
import type { Game } from '../core/game';
import { h, setClass, setHidden, setText } from './dom';
import { icon } from './icons';
import type { TabId } from './shop';

interface Point { x: number; y: number }
interface Step { text: () => string; target: () => Point | null; done: () => boolean }
export interface TutorialHooks { tree: () => Point | null; element: (selector: string) => Point | null; openTab: () => TabId | null; permanentPanel: () => boolean }

/** Cinq gestes, montrés dans le jeu lui-même. Chaque étape se valide en la faisant. */
export class Tutorial {
  readonly root: HTMLElement;
  private text = h('p');
  private hand = h('div', { class: 'hand', 'aria-hidden': 'true' }, icon('hand'));
  private bubble: HTMLElement;
  private steps: Step[];
  private farewell = 0;

  constructor(private game: Game, hooks: TutorialHooks) {
    this.bubble = h('div', { class: 'bubble', role: 'status' }, this.text, h('button', { type: 'button', class: 'skip', click: () => { this.game.state.tutorial = this.steps.length; } }, 'Passer'));
    this.root = h('div', { class: 'tutorial' }, this.hand, this.bubble);
    const s = () => game.state;
    // Montre l'onglet, puis le bouton d'achat une fois l'onglet ouvert.
    const shop = (tab: TabId, row: string, cost: number) => (): Point | null =>
      s().coins < cost ? null : hooks.openTab() === tab ? hooks.element(row) : hooks.element(`[data-tab="${tab}"]`);
    const axe = AXES[1]!.cost, hire = PRODUCERS[0]!.cost;
    this.steps = [
      { text: () => 'Touchez cet arbre pour le couper.', target: hooks.tree, done: () => s().stats.treesFelled >= 1 },
      { text: () => 'Sciez votre bois pour en faire des planches.', target: () => (s().wood >= 1 ? hooks.element('#saw') : hooks.tree()), done: () => s().stats.planksAllTime > 0 },
      { text: () => 'Vendez vos planches.', target: () => hooks.element('#sell'), done: () => s().stats.coinsAllTime > 0 },
      { text: () => (s().coins >= axe ? 'Achetez votre première vraie hache.' : game.isFull('bois') ? 'Votre parc à bois est plein\u00a0: sciez pour faire de la place.' : `Coupez, sciez, vendez\u00a0: il faut ${axe} pièces pour une meilleure hache.`), target: () => (s().coins < axe && game.isFull('bois') ? hooks.element('#saw') : shop('outils', '.featured .buy', axe)()), done: () => s().axe >= 1 },
      { text: () => (s().coins >= hire ? 'Embauchez un apprenti\u00a0: il coupera du bois sans vous.' : `À ${hire} pièces, vous pourrez embaucher un apprenti.`), target: shop('equipe', '[data-id="apprenti"] .buy', hire), done: () => s().producers.apprenti >= 1 },
    ];
  }

  get active(): boolean { return this.game.state.tutorial < this.steps.length; }

  update(dt: number): void {
    const s = this.game.state;
    // Un joueur qui revient d'un prestige n'a plus besoin du tutoriel.
    if (s.stats.prestiges > 0) s.tutorial = this.steps.length;
    while (s.tutorial < this.steps.length && this.steps[s.tutorial]!.done()) {
      s.tutorial++;
      if (s.tutorial === this.steps.length) this.farewell = 7;
    }
    const step = this.steps[s.tutorial];
    this.farewell -= dt;
    setHidden(this.root, !step && this.farewell <= 0);
    if (!step) {
      if (this.farewell > 0) { setText(this.text, 'La forêt est à vous. Suivez les objectifs, en haut.'); setHidden(this.hand, true); setClass(this.bubble, 'last', true); }
      return;
    }
    setClass(this.bubble, 'last', false);
    setText(this.text, step.text());
    const p = step.target();
    setHidden(this.hand, !p);
    if (p) this.hand.style.transform = `translate3d(${Math.round(p.x)}px, ${Math.round(p.y)}px, 0)`;
  }
}
