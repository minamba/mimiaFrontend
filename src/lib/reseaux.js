/**
 * LES CALCULS DE L'ONGLET « RÉSEAUX SOCIAUX » (lot 1, 07/12/2026) — fonctions pures, testées
 * (`reseaux.test.js`). Les cas figés du plan validé par Min's (§ 5) sont cités en regard.
 */

/** Seuil du bandeau rouge (cas 19) : le relevé passe toutes les 6 h ; plus de 13 h = il ne passe plus. */
export const SEUIL_RELEVE_HEURES = 13;

const nombre = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** Somme d'une pub sur ses jours (ceux renvoyés par l'API, déjà limités à la période). */
export function totaliserPub(jours) {
  const t = { depense: 0, impressions: 0, clicsLien: 0, vues3s: 0, essaisMeta: 0, abonnementsMeta: 0 };
  for (const j of jours ?? []) {
    t.depense += nombre(j.depense);
    t.impressions += nombre(j.impressions);
    t.clicsLien += nombre(j.clicsLien);
    t.vues3s += nombre(j.vues3s);
    t.essaisMeta += nombre(j.essaisMeta);
    t.abonnementsMeta += nombre(j.abonnementsMeta);
  }
  t.depense = Math.round(t.depense * 100) / 100;
  return t;
}

/** Division « sûre » : null quand le diviseur est nul (affiché « — », cas 6). */
export function rapport(numerateur, denominateur) {
  const d = nombre(denominateur);
  if (d === 0) return null;
  return nombre(numerateur) / d;
}

/** Les ratios d'une ligne (cas 6 et 7). CTR en %, CPC/CPM/coût par essai en €. */
export function ratios(t, essais = t.essaisMeta) {
  const ctr = rapport(t.clicsLien, t.impressions);
  const cpm = rapport(t.depense, t.impressions);
  const accroche = rapport(t.vues3s, t.impressions);
  return {
    ctrLien: ctr === null ? null : ctr * 100,
    cpcLien: rapport(t.depense, t.clicsLien),
    cpm: cpm === null ? null : cpm * 1000,
    accroche: accroche === null ? null : accroche * 100,
    coutParEssai: rapport(t.depense, essais),
  };
}

/**
 * Totaux du haut de l'écran = SOMME DES LIGNES du tableau sur la même période (cas 8). Les ratios des tuiles se
 * recalculent sur ces sommes (jamais une moyenne de ratios). Le coût par essai des tuiles utilise les essais
 * comptés EN BASE (cas 9 : jamais mélangés avec ceux de Meta).
 */
export function totaliserPubs(lignes, essaisBase) {
  const t = { depense: 0, impressions: 0, clicsLien: 0, vues3s: 0, essaisMeta: 0, abonnementsMeta: 0 };
  for (const l of lignes ?? []) {
    for (const k of Object.keys(t)) t[k] += nombre(l.totaux?.[k]);
  }
  t.depense = Math.round(t.depense * 100) / 100;
  return { ...t, essaisBase: nombre(essaisBase), ...ratios(t, essaisBase) };
}

/** Montant en € (cas 7), « — » quand la valeur n'existe pas (cas 6 : jamais « ∞ » ni « 0 € »). */
export function euros(v) {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
  return `${Number(v).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

export function pourcent(v) {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
  return `${Number(v).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %`;
}

export function entier(v) {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
  return Number(v).toLocaleString('fr-FR');
}

/** Bandeau « dernier relevé » (cas 19). `maintenant` injectable pour les tests. */
export function etatReleve(dernierReleveIso, maintenant = new Date()) {
  if (!dernierReleveIso) return { rouge: true, texte: 'Aucun relevé reçu pour l’instant — le relevé automatique n’est pas encore passé.' };
  const d = new Date(dernierReleveIso);
  if (Number.isNaN(d.getTime())) return { rouge: true, texte: 'Date du dernier relevé illisible.' };
  const heures = (maintenant.getTime() - d.getTime()) / 3600000;
  const jj = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  const quand = `${jj}/${mm} ${hh}h${mi}`;
  const ilYa = heures < 1 ? 'il y a moins d’1 h' : `il y a ${Math.floor(heures)} h`;
  if (heures > SEUIL_RELEVE_HEURES) {
    return { rouge: true, texte: `Dernier relevé : ${quand} (${ilYa}) — le relevé automatique ne passe plus.` };
  }
  return { rouge: false, texte: `Dernier relevé : ${quand} (${ilYa}).` };
}

/** Bornes de période ('AAAA-MM-JJ') : 7 j, 30 j (aujourd'hui inclus), tout, ou dates libres. */
export function bornesPeriode(choix, libre = {}, aujourdhui = new Date()) {
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const recul = (n) => { const d = new Date(aujourdhui); d.setDate(d.getDate() - (n - 1)); return iso(d); };
  if (choix === '7j') return { du: recul(7), au: iso(aujourdhui) };
  if (choix === '30j') return { du: recul(30), au: iso(aujourdhui) };
  if (choix === 'libre') return { du: libre.du || '', au: libre.au || '' };
  return { du: '', au: '' };
}

/** Les mesures proposées pour la courbe d'une pub (deux à la fois au plus). */
export const MESURES = [
  { cle: 'depense', nom: 'Dépense (€)' },
  { cle: 'clicsLien', nom: 'Clics lien' },
  { cle: 'ctrLien', nom: 'CTR lien (%)' },
  { cle: 'cpcLien', nom: 'CPC lien (€)' },
  { cle: 'essaisMeta', nom: 'Essais (Meta)' },
  { cle: 'coutParEssai', nom: 'Coût par essai Meta (€)' },
];

/** Points de la courbe d'une pub : un par jour ; un ratio sans diviseur vaut 0 sur la courbe (pas de trou, cas 4). */
export function pointsCourbe(jours) {
  return (jours ?? []).map((j) => {
    const t = totaliserPub([j]);
    const r = ratios(t);
    const arrondi = (v) => (v === null ? 0 : Math.round(v * 100) / 100);
    return {
      periode: `${j.jour}T12:00:00`,
      depense: t.depense,
      clicsLien: t.clicsLien,
      essaisMeta: t.essaisMeta,
      ctrLien: arrondi(r.ctrLien),
      cpcLien: arrondi(r.cpcLien),
      coutParEssai: arrondi(r.coutParEssai),
    };
  });
}

/** Libellé français du statut Meta. */
export function libelleStatut(statut) {
  const s = String(statut ?? '').toUpperCase();
  if (s === 'ACTIVE') return 'Active';
  if (s === 'PAUSED' || s === 'CAMPAIGN_PAUSED' || s === 'ADSET_PAUSED') return 'En pause';
  if (s === 'PENDING_REVIEW' || s === 'IN_PROCESS' || s === 'PENDING_BILLING_INFO') return 'En examen';
  if (s === 'DISAPPROVED' || s === 'WITH_ISSUES') return 'Refusée';
  if (s === 'ARCHIVED' || s === 'DELETED' || s === 'COMPLETED') return 'Terminée';
  return statut || '—';
}

/** Lien « Voir dans le Gestionnaire de pubs ». */
export function lienGestionnaire(compte, pubIdExterne) {
  const act = String(compte ?? '').replace(/^act_/, '');
  if (!act || !pubIdExterne) return null;
  return `https://adsmanager.facebook.com/adsmanager/manage/ads?act=${encodeURIComponent(act)}&selected_ad_ids=${encodeURIComponent(pubIdExterne)}`;
}
