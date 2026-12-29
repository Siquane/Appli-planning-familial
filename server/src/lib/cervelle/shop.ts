// The shop where the child dresses Cervelle. Pure: the catalogue, what is on
// sale on a given day, and who owns what. The drawings live in the app
// (cervelle: src/components/mascot/geometry.ts), keyed by the same ids.
//
// Slots: one item per slot. « couleur » is the brain's colour (« rose » is the
// default, free), « decor » is the scene behind Cervelle (none by default).
//
// Kinds:
//   normal      always on sale;
//   saison      on sale only between two dates each year, kept forever once bought;
//   legendaire  very expensive, a long-term goal;
//   badge       not for sale: unlocked by earning a badge (src/lib/cervelle/badges.ts);
//   chemin      not for sale: the prize at the end of a month's « chemin d'étoiles » (stars.ts);
//   avent       not for sale: behind a box of the advent calendar (advent.ts);
//   tresor      not for sale: won on the treasure map (islands.ts).

export type Slot = "tete" | "visage" | "cou" | "tenue" | "main" | "couleur" | "decor";
export const SLOTS: Slot[] = ["tete", "visage", "cou", "tenue", "main", "couleur", "decor"];

export type Kind = "normal" | "saison" | "legendaire" | "badge" | "chemin" | "avent" | "tresor";

export interface CatalogItem {
  id: string;
  name: string;
  slot: Slot;
  price: number;
  kind: Kind;
  /** saison: first and last day each year, « MM-DD » (may wrap over New Year). */
  season?: [string, string];
  /** badge: key of the badge that unlocks it (« regulier:3 », or « fete:noel » for any year). */
  badge?: { key: string; label: string };
  /** A themed series the child can complete (« sport », « musique »…), see SERIES. */
  series?: string;
}

/** Themed series of items to collect. Completing one is its own reward: the shop shows it. */
export const SERIES: { id: string; name: string }[] = [
  { id: "sport", name: "Sport" },
  { id: "sciences", name: "Sciences" },
  { id: "ecole", name: "École" },
  { id: "musique", name: "Musique" },
  { id: "animaux", name: "Animaux" },
  { id: "espace", name: "Espace" },
  { id: "histoire", name: "Histoire et géo" },
  { id: "metiers", name: "Métiers" },
];

const n = (id: string, name: string, slot: Slot, price: number): CatalogItem => ({ id, name, slot, price, kind: "normal" });
const s = (id: string, name: string, slot: Slot, price: number, from: string, to: string): CatalogItem => ({ id, name, slot, price, kind: "saison", season: [from, to] });
const l = (id: string, name: string, slot: Slot, price: number): CatalogItem => ({ id, name, slot, price, kind: "legendaire" });
const b = (id: string, name: string, slot: Slot, key: string, label: string): CatalogItem => ({ id, name, slot, price: 0, kind: "badge", badge: { key, label } });
const c = (id: string, name: string, slot: Slot): CatalogItem => ({ id, name, slot, price: 0, kind: "chemin" });
const a = (id: string, name: string, slot: Slot): CatalogItem => ({ id, name, slot, price: 0, kind: "avent" });
const t = (id: string, name: string, slot: Slot): CatalogItem => ({ id, name, slot, price: 0, kind: "tresor" });
/** A normal item that belongs to a series. */
const sr = (series: string, id: string, name: string, slot: Slot, price: number): CatalogItem => ({ ...n(id, name, slot, price), series });
/** Puts existing items in a series too. */
const SERIES_OF: Record<string, string> = { bandeau: "sport", casque: "musique", crayon: "ecole", livre: "ecole", loupe: "sciences", antennes: "espace", toque: "metiers" };

