/**
 * LE FILTRE ET LES THÈMES DES LISTES DE MODÈLES (Templates mails, mails automatiques, Popups) — Min's, 12/12/2026 (7061).
 *
 * - Filtre à la frappe, côté écran, insensible à la casse ET aux accents.
 * - Regroupement par thème : ordre alphabétique des thèmes, « Autres » (thème vide) en dernier ; dans un groupe,
 *   l'ordre reçu du serveur est conservé.
 */

export const AUTRES = 'Autres';

/** Les thèmes posés par la migration : proposés dans le champ même si aucun modèle ne les porte encore. */
export const THEMES_MAILS = [
  'Avis',
  'Essai et 1re séance',
  'Paiement',
  'Parrainage',
  'Promotions et événements',
  'Suivi des parents',
];

/** « Été » → « ete » : minuscules, sans accents ni espaces superflus. */
export const normaliser = (texte) => String(texte ?? '')
  .normalize('NFD')
  .replace(/[̀-ͯ]/g, '')
  .toLowerCase()
  .replace(/\s+/g, ' ')
  .trim();

/** Garde les modèles dont un des `champs` contient la saisie (vide = tout). */
export function filtrer(modeles, saisie, champs) {
  const cherche = normaliser(saisie);
  if (!cherche) return modeles;
  return modeles.filter((m) => champs.some((c) => normaliser(m?.[c]).includes(cherche)));
}

const themeDe = (m) => (m?.theme ?? '').trim() || AUTRES;

const comparer = (a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' });

/** [{ theme, modeles }] : thèmes dans l'ordre alphabétique, « Autres » en dernier, aucun groupe vide. */
export function grouper(modeles) {
  // Complément 7066 : « noël » (saisi par l'API ou l'écran) rejoint « Noël » ; « autres » rejoint « Autres ».
  // Le groupe garde la 1re écriture rencontrée.
  const groupes = new Map();
  const ecriture = new Map();
  modeles.forEach((m) => {
    let t = themeDe(m);
    if (normaliser(t) === normaliser(AUTRES)) t = AUTRES;
    const cle = normaliser(t);
    if (!ecriture.has(cle)) ecriture.set(cle, t);
    t = ecriture.get(cle);
    if (!groupes.has(t)) groupes.set(t, []);
    groupes.get(t).push(m);
  });
  return [...groupes.keys()]
    .sort((a, b) => {
      if (a === AUTRES) return b === AUTRES ? 0 : 1;
      if (b === AUTRES) return -1;
      return comparer(a, b);
    })
    .map((theme) => ({ theme, modeles: groupes.get(theme) }));
}

/** Les thèmes existants (sans doublon, triés), plus ceux de départ : les propositions du champ « Thème ». */
export function themesConnus(modeles, depart = []) {
  const vus = new Map();
  [...depart, ...(modeles ?? []).map((m) => (m?.theme ?? '').trim())]
    .filter(Boolean)
    .forEach((t) => { if (!vus.has(normaliser(t))) vus.set(normaliser(t), t); });
  return [...vus.values()].sort(comparer);
}
