/**
 * L'agent mélange deux registres dans un même flux :
 *   — ce qu'il DIT, lu à voix haute
 *   — ce qu'il ÉCRIT au tableau, entre [ARDOISE] et [/ARDOISE], jamais dicté
 *
 * Ces fonctions séparent les deux. Elles doivent tolérer un flux incomplet :
 * pendant le streaming, une balise arrive souvent coupée en deux fragments.
 */

import { envelopperFigures } from '../figureGeo';
import { retirerBalisesRetrait } from './retraitNotion';

const OUVERTURE = '[ARDOISE]';
const FERMETURE = '[/ARDOISE]';

/**
 * La dictée : LE MIROIR EXACT DE L'ARDOISE.
 *
 * L'ardoise est écrite et jamais dite. La dictée est dite et jamais écrite —
 * et c'est vital : affichée, l'élève la RECOPIE au lieu de l'écrire sous la
 * dictée, et l'exercice n'existe plus. C'est le premier défaut qu'on
 * rencontre en faisant dicter un modèle de texte : il écrit ce qu'il dit.
 *
 * Le bloc porte aussi une seconde information, pour la voix : ce passage se
 * prononce à un tout autre débit que la conversation. Voir `contientDictee`.
 */
const DICTEE_OUVERTURE = '[DICTEE]';

/**
 * Une variante que le professeur n'est plus censé produire.
 *
 * Elle a existé : le mode d'écriture — cahier ou clavier — voyageait dans le
 * marqueur, et c'était au professeur de poser la question à l'élève. Il ne
 * l'a pas fait. La consigne le lui demandait en tête de section, en capitales,
 * avec « rien ne commence avant cette question » ; dans une séance où il avait
 * déjà dicté deux fois sans demander, il a suivi son propre précédent. C'est
 * le comportement normal d'un modèle de langue, et aucune formulation ne le
 * rend fiable.
 *
 * La question est donc posée par l'ÉCRAN, avant le premier mot prononcé.
 *
 * On continue néanmoins de RECONNAÎTRE cette forme : un modèle qui la
 * produirait encore — par habitude, ou en recopiant un ancien message de la
 * conversation — ferait sinon apparaître « :CLAVIER] » en clair au milieu du
 * texte, et l'élève l'entendrait au milieu de sa dictée.
 */
const DICTEE_CLAVIER = '[DICTEE:CLAVIER]';

const DICTEE_FERMETURE = '[/DICTEE]';

/**
 * Les bornes de dictée telles qu'elles voyagent dans le TEXTE PRONONCÉ.
 *
 * Deux caractères de contrôle, choisis parce qu'aucun texte de professeur ne
 * peut en contenir et qu'aucune synthèse vocale ne saurait les prononcer. Ils
 * marquent où la dictée commence et où elle finit, à l'intérieur d'une chaîne
 * qui contient aussi l'annonce et la consigne.
 *
 * Le service de voix les retire au moment de mettre le texte en file, et s'en
 * sert pour n'appliquer le débit lent et les silences QU'À la dictée.
 */
export const DEBUT_DICTEE = '\u0001';
export const FIN_DICTEE = '\u0002';

/**
 * L’ÉCOUTE EN LANGUE ÉTUDIÉE, ET LES BORNES QUI LA SIGNALENT À LA VOIX.
 *
 * Le passage qu’elles entourent part à la synthèse avec une consigne de
 * prononciation ; le reste du message continue au registre habituel. C’est
 * ce qui permet de garder le principe pédagogique des langues étrangères —
 * on EXPLIQUE en français, on PRATIQUE dans la langue étudiée — tout en
 * rendant l’écoute possible, français comme langues étrangères.
 *
 * DIT MAIS PAS ÉCRIT, exactement comme la dictée : afficher le texte pendant
 * qu’on le prononce supprimerait l’exercice, l’élève lirait au lieu
 * d’écouter.
 *
 * Ces caractères de contrôle sont choisis pour les mêmes raisons que ceux
 * de la dictée — aucun texte de professeur n’en contient, aucune synthèse
 * ne saurait les prononcer.
 */
// UNE BALISE PAR LANGUE, UN SEUL MÉCANISME. Ajouter une langue, c'est
// ajouter une ligne ici ; rien d'autre dans ce fichier ne connaît la liste
// des langues enseignées. Un caractère de DÉBUT par langue ; un seul de
// FIN, commun à toutes, puisqu'un passage qui se referme referme toujours
// le même mode, quelle que soit la langue qui l'a ouvert.
const LANGUES_ECOUTE = [
  ['[EN]', '[/EN]', '\u0003', 'en'],
  ['[FR]', '[/FR]', '\u0005', 'fr'],
  ['[ES]', '[/ES]', '\u0006', 'es'],
  ['[DE]', '[/DE]', '\u0007', 'de'],
  ['[IT]', '[/IT]', '\u000b', 'it'],
  ['[ZH]', '[/ZH]', '\u000e', 'zh'],
  ['[AR]', '[/AR]', '\u000f', 'ar'],
];

/** Caractère de début de la balise d'écoute d'une langue, par son code. */
export const DEBUT_ECOUTE = Object.fromEntries(
  LANGUES_ECOUTE.map(([, , debut, code]) => [code, debut]),
);

/** Code de langue par caractère de début — pour retrouver la langue à la lecture du flux. */
export const LANGUE_PAR_DEBUT_ECOUTE = new Map(
  LANGUES_ECOUTE.map(([, , debut, code]) => [debut, code]),
);

export const FIN_ECOUTE = '\u0004';

/**
 * La prochaine ouverture de dictée, quelle que soit sa variante.
 *
 * Rend l'index ET la longueur du marqueur : les deux formes n'ont pas la même
 * taille, et se tromper de longueur laisserait « :CLAVIER] » dans le texte
 * prononcé — l'élève entendrait le nom du mode au milieu de sa dictée.
 */
function prochaineDictee(texte, depuis = 0) {
  const simple = texte.indexOf(DICTEE_OUVERTURE, depuis);
  const clavier = texte.indexOf(DICTEE_CLAVIER, depuis);

  if (simple === -1 && clavier === -1) return { index: -1, longueur: 0 };
  if (clavier !== -1 && (simple === -1 || clavier < simple)) {
    return { index: clavier, longueur: DICTEE_CLAVIER.length };
  }
  return { index: simple, longueur: DICTEE_OUVERTURE.length };
}

/**
 * Ce message contient-il une dictée ?
 *
 * Sert à basculer la synthèse vocale en mode dictée pour TOUT le tour de
 * parole. Le grain est volontairement grossier : la consigne du professeur lui
 * demande de ne rien mettre d'autre dans le message qui porte une dictée, ce
 * qui rend ce drapeau exact — et bien plus simple à tenir qu'un découpage
 * caractère par caractère du flux, où l'on perdrait la frontière au premier
 * fragment coupé en deux.
 */
/**
 * Vrai quand ce message porte la correction d'une dictée.
 *
 * CE QUI CLÔT UNE DICTÉE, C'EST LA CORRECTION — PAS L'ENVOI DE LA COPIE.
 *
 * L'écran croyait la dictée finie dès que l'élève avait rendu sa copie. Mais
 * le professeur relit souvent une phrase que l'enfant n'a pas eu le temps
 * de retenir, et cette relecture est encore la même dictée. Faute de savoir
 * la distinguer d'une dictée neuve, l'écran redemandait « comment veux-tu
 * écrire ? » au milieu de celle qui était en cours, et repartait sur une
 * copie vide.
 */
export function contientCorrectionDictee(texte) {
  return typeof texte === 'string' && texte.includes(DICTEE_CORRIGEE_OUVERTURE);
}
export function contientDictee(texte) {
  return Boolean(texte)
    && (texte.includes(DICTEE_OUVERTURE) || texte.includes(DICTEE_CLAVIER));
}

/**
 * Retire les blocs de dictée : ce qui est dicté ne s'affiche jamais.
 *
 * Tolère un bloc encore ouvert — pendant le flux, la fermeture n'est pas
 * encore arrivée et le texte ne doit surtout pas apparaître en attendant.
 */
/**
 * Retire les passages d'écoute en langue étudiée : ce qui se prononce pour
 * être écouté ne s'affiche pas, sinon l'élève lit la réponse au lieu de
 * l'entendre. Boucle sur toutes les langues de `LANGUES_ECOUTE`, avec le
 * même retrait de bloc que les autres balises internes (`retirerBloc`, plus
 * bas, définie plus loin mais utilisable ici — les déclarations de fonction
 * sont hissées) : ajouter une langue là-bas suffit à la couvrir ici aussi.
 */
/**
 * LE TEXTE DES PASSAGES D'ÉCOUTE, toutes langues confondues.
 *
 * Sert à savoir qu'un exercice de compréhension orale commence — et à
 * distinguer un passage INÉDIT d'une relecture du même texte, pour ne
 * redemander la vitesse qu'au premier. Voir `vitesseEcoute.js`.
 *
 * TOLÈRE UN BLOC ENCORE OUVERT : le texte arrive en flux, et c'est justement
 * AVANT la fin du passage qu'il faut poser la question — sinon la voix aurait
 * déjà tout lu.
 */
export function extraireEcoutes(texte) {
  if (!texte) return '';

  // #110 : seuls les passages ANNONCÉS À ÉCOUTER comptent — une phrase d'accueil ou une explication dite
  // dans la langue ne demande pas la vitesse, et la voix ne doit pas s'arrêter devant elle.
  const passages = passagesDeLangue(texte);

  return passages
    .filter((p) => estPassageAEcouter(texte, p, passages))
    .map((p) => texte.slice(p.debutContenu, p.finContenu))
    .join(' ').replace(/\s+/g, ' ').trim();
}

/**
 * #110 (30/11/2026) — CE QUE LE PROFESSEUR DIT DANS LA LANGUE S'AFFICHE AUSSI, SAUF UN PASSAGE À ÉCOUTER.
 *
 * Adam, cours d'espagnol du lot 7 : Lucía mettait presque toutes ses phrases en [ES] (accueil, définition,
 * question, correction) et la bulle n'affichait que des trous (« Hola Adam, . »). Le « dit mais pas écrit »
 * n'a de sens que pour la COMPRÉHENSION ORALE, que le professeur annonce toujours en français avant le
 * passage (« Écoute bien, je te lis… », « Réécoute juste la fin. ») — c'est sa consigne. Tout le reste
 * s'affiche ET se prononce. Un modèle à répéter (« Écoute, puis répète : … ») s'affiche aussi.
 *
 * PORTÉE DE L'ANNONCE (v2, contrôle d'Omar) : elle vaut pour le passage qui la suit et pour les passages
 * enchaînés juste après (séparés seulement par des espaces, de la ponctuation, « et », « puis », « ou »).
 * Dès qu'une phrase en français s'intercale (« Maintenant, réponds : »), l'annonce s'arrête : le passage
 * suivant est jugé sur cette seule phrase (la question posée en [ES] après la lecture reste donc affichée).
 * Le premier passage est jugé sur les derniers caractères du texte qui le précède. Seulement l'avant :
 * pendant le flux, la suite n'est pas encore arrivée, et un passage ne doit pas apparaître puis disparaître.
 * « Écoute, c'est presque ça : … » (interjection suivie d'une virgule) et « Écoute la différence entre… »
 * (prononciation) ne sont pas des annonces d'écoute.
 *
 * v3 (contrôle d'Omar) : ÉCOUTE DES MOTS / SYLLABES. Le back (VerificationSonService, SyntheseVocaleService.AnnoncesFixes)
 * impose ses annonces avant le son : « Voici le premier / le prochain mot. », « Voici la première / la prochaine
 * syllabe. », « Je te le / la redis. » (et l'annonce libre « Je te redis le mot. », « je te le répète », que le back
 * accepte comme annonce) — ce sont des annonces d'écoute :
 * le mot à deviner reste caché. « Je te le redis / je te le répète » est dit À l'élève : ce n'est pas un modèle à répéter
 * (seul « redis », « répète » adressé à l'élève l'est). « Écoute, » suivi d'une virgule reste une interjection, sauf si
 * la phrase annonce un texte (« voici », « le texte », « la phrase », « l'histoire », « le dialogue », « je vais »).
 */
