/**
 * ÉQUILIBRAGE : tous les chiffres du jeu sont ici, et nulle part ailleurs.
 * Après une modification, lancer `npm run sim` pour vérifier le rythme.
 * Unités : secondes, pièces, bois. Un « coup » = une touche sur un arbre.
 */

export type ContinentId = 'tempere' | 'enneige' | 'tropical' | 'bambou';
export type ProducerId = 'apprenti' | 'bucheron' | 'scierie' | 'etuve' | 'tracteur' | 'camion' | 'abatteuse';
export type Stage = 'bois' | 'planches' | 'sechage' | 'vente';
/** Place d'une zone sur la carte d'un continent. Son nom, ses arbres et son prix dépendent du continent. */
export type ZoneId = 'clairiere' | 'sapiniere' | 'chenaie' | 'erabliere' | 'sequoias';
export type SpeciesId = 'bouleau' | 'sapin' | 'chene' | 'erable' | 'sequoia' | 'epicea' | 'meleze' | 'pin' | 'argente' | 'cedre';
export type StorageId = 'bois' | 'humides' | 'planches';
/** Postes de travail : le joueur les actionne lui-même tant qu'aucun opérateur n'y est affecté. */
export type StationId = 'scierie' | 'etuve' | 'camion';
export type WorkshopId = 'ecorce' | 'palettes' | 'granules' | 'nichoirs' | 'sirop' | 'jouets';
export type BonusId = 'ecureuil' | 'champignon' | 'montgolfiere';

/* ------------------------------------------------------------------ Coupe */

export const CHOP = {
  /** Bois du bonus de chute, en nombre de coups. */
  fallBonusHits: 3,
  /** Chance et force d'un coup parfait (améliorable). */
  critChance: 0.04,
  critMultiplier: 5,
  /** Une touche sur une souche ou une pousse avance la repousse (secondes). */
  tendSeconds: 1,
  /** Coups par seconde quand on garde le doigt sur un arbre. */
  holdPerSecond: 3,
};

export interface AxeDef { name: string; cost: number; power: number; hitsSaved: number; text: string }
/** power : bois par coup. hitsSaved : coups en moins pour abattre un arbre. */
export const AXES: readonly AxeDef[] = [
  { name: 'Hachette rouillée', cost: 0, power: 1, hitsSaved: 0, text: 'Elle a connu des jours meilleurs.' },
  { name: 'Hache de fer', cost: 30, power: 2, hitsSaved: 0, text: 'Du bon fer, un manche en frêne.' },
  { name: "Hache d'acier", cost: 1_500, power: 5, hitsSaved: 1, text: "Le tranchant tient toute la journée." },
  { name: 'Hache double', cost: 180_000, power: 12, hitsSaved: 1, text: 'Deux lames, deux fois plus de copeaux.' },
  { name: 'Merlin du maître', cost: 30_000_000, power: 35, hitsSaved: 2, text: 'Lourd, précis, redoutable.' },
  { name: 'Hache runique', cost: 5_000_000_000, power: 120, hitsSaved: 2, text: 'Les runes brillent à chaque coup.' },
  { name: "Hache de l'aurore", cost: 1_000_000_000_000, power: 500, hitsSaved: 3, text: 'Forgée un matin de givre.' },
];

/* ------------------------------------------------------------- Transformer */

export const CRAFT = {
  /** Planches obtenues pour 1 bois, et pièces pour 1 planche. */
  plankYield: 1,
  plankPrice: 2,
  /** Passage à la scie lancé à la main : sa durée, et son volume en coups de hache (au moins ce que la scierie scie dans ce temps). */
  sawSeconds: 3, sawHits: 30,
  /** Fournée lancée à la main au séchoir. */
  drySeconds: 4, dryHits: 45,
  /** Livraison lancée à la main : le camion revient après ce délai. Chargement en coups de hache (au moins sa capacité sur ce temps). */
  tripSeconds: 8, tripHits: 60,
};

/** `only` : n'existe que sur ce continent. */
export interface OperatorDef { id: StationId; name: string; cost: number; text: string; only?: ContinentId }
/** Un opérateur par poste, embauché une fois : le poste travaille alors sans le joueur. */
export const OPERATORS: readonly OperatorDef[] = [
  { id: 'scierie', name: 'Opérateur de scierie', cost: 200, text: 'Il fait tourner la scie sans vous.' },
  { id: 'etuve', name: 'Opérateur de séchoir', cost: 350, text: 'Il nourrit le feu et sort les planches sans vous.', only: 'enneige' },
  { id: 'camion', name: 'Opérateur logistique', cost: 500, text: 'Il charge et envoie les camions sans vous.' },
];

/* -------------------------------------------------------------- Producteurs */

export interface ProducerDef {
  id: ProducerId; name: string; plural: string; stage: Stage;
  cost: number; growth: number; rate: number;
  /** Visible quand le joueur a gagné cette part du prix dans la partie. */
  revealAt: number; text: string;
  /** Un seul bâtiment qu'on améliore, au lieu d'une troupe qui grandit. */
  leveled?: true;
  /** Déjà là au début d'une partie. */
  start?: number;
  only?: ContinentId;
}
export const PRODUCERS: readonly ProducerDef[] = [
  { id: 'apprenti', name: 'Apprenti', plural: 'Apprentis', stage: 'bois', cost: 60, growth: 1.14, rate: 0.4, revealAt: 0, text: 'Coupe du bois avec entrain.' },
  { id: 'bucheron', name: 'Bûcheron', plural: 'Bûcherons', stage: 'bois', cost: 1_100, growth: 1.15, rate: 2.5, revealAt: 0.15, text: 'Abat un arbre sans transpirer.' },
  { id: 'scierie', name: 'Scierie', plural: 'Niveaux de scierie', stage: 'planches', cost: 300, growth: 1.155, rate: 10, revealAt: 0.15, text: 'Scie le bois et agrandit les stocks.', leveled: true, start: 1 },
  { id: 'etuve', name: 'Séchoir', plural: 'Niveaux de séchoir', stage: 'sechage', cost: 600, growth: 1.155, rate: 11, revealAt: 0.15, text: 'Dégèle et sèche les planches avant la vente.', leveled: true, start: 1, only: 'enneige' },
  { id: 'camion', name: 'Camion', plural: 'Camions', stage: 'vente', cost: 1_000, growth: 1.155, rate: 12, revealAt: 0.15, text: 'Livre et vend les planches.', start: 1 },
  { id: 'tracteur', name: 'Tracteur', plural: 'Tracteurs', stage: 'bois', cost: 300_000, growth: 1.16, rate: 25, revealAt: 0.15, text: 'Ramène des grumes du fond des bois.' },
  { id: 'abatteuse', name: 'Abatteuse', plural: 'Abatteuses', stage: 'bois', cost: 90_000_000, growth: 1.18, rate: 300, revealAt: 0.15, text: 'Coupe, ébranche et empile sans pause.' },
];

