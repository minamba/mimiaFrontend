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
  if (!dernierReleveIso) return { rouge: true, texte: 'Aucun relevé reçu pour l’instant.' };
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
    // 10/12 (Min's 6089) : plus de relevé programmé, les chiffres sont relus en direct à l'ouverture de l'onglet
    return { rouge: true, texte: `Dernier relevé : ${quand} (${ilYa}) — aucune lecture récente, « Actualiser » relit la plateforme.` };
  }
  return { rouge: false, texte: `Dernier relevé : ${quand} (${ilYa}).` };
}

/** Les parties (année, mois, jour, heure, minute) d'un instant, à l'heure de Paris. */
function partiesParis(d) {
  const parts = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(d);
  const v = (t) => parts.find((p) => p.type === t)?.value ?? '';
  return { a: v('year'), m: v('month'), j: v('day'), h: v('hour'), mi: v('minute') };
}

/**
 * Bornes de période ('AAAA-MM-JJ') : aujourd'hui, 3 j, 7 j, 30 j (aujourd'hui inclus), tout, ou dates libres.
 * « Aujourd'hui » = jour calendaire de PARIS (00h00 → maintenant), et les reculs partent de ce même jour (demande 5193).
 */
export function bornesPeriode(choix, libre = {}, aujourdhui = new Date()) {
  const p = partiesParis(aujourdhui);
  const jour = new Date(Date.UTC(Number(p.a), Number(p.m) - 1, Number(p.j)));
  const iso = (d) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  const recul = (n) => { const d = new Date(jour); d.setUTCDate(d.getUTCDate() - (n - 1)); return iso(d); };
  if (choix === 'auj') return { du: iso(jour), au: iso(jour) };
  if (choix === '3j') return { du: recul(3), au: iso(jour) };
  if (choix === '7j') return { du: recul(7), au: iso(jour) };
  if (choix === '30j') return { du: recul(30), au: iso(jour) };
  if (choix === 'libre') return { du: libre.du || '', au: libre.au || '' };
  return { du: '', au: '' };
}

/**
 * Mention discrète de la période « Aujourd'hui » (demande 5193) : les chiffres viennent du relevé (1h17, 7h17, 13h17,
 * 19h17), pas du direct. Heure de Paris. Pas encore de relevé aujourd'hui → on dit de quand datent les données.
 */
export function texteReleveDuJour(dernierReleveIso, maintenant = new Date()) {
  if (!dernierReleveIso) return ''; // le bandeau du relevé le dit déjà
  const d = new Date(dernierReleveIso);
  if (Number.isNaN(d.getTime())) return '';
  const r = partiesParis(d);
  const n = partiesParis(maintenant);
  const heure = `${r.h}h${r.mi}`;
  if (r.a === n.a && r.m === n.m && r.j === n.j) return `Données du relevé de ${heure}.`;
  return `Données du relevé du ${r.j}/${r.m} à ${heure} (pas encore de relevé aujourd’hui).`;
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
  if (s === 'INCONNU' || s === 'UNKNOWN') return 'Supprimée ou inconnue';
  return statut || '—';
}

/** Lien « Voir dans le Gestionnaire de pubs ». */
export function lienGestionnaire(compte, pubIdExterne) {
  const act = String(compte ?? '').replace(/^act_/, '');
  if (!act || !pubIdExterne) return null;
  return `https://adsmanager.facebook.com/adsmanager/manage/ads?act=${encodeURIComponent(act)}&selected_ad_ids=${encodeURIComponent(pubIdExterne)}`;
}

/* ------------------------------------------------------------------ LOT 2 : pastilles et Instagram */

/**
 * Les pastilles d'Othman (calculées par l'API sur tout l'historique de la pub, cas 11) : un SIMPLE INDICATEUR.
 * Règle de Min's : l'écran ne propose JAMAIS de couper ni de mettre en pause une pub (libellés neutres).
 */
export const PASTILLES = {
  vert: { emoji: '🟢', libelle: 'Dans les seuils' },
  jaune: { emoji: '🟡', libelle: 'À surveiller' },
  rouge: { emoji: '🔴', libelle: 'Sous les seuils' },
  trop_tot: { emoji: '⚪', libelle: 'Trop tôt' },
  veille: { emoji: '💤', libelle: 'En veille Meta' },
  inactive: { emoji: '', libelle: '—' },
  hors_seuils: { emoji: '', libelle: '—' },
};

/** Texte court de la pastille : « 🟢 Dans les seuils », « ⚪ Trop tôt (tendance 🟢) ». */
export function textePastille(p) {
  if (!p?.code) return '—';
  const def = PASTILLES[p.code] ?? { emoji: '', libelle: p.code };
  const tendance = p.tendance && PASTILLES[p.tendance] ? ` (tendance ${PASTILLES[p.tendance].emoji})` : '';
  return `${def.emoji ? `${def.emoji} ` : ''}${def.libelle}${tendance}`;
}

/** Ordre de tri des pastilles : sous les seuils d'abord. */
export const RANG_PASTILLE = { rouge: 0, jaune: 1, vert: 2, trop_tot: 3, veille: 4, inactive: 5, hors_seuils: 6 };

/** Les mesures cumulées d'une publication Instagram. */
export const MESURES_INSTA = [
  { cle: 'vues', nom: 'Vues' },
  { cle: 'portee', nom: 'Portée' },
  { cle: 'jaime', nom: 'J’aime' },
  { cle: 'commentaires', nom: 'Commentaires' },
  { cle: 'enregistrements', nom: 'Enregistrements' },
  { cle: 'partages', nom: 'Partages' },
];

