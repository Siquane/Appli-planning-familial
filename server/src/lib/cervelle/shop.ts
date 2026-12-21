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
  n("casquette", "Casquette", "tete", 30),
  n("bandeau", "Bandeau de sport", "tete", 35),
  n("beret", "Béret", "tete", 50),
  n("paille", "Chapeau de paille", "tete", 60),
  n("toque", "Toque de chef", "tete", 70),
  n("casque", "Casque audio", "tete", 80),
  n("antennes", "Antennes d'extraterrestre", "tete", 90),
  n("sorcier", "Chapeau de magicien", "tete", 100),
  n("viking", "Casque de viking", "tete", 110),
  n("diplome", "Toque de diplômé", "tete", 120),
  n("couronne", "Couronne", "tete", 150),
  s("bonnet_noel", "Bonnet de Noël", "tete", 60, "12-01", "01-06"),
  s("citrouille", "Chapeau citrouille", "tete", 60, "10-15", "11-05"),
  s("lapin", "Oreilles de lapin", "tete", 50, "03-15", "04-30"),
  l("couronne_diamant", "Couronne de diamants", "tete", 600),
  b("couronne_or", "Couronne d'or", "tete", "regulier:3", "Régulier en or"),
  b("explorateur", "Chapeau d'explorateur", "tete", "explorateur:3", "Explorateur en or"),

  // Visage
  n("lunettes", "Lunettes rondes", "visage", 40),
  n("paillettes", "Joues pailletées", "visage", 35),
  n("moustache", "Moustache", "visage", 45),
  n("soleil", "Lunettes de soleil", "visage", 50),
  n("monocle", "Monocle", "visage", 70),
  n("masque", "Masque de super-héros", "visage", 90),
  b("chauve_souris", "Masque chauve-souris", "visage", "fete:halloween", "Halloween"),

  // Cou
  n("foulard", "Foulard", "cou", 40),
  n("cravate", "Cravate", "cou", 45),
  n("noeud", "Nœud papillon", "cou", 50),
  n("collier", "Collier de fleurs", "cou", 55),
  n("echarpe", "Écharpe", "cou", 60),
  b("medaille", "Médaille d'or", "cou", "as_interro:3", "Persévérant en or"),
  b("guirlande", "Guirlande", "cou", "fete:noel", "Noël"),

  // Tenue (autour de Cervelle)
  n("cape", "Cape de héros", "tenue", 120),
  n("ailes_papillon", "Ailes de papillon", "tenue", 150),
  s("bouee", "Bouée canard", "tenue", 80, "06-15", "08-31"),
  l("ailes_ange", "Ailes d'ange", "tenue", 700),

  // Dans la main
  n("crayon", "Crayon", "main", 30),
  n("livre", "Livre", "main", 40),
  n("ballon", "Ballon", "main", 50),
  n("loupe", "Loupe", "main", 60),
  n("baguette", "Baguette magique", "main", 90),
  s("glace", "Glace", "main", 40, "06-15", "08-31"),
  b("trophee", "Trophée", "main", "sans_faute:3", "Correcteur en or"),
  b("appareil", "Appareil photo", "main", "photographe:3", "Photographe en or"),

  // Couleur de Cervelle
  n("rose", "Rose (d'origine)", "couleur", 0),
  n("bleu", "Bleu", "couleur", 80),
  n("vert", "Vert", "couleur", 80),
  n("violet", "Violet", "couleur", 80),
  n("orange", "Orange", "couleur", 80),
  n("arc_en_ciel", "Arc-en-ciel", "couleur", 300),
  l("galaxie", "Galaxie", "couleur", 800),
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
  n("classe", "Salle de classe", "decor", 300),
  n("bibliotheque", "Bibliothèque", "decor", 300),
  n("plage", "Plage", "decor", 300),
  n("foret", "Forêt", "decor", 300),
  n("espace", "Espace", "decor", 500),
  s("neige", "Paysage de neige", "decor", 300, "12-01", "02-28"),
  l("aurore", "Aurore boréale", "decor", 1000),
  n("fond_marin", "Fond marin", "decor", 200),
  n("montagne", "Montagne", "decor", 150),
  n("jungle", "Jungle des dinosaures", "decor", 200),
  n("chateau", "Château", "decor", 150),

  // Séries à collectionner (les objets existants y sont rangés par SERIES_OF).
  sr("sport", "casque_velo", "Casque de vélo", "tete", 60),
  sr("sport", "lunettes_piscine", "Lunettes de piscine", "visage", 40),
  sr("sport", "sifflet", "Sifflet", "cou", 35),
  sr("sport", "dossard", "Dossard", "tenue", 60),
  sr("sport", "raquette", "Raquette de tennis", "main", 50),
  sr("sport", "ballon_foot", "Ballon de foot", "main", 45),
  sr("sciences", "lampe_frontale", "Lampe frontale", "tete", 55),
  sr("sciences", "lunettes_labo", "Lunettes de labo", "visage", 45),
  sr("sciences", "blouse", "Blouse de savant", "tenue", 90),
  sr("sciences", "fiole", "Fiole magique", "main", 50),
  sr("sciences", "microscope", "Microscope", "main", 80),
  sr("ecole", "cartable", "Cartable", "tenue", 80),
  sr("ecole", "equerre", "Équerre", "main", 35),
  sr("ecole", "compas", "Compas", "main", 40),
  sr("ecole", "calculatrice", "Calculatrice", "main", 45),
  sr("ecole", "plume", "Plume et encrier", "main", 40),
  sr("musique", "collier_notes", "Collier de notes", "cou", 45),
  sr("musique", "tambour", "Tambour", "tenue", 80),
  sr("musique", "flute", "Flûte", "main", 45),
  sr("musique", "micro", "Micro", "main", 60),
  sr("musique", "guitare", "Guitare", "main", 90),
  sr("animaux", "oreilles_chat", "Oreilles de chat", "tete", 50),
  sr("animaux", "oreilles_ours", "Oreilles d'ourson", "tete", 50),
  sr("animaux", "moustaches_chat", "Moustaches de chat", "visage", 35),
  sr("animaux", "museau_chien", "Museau de chiot", "visage", 40),
  sr("animaux", "queue_renard", "Queue de renard", "tenue", 70),
  sr("espace", "collier_etoile", "Collier étoile", "cou", 45),
  sr("espace", "jetpack", "Réacteur dorsal", "tenue", 120),
  sr("espace", "planete", "Planète", "main", 50),
  sr("espace", "fusee", "Fusée", "main", 60),
  sr("histoire", "casque_romain", "Casque romain", "tete", 90),
  sr("histoire", "bicorne", "Bicorne", "tete", 80),
  sr("histoire", "parchemin", "Parchemin", "main", 40),
  sr("histoire", "longue_vue", "Longue-vue", "main", 55),
  sr("histoire", "globe", "Globe", "main", 60),
  sr("metiers", "casque_pompier", "Casque de pompier", "tete", 80),
  sr("metiers", "casque_chantier", "Casque de chantier", "tete", 60),
  sr("metiers", "stethoscope", "Stéthoscope", "cou", 55),
  sr("metiers", "cle", "Clé à molette", "main", 40),
  sr("metiers", "palette", "Palette de peintre", "main", 50),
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