/** À chacun de ces effectifs, la production du type est multipliée. */
export const MILESTONES: readonly number[] = [10, 25, 50, 75, 100, 125, 150, 175, 200, 250, 300, 350, 400, 450, 500];
export const MILESTONE_MULTIPLIER = 2;

/* ------------------------------------------------------------------- Stocks */

/**
 * Tous les stocks suivent le niveau de la scierie.
 * Place = (base + hits coups de hache + seconds de sciage) × (1 + niveau de scierie × roomPerLevel).
 * Un stock plein bloque l'étape d'avant : plus de bois coupé, ou plus de sciage.
 */
export const STORAGE = { base: 25, hits: 25, seconds: 12, roomPerLevel: 0.05 };

export interface SawmillStageDef { level: number; name: string; text: string }
/** Allure de la scierie selon son niveau. Chaque seuil est aussi un palier de vitesse, sauf le premier. */
export const SAWMILL_STAGES: readonly SawmillStageDef[] = [
  { level: 1, name: 'Scie à bras', text: "Deux scieurs, une longue lame et le temps qu'il faut." },
  { level: 10, name: 'Scie battante', text: 'La lame monte et descend sous un petit toit.' },
  { level: 25, name: 'Scierie à tapis', text: "Les rondins avancent seuls jusqu'à la lame." },
  { level: 50, name: 'Grande scierie', text: 'Deux lames sous un grand toit.' },
  { level: 100, name: 'Deuxième scierie', text: 'Une seconde ligne ouvre juste à côté.' },
];

/* ----------------------------------------------------------------- Ateliers */

export interface WorkshopDef {
  id: WorkshopId; name: string; product: string; cost: number; growth: number;
  /**
   * sciage : récupère les restes du bois scié. planches : transforme une part des planches vendues.
   * foret : rapporte tout seul, au rythme de l'équipe de coupe.
   */
  source: 'sciage' | 'planches' | 'foret';
  /** Part par niveau : des planches transformées, ou de la valeur des planches gagnée en plus. */
  share: number;
  /** Prix de l'objet, en multiple du prix de la planche (source « planches »). */
  price: number;
  requires: Requirement; text: string;
}
export const WORKSHOP_MAX = 10;
/** Investissements facultatifs : rien ne les impose, ils ajoutent des revenus à la chaîne. */
export const WORKSHOPS: readonly WorkshopDef[] = [
  { id: 'ecorce', name: "Broyeur d'écorce", product: 'paillis', source: 'sciage', cost: 3_000, growth: 2.6, share: 0.02, price: 1, requires: { type: 'producer', id: 'scierie', count: 5 }, text: "L'écorce perdue devient du paillis de jardin." },
  { id: 'palettes', name: 'Atelier de palettes', product: 'palettes', source: 'planches', cost: 25_000, growth: 2.6, share: 0.04, price: 2, requires: { type: 'producer', id: 'camion', count: 3 }, text: 'Quelques planches, des clous, et ça vaut plus cher.' },
  { id: 'granules', name: 'Presse à granulés', product: 'granulés', source: 'sciage', cost: 200_000, growth: 2.6, share: 0.02, price: 1, requires: { type: 'producer', id: 'scierie', count: 25 }, text: 'La sciure pressée chauffe tout le village.' },
  { id: 'nichoirs', name: 'Fabrique de nichoirs', product: 'nichoirs', source: 'planches', cost: 4_000_000, growth: 2.6, share: 0.03, price: 3, requires: { type: 'zone', id: 'chenaie' }, text: 'Les mésanges ont déjà réservé.' },
  { id: 'sirop', name: 'Cabane à sucre', product: 'sirop', source: 'foret', cost: 400_000_000, growth: 2.6, share: 0.04, price: 1, requires: { type: 'zone', id: 'erabliere' }, text: 'Le sirop coule goutte à goutte.' },
  { id: 'jouets', name: 'Atelier de jouets', product: 'jouets', source: 'planches', cost: 1_500_000_000, growth: 2.6, share: 0.02, price: 6, requires: { type: 'producer', id: 'scierie', count: 75 }, text: 'Petits trains et canards à roulettes, faits main.' },
];

/* -------------------------------------------------------------------- Zones */

export interface SpeciesDef { id: SpeciesId; name: string; hits: number; wood: number; regrow: number }
/** wood : multiplicateur de bois par coup. regrow : repousse complète en secondes. */
export const SPECIES: Readonly<Record<SpeciesId, SpeciesDef>> = {
  bouleau: { id: 'bouleau', name: 'Bouleau', hits: 5, wood: 1, regrow: 16 },
  sapin: { id: 'sapin', name: 'Sapin', hits: 6, wood: 1.6, regrow: 19 },
  chene: { id: 'chene', name: 'Chêne', hits: 7, wood: 2.5, regrow: 22 },
  erable: { id: 'erable', name: 'Érable', hits: 7, wood: 4, regrow: 22 },
  sequoia: { id: 'sequoia', name: 'Séquoia', hits: 10, wood: 7, regrow: 28 },
  epicea: { id: 'epicea', name: 'Épicéa', hits: 5, wood: 1, regrow: 16 },
  meleze: { id: 'meleze', name: 'Mélèze', hits: 6, wood: 1.7, regrow: 19 },
  pin: { id: 'pin', name: 'Pin givré', hits: 7, wood: 2.8, regrow: 22 },
  argente: { id: 'argente', name: 'Bouleau argenté', hits: 7, wood: 4.5, regrow: 22 },
  cedre: { id: 'cedre', name: 'Cèdre bleu', hits: 10, wood: 8, regrow: 28 },
};

