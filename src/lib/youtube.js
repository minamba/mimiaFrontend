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

/** Les jours de relevé (niveau 1) de la chaîne et des vidéos, triés, sans doublon. */
export function joursDeReleve(donnees) {
  const jours = new Set((donnees?.comptes?.[0]?.jours ?? []).map((j) => j.jour));
  for (const v of donnees?.videos ?? []) for (const j of v.jours ?? []) if (estNombre(j.vues)) jours.add(j.jour);
  return [...jours].filter(Boolean).sort();
}

/**
 * Vues gagnées par les vidéos, par jour de relevé : écart depuis le relevé précédent de la vidéo. À son 1er relevé, une
 * vidéo publiée depuis le passage précédent (ou le jour même du 1er passage) compte en entier ; une vidéo plus ancienne
 * sert seulement de point de départ. `joursReleves` = tous les passages (pour savoir si la vidéo existait au précédent).
 * Renvoie { gains: { jour: vues }, premier, anciennes } (anciennes = une vidéo dont les vues d'avant le 1er relevé
 * ne sont pas comptées).
 */
export function gainsVideos(videos, joursReleves = []) {
  const gains = {};
  let premier = null;
  let anciennes = false;
  for (const v of videos ?? []) {
    const jours = (v.jours ?? []).filter((j) => estNombre(j.vues)).sort((a, b) => (a.jour < b.jour ? -1 : 1));
    let precedent = null;
    for (const j of jours) {
      const total = Number(j.vues);
      if (!premier || j.jour < premier) premier = j.jour;
      let gain = null;
      if (precedent !== null) gain = Math.max(0, total - precedent);
      else {
        const passageAvant = [...joursReleves].reverse().find((x) => x < j.jour) ?? null;
        if (v.jourPublication && v.jourPublication >= (passageAvant ?? j.jour)) gain = total;
        else anciennes = true;
      }
      if (gain !== null) gains[j.jour] = (gains[j.jour] ?? 0) + gain;
      precedent = total;
    }
  }
  return { gains, premier, anciennes };
}

/**
 * RÈGLE DU MAXIMUM (contrôle Omar du 08/12, v2) : deux mesures, qui sous-estiment toutes deux les vraies vues, des vues
 * gagnées depuis le 1er relevé :
 * - l'écart du TOTAL de la chaîne (`vuesTotales`, vieilles vidéos comprises, mais YouTube y compte les Shorts en retard
 *   ou pas du tout : 0 alors que le Short en a 48) ;
 * - la somme des vues gagnées par les vidéos relevées.
 * À chaque relevé, le cumul retenu = max(cumul chaîne, cumul vidéos) ; la barre du jour = cumul retenu − cumul retenu au
 * relevé précédent. Rien n'est compté deux fois (le retard de la chaîne rattrapé ensuite ne se rajoute pas aux vidéos).
 * Renvoie { gains: { jour: vues }, premier, source ('chaine' | 'videos' | 'mixte' | null), anciennes }.
 */
export function gainsParReleve(donnees) {
  const joursReleves = joursDeReleve(donnees);
  const gv = gainsVideos(donnees?.videos, joursReleves);
  const totaux = totauxChaine(donnees);
  const chaine = totaux.length >= 2 ? Object.fromEntries(totaux.map((t) => [t.jour, Number(t.vuesTotales)])) : {};
  const base = totaux.length >= 2 ? Number(totaux[0].vuesTotales) : 0;
  const premier = [gv.premier, totaux.length >= 2 ? totaux[0].jour : null].filter(Boolean).sort()[0] ?? null;
  const jours = [...new Set([...Object.keys(gv.gains), ...Object.keys(chaine)])].sort();
  const gains = {};
  let cumulVideos = 0;
  let cumulChaine = 0;
  let retenu = 0;
  const sources = new Set();
  for (const jour of jours) {
    cumulVideos += gv.gains[jour] ?? 0;
    if (chaine[jour] !== undefined) cumulChaine = Math.max(cumulChaine, chaine[jour] - base);
    const nouveau = Math.max(retenu, cumulChaine, cumulVideos);
    gains[jour] = nouveau - retenu;
    if (gains[jour] > 0) sources.add(cumulChaine > cumulVideos ? 'chaine' : 'videos');
    retenu = nouveau;
  }
  // la chaîne avait déjà des vues au 1er relevé que les vidéos relevées n'expliquent pas → vieilles vues non comptées
  const anciennesChaine = totaux.length >= 2 && base > (gv.gains[totaux[0].jour] ?? 0);
  const source = sources.size === 0 ? (totaux.length >= 2 ? 'chaine' : 'videos') : sources.size === 2 ? 'mixte' : [...sources][0];
  return { gains, premier, source, anciennes: gv.anciennes || anciennesChaine };
}

