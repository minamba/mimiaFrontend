/**
 * LES DATES D'UN EXAMEN BLANC — Camara, le 28/11/2026 : « quand on ajoute plusieurs matières, pour chaque matière du
 * bloc une date différente ». Un brevet blanc tient souvent sur deux jours (lundi : maths, français ; mardi :
 * histoire-géo, sciences). Chaque matière porte son jour (`dateEpreuve`) et son heure (`heureEpreuve`) ; sans date
 * propre, ce sont ceux de l'examen blanc.
 *
 * TOLÉRANT À UNE API PLUS ANCIENNE : une matière sans `dateEpreuve` prend la date de l'examen blanc, comme avant —
 * le front peut être publié avant l'API sans rien casser.
 */

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

/** « 2026-12-07T00:00:00 » → « 2026-12-07 » ; chaîne vide sans date. */
const iso = (valeur) => String(valeur ?? '').slice(0, 10);

/** « 2026-12-07 » → la date locale de minuit (jamais l'UTC : « demain » ne doit pas dépendre de l'heure). */
const versDate = (jour) => {
  const [a, m, j] = jour.split('-').map(Number);
  return new Date(a, m - 1, j);
};

/** Une Date locale → « AAAA-MM-JJ » (le jour d'une case du calendrier). */
export const isoDuJour = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** « lundi 7 au mardi 8 décembre » → « Lundi 7 au mardi 8 décembre ». */
export const majuscule = (texte) => (texte ? texte.charAt(0).toUpperCase() + texte.slice(1) : texte);

/** « 09:00 » → « 9 h 00 ». */
export const heureEnLettres = (heure) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(heure ?? '');
  return m ? `${Number(m[1])} h ${m[2]}` : null;
};

/** Le jour d'une matière (« AAAA-MM-JJ ») : le sien, sinon celui de l'examen blanc. */
export const jourDeLaMatiere = (examen, matiere) => iso(matiere?.dateEpreuve ?? examen?.dateExamen);

/** L'heure d'une matière (« HH:mm »), ou null : la sienne, sinon celle de l'examen blanc (API plus ancienne). */
export const heureDeLaMatiere = (examen, matiere) => {
  const heure = matiere?.dateEpreuve !== undefined ? matiere?.heureEpreuve : examen?.heureExamen;
  return heure ? String(heure).slice(0, 5) : null;
};

/** Les jours de ses matières, triés et sans doublon (au moins celui de l'examen blanc). */
const joursDesMatieres = (examen) => {
  const jours = [...new Set((examen?.matieres ?? []).map((m) => jourDeLaMatiere(examen, m)).filter(Boolean))].sort();
  return jours.length > 0 ? jours : [iso(examen?.dateExamen)].filter(Boolean);
};

/** Son premier jour (« AAAA-MM-JJ »). */
export const premierJour = (examen) => iso(examen?.premierJour) || joursDesMatieres(examen)[0] || '';

/** Son dernier jour (« AAAA-MM-JJ »). */
export const dernierJour = (examen) => iso(examen?.dernierJour) || joursDesMatieres(examen).slice(-1)[0] || '';

/** Vrai si l'examen blanc tient sur plusieurs jours. */
export const surPlusieursJours = (examen) => premierJour(examen) !== dernierJour(examen);

/** Les jours d'ici ce jour-là (négatif s'il est passé). */
export const joursAvantLe = (jour, aujourdhui = new Date()) => {
  const minuit = new Date(aujourdhui.getFullYear(), aujourdhui.getMonth(), aujourdhui.getDate());
  return Math.round((versDate(jour) - minuit) / 86400000);
};

/** Passé quand son DERNIER jour l'est (le second jour d'un brevet blanc est encore à préparer). */
export const estPasse = (examen, aujourdhui = new Date()) => joursAvantLe(dernierJour(examen), aujourdhui) < 0;

/** Le prochain jour d'épreuve à venir (aujourd'hui compris), ou null si tout est passé. */
export const prochainJour = (examen, aujourdhui = new Date()) =>
  joursDesMatieres(examen).find((jour) => joursAvantLe(jour, aujourdhui) >= 0) ?? null;