export interface ZoneDef { id: ZoneId; name: string; species: SpeciesId; cost: number; production: number; trees: number; text: string }
/** production : multiplicateur permanent de toute l'équipe une fois la zone ouverte. */
export const ZONES: readonly ZoneDef[] = [
  { id: 'clairiere', name: 'La clairière', species: 'bouleau', cost: 0, production: 1, trees: 12, text: 'Là où tout commence.' },
  { id: 'sapiniere', name: 'La sapinière', species: 'sapin', cost: 18_000, production: 1.4, trees: 10, text: 'Ça sent bon la résine.' },
  { id: 'chenaie', name: 'La chênaie', species: 'chene', cost: 26_000_000, production: 1.4, trees: 9, text: 'Des troncs plus vieux que le village.' },
  { id: 'erabliere', name: "L'érablière", species: 'erable', cost: 17_000_000_000, production: 1.5, trees: 9, text: "L'automne y dure toute l'année." },
  { id: 'sequoias', name: 'Les séquoias', species: 'sequoia', cost: 150_000_000_000, production: 2, trees: 7, text: 'Les géants vous attendaient.' },
];

/** Pépinière : chaque niveau accélère la repousse et enrichit la forêt. */
export const NURSERY = {
  cost: 250, growth: 1.75,
  regrowthPerLevel: 0.12, productionPerLevel: 0.04,
  revealAtEarned: 120,
};

/* ------------------------------------------------------------ Améliorations */

export type Effect =
  | { type: 'tap'; mult: number }
  | { type: 'tapShare'; add: number }
  | { type: 'crit'; add: number }
  | { type: 'producer'; id: ProducerId; mult: number }
  | { type: 'production'; mult: number }
  | { type: 'yield'; mult: number }
  | { type: 'price'; mult: number }
  | { type: 'regrowth'; mult: number }
  | { type: 'tend'; mult: number }
  | { type: 'offline'; add: number }
  | { type: 'bonusRate'; mult: number }
  | { type: 'bonusDuration'; mult: number };

export type Requirement =
  | { type: 'axe'; level: number }
  | { type: 'producer'; id: ProducerId; count: number }
  | { type: 'zone'; id: ZoneId }
  | { type: 'nursery'; level: number }
  | { type: 'earned'; amount: number };

