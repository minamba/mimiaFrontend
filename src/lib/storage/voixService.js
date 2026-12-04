/**
 * Synthèse vocale — le professeur parle.
 *
 * L'audio est produit par le serveur (OpenAI), pas par le navigateur. La Web
 * Speech API était gratuite mais sonnait robotique, ce qui détruit la seule
 * chose qui compte ici : croire qu'un vrai professeur est en face. Elle reste
 * en repli quand le serveur n'a pas de clé ou ne répond pas — une voix moche
 * vaut mieux qu'un silence.
 *
 * Le point clé reste le même : on parle PENDANT que l'agent écrit, phrase par
 * phrase. Attendre la fin de la génération ajouterait plusieurs secondes de
 * silence, et un prof qui met cinq secondes à répondre paraît cassé.
 */

import { estATaire, sansPhrasesATaire } from '../lectureAVoixHaute';
import httpClient, { API_BASE_URL, enTeteAuth } from '../api/httpClient';
import {
  DEBUT_DICTEE, FIN_DICTEE, FIN_ECOUTE, LANGUE_PAR_DEBUT_ECOUTE,
} from './ardoise';
import { epelerLesChoix } from './epellation';
import { VITESSE_PAR_DEFAUT, facteurNavigateur } from './vitesseEcoute';
import { avecBillet } from '../affluence/salleDAttente';
import { contientConsigneDeLecture, estConsigneDeLecture } from '../lectureDImage';

/**
 * Toutes les bornes de contrôle que le flux peut porter, réunies en une
 * seule expression régulière — CONSTRUITE, pas recopiée : elle lit
 * directement les caractères déclarés dans `ardoise.js`, une langue de plus
 * là-bas y apparaît ici sans rien changer à ce fichier.
 */
// eslint-disable-next-line no-control-regex
const BORNES_REGEX = new RegExp(
  `([${DEBUT_DICTEE}${FIN_DICTEE}${[...LANGUE_PAR_DEBUT_ECOUTE.keys()].join('')}${FIN_ECOUTE}])`,
);

/**
 * LES DEUX ANNONCES DE DICTÉE, DITES PAR L'APPLICATION.
 *
 * POURQUOI ELLES NE SONT PLUS DEMANDÉES AU PROFESSEUR
 * ---------------------------------------------------
 * Sa consigne les lui réclamait, en toutes lettres, avec l'exemple de la
 * séquence complète et la raison — l'élève au cahier ne regarde pas l'écran,
 * il n'a que la voix. Il ne les a pas dites : dictée du 31 août, API relancée
 * seize minutes plus tôt avec la nouvelle consigne, aucune des deux phrases.
 * C'est la septième règle de dictée ignorée.
 *
 * La leçon est celle du choix cahier/clavier et celle de la photo de copie :
 * UNE GARANTIE D'USAGE NE SE DEMANDE PAS, ELLE S'IMPOSE. L'application SAIT où
 * la dictée commence et où elle finit — les bornes sont dans le texte, c'est
 * elle qui les pose. Elle dit donc ces deux phrases elle-même, dans la voix du
 * professeur, et il n'y a plus rien à espérer de personne.
 *
 * ELLES SONT COURTES PARCE QU'ELLES SE PAIENT. Chacune est un appel de
 * synthèse de plus par dictée. Deux phrases de quatre mots ne pèsent rien ;
 * un paragraphe, si.
 */
const OUVERTURE_DICTEE = 'Je commence. Première phrase.';

const FERMETURE_DICTEE = "Voilà, c'était la dernière phrase.";

/**
 * LES MÊMES ANNONCES POUR UNE DICTÉE DE MOTS — Camara, le 01/11/2026 : « quand
 * je choisis une dictée de mots, le professeur dit "première phrase" alors
 * qu'il devrait dire "premier mot" ». L'écran dit au lecteur le type de la
 * dictée (`dicteeDeMots`), voir `typeDeLaDictee`.
 */
const OUVERTURE_DICTEE_MOTS = 'Je commence. Premier mot.';

const FERMETURE_DICTEE_MOTS = "Voilà, c'était le dernier mot.";

/** « Redis le mot » : l'annonce avant le morceau répété (01/11/2026). */
const REDITE_MOT = 'Je répète le mot.';
const REDITE_PHRASE = 'Je répète la phrase.';

/**
 * LE RAPPEL D'UN « ATTENDS ! » RESTÉ APPUYÉ — Camara, le 01/11/2026. Dit une
 * fois par appui, au bout de trente secondes d'attente.
 */
const RAPPEL_ATTENTE = "Prends ton temps. Quand tu as fini d'écrire, appuie sur C'est bon.";
const RAPPEL_ATTENTE_MS = 30000;

/**
 * LA RELECTURE COMPLÈTE, APRÈS LA DERNIÈRE PHRASE — voulue par Camara le
 * 11/09/2026, comme en classe : une fois tout dicté, le professeur relit le
 * texte d'une traite, au débit normal, et l'élève se relit en même temps pour
 * voir s'il n'a rien oublié.
 *
 * DITE PAR L'APPLICATION, PAS DEMANDÉE AU PROFESSEUR. Même leçon que les deux
 * annonces ci-dessus : elle SAIT ce qui a été dicté — elle vient de le
 * prononcer phrase par phrase —, elle n'a qu'à le redire. Demander au modèle
 * de réécrire son texte, c'était risquer une variante, un oubli, ou une
 * relecture jamais faite.
 *
 * Et la consigne qui suit dépend du support : c'est l'écran qui le connaît.
 */
const ANNONCE_RELECTURE =
  "Maintenant, je te relis toute la dictée, sans m'arrêter. "
  + "Relis-toi en même temps, et vérifie que tu n'as rien oublié.";

const CONSIGNE_APRES_RELECTURE = {
  cahier: "C'est fini. Quand tu es prêt, prends ta page en photo et envoie-la-moi.",
  clavier: "C'est fini. Tu peux encore corriger tes phrases. "
    + 'Quand tu es prêt, clique sur Rendre ma copie.',
};

const CONSIGNE_APRES_RELECTURE_PAR_DEFAUT = "C'est fini. Quand tu es prêt, rends-moi ta copie.";

const navigateurSupporte = typeof window !== 'undefined' && 'speechSynthesis' in window;

/**
 * LE CHIEN DE GARDE DU REPLI NAVIGATEUR — Camara, le 28/09/2026 : « le message
 * de bienvenue apparaît, je n'entends rien, et "Le professeur parle" reste
 * plus d'une minute ». Le moteur du navigateur promet `end`, et il arrive
 * qu'il ne le donne jamais — voix pas encore chargées, onglet en arrière-plan,
 * ou le défaut connu de Chrome où la synthèse reste « en cours » à vide. Sans
 * borne, la boucle attendait pour toujours et l'écran avec elle. On accorde le
 * temps de dire le texte à huit caractères par seconde, plus quatre secondes.
 */
const GARDE_NAVIGATEUR_MS = 4000;
const MS_PAR_CARACTERE_NAVIGATEUR = 125;

/**
 * Au bout de combien de temps un graphe audio encore endormi est déclaré
 * bloqué. Chrome ne REFUSE pas `resume()` sans geste : il le laisse en
 * suspens. Voir `obtenirContexte`.
 */
const BLOCAGE_CONSTATE_MS = 500;


/** Longueur max d'un envoi ; au-delà le serveur tronque. */
const LONGUEUR_MAX = 700;

/**
 * Premier passage envoyé à la synthèse.
 *
 * C'EST LE LEVIER PRINCIPAL DE LA LATENCE. Le temps de génération chez OpenAI
 * est proportionnel à la longueur du passage : à 90 caractères, l'élève voyait
 * défiler deux lignes de texte avant d'entendre le premier mot. Une proposition
 * courte suffit à lancer la voix, et les passages suivants — plus longs, donc
 * mieux intonés — se téléchargent pendant qu'elle joue.
 *
 * Ne pas descendre beaucoup plus bas : sous une vingtaine de caractères, le
 * modèle n'a plus de contexte pour poser une intonation et on retombe sur le
 * phrasé haché qu'on cherchait à corriger.
 */
const PREMIER_GROUPE = 40;

/**
 * Passages suivants. Plus longs : ils se téléchargent pendant que le
 * précédent joue, et le modèle a de quoi construire une vraie intonation
 * plutôt que de recommencer à zéro à chaque phrase.
 */
const GROUPE = 260;

/**
 * Au bout de combien de silence du flux un groupe incomplet part quand même.
 *
 * POURQUOI CE FILET EXISTE
 * ------------------------
 * Un message ordinaire dépasse le premier seuil (40) et n'atteint jamais le
 * second (260) : la fin de la réponse reste donc en attente, et ne partait
 * qu'au `terminer()` de fin de flux. Or ce `terminer()` vient d'un effet React
 * protégé par quatre conditions. Le jour où l'une d'elles ne se réalise pas —
 * c'est arrivé en séance —, le professeur prononce sa première phrase et se
 * tait, pendant que le texte continue de s'écrire à l'écran.
 *
 * Faire dépendre TOUTE la fin d'un message d'un seul déclencheur était le vrai
 * défaut. Le flux, lui, ne ment pas : tant que le modèle écrit, les fragments
 * tombent en rafale. Un silence de cette durée signifie que le message est fini
 * — ou bloqué, et dans les deux cas il faut dire ce qu'on a.
 *
 * 400 ms : au-dessus du battement entre deux fragments, très en dessous de ce
 * qu'un élève perçoit comme une hésitation. Au pire on coupe un groupe entre
 * deux phrases, ce qui s'entend à peine ; c'est toujours mieux que de n'en
 * prononcer aucune.
 */
const SILENCE_GROUPE = 400;

/**
 * LE FILET PATIENTE DEVANT UN GROUPE TROP COURT — même relevé du 28/09/2026.
 *
 * « 1. » (le numéro d'une étape), « Bien. », « i. » : un groupe de moins de
 * GROUPE_MINIMUM caractères que le flux laisse seul pendant 400 ms partait
 * tel quel, et le professeur prononçait « un. », puis se taisait le temps que
 * la suite arrive et soit synthétisée. Quand le modèle écrit par à-coups —
 * c'est le cas dès qu'il pense à du code —, ça faisait une bribe par à-coup.
 *
 * Devant un groupe aussi court, le filet se réarme une fois, quatre fois
 * plus long. Si le silence persiste, c'est bien que le message est fini (ou
 * bloqué), et la bribe part. `terminer()`, lui, n'attend jamais.
 */
const FILET_PATIENT = SILENCE_GROUPE * 4;

/**
 * UN « SALUT MINS ! » NE PART PAS SEUL — Camara, le 04/10/2026 : « dans le
 * bonjour, quand il m'a dit salut Mins, il l'a répété plusieurs fois ».
 *
 * La voix Gemini relit parfois son texte deux fois, et la garde du serveur
 * (`GardeRedite`) ne peut rien sur un texte de moins de cinq mots : il n'y a
 * pas assez de mots pour distinguer une redite d'une fin de phrase. Or le
 * bonjour arrivait seul — le flux marque une pause juste après —, et partait
 * donc sans surveillance. Relevé au journal : 2,9 s de son pour ce texte,
 * contre 1,3 s d'ordinaire.
 *
 * Un groupe de moins de cinq mots attend donc la phrase suivante, avec
 * laquelle il part sous surveillance. Le délai n'est qu'un filet : si rien
 * ne vient, c'est que le message s'arrêtait là, et il se dit quand même.
 */
const MOTS_SURVEILLES = 5;
const FILET_PEU_DE_MOTS = 4000;

/** Les mots que compte la garde du serveur : deux lettres ou chiffres au moins. */
/**
 * LE TEMPS LAISSÉ POUR ÉCRIRE UNE DICTÉE, CLASSE PAR CLASSE — Camara, le
 * 01/11/2026 : « au CP le temps sera le plus long, tu réduis un peu ce temps
 * jusqu'au collège, où les enfants sont censés écrire beaucoup plus vite ».
 *
 * `parSeconde` : caractères écrits à la main par seconde. `plancher` : le
 * silence minimal, en secondes, même sur un mot de deux lettres — c'est lui
 * qui compte dans une dictée de mots, où chaque morceau est court.
 *
 * Mesures de repère, audio retiré : « deux. » laisse 11 s au CP (4 s avant),
 * 6 s au CE1, 5 s du CE2 au CM2, 3 s de la 6e à la 3e — paliers fixés par
 * Camara le 01/11/2026. Un mot plus long au CP (« quatre. ») en reçoit un peu
 * plus, au rythme d'un caractère toutes les deux secondes. Le lycée garde 2 s :
 * on n'y fait que des dictées de phrases, où c'est la longueur qui compte.
 */
const RYTHMES_PAR_CLASSE = [
  { classe: /^CP$/i, parSeconde: 0.5, plancher: 11 },
  { classe: /^CE1$/i, parSeconde: 0.7, plancher: 5 },
  { classe: /^CE2$/i, parSeconde: 0.9, plancher: 5 },
  { classe: /^CM1$/i, parSeconde: 1.1, plancher: 5 },
  { classe: /^CM2$/i, parSeconde: 1.3, plancher: 5 },
  { classe: /^6e\b/i, parSeconde: 1.7, plancher: 3 },
  { classe: /^5e\b/i, parSeconde: 2.0, plancher: 3 },
  { classe: /^[34]e\b/i, parSeconde: 2.4, plancher: 3 },
  { classe: /^(seconde|premi[eè]re|terminale)/i, parSeconde: 3.0, plancher: 2 },
];

/** Le rythme d'écriture d'une classe ; à défaut, celui de l'âge. */
export function rythmeDEcriture(niveau, age) {
  const libelle = typeof niveau === 'string' ? niveau.trim() : '';
  const trouve = RYTHMES_PAR_CLASSE.find((r) => r.classe.test(libelle));
  if (trouve) return { parSeconde: trouve.parSeconde, plancher: trouve.plancher };

  // LE REPLI PAR L'ÂGE, sur les mêmes valeurs que les classes qu'il recouvre.
  if (age <= 6) return { parSeconde: 0.5, plancher: 11 };
  if (age <= 7) return { parSeconde: 0.7, plancher: 5 };
  if (age <= 8) return { parSeconde: 0.9, plancher: 5 };
  if (age <= 10) return { parSeconde: 1.2, plancher: 5 };
  if (age <= 11) return { parSeconde: 1.7, plancher: 3 };
  if (age <= 15) return { parSeconde: 2.4, plancher: 3 };
  return { parSeconde: 3.0, plancher: 2 };
}

export function nombreDeMots(texte) {
  return (texte ?? '')
    .split(/\s+/)
    .filter((mot) => mot.replace(/[^\p{L}\p{N}]/gu, '').length >= 2)
    .length;
}

/**
 * LA RÉSERVE DE SON EN DESSOUS DE LAQUELLE UN GROUPE PART SANS ATTENDRE.
 *
 * Camara, le 28/09/2026 : « pas de coupures ni de saccades dans la façon de
 * parler des professeurs ». Le trou venait d'ici : la première phrase, courte
 * (PREMIER_GROUPE), se dit en deux ou trois secondes ; la suivante n'était
 * envoyée à la synthèse qu'à 260 caractères reçus, plus le temps de synthèse.
 * Quand ça ne tenait pas dans la première phrase, le professeur se taisait au
 * milieu de sa réponse pendant que le texte défilait, puis reprenait.
 *
 * Désormais, dès qu'il reste moins de deux secondes et demie de son programmé
 * et rien d'autre en file, la première phrase complète en attente part, même
 * courte. Deux secondes et demie : le temps que la synthèse rende son premier
 * octet (une demi-seconde à une seconde) plus l'amorce, avec de la marge. Une
 * phrase un peu moins bien intonée s'entend moins qu'un silence.
 */
const RESERVE_SON_S = 2.5;

/** En dessous, on attend quand même : trop court pour poser une intonation. */
const GROUPE_MINIMUM = 20;

/**
 * CE QU'IL RESTE À DIRE, ESTIMÉ D'APRÈS LE TEXTE — Camara, le 28/09/2026, en
 * local : « après "sort en premier", un très long silence, puis tout ce qu'il
 * a dit derrière était saccadé, avec de longs temps de pause ».
 *
 * La réserve de son (RESERVE_SON_S) se mesurait sur ce qui était PROGRAMMÉ
 * dans la carte son. Or la boucle ne programme jamais plus d'un morceau
 * d'avance — quatre dixièmes de seconde, exprès, pour pouvoir couper net.
 * La réserve mesurée était donc toujours « presque vide », et chaque phrase
 * partait seule à la synthèse dès vingt caractères : une requête par phrase,
 * une intonation qui repart de zéro à chaque fois, et surtout une latence
 * à chaque fois — mesurée ce jour-là entre 0,5 et 7 SECONDES pour le même
 * fournisseur, la même voix, la même phrase de trente caractères.
 *
 * On compte maintenant tout ce qui est en route : le son programmé, les
 * morceaux déjà reçus et pas encore programmés, et, pour ce qui n'est pas
 * encore reçu, une estimation d'après la longueur du texte. Douze caractères
 * par seconde : mesuré entre 11 et 14,6 sur cedar et coral.
 */
const CARACTERES_PAR_SECONDE = 12;

/**
 * COMBIEN DE PHRASES SE PRÉPARENT D'AVANCE. Une seule ne suffisait pas : une
 * phrase courte de deux secondes ne couvre pas une synthèse qui met sept
 * secondes à rendre son premier octet. Deux, c'est la longueur d'un groupe
 * (GROUPE) devant soi. Préparer n'est pas programmer : ce qui est en
 * téléchargement se coupe au jeton, sans rien laisser dans la carte son.
 */
const PRECHARGEMENTS_MAX = 2;