export const SHOP: CatalogItem[] = [
  // Tête
  n("casquette", "Casquette", "tete", 45),
  n("bandeau", "Bandeau de sport", "tete", 50),
  n("beret", "Béret", "tete", 75),
  n("paille", "Chapeau de paille", "tete", 90),
  n("toque", "Toque de chef", "tete", 105),
  n("casque", "Casque audio", "tete", 120),
  n("antennes", "Antennes d'extraterrestre", "tete", 135),
  n("sorcier", "Chapeau de magicien", "tete", 150),
  n("viking", "Casque de viking", "tete", 165),
  n("diplome", "Toque de diplômé", "tete", 180),
  n("couronne", "Couronne", "tete", 225),
  s("bonnet_noel", "Bonnet de Noël", "tete", 90, "12-01", "01-06"),
  s("citrouille", "Chapeau citrouille", "tete", 90, "10-15", "11-05"),
  s("lapin", "Oreilles de lapin", "tete", 75, "03-15", "04-30"),
  l("couronne_diamant", "Couronne de diamants", "tete", 900),
  b("couronne_or", "Couronne d'or", "tete", "regulier:3", "Régulier en or"),
  b("explorateur", "Chapeau d'explorateur", "tete", "explorateur:3", "Explorateur en or"),

  // Visage
  n("lunettes", "Lunettes rondes", "visage", 60),
  n("paillettes", "Joues pailletées", "visage", 50),
  n("moustache", "Moustache", "visage", 70),
  n("soleil", "Lunettes de soleil", "visage", 75),
  n("monocle", "Monocle", "visage", 105),
  n("masque", "Masque de super-héros", "visage", 135),
  b("chauve_souris", "Masque chauve-souris", "visage", "fete:halloween", "Halloween"),

  // Cou
  n("foulard", "Foulard", "cou", 60),
  n("cravate", "Cravate", "cou", 70),
  n("noeud", "Nœud papillon", "cou", 75),
  n("collier", "Collier de fleurs", "cou", 80),
  n("echarpe", "Écharpe", "cou", 90),
  b("medaille", "Médaille d'or", "cou", "as_interro:3", "Persévérant en or"),
  b("guirlande", "Guirlande", "cou", "fete:noel", "Noël"),

  // Tenue (autour de Cervelle)
  n("cape", "Cape de héros", "tenue", 180),
  n("ailes_papillon", "Ailes de papillon", "tenue", 225),
  s("bouee", "Bouée canard", "tenue", 120, "06-15", "08-31"),
  l("ailes_ange", "Ailes d'ange", "tenue", 1050),

  // Dans la main
  n("crayon", "Crayon", "main", 45),
  n("livre", "Livre", "main", 60),
  n("ballon", "Ballon", "main", 75),
  n("loupe", "Loupe", "main", 90),
  n("baguette", "Baguette magique", "main", 135),
  s("glace", "Glace", "main", 60, "06-15", "08-31"),
  b("trophee", "Trophée", "main", "sans_faute:3", "Correcteur en or"),
  b("appareil", "Appareil photo", "main", "photographe:3", "Photographe en or"),

  // Couleur de Cervelle
  n("rose", "Rose (d'origine)", "couleur", 0),
  n("bleu", "Bleu", "couleur", 120),
  n("vert", "Vert", "couleur", 120),
  n("violet", "Violet", "couleur", 120),
  n("orange", "Orange", "couleur", 120),
  n("arc_en_ciel", "Arc-en-ciel", "couleur", 450),
  l("galaxie", "Galaxie", "couleur", 1200),
  b("dore", "Doré", "couleur", "memoire:3", "Mémoire d'éléphant en or"),

  // Chemin d'étoiles : le cadeau du 50e palier, un par thème du mois
  c("casque_astronaute", "Casque d'astronaute", "tete"),
  c("tuba", "Masque et tuba", "visage"),
  c("couronne_feuilles", "Couronne de feuilles", "tete"),
  c("cape_etoiles", "Cape étoilée", "tenue"),

  // Calendrier de l'Avent : derrière les cases 4, 8, 12, 16, 20 et 24
  a("nez_renne", "Nez de renne", "visage"),
  a("sucre_orge", "Sucre d'orge", "main"),
  a("bois_renne", "Bois de renne", "tete"),
  a("echarpe_noel", "Écharpe de Noël", "cou"),
  a("bonnet_lutin", "Bonnet de lutin", "tete"),
  a("cape_noel", "Cape du Père Noël", "tenue"),

  // Carte au trésor : la première île explorée, puis trois îles
  t("chapeau_pirate", "Chapeau de pirate", "tete"),
  t("ile_tresor", "Île au trésor", "decor"),

  // Décor
  n("classe", "Salle de classe", "decor", 450),
  n("bibliotheque", "Bibliothèque", "decor", 450),
  n("plage", "Plage", "decor", 450),
  n("foret", "Forêt", "decor", 450),
  n("espace", "Espace", "decor", 750),
  s("neige", "Paysage de neige", "decor", 450, "12-01", "02-28"),
  l("aurore", "Aurore boréale", "decor", 1500),
  n("fond_marin", "Fond marin", "decor", 300),
  n("montagne", "Montagne", "decor", 225),
  n("jungle", "Jungle des dinosaures", "decor", 300),
  n("chateau", "Château", "decor", 225),
  n("fete_foraine", "Fête foraine", "decor", 950),
  n("desert", "Désert", "decor", 500),
  n("ville_nuit", "Ville la nuit", "decor", 900),
  n("champ_fleurs", "Champ de fleurs", "decor", 450),
  n("cabane", "Cabane dans les arbres", "decor", 600),
  n("volcan", "Volcan", "decor", 1000),

  // Séries à collectionner (les objets existants y sont rangés par SERIES_OF).
  sr("sport", "casque_velo", "Casque de vélo", "tete", 90),
  sr("sport", "lunettes_piscine", "Lunettes de piscine", "visage", 60),
  sr("sport", "sifflet", "Sifflet", "cou", 55),
  sr("sport", "dossard", "Dossard", "tenue", 90),
  sr("sport", "raquette", "Raquette de squash", "main", 75),
  sr("sport", "ballon_foot", "Ballon de foot", "main", 70),
  sr("sport", "bonnet_bain", "Bonnet de bain", "tete", 75),
  sr("sport", "masque_ski", "Masque de ski", "visage", 70),
  sr("sport", "echarpe_supporter", "Écharpe de supporter", "cou", 65),
  sr("sport", "maillot_foot", "Maillot de foot", "tenue", 120),
  sr("sport", "ballon_basket", "Ballon de basket", "main", 70),
  sr("sport", "gants_boxe", "Gants de boxe", "main", 80),
  sr("sciences", "lampe_frontale", "Lampe frontale", "tete", 85),
  sr("sciences", "lunettes_labo", "Lunettes de labo", "visage", 70),
  sr("sciences", "blouse", "Blouse de savant", "tenue", 135),
  sr("sciences", "fiole", "Fiole magique", "main", 75),
  sr("sciences", "microscope", "Microscope", "main", 120),
  sr("ecole", "cartable", "Cartable", "tenue", 120),
  sr("ecole", "equerre", "Équerre", "main", 55),
  sr("ecole", "compas", "Compas", "main", 60),
  sr("ecole", "calculatrice", "Calculatrice", "main", 70),
  sr("ecole", "plume", "Plume et encrier", "main", 60),
  sr("musique", "collier_notes", "Collier de notes", "cou", 70),
  sr("musique", "tambour", "Tambour", "tenue", 120),
  sr("musique", "flute", "Flûte", "main", 70),
  sr("musique", "micro", "Micro", "main", 90),
  sr("musique", "guitare", "Guitare", "main", 135),
  sr("animaux", "oreilles_chat", "Oreilles de chat", "tete", 75),
  sr("animaux", "oreilles_ours", "Oreilles d'ourson", "tete", 75),
  sr("animaux", "moustaches_chat", "Moustaches de chat", "visage", 55),
  sr("animaux", "museau_chien", "Museau de chiot", "visage", 60),
  sr("animaux", "oreilles_chat_noir", "Oreilles de chat noir", "tete", 75),
  sr("animaux", "moustaches_chat_noir", "Moustaches de chat noir", "visage", 55),
  sr("animaux", "queue_chat_noir", "Queue de chat noir", "tenue", 105),
  sr("animaux", "oreilles_chien_blanc", "Oreilles de chien blanc", "tete", 75),
  sr("animaux", "museau_chien_blanc", "Museau de chien blanc", "visage", 60),
  sr("animaux", "queue_chien_blanc", "Queue de chien blanc", "tenue", 105),
  sr("animaux", "oreilles_chat_blanc", "Oreilles de chat blanc", "tete", 75),
  sr("animaux", "moustaches_chat_blanc", "Chat blanc aux yeux bleus", "visage", 60),
  sr("animaux", "queue_chat_blanc", "Queue de chat blanc", "tenue", 105),
  sr("animaux", "queue_renard", "Queue de renard", "tenue", 105),
  sr("animaux", "queue_chat", "Queue de chat", "tenue", 105),
  sr("animaux", "queue_lion", "Queue de lion", "tenue", 120),
  sr("animaux", "queue_serpent", "Queue de serpent", "tenue", 120),
  sr("animaux", "queue_dino", "Queue de dinosaure", "tenue", 135),
  sr("animaux", "queue_dragon", "Queue de dragon", "tenue", 150),
  sr("animaux", "queue_sirene", "Queue de sirène", "tenue", 150),
  sr("animaux", "queue_licorne", "Queue de licorne", "tenue", 165),
  sr("animaux", "oreilles_renard", "Oreilles de renard", "tete", 75),
  sr("animaux", "criniere_lion", "Crinière de lion", "tete", 105),
  sr("animaux", "capuche_serpent", "Capuche de serpent", "tete", 90),
  sr("animaux", "crete_dino", "Crête de dinosaure", "tete", 90),
  sr("animaux", "cornes_dragon", "Cornes de dragon", "tete", 120),
  sr("animaux", "couronne_sirene", "Couronne de sirène", "tete", 120),
  sr("animaux", "corne_licorne", "Corne de licorne", "tete", 135),
  sr("espace", "collier_etoile", "Collier étoile", "cou", 70),
  sr("espace", "jetpack", "Réacteur dorsal", "tenue", 180),
  sr("espace", "planete", "Planète", "main", 75),
  sr("espace", "fusee", "Fusée", "main", 90),
  sr("histoire", "casque_romain", "Casque romain", "tete", 135),
  sr("histoire", "bicorne", "Bicorne", "tete", 120),
  sr("histoire", "parchemin", "Parchemin", "main", 60),
  sr("histoire", "longue_vue", "Longue-vue", "main", 85),
  sr("histoire", "globe", "Globe", "main", 90),
  sr("metiers", "casque_pompier", "Casque de pompier", "tete", 120),
  sr("metiers", "casque_chantier", "Casque de chantier", "tete", 90),
  sr("metiers", "stethoscope", "Stéthoscope", "cou", 85),
  sr("metiers", "cle", "Clé à molette", "main", 60),
  sr("metiers", "palette", "Palette de peintre", "main", 75),
  // Un fond par série.
  sr("sport", "stade", "Stade de foot", "decor", 650),
  sr("sciences", "laboratoire", "Laboratoire", "decor", 750),
  sr("musique", "concert", "Scène de concert", "decor", 850),
  sr("animaux", "ferme", "Ferme", "decor", 550),
  sr("histoire", "musee", "Musée", "decor", 700),
  sr("metiers", "caserne", "Caserne de pompiers", "decor", 800),
];