export interface UpgradeDef { id: string; name: string; cost: number; effect: Effect; requires: Requirement; only?: ContinentId }
export const UPGRADES: readonly UpgradeDef[] = [
  // Coupe
  { id: 'pierre', name: 'Pierre à aiguiser', cost: 300, effect: { type: 'tap', mult: 1.75 }, requires: { type: 'axe', level: 1 } },
  { id: 'gants', name: 'Gants en cuir', cost: 25_000, effect: { type: 'tap', mult: 1.5 }, requires: { type: 'axe', level: 2 } },
  { id: 'cible', name: "Cible d'entraînement", cost: 40_000, effect: { type: 'crit', add: 0.06 }, requires: { type: 'axe', level: 2 } },
  { id: 'elan', name: 'Coup de main', cost: 250_000, effect: { type: 'tapShare', add: 0.015 }, requires: { type: 'producer', id: 'bucheron', count: 10 } },
  { id: 'enclume', name: 'Enclume du forgeron', cost: 15_000_000, effect: { type: 'tap', mult: 1.75 }, requires: { type: 'axe', level: 3 } },
  { id: 'totem', name: 'Totem du bûcheron', cost: 8_000_000_000, effect: { type: 'tapShare', add: 0.025 }, requires: { type: 'axe', level: 4 } },
  // Équipe
  { id: 'bottes', name: 'Bottes neuves', cost: 800, effect: { type: 'producer', id: 'apprenti', mult: 2 }, requires: { type: 'producer', id: 'apprenti', count: 5 } },
  { id: 'ecole', name: 'École forestière', cost: 90_000, effect: { type: 'producer', id: 'apprenti', mult: 3 }, requires: { type: 'producer', id: 'apprenti', count: 25 } },
  { id: 'chemises', name: 'Chemises à carreaux', cost: 16_000, effect: { type: 'producer', id: 'bucheron', mult: 2 }, requires: { type: 'producer', id: 'bucheron', count: 5 } },
  { id: 'tronconneuses', name: 'Tronçonneuses', cost: 6_000_000, effect: { type: 'producer', id: 'bucheron', mult: 3 }, requires: { type: 'producer', id: 'bucheron', count: 25 } },
  { id: 'lame', name: 'Lame circulaire', cost: 7_000, effect: { type: 'producer', id: 'scierie', mult: 2 }, requires: { type: 'producer', id: 'scierie', count: 5 } },
  { id: 'roue', name: 'Roue à eau', cost: 900_000, effect: { type: 'producer', id: 'scierie', mult: 2 }, requires: { type: 'producer', id: 'scierie', count: 15 } },
  { id: 'vapeur', name: 'Machine à vapeur', cost: 300_000_000, effect: { type: 'producer', id: 'scierie', mult: 3 }, requires: { type: 'producer', id: 'scierie', count: 30 } },
  { id: 'poele', name: 'Poêle en fonte', cost: 12_000, effect: { type: 'producer', id: 'etuve', mult: 2 }, requires: { type: 'producer', id: 'etuve', count: 5 }, only: 'enneige' },
  { id: 'soufflerie', name: 'Soufflerie', cost: 1_500_000, effect: { type: 'producer', id: 'etuve', mult: 2 }, requires: { type: 'producer', id: 'etuve', count: 15 }, only: 'enneige' },
  { id: 'chaudiere', name: 'Grande chaudière', cost: 400_000_000, effect: { type: 'producer', id: 'etuve', mult: 3 }, requires: { type: 'producer', id: 'etuve', count: 30 }, only: 'enneige' },
  { id: 'route', name: 'Route empierrée', cost: 30_000, effect: { type: 'producer', id: 'camion', mult: 2 }, requires: { type: 'producer', id: 'camion', count: 5 } },
  { id: 'quai', name: 'Quai de chargement', cost: 3_000_000, effect: { type: 'producer', id: 'camion', mult: 2 }, requires: { type: 'producer', id: 'camion', count: 15 } },
  { id: 'station', name: 'Station-service', cost: 600_000_000, effect: { type: 'producer', id: 'camion', mult: 3 }, requires: { type: 'producer', id: 'camion', count: 30 } },
  { id: 'remorque', name: 'Remorque longue', cost: 3_000_000, effect: { type: 'producer', id: 'tracteur', mult: 2 }, requires: { type: 'producer', id: 'tracteur', count: 5 } },
  { id: 'treuil', name: 'Treuil forestier', cost: 600_000_000, effect: { type: 'producer', id: 'tracteur', mult: 3 }, requires: { type: 'producer', id: 'tracteur', count: 25 } },
  { id: 'radio', name: 'Antenne radio', cost: 900_000_000, effect: { type: 'producer', id: 'abatteuse', mult: 2 }, requires: { type: 'producer', id: 'abatteuse', count: 5 } },
  { id: 'atelier', name: 'Atelier mécanique', cost: 300_000_000_000, effect: { type: 'producer', id: 'abatteuse', mult: 3 }, requires: { type: 'producer', id: 'abatteuse', count: 25 } },
  // Bois et vente
  { id: 'sechoir', name: 'Abri à planches', cost: 4_500, effect: { type: 'yield', mult: 1.25 }, requires: { type: 'producer', id: 'scierie', count: 3 } },
  { id: 'four', name: 'Four à bois', cost: 900_000, effect: { type: 'yield', mult: 1.4 }, requires: { type: 'producer', id: 'scierie', count: 10 } },
  { id: 'enseigne', name: 'Enseigne peinte', cost: 2_000, effect: { type: 'price', mult: 1.25 }, requires: { type: 'earned', amount: 700 } },
  { id: 'comptoir', name: 'Comptoir de vente', cost: 250_000, effect: { type: 'price', mult: 1.4 }, requires: { type: 'producer', id: 'camion', count: 5 } },
  { id: 'label', name: 'Label forêt durable', cost: 60_000_000, effect: { type: 'price', mult: 1.5 }, requires: { type: 'nursery', level: 8 } },
  { id: 'ebeniste', name: "Atelier d'ébéniste", cost: 9_000_000_000, effect: { type: 'price', mult: 2 }, requires: { type: 'zone', id: 'erabliere' } },
  // Vie du camp
  { id: 'feu', name: 'Feu de camp', cost: 3_000, effect: { type: 'production', mult: 1.2 }, requires: { type: 'producer', id: 'apprenti', count: 3 } },
  { id: 'cantine', name: 'Cantine', cost: 180_000, effect: { type: 'production', mult: 1.25 }, requires: { type: 'zone', id: 'sapiniere' } },
  { id: 'ruches', name: 'Ruches', cost: 20_000_000, effect: { type: 'production', mult: 1.25 }, requires: { type: 'zone', id: 'chenaie' } },
  { id: 'eolienne', name: 'Moulin à vent', cost: 4_000_000_000, effect: { type: 'production', mult: 1.5 }, requires: { type: 'zone', id: 'erabliere' } },
  // Forêt
  { id: 'arrosoir', name: 'Arrosoir', cost: 1_500, effect: { type: 'tend', mult: 2 }, requires: { type: 'nursery', level: 1 } },
  { id: 'compost', name: 'Compost', cost: 40_000, effect: { type: 'regrowth', mult: 1.4 }, requires: { type: 'nursery', level: 4 } },
  { id: 'serre', name: 'Serre', cost: 20_000_000, effect: { type: 'regrowth', mult: 1.5 }, requires: { type: 'nursery', level: 8 } },
  // Bonus et absence
  { id: 'noisetier', name: 'Noisetier', cost: 30_000, effect: { type: 'bonusRate', mult: 1.35 }, requires: { type: 'earned', amount: 6_000 } },
  { id: 'longuevue', name: 'Tour de guet', cost: 4_000_000, effect: { type: 'bonusDuration', mult: 1.5 }, requires: { type: 'earned', amount: 200_000 } },
  { id: 'lanternes', name: 'Lanternes', cost: 20_000, effect: { type: 'offline', add: 0.2 }, requires: { type: 'producer', id: 'camion', count: 2 } },
  { id: 'gardien', name: 'Chien de garde', cost: 6_000_000, effect: { type: 'offline', add: 0.3 }, requires: { type: 'producer', id: 'camion', count: 10 } },
];

/* ------------------------------------------------------------ Contremaîtres */

export interface ForemanDef { stage: Stage; name: string; cost: number; text: string; only?: ContinentId }
/** Un chef par étape, embauché une fois. De temps en temps, il lance un coup de collier à la demande du joueur. */
export const FOREMEN: readonly ForemanDef[] = [
  { stage: 'bois', name: 'Contremaître de coupe', cost: 30_000, text: 'Il connaît chaque arbre par son prénom.' },
  { stage: 'planches', name: 'Contremaître de scierie', cost: 45_000, text: 'Il règle la lame à l\'oreille.' },
  { stage: 'sechage', name: 'Contremaître de séchoir', cost: 60_000, text: 'Il sait à l\'odeur quand une planche est sèche.', only: 'enneige' },
  { stage: 'vente', name: 'Contremaître des quais', cost: 80_000, text: 'Il fait partir deux camions quand un seul attend.' },
];
/** Coup de collier : vitesse de l'étape, durée, puis repos avant le suivant (secondes). */
export const RUSH = { multiplier: 2, seconds: 60, rest: 240 };

