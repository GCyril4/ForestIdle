import type { OfflineReport } from '../core/game';
import { formatDuration, formatNumber, formatPercent } from '../core/format';
import { continentDef } from '../core/state';
import { h } from './dom';
import { icon, type IconName } from './icons';

export interface DialogOptions { title: string; body: (Node | string)[]; actions?: { label: string; kind?: 'gold' | 'plain' | 'danger'; run?: () => void | boolean; focus?: boolean }[]; onClose?: () => void; cls?: string; closable?: boolean }

/** Fenêtre modale : élément <dialog> natif, donc focus et touche Échap gérés par le navigateur. */
export function openDialog(o: DialogOptions): HTMLDialogElement {
  const closable = o.closable !== false;
  const close = () => d.close();
  const d = h('dialog', { class: `dialog ${o.cls ?? ''}`, 'aria-label': o.title, tabindex: -1 },
    h('div', { class: 'dialog-head' }, h('h2', {}, o.title), closable ? h('button', { class: 'round', type: 'button', 'aria-label': 'Fermer', click: close }, icon('close')) : null),
    h('div', { class: 'dialog-body' }, ...o.body),
    o.actions?.length ? h('div', { class: 'dialog-actions' }, ...o.actions.map((a) => h('button', { class: `big ${a.kind ?? 'gold'} ready`, type: 'button', autofocus: a.focus, click: () => { if (a.run?.() !== false) close(); } }, a.label))) : null);
  d.addEventListener('close', () => { d.remove(); o.onClose?.(); });
  d.addEventListener('cancel', (e) => { if (!closable) e.preventDefault(); });
  // Toucher hors de la fenêtre la ferme.
  let outside = false;
  d.addEventListener('pointerdown', (e) => { outside = e.target === d; });
  d.addEventListener('click', (e) => { if (closable && outside && e.target === d) close(); });
  document.body.append(d);
  d.showModal();
  // Sans choix par défaut, le focus reste sur la fenêtre : aucun bouton n'est entouré d'office.
  if (!o.actions?.some((a) => a.focus)) d.focus();
  return d;
}

const gain = (name: IconName, label: string, value: number) => (value >= 1 ? h('li', {}, icon(name), h('span', {}, label), h('b', {}, `+${formatNumber(value)}`)) : null);

export function offlineDialog(r: OfflineReport, onClose: () => void): void {
  const others = r.others.filter((o) => o.coins >= 1), nothing = r.wood < 1 && r.planks < 1 && r.coins < 1 && !others.length;
  // Chaque continent garde ses pièces : une ligne par caisse.
  const lines = [gain('coin', 'Pièces', r.coins), ...others.map((o) => { const el = gain('coin', continentDef(o.id).name, o.coins)!; el.dataset.land = o.id; return el; }), gain('plank', 'Planches en stock', r.planks), gain('log', 'Bois en stock', r.wood)].filter((x) => x !== null);
  const list = h('ul', { class: 'gains' }, ...lines);
  const capped = r.seconds > r.counted;
  openDialog({
    title: 'Bon retour !', cls: 'welcome', onClose,
    body: [
      h('p', {}, nothing ? `${formatDuration(r.seconds)} sans vous : la forêt a repoussé, mais personne n'a travaillé. Embauchez une équipe pour gagner du bois en votre absence.` : `Pendant ${formatDuration(r.seconds)}, votre équipe a continué.`),
      nothing ? '' : list,
      r.stopped ? h('p', {}, r.stopped === 'bois' ? 'Le parc à bois était plein\u00a0: un opérateur à la scierie le viderait sans vous.' : r.stopped === 'humides' ? 'Les planches humides débordaient\u00a0: un opérateur au séchoir les sécherait sans vous.' : 'Le dépôt de planches était plein\u00a0: un opérateur logistique le viderait sans vous.') : '',
      nothing ? '' : h('p', { class: 'hint' }, `${capped ? `L'équipe travaille au plus ${formatDuration(r.counted)} sans vous. ` : ''}Rendement en votre absence : ${formatPercent(r.efficiency)}.`),
    ],
    actions: [{ label: nothing ? 'Au travail' : 'Récolter', focus: true }],
  });
}

export function iosInstallDialog(): void {
  openDialog({
    title: "Sur l'écran d'accueil",
    body: [
      h('p', {}, 'Sur iPhone et iPad, le jeu s\'installe depuis Safari :'),
      h('ol', { class: 'steps' },
        h('li', {}, icon('share'), h('span', {}, 'Touchez le bouton ', h('b', {}, 'Partager'), ' de Safari.')),
        h('li', {}, icon('addbox'), h('span', {}, 'Choisissez ', h('b', {}, "Sur l'écran d'accueil"), '.')),
        h('li', {}, icon('check'), h('span', {}, 'Touchez ', h('b', {}, 'Ajouter'), ', puis ouvrez Clairbois depuis son icône.'))),
      h('p', { class: 'hint' }, "L'application installée a sa propre sauvegarde. Pour continuer cette partie, exportez-la ici puis importez-la là-bas."),
    ],
    actions: [{ label: 'Compris', focus: true }],
  });
}

export function manualInstallDialog(): void {
  openDialog({
    title: 'Installer le jeu',
    body: [
      h('p', {}, "Ce navigateur ne propose pas l'installation directe. Cherchez dans son menu une entrée comme ", h('b', {}, "Installer l'application"), ' ou ', h('b', {}, "Ajouter à l'écran d'accueil"), '.'),
      h('p', { class: 'hint' }, 'Chrome, Edge et Safari savent installer le jeu. Sans installation, il reste jouable hors ligne après une première visite.'),
    ],
    actions: [{ label: 'Compris', focus: true }],
  });
}