for (const item of SHOP) if (SERIES_OF[item.id]) item.series = SERIES_OF[item.id];

export function shopItem(id: string): CatalogItem | null {
  return SHOP.find((i) => i.id === id) ?? null;
}

/** Free items everyone has (the original pink). */
export const FREE = SHOP.filter((i) => i.kind === "normal" && i.price === 0).map((i) => i.id);

/** On sale on `day` (« YYYY-MM-DD »)? Badge items never are. */
export function onSale(item: CatalogItem, day: string): boolean {
  if (item.kind === "badge" || item.kind === "chemin" || item.kind === "avent" || item.kind === "tresor") return false;
  if (item.kind !== "saison" || !item.season) return true;
  const md = day.slice(5);
  const [from, to] = item.season;
  return from <= to ? md >= from && md <= to : md >= from || md <= to;
}

// ─── Niveau de Cervelle ──────────────────────────────────────────────────
// Some items of the shop also ask for a level of Cervelle (game.ts levelOf:
// it grows with the answers and the timer, never with a mark). The pricier
// the item, the more work it asks: small items from the start, then the big
// ones, the sceneries, and the legendary items last.

export const LEVEL_PRICE = 150;
export const LEVEL_FOR_PRICE = 3;
export const LEVEL_DECOR = 5;
export const LEVEL_LEGENDARY = 8;