/* ---------------------------------------------------------------- Commandes */

/** Ce qu'un client peut commander : des planches, ou l'objet d'un atelier. */
export type ProductId = 'planches' | WorkshopId;
export interface ClientDef { id: string; name: string; wants: readonly ProductId[]; thanks: string }
export const CLIENTS: readonly ClientDef[] = [
  { id: 'port', name: 'Le port', wants: ['palettes', 'planches'], thanks: 'Les quais sont pleins à craquer.' },
  { id: 'ecole', name: "L'école", wants: ['jouets', 'nichoirs', 'planches'], thanks: 'La cour a retrouvé le sourire.' },
  { id: 'jardin', name: 'Le jardin public', wants: ['ecorce', 'nichoirs', 'planches'], thanks: 'Les massifs sont bien au chaud.' },
  { id: 'boulangerie', name: 'La boulangerie', wants: ['granules', 'sirop', 'palettes'], thanks: 'Le four ne s\'éteint plus.' },
  { id: 'menuiserie', name: 'La menuiserie', wants: ['planches'], thanks: 'Trois armoires sont déjà montées.' },
  { id: 'mairie', name: 'La mairie', wants: ['planches', 'nichoirs', 'palettes'], thanks: 'Le kiosque de la place est tout neuf.' },
  { id: 'auberge', name: "L'auberge", wants: ['granules', 'sirop', 'planches'], thanks: 'Les clients ne veulent plus partir.' },
  { id: 'marche', name: 'Le marché', wants: ['sirop', 'jouets', 'ecorce'], thanks: 'Tout est parti avant midi.' },
];
export interface OrderSize { name: string; /** Secondes de production demandées. */ seconds: number; /** Prime, en part du revenu de ce temps. */ pay: number }
export const ORDERS = {
  requires: { type: 'producer', id: 'camion', count: 2 } as Requirement,
  /** Une offre de chaque taille, à choisir : le client du jour dépend du hasard. */
  sizes: [
    { name: 'Petite', seconds: 120, pay: 0.3 },
    { name: 'Moyenne', seconds: 300, pay: 0.36 },
    { name: 'Grosse', seconds: 720, pay: 0.42 },
  ] as readonly OrderSize[],
  /** Les objets des ateliers paient mieux que les planches. */
  craftBonus: 1.35,
  /** Autres primes : une montgolfière d'équipe, ou des graines après une première nouvelle forêt. */
  boostChance: 0.2, boostSeconds: 40,
  seedChance: 0.3, seedShare: 0.02,
  /** Sans choix du joueur, de nouveaux clients passent après ce délai (secondes). */
  refresh: 600,
  /** Repos entre une livraison et les offres suivantes. */
  pause: 20,
};

/* -------------------------------------------------------------------- Bonus */

export const BONUS = {
  firstDelay: 75, minDelay: 70, maxDelay: 150, lifetime: 14,
  weights: { ecureuil: 5, champignon: 3, montgolfiere: 2 } as Record<BonusId, number>,
  /** Écureuil : secondes de production, avec un plancher en coups de hache. */
  squirrelSeconds: 45, squirrelHits: 40,
  frenzyMultiplier: 4, frenzyDuration: 15,
  boostMultiplier: 3, boostDuration: 30,
};

/* ----------------------------------------------------------------- Prestige */

export const PRESTIGE = {
  /** graines = (pièces gagnées dans la partie / divisor) ^ exponent */
  divisor: 20_000_000, exponent: 0.25,
  /** Gain minimal pour pouvoir replanter une nouvelle forêt. */
  minSeeds: 10,
  /** Bonus permanent de production et de coupe par graine gagnée. */
  bonusPerSeed: 0.05,
};

export type PerkId = 'outils' | 'amis' | 'memoire' | 'reputation' | 'carte' | 'flair' | 'veillee';
export interface PerkDef { id: PerkId; name: string; costs: readonly number[]; value: number; text: string }
/** Héritage : atouts permanents payés en graines (le bonus par graine est conservé). */
export const PERKS: readonly PerkDef[] = [
  { id: 'outils', name: 'Outils de famille', costs: [4, 25, 150], value: 1, text: 'Commence avec une meilleure hache : +1 niveau.' },
  { id: 'amis', name: 'Vieux amis', costs: [5, 20, 80, 300], value: 5, text: 'Commence avec tous les opérateurs, 5 apprentis et 1 niveau de scierie de plus.' },
  { id: 'memoire', name: 'Mémoire de la forêt', costs: [6, 30, 120], value: 0.3, text: 'Repousse 30 % plus rapide.' },
  { id: 'reputation', name: 'Bonne réputation', costs: [8, 40, 200, 1_000], value: 0.25, text: 'Planches vendues 25 % plus cher.' },
  { id: 'carte', name: 'Vieille carte', costs: [10, 60, 300], value: 0.25, text: 'Zones 25 % moins chères.' },
  { id: 'flair', name: 'Ami des animaux', costs: [6, 35, 180], value: 0.25, text: 'Bonus 25 % plus fréquents.' },
  { id: 'veillee', name: 'Longues veillées', costs: [5, 25], value: 0.15, text: 'Gains hors ligne : +15 points.' },
];

/* --------------------------------------------------------------- Hors ligne */

export const OFFLINE = {
  capSeconds: 8 * 3600,
  efficiency: 0.5,
  /** En dessous, l'absence compte comme du temps normal, sans écran de retour. */
  graceSeconds: 90,
  steps: 1_500,
};

/* ------------------------------------------------------------------- Succès */

export const ACHIEVEMENT_BONUS = 0.02;