const ANNONCE_D_ECOUTE = /(?:^|[^\p{L}])(?:r[ée])?[ée]cout\p{L}*(?!\p{L})(?:-(?:moi|nous|la|le|les))?(?![\p{L}-])(?!\s*,)|\bje\s+(?:te\s+|vous\s+)?(?:la\s+|le\s+|les\s+)?(?:re)?lis\b|\bje\s+vais\s+(?:te\s+|vous\s+)?(?:la\s+|le\s+|les\s+)?(?:re)?lire\b|compr[ée]hension\s+orale|(?<![\p{L}])voici\s+(?:le\s+(?:premier|prochain)\s+mot|la\s+(?:premi[èe]re|prochaine)\s+syllabe)(?![\p{L}])|(?<![\p{L}])je\s+te\s+(?:(?:l[ea]\s+|les\s+)?redis|(?:l[ea]|les)\s+r[ée]p[èe]te)(?![\p{L}])|(?<![\p{L}])esc[uú]chad?(?:\s+(?:bien|atentamente|con\s+atenci[oó]n|otra\s+vez|(?:el|este|la|esta)\s+(?:texto|historia|di[aá]logo))(?![\p{L}])|\s*:|\s*[.!]?\s*$)|(?<![\p{L}])voy\s+a\s+(?:volver\s+a\s+)?(?:re)?leer(?![\p{L}])|(?<![\p{L}])vuelvo\s+a\s+leer(?![\p{L}])|(?<![\p{L}])(?:te|os)\s+(?:lo\s+|la\s+)?(?:re)?leo(?![\p{L}])|(?<![\p{L}])te\s+(?:lo|la)\s+repito\s*[:.!]?\s*$/iu;
// v5 (lot 8, Omar) : en espagnol, seuls l'impératif « escucha(d) » (+ bien / atentamente / con atención / otra vez / le texte,
// ou « escucha: », ou en fin de consigne) et les annonces de lecture comptent. « escucho », « escuchar », « escuchado »
// et « comprensión oral » seule (programme de la séance) ne sont pas des annonces. « te lo repito » n'en est une que
// s'il précède DIRECTEMENT le passage (« Te lo repito: [ES]fui[/ES] ») ; « Te lo repito: se dice [ES]fui[/ES] » est une correction.
const ECOUTE_SUIVIE_D_UNE_VIRGULE = /(?:(?:^|[^\p{L}])(?:r[ée])?[ée]cout\p{L}*(?!\p{L})(?:-(?:moi|nous|la|le|les))?|(?<![\p{L}])esc[uú]chad?)\s*,/iu;
const ANNONCE_D_UN_TEXTE = /(?<![\p{L}])(?:voici|le\s+texte|la\s+phrase|l['’]histoire|le\s+dialogue|je\s+vais|voy\s+a|el\s+texto|un\s+texto|la\s+frase|la\s+historia|el\s+di[aá]logo|aqu[ií]\s+tienes)(?![\p{L}])/iu;
// v4 (lot 8) : « Réessaie en m'écoutant bien : [ES]carro[/ES] » est un modèle à imiter (gérondif « en écoutant »).
// #96 lot 13 : formes espagnoles accentuées « repítela / repítelo / repítemela » (« repite », « repetir » déjà prises).
const MODELE_A_REPETER = /r[ée]p[èée]t|\bredis\b|\brepite\b|(?<![\p{L}])rep[ií]te(?:l[oa]s?|mel[oa])(?![\p{L}])|\brepeat\b|prononc|pronunci|diff[ée]rence|diferencia|(?<![\p{L}])en\s+(?:m['’]\s*)?[ée]coutant(?![\p{L}])/iu;
// Dit À l'élève (« je te le redis », « je te le répète », « te lo repito ») : pas une consigne de répétition, retiré avant MODELE_A_REPETER.
const REDITE_DU_PROFESSEUR = /(?<![\p{L}])(?:je\s+te\s+(?:l[ea]\s+|les\s+)?(?:redis|r[ée]p[èe]te)|te\s+(?:lo|la)\s+repito)(?![\p{L}])/giu;
// v4 (lot 8) : les annonces IMPOSÉES PAR LE BACK font foi pour ce qui les suit : « un petit mot à répéter. Voici le prochain mot. [EN]Yellow »
// → le mot reste caché. Seul ce qui vient APRÈS la dernière annonce fixe peut en faire un modèle à répéter.
const ANNONCE_FIXE = /(?<![\p{L}])voici\s+(?:le\s+(?:premier|prochain)\s+mot|la\s+(?:premi[èe]re|prochaine)\s+syllabe)(?![\p{L}])/giu;
const SIMPLE_ENCHAINEMENT = /^[\s\p{P}]*(?:(?:et|puis|ou)(?![\p{L}])[\s\p{P}]*)*$/iu;
const CONTEXTE_D_ECOUTE = 160;

/** Les passages balisés d'un texte, toutes langues, dans l'ordre ; un passage encore ouvert va jusqu'au bout. */
function passagesDeLangue(texte) {
  const passages = [];

  for (const [ouverture, fermeture] of LANGUES_ECOUTE) {
    let depuis = 0;

    for (;;) {
      const debut = texte.indexOf(ouverture, depuis);
      if (debut === -1) break;

      const debutContenu = debut + ouverture.length;
      const finContenu = texte.indexOf(fermeture, debutContenu);

      if (finContenu === -1) {
        passages.push({ debut, debutContenu, finContenu: texte.length, fin: texte.length });
        break;
      }

      passages.push({ debut, debutContenu, finContenu, fin: finContenu + fermeture.length });
      depuis = finContenu + fermeture.length;
    }
  }

  return passages.sort((a, b) => a.debut - b.debut);
}

/** Ce passage est-il annoncé comme un passage à écouter (compréhension orale) ? Voir le commentaire au-dessus. */
export function estPassageAEcouter(texte, passage, passages = passagesDeLangue(texte)) {
  let precedent = null;
  let curseur = 0;

  for (const p of passages) {
    if (p.debut >= passage.debut) break;
    if (p.debut < curseur) continue;
    precedent = p;
    curseur = p.fin;
  }

  if (!precedent) return estAnnonceDEcoute(texte.slice(0, passage.debut));

  const entre = texte.slice(precedent.fin, passage.debut);
  if (!SIMPLE_ENCHAINEMENT.test(entre)) return estAnnonceDEcoute(entre);

  // v4 (lot 8) : l'annonce peut être DITE DANS LA LANGUE, dans le passage d'avant (« [ES]Escucha bien, te voy a leer
  // un texto corto.[/ES] [ES]Pedro se levantó…[/ES] ») : ce passage-là s'affiche (c'est la consigne), le suivant s'écoute.
  // v5 (Omar) : seule la DERNIÈRE PHRASE de ce passage compte (c'est la consigne qui introduit le suivant) ; un mot
  // courant plus haut (« ¡Muy bien! Te escucho. », « hoy vamos a practicar la comprensión oral… ») n'annonce rien.
  // lot 10 (Adam) : la QUESTION posée dans sa propre balise juste après le passage lu (« [ES]texte[/ES] [ES]¿Qué hizo la
  // hermana? Dime en español lo que has entendido.[/ES] ») n'hérite pas de l'écoute : c'est la consigne, elle s'affiche.
  if (estPassageAEcouter(texte, precedent, passages)) {
    return !QUESTION_SUR_L_ECOUTE.test(texte.slice(passage.debutContenu, passage.finContenu));
  }
  // #96 lot 13 (Adam) : l'ANNONCE se lit sur la dernière phrase, mais la DEMANDE DE RÉPÉTER se lit, comme en français,
  // sur tout le contexte proche : « [ES]¿Puedes repetir la frase…?[/ES] [ES]Escucha otra vez, despacio.[/ES] [ES]modèle[/ES] »
  // est un modèle à répéter (affiché, dit, sans carte de vitesse), pas une compréhension orale.
  // lot 14 (Omar) : sur ce contexte large, seule une DEMANDE ADRESSÉE à l'élève compte (impératif ou question), pas une
  // simple mention (« Ya sabes repetir », « lo has repetido », « hace falta repetir », « la pronunciación está mejor »).
  return estAnnonceDEcoute(dernierePhrase(texte.slice(precedent.debutContenu, precedent.finContenu)))
    && !demandeExpliciteDeRepeter(texte.slice(0, passage.debut));
}

// lot 14 (Omar) : demande de répéter ADRESSÉE à l'élève — impératif, question, « tu la répètes », « on travaille la prononciation ».
const DEMANDE_EXPLICITE_DE_REPETER = new RegExp('(?<![\\p{L}])(?:'
  + 'rep[ií]te(?:l[oa]s?|mel[oa])?|repetid(?:l[oa]s?)?|¿[^?¿]*repet[ií]r\\p{L}*[^?¿]*\\?|¿[^?¿]*repites[^?¿]*\\?'
  + '|(?:puedes|podr[ií]as|quieres|vuelve\\s+a|intenta|trata\\s+de)\\s+(?:\\p{L}+\\s+)?repetir\\p{L}*'
  + '|(?:trabajar|practicar|mejorar|ensayar)\\s+(?:la\\s+|tu\\s+)?pronunciaci[oó]n'
  + '|r[ée]p[èé]te(?:z|-(?:la|le|les|moi))?|redis(?:-(?:la|le|les))?|redites'
  + '|tu\\s+(?:l[ae]s?\\s+|l[\'’]\\s*)?r[ée]p[èé]tes|(?:peux|pourrais|veux)[-\\s]tu\\s+(?:l[ae]s?\\s+|me\\s+l[ae]\\s+)?r[ée]p[ée]ter'
  + '|(?:essaie|essaye)\\s+de\\s+(?:l[ae]\\s+)?r[ée]p[ée]ter|(?:travailler|pratiquer|am[ée]liorer)\\s+(?:la\\s+|ta\\s+)?prononciation'
  + '|repeat\\s+(?:after|it|this|the)|(?:can|could)\\s+you\\s+repeat'
  + ')(?![\\p{L}])', 'giu');
// Annonce de LECTURE explicite : placée après la demande de répéter, elle l'emporte (on passe à la compréhension orale).
const ANNONCE_DE_LECTURE = /(?<![\p{L}])(?:voy\s+a\s+leer|te\s+(?:voy\s+a\s+)?leo|comprensi[oó]n\s+(?:oral|auditiva)|je\s+(?:vais\s+)?(?:te\s+|vous\s+)?(?:lis|lire)|compr[ée]hension\s+orale|I(?:'ll|\s+will|\s+am\s+going\s+to)\s+read)(?![\p{L}])/giu;

function demandeExpliciteDeRepeter(contexte) {
  const proche = contexte.slice(-CONTEXTE_D_ECOUTE);
  const fixes = [...proche.matchAll(ANNONCE_FIXE)];
  const consigne = (fixes.length ? proche.slice(fixes[fixes.length - 1].index) : proche).replace(REDITE_DU_PROFESSEUR, ' ');
  const demandes = [...consigne.matchAll(DEMANDE_EXPLICITE_DE_REPETER)];
  if (!demandes.length) return false;
  const derniereDemande = demandes[demandes.length - 1].index;
  const lectures = [...consigne.matchAll(ANNONCE_DE_LECTURE)];
  return !(lectures.length && lectures[lectures.length - 1].index > derniereDemande);
}

// lot 10 (#110) : marques d'une consigne ADRESSÉE À L'ÉLÈVE sur ce qu'il vient d'entendre — pas une réplique du texte lu
// (« [ES]¿Qué tal?[/ES] » dans un dialogue reste caché). Formes précises, pas « dime » seul (« Dime, ¿qué quieres? »).
const QUESTION_SUR_L_ECOUTE = /(?<![\p{L}])(?:dime\s+(?:en\s+espa[nñ]ol|lo\s+que|qu[eé]|c[oó]mo|qui[eé]n|d[oó]nde|cu[aá]ndo|por\s+qu[eé])|cu[eé]ntame|expl[ií]came|responde|contesta|(?:lo\s+que|qu[eé])\s+has\s+(?:entendido|comprendido|o[ií]do|escuchado)|seg[uú]n\s+el\s+(?:texto|di[aá]logo)|en\s+el\s+(?:texto|di[aá]logo)|tell\s+me\s+(?:what|in\s+english)|what\s+did\s+you\s+(?:hear|understand)|answer|dis-moi|r[ée]ponds|raconte-moi)(?![\p{L}])/iu;

function dernierePhrase(texte) {
  const phrases = texte.trim().split(/(?<=[.!?…])\s+/u);
  return phrases[phrases.length - 1] ?? '';
}

function estAnnonceDEcoute(contexte) {
  const proche = contexte.slice(-CONTEXTE_D_ECOUTE);
  const annonce = ANNONCE_D_ECOUTE.test(proche)
    || (ECOUTE_SUIVIE_D_UNE_VIRGULE.test(proche) && ANNONCE_D_UN_TEXTE.test(proche));
  return annonce && !demandeDeRepeter(contexte);
}

/** Le contexte proche (160 derniers caractères, après la dernière annonce fixe du back) demande-t-il de répéter ? */
function demandeDeRepeter(contexte) {
  const proche = contexte.slice(-CONTEXTE_D_ECOUTE);
  const fixes = [...proche.matchAll(ANNONCE_FIXE)];
  const consigne = fixes.length ? proche.slice(fixes[fixes.length - 1].index) : proche;
  return MODELE_A_REPETER.test(consigne.replace(REDITE_DU_PROFESSEUR, ' '));
}

const pourComparer = (t) => t.replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * v4 (lot 8) : le passage à écouter recopié AU TABLEAU dans le même message (« [ARDOISE]Esta mañana, mi hermana se
 * levantó…[/ARDOISE] … [ES]Esta mañana, mi hermana se levantó…[/ES] ») soufflerait la compréhension orale : cette
 * ardoise-là ne s'affiche pas. Seulement une ardoise d'au moins 20 caractères contenue dans un passage à écouter.
 */
function ardoiseQuiSouffleLEcoute(contenu, ecoutes) {
  const ardoise = pourComparer(contenu);
  return ardoise.length >= 20 && ecoutes.includes(ardoise);
}

/**
 * QUAND C'EST À L'ÉLÈVE DE LE DIRE, LA BALISE SE TAIT — remonté par un parent
 * le 26/10/2026 : « Comment dit-on la lettre [EN]A[/EN] en anglais ? » — et la
 * voix prononçait « A » à l'anglaise, soufflant la réponse. La consigne le dit
 * au professeur ; ce filet le garantit quand il l'oublie.
 *
 * Pour chaque passage balisé, on regarde LA PHRASE qui le contient : si elle se
 * termine par un point d'interrogation et demande « comment » quelque chose se
 * dit, se prononce, s'épelle ou s'écrit, les balises tombent et le contenu
 * reste — affiché, et lu en français. Une relecture (« répète après moi »), une
 * écoute ou une question de sens (« que veut dire … ? ») ne sont pas touchées.
 */
const DEMANDE_DE_DIRE = /\bcomment\b[\s\S]{0,80}?\b(dit|dis|dis-tu|dirais|dire|prononce|prononces|prononcer|épelle|épelles|épeler|epelle|s[’']écrit|écrit)\b|\b(dit|dis|dis-tu|prononce|prononces|épelle|épelles)\b[\s\S]{0,40}?\bcomment\b/i;
const FIN_DE_PHRASE = /[.!?…\n]/;

export function neutraliserBalisesDeQuestion(texte) {
  if (!texte) return texte;
  let sortie = texte;

  for (const [ouverture, fermeture] of LANGUES_ECOUTE) {
    let depuis = 0;

    for (;;) {
      const debut = sortie.indexOf(ouverture, depuis);
      if (debut === -1) break;
      const fin = sortie.indexOf(fermeture, debut + ouverture.length);
      if (fin === -1) break;

      // La phrase : du dernier point avant la balise au premier après elle.
      let avant = debut;
      while (avant > 0 && !FIN_DE_PHRASE.test(sortie[avant - 1])) avant -= 1;
      let apres = fin + fermeture.length;
      while (apres < sortie.length && !FIN_DE_PHRASE.test(sortie[apres])) apres += 1;

      const phrase = sortie.slice(avant, debut) + sortie.slice(fin + fermeture.length, apres);
      const question = sortie[apres] === '?' && DEMANDE_DE_DIRE.test(phrase);

      if (question) {
        sortie = sortie.slice(0, debut)
          + sortie.slice(debut + ouverture.length, fin)
          + sortie.slice(fin + fermeture.length);
        depuis = fin - ouverture.length;
      } else {
        depuis = fin + fermeture.length;
      }
    }
  }

  return sortie;
}

// #110 : un passage à écouter disparaît (même encore ouvert, pendant le flux) ; tout autre passage
// garde son texte et perd seulement ses balises. Voir `estPassageAEcouter`.
function retirerEcouteLangue(texte) {
  const neutre = neutraliserBalisesDeQuestion(texte);
  const passages = passagesDeLangue(neutre);
  let sortie = '';
  let curseur = 0;

  for (const p of passages) {
    if (p.debut < curseur) continue;
    sortie += neutre.slice(curseur, p.debut);
    if (!estPassageAEcouter(neutre, p, passages)) sortie += neutre.slice(p.debutContenu, p.finContenu);
    curseur = p.fin;
  }
  sortie += neutre.slice(curseur);

  // Une balise orpheline (fermeture sans ouverture, ou balise prise dans une autre) ne s'affiche pas.
  return LANGUES_ECOUTE.reduce(
    (texteCourant, [ouverture, fermeture]) => texteCourant.split(fermeture).join('').split(ouverture).join(''),
    sortie,
  );
}

function retirerDictees(texte) {
  let sortie = '';
  let reste = texte;

  while (reste.length > 0) {
    const { index: debut, longueur } = prochaineDictee(reste);

    if (debut === -1) {
      sortie += reste;
      break;
    }

    sortie += reste.slice(0, debut);

    const apres = reste.slice(debut + longueur);
    const fin = apres.indexOf(DICTEE_FERMETURE);

    // Encore ouverte : tout ce qui suit est du texte dicté, on s'arrête là.
    if (fin === -1) break;

    reste = apres.slice(fin + DICTEE_FERMETURE.length);
  }

  // LE TROU QUE LAISSE UNE DICTÉE RETIRÉE.
  //
  // Le bloc est entouré de sauts de ligne qui, eux, restent : la bulle
  // affichait une phrase, un grand blanc de plusieurs lignes, puis la suite.
  // On ne garde qu'une séparation de paragraphe.
  return sortie.replace(/\n\s*\n\s*\n+/g, '\n\n');
}

/**
 * Le bloc d'évaluation est un canal de données, pas du discours : il porte la
 * note et la remarque vers la fiche de l'élève. Le professeur a déjà TOUT dit
 * à l'oral juste avant — le bloc n'est donc ni prononcé ni affiché.
 *
 * Retiré dès l'ouverture de la balise, sans attendre la fermeture : pendant le
 * flux, « [EVALUATION]\nnotion: ... » s'afficherait sinon caractère par
 * caractère sous les yeux de l'enfant avant de disparaître.
 */
const EVAL_OUVERTURE = '[EVALUATION]';
const EVAL_FERMETURE = '[/EVALUATION]';

/** Le compte rendu de séance : même nature, autre destination. */
const RAPPORT_OUVERTURE = '[RAPPORT]';
const RAPPORT_FERMETURE = '[/RAPPORT]';

/** La fiche de révision : rangée dans les fiches, jamais déroulée dans le chat. */
const FICHE_OUVERTURE = '[FICHE]';
const FICHE_FERMETURE = '[/FICHE]';

/**
 * Un contrôle scolaire annoncé par l'élève et noté par son professeur : rangé
 * dans le calendrier, jamais lu ni affiché dans le chat — même nature que
 * [FICHE] ou [EVALUATION].
 */
const CONTROLE_PROGRAMME_OUVERTURE = '[CONTROLE_PROGRAMME]';
const CONTROLE_PROGRAMME_FERMETURE = '[/CONTROLE_PROGRAMME]';

/**
 * Le projet d'orientation noté par la conseillère (11/10/2026), avec l'accord
 * de l'élève : rangé pour ses professeurs et sa fiche, jamais lu ni affiché.
 */
const PROJET_OUVERTURE = '[PROJET]';
const PROJET_FERMETURE = '[/PROJET]';

/** Le rapport d'orientation de fin de séance (11/10/2026) : rangé, jamais lu ni affiché. */
const RAPPORT_ORIENTATION_OUVERTURE = '[RAPPORT_ORIENTATION]';
const RAPPORT_ORIENTATION_FERMETURE = '[/RAPPORT_ORIENTATION]';

/** Les notions travaillées pour un contrôle : même nature, autre bloc. */
const CONTROLE_NOTIONS_OUVERTURE = '[CONTROLE_NOTIONS]';
const CONTROLE_NOTIONS_FERMETURE = '[/CONTROLE_NOTIONS]';

/** Le verdict du professeur sur la préparation : l'élève est-il prêt ? */
const CONTROLE_PRET_OUVERTURE = '[CONTROLE_PRET]';
const CONTROLE_PRET_FERMETURE = '[/CONTROLE_PRET]';

/** Le même verdict, pour une épreuve d'examen préparée. */
const EXAMEN_PRET_OUVERTURE = '[EXAMEN_PRET]';
const EXAMEN_PRET_FERMETURE = '[/EXAMEN_PRET]';

/**
 * La correction d'une évaluation remise au cours suivant vient d'avoir lieu —
 * ou l'élève n'a pas voulu la faire. Un simple numéro entre deux balises, qui
 * ne doit ni s'afficher ni se prononcer : « quatorze » lu à voix haute au
 * milieu d'une phrase du professeur ne voudrait rien dire pour l'enfant.
 */
const EVALUATION_CORRIGEE_OUVERTURE = '[EVALUATION_CORRIGEE]';
const EVALUATION_CORRIGEE_FERMETURE = '[/EVALUATION_CORRIGEE]';

/** Ce que le contrôle a donné, une fois passé : la note, le ressenti, les erreurs. */
const CONTROLE_RESULTAT_OUVERTURE = '[CONTROLE_RESULTAT]';
const CONTROLE_RESULTAT_FERMETURE = '[/CONTROLE_RESULTAT]';

/**
 * Le professeur propose de regarder la copie d'un contrôle passé : l'écran
 * affiche la question et les boutons d'envoi. Voir `copieControle.js`.
 */
const COPIE_CONTROLE_OUVERTURE = '[COPIE_CONTROLE]';
const COPIE_CONTROLE_FERMETURE = '[/COPIE_CONTROLE]';

/**
 * Une évaluation reportée au prochain cours, faute de temps.
 *
 * Il manquait à cette liste depuis sa création — relevé par Camara le
 * 13/09/2026, à la première séance qui en a produit un : « [EVALUATION_PREVUE]
 * notion: Utiliser la réciproque de Thalès » affiché tel quel dans la bulle du
 * professeur, et lu à voix haute avec ses crochets. Chaque bloc du prompt doit
 * figurer ici ; c'est le plus facile à oublier, parce que l'oubli ne se voit
 * qu'en séance.
 */
const EVALUATION_PREVUE_OUVERTURE = '[EVALUATION_PREVUE]';
const EVALUATION_PREVUE_FERMETURE = '[/EVALUATION_PREVUE]';

/**
 * La dictée corrigée : même nature que [EVALUATION] — le professeur a déjà
 * tout dit à l'oral, le bloc sert seulement à archiver la copie dans « Mes
 * dictées ». Ni prononcé ni affiché.
 */
const DICTEE_CORRIGEE_OUVERTURE = '[DICTEE_CORRIGEE]';
const DICTEE_CORRIGEE_FERMETURE = '[/DICTEE_CORRIGEE]';

/**
 * La compréhension orale archivée : même nature que [DICTEE_CORRIGEE] — le
 * professeur a déjà tout dit à l'oral, le bloc sert seulement à archiver
 * l'échange dans « Mes compréhensions orales ». Ni prononcé ni affiché.
 */
const COMPREHENSION_ORALE_OUVERTURE = '[COMPREHENSION_ORALE]';
const COMPREHENSION_ORALE_FERMETURE = '[/COMPREHENSION_ORALE]';

/**
 * L'ARCHIVE D'UNE CONVERSATION D'EXPRESSION ORALE.
 *
 * OUBLIÉE DE CETTE LISTE À LA LIVRAISON, et Camara l'a vu en séance le
 * 18/09/2026 : « je suis rentré en cours et j'ai vu ce gros bloc là ». Le
 * bloc entier — titre, langue, chaque réplique, la remarque — s'affichait
 * dans la bulle du professeur ET se faisait prononcer à voix haute. Un
 * enfant de dix ans a entendu « titre deux points commander au restaurant ».
 *
 * LA LEÇON : un bloc technique n'est pas masqué parce qu'on a écrit dans la
 * consigne qu'il ne doit pas l'être. Il est masqué parce qu'il est DANS
 * cette liste.
 */
const EXPRESSION_ORALE_OUVERTURE = '[EXPRESSION_ORALE]';
const EXPRESSION_ORALE_FERMETURE = '[/EXPRESSION_ORALE]';

/**
 * Le bloc d'archivage d'un TEXTE ÉCRIT : sa consigne, la copie de l'élève
 * fautes comprises, et chaque reprise du professeur.
 *
 * AJOUTÉ ICI AVANT D'EXISTER AILLEURS, et c'est délibéré. Le bloc précédent
 * de cette même famille a été livré sans y figurer : il s'est affiché en
 * entier dans la bulle du professeur et s'est fait PRONONCER. Celui-ci est
 * plus gros encore — une rédaction entière suivie de sa correction.
 */
const EXPRESSION_ECRITE_OUVERTURE = '[EXPRESSION_ECRITE]';
const EXPRESSION_ECRITE_FERMETURE = '[/EXPRESSION_ECRITE]';

/**
 * Les deux marqueurs isolés de l'expression orale : celui qui ouvre la
 * conversation, et celui qui demande à l’élève sur quoi il compose son
 * évaluation.
 *
 * ILS ÉTAIENT RETIRÉS À L'AFFICHAGE, PAS À LA VOIX. Chacun avait son propre
 * nettoyage dans `Chat.js`, qui ne sert que la bulle — la synthèse vocale,
 * elle, passe par ici. Le professeur les prononçait donc.
 */
const CONVERSATION = '[CONVERSATION]';
const SUPPORT_EVALUATION = '[SUPPORT_EVALUATION]';

/** Le support d'un texte à rédiger : cahier ou clavier. */
const SUPPORT_ECRIT = '[SUPPORT_ECRIT]';
const SUPPORT_SON = '[SUPPORT_SON]';

/** La question « des mots ou des phrases ? » avant une dictée — voir typeDictee.js. */
const TYPE_DICTEE = '[TYPE_DICTEE]';
/** L'exercice de lecture à voix haute (06/11/2026) : voir `lib/lectureAVoixHaute.js`. Ni affiché, ni dit. */
const EXERCICE_LECTURE = '[EXERCICE_LECTURE]';
/** Devant ce que l'enfant a lu au micro (06/11/2026) : pour le professeur seulement. */
const LU_A_VOIX_HAUTE = '[LU_A_VOIX_HAUTE]';
/**
 * LA LECTURE EN IMAGES (07/11/2026) : la carte du choix de l'exercice, et la syllabe ou le mot à lire, que le tableau
 * montre (voir `lib/lectureDImage.js`). Ni affichés, ni dits : surtout pas la cible, l'enfant doit la LIRE.
 */
const CHOIX_EXERCICE_SONS = /\[CHOIX_EXERCICE_SONS(?::[a-z]+)?\]/gi;
const LECTURE_IMAGE = /\[LECTURE_IMAGE:[^\]]*\][^[]*\[\/LECTURE_IMAGE\]/gi;

/** Marqueur posé par le professeur au moment où le contrôle commence. */
export const EVAL_DEBUT = '[DEBUT_EVALUATION]';

/**
 * CHANGER DE VITESSE EN COURS D'EXERCICE — voulu par Camara le 16/09/2026.
 *
 * « Un élève peut choisir une vitesse et se rendre compte qu'elle n'est pas
 * adaptée » : il doit pouvoir en changer à tout moment, autant de fois qu'il
 * veut, et réentendre le même passage au nouveau débit.
 *
 * DEUX FORMES, PARCE QUE DEUX DEMANDES DIFFÉRENTES :
 *
 *   [VITESSE]            « change la vitesse » — la fenêtre des quatre
 *                        boutons se rouvre, l'élève choisit.
 *   [VITESSE:lent]       « plus lent », « plus vite » — le professeur connaît
 *                        le débit en cours (le marqueur le lui donne à chaque
 *                        tour) et pose lui-même le cran voisin. Pas de
 *                        fenêtre : l'élève a déjà dit ce qu'il voulait.
 *
 * Aux bornes, il n'y a PAS de balise : le professeur répond simplement qu'il
 * lit déjà au plus lent — ou au plus rapide — et rien ne change.
 *
 * Ni affichée ni prononcée, comme les autres marqueurs.
 */
export const VITESSE_CHOIX = '[VITESSE]';

/** `[VITESSE:tres_lent]` et ses trois sœurs, dans le texte du professeur. */
const VITESSE_CIBLE = /\[VITESSE:([a-z_]+)\]/gi;

/**
 * Le professeur demande-t-il de ROUVRIR la fenêtre des quatre vitesses ?
 *
 * La forme nue seulement : `[VITESSE:lent]` dit une cible, pas une question à
 * reposer.
 */
export function demandeChoixVitesse(texte) {
  if (!texte) return false;

  return texte.replace(VITESSE_CIBLE, '').includes(VITESSE_CHOIX);
}

/**
 * La vitesse que le professeur vient de poser lui-même, ou null.
 *
 * La DERNIÈRE l'emporte : un message qui en porterait deux — cela arrive quand
 * un modèle se reprend — doit laisser l'élève sur celle qu'il a annoncée en
 * dernier, c'est-à-dire celle qu'il s'apprête à employer.
 */
export function vitesseDemandee(texte) {
  if (!texte) return null;

  const trouvees = [...texte.matchAll(VITESSE_CIBLE)];
  return trouvees.length > 0 ? trouvees[trouvees.length - 1][1].toLowerCase() : null;
}

/**
 * LE JEU QUE LE PROFESSEUR PROPOSE — Camara, le 23/09/2026 : à la fin du
 * cours, le professeur peut renvoyer l'élève vers un jeu qui travaille la
 * notion du jour, ou une notion fragile d'une classe d'avant.
 *
 * `[JEU]CE1/course-des-tables[/JEU]` : la classe fait partie de l'identifiant,
 * parce que le jeu s'ouvre À CETTE classe — un CM2 renvoyé vers un jeu de CE1
 * doit le retrouver tel qu'il était au CE1. Une paire de balises majuscules,
 * comme [FICHE] : c'est la forme que le serveur archive.
 *
 * Ni lue ni affichée : c'est la carte, dessinée sous la bulle, qui la
 * remplace. Le serveur a déjà vérifié que le jeu faisait partie de ce qu'on
 * avait le droit de proposer ; le front revérifie qu'il existe et que la
 * classe est ouverte avant de dessiner quoi que ce soit.
 */
const JEU_PROPOSE = /\[JEU\]\s*([A-Za-z0-9_]+)\/([a-z0-9-]+)\s*\[\/JEU\]/gi;

/**
 * LA CORRECTION D'UNE COPIE, ERREUR PAR ERREUR — Camara, le 26/09/2026.
 * « [ERREUR 2/4] » : le professeur passe à la 2e erreur (sur 4) ; la carte
 * redemande alors « je t'aide / je corrige et t'explique ». « [CORRECTION_
 * TERMINEE] » : il n'y en a plus. Ni à lire ni à dire — la carte les porte.
 * Voir `copieControle.js`.
 */
export const ERREUR_CORRECTION = /\[ERREUR\s+(\d+)(?:\s*\/\s*(\d+))?\]/gi;
export const CORRECTION_TERMINEE = '[CORRECTION_TERMINEE]';

/**
 * `{ classe, cle }` du jeu proposé, ou null. La DERNIÈRE occurrence l'emporte,
 * comme pour la vitesse.
 */
export function jeuPropose(texte) {
  if (!texte) return null;

  const trouvees = [...texte.matchAll(JEU_PROPOSE)];
  if (trouvees.length === 0) return null;

  const [, classe, cle] = trouvees[trouvees.length - 1];
  return { classe: classe.toUpperCase(), cle: cle.toLowerCase() };
}

/**
 * Le contrôle a été abandonné : l'élève a quitté le cours en plein milieu.
 *
 * Posé par le serveur à la sortie, pas par le professeur. Il referme un
 * contrôle qui, sans lui, serait resté ouvert indéfiniment — l'élève revenait
 * le lendemain et reprenait à la question trois.
 *
 * Ce n'est PAS une copie rendue : il n'y a ni note ni copie à afficher. Le
 * contrôle sera reproposé en entier.
 */
export const EVAL_ABANDON = '[EVALUATION_ABANDONNEE]';

/**
 * La dictée a été interrompue avant que la copie n'arrive.
 *
 * Posé par le serveur, comme l'abandon de contrôle : l'élève a quitté le
 * cours — bouton ou onglet fermé — pendant que le professeur dictait ou
 * relisait. La dictée est ANNULÉE : rien n'est archivé, et le professeur le
 * lui dira à son retour.
 */
export const DICTEE_ABANDON = '[DICTEE_ABANDONNEE]';

/** L'abandon d'une dictée est-il déclaré dans ce texte ? */
export function dicteeAbandonnee(texte) {
  return Boolean(texte) && texte.includes(DICTEE_ABANDON);
}

/**
 * L'ÉLÈVE NE VEUT PLUS DE CETTE DICTÉE — voulu par Camara le 11/09/2026 :
 * passée, abandonnée, ou refusée à la reprise, elle est SUPPRIMÉE de partout,
 * pour que le professeur ne la ressorte jamais. Posé par le professeur :
 * `[DICTEE_SUPPRIMEE]derniere[/DICTEE_SUPPRIMEE]`, ou avec le numéro d'une
 * dictée archivée. Le serveur fait la suppression ; l'écran referme la
 * dictée en cours et n'affiche rien du bloc.
 */
/**
 * L'élève ne veut plus de cet exercice d'écoute : la fiche est supprimée de
 * « Mes compréhensions orales », et le filet de fin de séance ne la
 * reconstitue pas. Posé par le professeur, jamais affiché ni prononcé.
 */
const COMPREHENSION_SUPPRIMEE_OUVERTURE = '[COMPREHENSION_SUPPRIMEE]';
const COMPREHENSION_SUPPRIMEE_FERMETURE = '[/COMPREHENSION_SUPPRIMEE]';

const DICTEE_SUPPRIMEE_OUVERTURE = '[DICTEE_SUPPRIMEE]';
const DICTEE_SUPPRIMEE_FERMETURE = '[/DICTEE_SUPPRIMEE]';

export function dicteeSupprimee(texte) {
  return Boolean(texte) && texte.includes(DICTEE_SUPPRIMEE_OUVERTURE);
}

/**
 * UNE DICTÉE ARCHIVÉE, REMISE AU TABLEAU PAR SON NUMÉRO.
 *
 * Voulu par Camara le 11/09/2026 : revenir sur une dictée — même vieille de
 * huit mois — doit la montrer comme dans « Mes dictées », erreurs numérotées.
 * Le professeur ne recopie donc plus rien : il pose
 * `[DICTEE_AU_TABLEAU]42[/DICTEE_AU_TABLEAU]`, et l'écran affiche l'archive
 * elle-même — le texte dicté et la copie D'ORIGINE, jamais une version qu'il
 * aurait corrigée en la recopiant.
 */
const DICTEE_AU_TABLEAU_OUVERTURE = '[DICTEE_AU_TABLEAU]';
const DICTEE_AU_TABLEAU_FERMETURE = '[/DICTEE_AU_TABLEAU]';

/**
 * UNE NOTE DE L'APPLICATION RECOPIÉE PAR LE PROFESSEUR — Camara, le
 * 04/10/2026 : le dépliage d'une dictée remise au tableau, soufflé au
 * professeur dans son historique, est ressorti entier dans sa réponse,
 * affiché et lu à voix haute en anglais. Le serveur ne le lui souffle plus de
 * cette façon et le retire du texte persisté ; ici, c'est le flux en direct
 * qu'on protège.
 *
 * PAR MOTIF, PAS PAR PAIRE DE BORNES : sa fermeture est un simple « ] », et le
 * filet des balises orphelines de `retirerBloc` aurait coupé tout message
 * contenant un crochet. Le motif accepte un bloc encore ouvert (`$`) : en
 * plein flux, rien de ce qui suit l'ouverture ne sort.
 */
const NOTE_APPLICATION = /\[Ajouté par l'application[\s\S]*?(?:\]|$)/gi;

/**
 * Ce que le tableau retient d'un tel geste : un repère, résolu ensuite par
 * l'écran en allant chercher l'archive. Un caractère nul en tête — aucun
 * contenu écrit par le professeur ne peut commencer ainsi.
 */
export const REPERE_DICTEE_ARCHIVEE = '\u0000dictee-archivee:';

/** Le numéro de la dernière dictée remise au tableau dans ce texte, ou null. */
export function dicteeAuTableau(texte) {
  if (!texte) return null;

  let numero = null;
  for (const trouve of texte.matchAll(/\[DICTEE_AU_TABLEAU\]\s*(?:n°\s*)?(\d+)\s*\[\/DICTEE_AU_TABLEAU\]/g)) {
    numero = Number(trouve[1]);
  }

  return numero;
}

/**
 * Marqueur d'adieu : le professeur vient de saluer l'élève et la séance est
 * close. Posé quand l'élève demande à s'arrêter, ou quand il accepte la
 * proposition d'arrêt du professeur.
 */
export const FIN_SEANCE = '[FIN_SEANCE]';

/**
 * LA GOMME DU TABLEAU.
 *
 * POURQUOI ELLE N'EXISTAIT PAS, ET CE QUE ÇA A DONNÉ
 * --------------------------------------------------
 * Le professeur pouvait REMPLACER le contenu du tableau, jamais l'effacer :
 * « extraireArdoises » jette les blocs vides, et le tableau remonte alors au
 * dernier contenu non vide. Un bloc [ARDOISE] vide ne faisait donc rien du
 * tout.
 *
 * Relevé en séance, en fin de cours : l'élève demande « mets à jour le
 * tableau ». Le professeur répond « on efface le tableau pour aujourd'hui »,
 * puis « Effacé, Bilal, ne t'en fais pas ! ». Le tableau affichait toujours
 * l'exercice précédent — « Sa sœur les a (fermer) ce soir. » L'élève a dû le
 * redire deux fois.
 *
 * Ce n'était pas une consigne ignorée : il n'avait aucun moyen de le faire.
 * On le lui donne.
 *
 * UN MARQUEUR PLUTÔT QU'UN BLOC VIDE. Il rejoint la famille de [FIN_SEANCE] :
 * retiré de l'affichage, jamais prononcé, impossible à confondre avec un bloc
 * mal refermé pendant le flux.
 */
export const TABLEAU_EFFACE = '[TABLEAU_EFFACE]';

/** Ce message demande-t-il d'effacer le tableau ? */
export function effaceLeTableau(texte) {
  return (texte ?? '').includes(TABLEAU_EFFACE);
}

/**
 * LA DEMANDE DE DOCUMENT.
 *
 * Posée par le professeur quand il réclame un devoir, un contrôle ou un
 * exercice fait sur le cahier : elle allume le trombone et la caméra pour que
 * l'élève sache où répondre. Même famille que [FIN_SEANCE] et
 * [TABLEAU_EFFACE] — retirée de l'affichage, jamais prononcée.
 */
export const DEMANDE_DOCUMENT = '[DEMANDE_DOCUMENT]';

/**
 * L'ÉNONCÉ SEUL — Camara, le 20/09/2026. Le professeur l'écrit quand l'enfant
 * veut lui envoyer un sujet pour se le faire expliquer : l'écran pose alors
 * la carte à deux boutons. Même famille que les autres : retirée de
 * l'affichage, jamais prononcée. Voir `enonceExercice.js`.
 */
export const ENONCE_EXERCICE = '[ENONCE_EXERCICE]';

/** Le professeur vient-il de demander un document ? */
export function demandeDocument(texte) {
  return (texte ?? '').includes(DEMANDE_DOCUMENT);
}

/** Le professeur a-t-il dit au revoir dans ce texte ? */
export function seanceClose(texte) {
  return Boolean(texte) && texte.includes(FIN_SEANCE);
}

/**
 * Formulations par lesquelles un élève annonce qu'il s'en va.
 *
 * Sert de CORROBORATION, jamais de détection : on ne s'en sert que pour
 * confirmer un adieu que le professeur a déjà décidé d'écrire. Un faux positif
 * laisse donc passer un au revoir qui allait de toute façon être dit ; un faux
 * négatif garde la séance ouverte, et l'élève a le bouton « Quitter le cours »
 * juste au-dessus. L'erreur penche du bon côté : celui du temps qu'il a payé.
 */
const DEPARTS = [
  /\bj ?arrete\b|\bon arrete\b|\barretons\b/,

  // Arrêter ou quitter, avec l'objet nommé.
  //
  // Ces trois lignes manquaient, et leur absence a coûté une séance entière :
  // l'élève avait écrit « je vais m'arrêter ici aujourd'hui et quitter la
  // séance. Je vais arrêter le cours. Non, je veux arrêter le cours. » — quatre
  // fois, en français clair. Aucun motif ne s'y appliquait : ils visaient tous
  // « j'arrête » à l'élidée, jamais « je veux arrêter » ni « quitter le
  // cours ». Le professeur avait bien salué ; la corroboration a refusé, la
  // séance est restée ouverte, et le minuteur lui a fait relancer un exercice
  // au tour suivant.
  /\b(arreter|quitter) (le cours|la seance|la lecon|ici|maintenant)\b/,
  /\bje (quitte|m arrete)\b/,

  // La négation qui suit écarte « je vais arrêter DE me tromper » : le verbe
  // doit porter sur la séance, pas sur une habitude.
  /\bje (veux|vais|voudrais|prefere|souhaite) (bien )?(m ?arreter|arreter|quitter)(?! (de|d )) ?/,
  /\b(au revoir|a bientot|a plus|a demain|a la prochaine|bye|salut|ciao|tchao)\b/,

  // Les souhaits de fin de journée. « Bonne soirée » manquait, et son absence
  // a coûté cher : le professeur avait dit au revoir, le marqueur a été refusé
  // faute de corroboration, et le minuteur a conclu une seconde fois derrière.
  /\bbonne (soiree|journee|nuit|fin de journee)\b|\bbon week ?end\b/,

  // ET LES JOURS — relevé le 11/10/2026 avec la conseillère : « Merci, bon
  // dimanche. » n'était pas lu comme un départ, et la séance restait ouverte
  // après l'au revoir des deux côtés. Les jours, la semaine, les vacances.
  /\bbon (lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|apres midi)\b|\bbonne (semaine|fin de semaine)\b|\bbonnes vacances\b/,

  /\bj ?ai (fini|termine|assez)\b|\bc ?est (fini|bon pour (moi|aujourd ?hui))\b/,
  /\bje (dois )?(y vais|pars|m ?en vais|dois partir|y aller)\b/,
  /\bon (continue|reprend|verra|se voit) (demain|la prochaine fois|plus tard)\b/,
  /\bje suis (fatigue|creve)\b|\bj ?en ai marre\b|\bstop\b/,
  /\bmerci (pour tout|beaucoup)\b/,
];

// Accents retirés, apostrophes ET traits d'union ramenés à l'espace : la
// dictée vocale écrit « j'arrête », le clavier « j arrete », l'apostrophe
// typographique diffère de celle du clavier, et « week-end » s'écrit aussi
// « week end » ou « weekend ». Toutes ces formes doivent se valoir.
function normaliserPourDeparts(texte) {
  return texte
    .normalize('NFD')
    .replace(new RegExp('[\\u0300-\\u036f]', 'g'), '')
    .replace(/['’`-]/g, ' ')
    .toLowerCase();
}

/**
 * L'élève demande-t-il à s'arrêter ?
 *
 * On lit son DERNIER message : c'est celui auquel le professeur répond.
 */
export function demandeArret(texte) {
  if (!texte) return false;

  return DEPARTS.some((motif) => motif.test(normaliserPourDeparts(texte)));
}

/**
 * LE FILET CONTRE LE DOUBLE AU REVOIR.
 *
 * Le professeur dit-il adieu EN TOUTES LETTRES, sans avoir posé [FIN_SEANCE] ?
 * On ne lit que la DERNIÈRE phrase : un adieu mentionné en passant plus tôt
 * dans le message («la dernière fois qu'on s'est dit à bientôt…») ne compte
 * pas, seule la formule de sortie réelle déclenche le filet.
 */
export function sembleDireAuRevoir(texte) {
  if (!texte) return false;

  const phrases = texte.split(/[.!?]+/).map((p) => p.trim()).filter(Boolean);
  const derniere = phrases[phrases.length - 1];
  if (!derniere) return false;

  return DEPARTS.some((motif) => motif.test(normaliserPourDeparts(derniere)));
}

/**
 * Les formules par lesquelles on PREND CONGÉ — et elles seules.
 *
 * Plus étroite que `DEPARTS` : « salut » n'y est pas, parce qu'il dit aussi
 * bonjour. Sans cette exclusion, le « Salut Bilal ! » d'un accueil aurait pu
 * passer pour un départ.
 */
const ADIEUX = /^(au revoir|a bientot|a plus|a demain|a la prochaine|a tres vite|a tout a l ?heure|bye|ciao|tchao|bonne (soiree|journee|nuit|fin de journee|semaine|fin de semaine)|bonnes vacances|bon (week ?end|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|apres midi))\b/;

/**
 * LE PROFESSEUR PREND-IL CONGÉ, EN TOUTES LETTRES ?
 *
 * Relevé par Camara le 11/09/2026 : « OK, à la prochaine », dit l'élève ;
 * « À bientôt Bilal ! On reprendra la fin de la dictée au prochain cours »,
 * répond le professeur — sans poser [FIN_SEANCE]. La séance restait ouverte
 * jusqu'au bout du minuteur, deux personnes qui s'étaient dit au revoir.
 *
 * Plus large que `sembleDireAuRevoir`, qui ne lit que la dernière phrase : ici
 * l'adieu venait EN PREMIER, et la dernière phrase parlait du prochain cours.
 * On regarde donc la première phrase ET la dernière — mais une formule doit
 * OUVRIR la phrase, ou l'une de ses parties : « Parfait, à bientôt ! » compte,
 * « la dernière fois qu'on s'est dit à bientôt, tu avais… » ne compte pas.
 *
 * Ne s'emploie JAMAIS seul — voir la corroboration dans `Chat.js` : il faut
 * aussi que l'élève, juste avant, ait annoncé qu'il partait.
 */
export function prendConge(texte) {
  if (!texte) return false;

  const phrases = retirerMarqueurs(texte)
    .split(/[.!?…]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (phrases.length === 0) return false;

  const ouvreSurUnAdieu = (phrase) => normaliserPourDeparts(phrase)
    .split(/[,;:—–]/)
    .some((partie) => ADIEUX.test(partie.trim()));

  return ouvreSurUnAdieu(phrases[0]) || ouvreSurUnAdieu(phrases[phrases.length - 1]);
}

/**
 * #120 — LA SÉANCE EST-ELLE DÉJÀ CONCLUE DANS CE MESSAGE DU PROFESSEUR ?
 *
 * Relevé par Adam le 30/11/2026, espagnol 3e et 5e : l'élève répond à 80 s de
 * la fin, le professeur fait son bilan ET dit au revoir (« On s'arrête là pour
 * aujourd'hui. … ¡Hasta pronto, Adam! »), sans [FIN_SEANCE] accepté. À zéro,
 * l'annonce « fin » repartait quand même : un appel IA de plus, un second
 * bilan, un second au revoir (« Le temps est écoulé, Adam ! … ¡Hasta pronto! »).
 * Le filet `sembleDireAuRevoir` ne lisait que le français, et une dernière
 * phrase entre balises ([ES]¡Hasta pronto![/ES]) finissait sur « [/ES] ».
 *
 * Vrai si :
 *   - la DERNIÈRE phrase contient une formule d'adieu, dans les langues des
 *     cours (français, espagnol, anglais, allemand, italien) ;
 *   - OU une phrase annonce en toutes lettres la fin de la séance du jour
 *     (« on s'arrête là pour aujourd'hui », « vamos a parar aquí por hoy »,
 *     « le temps est écoulé », « se acabó el tiempo »…).
 * Les balises sont retirées (leur texte gardé), l'ardoise aussi.
 *
 * Ne sert qu'au tout dernier moment (minuteur à zéro, voir Chat.js) : il ne
 * ferme rien en cours de séance.
 */
const ADIEU_MULTILINGUE = new RegExp([
  'au revoir', 'a bientot', 'a la prochaine', 'a tres vite', 'a demain',
  'a la semaine prochaine', 'a plus tard', 'a plus(?= ?[,!.]| *$)',
  'bonne (soiree|journee|fin de journee|fin de seance|semaine|nuit|soiree)', 'bon week ?end',
  'hasta (pronto|luego|la proxima|manana|otra)', 'adios', 'nos vemos', 'chao', 'chau',
  'see you', 'goodbye', 'good bye', 'bye',
  'auf wiedersehen', 'bis (bald|morgen|zum nachsten mal|nachste woche)', 'tschuss',
  'arrivederci', 'a presto', 'ci vediamo', 'ciao', 'tchao',
].map((f) => `\\b${f}\\b`).join('|'));

const FIN_DU_JOUR_ANNONCEE = new RegExp([
  '(on s ?arrete|on va s ?arreter|on en reste|on s ?en tient) la pour aujourd ?hui',
  'c ?est (tout|fini) pour aujourd ?hui',
  'le temps est ecoule',
  '(vamos a|podemos) (parar|dejarlo|terminar) (aqui )?por hoy',
  '(paramos|lo dejamos|terminamos|acabamos) (aqui )?por hoy',
  'se (acabo|termino) el tiempo',
  '(that ?s|that is) (all|it) for today', '(we ?ll|we will|let ?s) stop (here|there) for today', 'time ?s up',
].map((f) => `\\b${f}\\b`).join('|'));

/*
 * #120 v2 (Omar) — une formule d'adieu CITÉE n'est pas un adieu : leçon de
 * salutations (« Répète après moi : [ES]¡Adiós![/ES] »), phrase à écrire, à
 * lire, à traduire, dialogue entre « », expression expliquée (« Time's up est
 * une expression anglaise »), et le minuteur d'un exercice chronométré
 * (« Le temps est écoulé ! La réponse était 56. Suivante : 8 x 7 ? »).
 */
const CONSIGNE_AVANT = /\b(repete[sz]?|repetons|lis|lisez|lit|ecris|ecrivez|traduis|traduisez|dis|dites|prononce[sz]?|comment (dit on|on dit|se dit)|read|repeat|say|write|translate|repite|repetid|lee|leed|escribe|escribid|traduce|traducid|como se dice|puedes decir|sprich|lies|schreib|ripeti|leggi|scrivi)\b/;
// « Ta dernière phrase à traduire. », « Mot à répéter. » (phrase précédente).
const CONSIGNE_A_FAIRE = /\ba (traduire|ecrire|lire|repeter|dire|prononcer)\b|\b(listen|escucha|ecoute|ecoutez)\b/;
const MENTION = /\b(expression|veut dire|veulent dire|signifie|se dit|means|significa|quiere decir|bedeutet|significa)\b/;
const CHRONO = /\b(le temps est ecoule|time ?s up|se (acabo|termino) el tiempo)\b/;
const SUITE_D_EXERCICE = /\b(suivante?|pour cette question|la reponse etait|next (question|one)|for this question|the answer was|siguiente|para esta pregunta|la respuesta era)\b/;
const FIN_PHRASE_120 = /[.!?…\n]/;

function citee(propre, index, avecConsigne) {
  const avant = propre.slice(0, index);

  // Entre guillemets : « … », “ … ” ou "…" encore ouverts.
  const compte = (re) => (avant.match(re) || []).length;
  if (compte(/[«“]/g) > compte(/[»”]/g) || compte(/"/g) % 2 === 1) return true;

  // Dans la même phrase, avant la formule : un « : » (ce qui suit est donné à
  // répéter, à écrire, à lire), une consigne ou une explication de mot.
  let debut = avant.length;
  while (debut > 0 && !FIN_PHRASE_120.test(avant[debut - 1])) debut -= 1;
  const devant = avant.slice(debut);
  if (devant.includes(':')) return true;
  if (avecConsigne && CONSIGNE_AVANT.test(devant)) return true;

  // #120 v3 (Omar) — format réel de l'app : la consigne est écrite, puis le
  // modèle balisé vient sur sa propre ligne ou dans la phrase suivante
  // (« Écoute bien :⏎⏎[ES]¡Hasta luego, Pedro![/ES] », « Répète après moi.
  // [ES]¡Adiós![/ES] »). Le texte non vide juste avant (balises déjà
  // remplacées par des blancs) finit par « : » → cité ; et la garde consigne
  // s'applique aussi à la phrase PRÉCÉDENTE.
  const precedent = avant.slice(0, debut).trimEnd();
  if (precedent.endsWith(':')) return true;
  if (avecConsigne) {
    let debutPrecedente = Math.max(precedent.length - 1, 0);
    while (debutPrecedente > 0 && !FIN_PHRASE_120.test(precedent[debutPrecedente - 1])) {
      debutPrecedente -= 1;
    }
    const phrasePrecedente = precedent.slice(debutPrecedente);
    if (CONSIGNE_AVANT.test(phrasePrecedente) || CONSIGNE_A_FAIRE.test(phrasePrecedente)) return true;
  }

  // La phrase entière parle du mot (« Time's up est une expression anglaise »).
  let fin = index;
  while (fin < propre.length && !FIN_PHRASE_120.test(propre[fin])) fin += 1;
  return MENTION.test(propre.slice(debut, fin));
}

export function clotureDejaDite(texte) {
  if (!texte) return false;

  const propre = normaliserPourDeparts(String(texte)
    .replace(/\[ARDOISE\][\s\S]*?\[\/ARDOISE\]/g, ' ')
    .replace(/\[\/?[A-Z][A-Z_]*(?::[^\]]*)?\]/g, ' '))
    .replace(/[ \t\r]+/g, ' ')
    .trim();

  if (!/[a-z]/.test(propre)) return false;

  // Un message qui finit par une question attend une réponse : ce n'est pas
  // une conclusion (exercice, question sur un mot, calcul suivant).
  if (/\?[\s»”"]*$/.test(propre)) return false;

  const exerciceQuiContinue = SUITE_D_EXERCICE.test(propre);

  const finDuJour = [...propre.matchAll(new RegExp(FIN_DU_JOUR_ANNONCEE.source, 'g'))]
    .some((m) => !citee(propre, m.index, false)
      && !(exerciceQuiContinue && CHRONO.test(m[0])));
  if (finDuJour) return true;

  // L'adieu doit être dans la DERNIÈRE phrase : après lui, plus aucune phrase.
  return [...propre.matchAll(new RegExp(ADIEU_MULTILINGUE.source, 'g'))]
    .some((m) => !/[.!?…\n][^a-z]*[a-z]/.test(propre.slice(m.index + m[0].length))
      && !citee(propre, m.index, true));
}

/**
 * Un contrôle est-il en cours dans ce texte ?
 *
 * Un contrôle commencé et non refermé signifie que l'élève est encore en
 * train de composer : c'est ce qui autorise la séance à dépasser son temps.
 */
export function evaluationOuverte(texte) {
  if (!texte) return false;

  const debut = texte.lastIndexOf(EVAL_DEBUT);
  if (debut === -1) return false;

  // Un abandon referme au même titre qu'une copie rendue. Sans lui, le
  // contrôle restait « en cours » au retour de l'élève, avec tout ce que ça
  // entraîne : le rab accordé au dépassement, le minuteur qui se tait, et le
  // professeur qui reprend à la question trois.
  if (texte.lastIndexOf(EVAL_ABANDON) > debut) return false;

  return texte.lastIndexOf(EVAL_FERMETURE) < debut;
}

/** La copie vient-elle d'être rendue dans ce texte ? */
export function evaluationRendue(texte) {
  return Boolean(texte) && texte.includes(EVAL_FERMETURE);
}

/**
 * L'abandon est-il déclaré dans ce texte ?
 *
 * POURQUOI CE TEST NE PEUT PAS RESTER DANS evaluationOuverte
 * ---------------------------------------------------------
 * Celui-ci ne regarde qu'UN texte, et le serveur enregistre l'abandon dans un
 * message SÉPARÉ — pas dans celui qui avait ouvert le contrôle. Le marqueur
 * n'était donc jamais dans le texte où on le cherchait : le message d'abandon
 * n'ouvre rien, ne ferme rien, et se faisait ignorer ; on remontait alors
 * jusqu'à l'ouverture, restée béante, et le contrôle passait pour toujours en
 * cours. L'élève voyait l'indicateur « Contrôle » alors que le professeur
 * venait de lui dire qu'on le garderait pour la prochaine fois.
 *
 * Le serveur, lui, parcourait bien l'historique message par message
 * (LecteurEvaluation.EstOuvert). Les deux côtés se contredisaient.
 */
export function evaluationAbandonnee(texte) {
  return Boolean(texte) && texte.includes(EVAL_ABANDON);
}

/**
 * Retire tout ce qui est destiné à l'application et non à l'élève : le bloc
 * d'évaluation, le marqueur d'ouverture de contrôle et celui de fin de séance.
 */
/** Retire un bloc délimité, en s'arrêtant net s'il est encore ouvert. */
function retirerBloc(texte, ouverture, fermeture) {
  let sortie = '';
  let reste = texte;

  for (;;) {
    const debut = reste.indexOf(ouverture);

    if (debut === -1) {
      // Filet de sécurité : une balise FERMANTE sans son ouverture.
      //
      // Ça ne devrait jamais arriver, et pourtant c'est arrivé — deux flux
      // écrivant dans le même tampon avaient effacé le début d'un message,
      // balise ouvrante comprise. Faute d'ouverture, rien n'était masqué : le
      // compte rendu de séance destiné à la base s'est affiché en clair sous
      // les yeux de l'élève, `[/RAPPORT]` et notes comprises.
      //
      // La cause est corrigée ailleurs — un seul flux à la fois, voir
      // chatSaga.js. Ce garde-fou reste, parce que le prix d'une erreur n'est
      // pas symétrique : perdre une phrase du professeur est un désagrément,
      // montrer à un enfant la note qu'on vient de lui mettre en est un autre.
      //
      // On ne coupe QUE devant la balise orpheline : ce qui a déjà été validé
      // par des blocs bien formés plus haut n'est pas remis en cause.
      const orpheline = reste.indexOf(fermeture);

      if (orpheline !== -1) {
        reste = reste.slice(orpheline + fermeture.length);
        continue;
      }

      sortie += reste;
      break;
    }

    sortie += reste.slice(0, debut);

    const apres = reste.slice(debut + ouverture.length);
    const fin = apres.indexOf(fermeture);

    if (fin === -1) break; // bloc encore ouvert : rien de ce qui suit ne sort

    reste = apres.slice(fin + fermeture.length);
  }

  return sortie;
}

/**
 * UNE BALISE DE BILAN MAL ÉCRITE RESTE INVISIBLE — signalement #113 (Adam, 30/11/2026, Lucía) :
 * « [COMPREHENSION_ORAL] … [/COMPREHENSION_ORAL] » (sans le E) s'affichait et était lu, parce que seul le nom exact
 * était masqué. Une balise en capitales inconnue, à une lettre (deux au-delà de 11 lettres) d'UNE seule balise de bilan
 * connue de 8 lettres ou plus, reprend son vrai nom ; elle est alors masquée comme les autres. Un bloc vide
 * « [X][/X] » disparaît. Même règle que le back (BalisesMalEcrites.cs).
 */
const BALISES_DE_BILAN = [
  'EVALUATION', 'RAPPORT', 'FICHE', 'CONTROLE_PROGRAMME', 'PROJET', 'RAPPORT_ORIENTATION', 'CONTROLE_NOTIONS',
  'CONTROLE_PRET', 'EXAMEN_PRET', 'EVALUATION_CORRIGEE', 'CONTROLE_RESULTAT', 'COPIE_CONTROLE',
  'EVALUATION_PREVUE', 'DICTEE_CORRIGEE', 'COMPREHENSION_ORALE', 'EXPRESSION_ORALE', 'EXPRESSION_ECRITE',
  'DICTEE_SUPPRIMEE', 'COMPREHENSION_SUPPRIMEE', 'DICTEE_AU_TABLEAU',
];

function distanceDeBalise(a, b) {
  let precedente = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const courante = [i];
    for (let j = 1; j <= b.length; j += 1) {
      courante[j] = Math.min(courante[j - 1] + 1, precedente[j] + 1,
        precedente[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    precedente = courante;
  }
  return precedente[b.length];
}

export function nomDeBaliseCorrige(nom) {
  if (nom.length < 7 || nom.length > 48 || BALISES_DE_BILAN.includes(nom)) return null;
  let meilleur = null;
  let meilleureDistance = Infinity;
  let ambigu = false;
  for (const connue of BALISES_DE_BILAN) {
    if (connue.length < 8) continue;
    const seuil = connue.length >= 12 ? 2 : 1;
    if (Math.abs(connue.length - nom.length) > seuil) continue;
    const d = distanceDeBalise(nom, connue);
    if (d > seuil) continue;
    if (d < meilleureDistance) {
      meilleur = connue;
      meilleureDistance = d;
      ambigu = false;
    } else if (d === meilleureDistance) {
      ambigu = true;
    }
  }
  return ambigu ? null : meilleur;
}

export function corrigerBalisesMalEcrites(texte) {
  if (!texte || texte.indexOf('[') === -1) return texte ?? '';
  return texte
    .replace(/\[(\/?)([A-Z][A-Z_]{5,47})\]/g, (balise, barre, nom) => {
      const juste = nomDeBaliseCorrige(nom);
      return juste ? `[${barre}${juste}]` : balise;
    })
    .replace(/[ \t]*\[([A-Z][A-Z_]{2,47})\]\s*\[\/\1\][ \t]*(?:\r?\n)?/g, '');
}

function retirerMarqueurs(texte) {
  // #67 v7 : les balises du retrait par bouton (professeur et serveur) ne se voient ni ne s'entendent.
  // #113 : une balise de bilan mal écrite reprend d'abord son vrai nom — voir `corrigerBalisesMalEcrites`.
  const sansMarqueurs = retirerBalisesRetrait(corrigerBalisesMalEcrites(texte ?? ''))
    .split(EVAL_DEBUT).join('')
    .split(EVAL_ABANDON).join('')
    .split(DICTEE_ABANDON).join('')
    .split(FIN_SEANCE).join('')
    .split(TABLEAU_EFFACE).join('')
    .split(DEMANDE_DOCUMENT).join('')
    .split(ENONCE_EXERCICE).join('')
    .split(VITESSE_CHOIX).join('')
    .split(CONVERSATION).join('')
    .split(SUPPORT_EVALUATION).join('')
    .split(SUPPORT_ECRIT).join('')
    .split(SUPPORT_SON).join('')
    .split(TYPE_DICTEE).join('')
    .split(EXERCICE_LECTURE).join('')
    .split(LU_A_VOIX_HAUTE).join('')
    .replace(CHOIX_EXERCICE_SONS, '')
    .replace(LECTURE_IMAGE, '')
    .split(CORRECTION_TERMINEE).join('')
    .replace(ERREUR_CORRECTION, '')
    // La forme à cible porte un paramètre : elle se retire par motif, sinon
    // l'élève lirait « :lent] » au milieu de la phrase et l'entendrait.
    .replace(VITESSE_CIBLE, '')
    // Même raison pour le jeu proposé : « CE1/course-des-tables » n'est ni à
    // lire ni à dire, c'est la carte qui le porte.
    .replace(JEU_PROPOSE, '')
    // La note de l'application, si le professeur l'a recopiée — voir
    // NOTE_APPLICATION : ni affichée, ni dite, même ouverte.
    .replace(NOTE_APPLICATION, '')
    // [A_ECOUTER] (14/11/2026) : la balise tombe, le nombre reste — il est fait pour être ENTENDU. L'écran, lui, l'a
    // déjà remplacé par 🔊 avant d'arriver ici (voir `masquerPourLEcran`, reponseADictee.js).
    .replace(/\[\/?A_ECOUTER\]/gi, '');

  const blocs = [
    [EVAL_OUVERTURE, EVAL_FERMETURE],
    [RAPPORT_OUVERTURE, RAPPORT_FERMETURE],
    [FICHE_OUVERTURE, FICHE_FERMETURE],
    [CONTROLE_PROGRAMME_OUVERTURE, CONTROLE_PROGRAMME_FERMETURE],
    [PROJET_OUVERTURE, PROJET_FERMETURE],
    [RAPPORT_ORIENTATION_OUVERTURE, RAPPORT_ORIENTATION_FERMETURE],
    [CONTROLE_NOTIONS_OUVERTURE, CONTROLE_NOTIONS_FERMETURE],
    [CONTROLE_PRET_OUVERTURE, CONTROLE_PRET_FERMETURE],
    [EXAMEN_PRET_OUVERTURE, EXAMEN_PRET_FERMETURE],
    [EVALUATION_CORRIGEE_OUVERTURE, EVALUATION_CORRIGEE_FERMETURE],
    [CONTROLE_RESULTAT_OUVERTURE, CONTROLE_RESULTAT_FERMETURE],
    [COPIE_CONTROLE_OUVERTURE, COPIE_CONTROLE_FERMETURE],
    [EVALUATION_PREVUE_OUVERTURE, EVALUATION_PREVUE_FERMETURE],
    [DICTEE_CORRIGEE_OUVERTURE, DICTEE_CORRIGEE_FERMETURE],
    [COMPREHENSION_ORALE_OUVERTURE, COMPREHENSION_ORALE_FERMETURE],
    [EXPRESSION_ORALE_OUVERTURE, EXPRESSION_ORALE_FERMETURE],
    [EXPRESSION_ECRITE_OUVERTURE, EXPRESSION_ECRITE_FERMETURE],
    [DICTEE_SUPPRIMEE_OUVERTURE, DICTEE_SUPPRIMEE_FERMETURE],
    [COMPREHENSION_SUPPRIMEE_OUVERTURE, COMPREHENSION_SUPPRIMEE_FERMETURE],
    [DICTEE_AU_TABLEAU_OUVERTURE, DICTEE_AU_TABLEAU_FERMETURE],
    // La balise du jeu proposé, comme un bloc : pendant le flux, « [JEU]CE1/cour »
    // arrive sans sa fermeture, et c'est ce traitement-ci qui le masque en
    // attendant la suite — le motif seul ne reconnaît que la balise entière.
    ['[JEU]', '[/JEU]'],
  ];

  return blocs.reduce(
    (texteCourant, [ouverture, fermeture]) =>
      retirerBloc(texteCourant, ouverture, fermeture),
    sansMarqueurs,
  );
}

/**
 * Découpe le texte en segments pour l'affichage.
 * @returns [{ type: 'texte' | 'ardoise', contenu: string }]
 */
export function decouper(texte) {
  const segments = [];

  // La dictée et l’écoute en langue étudiée sont retirées AVANT tout le
  // reste : ce sont les seules choses du flux qui s’entendent sans jamais
  // se voir.
  // Une figure posée hors du tableau y est rangée (11/11/2026) — voir `envelopperFigures`.
  const prepare = retirerDictees(retirerMarqueurs(envelopperFigures(texte)));
  const ecoutes = pourComparer(extraireEcoutes(neutraliserBalisesDeQuestion(prepare)));
  let reste = retirerEcouteLangue(prepare);

  // UNE BALISE COUPÉE EN DEUX NE S'AFFICHE PAS.
  //
  // Pendant le flux, « [DICT » ou « [ARDO » arrive seul et s'affichait tel
  // quel sous les yeux de l'élève avant de disparaître au fragment suivant.
  // `texteParle` se protégeait déjà de ce cas ; l'affichage, non.
  const balisePartielle = reste.lastIndexOf('[');
  if (balisePartielle !== -1 && !reste.slice(balisePartielle).includes(']')) {
    reste = reste.slice(0, balisePartielle);
  }

  while (reste.length > 0) {
    const debut = reste.indexOf(OUVERTURE);

    if (debut === -1) {
      if (reste.trim()) segments.push({ type: 'texte', contenu: reste });
      break;
    }

    const avant = reste.slice(0, debut);
    if (avant.trim()) segments.push({ type: 'texte', contenu: avant });

    const apres = reste.slice(debut + OUVERTURE.length);
    const fin = apres.indexOf(FERMETURE);

    if (fin === -1) {
      // Ardoise encore ouverte : le flux n'est pas terminé. On affiche ce
      // qu'on a déjà, l'affichage se complètera au fragment suivant.
      if (apres.trim()) segments.push({ type: 'ardoise', contenu: apres });
      break;
    }

    if (!ardoiseQuiSouffleLEcoute(apres.slice(0, fin), ecoutes)) segments.push({ type: 'ardoise', contenu: apres.slice(0, fin) });
    reste = apres.slice(fin + FERMETURE.length);
  }

  return segments;
}

/**
 * Ce message a-t-il quoi que ce soit à montrer à l'élève ?
 *
 * Tout ce qui est destiné à l'application — marqueurs, rapport, fiche — est
 * retiré à l'affichage, et il reste des messages dont il ne subsiste rien.
 * `decouper` renvoie alors une liste vide, mais la bulle qui l'entoure était
 * dessinée quand même.
 */
export function aQuelqueChoseAMontrer(texte) {
  return decouper(texte ?? '').length > 0;
}

/**
 * Retire les sauts de ligne autour d'un contenu d'ardoise, SANS toucher à
 * l'indentation de la première ligne.
 *
 * Un trim() classique mangerait les espaces qui placent le sommet d'une figure
 * géométrique, et décalerait le A d'un triangle par rapport à ses côtés.
 */
export function nettoyerArdoise(contenu) {
  return contenu.replace(/^\n+/, '').replace(/\s+$/, '');
}

/**
 * Tous les contenus d'ardoise d'un texte, dans l'ordre.
 * Sert à alimenter le tableau affiché à côté de la conversation.
 */
export function extraireArdoises(texte) {
  return decouper(texte ?? '')
    .filter((segment) => segment.type === 'ardoise')
    .map((segment) => nettoyerArdoise(segment.contenu))
    .filter(Boolean);
}

/**
 * Ne retourne que ce qui doit être prononcé.
 *
 * Si une ardoise est ouverte mais pas encore refermée, on s'arrête avant :
 * prononcer un contenu d'ardoise partiel donnerait « trois barre oblique
 * quatre plus un barre oblique... » en plein milieu.
 */
/**
 * Le professeur est-il en train d'écrire au tableau ?
 *
 * Vrai quand le flux porte une ardoise ouverte et pas encore refermée. Le
 * temps qu'elle se remplisse, la voix retient tout ce qui suit — c'est voulu,
 * voir `texteParle` — et l'élève n'entend rien. Camara, le 28/09/2026, avec
 * le professeur d'informatique, qui pose des programmes entiers sur
 * l'ardoise : « quinze secondes de silence, puis une minute », l'écran disant
 * « Le professeur parle… ». Il n'en disait rien : il écrivait. L'écran doit
 * le dire.
 */
export function ardoiseOuverte(texte) {
  const complet = envelopperFigures(texte ?? '');
  const dernier = complet.lastIndexOf(OUVERTURE);
  if (dernier === -1) return false;

  return !complet.slice(dernier + OUVERTURE.length).includes(FERMETURE);
}

export function texteParle(texte, { bornes = false } = {}) {
  let sortie = '';

  // Les BALISES de dictée tombent, son CONTENU reste : c'est exactement
  // l'inverse de l'affichage.
  //
  // AVEC `bornes`, elles sont remplacées par deux caractères de contrôle au
  // lieu d'être supprimées. C'EST CE QUI PERMET DE RALENTIR LA DICTÉE SANS
  // RALENTIR LE RESTE DU MESSAGE.
  //
  // Le mode s'appliquait à tout le tour de parole, au motif que la consigne
  // interdit au professeur de mettre autre chose dans un message de dictée.
  // Il en met. Sa phrase d'annonce était donc traitée comme une phrase dictée
  // et recevait sa pause : l'élève attendait vingt secondes AVANT le premier
  // mot, alors que le silence doit tomber ENTRE les phrases.
  //
  // Ces deux bornes voyagent dans le texte prononcé et n'en sortent qu'au
  // moment de la mise en file. Invisibles, jamais prononçables, elles ne
  // coûtent rien au découpage incrémental — qui continue de travailler sur
  // une simple chaîne et ses index.
  // Une figure hors du tableau ne se prononce pas plus qu'une figure dedans — voir `envelopperFigures`.
  let reste = retirerMarqueurs(envelopperFigures(texte ?? ''))
    .split(DICTEE_CLAVIER).join(bornes ? DEBUT_DICTEE : '')
    .split(DICTEE_OUVERTURE).join(bornes ? DEBUT_DICTEE : '')
    .split(DICTEE_FERMETURE).join(bornes ? FIN_DICTEE : '');

  // Une paire de bornes par langue, mais une seule fermeture pour toutes :
  // voir le commentaire sur `LANGUES_ECOUTE`. Une balise qui soufflerait la
  // réponse d'une question tombe d'abord (26/10/2026).
  reste = neutraliserBalisesDeQuestion(reste);
  for (const [ouverture, fermeture, debut] of LANGUES_ECOUTE) {
    reste = reste
      .split(ouverture).join(bornes ? debut : '')
      .split(fermeture).join(bornes ? FIN_ECOUTE : '');
  }

  while (reste.length > 0) {
    const debut = reste.indexOf(OUVERTURE);

    if (debut === -1) {
      sortie += reste;
      break;
    }

    sortie += reste.slice(0, debut);

    const apres = reste.slice(debut + OUVERTURE.length);
    const fin = apres.indexOf(FERMETURE);

    if (fin === -1) break; // ardoise ouverte : on ne va pas plus loin

    reste = apres.slice(fin + FERMETURE.length);
  }

  // Une balise partielle en fin de flux (« [ARDO ») ne doit pas être lue.
  const balisePartielle = sortie.lastIndexOf('[');
  if (balisePartielle !== -1 && !sortie.slice(balisePartielle).includes(']')) {
    sortie = sortie.slice(0, balisePartielle);
  }

  return sortie;
}
