/**
 * L'ONGLET « YOUTUBE » d'Admin › Réseaux sociaux (08/12/2026, demande de Min's 5335-5336) : calculs purs, testés.
 * Niveau 1 = totaux CUMULÉS depuis la publication (un relevé par vidéo et par jour de passage).
 * Niveau 2 = chiffres DU JOUR de YouTube Analytics (vidéo et chaîne), avec 2-3 j de retard.
 */

const estNombre = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));

/** Le jour calendaire de PARIS ('AAAA-MM-JJ') d'un instant. */
export function jourParis(d = new Date()) {
  const p = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d);
  const v = (t) => p.find((x) => x.type === t)?.value ?? '';
  return `${v('year')}-${v('month')}-${v('day')}`;
}

/** 'AAAA-MM-JJ' reculé de n jours (arithmétique en UTC, sûre au changement d'heure). */
export function reculer(jour, n) {
  const d = new Date(`${jour}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

/** 'AAAA-MM-JJ' → 'JJ/MM'. */
export const jjmm = (jour) => (jour ? `${jour.slice(8, 10)}/${jour.slice(5, 7)}` : '');

/** Nombre de jours calendaires de a à b ('AAAA-MM-JJ', b après a). */
export function ecartJours(a, b) {
  return Math.round((new Date(`${b}T12:00:00Z`) - new Date(`${a}T12:00:00Z`)) / 86400000);
}

/**
 * Le dernier jour publié par YouTube Analytics pour la chaîne (YouTube a 2-3 j de retard) ; null sans niveau 2.
 * Contrôle Omar #2 : les tuiles niveau 2 comptent les n derniers jours DISPONIBLES jusqu'à ce jour, jamais « jusqu'à
 * aujourd'hui » (qui ne contiendrait que n − 3 jours de données).
 */
export function dernierJourAnalytique(donnees, aujourdhui = jourParis()) {
  if (!donnees?.niveau2) return null;
  const jours = (donnees.comptes?.[0]?.analytique ?? []).filter((j) => estNombre(j.vues) && j.jour <= aujourdhui).map((j) => j.jour).sort();
  return jours.length > 0 ? jours[jours.length - 1] : null;
}

/** Les relevés de la chaîne qui portent le total de ses vues (`vuesTotales`, niveau 1), du plus ancien au plus récent. */
const totauxChaine = (donnees) => (donnees?.comptes?.[0]?.jours ?? []).filter((j) => estNombre(j.vuesTotales)).sort((a, b) => (a.jour < b.jour ? -1 : 1));

/**
 * Vues d'une période de n jours.
 * - Niveau 2 : somme des vues du jour de la chaîne sur les n derniers jours DISPONIBLES (fin = `jusquAu`, 2-3 j avant
 *   aujourd'hui).
 * - Sans niveau 2, avec le total de la chaîne (`vuesTotales`, contrôle Omar #7) : dernier total − total du dernier relevé fait
 *   au plus tard il y a n jours (vieilles vidéos comprises) ; sans relevé assez vieux, depuis le 1er relevé (« depuis le »).
 * - Repli (pas 2 relevés du total) : pour chaque vidéo, dernier total − total du dernier relevé fait au plus tard il y a
 *   n jours. Une vidéo publiée dans la période compte en entier ; une vidéo plus ancienne sans relevé assez vieux part de
 *   son 1er relevé, et la tuile dit alors « depuis le JJ/MM ».
 * Renvoie { valeur, depuis, analytique, jusquAu, source } ; valeur null s'il n'y a rien à compter.
 */
export function vuesPeriode(donnees, n, aujourdhui = jourParis()) {
  const fin = dernierJourAnalytique(donnees, aujourdhui);
  if (fin) {
    const debutN2 = reculer(fin, n - 1);
    const jours = donnees.comptes[0].analytique.filter((j) => j.jour >= debutN2 && j.jour <= fin && estNombre(j.vues));
    return { valeur: jours.reduce((s, j) => s + Number(j.vues), 0), depuis: null, analytique: true, jusquAu: fin, source: 'analytique' };
  }
  const debut = reculer(aujourdhui, n - 1); // 1er jour compté
  const reference = reculer(aujourdhui, n); // relevé de départ (fin de journée la veille du 1er jour)
  const totaux = totauxChaine(donnees);
  if (totaux.length >= 2) {
    const dernier = Number(totaux[totaux.length - 1].vuesTotales);
    const avant = [...totaux].reverse().find((j) => j.jour <= reference);
    const depart = avant ?? totaux[0];
    return {
      valeur: Math.max(0, dernier - Number(depart.vuesTotales)), depuis: avant ? null : depart.jour, analytique: false, jusquAu: null, source: 'chaine',
    };
  }
  let total = null;
  let depuis = null;
  for (const v of donnees?.videos ?? []) {
    const jours = (v.jours ?? []).filter((j) => estNombre(j.vues));
    if (jours.length === 0) continue;
    const dernier = Number(jours[jours.length - 1].vues);
    const avant = [...jours].reverse().find((j) => j.jour <= reference);
    let gain;
    if (avant) gain = dernier - Number(avant.vues);
    else if (v.jourPublication && v.jourPublication >= debut) gain = dernier;
    else {
      gain = dernier - Number(jours[0].vues);
      if (!depuis || jours[0].jour < depuis) depuis = jours[0].jour;
    }
    total = (total ?? 0) + Math.max(0, gain);
  }
  return { valeur: total, depuis, analytique: false, jusquAu: null, source: 'videos' };
}

/**
 * La courbe « vues de la chaîne » (contrôle Omar #3). Axe des dates PROPORTIONNEL au temps : un point par jour calendaire.
 * - Niveau 2 : les vues de chaque jour (YouTube Analytics) → mode 'jour'.
 * - Sinon : une barre au jour de chaque relevé = vues gagnées DEPUIS LE RELEVÉ PRÉCÉDENT (total de la chaîne, sinon somme
 *   des vidéos) ; les jours sans relevé valent 0 → mode 'releves'. L'axe part du lendemain du 1er relevé : le total de la
 *   courbe couvre exactement les jours affichés.
 * Renvoie { mode, points: [{ jour, vues }], du, au, releves } (points vide s'il n'y a rien à tracer).
 */
export function serieVuesChaine(donnees, gainsVideos, aujourdhui = jourParis()) {
  const fin = dernierJourAnalytique(donnees, aujourdhui);
  if (fin) {
    const points = donnees.comptes[0].analytique.filter((j) => estNombre(j.vues) && j.jour <= fin)
      .map((j) => ({ jour: j.jour, vues: Number(j.vues) })).sort((a, b) => (a.jour < b.jour ? -1 : 1));
    return { mode: 'jour', points, du: points[0]?.jour ?? null, au: fin, releves: null };
  }
  // gains par jour de relevé + jour du relevé de départ
  let gains = {};
  let premier = null;
  const totaux = totauxChaine(donnees);
  if (totaux.length >= 2) {
    premier = totaux[0].jour;
    for (let i = 1; i < totaux.length; i += 1) gains[totaux[i].jour] = Math.max(0, Number(totaux[i].vuesTotales) - Number(totaux[i - 1].vuesTotales));
  } else {
    gains = { ...(gainsVideos?.gains ?? {}) };
    premier = gainsVideos?.premier ?? null;
  }
  const jours = Object.keys(gains).sort();
  if (jours.length === 0) return { mode: 'releves', points: [], du: null, au: null, releves: 0 };
  const du = premier && premier < jours[0] ? reculer(premier, -1) : jours[0];
  const au = jours[jours.length - 1];
  const points = [];
  for (let j = du; j <= au; j = reculer(j, -1)) points.push({ jour: j, vues: gains[j] ?? 0 });
  return { mode: 'releves', points, du, au, releves: jours.length };
}

/**
 * Les abonnés sur un axe proportionnel au temps (contrôle Omar #3) : un point par jour calendaire du 1er au dernier
 * relevé ; un jour sans relevé reprend le dernier nombre connu. Renvoie { points, du, au, releves }.
 */
export function serieAbonnes(jours) {
  const avec = (jours ?? []).filter((j) => estNombre(j.abonnes)).sort((a, b) => (a.jour < b.jour ? -1 : 1));
  if (avec.length === 0) return { points: [], du: null, au: null, releves: 0 };
  const parJour = Object.fromEntries(avec.map((j) => [j.jour, Number(j.abonnes)]));
  const du = avec[0].jour;
  const au = avec[avec.length - 1].jour;
  const points = [];
  let courant = parJour[du];
  for (let j = du; j <= au; j = reculer(j, -1)) {
    if (parJour[j] !== undefined) courant = parJour[j];
    points.push({ jour: j, abonnes: courant });
  }
  return { points, du, au, releves: avec.length };
}

/** Abonnés : dernier nombre connu et gain sur 7 j (ou depuis le 1er relevé, avec sa date). */
export function abonnesYoutube(jours, aujourdhui = jourParis()) {
  const avec = (jours ?? []).filter((j) => estNombre(j.abonnes));
  if (avec.length === 0) return { actuel: null, gain: null, depuis: null };
  const actuel = Number(avec[avec.length - 1].abonnes);
  if (avec.length === 1) return { actuel, gain: null, depuis: null };
  const reference = reculer(aujourdhui, 7);
  const avant = [...avec].reverse().find((j) => j.jour <= reference);
  if (avant) return { actuel, gain: actuel - Number(avant.abonnes), depuis: null };
  return { actuel, gain: actuel - Number(avec[0].abonnes), depuis: avec[0].jour };
}

/**
 * Minutes regardées (somme) et % moyen regardé (pondéré par les vues) sur les n derniers jours DISPONIBLES (fin =
 * dernier jour publié par YouTube Analytics, contrôle Omar #2), niveau 2 seulement.
 */
export function analytiquePeriode(donnees, n, aujourdhui = jourParis()) {
  const fin = dernierJourAnalytique(donnees, aujourdhui);
  if (!fin) return { minutes: null, pourcentage: null, jusquAu: null };
  const debut = reculer(fin, n - 1);
  const dans = (j) => j.jour >= debut && j.jour <= fin;
  const chaine = (donnees.comptes?.[0]?.analytique ?? []).filter(dans);
  const minutes = chaine.some((j) => estNombre(j.minutesRegardees))
    ? chaine.reduce((s, j) => s + (estNombre(j.minutesRegardees) ? Number(j.minutesRegardees) : 0), 0)
    : null;
  let poids = 0;
  let somme = 0;
  for (const v of donnees.videos ?? []) {
    for (const j of (v.analytique ?? []).filter(dans)) {
      if (estNombre(j.pourcentageMoyenVu) && estNombre(j.vues) && Number(j.vues) > 0) {
        poids += Number(j.vues);
        somme += Number(j.pourcentageMoyenVu) * Number(j.vues);
      }
    }
  }
  return { minutes, pourcentage: poids > 0 ? somme / poids : null, jusquAu: fin };
}

/**
 * Le résumé niveau 2 d'une vidéo sur les jours rendus par l'API (90 j) : minutes, durée moyenne et % moyen (pondérés par
 * les vues), abonnés gagnés / perdus, sources cumulées et source principale. Rien → tout à null (« – » à l'écran).
 */
export function resumeAnalytiqueVideo(analytique) {
  const jours = analytique ?? [];
  const r = { minutes: null, dureeMoyenneS: null, pourcentage: null, gagnes: null, perdus: null, sources: {}, principale: null };
  if (jours.length === 0) return r;
  const somme = (cle) => (jours.some((j) => estNombre(j[cle])) ? jours.reduce((s, j) => s + (estNombre(j[cle]) ? Number(j[cle]) : 0), 0) : null);
  const pondere = (cle) => {
    let p = 0;
    let s = 0;
    for (const j of jours) if (estNombre(j[cle]) && estNombre(j.vues) && Number(j.vues) > 0) { p += Number(j.vues); s += Number(j[cle]) * Number(j.vues); }
    return p > 0 ? s / p : null;
  };
  r.minutes = somme('minutesRegardees');
  r.dureeMoyenneS = pondere('dureeMoyenneVueS');
  r.pourcentage = pondere('pourcentageMoyenVu');
  r.gagnes = somme('abonnesGagnes');
  r.perdus = somme('abonnesPerdus');
  for (const j of jours) {
    for (const [cle, vues] of Object.entries(j.sources ?? {})) {
      if (estNombre(vues)) r.sources[cle] = (r.sources[cle] ?? 0) + Number(vues);
    }
  }
  const triees = Object.entries(r.sources).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  r.principale = triees.length > 0 ? triees[0][0] : null;
  return r;
}

const SOURCES = {
  fil_shorts: 'Fil Shorts',
  recherche: 'Recherche YouTube',
  externe: 'Sites et applis externes',
  abonnements: 'Abonnements',
  accueil: 'Accueil',
  suggestions: 'Vidéos suggérées',
  chaine: 'Page de la chaîne',
  direct_inconnu: 'Direct ou inconnu',
  notifications: 'Notifications',
  playlists: 'Playlists',
};

/** Libellé français d'une source de vues ; une source nouvelle garde sa clé, lisible (« ma_source » → « ma source »). */
export function libelleSource(cle) {
  if (!cle) return '–';
  return SOURCES[cle] ?? cle.replace(/_/g, ' ');
}

/** Durée d'une vidéo en « m:ss » (ou « h:mm:ss ») ; absente → « – ». */
export function dureeVideo(s) {
  if (!estNombre(s)) return '–';
  const t = Math.round(Number(s));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const ss = String(t % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** Nombre décimal français (1 chiffre après la virgule) ; absent → « – ». */
export function decimal(v, suffixe = '') {
  if (!estNombre(v)) return '–';
  return `${Number(v).toLocaleString('fr-FR', { maximumFractionDigits: 1 })}${suffixe}`;
}