export type StatKey =
  | 'taps' | 'treesFelled' | 'treesTended' | 'crits' | 'bonuses' | 'coinsAllTime' | 'woodAllTime' | 'planksAllTime' | 'soldAllTime'
  | 'orders' | 'rushes' | 'continents' | 'foremen'
  | 'prestiges' | 'seedsTotal' | 'axe' | 'zones' | 'nursery' | 'upgrades' | 'playSeconds'
  /** Ateliers ouverts, et somme de leurs niveaux. */
  | 'workshops' | 'craft'
  /** Opérateurs affectés, au total ou à un poste. */
  | 'operators' | `operator:${StationId}`
  /** Compté sur le continent où l'on est, sans jamais repartir de zéro. */
  | `here:${'felled' | 'sawn' | 'dried' | 'sold' | 'orders' | 'replants'}`
  | `producer:${ProducerId}`;

export interface AchievementDef { id: string; name: string; stat: StatKey; target: number }
export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: 'taps1', name: 'Premières ampoules', stat: 'taps', target: 100 },
  { id: 'taps2', name: 'Bras solides', stat: 'taps', target: 1_000 },
  { id: 'taps3', name: 'Infatigable', stat: 'taps', target: 10_000 },
  { id: 'fell1', name: 'Attention, ça tombe\u00a0!', stat: 'treesFelled', target: 10 },
  { id: 'fell2', name: 'Clairière dégagée', stat: 'treesFelled', target: 150 },
  { id: 'fell3', name: 'Mille troncs', stat: 'treesFelled', target: 1_000 },
  { id: 'tend1', name: 'Main verte', stat: 'treesTended', target: 25 },
  { id: 'tend2', name: "Planteur d'avenir", stat: 'treesTended', target: 500 },
  { id: 'crit1', name: 'Pile dans le fil', stat: 'crits', target: 25 },
  { id: 'crit2', name: 'Œil de lynx', stat: 'crits', target: 500 },
  { id: 'bonus1', name: 'Bien vu\u00a0!', stat: 'bonuses', target: 1 },
  { id: 'bonus2', name: 'Ami des écureuils', stat: 'bonuses', target: 15 },
  { id: 'bonus3', name: 'Rien ne vous échappe', stat: 'bonuses', target: 75 },
  { id: 'coins1', name: 'Premier millier', stat: 'coinsAllTime', target: 1e3 },
  { id: 'coins2', name: 'Millionnaire', stat: 'coinsAllTime', target: 1e6 },
  { id: 'coins3', name: 'Milliardaire', stat: 'coinsAllTime', target: 1e9 },
  { id: 'coins4', name: 'Magnat du bois', stat: 'coinsAllTime', target: 1e12 },
  { id: 'coins5', name: "Légende de l'érable", stat: 'coinsAllTime', target: 1e15 },
  { id: 'wood1', name: 'Tas de bûches', stat: 'woodAllTime', target: 1e4 },
  { id: 'wood2', name: 'Montagne de bûches', stat: 'woodAllTime', target: 1e8 },
  { id: 'auto1', name: 'Passer la main', stat: 'operators', target: 2 },
  { id: 'app1', name: "Maître d'apprentissage", stat: 'producer:apprenti', target: 25 },
  { id: 'app2', name: 'Grande promotion', stat: 'producer:apprenti', target: 100 },
  { id: 'buch1', name: 'Belle équipe', stat: 'producer:bucheron', target: 25 },
  { id: 'buch2', name: 'Barbes à perte de vue', stat: 'producer:bucheron', target: 100 },
  { id: 'stock1', name: 'Bien rangé', stat: 'producer:scierie', target: 10 },
  { id: 'scie1', name: 'Ça sent la sciure', stat: 'producer:scierie', target: 25 },
  { id: 'stock2', name: 'Deux lames valent mieux', stat: 'producer:scierie', target: 100 },
  { id: 'cam1', name: 'Chef de convoi', stat: 'producer:camion', target: 25 },
  { id: 'trac1', name: 'Gros moteurs', stat: 'producer:tracteur', target: 25 },
  { id: 'abat1', name: 'Géants de métal', stat: 'producer:abatteuse', target: 10 },
  { id: 'zone1', name: 'Explorateur', stat: 'zones', target: 2 },
  { id: 'zone2', name: 'Au pays des géants', stat: 'zones', target: 5 },
  { id: 'nurs1', name: 'Pépiniériste', stat: 'nursery', target: 5 },
  { id: 'nurs2', name: 'Forêt généreuse', stat: 'nursery', target: 15 },
  { id: 'work1', name: 'Rien ne se perd', stat: 'workshops', target: 1 },
  { id: 'work2', name: "Village d'artisans", stat: 'workshops', target: 6 },
  { id: 'work3', name: 'Mains en or', stat: 'craft', target: 40 },
  { id: 'axe1', name: 'Belle lame', stat: 'axe', target: 3 },
  { id: 'axe2', name: "Forgée à l'aurore", stat: 'axe', target: 6 },
  { id: 'upg1', name: 'Bricoleur', stat: 'upgrades', target: 10 },
  { id: 'upg2', name: 'Camp modèle', stat: 'upgrades', target: 30 },
  { id: 'ord1', name: 'Parole tenue', stat: 'orders', target: 1 },
  { id: 'ord2', name: 'Fournisseur attitré', stat: 'orders', target: 15 },
  { id: 'ord3', name: 'Toute la région en parle', stat: 'orders', target: 75 },
  { id: 'rush1', name: 'Coup de collier', stat: 'rushes', target: 5 },
  { id: 'rush2', name: 'Cadence infernale, mais détendue', stat: 'rushes', target: 100 },
  { id: 'cont1', name: 'Grand voyageur', stat: 'continents', target: 2 },
  { id: 'sech1', name: 'Bien au sec', stat: 'producer:etuve', target: 25 },
  { id: 'coins6', name: 'Trésor des glaces', stat: 'coinsAllTime', target: 1e18 },
  { id: 'pres1', name: 'Une nouvelle forêt', stat: 'prestiges', target: 1 },
  { id: 'pres2', name: 'Cinq générations', stat: 'prestiges', target: 5 },
  { id: 'seed1', name: 'Semeur doré', stat: 'seedsTotal', target: 100 },
  { id: 'time1', name: 'Une journée au grand air', stat: 'playSeconds', target: 6 * 3600 },
];