/** Level of Cervelle needed to buy `item` (1 = from the start). Won items need none. */
export function levelNeeded(item: CatalogItem): number {
  if (item.kind === "legendaire") return LEVEL_LEGENDARY;
  if (item.kind !== "normal" && item.kind !== "saison") return 1;
  if (item.price === 0) return 1;
  if (item.slot === "decor") return LEVEL_DECOR;
  if (item.price >= LEVEL_PRICE) return LEVEL_FOR_PRICE;
  return 1;
}

/** Shop items a surprise chest may give: small ones only, and none the child's level doesn't open yet. */
export function chestCandidates(owned: string[], day: string, level: number, maxPrice: number): string[] {
  const have = new Set(owned);
  return SHOP.filter((i) => i.kind === "normal" && i.price > 0 && i.price <= maxPrice && levelNeeded(i) <= level && onSale(i, day) && !have.has(i.id)).map((i) => i.id);
}

/** Unlocked by one of these stored badge keys? « fete:noel » matches any year. */
export function unlockedBy(item: CatalogItem, badgeKeys: string[]): boolean {
  if (!item.badge) return false;
  const k = item.badge.key;
  return badgeKeys.some((b) => b === k || b.startsWith(`${k}:`));
}

/**
 * « Cadeau du jour » : an item every child may wear for free between two
 * instants. Afterwards it is for sale again; whoever bought it keeps it, the
 * others see it taken off Cervelle (see `worn`).
 */
