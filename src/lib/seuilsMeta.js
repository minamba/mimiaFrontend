/**
 * SEUILS DE COULEUR DU TABLEAU META ADS (Min's, Telegram 6043 / 6048, 09/12/2026) — LE SEUL endroit où ils vivent.
 * 🟢 bon · 🟠 à surveiller · 🔴 à revoir. Une valeur exactement sur une borne prend la couleur LA PLUS FAVORABLE
 * des deux (CTR 2 % = bon, CPC 1 € = bon, accroche 30 % = bon, rétention 8 % = à surveiller) — SAUF le CPM, figé
 * par Min's à « 🟢 < 15 € » : CPM 15 € = à surveiller (`bonStrict`).
 *
 * `sens` : 'haut' = plus c'est haut, mieux c'est (CTR, accroche…) ; 'bas' = plus c'est bas, mieux c'est (CPC, CPM).
 * `bon` / `revoir` : les deux bornes, dans l'unité affichée (CTR et taux en %, CPC / CPM en €).
 *   sens 'haut' : valeur ≥ bon → bon ; valeur < revoir → revoir ; sinon à surveiller.
 *   sens 'bas'  : valeur ≤ bon → bon ; valeur > revoir → revoir ; sinon à surveiller.
 * `bonStrict: true` : la borne « bon » est EXCLUE (cas figé de Min's : CPM 🟢 < 15 €, donc 15,00 € = 🟠).
 * Une borne à null = pas de couleur (neutre) pour cette mesure : c'est le cas du ROAS tant qu'Othman n'a pas
 * donné le seuil de rentabilité (le poser dans `roas.bon` ET `roas.revoir`, même valeur : pas d'orange).
 */
export const SEUILS_META = {
  ctrLien: { libelle: 'CTR (lien)', unite: '%', sens: 'haut', bon: 2, revoir: 1 },
  cpcLien: { libelle: 'CPC (lien)', unite: '€', sens: 'bas', bon: 1, revoir: 1.5 },
  cpm: { libelle: 'CPM', unite: '€', sens: 'bas', bon: 15, revoir: 20, bonStrict: true },
  // Hook rate = vues 3 s / impressions (colonne « Accroche » du tableau).
  accroche: { libelle: 'Hook rate', unite: '%', sens: 'haut', bon: 30, revoir: 20 },
  // Hold rate = vues longues / impressions : pas encore dans les données relevées, règle prête.
  retention: { libelle: 'Hold rate', unite: '%', sens: 'haut', bon: 15, revoir: 8 },
  // ROAS : seuil de rentabilité à recevoir d'Othman → neutre en attendant (pas de colonne aujourd'hui).
  roas: { libelle: 'ROAS', unite: '', sens: 'haut', bon: null, revoir: null },
};

export const LIBELLES_NIVEAU = { bon: 'bon', surveiller: 'à surveiller', revoir: 'à revoir' };

/**
 * Le niveau d'une valeur : 'bon' | 'surveiller' | 'revoir', ou null (neutre) quand la valeur est absente, qu'il n'y a
 * aucune impression, que la mesure n'a pas de seuils ou que ses bornes ne sont pas encore connues.
 * La valeur est arrondie à 2 décimales, comme à l'écran (« 2,00 % » ne peut pas être orange).
 */
export function niveauMeta(cle, valeur, impressions) {
  const s = SEUILS_META[cle];
  if (!s || s.bon === null || s.bon === undefined || s.revoir === null || s.revoir === undefined) return null;
  if (impressions !== undefined && !(Number(impressions) > 0)) return null;
  if (valeur === null || valeur === undefined || valeur === '') return null;
  const n = Number(valeur);
  if (!Number.isFinite(n)) return null;
  const v = Math.round(n * 100) / 100;
  if (s.sens === 'haut') {
    if (s.bonStrict ? v > s.bon : v >= s.bon) return 'bon';
    if (v < s.revoir) return 'revoir';
    return 'surveiller';
  }
  if (s.bonStrict ? v < s.bon : v <= s.bon) return 'bon';
  if (v > s.revoir) return 'revoir';
  return 'surveiller';
}

const nb = (v) => Number(v).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
const avecUnite = (v, u) => (u === '€' ? `${nb(v)} €` : u === '%' ? `${nb(v)} %` : nb(v));

/** Le texte des seuils au survol d'un en-tête, ex. « CTR (lien) : 🟢 ≥ 2 % · 🟠 1 – 2 % · 🔴 < 1 % ». */
export function texteSeuilsMeta(cle) {
  const s = SEUILS_META[cle];
  if (!s) return '';
  if (s.bon === null || s.bon === undefined || s.revoir === null || s.revoir === undefined) {
    return `${s.libelle} : seuil pas encore fixé, pas de couleur.`;
  }
  const b = avecUnite(s.bon, s.unite);
  const r = avecUnite(s.revoir, s.unite);
  return s.sens === 'haut'
    ? `${s.libelle} : 🟢 ${s.bonStrict ? '>' : '≥'} ${b} · 🟠 ${r} – ${b} · 🔴 < ${r}`
    : `${s.libelle} : 🟢 ${s.bonStrict ? '<' : '≤'} ${b} · 🟠 ${b} – ${r} · 🔴 > ${r}`;
}