/* ---------------------------------------------------------------- Objectifs */

export interface GoalDef { id: string; name: string; stat: StatKey; target: number; coins: number; seconds: number }
/** Suite guidée. Récompense : le plus grand entre `coins` et `seconds` de production. */
export const GOALS: readonly GoalDef[] = [
  // Le premier paie tout juste le premier apprenti : la suite se fait à deux.
  { id: 'g1', name: 'Abattez un arbre', stat: 'treesFelled', target: 1, coins: 60, seconds: 0 },
  { id: 'g4', name: 'Embauchez un apprenti', stat: 'producer:apprenti', target: 1, coins: 10, seconds: 0 },
  { id: 'g1b', name: 'Faites tourner la scie', stat: 'planksAllTime', target: 1, coins: 10, seconds: 0 },
  { id: 'g1c', name: 'Envoyez le camion', stat: 'soldAllTime', target: 1, coins: 20, seconds: 0 },
  { id: 'g3', name: 'Achetez la hache de fer', stat: 'axe', target: 1, coins: 25, seconds: 0 },
  { id: 'g7', name: 'Affectez un opérateur à la scierie', stat: 'operator:scierie', target: 1, coins: 60, seconds: 0 },
  { id: 'g10', name: 'Affectez un opérateur logistique', stat: 'operator:camion', target: 1, coins: 120, seconds: 0 },
  { id: 'g5', name: 'Touchez 3 pousses pour les arroser', stat: 'treesTended', target: 3, coins: 80, seconds: 0 },
  { id: 'g6', name: 'Ayez 5 apprentis', stat: 'producer:apprenti', target: 5, coins: 150, seconds: 30 },
  { id: 'g7b', name: 'Scierie niveau 3', stat: 'producer:scierie', target: 3, coins: 250, seconds: 30 },
  { id: 'g8', name: 'Embauchez un bûcheron', stat: 'producer:bucheron', target: 1, coins: 250, seconds: 30 },
  { id: 'g9', name: 'Ouvrez la pépinière', stat: 'nursery', target: 1, coins: 250, seconds: 30 },
  { id: 'g10b', name: 'Ayez 2 camions', stat: 'producer:camion', target: 2, coins: 500, seconds: 40 },
  { id: 'g10c', name: 'Livrez une commande', stat: 'here:orders', target: 1, coins: 500, seconds: 40 },
  { id: 'g11', name: "Attrapez un bonus dans la forêt", stat: 'bonuses', target: 1, coins: 600, seconds: 40 },
  { id: 'g12', name: 'Débloquez la sapinière', stat: 'zones', target: 2, coins: 1_500, seconds: 60 },
  { id: 'g12b', name: 'Ouvrez un atelier', stat: 'workshops', target: 1, coins: 2_000, seconds: 60 },
  { id: 'g13', name: 'Ayez 10 bûcherons', stat: 'producer:bucheron', target: 10, coins: 3_000, seconds: 60 },
  { id: 'g13b', name: 'Nommez un contremaître', stat: 'foremen', target: 1, coins: 5_000, seconds: 60 },
  { id: 'g14', name: 'Achetez un tracteur', stat: 'producer:tracteur', target: 1, coins: 5_000, seconds: 60 },
  { id: 'g15', name: 'Ayez 10 améliorations', stat: 'upgrades', target: 10, coins: 8_000, seconds: 60 },
  { id: 'g15b', name: 'Scierie niveau 25', stat: 'producer:scierie', target: 25, coins: 10_000, seconds: 60 },
  { id: 'g16', name: 'Débloquez la chênaie', stat: 'zones', target: 3, coins: 30_000, seconds: 60 },
  { id: 'g17', name: 'Abattez 200 arbres', stat: 'treesFelled', target: 200, coins: 50_000, seconds: 60 },
  { id: 'g18', name: 'Achetez une abatteuse', stat: 'producer:abatteuse', target: 1, coins: 100_000, seconds: 60 },
  { id: 'g19', name: "Débloquez l'érablière", stat: 'zones', target: 4, coins: 1e6, seconds: 60 },
  { id: 'g19b', name: 'Ouvrez 4 ateliers', stat: 'workshops', target: 4, coins: 1e6, seconds: 60 },
  { id: 'g20', name: 'Pépinière niveau 10', stat: 'nursery', target: 10, coins: 1e6, seconds: 60 },
  { id: 'g21', name: 'Ayez 20 améliorations', stat: 'upgrades', target: 20, coins: 5e6, seconds: 60 },
  { id: 'g22', name: 'Plantez une nouvelle forêt', stat: 'prestiges', target: 1, coins: 1_000, seconds: 0 },
  { id: 'g23', name: 'Débloquez les séquoias', stat: 'zones', target: 5, coins: 1e7, seconds: 120 },
  { id: 'g24', name: 'Gagnez 100 graines en tout', stat: 'seedsTotal', target: 100, coins: 1e7, seconds: 180 },
  { id: 'g24b', name: 'Découvrez un deuxième continent', stat: 'continents', target: 2, coins: 1e8, seconds: 180 },
  { id: 'g25', name: 'Gagnez 1 000 graines en tout', stat: 'seedsTotal', target: 1_000, coins: 1e9, seconds: 300 },
];