/** Ses matières de ce jour-là. */
export const matieresDuJour = (examen, jour) =>
  (examen?.matieres ?? []).filter((m) => jourDeLaMatiere(examen, m) === iso(jour));

/** « lundi 7 décembre ». */
export const jourEnLettres = (jour) => {
  const d = versDate(iso(jour));
  return `${JOURS[d.getDay()]} ${d.getDate() === 1 ? '1er' : d.getDate()} ${MOIS[d.getMonth()]}`;
};

/** « lun. 7 déc. », pour une ligne de matière. */
export const jourCourt = (jour) =>
  versDate(iso(jour)).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });

/**
 * L'étendue en lettres : « lundi 7 décembre » sur un jour, « du lundi 7 au mardi 8 décembre » sur deux jours du même
 * mois, « du lundi 30 novembre au mardi 1er décembre » à cheval sur deux mois.
 */
export const etendueExamen = (examen) => {
  const a = premierJour(examen);
  const b = dernierJour(examen);
  if (!a) return '';
  if (a === b) return jourEnLettres(a);

  const da = versDate(a);
  const db = versDate(b);
  const debut = da.getMonth() === db.getMonth() && da.getFullYear() === db.getFullYear()
    ? `${JOURS[da.getDay()]} ${da.getDate() === 1 ? '1er' : da.getDate()}`
    : jourEnLettres(a);
  return `du ${debut} au ${jourEnLettres(b)}`;
};

/**
 * L'ÉTENDUE COURTE, POUR LA CARTE (28/11/2026, Camara : « regarde texte ») : « Du 7 au 8 décembre » dans un même mois,
 * « Du 28 nov. au 5 déc. » à cheval sur deux. La version longue (jours de la semaine) écrasait la carte étroite.
 */
export const etendueCourte = (examen) => {
  const a = premierJour(examen);
  const b = dernierJour(examen);
  if (!a) return '';
  const da = versDate(a);
  const db = versDate(b);
  const num = (d) => (d.getDate() === 1 ? '1er' : String(d.getDate()));
  if (a === b) return `Le ${num(da)} ${MOIS[da.getMonth()]}`;
  if (da.getMonth() === db.getMonth() && da.getFullYear() === db.getFullYear()) {
    return `Du ${num(da)} au ${num(db)} ${MOIS[db.getMonth()]}`;
  }
  const court = (d) => `${num(d)} ${d.toLocaleDateString('fr-FR', { month: 'short' })}`;
  return `Du ${court(da)} au ${court(db)}`;
};

/** Écart en jours entre un jour et l'étendue d'un examen blanc (0 s'il tombe dedans). */
const ecartAvec = (examen, jour) => {
  const n = joursAvantLe(jour, versDate(premierJour(examen)));
  const fin = joursAvantLe(jour, versDate(dernierJour(examen)));
  if (n >= 0 && fin <= 0) return 0;
  return Math.min(Math.abs(n), Math.abs(fin));
};

/** À moins d'une semaine de ses épreuves, une matière est proposée au même examen blanc. */
export const ECART_RATTACHEMENT = 7;

/**
 * L'EXAMEN BLANC AUQUEL PROPOSER DE RATTACHER UNE MATIÈRE à ce jour (28/11/2026) : le plus proche des examens blancs
 * encore à venir, à moins d'une semaine de ses épreuves. Null s'il n'y en a pas, ou si un examen blanc tombe déjà
 * CE jour-là (la matière le rejoint d'elle-même, comme avant).
 */
export const examenProche = (examens, jour, aujourdhui = new Date()) => {
  const cible = iso(jour);
  if (!cible) return null;

  const aVenir = (examens ?? []).filter((e) => !estPasse(e, aujourdhui));
  if (aVenir.some((e) => iso(e.dateExamen) === cible)) return null;

  return aVenir
    .map((e) => ({ e, ecart: ecartAvec(e, cible) }))
    .filter(({ ecart }) => ecart <= ECART_RATTACHEMENT)
    .sort((x, y) => x.ecart - y.ecart)[0]?.e ?? null;
};