const estNombre = (v) => v !== null && v !== undefined && Number.isFinite(Number(v));
const ecartJours = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);

/**
 * GAIN DU JOUR (cas 12) pour une mesure cumulée : total du jour − total du relevé précédent.
 * - jour de publication : gain = total ; 1er relevé d'une publication plus ancienne : gain inconnu (null → « — ») ;
 * - relevé manquant : le gain couvre plusieurs jours (`jours` = 2, affiché « 2 j ») ;
 * - total qui baisse chez Instagram : gain 0, jamais négatif ; mesure absente : null (cas 13).
 */
export function gainsDuJour(jours, cle, jourPublication = null) {
  const res = [];
  let precedent = null;
  for (const j of jours ?? []) {
    const total = estNombre(j[cle]) ? Number(j[cle]) : null;
    let gain = null;
    let duree = 1;
    if (total !== null) {
      if (precedent) {
        duree = ecartJours(precedent.jour, j.jour);
        gain = Math.max(0, total - precedent.total);
      } else if (jourPublication && j.jour === jourPublication) {
        gain = total;
      }
      precedent = { jour: j.jour, total };
    }
    res.push({ jour: j.jour, total, gain, jours: duree });
  }
  return res;
}

/** Les derniers totaux connus d'une publication (une mesure jamais fournie reste null → « — »). */
export function derniersTotaux(jours) {
  const t = {};
  for (const m of [...MESURES_INSTA.map((x) => x.cle), 'dureeMoyenneVueMs', 'tauxPassage']) {
    t[m] = null;
    for (const j of jours ?? []) if (estNombre(j[m])) t[m] = Number(j[m]);
  }
  return t;
}

/** Abonnés : aujourd'hui (dernier relevé) et gagnés sur les relevés présents (cas 14 : rien avant le 1er relevé). */
export function resumeAbonnes(jours) {
  const avec = (jours ?? []).filter((j) => estNombre(j.abonnes));
  if (avec.length === 0) return { actuel: null, gagnes: null };
  const actuel = Number(avec[avec.length - 1].abonnes);
  return { actuel, gagnes: avec.length > 1 ? actuel - Number(avec[0].abonnes) : null };
}

/** Durée en secondes (« 4,2 s ») à partir de millisecondes ; « — » si absente. */
export function secondes(ms) {
  if (!estNombre(ms)) return '—';
  return `${(Number(ms) / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} s`;
}

/** Libellé français du type de publication. */
export function libelleType(type) {
  return { reel: 'Reel', post: 'Post', carrousel: 'Carrousel', story: 'Story' }[type] ?? type ?? '—';
}

/**
 * EN DIRECT (08/12/2026, Min's 5706) : la ligne sous le titre d'un onglet après le clic.
 * direct / cache → « En direct · il y a X s » ; repli → « Relevé du JJ/MM HHhMM » (heure de Paris) + la raison.
 */
export function texteLive(live, maintenant = new Date()) {
  if (!live) return { etat: 'chargement', texte: 'Lecture en direct…' };
  if (live.etat === 'erreur') return { etat: 'repli', texte: 'Lecture en direct impossible pour l’instant · chiffres du dernier relevé.' };
  const d = live.dernierReleve ? new Date(live.dernierReleve) : null;
  const valide = d && !Number.isNaN(d.getTime());
  if ((live.etat === 'direct' || live.etat === 'cache') && valide) {
    const s = Math.max(0, Math.round((maintenant.getTime() - d.getTime()) / 1000));
    const ilYa = s < 60 ? `il y a ${s} s` : `il y a ${Math.floor(s / 60)} min`;
    // lecture réussie mais incomplète (ex. liste des pubs Meta indisponible) : dit, sans passer en repli
    const note = live.raison ? ` · ${live.raison.replace(/\.$/, '')}` : '';
    return { etat: 'direct', texte: `En direct · ${ilYa}${note}` };
  }
  let quand = '';
  if (valide) {
    const p = partiesParis(d);
    quand = `Relevé du ${p.j}/${p.m} ${p.h}h${p.mi}`;
  }
  const raison = live.raison ? ` (${live.raison.replace(/\.$/, '')})` : '';
  return { etat: 'repli', texte: `${quand || 'Aucun relevé'} · direct indisponible${raison}.` };
}

/** Le survol d'un « – » qui vient d'une permission non accordée (et non d'une mesure vraiment nulle). */
export const PERMISSION_INSIGHTS_IG = 'Permission manquante : instagram_manage_insights (statistiques Instagram non autorisées)';
export const PERMISSION_YT_N2 = 'Permission manquante : YouTube Analytics (statistiques détaillées, niveau 2)';

/**
 * JEU A/B (09/12/2026) : le libellé honnête — essais vus par Meta et essais en base, sur la MÊME fenêtre
 * (hier + aujourd'hui jusqu'au relevé, jours de Paris). Rien si le back ne l'envoie pas.
 */
export function texteSuivi(detail, fenetre) {
  if (!detail) return '';
  const quand = fenetre?.libelle ? `, ${fenetre.libelle}` : '';
  return ` · Meta ${nombre(detail.essaisMeta)} essai(s) / base ${nombre(detail.essaisBase)}${quand}`;
}