/**
 * LA REQUÊTE DOUBLÉE CONTRE LA LATENCE DE QUEUE — Camara, le 28/09/2026, en
 * local : « à un moment donné, une pause plus longue que prévu ; sur tout le
 * reste du cours c'était nickel ».
 *
 * Mesuré le même soir, même voix, même phrase de trente caractères, douze
 * appels : onze premiers octets entre 0,46 et 1,24 s — et UN à 6,99 s. Le
 * fournisseur a une queue de latence, et rien de ce qu'on met en réserve
 * n'absorbe sept secondes sur la première phrase d'un tour.
 *
 * Passé ce délai sans amorce, on relance la MÊME requête à côté, et la
 * première des deux à rendre du son gagne ; l'autre est coupée. Une
 * requête sur douze est doublée, et une synthèse coûte moins d'un centime :
 * c'est le prix d'une pause de sept secondes ramenée à deux.
 */
const DOUBLON_APRES_MS = 1500;

/**
 * Silence complet (aucun octet) au-delà duquel une synthèse est jugée coupée — voir `diffuser` (04/12/2026). Le
 * premier son arrive d'ordinaire en moins d'une seconde et demie (DOUBLON_APRES_MS), et le serveur l'envoie ensuite
 * d'un trait : 8 s de rien, c'est une connexion morte. Un objet modifiable, pour que les tests le raccourcissent.
 * PAS 5 s (délais courts, 04/12/2026) : ce délai vaut aussi EN PLEIN passage, et le serveur s'y tait parfois
 * plusieurs secondes sans être en panne — la garde de redite retient la fin du son le temps de sa transcription
 * (GardeRedite), une vitesse « lent »/« rapide » en langue passe d'abord par le modèle (FaconnerAsync), une annonce
 * fixe neuve tente jusqu'à quatre prises avant d'envoyer un octet. À 5 s, ces phrases saines seraient coupées.
 * Le son coupé ne fige plus rien (la suite part) : 8 s ne retient l'enfant qu'en cas de vraie panne.
 */
export const delaisVoix = { SYNTHESE_MUETTE_MS: 8000 };

/**
 * CE QU'ON RÉ-ACCUMULE AVANT DE REPRENDRE APRÈS UN TROU, en secondes de son.
 *
 * Camara, le 28/09/2026, avec le professeur d'informatique : « il dit une
 * lettre, ça coupe, puis un temps d'attente indéterminé — un mot toutes les
 * minutes, une catastrophe ». Voilà d'où ça venait. L'amorce (AMORCE_OCTETS)
 * ne vaut qu'au DÉMARRAGE d'un passage ; une fois lancé, chaque morceau reçu
 * était programmé à l'instant, quelle que soit sa taille. Quand le flux de
 * synthèse se met à arriver au compte-gouttes, on entend donc des bribes de
 * cinquante millisecondes séparées de silences — des lettres.
 *
 * Après un trou, on retient les morceaux jusqu'à en avoir une seconde, puis on
 * les joue d'un bloc. Le silence total est le même — il vient du réseau ou du
 * fournisseur, pas d'ici — mais ce qui suit est une phrase, pas des lettres.
 */
const REPRISE_S = 1.0;

/**
 * L avance minimale entre le calcul et le démarrage d un son.
 *
 * Le graphe audio ne joue pas à l instant où on le lui demande : il prend en
 * charge, puis démarre. Programmer sur `currentTime` revient à lui donner un
 * son dont le début est déjà passé, et il entre au milieu — la première
 * syllabe saute.
 *
 * Soixante millisecondes sont inaudibles, et couvrent largement l écart. Un
 * tour de parole en compte UNE seule : les morceaux suivants s enchaînent sur
 * `prochaineFin`, qui est déjà dans le futur.
 */
const AVANCE_DEMARRAGE = 0.06;

/**
 * De combien on programme à l'avance, en secondes.
 *
 * Assez pour qu'aucun blanc n'apparaisse si le décodage du passage suivant
 * prend un instant ; assez peu pour qu'une interruption de l'élève ne laisse
 * pas dix secondes de parole déjà engagée dans la carte son.
 */
const AVANCE_PROGRAMMATION = 0.4;

/**
 * Fréquence du PCM renvoyé par le serveur. Fixée par le fournisseur de
 * synthèse ; si elle diffère de celle du graphe audio, le navigateur
 * rééchantillonne à la lecture.
 */
const FREQUENCE_PCM = 24000;

/**
 * Où couper les aigus à la lecture. Voir `obtenirSortie`.
 *
 * Sept kilohertz : la parole tient dessous, les artefacts du modèle de
 * synthèse vivent au-dessus.
 */
const COUPURE_HZ = 7000;

/**
 * De quoi jouer, en octets, avant de lancer le premier morceau d'un passage.
 *
 * LE PRIX DE LA DIFFUSION AU FIL DE L'EAU. En attendant le passage entier, on
 * ne pouvait pas manquer de son ; en le jouant à mesure qu'il arrive, un
 * ralentissement du réseau peut faire arriver un morceau après l'instant où il
 * aurait dû se faire entendre — et là c'est un trou au milieu d'un mot, ce qui
 * s'entend bien plus qu'un démarrage un quart de seconde plus tard.
 *
 * Une avance suffit à couvrir ce risque parce que la synthèse produit le son
 * BIEN PLUS VITE qu'on ne le prononce : une fois le premier morceau posé, les
 * suivants arrivent avec de l'avance et le matelas ne fait que grandir.
 *
 * 12 000 octets = 6 000 échantillons = 0,25 seconde à 24 kHz sur 16 bits.
 */
const AMORCE_OCTETS = 12000;

// ---------------------------------------------------------------- disponibilité
// Interrogé une seule fois par session : la réponse ne change pas en cours de
// route, et un aller-retour avant chaque phrase ajouterait de la latence là où
// elle s'entend le plus.
let serveurDispo = null;
let sondeEnCours = null;

/**
 * UNE SONDE RATÉE NE CONDAMNE PAS LA SÉANCE — Camara, le 28/09/2026 : « j'ai
 * redémarré l'API, je suis rentré en cours d'anglais, le message de bienvenue
 * apparaît mais je n'entends rien ». La sonde avait frappé pendant que l'API
 * redémarrait ; l'échec était gardé pour toute la page, et chaque phrase de la
 * séance partait à la voix du navigateur — sans un mot dans la console.
 * Un échec ne vaut que dix secondes : après, on redemande.
 */
const SONDE_REESSAI_MS = 10000;
let sondeRateeLe = 0;

async function serveurDisponible() {
  if (serveurDispo !== null) return serveurDispo;
  if (sondeRateeLe && Date.now() - sondeRateeLe < SONDE_REESSAI_MS) return false;

  if (!sondeEnCours) {
    sondeEnCours = httpClient
      .get('/voix/disponible')
      .then(({ data }) => {
        serveurDispo = Boolean(data?.disponible);
        sondeRateeLe = 0;
        return serveurDispo;
      })
      .catch(() => {
        sondeRateeLe = Date.now();
        if (process.env.NODE_ENV !== 'production') {
          console.warn('[voix] serveur de voix injoignable : voix du navigateur, nouvel essai dans 10 s.');
        }
        return false;
      })
      .finally(() => {
        sondeEnCours = null;
      });
  }

  return sondeEnCours;
}

// ---------------------------------------------------------------- repli navigateur
/**
 * LA VOIX DE REPLI RESPECTE LE GENRE DU PROFESSEUR — le 03/11/2026, sur un signalement
 * de production : « Adrien a changé de voix, masculine puis féminine ». Le repli sur
 * le navigateur prenait la première voix française « naturelle », presque toujours une
 * voix de femme, quel que soit le professeur. Un passage en échec faisait donc parler
 * Adrien en femme.
 *
 * LA MÊME LISTE QUE LE SERVEUR (`PromptsPedagogiques.ProfesseuresFemmes`).
 */
const PROFESSEURES = new Set([
  'nora', 'marine', 'ines', 'lucia', 'giulia', 'lin', 'elodie', 'jeanne', 'camille', 'maelle',
]);

/** Les voix d'homme françaises des systèmes courants, reconnues à leur nom. */
const VOIX_D_HOMME = /\b(paul|henri|claude|mathieu|thomas|nicolas|r[ée]my|antoine|jean|fabrice|g[ée]rard|yves|daniel|alain|maxime|guillaume|j[ée]r[ôo]me|louis|pierre|eddy|grandpa|reed|rocko)\b/i;

/**
 * La voix du navigateur pour ce professeur. `plusGrave` : un homme sans voix d'homme
 * sur cet appareil — on baisse celle qu'il y a, moins choquant qu'une voix de femme.
 */
export function voixPourProfesseur(voix, avatar) {
  const francaises = (voix ?? []).filter((v) => v.lang?.toLowerCase().startsWith('fr'));
  if (francaises.length === 0) return { voix: null, plusGrave: false };

  const femme = PROFESSEURES.has(String(avatar ?? '').trim().toLowerCase());
  const justes = francaises.filter((v) => VOIX_D_HOMME.test(v.name) !== femme);
  const parmi = justes.length > 0 ? justes : francaises;

  return {
    voix: parmi.find((v) => /natural/i.test(v.name))
      ?? parmi.find((v) => /google/i.test(v.name))
      ?? parmi[0],
    plusGrave: !femme && justes.length === 0,
  };
}

function choisirVoix(avatar) {
  if (!navigateurSupporte) return { voix: null, plusGrave: false };
  return voixPourProfesseur(window.speechSynthesis.getVoices(), avatar);
}

/**
 * Découpe un texte en phrases prononçables.
 * On ne coupe qu'après une ponctuation forte suivie d'un espace : couper au
 * milieu d'un nombre décimal ou d'une abréviation donnerait un débit haché.
 */
/**
 * UN POINT N'EST PAS TOUJOURS UNE FIN DE PHRASE — Camara, le 28/09/2026, avec
 * le professeur d'informatique : « il dit une lettre, ça coupe ». Toutes les
 * coupures relevées étaient chez lui, et lui seul parle de « 0.2 + 0.1 »,
 * de « liste.append(x) », de « version 3.12 ». Le découpage voyait une fin
 * de phrase à chaque point : « 0. », « 2 + 0. », « 1 n'est pas égal à 0. »
 * partaient à la synthèse comme trois phrases — des bribes de deux caractères,
 * chacune un aller-retour, chacune un silence.
 *
 * Une ponctuation termine une phrase si un BLANC la suit. Sans blanc, elle
 * est dans un nombre ou un nom, et la phrase continue.
 *
 * EN FIN DE TAMPON, où rien ne suit encore, on tranche par ce qui précède :
 * après une lettre, c'est une fin (« Regarde ça. » devant une ardoise qui
 * s'ouvre — elle se dit tout de suite) ; après un chiffre, on attend le
 * fragment suivant (« à 0. » est presque toujours le début de « 0.3 »). Le
 * cas manqué — un nombre qui clôt la phrase et le flux marque une pause —
 * n'est pas perdu : le blanc suivant, ou `terminer()`, le libère.
 */
