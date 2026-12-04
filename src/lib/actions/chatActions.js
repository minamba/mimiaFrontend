export const CONVERSATION_OPEN_REQUEST = 'CONVERSATION_OPEN_REQUEST';
export const CONVERSATION_OPEN_SUCCESS = 'CONVERSATION_OPEN_SUCCESS';
export const CONVERSATION_OPEN_FAILURE = 'CONVERSATION_OPEN_FAILURE';

export const MESSAGES_LOAD_SUCCESS = 'MESSAGES_LOAD_SUCCESS';

export const MESSAGE_SEND_REQUEST = 'MESSAGE_SEND_REQUEST';
export const MESSAGE_SEND_FAILURE = 'MESSAGE_SEND_FAILURE';

/** L'agent prend la parole en premier : aucun message élève n'est affiché. */
export const ACCUEIL_REQUEST = 'ACCUEIL_REQUEST';
export const ANNONCE_REQUEST = 'ANNONCE_REQUEST';

/** @param type 'fin-proche' | 'fin' */
export const annoncer = (conversationId, type) => ({
  type: ANNONCE_REQUEST,
  payload: { conversationId, annonce: type },
});

/** Fragment reçu du flux SSE. */
/**
 * LE PROFESSEUR QUI SE FIGE (04/12/2026) : la connexion de la réponse est morte sans se fermer (voir `FLUX_MUET_MS`).
 * PROF_REVIENT : un nouvel essai automatique part (« Le professeur revient… »).
 * PROF_SILENCIEUX : le nouvel essai a échoué aussi ; l'écran propose « Relancer », qui redispatche l'action gardée.
 * REPONSE_RECUPEREE : le serveur avait bien fini sa réponse, seule la connexion s'était perdue ; on la reprend
 * dans l'historique au lieu de la redemander (aucun appel au modèle).
 */
export const PROF_REVIENT = 'PROF_REVIENT';
/**
 * DÉLAIS COURTS (Min's, 04/12/2026) : 5 s sans un octet, la connexion est LENTE (payload vrai) — le bandeau
 * « <Prof> revient… » s'affiche sans rien relancer ; un octet revient, il s'efface (payload faux).
 */
export const PROF_LENT = 'PROF_LENT';
export const PROF_SILENCIEUX = 'PROF_SILENCIEUX';
export const REPONSE_RECUPEREE = 'REPONSE_RECUPEREE';

export const MESSAGE_DELTA = 'MESSAGE_DELTA';
/** Fin du flux : la réponse en cours devient un message définitif. */
export const MESSAGE_DONE = 'MESSAGE_DONE';

/**
 * LE VERDICT POSÉ PAR LE SERVEUR SUR LE MESSAGE DE L'ÉLÈVE — signalement #49 (20/11/2026) : une lecture d'image TAPÉE
 * au clavier est jugée au serveur, qui renvoie `{ sonJuste, contenu }` avant la réponse. La bulle de l'élève dit alors
 * « Bonne lecture » ou « On réessaie », comme au micro.
 */
export const VERDICT_ELEVE = 'VERDICT_ELEVE';

/** Le forfait de la famille est épuisé : l'agent n'a pas pris la parole. */
export const QUOTA_EPUISE = 'QUOTA_EPUISE';

export const CHAT_RESET = 'CHAT_RESET';

/**
 * LE FORFAIT À LA SECONDE PRÈS — Camara, le 16/10/2026 : essai ou formule
 * payante, le cours est coupé net quand les heures tombent à zéro, ni avant ni
 * après. `ECHEANCE_FORFAIT` porte `{ le, motif }` — l'instant (ms) et le motif
 * de la coupure (EssaiEpuise, PotEpuise, PlafondEnfant) —, relu au début de
 * chaque tour du professeur. `FORFAIT_ATTEINT` coupe la séance net : la
 * génération en cours est annulée, la séance se ferme.
 */
export const ECHEANCE_FORFAIT = 'ECHEANCE_FORFAIT';
export const FORFAIT_ATTEINT = 'FORFAIT_ATTEINT';

/**
 * Ouvre (ou crée) la conversation d'un élève pour une matière.
 *
 * @param seanceFinie la séance était DÉJÀ terminée au chargement de la page.
 *   Le professeur ne prend alors pas la parole : voir le saga.
 * @param dureeChoisieMinutes la durée choisie par l'élève pour cette séance
 *   (voir DUREES dans GrilleMatieres.js), transmise à l'accueil pour
 *   qu'elle rejoigne le compte rendu écrit à la conclusion de cette séance.
 * @param controleId le contrôle que l'élève vient préparer, quand il est
 *   arrivé par « Préparer ce contrôle ». Le professeur ouvre alors dessus au
 *   lieu de le proposer.
 * @param mode d'où vient l'élève : 'controle', 'bilan', 'examen', ou `null`
 *   pour un cours normal. Le professeur ne parle que de ce qui correspond au
 *   bouton cliqué — voir `ModesSeance` côté serveur, qui revérifie tout.
 * @param epreuveCode l'épreuve d'examen préparée, en mode 'examen'.
 */
export const ouvrirConversation = (
  eleveId, matiereId, seanceFinie = false, dureeChoisieMinutes = null, controleId = null,
  mode = null, epreuveCode = null, nouvelleSeance = false,
) => ({
  type: CONVERSATION_OPEN_REQUEST,
  payload: {
    eleveId, matiereId, seanceFinie, dureeChoisieMinutes, controleId, mode, epreuveCode, nouvelleSeance,
  },
});

/**
 * @param secondesRestantes temps restant dans la séance, tenu par le
 *   navigateur. Le serveur ne le connaît pas : il ignore la durée choisie et
 *   l'heure de départ.
 * @param piecesJointes les aperçus minimaux ({ id, estImage, nomFichier }) des
 *   pièces déjà déposées, dans l'ordre, pour que la bulle de l'élève les
 *   affiche tout de suite — toutes, pas seulement la première
 *   — sans lui, elle restait vide jusqu'au rechargement de la page, seul
 *   moment où le serveur redonne le vrai message avec sa pièce jointe.
 */
/*
 * @param ditAuMicro vrai quand le texte vient de la reconnaissance vocale (29/11/2026) : en cours de langue, le
 *   serveur dit alors au professeur de juger le SON de la réponse, pas son orthographe. Tapé = faux.
 * @param sonJuste le verdict de la voix (04/11/2026) : vrai ou faux quand ce tour
 *   est un son demandé par le professeur et jugé par le serveur, null sinon. La
 *   bulle écrit alors « Bonne prononciation » ou « On réessaie » à la place du texte.
 */
export const envoyerMessage = (
  conversationId, contenu, secondesRestantes = null, pieceJointeIds = null, piecesJointes = null,
  vitesseEcoute = null, sonJuste = null, ditAuMicro = false,
) => ({
  type: MESSAGE_SEND_REQUEST,
  payload: {
    conversationId, contenu, secondesRestantes, pieceJointeIds, piecesJointes, vitesseEcoute, sonJuste, ditAuMicro,
  },
});

export const resetChat = () => ({ type: CHAT_RESET });

export const forfaitAtteint = (motif) => ({ type: FORFAIT_ATTEINT, payload: motif });
