import { OPERATORS, PRODUCERS, type StationId } from '../config/balance';
import type { Game } from '../core/game';
import { h, setClass, setHidden, setText } from './dom';
import { icon } from './icons';
import type { TabId } from './shop';

interface Point { x: number; y: number }
interface Step { text: () => string; target: () => Point | null; done: () => boolean; /** Poste à garder à l'écran. */ look?: StationId }
export interface TutorialHooks { tree: () => Point | null; element: (selector: string) => Point | null; look: (id: StationId) => void; openTab: () => TabId | null; /** Le panneau cache la scène. */ covered: () => boolean }

/** Les premiers gestes, montrés dans le jeu lui-même. Chaque étape se valide en la faisant. */
export class Tutorial {
  readonly root: HTMLElement;
  private text = h('p');
  private hand = h('div', { class: 'hand', 'aria-hidden': 'true' }, icon('hand'));
  private bubble: HTMLElement;
  private steps: Step[];
  private farewell = 0;
  private looked = -1;

  constructor(private game: Game, private hooks: TutorialHooks) {
    this.bubble = h('div', { class: 'bubble', role: 'status' }, this.text, h('button', { type: 'button', class: 'skip', click: () => { this.game.state.tutorial = this.steps.length; } }, 'Passer'));
    this.root = h('div', { class: 'tutorial' }, this.hand, this.bubble);
    const s = () => game.state, { element, tree } = hooks;
    // Montre l'onglet, puis le bouton d'achat une fois l'onglet ouvert.
    const shop = (tab: TabId, row: string): Point | null => (hooks.openTab() === tab ? element(row) : element(`[data-tab="${tab}"]`));
    const hire = PRODUCERS[0]!.cost, price = (id: StationId) => OPERATORS.find((o) => o.id === id)!.cost;
    // Le prochain geste utile de la chaîne : livrer, sinon scier, sinon couper.
    const chain = (): Point | null => (game.canWork('camion') ? element('#work-camion') : game.canWork('scierie') ? element('#work-scierie') : tree());
    const operator = (id: StationId, wait: string, ready: string): Step => ({
      text: () => (s().coins >= price(id) ? ready : wait), look: id,
      target: () => (s().coins >= price(id) ? element(`#hire-${id}`) : chain()), done: () => s().operators[id],
    });
    this.steps = [
      { text: () => 'Touchez cet arbre pour le couper.', target: tree, done: () => s().stats.treesFelled >= 1 },
      { text: () => 'Bien joué\u00a0! Prenez votre récompense, en haut.', target: () => element('#goal'), done: () => s().goal >= 1 || s().producers.apprenti >= 1 },
      { text: () => (s().coins >= hire ? 'Embauchez un apprenti\u00a0: il coupera du bois sans vous.' : `Il faut ${hire} pièces pour embaucher un apprenti.`), target: () => (s().coins >= hire ? shop('equipe', '[data-id="apprenti"] .buy') : chain()), done: () => s().producers.apprenti >= 1 },
      { text: () => (game.progress('scierie') !== null ? 'La scie change le bois en planches.' : s().wood >= 1 ? 'Touchez la scie pour la faire tourner.' : 'Coupez un peu de bois pour la scie.'), target: () => (game.progress('scierie') !== null ? null : s().wood >= 1 ? element('#work-scierie') : tree()), done: () => s().stats.planksAllTime > 0 && game.progress('scierie') === null, look: 'scierie' },
      { text: () => 'Vos planches sont prêtes\u00a0: touchez le camion.', target: () => element('#work-camion'), done: () => s().stats.soldAllTime > 0, look: 'camion' },
      operator('scierie', `Sciez et livrez. À ${price('scierie')} pièces, un opérateur prendra la scie.`, 'Affectez un opérateur à la scierie.'),
      operator('camion', `À ${price('camion')} pièces, un opérateur logistique enverra les camions.`, 'Affectez un opérateur aux camions.'),
    ];
  }

  get active(): boolean { return this.game.state.tutorial < this.steps.length; }

  update(dt: number): void {
    const s = this.game.state;
    // Un joueur qui revient d'un prestige n'a plus besoin du tutoriel.
    if (s.stats.prestiges > 0 || s.continent !== 'tempere') s.tutorial = this.steps.length;
    while (s.tutorial < this.steps.length && this.steps[s.tutorial]!.done()) {
      s.tutorial++;
      if (s.tutorial === this.steps.length) this.farewell = 8;
    }
    const step = this.steps[s.tutorial];
    this.farewell -= dt;
    setHidden(this.root, !step && this.farewell <= 0);
    if (!step) {
      if (this.farewell > 0) { setText(this.text, 'Votre chaîne tourne toute seule. À vous de l\'agrandir\u00a0!'); setHidden(this.hand, true); setClass(this.bubble, 'last', true); }
      return;
    }
    setClass(this.bubble, 'last', false);
    setText(this.text, step.text());
    if (this.looked !== s.tutorial && !this.hooks.covered()) { this.looked = s.tutorial; if (step.look) this.hooks.look(step.look); }
    const p = step.target();
    setHidden(this.hand, !p);
    if (p) this.hand.style.transform = `translate3d(${Math.round(p.x)}px, ${Math.round(p.y)}px, 0)`;
  }
}