function decouperEnPhrases(texte) {
  const phrases = [];
  const regex = /[^.!?…]+[.!?…]+["'»)\]]*\s*/g;
  let match;
  let dernierIndex = 0;
  let enCours = '';

  while ((match = regex.exec(texte)) !== null) {
    const morceau = match[0];
    enCours += morceau;

    const suivieDUnBlanc = /\s$/.test(morceau);
    const enFinDeTampon = regex.lastIndex === texte.length;
    const avantLaPonctuation = morceau.replace(/[.!?…]+["'»)\]]*\s*$/, '').slice(-1);
    const finDePhrase = suivieDUnBlanc || (enFinDeTampon && !/\d/.test(avantLaPonctuation));

    if (!finDePhrase) continue;

    phrases.push(enCours);
    enCours = '';
    dernierIndex = regex.lastIndex;
  }

  return { phrases, reste: texte.slice(dernierIndex) };
}

/**
 * Met la notation mathématique en français prononçable.
 *
 * LA SYNTHÈSE VOCALE AVALE LES SYMBOLES.
 * -------------------------------------
 * « 10/5 » se dit « dix cinq ». La barre disparaît, et l'élève entend deux
 * nombres sans opération entre eux — ce qui, en cours de mathématiques, est
 * exactement le mot qui portait le sens.
 *
 * POURQUOI ICI ET NON DANS LA CONSIGNE DU PROFESSEUR
 * --------------------------------------------------
 * Il écrit « 10/5 » au tableau, et c'est ce qu'il DOIT écrire : c'est la
 * notation de l'élève, celle de son cahier et de son manuel. Lui demander
 * d'écrire « dix divisé par cinq » abîmerait le tableau pour réparer la voix.
 * On transforme donc au dernier moment, sur le seul texte qui part à la
 * synthèse — l'affichage n'en sait rien.
 *
 * « SUR » ET NON « DIVISÉ PAR ». C'est ce que dit un professeur, et surtout
 * c'est juste dans les deux lectures : « trois sur quatre » vaut pour la
 * fraction comme pour la division. « Divisé par » serait faux sur une
 * fraction.
 *
 * LES DATES SONT ÉPARGNÉES. « 12/03/2026 » deviendrait « douze sur zéro trois
 * sur deux mille vingt-six ». Une barre oblique voisine d'une autre n'est pas
 * une division — c'est le seul indice nécessaire, et il suffit.
 */
/**
 * LES TIRETS SONT MUETS EN COURS DE LANGUE.
 *
 * Relevé par Camara le 11/09/2026 : « "Le lit", exactement - "il courut se
 * cacher sous le lit" » — et le professeur a dit « moins ». La règle qui fait
 * lire « moins » a été écrite pour les équations ; en français, en anglais,
 * en espagnol, un tiret entre deux espaces est une PAUSE, jamais un signe.
 *
 * - une suite de tirets — « ----- », le trou d'une copie — ne se dit pas ;
 * - un tiret en tête de ligne — une liste, un dialogue — ne se dit pas ;
 * - un tiret isolé entre deux mots devient une virgule : la pause qu'il
 *   marquait à l'écrit.
 *
 * Les tirets COLLÉS sont épargnés : « peut-être », « a-t-il », et
 * l'épellation « a-i-t » que pose `epelerLesChoix`, qui ne porte jamais
 * d'espace.
 */
const TIRETS = '\\-‐‑‒–—―−';

function sansTiretsMuets(texte) {
  return texte
    .replace(new RegExp(`[${TIRETS}]{2,}`, 'g'), ' ')
    .replace(new RegExp(`(^|\\n)[ \\t]*[${TIRETS}][ \\t]+`, 'g'), '$1')
    .replace(new RegExp(`\\s[${TIRETS}]\\s`, 'g'), ', ');
}

/** Deux voyelles en capitales qui ne nomment pas un segment. Voir plus bas. */
const MOTS_DE_DEUX_VOYELLES = new Set(['OU', 'AU', 'II']);

export function prononcable(texte, { langue = false } = {}) {
  // L ÉPELLATION DES CHOIX EN PREMIER : elle POSE des tirets, que la règle du
  // bas convertira ensuite en virgules. L inverse laisserait « a-i-t » intact
  // et la question resterait « X ou X ? ».
  return epelerLesChoix(langue ? sansTiretsMuets(texte) : texte)
    .replace(/(\d+)\s*\/\s*(\d+)/g, (tout, a, b, index, chaine) => {
      const avant = chaine[index - 1];
      const apres = chaine[index + tout.length];

      // Encadrée par d'autres barres : c'est une date complète.
      if (avant === '/' || apres === '/') return tout;

      // UN ZÉRO EN TÊTE TRAHIT UNE DATE. « 01/09 » s'écrit ainsi, « 1/9 »
      // jamais — un quotient ne porte pas de zéro de remplissage. C'est un
      // indice de FORME, indépendant de la langue, donc plus sûr qu'un mot
      // déclencheur.
      if (a.length > 1 && a.startsWith('0')) return tout;
      if (b.length > 1 && b.startsWith('0')) return tout;

      return `${a} sur ${b}`;
    })

    // Les autres symboles que la voix laisse tomber. Écrits en toutes lettres
    // ils ne changent rien pour un modèle qui les prononçait déjà bien, et ils
    // sauvent ceux qu'il ignorait.
    // LA MULTIPLICATION, SOUS SES TROIS ÉCRITURES.
    //
    // La règle n'acceptait que des CHIFFRES des deux côtés : « 3 × 4 »
    // passait, « 3 × BC » non. Or en géométrie le second membre est presque
    // toujours une longueur nommée par des lettres.
    //
    // Le défaut ne s'entendait pas sur `gpt-4o-mini-tts`, qui devine
    // l'intention et disait « trois fois BC » de lui-même. `tts-1` lit ce
    // qu'on lui donne et disait « trois BC ». On ne le remarquait donc qu'en
    // basculant sur le secours — et ce qui marchait ne marchait que par la
    // bonne volonté d'un modèle.
    //
    // On l'écrit. Une lecture correcte ne doit pas dépendre de ce qu'un
    // modèle veut bien comprendre.
    .replace(/(\d)\s*[×*]\s*([\dA-Za-zà-öø-ÿ])/g, '$1 fois $2')

    // LA MULTIPLICATION IMPLICITE : « 3BC », « 2AB ».
    //
    // DEUX MAJUSCULES AU MOINS, et c'est la borne qui rend la règle sûre.
    // Une seule attraperait « 3D », « 4K », « 2H » — des mots, pas des
    // produits. Deux majuscules collées à un chiffre ne se rencontrent, en
    // cours, que pour un segment ou un produit : « 3BC », « 2AM ».
    //
    // Les minuscules sont épargnées pour la même raison : « 3e » est un
    // rang, « 2h » une durée, et « 3x » resterait ambigu. Un professeur qui
    // veut le produit écrit alors le symbole, et la règle du dessus s'en
    // charge.
    .replace(/(\d)([A-Z]{2,})\b/g, '$1 fois $2')

    .replace(/(\d)\s*÷\s*(\d)/g, '$1 divisé par $2')

    // LES SIGNES QUE LA SYNTHÈSE AVALE EN SILENCE.
    //
    // « BC = 6,7 » se disait « BC six virgule sept » : le signe le plus
    // important de la phrase disparaissait, et l’élève entendait deux choses
    // côte à côte sans savoir qu’elles étaient égales.
    //
    // ENCADRÉS PAR DES ESPACES, toujours. Un tiret collé appartient à un mot
    // — « peut-être », « rez-de-chaussée » — et le convertir en « moins »
    // abîmerait la phrase pour réparer une équation. Le même raisonnement
    // vaut pour le plus et pour les comparateurs, qu’on croise aussi dans du
    // texte ordinaire.
    .replace(/\s=\s/g, ' égale ')
    .replace(/\s≈\s/g, ' environ égal à ')
    .replace(/\s\+\s/g, ' plus ')

    // Le demi-cadratin et le cadratin ne sont jamais un « moins », dans
    // aucune matière : ce sont des pauses d'incise.
    .replace(/\s[–—]\s/g, ', ')
    .replace(/\s[-−]\s/g, ' moins ')
    .replace(/\s≤\s/g, ' inférieur ou égal à ')
    .replace(/\s≥\s/g, ' supérieur ou égal à ')
    .replace(/\s<\s/g, ' inférieur à ')
    .replace(/\s>\s/g, ' supérieur à ')
    .replace(/(\d)\s*%/g, '$1 pour cent')
    .replace(/(\d)²/g, '$1 au carré')
    .replace(/(\d)³/g, '$1 au cube')

    // DEUX VOYELLES COLLÉES NE SONT PLUS DEUX LETTRES — Camara, le
    // 03/10/2026, en géométrie : « au lieu de dire AE elle a dit AY ».
    //
    // La phrase était « d'abord BA, puis AE », et BA comme BE sont sortis
    // lettre par lettre. Seul AE a basculé : deux voyelles collées forment
    // une graphie française — c'est la ligature « æ », qui se lit « é ».
    // Le nom du segment devenait un son, et l'élève cherchait une longueur
    // qui n'avait pas été nommée.
    //
    // CE N'EST PAS SYSTÉMATIQUE, ET C'EST BIEN LE PROBLÈME. Au banc du
    // 03/10, la même phrase est ressortie correcte quatre fois sur quatre :
    // le modèle y arrive presque toujours, et dérape parfois. C'est la règle
    // de conduite de ce fichier — une lecture juste ne doit pas dépendre de
    // ce qu'un modèle veut bien comprendre — et elle vaut doublement pour la
    // voix de secours, qui lit ce qu'on lui donne.
    //
    // DEUX VOYELLES, PAS DEUX MAJUSCULES. La borne est étroite exprès :
    // épeler toutes les paires de capitales abîmerait le reste du cours —
    // « ET » et « OU » des tables de vérité, « IV » d'un roi, « OK », « TV ».
    // Aucune de ces paires n'est faite de deux voyelles. Les segments à
    // consonne — AB, BC, CD — ne risquaient rien et ne bougent pas.
    //
    // Trois exceptions quand même, où deux voyelles font autre chose qu'un
    // segment : « OU » et « AU », qui sont des mots, et « II », qui est un
    // chiffre romain.
    .replace(/\b([AEIOUY])([AEIOUY])\b/g, (tout, a, b) => (
      MOTS_DE_DEUX_VOYELLES.has(tout) ? tout : `${a} ${b}`
    ))

    // UNE SUITE DE LETTRES ÉPELÉES SE LIT LETTRE PAR LETTRE.
    //
    // Le professeur de langue épelle ce qui distingue deux homophones :
    // « on écrit avait, a-i-t, ou avaient, a-i-e-n-t ? ». Sans séparation,
    // rien ne garantit que la synthèse ne lise pas « aient » comme un mot — et
    // la question redeviendrait « on écrit X ou X ? », c'est-à-dire très
    // exactement le défaut qu'on cherche à corriger.
    //
    // Les virgules forcent une coupure entre chaque lettre.
    //
    // LA CONDITION EST STRICTE : le mot ENTIER doit être fait de lettres
    // seules. « peut-être » et « grand-mère » ont des parties longues, et
    // « a-t-il » se termine par « il » — tous restent intacts.
    //
    // C'est cette dernière borne qui compte le plus. Sans elle, le motif
    // s'arrêtait au milieu : « y a-t-il » devenait « y a, t-il ». Un `\b`
    // n'y suffit pas — un tiret est déjà une frontière de mot.
    //
    // PAS DE `lookbehind` : il n'existe pas sur les Safari d'avant 2023, et
    // son absence ne se manifeste pas par un défaut mais par une erreur de
    // syntaxe qui emporte le module entier — donc toute la voix. Le caractère
    // qui précède est donc capturé et réécrit.
    .replace(
      /(^|[^\wà-öø-ÿ-])([a-zà-öø-ÿ](?:-[a-zà-öø-ÿ])+)(?![-\wà-öø-ÿ])/gi,
      (tout, avant, suite) => avant + suite.split('-').join(', '),
    );
}

/**
 * Un passage qui arrive en morceaux.
 *
 * Le serveur diffuse le PCM au fil de l'eau — il lit la réponse d'OpenAI par
 * blocs de quatre kilo-octets et vidange après chacun. Le navigateur, lui,
 * réclamait la réponse ENTIÈRE avant d'en faire quoi que ce soit : tout ce
 * travail de diffusion était réassemblé en silence, et la première syllabe
 * n'arrivait qu'une fois le passage intégralement généré.
 *
 * Cet objet est le point de rendez-vous entre les deux vitesses. D'un côté le
 * téléchargement pousse les morceaux dès qu'ils tombent, aussi vite que le
 * réseau les livre ; de l'autre la lecture les tire à son rythme, en ne
 * programmant jamais plus d'une longueur d'avance — sans quoi une interruption
 * de l'élève laisserait derrière elle dix secondes de parole déjà engagée dans
 * la carte son.
 */
class PassageDiffuse {
  constructor(controleur) {
    this.controleur = controleur;
    this.morceaux = [];
    this.fini = false;
    this.erreur = null;

    // Secondes de son reçues en tout — ce qui reste à jouer se déduit de ce
    // que la boucle a déjà programmé (voir `sonRestant`).
    this.dureeRecue = 0;

    // Un seul consommateur — la boucle de lecture — donc une seule attente
    // à réveiller. Une file de réveils serait du décor.
    this.reveil = null;
  }

  /**
   * Coupe le téléchargement et débloque qui attendait.
   *
   * Sans ça, une boucle suspendue sur un morceau qui n'arrive jamais — réseau
   * coupé au milieu d'un passage — resterait suspendue pour toujours. Le jeton
   * suffit à l'empêcher de PARLER, il ne suffit pas à la faire SORTIR : elle
   * ne revérifie le jeton qu'au retour de l'attente.
   */
  interrompre() {
    try { this.controleur?.abort(); } catch { /* déjà refermé */ }
    this.clore();
  }

  pousser(tampon) {
    this.morceaux.push(tampon);
    this.dureeRecue += tampon.duration;
    this.reveiller();
  }

  clore(erreur = null) {
    this.fini = true;
    this.erreur = erreur;
    this.reveiller();
  }

  reveiller() {
    const reveil = this.reveil;
    this.reveil = null;
    reveil?.();
  }

  /** Vrai si le passage s'est terminé sans avoir jamais produit de son. */
  muet() {
    return this.fini && this.morceaux.length === 0;
  }

  /**
   * Le morceau suivant, ou null quand le passage est dit.
   *
   * On attend plutôt que de rendre null dès que la file est vide : une file
   * vide ne veut pas dire « terminé », elle veut souvent dire « le prochain
   * bloc est en route ».
   */
  async suivant() {
    for (;;) {
      if (this.morceaux.length > 0) return this.morceaux.shift();
      if (this.fini) return null;

      await new Promise((resoudre) => {
        this.reveil = resoudre;
      });
    }
  }
}

/**
 * File d'attente de lecture.
 *
 * Le flux produit du texte bien plus vite que la voix ne le prononce. Chaque
 * phrase est synthétisée puis lue dans l'ordre, et la suivante se télécharge
 * pendant que la précédente joue — sans ce recouvrement, on entendrait un blanc
 * d'une seconde entre chaque phrase.
 */
class Lecteur {
  constructor() {
    // LA LECTURE À VOIX HAUTE (06/11/2026) : les phrases du texte au tableau que l'élève doit LIRE. Une phrase
    // du professeur qui en contient une ne part pas à la voix. Voir `lib/lectureAVoixHaute.js`.
    this.aTaire = [];

    // LA PAUSE DU COURS — voir `mettreEnPause`.
    this.enPause = false;
    this.repriseAttendue = [];

    this.tampon = '';

    // Phrases complètes en attente d'atteindre la taille d'un passage.
    this.groupe = '';
    this.premierGroupe = true;

    // Le filet qui les libère si le flux se tait sans dire qu'il a fini,
    // et s'il a déjà patienté devant un groupe trop court (FILET_PATIENT).
    this.minuteurGroupe = null;
    this.filetAPatiente = false;

    // Le réveil posé à l'instant où la réserve de son passera sous le seuil
    // (voir armerLaReserve) : la réserve ne se regarde pas qu'à l'arrivée
    // d'une phrase.
    this.minuteurReserve = null;

    this.file = [];
    this.actif = false;

    // Les phrases en préparation, dans l'ordre de la file (PRECHARGEMENTS_MAX),
    // et celle qui joue : c'est sur elles que se mesure la réserve de son.
    this.prechargements = [];
    this.enCours = null;
    this.enLecture = false;
    this.audio = null;
    this.avatar = null;
    this.age = 12;

    // Mode dictée : le débit n'est plus celui d'une conversation. Posé par
    // l'appelant à chaque tour, à partir du marqueur du professeur.
    this.dictee = false;

    // ÉCOUTE EN LANGUE ÉTUDIÉE, bascule jumelle de la dictée et pour la même
    // raison : un même message mêle une annonce au registre habituel et un
    // passage à dire dans la langue du cours. Le drapeau suit la PHRASE, pas
    // le tour de parole — sans quoi la consigne de langue s'appliquerait
    // aussi à l'annonce. `null` au repos, sinon le code de la langue en
    // cours ("en", "fr"...).
    this.langue = null;

    // Le cours est-il un cours de LANGUE ? Posé par l'écran. Les tirets y
    // sont muets — voir `sansTiretsMuets` ; ailleurs, « 5 - 3 » reste
    // « cinq moins trois ».
    this.matiereLangue = false;

    // À quelle vitesse lire les passages dans la langue étudiée : l'élève la
    // choisit avant chaque exercice d'écoute — voir `vitesseEcoute.js`. Elle
    // ne touche QUE ces passages ; les explications gardent le débit habituel.
    this.vitesseEcoute = VITESSE_PAR_DEFAUT;

    /**
     * Lecture par le graphe audio plutôt que par des éléments <audio>.
     *
     * Chaque passage était joué par son propre élément, l'un après l'autre :
     * création, décodage et démarrage prenaient de cinquante à deux cents
     * millisecondes ENTRE chaque passage, auxquelles s'ajoutait le silence que
     * tout encodeur MP3 pose en tête et en queue de fichier. Le professeur
     * parlait donc par blocs séparés de micro-blancs qui ne tombaient pas sur
     * la ponctuation — c'est ce qui donnait cet effet mécanique.
     *
     * Ici les passages sont décodés à l'avance et programmés à la
     * milliseconde : le suivant démarre exactement là où le précédent finit.
     */
    this.contexte = null;

    // Le point où tous les morceaux se rejoignent avant la carte son :
    // voir `obtenirSortie`.
    this.sortie = null;
    this.sources = new Set();
    this.prochaineFin = 0;

    // Les passages en cours de téléchargement. Il y en a jusqu'à deux : celui
    // qu'on prononce et celui qu'on précharge. Gardés pour pouvoir les couper
    // net — un téléchargement continué après une interruption coûte de la
    // synthèse facturée pour du son que personne n'entendra.
    this.passages = new Set();

    // Comment débloquer la lecture en cours depuis l'extérieur.
    //
    // `audio.pause()` ne déclenche AUCUN événement de fin : ni `ended`, ni
    // `error`. Sans cette poignée, la promesse de lecture d'un passage
    // interrompu ne se résolvait jamais, la boucle restait suspendue sur son
    // `await`, et `enLecture` gardait la valeur vraie pour le reste de la
    // séance — donc plus une seule phrase prononcée jusqu'au rechargement.
    this.finirLecture = null;

    // Appelé quand la file est épuisée et que le son s'est tu. C'est ce
    // signal qui permet au mode mains libres de rendre la parole à l'élève
    // au bon moment, sans que le micro capte la voix du professeur.
    this.auSilence = null;

    // Le pendant de `auSilence` : le professeur COMMENCE à parler.
    //
    // Sans ce signal, l'écran ne pouvait apprendre la reprise de parole
    // qu'en observant un drapeau interne au fil des rendus — donc trop tard
    // et par intermittence. Or fermer un micro doit se faire AVANT la
    // première syllabe : après, la boucle a déjà commencé.
    this.auDebutDeParole = null;

    // Appelé quand le navigateur refuse de jouer le son faute d'interaction.
    // Sans ce signal, l'échec était avalé : le texte défilait, aucune voix ne
    // sortait, et rien à l'écran n'expliquait pourquoi.
    this.surBlocage = null;

    // Mesure du délai avant la première syllabe.
    this.debutAttente = null;
    this.surDelai = null;

    /**
     * Le passage a été prononcé par la voix du navigateur, faute de mieux.
     *
     * CE SIGNAL VAUT AUTANT QUE LE DÉLAI. Quand la synthèse serveur échoue, le
     * repli sonne robotique — et c'est exactement le reproche qu'on cherche à
     * mesurer. Sans lui, un parent dirait « la voix fait robot », on irait
     * chercher dans le modèle de synthèse, et le vrai coupable serait un
     * serveur qui a flanché deux fois dans la séance.
     */
    this.surRepli = null;

    /**
     * Prévenu quand un passage s'est arrêté en plein milieu — une vraie
     * coupure réseau après que la voix a déjà commencé à parler. Distinct de
     * `surRepli` : ici il y a bien eu du son, il s'est juste interrompu sans
     * prévenir. Sert à dire à l'élève que le professeur a été coupé, plutôt
     * que de le laisser croire que le silence fait partie du cours.
     */
    this.surCoupure = null;

    /** Prévenu quand le son s'est épuisé en plein passage — avec la durée du trou. */
    this.surTrou = null;

    /** Appelé quand une synthèse a dû être doublée (DOUBLON_APRES_MS) : pour le relevé. */
    this.surDoublon = null;

    /**
     * Prévenu quand un silence de dictée s'ouvre et quand il se referme.
     *
     * L'élève entend une phrase puis PLUS RIEN pendant trente secondes. En
     * classe le professeur est là, visible ; ici, un enfant croit que ça a
     * planté et clique ailleurs. L'écran doit dire que le silence est voulu.
     */
    this.surPauseDictee = null;

    /**
     * Les minuteurs de ce signal.
     *
     * PAS `attendreJusqua` : cette méthode n'a qu'UN emplacement
     * d'interruption (`finirLecture`), et l'appeler en parallèle de la boucle
     * lui volerait le sien — l'interruption ne réveillerait plus la lecture.
     */
    this.minuteursPause = [];

    /**
     * L'heure à laquelle le silence de dictée doit se terminer, ou zéro.
     *
     * Sert à savoir qu'une pause est EN COURS — c'est la seule chose que
     * `sauterLaPause` a besoin de connaître.
     */
    this.finPauseDictee = 0;

    /**
     * La pause que doit la DERNIÈRE phrase dictée, en secondes.
     *
     * Elle ne se prend pas tout de suite : l'annonce « c'était la dernière
     * phrase » passe avant, sans quoi l'élève attendrait le silence entier
     * sans savoir que la dictée est finie. Zéro = rien en attente.
     */
    this.pauseDue = 0;

    /**
     * Les phrases de la dictée en cours, telles qu'elles ont été prononcées,
     * avec leur langue. C'est le texte de la relecture complète : on redit
     * exactement ce qu'on a dicté, rien d'autre.
     */
    this.phrasesDictees = [];

    /**
     * Le support choisi par l'élève — `'cahier'`, `'clavier'` ou `null`.
     * Posé par l'écran : il décide de la consigne dite après la relecture.
     */
    this.supportDictee = null;

    /**
     * La dictée en cours est-elle une dictée de MOTS ? Posé par l'écran : il
     * décide de « premier mot » ou « première phrase » (01/11/2026).
     */
    this.dicteeDeMots = false;

    /**
     * CE QUI A ÉTÉ DICTÉ, ET CE QUE L'ÉLÈVE A VALIDÉ AU CLAVIER — 01/11/2026.
     * Voir `attendreLaCopie` : au clavier, le morceau suivant attend que la
     * copie ait rattrapé la voix.
     */
    this.dits = { phrases: 0, mots: 0 };
    this.copie = { lignes: 0, mots: 0 };
    this.attenteCopie = false;

    /** « Attends ! » appuyé par l'élève — voir `suspendreDictee`. */
    this.dicteeSuspendue = false;
    this.minuteurRappel = null;
    this.rappelFait = false;

    /** Le dernier morceau dicté et DIT — celui que « Redis le mot » répète. */
    this.dernierDicte = null;

    /** Ce que l'écran sait de la dictée en cours — voir `signalerDictee`. */
    this.dicteeSignalee = false;
    this.surDicteeEnCours = null;

    /**
     * Prévenu quand la relecture complète commence (`'en_cours'`), quand
     * elle s'achève (`'finie'`) et quand elle est coupée (`'interrompue'`).
     * L'écran s'en sert pour dire ce qui se passe et mettre en avant le
     * geste suivant — jamais pour bloquer : sans voix, il n'y a pas de
     * relecture, et l'élève doit pouvoir rendre sa copie quand même.
     */
    this.surRelectureDictee = null;
    this.relectureEnCours = false;

    /**
     * LE PASSAGE D'ÉCOUTE SE LIT D'UNE TRAITE — Camara, le 04/10/2026 : au
     * casque, un bruit capté par le micro coupait le professeur en pleine
     * compréhension orale, et le texte n'était jamais lu jusqu'au bout.
     *
     * Appelé avec `true` quand la lecture du passage commence, `false` quand
     * son dernier son s'est éteint. L'écran rend alors le micro sourd, puis
     * le rend à l'élève. Une dictée n'est pas concernée : l'élève doit
     * pouvoir y demander de répéter.
     */
    this.surEcoute = null;
    this.ecouteEnCours = false;
    this.minuteurEcoute = null;

    /**
     * LA VOIX COMMENCE LA CONSIGNE DE LECTURE (08/11/2026) : l'écran montre alors l'image suivante, ni avant, ni
     * pendant le bravo qui porte encore sur celle d'avant. Voir `estConsigneDeLecture`.
     */
    this.surConsigneLecture = null;
    this.minuteurConsigne = null;

    // Incrémenté par arreter(). Une boucle dont le jeton a changé se sait
    // périmée et se retire — c'est ce qui garantit qu'un professeur interrompu
    // ne reprend pas la parole trois phrases plus loin.
    this.jeton = 0;
  }

  /** Qui parle, et à qui. Détermine la voix et le débit. */
  configurer({ avatar, age, niveau }) {
    if (avatar) this.avatar = avatar;
    if (age) this.age = age;

    // La classe règle le temps laissé pour écrire une dictée — voir
    // `rythmeDEcriture`.
    if (niveau) this.classe = niveau;
  }

  /**
   * Prépare tout ce qui peut l'être avant d'avoir quelque chose à dire.
   *
   * À l'ouverture d'un cours, le premier passage payait DEUX allers-retours
   * au lieu d'un : la sonde « le serveur a-t-il une clé ? » puis la synthèse
   * elle-même. La sonde ne servant qu'une fois par session, elle tombait
   * toujours au pire moment — celui où l'élève attend la première syllabe.
   *
   * Le graphe audio est ouvert dans la foulée. Sa création coûte peu, mais
   * elle arrivait jusqu'ici au moment de programmer le premier son, en même
   * temps que tout le reste.
   *
   * Appelé pendant que la conversation s'ouvre : ce sont trois requêtes
   * enchaînées côté serveur, du temps mort dont on ne se servait pas.
   */
  prechauffer() {
    serveurDisponible();

    // `silencieux` : à ce stade, un refus de reprise n'est PAS un problème à
    // signaler. La page vient peut-être d'être rechargée directement sur le
    // cours, sans clic préalable — le premier passage retentera, et c'est lui
    // qui alertera si ça bloque vraiment. Sans ce garde-fou, on afficherait
    // « le son est bloqué » avant même que le professeur ait ouvert la bouche.
    this.obtenirContexte({ silencieux: true });
  }

  /**
   * Départ du chronomètre, à l'instant où il y a quelque chose à dire.
   *
   * Distinct de la mise en file : entre les deux, le texte peut attendre
   * qu'un groupe se remplisse ou qu'un profil arrive. C'est justement cette
   * partie-là qui était invisible — la mesure démarrait après, et affichait
   * de bons chiffres pendant que l'élève, lui, comptait jusqu'à dix.
   */
  marquerDebutTour() {
    if (this.debutAttente === null) this.debutAttente = performance.now();
  }

  /**
   * Ajoute du texte au flux.
   *
   * Les phrases sont REGROUPÉES avant d'être envoyées à la synthèse. Une
   * phrase seule est prononcée sans savoir ce qui suit : le modèle repart à
   * chaque fois de la même intonation neutre, redescend en fin de phrase, et
   * l'enchaînement sonne haché — c'est une bonne part de l'effet « robot ».
   * Un paragraphe entier laisse la prosodie se dérouler.
   *
   * Le premier groupe reste court pour que le professeur réponde vite ; les
   * suivants sont plus longs, puisqu'ils jouent pendant qu'on télécharge.
   */
  /**
   * Reçoit un fragment du flux, en respectant les bornes de dictée.
   *
   * LE MODE NE VAUT PLUS POUR TOUT LE TOUR DE PAROLE, MAIS POUR LE SEUL TEXTE
   * DICTÉ.
   *
   * Il valait pour le tour entier, au motif que la consigne interdit au
   * professeur de mettre autre chose dans un message de dictée. Il en met : sa
   * phrase d'annonce était donc traitée comme une phrase dictée et recevait sa
   * pause. L'élève attendait vingt secondes AVANT le premier mot, alors que le
   * silence doit tomber ENTRE les phrases.
   *
   * Le groupe en cours est vidé AVANT chaque bascule : le texte déjà accumulé
   * appartient au mode précédent, et l'emporter dans le suivant lui donnerait
   * le mauvais débit.
   */
  alimenter(fragment) {
    if (!BORNES_REGEX.test(fragment)) {
      this.alimenterMorceau(fragment);
      return;
    }

    // Le découpage GARDE les bornes — d'où le groupe capturant, préparé plus
    // haut dans `BORNES_REGEX` à partir de ce qu'`ardoise.js` déclare.
    for (const morceau of fragment.split(BORNES_REGEX)) {
      if (LANGUE_PAR_DEBUT_ECOUTE.has(morceau)) {
        // Le groupe en cours appartient au registre habituel : on le vide
        // avant de basculer, sinon la phrase d'annonce partirait elle aussi
        // avec la consigne de langue.
        this.viderAvantBorne();
        this.langue = LANGUE_PAR_DEBUT_ECOUTE.get(morceau);
      } else if (morceau === FIN_ECOUTE) {
        this.viderAvantBorne();
        this.langue = null;
      } else if (morceau === DEBUT_DICTEE) {
        this.viderAvantBorne();

        // AVANT de basculer : cette phrase se dit à la voix normale, pas au
        // débit de dictée — et surtout elle ne doit pas recevoir le silence
        // qui suit une phrase dictée.
        this.enfiler(this.dicteeDeMots ? OUVERTURE_DICTEE_MOTS : OUVERTURE_DICTEE);

        // Une dictée neuve — ou redonnée en entier — repart d'un texte vide :
        // la relecture ne doit redire que CE QUI VIENT D'ÊTRE DICTÉ.
        this.phrasesDictees = [];

        // Et le compte de ce qui a été dit, que la copie au clavier doit
        // rattraper avant le morceau suivant — voir `attendreLaCopie`.
        this.dits = { phrases: 0, mots: 0 };
        this.dernierDicte = null;
        this.dictee = true;
      } else if (morceau === FIN_DICTEE) {
        this.viderAvantBorne();

        // LA PAUSE DE LA DERNIÈRE PHRASE EST DIFFÉRÉE, PAS SUPPRIMÉE.
        //
        // Le silence tombe ENTRE les phrases : il donne à l'élève le temps
        // d'écrire celle qu'il vient d'entendre. Après la dernière, ce silence
        // se plaçait AVANT l'annonce de fin — vingt à quarante-cinq secondes
        // pendant lesquelles rien ne distingue une dictée finie d'une dictée
        // en cours.
        //
        // Relevé en séance, sur une dictée au cahier : « j'attendais dans le
        // vide que le professeur continue alors qu'il avait fini de dicter ».
        // L'élève au cahier ne regarde pas l'écran ; il n'a que la voix, et la
        // voix se taisait.
        //
        // On échange donc l'ordre : l'annonce d'abord, la pause ensuite. Elle
        // garde tout son rôle — c'est elle qui affiche « ✍️ Écris… » et qui
        // laisse le temps d'écrire cette dernière phrase — mais elle tombe
        // maintenant APRÈS que l'élève a su que c'était la dernière.
        const derniere = this.file[this.file.length - 1];
        if (derniere?.dictee) derniere.finDeDictee = true;

        this.dictee = false;

        // APRÈS la bascule : elle se dit normalement, et c'est elle qui porte
        // la pause différée de la dernière phrase. L'élève apprend donc que
        // c'est fini, PUIS il a son temps pour écrire.
        this.enfiler(this.dicteeDeMots ? FERMETURE_DICTEE_MOTS : FERMETURE_DICTEE);

        // Puis, APRÈS la pause que porte la fermeture — le temps d'écrire la
        // dernière phrase —, la relecture complète et la consigne de fin.
        this.enfilerRelecture();
      } else if (morceau) {
        this.alimenterMorceau(morceau);
      }
    }
  }

  /**
   * UNE BORNE EST UN FAIT, COMME LA FIN DU FLUX — Camara, le 05/11/2026 : « il
   * me fait pas écouter les syllabes ». « [FR]bi[/FR] » : « bi » n'a pas de
   * point, donc il restait dans le tampon ; la borne de fin ne vidait que le
   * groupe, puis remettait la langue à null, et « bi » partait à la fin du
   * message SANS SA LANGUE. Le serveur ne reconnaissait ni un son de la banque
   * ni un passage à habiller : la voix recevait « bi » nu et improvisait.
   * C'était vrai de TOUS les passages d'écoute sans ponctuation, depuis
   * toujours. Ce qui précède une borne est complet : il part tout de suite,
   * avec la langue encore en vigueur.
   */
  /** Les phrases à ne jamais prononcer pendant l'exercice de lecture (normalisées) ; vide hors de lui. */
  taire(phrases) {
    this.aTaire = Array.isArray(phrases) ? phrases : [];
  }

  viderAvantBorne() {
    this.groupe += sansPhrasesATaire(this.tampon, this.aTaire);
    this.tampon = '';
    this.viderGroupe();
  }

  /**
   * La relecture complète : annonce, texte entier au débit normal, consigne.
   *
   * AU DÉBIT NORMAL, ET C'EST TOUT L'OBJET. Les phrases repartent avec
   * `dictee: false` — ni débit lent, ni silence d'écriture : un professeur
   * qui relit, pas un professeur qui dicte. Elles sont regroupées comme une
   * réponse ordinaire, pour s'enchaîner sans hachure, mais JAMAIS au-delà d'un
   * changement de langue : chaque groupe garde la voix de ses phrases.
   */
  enfilerRelecture() {
    const phrases = this.phrasesDictees;
    this.phrasesDictees = [];
    if (phrases.length === 0) return;

    this.enfiler(ANNONCE_RELECTURE, { langue: null, relecture: 'debut' });

    let groupe = '';
    let langueGroupe = phrases[0].langue;

    const vider = () => {
      if (groupe) this.enfiler(groupe, { langue: langueGroupe });
      groupe = '';
    };

    phrases.forEach(({ texte, langue }) => {
      if (langue !== langueGroupe || (groupe && groupe.length + texte.length > GROUPE)) {
        vider();
        langueGroupe = langue;
      }

      groupe = groupe ? `${groupe} ${texte}` : texte;
    });

    vider();

    this.enfiler(
      CONSIGNE_APRES_RELECTURE[this.supportDictee] ?? CONSIGNE_APRES_RELECTURE_PAR_DEFAUT,
      { langue: null, relecture: 'fin' },
    );
  }

  alimenterMorceau(fragment) {
    this.tampon += fragment;
    const { phrases, reste } = decouperEnPhrases(this.tampon);
    this.tampon = reste;

    phrases.forEach((phrase) => {
      // LA PHRASE À LIRE NE SE SOUFFLE PAS : l'élève la lit au tableau.
      if (estATaire(phrase, this.aTaire)) return;

      // LA CONSIGNE DE LECTURE COMMENCE SON PROPRE PASSAGE (08/11/2026) : c'est son début qui
      // amène l'image suivante. Sauf derrière un bravo de moins de cinq mots, que la garde
      // contre les redites ne surveille pas (MOTS_SURVEILLES) : il part avec elle, l'image aussi.
      if (estConsigneDeLecture(phrase) && nombreDeMots(this.groupe) >= MOTS_SURVEILLES) this.viderGroupe();

      this.groupe += phrase;

      // EN DICTÉE, CHAQUE PHRASE PART SEULE.
      //
      // Le silence qu'on pose ensuite tombe entre les PHRASES ; groupées par
      // 260 caractères, deux ou trois phrases s'enchaînaient d'une traite et
      // l'élève n'avait de pause qu'une fois sur trois — exactement ce qui
      // rendait la dictée inutilisable.
      if (this.dictee) {
        this.viderGroupe();
        return;
      }

      const cible = this.premierGroupe ? PREMIER_GROUPE : GROUPE;
      if (this.groupe.length >= cible || this.sonVaManquer()) this.viderGroupe();
    });

    // Le flux vient de parler : on repousse le filet d'autant.
    this.armerLeFilet();
    this.armerLaReserve();
  }

  /**
   * LA RÉSERVE SE SURVEILLE ENTRE DEUX PHRASES AUSSI.
   *
   * `sonVaManquer` n'est consulté qu'à l'arrivée d'une phrase complète. Quand
   * le modèle écrit moins vite que le professeur ne parle, la réserve passe
   * sous le seuil ENTRE deux phrases, et le groupe en attente n'était
   * envoyé qu'à la suivante — trop tard : la synthèse a besoin de sa seconde
   * d'avance. On pose donc un réveil à l'instant où la réserve atteindra le
   * seuil ; s'il reste alors un groupe assez long, il part.
   */
  armerLaReserve() {
    clearTimeout(this.minuteurReserve);
    this.minuteurReserve = null;

    if (!this.contexte || this.premierGroupe || this.dictee) return;
    if (this.groupe.length < GROUPE_MINIMUM) return;

    const delai = Math.max(0, (this.sonRestant() - RESERVE_SON_S) * 1000);
    this.minuteurReserve = setTimeout(() => {
      this.minuteurReserve = null;
      if (this.sonVaManquer()) this.viderGroupe();
    }, delai);
  }

  /**
   * La voix est-elle sur le point de se taire faute de son programmé ? Voir
   * RESERVE_SON_S. Seulement pendant qu'un passage joue ET que rien n'attend
   * derrière lui : s'il y a un passage en file, il prendra la suite.
   */
  sonVaManquer() {
    if (!this.contexte || this.premierGroupe) return false;
    if (this.groupe.length < GROUPE_MINIMUM) return false;

    return this.sonRestant() < RESERVE_SON_S;
  }

  /**
   * Les secondes de parole qu'il reste avant que la voix ne se taise, tout
   * compris : le son programmé, la phrase qui joue, celles qui se préparent
   * et celles qui attendent en file. Voir CARACTERES_PAR_SECONDE.
   */
  sonRestant() {
    const maintenant = this.contexte?.currentTime ?? 0;
    let reste = Math.max(0, this.prochaineFin - maintenant);

    [this.enCours, ...this.prechargements].forEach((entree) => {
      if (!entree) return;
      const { phrase, passage } = entree;
      const estime = phrase.texte.length / CARACTERES_PAR_SECONDE;
      const recu = passage?.dureeRecue ?? 0;
      const total = passage?.fini ? recu : Math.max(estime, recu);
      reste += Math.max(0, total - (phrase.programmeS ?? 0));
    });

    this.file.slice(this.prechargements.length).forEach((phrase) => {
      reste += phrase.texte.length / CARACTERES_PAR_SECONDE;
    });

    return reste;
  }

  /**
   * Le filet : si plus rien n'arrive, on dit quand même ce qu'on a.
   *
   * Il ne remplace pas `terminer()`, il le double. `terminer()` reste plus
   * rapide — il n'attend pas — et sait vider aussi le tampon de phrase
   * incomplète. Celui-ci n'existe que pour le jour où `terminer()` ne vient
   * pas : sans lui, la fin du message reste en attente pour toujours.
   */
  armerLeFilet() {
    clearTimeout(this.minuteurGroupe);

    this.minuteurGroupe = setTimeout(() => {
      this.minuteurGroupe = null;

      // LE TAMPON NE PART PAS. C'EST TOUTE LA DIFFÉRENCE AVEC `terminer()`.
      //
      // Le tampon contient la phrase EN COURS, coupée là où le flux s'est
      // arrêté — c'est-à-dire n'importe où, y compris au milieu d'un mot.
      // Une première version l'envoyait avec le reste : quand le modèle
      // marquait une pause au milieu de « trouver », la synthèse recevait
      // « trou » comme passage, et le professeur le prononçait tel quel.
      // Plusieurs fois par réponse.
      //
      // Ce filet agit sur une SUPPOSITION — un silence veut dire que c'est
      // fini. `terminer()` agit sur un FAIT — le flux a annoncé sa fin. Seul
      // un fait autorise à prononcer une phrase inachevée ; une supposition
      // n'a le droit de toucher qu'aux phrases complètes.
      //
      // Et devant une phrase trop courte pour être dite seule, il patiente
      // une fois : voir FILET_PATIENT.
      //
      // Trop peu de mots pour être surveillé contre la redite : il attend
      // plus longtemps encore la phrase suivante. Voir MOTS_SURVEILLES.
      const peuDeMots = nombreDeMots(this.groupe) < MOTS_SURVEILLES;
      const court = this.groupe.trim().length < GROUPE_MINIMUM;

      if ((court || peuDeMots) && !this.filetAPatiente) {
        this.filetAPatiente = true;
        this.minuteurGroupe = setTimeout(() => {
          this.minuteurGroupe = null;
          this.viderGroupe();
        }, peuDeMots ? FILET_PEU_DE_MOTS : FILET_PATIENT - SILENCE_GROUPE);
        return;
      }

      this.viderGroupe();
    }, SILENCE_GROUPE);
  }

  /** Prononce ce qui reste en attente, en fin de flux. */
  terminer() {
    clearTimeout(this.minuteurGroupe);
    this.minuteurGroupe = null;

    this.groupe += sansPhrasesATaire(this.tampon, this.aTaire);
    this.tampon = '';
    this.viderGroupe();
  }

  viderGroupe() {
    const passage = this.groupe.trim();
    this.groupe = '';
    this.filetAPatiente = false;
    clearTimeout(this.minuteurReserve);
    this.minuteurReserve = null;
    if (!passage) return;

    this.premierGroupe = false;
    this.enfiler(passage);
  }

  /**
   * Prononce une phrase isolée, hors flux de génération.
   * Sert aux messages du système — « je ne t'ai pas entendu », un problème de
   * micro. Dans un produit où l'élève porte un casque et regarde rarement
   * l'écran, un message écrit seul équivaut à ne rien dire du tout.
   */
  dire(texte) {
    if (!texte) return;
    this.tampon = '';
    this.groupe = '';
    this.enfiler(texte);
  }

  enfiler(texte, { langue, relecture } = {}) {
    const propre = prononcable(texte.trim(), { langue: this.matiereLangue });
    if (!propre) return;

    // Chaque phrase dictée est retenue, avec sa langue : c'est le texte que
    // la relecture complète redira, mot pour mot.
    if (this.dictee) this.phrasesDictees.push({ texte: propre, langue: this.langue });

    // Horodatage du premier passage d'un tour de parole : c'est lui qui donne
    // le délai « texte affiché → première syllabe entendue », la seule mesure
    // qui compte pour juger la fluidité. Sans elle on arbitre au ressenti.
    if (this.file.length === 0 && !this.actif) this.debutAttente = performance.now();

    // Voix et âge sont FIGÉS ici, à la mise en file, et non lus au moment de
    // la synthèse. Le profil de l'élève arrive de façon asynchrone : sans ce
    // gel, les premières phrases partaient avec l'âge par défaut et les
    // suivantes avec le vrai — donc avec une autre consigne de jeu, et une
    // voix qui semblait changer au milieu du message.
    const reglages = {
      avatar: this.avatar,
      age: this.age,
      dictee: this.dictee,
      // La relecture et ses annonces imposent leur langue : elles sont mises
      // en file APRÈS la fin de dictée, quand `this.langue` peut encore être
      // celle du passage étudié.
      langue: langue !== undefined ? langue : this.langue,

      // La vitesse choisie ne suit QUE la langue étudiée.
      vitesse: (langue !== undefined ? langue : this.langue) ? this.vitesseEcoute : null,
    };

    const debutFile = this.file.length;

    // Une phrase sans ponctuation peut dépasser la limite du serveur : on la
    // coupe sur un espace plutôt que de la laisser tronquer en plein mot.
    let reste = propre;
    while (reste.length > LONGUEUR_MAX) {
      const coupe = reste.lastIndexOf(' ', LONGUEUR_MAX);
      const index = coupe > 0 ? coupe : LONGUEUR_MAX;
      this.file.push({ texte: reste.slice(0, index), ...reglages });
      reste = reste.slice(index).trim();
    }
    if (reste) this.file.push({ texte: reste, ...reglages });

    // Les repères de relecture se posent sur le PREMIER morceau de l'annonce
    // et sur le DERNIER de la consigne : c'est là que l'écran bascule.
    if (relecture === 'debut' && this.file[debutFile]) this.file[debutFile].relecture = 'debut';
    if (relecture === 'fin' && this.file.length > debutFile) {
      this.file[this.file.length - 1].relecture = 'fin';
    }

    // LA SYNTHÈSE PART À L'INSTANT OÙ LA PHRASE EST EN FILE — Camara, le
    // 28/09/2026. La boucle ne préparait la suivante qu'en tête d'itération :
    // une phrase arrivée pendant que la courante jouait attendait la fin du
    // son pour être seulement DEMANDÉE, et le professeur se taisait le temps
    // de la synthèse. Voir `precharger`.
    if (this.enLecture) this.precharger(this.jeton);
    this.demarrer();
  }

  /**
   * PRÉPARE LA PHRASE EN TÊTE DE FILE, une seule à la fois — la longueur
   * d'avance qu'on garde, pas plus : programmer tout ce qui est disponible
   * empêcherait d'interrompre proprement. Appelée par la boucle après avoir
   * pris une phrase, ET par `enfiler` quand une phrase arrive pendant qu'une
   * autre joue : c'est ce second appel qui supprime le trou entre deux
   * phrases.
   */
  precharger(jeton) {
    if (jeton !== this.jeton) return;

    // Les phrases préparées sont toujours les premières de la file, dans
    // l'ordre : la suivante à préparer est celle qui vient juste après.
    while (this.prechargements.length < PRECHARGEMENTS_MAX
      && this.file.length > this.prechargements.length) {
      const phrase = this.file[this.prechargements.length];
      const entree = { phrase, promesse: this.charger(phrase, jeton), passage: null };

      // Le passage résolu sert à mesurer la réserve ; l'échec, lui, est
      // pour la boucle, qui attend la promesse elle-même.
      entree.promesse.then((passage) => { entree.passage = passage; }, () => {});
      this.prechargements.push(entree);
    }
  }

  /** Le passage préparé pour CETTE phrase, s'il y en a un — et il ne sert qu'une fois. */
  prendrePrechargement(phrase) {
    if (this.prechargements[0]?.phrase !== phrase) return null;

    return this.prechargements.shift().promesse;
  }

  /**
   * Vrai dès qu'il y a quelque chose à dire, même si aucun son ne sort encore.
   *
   * `actif` seul ne suffit pas : il ne passe à vrai qu'une fois l'audio
   * téléchargé, soit une seconde après la mise en file. Pendant ce trou, un
   * appelant qui teste « est-ce que le professeur parle ? » croirait la voie
   * libre et couperait la phrase avant qu'elle ne commence.
   */
  estOccupe() {
    return (
      this.actif
      || this.enLecture
      || this.file.length > 0
      || this.tampon.trim().length > 0
      || this.groupe.trim().length > 0
    );
  }

  /**
   * Le silence à poser après une phrase dictée, en secondes.
   *
   * POURQUOI IL NE PEUT PAS VENIR DU MODÈLE VOCAL
   * ---------------------------------------------
   * On a demandé au modèle de « marquer un vrai silence, plusieurs secondes ».
   * Mesuré : il allonge la phrase de 1,43× et ne pose aucun blanc digne de ce
   * nom. Un modèle de parole comprime les silences — il est fait pour parler,
   * pas pour se taire. Le seul silence fiable est celui qu'on programme
   * soi-même.
   *
   * LE CALCUL SUIT LA MAIN DE L'ÉLÈVE, PAS UNE VALEUR FIXE.
   * Une constante serait trop longue sur trois mots et trop courte sur une
   * phrase entière. On estime le temps d'écriture à partir du nombre de
   * caractères et de l'âge — un CE1 forme ses lettres, un lycéen écrit en
   * attaché — puis on retire le temps qu'a déjà duré l'audio, pendant lequel
   * l'élève écrit déjà.
   *
   * Le plancher évite l'enchaînement sec sur un groupe très court. Le plafond
   * évite qu'un passage anormalement long fige la séance une minute.
   */
  silenceDictee(texte, dureeAudio) {
    // CARACTÈRES ÉCRITS PAR SECONDE, à la main, en écoutant — et le plancher,
    // le silence minimal même sur un mot de deux lettres.
    //
    // Première calibration trop prudente — 1,6 pour un collégien — et le
    // résultat s est senti tout de suite : trente-six secondes de silence sur
    // une phrase de soixante-dix signes, six minutes pour douze lignes. À
    // quatorze ans on écrit plutôt deux caractères et demi par seconde, et
    // surtout on COMMENCE à écrire pendant qu on entend, pas après.
    //
    // PAR CLASSE DEPUIS LE 01/11/2026 — Camara, après une dictée de mots en
    // CP : « il faut mettre plus de temps de pause entre chaque mot, le temps
    // est trop court ». Tout le CP au CE2 partageait 1 caractère par seconde
    // et un plancher de 2 s : « deux. » laissait quatre secondes à un enfant
    // qui forme encore chaque lettre. Le CP a maintenant le plus long, et le
    // temps raccourcit classe après classe jusqu'au collège, où l'on écrit
    // vite. L'âge reste le repli quand la classe n'est pas connue.
    const { parSeconde, plancher } = rythmeDEcriture(this.classe, this.age);

    const ecriture = texte.length / parSeconde;

    // Plafond à 60 s : un garde-fou contre un passage anormalement long, pas
    // un réglage. À 30 s il se déclenchait sur presque toutes les phrases et
    // écrasait la différence entre un CE1 et un lycéen — le plafond faisait
    // le calcul à la place du calcul. Monté de 45 à 60 s avec le rythme du CP,
    // qui écrit une phrase de trente signes en une minute.
    return Math.min(Math.max(ecriture - dureeAudio, plancher), 60);
  }

  demarrer() {
    if (this.enLecture) return;

    this.enLecture = true;

    // AVANT la première syllabe, et pas après : sur un appareil sans casque,
    // c'est ce signal qui ferme le micro avant que la voix du professeur ne
    // s'y engouffre. Une microseconde de retard suffit à laisser passer le
    // début du mot, que le transcripteur prendra pour une interruption.
    this.auDebutDeParole?.();
    const jeton = this.jeton;

    this.boucle(jeton).finally(() => {
      // Une boucle périmée ne baisse pas le drapeau d'une boucle plus
      // récente : après une interruption, l'ancienne se termine souvent
      // APRÈS que la nouvelle a démarré, et elle la ferait taire.
      if (jeton === this.jeton) this.enLecture = false;
    });
  }

  /**
   * Lit la file jusqu'à épuisement, en préparant toujours la phrase suivante
   * pendant que la courante joue.
   */
  async boucle(jeton) {
    for (;;) {
      if (jeton !== this.jeton) return;

      // En pause, aucune phrase nouvelle ne démarre : c'est le seul verrou de la voix
      // du navigateur, qui ne passe pas par le graphe audio.
      if (this.enPause) {
        await this.attendreLaReprise();
        if (jeton !== this.jeton) return;
      }

      // File vide : on attend la fin de ce qui est déjà programmé, PUIS on
      // regarde à nouveau. C'est indispensable — le texte arrive en flux, et
      // de nouvelles phrases tombent pendant qu'on joue les précédentes.
      //
      // Sans ce second regard, la boucle sortait dès que la file se vidait un
      // instant, `enLecture` restait à vrai le temps d'attendre la fin du son,
      // et `demarrer()` refusait d'en relancer une. Les phrases arrivées entre
      // les deux n'étaient jamais prononcées : le professeur disait la première
      // phrase de sa réponse et se taisait.
      if (this.file.length === 0) {
        await this.attendreJusqua(this.prochaineFin, jeton);
        if (this.file.length === 0 || jeton !== this.jeton) break;
        continue;
      }

      const phrase = this.file.shift();
      const source = this.prendrePrechargement(phrase) ?? this.charger(phrase, jeton);

      // Lance le téléchargement de la suivante AVANT de jouer la courante.
      // Ses morceaux s'empilent dans son propre passage sans être programmés :
      // c'est la boucle qui décide quand ils passent à l'antenne, donc l'ordre
      // reste celui de la file même si le réseau rend la suite en avance.
      this.precharger(jeton);

      const passage = await source;
      if (jeton !== this.jeton) return;

      this.actif = true;
      phrase.programmeS = 0;
      this.enCours = { phrase, passage };

      if (phrase.relecture === 'debut') this.signalerRelecture('en_cours');

      // LA BOUCLE A DE L'AVANCE SUR L'OREILLE : la consigne commence quand le son déjà programmé est joué.
      if (contientConsigneDeLecture(phrase.texte)) {
        clearTimeout(this.minuteurConsigne);
        const avantConsigne = Math.max(0, this.prochaineFin - (this.contexte?.currentTime ?? 0));
        this.minuteurConsigne = setTimeout(() => this.surConsigneLecture?.(), avantConsigne * 1000);
      }

      // Le passage s'annonce tout de suite ; sa fin, elle, attend que le son
      // DÉJÀ PROGRAMMÉ soit joué — la boucle a de l'avance sur l'oreille, et
      // rendre le micro maintenant le rouvrirait sur la fin du texte.
      const ecoute = Boolean(phrase.langue) && !phrase.dictee;
      const resteS = this.prochaineFin - (this.contexte?.currentTime ?? 0);
      this.signalerEcoute(ecoute, ecoute ? 0 : Math.max(0, resteS * 1000));

      // Repère pour mesurer la durée réelle de ce passage : la différence
      // entre l'horloge audio avant et après sa programmation.
      const horlogeAvant = Math.max(this.contexte?.currentTime ?? 0, this.prochaineFin);

      // Pas de passage : c'est le repli navigateur, qui ne sait pas se
      // programmer — on l'attend comme avant.
      if (!passage) {
        this.surRepli?.();
        this.debutAttente = null;
        await this.parlerNavigateur(phrase, jeton);
        if (phrase.relecture === 'fin' && jeton === this.jeton) this.signalerRelecture('finie');
        continue;
      }

      // Le passage arrive en morceaux, chacun programmé dès qu'il est là.
      //
      // On garde une longueur d'avance, pas plus : programmer tout ce qui est
      // disponible empêcherait d'interrompre proprement, et retenir chaque
      // morceau jusqu'à la fin du précédent rouvrirait le blanc qu'on cherche
      // à supprimer. Pendant cette attente, le téléchargement continue et le
      // matelas grandit — c'est ce qui rend l'enchaînement continu.
      // Après un trou EN PLEIN PASSAGE, les morceaux sont retenus jusqu'à
      // REPRISE_S, puis joués d'un bloc. Pas au démarrage du passage : là,
      // l'amorce a déjà fait ce travail, et retenir davantage retarderait le
      // premier mot pour rien.
      let dejaJoue = false;
      let retenus = [];
      let retenuS = 0;

      const programmerIci = (t) => {
        this.programmer(t, jeton);
        phrase.programmeS += t.duration;
      };

      const jouerRetenus = () => {
        retenus.forEach(programmerIci);
        retenus = [];
        retenuS = 0;
      };

      for (;;) {
        const tampon = await passage.suivant();
        if (tampon === null) {
          if (retenus.length > 0) jouerRetenus();
          break;
        }
        if (jeton !== this.jeton) return;

        const maintenant = this.contexte?.currentTime ?? 0;
        const trou = dejaJoue && retenus.length === 0 && this.prochaineFin < maintenant;

        if (trou) {
          const secondes = maintenant - this.prochaineFin;
          if (process.env.NODE_ENV !== 'production') {
            console.warn(`[voix] son épuisé en plein passage depuis ${secondes.toFixed(1)} s : on ré-accumule.`);
          }
          this.surTrou?.(secondes);
        }

        if (trou || retenus.length > 0) {
          retenus.push(tampon);
          retenuS += tampon.duration;
          if (retenuS < REPRISE_S) continue;
          jouerRetenus();
        } else {
          programmerIci(tampon);
        }

        dejaJoue = true;
        await this.attendreJusqua(this.prochaineFin - AVANCE_PROGRAMMATION, jeton);
      }

      // LE PASSAGE S'EST ARRÊTÉ EN PLEIN MILIEU, ET RIEN NE LE DISAIT.
      //
      // `passage.erreur` était déjà posé par `diffuser()` — une vraie coupure
      // réseau après le premier morceau — mais rien ne le lisait jamais : la
      // phrase suivante enchaînait comme si de rien n'était, et la voix
      // s'arrêtait au milieu d'un mot sans le moindre signal, ni dans la
      // console, ni pour l'élève. Relevé en séance : une dictée coupée en
      // pleine phrase, plus rien ensuite.
      //
      // On ne relance pas le passage ici — il faudrait rejouer le texte
      // depuis le début, et l'élève aurait déjà entendu le morceau tronqué :
      // la reprise reviendrait à répéter ce qu'il a déjà entendu. On se
      // contente donc de le signaler, pour que ça se diagnostique la
      // prochaine fois au lieu de ressembler à un silence inexpliqué.
      if (passage.erreur) {
        if (process.env.NODE_ENV !== 'production') {
          console.warn('[voix] passage interrompu en cours de lecture :', passage.erreur);
        }
        this.surCoupure?.(passage.erreur);
      }

      // La consigne de fin est programmée : la relecture est terminée, le
      // geste suivant peut se mettre en avant pendant qu'elle se dit.
      if (phrase.relecture === 'fin') this.signalerRelecture('finie');

      // LE SILENCE DE DICTÉE EST UNE VRAIE ATTENTE DE LA BOUCLE.
      //
      // Il a d'abord été posé sur l'horloge audio : on repoussait simplement
      // `prochaineFin`, et le passage suivant se programmait à cette nouvelle
      // heure. Élégant, et faux dès qu'on a voulu ÉCOURTER la pause.
      //
      // Car la boucle ne dormait pas : elle enchaînait aussitôt, programmait
      // la phrase suivante à l'heure lointaine, et la rendait à un
      // `AudioBufferSourceNode` déjà démarré. Reculer la borne ensuite ne
      // reprogrammait rien — le premier morceau restait calé sur l'ancienne
      // heure pendant que les suivants avançaient. D'où le premier mot mangé.
      //
      // La boucle attend donc pour de bon. Rien n'est programmé pendant le
      // silence, donc rien n'est à reprogrammer pour l'écourter : il suffit de
      // réveiller l'attente.
      // CE QUI VIENT D'ÊTRE DICTÉ, COMPTÉ — c'est ce que la copie au clavier
      // doit avoir rattrapé avant le morceau suivant (voir `attendreLaCopie`).
      // UN MOT REDIT N'EST PAS UN MOT DE PLUS : il n'avance pas le compte que
      // la copie doit rattraper (voir `redireLeMot`).
      if (phrase.dictee && !phrase.redite) {
        this.dits = {
          phrases: this.dits.phrases + 1,
          mots: this.dits.mots + nombreDeMots(phrase.texte),
        };

        // Le dernier morceau DIT — et non le dernier mis en file : toute la
        // dictée est en file dès le départ. C'est lui que « Redis le mot »
        // répète.
        this.dernierDicte = phrase;

        // L'écran apprend ICI qu'une dictée se dit — voir `signalerDictee`.
        this.signalerDictee(true);
      }

      // UNE PAROLE GLISSÉE AU MILIEU DE LA DICTÉE — « Je répète », le rappel
      // d'un « Attends ! » resté appuyé. Pas de pause à elle : après elle, la
      // voix reprend l'attente où elle l'avait laissée.
      if (phrase.interlude) {
        await this.attendreLaCopie(jeton);
        if (jeton !== this.jeton) return;
        this.prochaineFin = Math.max(this.prochaineFin, (this.contexte?.currentTime ?? 0) + 0.05);
        continue;
      }

      // La dernière phrase dictée : on calcule sa pause et on la met de côté.
      // L'annonce de fin passe d'abord.
      if (phrase.dictee && phrase.finDeDictee) {
        this.pauseDue = this.silenceDictee(phrase.texte, this.prochaineFin - horlogeAvant);
        continue;
      }

      // Une phrase dictée ordinaire, ou le passage qui suit la dernière et qui
      // porte la pause différée. Dans les deux cas, on attend pour de bon.
      const silence = phrase.dictee
        ? this.silenceDictee(phrase.texte, this.prochaineFin - horlogeAvant)
        : this.pauseDue;

      if (silence > 0) {
        this.pauseDue = 0;

        const finAudio = this.prochaineFin;
        this.finPauseDictee = finAudio + silence;
        this.signalerPauseDictee(finAudio, this.finPauseDictee, jeton);

        await this.attendreJusqua(this.finPauseDictee, jeton);
        if (jeton !== this.jeton) return;

        this.finPauseDictee = 0;
        this.viderPausesDictee();

        // AU CLAVIER, LA PAUSE NE SUFFIT PAS : ON ATTEND SA COPIE.
        await this.attendreLaCopie(jeton);
        if (jeton !== this.jeton) return;

        // LA PHRASE SUIVANTE PART UN POIL APRÈS « MAINTENANT ».
        //
        // Programmer exactement sur `currentTime` fait rendre un son dont le
        // début est déjà passé quand le graphe le prend en charge : la
        // première syllabe saute. Cinquante millisecondes d'avance ne
        // s'entendent pas et suffisent.
        this.prochaineFin = Math.max(this.prochaineFin, (this.contexte?.currentTime ?? 0) + 0.05);
      }
    }

    // LE FILET DE LA PAUSE DIFFÉRÉE.
    //
    // Elle est portée par le passage qui SUIT la dernière phrase dictée —
    // l'annonce de fin. Si le professeur l'oublie, ce passage n'existe pas, et
    // la pause tomberait dans le vide : l'élève n'aurait plus une seconde pour
    // écrire la dernière phrase, et l'indicateur « ✍️ Écris… » ne s'afficherait
    // jamais.
    //
    // On la prend donc ici, à la fin du tour. Le professeur a manqué son
    // annonce, l'élève garde son temps.
    if (this.pauseDue > 0 && jeton === this.jeton) {
      const finAudio = this.prochaineFin;
      this.finPauseDictee = finAudio + this.pauseDue;
      this.pauseDue = 0;

      this.signalerPauseDictee(finAudio, this.finPauseDictee, jeton);
      await this.attendreJusqua(this.finPauseDictee, jeton);
      if (jeton !== this.jeton) return;

      this.finPauseDictee = 0;
      this.viderPausesDictee();

      await this.attendreLaCopie(jeton);
      if (jeton !== this.jeton) return;

      // « Redis le mot » ou un rappel arrivé pendant cette dernière attente :
      // la file n'est plus vide, la lecture reprend au lieu de s'arrêter.
      if (this.file.length > 0) {
        await this.boucle(jeton);
        return;
      }
    }

    if (jeton === this.jeton) {
      // L'ordre compte : les deux drapeaux tombent AVANT le signal. Les laisser
      // au `finally` du démarrage les remettrait à faux dans une microtâche
      // dont l'ordre n'est pas garanti vis-à-vis du rendu React — l'écouteur
      // testerait alors « occupé » et ne rouvrirait jamais le micro.
      this.actif = false;
      this.enLecture = false;
      this.signalerEcoute(false);
      this.auSilence?.();
    }
  }

  /**
   * Récupère l'audio d'un passage. Renvoie null si le repli s'impose.
   *
   * Un échec réseau isolé faisait basculer CE passage sur la voix du
   * navigateur : au milieu d'une explication, le professeur changeait de voix
   * pour une phrase puis revenait. C'est ce qui donnait l'impression d'un
   * timbre instable et robotique. On réessaie donc avant d'abandonner.
   */
  async charger({ texte, avatar, age, dictee, langue, vitesse }, jeton) {
    if (!(await serveurDisponible())) {
      if (process.env.NODE_ENV !== 'production') {
        console.warn('[voix] repli navigateur — serveur de voix indisponible pour :', texte.slice(0, 60));
      }
      return null;
    }

    for (let tentative = 0; tentative < 2; tentative += 1) {
      try {
        // LE DRAPEAU DE DICTÉE VOYAGE JUSQU AU BOUT.
        //
        // Il était posé à la mise en file, lu par la boucle pour placer les
        // silences... et perdu ICI : ni « charger » ni « diffuser » ne le
        // recevaient, alors que les deux savaient quoi en faire. Le serveur
        // recevait donc « dictee: false » pour TOUTES les phrases, et la voix
        // lente de dictée n avait jamais servi.
        //
        // Le défaut ne s entendait pas comme un défaut : les silences entre
        // les phrases, eux, fonctionnaient, et ils portaient à eux seuls tout
        // le rythme de l exercice. La lenteur d élocution, elle, manquait
        // simplement — et rien ne disait qu elle aurait dû être là.
        return await this.diffuserAvecDoublon({ texte, avatar, age, dictee, langue, vitesse }, jeton);
      } catch (erreur) {
        const code = erreur?.statut ?? erreur?.response?.status;

        // 503 = aucune clé configurée. Rien ne servira de réessayer, et le
        // repli navigateur devient le mode normal de la session.
        if (code === 503) {
          serveurDispo = false;
          return null;
        }

        // 4xx : la requête est mauvaise, la rejouer donnerait le même résultat.
        if (code >= 400 && code < 500) break;

        if (tentative === 0) await new Promise((r) => setTimeout(r, 350));
      }
    }

    if (process.env.NODE_ENV !== 'production') {
      console.warn('[voix] repli navigateur — la synthèse serveur a échoué pour :', texte.slice(0, 60));
    }

    return null;
  }

  /**
   * `diffuser`, doublé si l'amorce tarde. Voir DOUBLON_APRES_MS.
   *
   * Le perdant est coupé dès qu'il répond : `diffuser` ne rend son passage
   * qu'avec l'amorce, et c'est le passage qui porte le contrôleur d'abandon.
   * Un perdant qui échoue n'est pas une erreur ; les deux qui échouent, si.
   */
  diffuserAvecDoublon(reglages, jeton) {
    return new Promise((resoudre, rejeter) => {
      let regle = false;
      let enVol = 0;
      let minuteur = null;

      const lancer = () => {
        enVol += 1;
        this.diffuser(reglages, jeton).then((passage) => {
          enVol -= 1;
          if (regle) {
            passage.interrompre();
            return;
          }
          regle = true;
          clearTimeout(minuteur);
          resoudre(passage);
        }, (erreur) => {
          enVol -= 1;
          if (regle || enVol > 0) return;
          regle = true;
          clearTimeout(minuteur);
          rejeter(erreur);
        });
      };

      lancer();

      minuteur = setTimeout(() => {
        minuteur = null;
        if (regle || jeton !== this.jeton) return;

        if (process.env.NODE_ENV !== 'production') {
          console.info(`[voix] synthèse sans son après ${DOUBLON_APRES_MS} ms : requête doublée.`);
        }
        this.surDoublon?.();
        lancer();
      }, DOUBLON_APRES_MS);
    });
  }

  /**
   * Ouvre le flux du serveur et rend la main dès qu'il y a de quoi commencer.
   *
   * Deux rythmes cohabitent ici, et c'est voulu. La promesse rendue se résout
   * après l'AMORCE — un quart de seconde de son —, pas à la fin du passage :
   * c'est tout le gain, la voix démarre pendant que la suite se fabrique. Le
   * pompage, lui, continue en tâche de fond jusqu'au dernier octet.
   *
   * `fetch` plutôt qu'axios : dans un navigateur, aucun `responseType` d'axios
   * ne donne accès au corps avant qu'il soit complet. C'est exactement ce
   * qu'on veut éviter — le serveur vidange par blocs de quatre kilo-octets, et
   * personne ne les récupérait.
   */
  async diffuser({ texte, avatar, age, dictee, langue, vitesse }, jeton) {
    const controleur = new AbortController();
    const entete = await enTeteAuth();

    // LE PROFESSEUR QUI SE TAIT (retour d'une maman, 04/12/2026) : « ils n'entendent plus le professeur ». Ni le
    // `fetch` ni le `read()` n'avaient de délai. Une connexion morte sans fermeture AVANT le premier son laissait
    // `diffuserAvecDoublon` sans réponse — ses deux requêtes pendues — et toute la file de lecture derrière elle :
    // plus un mot jusqu'à ce que l'enfant quitte la séance. PENDANT le son, la boucle attendait pour toujours un
    // morceau qui ne viendrait plus. Désormais, SYNTHESE_MUETTE_MS sans un octet = connexion coupée : avant le premier
    // son, c'est un échec (nouvel essai, puis voix du navigateur) ; après, le passage s'arrête là et la suite part.
    let veille = null;
    const rearmer = () => {
      clearTimeout(veille);
      veille = setTimeout(() => controleur.abort(), delaisVoix.SYNTHESE_MUETTE_MS);
    };
    rearmer();

    const reponse = await fetch(`${API_BASE_URL}/voix/synthese`, {
      method: 'POST',
      signal: controleur.signal,
      headers: avecBillet({
        'Content-Type': 'application/json',
        ...(entete ? { Authorization: entete } : {}),
      }),
      body: JSON.stringify({
        texte, avatar, age,
        dictee: Boolean(dictee),
        langue: langue || null,
        vitesse: vitesse || null,
      }),
    });

    if (!reponse.ok || !reponse.body) {
      clearTimeout(veille);
      const erreur = new Error(`La synthèse a répondu ${reponse.status}.`);
      erreur.statut = reponse.status;
      throw erreur;
    }

    const passage = new PassageDiffuse(controleur);
    this.passages.add(passage);

    // Le serveur dit que ce son vient de la banque : voir `obtenirSortieDirecte`.
    const sansFiltre = reponse.headers?.get?.('X-Son-Banque') === '1';

    const lecteur = reponse.body.getReader();

    let amorce = 0;
    let liberer = null;
    let echec = null;
    const pret = new Promise((resoudre) => {
      liberer = resoudre;
    });

    const pomper = async () => {
      // L'octet orphelin d'un bloc qui s'est terminé au milieu d'un
      // échantillon. Sans ce report, tout le reste du passage se décale d'un
      // demi-échantillon : les octets de poids fort et faible s'inversent, et
      // ce qui sort n'est plus une voix mais du bruit blanc.
      let orphelin = new Uint8Array(0);

      try {
        for (;;) {
          const { done, value } = await lecteur.read();
          if (done) break;
          rearmer();

          // L'élève a coupé : inutile de télécharger la suite d'une phrase
          // que plus personne n'entendra.
          if (jeton !== this.jeton) {
            controleur.abort();
            break;
          }

          let bloc = value;
          if (orphelin.length > 0) {
            bloc = new Uint8Array(orphelin.length + value.length);
            bloc.set(orphelin, 0);
            bloc.set(value, orphelin.length);
          }

          const utiles = bloc.length - (bloc.length % 2);
          orphelin = bloc.slice(utiles);
          if (utiles === 0) continue;

          const tampon = this.construireTampon(bloc.subarray(0, utiles));
          if (tampon) {
            tampon.sansFiltre = sansFiltre;
            passage.pousser(tampon);
          }

          amorce += utiles;
          if (amorce >= AMORCE_OCTETS) liberer?.();
        }
      } catch (erreur) {
        // Une coupure APRÈS le premier morceau ne bascule pas sur la voix du
        // navigateur : changer de timbre au milieu d'une phrase s'entend bien
        // plus qu'une phrase écourtée. Seul un échec avant tout son compte.
        echec = erreur;
      } finally {
        clearTimeout(veille);
        this.passages.delete(passage);
        passage.clore(echec);
        liberer?.();
      }
    };

    pomper();
    await pret;

    // Rien n'est sorti du tout : c'est un vrai échec, il doit remonter pour
    // que la reprise puis le repli navigateur jouent leur rôle.
    if (passage.muet()) {
      throw echec ?? Object.assign(new Error('audio vide'), { statut: 0 });
    }

    return passage;
  }

  /** Le graphe audio, ouvert au préchauffage puis réutilisé. */
  obtenirContexte({ silencieux = false } = {}) {
    if (!this.contexte) {
      const Contexte = window.AudioContext || window.webkitAudioContext;

      // ------------------------------------------------------------------
      // LE CONTEXTE TOURNE À LA FRÉQUENCE DU FLUX, PAS À CELLE DE LA CARTE.
      // ------------------------------------------------------------------
      //
      // C'est la correction des « bips » du 03/09/2026, et elle tient à un
      // détail qui ne se voit pas en lisant le code.
      //
      // Sans argument, le contexte s'ouvre à la fréquence du périphérique —
      // 48 kHz sur presque toutes les machines. Nos tampons, eux, sont
      // fabriqués à 24 kHz, la fréquence du PCM. Le navigateur les
      // rééchantillonne donc, ET IL LE FAIT MORCEAU PAR MORCEAU.
      //
      // Or l'interpolation qui termine un morceau ignore le morceau suivant.
      // Les deux ne se raccordent pas : la tension saute au point de
      // jointure. Une marche dans une onde, c'est un clic — large bande, très
      // bref, et dont la hauteur dépend de là où la coupure est tombée dans
      // la forme d'onde. D'où des « bips » qui changeaient de ton.
      //
      // CE QUI A ÉGARÉ LE DIAGNOSTIC. Le son sort PROPRE du fournisseur :
      // mesuré à 4-13 ruptures par seconde en le demandant directement. Le
      // même contenu joué par l'application en produisait bien davantage. Le
      // défaut naissait donc entre les deux, à un endroit où personne ne
      // pense à regarder puisqu'aucune ligne ne le fabrique.
      //
      // La voix du navigateur, elle, ne clique jamais — et pour cause : elle
      // ne passe pas par ce graphe. Ça semblait accuser le fournisseur ; ça
      // n'accusait que notre lecture.
      //
      // LE REPLI EXISTE PARCE QUE LA CONTRAINTE PEUT ÊTRE REFUSÉE. Certains
      // périphériques ne savent pas ouvrir un contexte à 24 kHz et le
      // constructeur lève. On repart alors sur le défaut : le son clique un
      // peu, mais il sort — c'est le bon sens du compromis.
      try {
        this.contexte = new Contexte({ sampleRate: FREQUENCE_PCM });
      } catch {
        this.contexte = new Contexte();
      }

      // Le rééchantillonnage a-t-il vraiment été évité ? Le navigateur peut
      // accepter le constructeur et servir une autre fréquence.
      if (this.contexte.sampleRate !== FREQUENCE_PCM && process.env.NODE_ENV !== 'production') {
        // eslint-disable-next-line no-console
        console.warn(
          '[voix] contexte à', this.contexte.sampleRate,
          'Hz au lieu de', FREQUENCE_PCM,
          '— les morceaux seront rééchantillonnés un par un, ce qui peut cliquer.',
        );
      }
    }

    // Le navigateur suspend le graphe tant que la page n'a pas été touchée.
    // On tente la reprise à chaque passage : le premier clic la débloque, où
    // qu'il tombe.
    // EN PAUSE, LE GRAPHE RESTE ENDORMI, ET C'EST VOULU : ni réveil, ni bandeau
    // « clique n'importe où ». Un graphe qui vient de naître pendant la pause (la
    // page rechargée) est endormi de la même façon.
    if (this.enPause) {
      if (this.contexte.state === 'running') this.contexte.suspend?.()?.catch?.(() => {});
    } else if (this.contexte.state === 'suspended') {
      this.contexte.resume().catch(() => {
        if (!silencieux) this.surBlocage?.();
      });

      // CHROME NE REFUSE PAS, IL ATTEND. Sans geste sur la page, `resume()`
      // ne rejette rien : la promesse reste en suspens, et le graphe aussi,
      // horloge figée. Le professeur « parlait » sans un son, et rien ne
      // disait à l'élève de cliquer. Une demi-seconde plus tard, si le graphe
      // dort encore, on le dit — le bandeau « clique n'importe où ».
      if (!silencieux) {
        setTimeout(() => {
          if (this.contexte?.state === 'suspended' && !this.enPause) this.surBlocage?.();
        }, BLOCAGE_CONSTATE_MS);
      }
    }

    return this.contexte;
  }

  /**
   * Transforme le PCM brut du serveur en tampon audio.
   *
   * Aucun décodage : les octets sont des échantillons 16 bits signés qu'on
   * recopie tels quels. C'est le format le plus sûr pour ce qu'on fait —
   * le MP3 ajoute un silence en tête et en queue de chaque passage, et le WAV
   * arrive en flux avec un en-tête dont les tailles sont inconnues, ce que le
   * décodeur du navigateur refuse.
   */
  construireTampon(octets) {
    // La recopie n'est pas du gaspillage, elle est nécessaire : un morceau
    // sorti du flux est une VUE sur un tampon partagé, à un décalage
    // quelconque. `Int16Array` exige un décalage pair — sur un octet impair il
    // lève, et c'est la seule façon de s'en prémunir sans supposer ce que le
    // navigateur nous a rendu.
    const aligne = octets.slice();

    // Un échantillon fait deux octets : une longueur impaire signalerait un
    // morceau tronqué, on laisse tomber le dernier plutôt que de décaler tout
    // le passage d'un demi-échantillon.
    const echantillons = new Int16Array(
      aligne.buffer, 0, Math.floor(aligne.byteLength / 2),
    );
    if (echantillons.length === 0) return null;

    const contexte = this.obtenirContexte();
    const tampon = contexte.createBuffer(1, echantillons.length, FREQUENCE_PCM);
    const canal = tampon.getChannelData(0);

    for (let i = 0; i < echantillons.length; i += 1) {
      canal[i] = echantillons[i] / 0x8000;
    }

    return tampon;
  }

  /**
   * Programme un passage à la suite du précédent et renvoie l'instant, sur
   * l'horloge du graphe, où il finira.
   */
  programmer(tampon, jeton) {
    const contexte = this.obtenirContexte();
    const source = contexte.createBufferSource();
    source.buffer = tampon;

    // UN ROBINET PAR MORCEAU, POUR POUVOIR L'ÉTEINDRE EN DOUCEUR.
    //
    // `source.stop()` coupe l'onde à l'échantillon près, où qu'elle en
    // soit. Si la tension valait 0,7 à cet instant, elle tombe à 0 en une
    // seule période d'échantillonnage : c'est une marche, et une marche
    // contient toutes les fréquences à la fois. On entend un clic sec.
    //
    // Un clic par interruption. Et une interruption arrive à chaque fois
    // que le micro croit entendre l'élève — sur un haut-parleur, c'est la
    // voix du professeur qui se coupe elle-même, plusieurs fois par
    // réponse. Les « bips inexpliqués » sont ces coupures.
    //
    // Le robinet permet de descendre à zéro en quelques millisecondes
    // avant d'arrêter : inaudible comme fondu, et il n'y a plus de marche.
    const robinet = contexte.createGain();

    // UNE SORTIE COMMUNE PLUTÔT QUE LA DESTINATION DIRECTE.
    //
    // Elle ne change rien à ce qu'on entend — un gain à 1 est transparent —
    // mais elle donne un point unique où poser le filtre. Sans elle, il
    // faudrait le répéter sur chaque source, et les sources vont et
    // viennent à chaque morceau.
    //
    // SAUF UN SON DE LA BANQUE, déjà choisi à l'oreille : le filtre change ce
    // que Camara a validé (05/11/2026). Voir `obtenirSortieDirecte`.
    const sortie = tampon.sansFiltre
      ? this.obtenirSortieDirecte(contexte)
      : this.obtenirSortie(contexte);

    source.connect(robinet).connect(sortie);
    source.robinet = robinet;

    // UN SON NE DÉMARRE JAMAIS SUR « MAINTENANT », TOUJOURS UN POIL APRÈS.
    //
    // C'était `Math.max(currentTime, prochaineFin)`. Sur un passage en retard
    // sur l'horloge — le PREMIER de chaque tour de parole, dont la borne vient
    // du tour précédent et se situe donc dans le passé — cela revenait à
    // demander au graphe de jouer à l'instant même.
    //
    // Or entre le calcul et la prise en charge effective, l'horloge avance.
    // Le début du tampon se trouve alors déjà passé, et le graphe le rattrape
    // en entrant au milieu : la première syllabe est perdue. « On dirait »
    // devenait « dirait », et le premier mot sautait souvent — mais pas
    // toujours, ce qui rendait le défaut difficile à saisir.
    //
    // Soixante millisecondes d'avance ne s'entendent pas et suffisent
    // largement. Elles ne s'accumulent pas : dès que `prochaineFin` est dans
    // le futur — c'est-à-dire tout au long d'un passage — c'est elle qui
    // l'emporte, et l'enchaînement reste bord à bord.
    const debut = Math.max(contexte.currentTime + AVANCE_DEMARRAGE, this.prochaineFin);

    // LE FONDU D'ENTRÉE, ET SEULEMENT SUR LES REPRISES.
    //
    // On avait adouci l'arrêt sans toucher au démarrage, et c'était la moitié
    // du travail. Une lecture qui REPART — après une interruption, ou au
    // premier morceau d'une réponse — attaque le son à la valeur qu'a l'onde
    // à cet instant. Si elle vaut 0,6, la tension saute de 0 à 0,6 en un seul
    // échantillon : la même marche que la coupure, donc le même clic, à
    // l'autre bout.
    //
    // `prochaineFin === 0` désigne exactement ces reprises : la valeur est
    // remise à zéro par `arreter()` et à la construction. Tant qu'un passage
    // se déroule elle porte la fin du morceau précédent, et les morceaux se
    // suivent bord à bord — leur appliquer un fondu creuserait un trou toutes
    // les quelques centaines de millisecondes, audible comme un tremblement.
    if (this.prochaineFin === 0) {
      robinet.gain.setValueAtTime(0, debut);
      robinet.gain.linearRampToValueAtTime(1, debut + 0.008);
    }

    source.start(debut);

    this.prochaineFin = debut + tampon.duration;
    this.sources.add(source);
    source.onended = () => this.sources.delete(source);

    // Mesure du délai jusqu'à la première syllabe : c'est l'instant programmé
    // qui compte, pas celui où le code s'exécute.
    if (this.debutAttente !== null) {
      const attente = Math.max(0, debut - contexte.currentTime) * 1000;
      const delai = Math.round(performance.now() - this.debutAttente + attente);
      this.debutAttente = null;
      this.surDelai?.(delai);

      if (process.env.NODE_ENV !== 'production') {
        console.info(`[voix] première syllabe après ${delai} ms`);
      }
    }

    return jeton === this.jeton ? this.prochaineFin : 0;
  }

  /**
   * Annonce l'ouverture et la fermeture d'un silence de dictée.
   *
   * Les deux instants sont ceux de l'HORLOGE AUDIO — le son n'a pas encore
   * commencé quand on programme le signal, et c'est justement ce qui permet
   * de le poser à l'avance sans rien attendre.
   */
  signalerPauseDictee(debut, fin, jeton) {
    const contexte = this.contexte;
    if (!contexte) return;

    const versDebut = Math.max((debut - contexte.currentTime) * 1000, 0);
    const versFin = Math.max((fin - contexte.currentTime) * 1000, 0);

    this.minuteursPause.push(
      setTimeout(() => {
        if (jeton === this.jeton) this.surPauseDictee?.(true);
      }, versDebut),

      setTimeout(() => {
        if (jeton === this.jeton) this.surPauseDictee?.(false);
      }, versFin),
    );
  }

  /**
   * Écourte le silence de dictée en cours : l'élève a fini d'écrire.
   *
   * POURQUOI CE RACCOURCI EXISTE
   * ----------------------------
   * La durée du silence est CALCULÉE — nombre de caractères divisé par une
   * vitesse d'écriture moyenne pour l'âge. C'est une estimation, donc une
   * borne haute : elle doit couvrir l'élève le plus lent, sinon elle ne sert à
   * rien.
   *
   * Mais quand il écrit au CLAVIER, il nous dit lui-même quand il a fini — sa
   * phrase validée est le signal exact que l'estimation approchait. Continuer
   * d'attendre vingt secondes après ce signal, c'est faire patienter un élève
   * qui a terminé, et allonger une dictée de dix lignes de plusieurs minutes
   * pour rien.
   *
   * Sur le cahier, aucun signal de ce genre n'existe : la pause calculée reste
   * la seule chose dont on dispose, et elle garde tout son sens.
   *
   * ON NE REMONTE JAMAIS AVANT LA FIN DE L'AUDIO. Ramener l'horloge en deçà
   * ferait démarrer la phrase suivante par-dessus la précédente — deux voix en
   * même temps, et une dictée incompréhensible.
   */
  /**
   * AU CLAVIER, LE MORCEAU SUIVANT ATTEND QUE LA COPIE AIT RATTRAPÉ LA VOIX —
   * Camara, le 01/11/2026 : « quand l'enfant met plus de temps que la pause
   * pour écrire "un", le professeur passe à "deux" ; quand il fait Entrée, il
   * dit directement "trois". L'enfant a des mots de retard qu'il ne pourra pas
   * rattraper. »
   *
   * Deux défauts faisaient ce décalage : la fin de la pause enchaînait sans
   * regarder la copie, et chaque Entrée écourtait la pause en cours — même
   * quand l'enfant validait le morceau d'AVANT. Au clavier, il dit lui-même où
   * il en est : on s'en sert. La pause calculée reste le temps minimal ; s'il
   * n'a pas fini à son terme, la voix l'attend.
   *
   * RATTRAPÉ = autant de lignes validées que de morceaux dictés, OU autant de
   * mots tapés que de mots dictés. Le second compte couvre l'enfant qui tape
   * « un deux » sur une seule ligne : sans lui, la dictée l'attendrait pour
   * toujours.
   *
   * Au cahier, il n'y a aucun signal : la pause calculée reste seule.
   */
  copieRattrapee() {
    return this.copie.lignes >= this.dits.phrases || this.copie.mots >= this.dits.mots;
  }

  /**
   * LA VOIX DOIT-ELLE ENCORE ATTENDRE AVANT LE MORCEAU SUIVANT ?
   *
   * Au clavier, tant que la copie n'a pas rattrapé la voix. Au cahier — et
   * partout —, tant que l'élève a appuyé sur « Attends ! » (01/11/2026, voir
   * `suspendreDictee`) : au cahier l'écran ne sait pas où il en est, c'est
   * donc lui qui le dit.
   */
  doitAttendre() {
    // Ce qu'on a glissé en tête de file — un mot à redire, un rappel — passe
    // toujours : c'est l'élève qui l'a demandé, ou c'est pour lui.
    if (this.file[0]?.redite || this.file[0]?.interlude) return false;

    if (this.dicteeSuspendue) return true;
    return this.supportDictee === 'clavier' && !this.copieRattrapee();
  }

  async attendreLaCopie(jeton) {
    while (jeton === this.jeton && this.doitAttendre()) {
      // L'indicateur « ✍️ Écris… » reste allumé tant qu'on l'attend.
      if (!this.attenteCopie) this.surPauseDictee?.(true);
      this.attenteCopie = true;

      // LE RAPPEL À VOIX HAUTE — Camara, le 01/11/2026. Un enfant de CP qui a
      // appuyé sur « Attends ! » peut l'oublier, et ne lit pas forcément
      // l'indicateur : au bout de trente secondes, le professeur le lui dit.
      // Une fois par appui.
      if (this.dicteeSuspendue && !this.minuteurRappel && !this.rappelFait) {
        this.minuteurRappel = setTimeout(() => {
          this.minuteurRappel = null;
          if (jeton !== this.jeton || !this.dicteeSuspendue || !this.attenteCopie || this.enPause) return;

          this.rappelFait = true;
          this.insererEnTete(RAPPEL_ATTENTE, { interlude: true });
          this.finirLecture?.();
        }, RAPPEL_ATTENTE_MS);
      }

      // eslint-disable-next-line no-await-in-loop
      await new Promise((resoudre) => {
        this.finirLecture = () => {
          this.finirLecture = null;
          resoudre();
        };

        if (jeton !== this.jeton) this.finirLecture();
      });
    }

    clearTimeout(this.minuteurRappel);
    this.minuteurRappel = null;

    if (this.attenteCopie) {
      this.attenteCopie = false;
      if (jeton === this.jeton) this.surPauseDictee?.(false);
    }
  }

  /**
   * L'écran dit où en est la copie au clavier : à chaque ligne validée, et
   * quand elle repart à zéro pour une nouvelle dictée.
   *
   * ENTRÉE N'ÉCOURTE LA PAUSE QUE SI L'ÉLÈVE A RATTRAPÉ LA VOIX. Valider le
   * morceau d'avant ne doit pas faire partir le suivant : c'était tout le
   * décalage relevé le 01/11/2026.
   */
  /**
   * « ATTENDS ! » — Camara, le 01/11/2026, pour la dictée au cahier. L'écran
   * n'y voit pas où en est l'enfant : la pause calculée par classe règle le
   * rythme, et ce bouton sert quand il est en retard. Appuyé, le morceau
   * suivant ne part plus — la pause en cours s'achève, puis la voix attend.
   * Relâché (« C'est bon, continue »), elle repart tout de suite : il a fini,
   * le reste de la pause n'a plus d'objet.
   */
  suspendreDictee(oui) {
    this.dicteeSuspendue = Boolean(oui);

    // Le rappel vaut pour CET appui : relâché, il est oublié ; rappuyé, il
    // pourra revenir.
    clearTimeout(this.minuteurRappel);
    this.minuteurRappel = null;
    this.rappelFait = false;

    if (this.dicteeSuspendue) return;

    if (this.attenteCopie) {
      if (!this.doitAttendre()) this.finirLecture?.();
      return;
    }

    this.sauterLaPause();
  }

  /**
   * « REDIS LE MOT » — Camara, le 01/11/2026. Un enfant distrait qui n'a pas
   * entendu « sept » ne pouvait pas le réentendre : le micro est coupé
   * pendant la dictée, et « Attends ! » donne du temps, pas le mot.
   *
   * Le dernier morceau DIT est redit, précédé de « Je répète », avec sa
   * pause d'écriture — sans avancer : il ne compte pas dans ce que la copie
   * doit rattraper, et la dictée reprend ensuite là où elle en était. La
   * pause en cours s'interrompt pour le dire tout de suite.
   *
   * @returns vrai si un morceau a été redemandé
   */
  redireLeMot() {
    const dernier = this.dernierDicte;
    if (!dernier || this.relectureEnCours) return false;

    // L'ordre de la file : « Je répète », puis le mot. On les glisse en tête,
    // le mot d'abord pour que l'annonce passe devant lui.
    this.insererEnTete(dernier.texte, { redite: true, dictee: true, langue: dernier.langue });
    this.insererEnTete(this.dicteeDeMots ? REDITE_MOT : REDITE_PHRASE, { interlude: true, langue: null });

    // Réveille la boucle, qu'elle dorme sur la pause ou sur l'attente.
    if (this.finPauseDictee) {
      this.sauterLaPause();
    } else if (this.attenteCopie) {
      this.finirLecture?.();
    }

    this.demarrer();
    return true;
  }

  /**
   * Glisse un morceau EN TÊTE de la file, sans casser les préchargements :
   * ils sont rangés dans le même ordre que la file (voir `precharger`), on
   * en glisse donc un en tête aussi.
   */
  insererEnTete(texte, { interlude = false, redite = false, dictee = false, langue = null } = {}) {
    const propre = prononcable((texte ?? '').trim(), { langue: this.matiereLangue });
    if (!propre) return;

    const phrase = {
      texte: propre,
      avatar: this.avatar,
      age: this.age,
      dictee,
      langue,
      vitesse: langue ? this.vitesseEcoute : null,
      interlude,
      redite,
    };

    this.file.unshift(phrase);

    const entree = { phrase, promesse: this.charger(phrase, this.jeton), passage: null };
    entree.promesse.then((passage) => { entree.passage = passage; }, () => {});
    this.prechargements.unshift(entree);
  }

  noterCopie(lignes, mots) {
    this.copie = { lignes: lignes ?? 0, mots: mots ?? 0 };

    if (this.dicteeSuspendue || !this.copieRattrapee()) return;

    // La voix l'attendait au-delà de sa pause : elle repart.
    if (this.attenteCopie) {
      this.finirLecture?.();
      return;
    }

    // Il a fini avant la fin de la pause : elle n'a plus d'objet.
    this.sauterLaPause();
  }

  sauterLaPause() {
    // Aucune pause en cours : rien à écourter, et surtout rien à réveiller.
    // Sans ce test, on résoudrait l'attente d'un passage en train de JOUER et
    // on programmerait le suivant par-dessus.
    if (!this.finPauseDictee) return;

    this.finPauseDictee = 0;

    // La boucle dort jusqu'à l'échéance calculée : on la réveille, elle
    // reprend au point suivant et programme la phrase d'après.
    this.finirLecture?.();
  }

  /**
   * Referme le signal et jette les minuteurs en attente.
   *
   * Appelé à l'interruption : sans ça, l'indicateur « écris » resterait
   * affiché après que l'élève a coupé la dictée, ou se rallumerait tout seul
   * une demi-minute plus tard.
   */
  /** Tient l'écran au courant de la lecture d'un passage d'écoute. */
  signalerEcoute(oui, dansMs = 0) {
    clearTimeout(this.minuteurEcoute);
    this.minuteurEcoute = null;
    if (oui === this.ecouteEnCours) return;

    const appliquer = () => {
      this.minuteurEcoute = null;
      this.ecouteEnCours = oui;
      this.surEcoute?.(oui);
    };

    if (dansMs > 0) this.minuteurEcoute = setTimeout(appliquer, dansMs);
    else appliquer();
  }

  /** Tient l'écran au courant de la relecture complète. */
  signalerRelecture(etat) {
    this.relectureEnCours = etat === 'en_cours';
    this.surRelectureDictee?.(etat);

    // La relecture commence : on ne dicte plus mot à mot, les gestes de la
    // dictée (« Attends ! », « Redis le mot ») n'ont plus d'objet.
    if (etat === 'en_cours') this.signalerDictee(false);
  }

  /**
   * LA VOIX DIT À L'ÉCRAN QU'ELLE DICTE — Camara, le 01/11/2026 : « Attends ! »
   * et « Redis le mot » n'apparaissaient pas, la dictée en cours au cahier.
   * L'écran les déduisait de son propre état (« dictée ouverte », « mode
   * choisi »), que la mémoire du navigateur et les rechargements dérèglent.
   * La voix, elle, SAIT : vrai au premier morceau dicté entendu, faux à la
   * relecture ou à l'arrêt. Un fait de cette page, jamais relu d'ailleurs.
   */
  signalerDictee(oui) {
    if (this.dicteeSignalee === oui) return;
    this.dicteeSignalee = oui;
    this.surDicteeEnCours?.(oui);
  }

  viderPausesDictee() {
    this.minuteursPause.forEach(clearTimeout);
    this.minuteursPause = [];
    this.surPauseDictee?.(false);
  }

  /** Attend l'horloge du graphe, en se réveillant si on interrompt. */
  attendreJusqua(instant, jeton) {
    const contexte = this.contexte;
    if (!contexte) return Promise.resolve();

    // GRAPHE ENDORMI, HORLOGE FIGÉE — Camara, le 28/09/2026. Dormir « jusqu'à »
    // un instant d'une horloge qui n'avance pas, morceau après morceau, c'est
    // attendre de plus en plus longtemps à chaque tour : des minutes pour un
    // message de dix secondes, « Le professeur parle » affiché tout du long,
    // sans un son. On attend le réveil du graphe, pas l'heure ; au réveil,
    // tout ce qui est programmé part dans l'ordre.
    if (contexte.state === 'suspended' || contexte.state === 'interrupted') {
      return new Promise((resoudre) => {
        function finir(suite) {
          contexte.removeEventListener?.('statechange', reveil);
          if (this.finirLecture === finir) this.finirLecture = null;
          resoudre(suite);
        }

        // AU RÉVEIL, LE SON PROGRAMMÉ RESTE À JOUER : on attend donc encore jusqu'à
        // l'instant demandé. Sans cela, la reprise après une pause annonçait la fin
        // de la voix en pleine phrase, et le micro se rouvrait sur le professeur.
        function reveil() {
          if (contexte.state !== 'running' && contexte.state !== 'closed') return;
          finir.call(this, this.attendreJusqua(instant, jeton));
        }

        const surReveil = reveil.bind(this);
        const surFin = () => finir.call(this);
        contexte.addEventListener?.('statechange', surReveil);
        this.finirLecture = surFin;

        if (jeton !== this.jeton) {
          surFin();
          return;
        }

        // PERSONNE NE LE RÉVEILLAIT (retour d'une maman, 04/12/2026 : « ils n'entendent plus le professeur »).
        // Le graphe s'endort EN PLEINE PHRASE quand le système lui prend le son — notification, appel, autre onglet
        // ou appli, casque qui se déconnecte ; Safari le met alors « interrupted ». La boucle attendait son réveil,
        // mais rien ne le demandait et le bandeau « clique n'importe où » ne partait qu'au passage SUIVANT, qui ne
        // venait jamais : silence jusqu'à ce que l'enfant quitte la séance. On demande le réveil tout de suite (sans
        // geste, Chrome l'accorde à une page déjà touchée), et s'il ne vient pas, on le dit à l'enfant : son clic
        // réveille le graphe (`reveillerSon`, appelé par l'écran).
        if (!this.enPause) {
          this.reveillerSon();
          setTimeout(() => {
            if (jeton === this.jeton && !this.enPause
              && contexte.state !== 'running' && contexte.state !== 'closed') this.surBlocage?.();
          }, BLOCAGE_CONSTATE_MS);
        }
      });
    }

    const reste = (instant - contexte.currentTime) * 1000;
    if (reste <= 0) return Promise.resolve();

    return new Promise((resoudre) => {
      const minuteur = setTimeout(() => {
        // Armé avant la pause, ce minuteur ignore que l'horloge s'est figée entre-temps.
        if (this.enPause) resoudre(this.attendreJusqua(instant, jeton));
        else resoudre();
      }, reste);

      // Une interruption périme le jeton : on ne laisse pas la boucle dormir
      // jusqu'au bout d'un passage qu'on vient de couper.
      this.finirLecture = () => {
        clearTimeout(minuteur);
        this.finirLecture = null;
        resoudre();
      };

      if (jeton !== this.jeton) this.finirLecture();
    });
  }

  /**
   * La sortie commune, créée à la demande.
   *
   * Gain à 1 : rigoureusement transparent. Elle n'existe que pour donner un
   * point de branchement au magnétophone de diagnostic.
   */
  obtenirSortie(contexte) {
    if (this.sortie) return this.sortie;

    this.sortie = contexte.createGain();

    // ------------------------------------------------------------------
    // LE FILTRE QUI FAIT TAIRE LES BIPS.
    // ------------------------------------------------------------------
    //
    // LE DÉFAUT N'EST PAS DANS NOTRE CODE. Mesuré en redemandant la même
    // phrase au fournisseur, PCM brut, sans passer par le navigateur : la
    // sortie de `gpt-4o-mini-tts` contient des oscillations violentes d'un
    // échantillon au suivant — jusqu'à 0,76 d'amplitude, autour de 6,5 et
    // 8,3 kHz. À 24 kHz d'échantillonnage, c'est le voisinage de Nyquist.
    // Large bande, très bref : on l'entend comme un « bip » sec, au milieu
    // des mots, sans régularité.
    //
    // COMBIEN : 10 886 sauts francs sur sept secondes de parole. Le même
    // texte par `tts-1` en donne 173.
    //
    // POURQUOI FILTRER PLUTÔT QUE CHANGER DE MODÈLE. `tts-1` est propre,
    // mais il ignore le paramètre `instructions` — celui qui fait ralentir
    // le professeur pour une dictée et adapter son ton à l'âge de l'élève.
    // On ne troque pas la pédagogie contre le silence.
    //
    // POURQUOI 7 kHz, ET PAS AILLEURS. Mesuré coupure par coupure sur le
    // même audio : 8 kHz laisse encore 16 % des sauts, 7 kHz en laisse 1 %,
    // et descendre plus bas n'enlève plus rien. La parole, elle, tient
    // entièrement sous 7 kHz — seules les sifflantes perdent un peu de
    // brillance, et personne ne remarque cela sur une voix de professeur.
    //
    // DEUX FILTRES EN CASCADE, pas un. Un biquad seul descend de 12 dB par
    // octave : à 8 kHz il ne retire que la moitié de ce qui gêne. Deux en
    // série doublent la pente, et c'est cette configuration-là que la
    // mesure ci-dessus valide.
    const premier = contexte.createBiquadFilter();
    premier.type = "lowpass";
    premier.frequency.value = COUPURE_HZ;

    const second = contexte.createBiquadFilter();
    second.type = "lowpass";
    second.frequency.value = COUPURE_HZ;

    this.sortie.connect(premier).connect(second).connect(contexte.destination);

    // L'INDICATEUR DE VOIX ÉCOUTE LA SORTIE, SANS LA TOUCHER — voir `niveau`.
    // Une branche de plus sur le même point, qui ne va nulle part : rien de
    // ce qui s'entend n'y passe.
    if (typeof contexte.createAnalyser === 'function') {
      this.analyseur = contexte.createAnalyser();
      this.analyseur.fftSize = 256;
      this.sortie.connect(this.analyseur);
    }

    return this.sortie;
  }

  /**
   * LA SORTIE SANS FILTRE, POUR LES SONS DE LA BANQUE — Camara, le 05/11/2026 :
   * « en cours il y a un traitement bizarre qui change la qualité ». Le filtre
   * à 7 kHz a été posé contre les bips d'une voix OpenAI ; il s'appliquait aussi
   * aux syllabes écoutées et validées une par une. L'indicateur de voix reste
   * branché : les ondes de l'avatar bougent comme d'habitude.
   */
  obtenirSortieDirecte(contexte) {
    this.obtenirSortie(contexte);
    if (this.sortieDirecte) return this.sortieDirecte;

    this.sortieDirecte = contexte.createGain();
    this.sortieDirecte.connect(contexte.destination);
    if (this.analyseur) this.sortieDirecte.connect(this.analyseur);

    return this.sortieDirecte;
  }

  /**
   * LE NIVEAU DE LA VOIX, À L'INSTANT — Camara, le 04/10/2026 : « une petite
   * animation qui montre que le professeur parle, comme un indicateur de
   * mouvement de voix ». Les ondes de l'avatar bougeaient en boucle, sans
   * rapport avec ce qui se disait, et s'allumaient sur le TEXTE qui arrivait.
   * Elles suivent maintenant le son réel : hautes sur une syllabe, à plat
   * dans un silence.
   *
   * Entre 0 et 1. Null tant qu'aucun son n'est passé par le lecteur — la voix
   * du navigateur, par exemple, ne traverse pas ce graphe : l'écran garde
   * alors son animation d'avant.
   */
  niveau() {
    if (!this.analyseur) return null;

    const taille = this.analyseur.fftSize;
    if (!this.echantillonsNiveau) this.echantillonsNiveau = new Uint8Array(taille);

    this.analyseur.getByteTimeDomainData(this.echantillonsNiveau);

    let somme = 0;
    for (let i = 0; i < taille; i += 1) {
      const e = (this.echantillonsNiveau[i] - 128) / 128;
      somme += e * e;
    }

    // Une voix parlée tourne autour de 0,05 à 0,25 en valeur efficace : le
    // facteur l'étale sur toute la hauteur des ondes.
    return Math.min(1, Math.sqrt(somme / taille) * 4);
  }
  jouerAudio(url, jeton) {
    return new Promise((resoudre) => {
      const audio = new Audio(url);
      this.audio = audio;

      // `fini` garde la résolution unique : `ended` et `error` peuvent tomber
      // tous les deux, et arreter() peut appeler la poignée en plus.
      let fini = false;
      const finir = () => {
        if (fini) return;
        fini = true;

        URL.revokeObjectURL(url);
        if (this.audio === audio) this.audio = null;
        if (this.finirLecture === finir) this.finirLecture = null;
        resoudre();
      };

      this.finirLecture = finir;
      audio.onended = finir;
      audio.onerror = finir;

      audio.onplaying = () => {
        if (this.debutAttente === null) return;

        const delai = Math.round(performance.now() - this.debutAttente);
        this.debutAttente = null;
        this.surDelai?.(delai);

        if (process.env.NODE_ENV !== 'production') {
          console.info(`[voix] première syllabe après ${delai} ms`);
        }
      };

      audio.play().catch((erreur) => {
        // Lecture refusée faute d'interaction utilisateur : le navigateur
        // bloque l'audio tant que la page n'a pas été cliquée. Un rechargement
        // direct sur l'URL du cours suffit à tomber dedans.
        this.surBlocage?.(erreur);
        finir();
      });

      // Interruption : arreter() a changé le jeton pendant le chargement.
      if (jeton !== this.jeton) {
        audio.pause();
        finir();
      }
    });
  }

  parlerNavigateur(phrase, jeton) {
    const texte = phrase?.texte ?? '';
    return new Promise((resoudre) => {
      if (!navigateurSupporte) {
        resoudre();
        return;
      }

      let fini = false;
      let garde = null;
      const finir = () => {
        if (fini) return;
        fini = true;
        clearTimeout(garde);
        if (this.finirLecture === finir) this.finirLecture = null;
        resoudre();
      };

      const enonce = new SpeechSynthesisUtterance(texte);
      const { voix, plusGrave } = choisirVoix(this.avatar);

      if (voix) enonce.voice = voix;
      if (plusGrave) enonce.pitch = 0.7;
      enonce.lang = voix?.lang ?? 'fr-FR';
      // La vitesse choisie s'applique aussi à la voix de repli : elle ne sait
      // pas lire une consigne, mais elle sait changer de débit.
      //
      // LE MÊME DÉBIT POUR TOUS LES ÂGES — Camara, le 28/09/2026 : la voix de
      // repli ralentissait les moins de douze ans (0,85 puis 0,95). Plus
      // maintenant : une conversation, à vitesse de conversation.
      enonce.rate = 1.05 * facteurNavigateur(phrase?.vitesse);

      enonce.onend = finir;
      enonce.onerror = finir;

      if (jeton !== this.jeton) {
        finir();
        return;
      }

      // Même poignée que pour l'audio serveur : `speechSynthesis.cancel()`
      // est censé émettre `end`, mais ne le fait pas de façon fiable selon
      // les navigateurs. On ne dépend pas de sa bonne volonté.
      this.finirLecture = finir;

      // Et pas davantage de son `end` : voir GARDE_NAVIGATEUR_MS.
      const surGarde = () => {
        if (fini) return;

        // En pause, la voix du navigateur n'a pas de raison de finir.
        if (this.enPause) {
          garde = setTimeout(surGarde, 1000);
          return;
        }

        if (process.env.NODE_ENV !== 'production') {
          console.warn('[voix] la voix du navigateur n’a jamais fini : on passe à la suite.');
        }
        try { window.speechSynthesis.cancel(); } catch { /* moteur déjà arrêté */ }
        finir();
      };

      garde = setTimeout(surGarde, GARDE_NAVIGATEUR_MS + texte.length * MS_PAR_CARACTERE_NAVIGATEUR);

      window.speechSynthesis.speak(enonce);
    });
  }

  /**
   * LA PAUSE DU COURS — Camara, le 03/11/2026. La voix se fige au milieu de sa
   * syllabe et reprend au même endroit : c'est toute la différence avec
   * `arreter`, qui jette ce qui restait à dire.
   *
   * L'HORLOGE DU GRAPHE S'ARRÊTE AVEC LUI : tout ce qui est programmé attend, dans
   * l'ordre, y compris les silences de dictée, qui sont du temps audio. La réponse
   * encore en route continue d'arriver et s'empile.
   */
  mettreEnPause() {
    this.enPause = true;

    this.contexte?.suspend?.()?.catch?.(() => {});
    this.audio?.pause?.();

    if (navigateurSupporte) {
      try { window.speechSynthesis.pause(); } catch { /* moteur déjà arrêté */ }
    }
  }

  reprendreApresPause() {
    if (!this.enPause) return;
    this.enPause = false;

    // Reprendre est un clic : le navigateur accepte le réveil, même après un
    // rechargement où il aurait refusé.
    this.contexte?.resume?.()?.catch?.(() => this.surBlocage?.());
    this.audio?.play?.()?.catch?.(() => this.surBlocage?.());

    if (navigateurSupporte) {
      try { window.speechSynthesis.resume(); } catch { /* moteur déjà arrêté */ }
    }

    this.libererLaReprise();
  }

  /**
   * Réveille le graphe audio endormi par le navigateur (04/12/2026). Appelé au clic de l'enfant et au retour sur
   * l'onglet : un geste sur la page fait accepter `resume()` partout. Jamais en pause : là, le sommeil est voulu.
   */
  reveillerSon() {
    const contexte = this.contexte;
    if (!contexte || this.enPause) return;
    if (contexte.state === 'suspended' || contexte.state === 'interrupted') {
      contexte.resume?.()?.catch?.(() => {});
    }
  }

  attendreLaReprise() {
    return new Promise((resoudre) => { this.repriseAttendue.push(resoudre); });
  }

  libererLaReprise() {
    const enAttente = this.repriseAttendue;
    this.repriseAttendue = [];
    enAttente.forEach((resoudre) => resoudre());
  }

  /** Coupe net : changement de page, ou l'élève reprend la parole. */
  arreter() {
    this.jeton += 1; // périme la boucle en cours

    // Une boucle qui attendait la fin de la pause s'en va : son jeton est périmé.
    this.libererLaReprise();

    // La dictée s'arrête avec la voix : ses boutons disparaissent.
    this.signalerDictee(false);

    // Un « Attends ! » resté appuyé ne doit pas figer la dictée suivante, ni
    // son rappel tomber au milieu d'autre chose.
    this.dicteeSuspendue = false;
    clearTimeout(this.minuteurRappel);
    this.minuteurRappel = null;
    this.rappelFait = false;

    // Une relecture coupée ne reprendra pas : l'écran doit le savoir, sans
    // quoi il annoncerait une relecture qui n'a plus lieu.
    if (this.relectureEnCours) this.signalerRelecture('interrompue');

    // Un passage coupé ne se lit plus : le micro revient à l'élève.
    this.signalerEcoute(false);

    // L'indicateur de dictée tombe avec le reste : il annonce une attente qui
    // n'aura pas lieu.
    this.viderPausesDictee();

    // Une consigne coupée n'annonce plus rien : c'est l'écran qui libère l'image.
    clearTimeout(this.minuteurConsigne);
    this.minuteurConsigne = null;

    // Le filet doit tomber avec le reste : sinon il se déclencherait après
    // l'interruption et prononcerait la fin de la phrase qu'on vient de couper.
    clearTimeout(this.minuteurGroupe);
    this.minuteurGroupe = null;
    clearTimeout(this.minuteurReserve);
    this.minuteurReserve = null;

    this.tampon = '';
    this.groupe = '';
    this.premierGroupe = true;
    this.file = [];
    this.actif = false;
    this.prechargements = [];
    this.enCours = null;
    this.debutAttente = null;

    // Tout ce qui est déjà programmé dans la carte son doit être coupé : sans
    // ça, le professeur continuerait à parler pendant l'avance de
    // programmation alors que l'élève vient de l'interrompre.
    // LE FONDU DE COUPURE : QUINZE MILLISECONDES.
    //
    // Assez long pour qu'il n'y ait plus de marche dans le signal, assez
    // court pour qu'on n'entende aucune traîne — l'élève qui coupe la
    // parole doit avoir le sentiment que le professeur se tait net.
    //
    // On arrête la source APRÈS le fondu, pas pendant : l'arrêter tout de
    // suite rendrait le fondu inutile, puisque le son serait déjà coupé.
    const maintenant = this.contexte?.currentTime ?? 0;
    const FONDU = 0.015;

    this.sources.forEach((source) => {
      try {
        const robinet = source.robinet;

        if (robinet) {
          // On repart de la valeur courante et non de 1 : un morceau déjà
          // en train de s'éteindre remonterait sinon au maximum avant de
          // redescendre, ce qui produirait le claquement même qu’on évite.
          robinet.gain.cancelScheduledValues(maintenant);
          robinet.gain.setValueAtTime(robinet.gain.value, maintenant);
          robinet.gain.linearRampToValueAtTime(0, maintenant + FONDU);
          source.stop(maintenant + FONDU + 0.005);
        } else {
          source.stop();
        }
      } catch { /* déjà terminée */ }
    });
    this.sources.clear();
    this.prochaineFin = 0;

    // Et les téléchargements en vol, pour la même raison : ce qu'ils
    // rapporteraient ne sera pas prononcé. Couper libère aussi la boucle
    // suspendue sur son prochain morceau, qui sans ça n'en verrait jamais la
    // fin et resterait en attente pour toute la séance.
    this.passages.forEach((passage) => passage.interrompre());
    this.passages.clear();

    // Les deux drapeaux tombent ICI, et pas dans la boucle. La boucle ne peut
    // plus s'en charger : elle est suspendue sur la lecture qu'on interrompt,
    // et une pause n'émet aucun événement de fin. C'est exactement ce qui
    // laissait `enLecture` à vrai pour toujours et rendait le professeur muet
    // pour le reste de la séance.
    this.enLecture = false;

    if (this.audio) {
      this.audio.pause();
      this.audio = null;
    }

    if (navigateurSupporte) window.speechSynthesis.cancel();

    // Débloque la boucle suspendue. Elle constatera que le jeton a changé et
    // se retirera sans toucher aux drapeaux qu'on vient de poser.
    const finir = this.finirLecture;
    this.finirLecture = null;
    finir?.();
  }
}

export const voixService = {
  // La lecture d'un flux audio est universelle ; c'est le repli navigateur qui
  // ne l'est pas. Le service reste donc toujours utilisable.
  supporte: true,
  creerLecteur: () => new Lecteur(),
};