export interface Gift {
  item: string;
  /** ISO instants, start included, end excluded. */
  from: string;
  to: string;
}

export const GIFTS: Gift[] = [
  // Aurore boréale offerte : dimanche 13 décembre 2026, 8 h → lundi 14, 8 h (Paris).
  { item: "aurore", from: "2026-12-13T07:00:00Z", to: "2026-12-14T07:00:00Z" },
];

/** The gift running at `now` for this item, if any. */
export function giftOf(id: string, now: Date, gifts: Gift[] = GIFTS): Gift | null {
  const t = now.getTime();
  return gifts.find((g) => g.item === id && Date.parse(g.from) <= t && t < Date.parse(g.to)) ?? null;
}

/** The gift running at `now` (the first one), for the home banner. */
export function giftNow(now: Date, gifts: Gift[] = GIFTS): Gift | null {
  const t = now.getTime();
  return gifts.find((g) => Date.parse(g.from) <= t && t < Date.parse(g.to)) ?? null;
}

/**
 * Owned for good (bought, free, badge), or — when `now` is given — lent for
 * the day by a running gift.
 */
export function owns(item: CatalogItem, owned: string[], badgeKeys: string[], now?: Date, gifts: Gift[] = GIFTS): boolean {
  return owned.includes(item.id) || FREE.includes(item.id) || unlockedBy(item, badgeKeys) || (now !== undefined && giftOf(item.id, now, gifts) !== null);
}

/** What Cervelle really wears at `now`: a gift item goes away once its day is over, unless bought. */
export function worn(equipped: string[], owned: string[], now: Date, gifts: Gift[] = GIFTS): string[] {
  return equipped.filter((id) => owned.includes(id) || !gifts.some((g) => g.item === id) || giftOf(id, now, gifts) !== null);
}

/** Items a set of badges unlocks (badge rewards). */
export function unlockedItems(badgeKeys: string[]): CatalogItem[] {
  return SHOP.filter((i) => i.kind === "badge" && unlockedBy(i, badgeKeys));
}

/** Equipping an item takes its slot's place. Pink is no item: it just clears the colour. */
export function equip(equipped: string[], id: string): string[] {
  const item = shopItem(id);
  if (!item) return equipped;
  const rest = equipped.filter((e) => shopItem(e)?.slot !== item.slot);
  return FREE.includes(id) ? rest : [...rest, id];
}

/** Keeps one item per slot, only known items that are owned. */
export function cleanOutfit(items: string[], owned: string[], badgeKeys: string[], now?: Date): string[] {
  let out: string[] = [];
  for (const id of items) {
    const item = shopItem(id);
    if (item && owns(item, owned, badgeKeys, now)) out = equip(out, id);
  }
  return out;
}

export const OUTFITS = 3;

/** Saved outfits as stored (Json), made safe. */
export function readOutfits(raw: unknown): (string[] | null)[] {
  const list = Array.isArray(raw) ? raw : [];
  return Array.from({ length: OUTFITS }, (_, i) => {
    const o = list[i];
    return Array.isArray(o) ? o.filter((x): x is string => typeof x === "string") : null;
  });
}