/** Suite guidée des Terres enneigées. Les pièces sont multipliées comme les prix du continent. */
export const SNOW_GOALS: readonly GoalDef[] = [
  { id: 'n1', name: 'Abattez un épicéa', stat: 'here:felled', target: 1, coins: 60, seconds: 0 },
  { id: 'n2', name: 'Embauchez un apprenti', stat: 'producer:apprenti', target: 1, coins: 10, seconds: 0 },
  { id: 'n3', name: 'Sciez le bois gelé', stat: 'here:sawn', target: 1, coins: 15, seconds: 0 },
  { id: 'n4', name: 'Allumez le séchoir', stat: 'here:dried', target: 1, coins: 25, seconds: 0 },
  { id: 'n5', name: 'Envoyez le camion', stat: 'here:sold', target: 1, coins: 60, seconds: 0 },
  { id: 'n6', name: 'Affectez les trois opérateurs', stat: 'operators', target: 3, coins: 300, seconds: 0 },
  { id: 'n7', name: 'Séchoir niveau 5', stat: 'producer:etuve', target: 5, coins: 400, seconds: 30 },
  { id: 'n8', name: 'Ouvrez le plateau des mélèzes', stat: 'zones', target: 2, coins: 1_500, seconds: 60 },
  { id: 'n9', name: 'Livrez 3 commandes', stat: 'here:orders', target: 3, coins: 3_000, seconds: 60 },
  { id: 'n10', name: 'Séchoir niveau 25', stat: 'producer:etuve', target: 25, coins: 10_000, seconds: 60 },
  { id: 'n11', name: 'Nommez 4 contremaîtres', stat: 'foremen', target: 4, coins: 20_000, seconds: 60 },
  { id: 'n12', name: 'Ouvrez la pinède givrée', stat: 'zones', target: 3, coins: 30_000, seconds: 60 },
  { id: 'n13', name: "Ouvrez les bouleaux d'argent", stat: 'zones', target: 4, coins: 1e6, seconds: 60 },
  { id: 'n14', name: 'Replantez la forêt enneigée', stat: 'here:replants', target: 1, coins: 1_000, seconds: 0 },
  { id: 'n15', name: 'Ouvrez les cèdres bleus', stat: 'zones', target: 5, coins: 1e7, seconds: 120 },
  { id: 'n16', name: 'Livrez 20 commandes', stat: 'here:orders', target: 20, coins: 1e7, seconds: 180 },
];

/* --------------------------------------------------------------- Continents */

/** Zones des Terres enneigées : mêmes places sur la carte, autres arbres. Prix avant le multiplicateur du continent. */
export const SNOW_ZONES: readonly ZoneDef[] = [
  { id: 'clairiere', name: 'La clairière blanche', species: 'epicea', cost: 0, production: 1, trees: 12, text: 'La neige y craque sous les bottes.' },
  { id: 'sapiniere', name: 'Le plateau des mélèzes', species: 'meleze', cost: 20_000, production: 1.4, trees: 10, text: 'Des aiguilles dorées sur la neige.' },
  { id: 'chenaie', name: 'La pinède givrée', species: 'pin', cost: 22_000_000, production: 1.4, trees: 9, text: 'Le givre y tient jusqu\'en juin.' },
  { id: 'erabliere', name: "Les bouleaux d'argent", species: 'argente', cost: 14_000_000_000, production: 1.5, trees: 9, text: 'Ils tintent quand le vent se lève.' },
  { id: 'sequoias', name: 'Les cèdres bleus', species: 'cedre', cost: 120_000_000_000, production: 2, trees: 7, text: 'Ils étaient là avant la première neige.' },
];

export interface ContinentDef {
  id: ContinentId; name: string; text: string;
  /** Ce qu'on y fait et qu'on ne fait pas ailleurs. */
  rule: string;
  /** Nom de sa monnaie, qui ne se dépense que là. */
  money: string;
  /** Prix d'entrée, payé une fois avec la caisse du continent `from`. */
  entry: number; from: ContinentId | null;
  /** Par rapport aux Terres tempérées : ce que vaut une planche, et ce que coûte chaque achat. */
  value: number; cost: number;
  /** Graines d'or récoltées en replantant, à effort égal. */
  seeds: number;
  zones: readonly ZoneDef[]; goals: readonly GoalDef[];
  /** Annoncé sur la carte, pas encore jouable. */
  soon?: true;
}
/** Chaque continent a sa caisse, son village et sa forêt. Les graines d'or, l'héritage et les succès valent partout. */
export const CONTINENTS: readonly ContinentDef[] = [
  { id: 'tempere', name: 'Terres tempérées', text: 'Bouleaux, chênes et séquoias.', rule: 'Là où tout commence.', money: "pièces d'or", entry: 0, from: null, value: 1, cost: 1, seeds: 1, zones: ZONES, goals: GOALS },
  { id: 'enneige', name: 'Terres enneigées', text: 'Épicéas, mélèzes et cèdres bleus.', rule: 'Le bois arrive gelé : il passe par un séchoir avant la vente.', money: 'pièces de givre', entry: 2_000_000_000_000, from: 'tempere', value: 1_000, cost: 5_000, seeds: 2, zones: SNOW_ZONES, goals: SNOW_GOALS },
  { id: 'tropical', name: 'Terres tropicales', text: 'Teck et ébène.', rule: 'Des bois rares, qui descendent la rivière sur des radeaux.', money: 'perles', entry: 0, from: 'enneige', value: 1_000_000, cost: 25_000_000, seeds: 3, zones: ZONES, goals: GOALS, soon: true },
  { id: 'bambou', name: 'Terres de bambou', text: 'Des bambous à perte de vue.', rule: 'Tout repousse en un clin d\'œil.', money: 'jades', entry: 0, from: 'tropical', value: 1_000_000_000, cost: 125_000_000_000, seeds: 4, zones: ZONES, goals: GOALS, soon: true },
];

/* ------------------------------------------------------------- Rythme visé */

/** Cibles vérifiées par le simulateur (secondes). */
export const PACING = {
  firstPurchase: 30,
  firstAutomation: 180,
  /** La scie et les camions ont chacun leur opérateur. */
  fullAutomation: 300,
  firstPrestige: [45 * 60, 60 * 60] as const,
  /** Un deuxième continent s'ouvre après la première nouvelle forêt, sans se faire attendre des jours. */
  secondContinent: [75 * 60, 3 * 3600] as const,
  /** Sur place : la chaîne complète tourne seule, séchoir compris. */
  snowAutomation: 300,
};