/**
 * Vues d'une période de n jours.
 * - Niveau 2 : somme des vues du jour de la chaîne sur les n derniers jours DISPONIBLES (fin = `jusquAu`, 2-3 j avant
 *   aujourd'hui).
 * - Sans niveau 2 : somme des barres de `gainsParReleve` (règle du maximum chaîne / vidéos) des relevés faits APRÈS le
 *   relevé de départ (dernier relevé fait au plus tard il y a n jours). Sans relevé assez vieux, on part du 1er relevé :
 *   une vidéo publiée depuis compte en entier, et s'il reste des vues d'avant le 1er relevé non comptées, la tuile dit
 *   « depuis le JJ/MM ».
 * Renvoie { valeur, depuis, analytique, jusquAu, source } ; valeur null s'il n'y a rien à compter.
 */
export function vuesPeriode(donnees, n, aujourdhui = jourParis()) {
  const fin = dernierJourAnalytique(donnees, aujourdhui);
  if (fin) {
    const debutN2 = reculer(fin, n - 1);
    const jours = donnees.comptes[0].analytique.filter((j) => j.jour >= debutN2 && j.jour <= fin && estNombre(j.vues));
    return { valeur: jours.reduce((s, j) => s + Number(j.vues), 0), depuis: null, analytique: true, jusquAu: fin, source: 'analytique' };
  }
  const reference = reculer(aujourdhui, n); // relevé de départ (fin de journée la veille du 1er jour compté)
  const { gains, premier, source, anciennes } = gainsParReleve(donnees);
  if (!premier) return { valeur: null, depuis: null, analytique: false, jusquAu: null, source };
  const valeur = Object.entries(gains).filter(([jour]) => jour > reference && jour <= aujourdhui).reduce((s, [, g]) => s + g, 0);
  const depuis = premier > reference && anciennes ? premier : null;
  return { valeur, depuis, analytique: false, jusquAu: null, source };
}

/**
 * Une série « vues gagnées entre deux relevés » sur un axe PROPORTIONNEL au temps (contrôle Omar #3) : un point par jour
 * calendaire, du jour du 1er relevé (sa barre = vues des vidéos publiées depuis le passage précédent, souvent 0) au
 * dernier ; 0 les jours sans relevé. Dès le 2e relevé, il y a donc 2 points (contrôle Omar du 08/12, défaut 1).
 * Renvoie { mode: 'releves', points: [{ jour, vues }], du, au, releves } (points vide s'il n'y a aucun relevé).
 */
export function serieReleves({ gains = {}, premier = null } = {}, joursReleves = null) {
  const jours = Object.keys(gains).sort();
  const du = [premier, jours[0]].filter(Boolean).sort()[0] ?? null;
  if (!du) return { mode: 'releves', points: [], du: null, au: null, releves: 0 };
  const au = jours.length > 0 && jours[jours.length - 1] > du ? jours[jours.length - 1] : du;
  const points = [];
  for (let j = du; j <= au; j = reculer(j, -1)) points.push({ jour: j, vues: gains[j] ?? 0 });
  const releves = new Set([du, ...jours, ...(joursReleves ?? []).filter((j) => j >= du && j <= au)]).size;
  return { mode: 'releves', points, du, au, releves };
}

/**
 * La courbe « vues de la chaîne » (contrôle Omar #3).
 * - Niveau 2 : les vues de chaque jour (YouTube Analytics) → mode 'jour'.
 * - Sinon : une barre au jour de chaque relevé = vues gagnées depuis le relevé précédent, règle du maximum
 *   (`gainsParReleve`) → mode 'releves'.
 */
export function serieVuesChaine(donnees, aujourdhui = jourParis()) {
  const fin = dernierJourAnalytique(donnees, aujourdhui);
  if (fin) {
    const points = donnees.comptes[0].analytique.filter((j) => estNombre(j.vues) && j.jour <= fin)
      .map((j) => ({ jour: j.jour, vues: Number(j.vues) })).sort((a, b) => (a.jour < b.jour ? -1 : 1));
    return { mode: 'jour', points, du: points[0]?.jour ?? null, au: fin, releves: null };
  }
  return serieReleves(gainsParReleve(donnees), joursDeReleve(donnees));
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
