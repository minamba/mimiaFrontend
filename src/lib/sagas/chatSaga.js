import {
  call, cancel, fork, put, select, take, takeLatest, takeMaybe,
} from 'redux-saga/effects';
import { eventChannel, END } from 'redux-saga';
import { lignesIncomprises } from '../figureGeo';
import {
  getConversations,
  creerConversation,
  getMessages,
  getEtatEnvoi,
  nouvelEnvoiId,
  delaisFlux,
  envoyerMessageStream,
  accueilStream,
  annonceStream,
} from '../api/chatApi';
import {
  CONVERSATION_OPEN_REQUEST,
  CONVERSATION_OPEN_SUCCESS,
  CONVERSATION_OPEN_FAILURE,
  MESSAGES_LOAD_SUCCESS,
  MESSAGE_SEND_REQUEST,
  MESSAGE_SEND_FAILURE,
  MESSAGE_DELTA,
  MESSAGE_DONE,
  VERDICT_ELEVE,
  ACCUEIL_REQUEST,
  CHAT_RESET,
  ANNONCE_REQUEST,
  QUOTA_EPUISE,
  ECHEANCE_FORFAIT,
  FORFAIT_ATTEINT,
  PROF_REVIENT,
  PROF_LENT,
  PROF_SILENCIEUX,
  REPONSE_RECUPEREE,
} from '../actions/chatActions';

/** Interne à cette saga : la connexion de la réponse est morte (voir `FluxMuet` dans chatApi). Jamais dispatché. */
const FLUX_MUET = '@@chat/FLUX_MUET';

/**
 * Ouvre la conversation de l'élève pour cette matière, ou la crée si c'est
 * la première fois. On réutilise la conversation existante plutôt que d'en
 * créer une par visite : sinon l'historique — donc la mémoire de l'agent —
 * repartirait de zéro à chaque ouverture.
 */
function* ouvrirConversationSaga(action) {
  const {
    eleveId, matiereId, seanceFinie, dureeChoisieMinutes, controleId,
    mode = null, epreuveCode = null, nouvelleSeance = false,
  } = action.payload;

  try {
    const existantes = yield call(getConversations, eleveId);
    let conversation = existantes.data.find((c) => c.matiereId === matiereId);

    if (!conversation) {
      const creee = yield call(creerConversation, { eleveId, matiereId });
      conversation = creee.data;
    }

    yield put({ type: CONVERSATION_OPEN_SUCCESS, payload: conversation });

    const messages = yield call(getMessages, conversation.id);
    yield put({ type: MESSAGES_LOAD_SUCCESS, payload: messages.data });

    // L'agent prend la parole en premier — première séance comme retour. C'est
    // le serveur qui tranche : lui seul sait depuis combien de temps l'élève
    // est parti. Décider ici obligerait à dupliquer cette règle.
    //
    // SAUF SUR UNE SÉANCE DÉJÀ TERMINÉE, et cette exception-là ne peut venir
    // que du navigateur : le serveur ignore la durée choisie et l'heure de
    // départ, il ne peut pas savoir que le temps est écoulé.
    //
    // Sans elle, recharger une séance finie déclenchait un accueil — « on
    // reprend là où on s'était arrêtés » — sur un cours qui n'a pas repris. Et
    // chaque rechargement était un appel au modèle facturé, autant de fois que
    // l'élève appuyait sur F5.
    if (!seanceFinie) {
      yield put({
        type: ACCUEIL_REQUEST,
        payload: {
          conversationId: conversation.id, dureeChoisieMinutes, controleId, mode, epreuveCode, nouvelleSeance,
        },
      });
    }
  } catch (error) {
    yield put({
      type: CONVERSATION_OPEN_FAILURE,
      payload: "Impossible d'ouvrir la conversation.",
    });
  }
}

/**
 * Transforme le flux SSE en canal redux-saga.
 *
 * C'est le pont indispensable : `call()` attend une promesse qui se résout une
 * fois, alors qu'un flux émet N fois. Un eventChannel permet de faire un `take`
 * à chaque fragment et de dispatcher au fil de l'eau.
 */
function creerCanalStream(
  conversationId, contenu, annonce, secondesRestantes, pieceJointeIds, dureeChoisieMinutes,
  controleId, mode, epreuveCode, vitesseEcoute, sonJuste = null, figureIncomprise = null,
  nouvelleSeance = false, ditAuMicro = false, envoiId = null, muetMs = null,
) {
  return eventChannel((emit) => {
    const controller = new AbortController();

    /**
     * Le canal est-il déjà refermé ?
     *
     * Annuler la saga referme le canal PUIS interrompt la requête. La promesse
     * du flux se rejette alors avec une AbortError, et sa gestion tentait
     * d'émettre sur un canal qui n'existait plus — d'où l'écran rouge
     * « signal is aborted without reason ». Rien n'était cassé : c'était le
     * bruit d'une annulation normale, mais il s'affichait comme une panne.
     */
    let ferme = false;
    const emettre = (evenement) => {
      if (!ferme) emit(evenement);
    };

    const options = {
      signal: controller.signal,
      onDelta: (texte) => emettre({ type: MESSAGE_DELTA, payload: texte }),
      onQuota: (motif) => emettre({ type: QUOTA_EPUISE, payload: motif }),
      // L'instant est calculé ICI, à la réception : le réducteur reste pur.
      onEcheance: (secondes, motif) => emettre({
        type: ECHEANCE_FORFAIT,
        payload: { le: Date.now() + Math.max(0, secondes) * 1000, motif },
      }),
      onErreur: (message) => emettre({ type: MESSAGE_SEND_FAILURE, payload: message }),
      // Une lecture tapée, jugée au serveur (#49) : la bulle de l'élève prend le verdict.
      onVerdict: (juste, texte) => emettre({ type: VERDICT_ELEVE, payload: { sonJuste: juste, contenu: texte } }),
      // Connexion lente (5 s sans un octet) : bandeau « <Prof> revient… », rien n'est relancé (04/12/2026).
      onLent: (lent) => emettre({ type: PROF_LENT, payload: lent }),
      // Le nouvel essai est jugé mort plus tôt (7 s au lieu de 10) : « Relancer » vers 20 s (#128).
      ...(muetMs ? { muetMs } : {}),
    };

    // Trois façons pour l'agent de prendre la parole : sur un message de
    // l'élève, à l'ouverture de la séance, ou parce que l'horloge le demande.
    let flux;
    if (annonce) flux = annonceStream(conversationId, annonce, options);
    else if (contenu === null) {
      flux = accueilStream(
        conversationId, options, dureeChoisieMinutes, controleId, mode, epreuveCode, nouvelleSeance,
      );
    }
    // Le temps restant n'accompagne que le message de l'élève : les annonces
    // portent déjà l'échéance dans leur type, et l'accueil ouvre la séance.
    else {
      flux = envoyerMessageStream(
        conversationId, contenu,
        {
          ...options, secondesRestantes, pieceJointeIds, vitesseEcoute, sonJuste, figureIncomprise, ditAuMicro, envoiId,
        },
      );
    }

    flux
      .then(() => {
        emettre({ type: MESSAGE_DONE });
        emettre(END);
      })
      .catch((error) => {
        // AbortError = l'élève a coupé la parole, ou a changé de page. C'est
        // le déroulement normal d'une interruption, pas une panne.
        // FluxMuet = la connexion est morte sans se fermer : la saga relance (04/12/2026).
        if (error?.name === 'FluxMuet') {
          emettre({ type: FLUX_MUET });
        } else if (error?.name !== 'AbortError') {
          emettre({
            type: MESSAGE_SEND_FAILURE,
            payload: 'La connexion a été interrompue, veuillez réessayer.',
          });
        }
        emettre(END);
      });

    // Appelé quand la saga est annulée (changement de page, nouvelle requête) :
    // coupe la génération côté serveur au lieu de la laisser tourner.
    return () => {
      ferme = true;
      controller.abort();
    };
  });
}

function* envoyerMessageSaga(action) {
  const {
    conversationId, contenu = null, annonce = null,
    secondesRestantes = null, pieceJointeIds = null, dureeChoisieMinutes = null,
    controleId = null, mode = null, epreuveCode = null, vitesseEcoute = null, sonJuste = null,
    nouvelleSeance = false, ditAuMicro = false, relance = false,
  } = action.payload;

  // LA FIGURE QUE L'ÉCRAN N'A PAS PU DESSINER (11/11/2026) : lue dans le dernier message du professeur, renvoyée avec
  // le message de l'élève. Seulement pour un message de l'élève : une annonce ou un accueil n'en a pas besoin.
  let figureIncomprise = null;
  if (contenu !== null && !annonce) {
    const messages = yield select((etat) => etat?.chat?.messages ?? []);
    const dernierProf = [...messages].reverse().find((m) => m.role === 'assistant');
    const lignes = lignesIncomprises(dernierProf?.contenu ?? '');
    if (lignes.length > 0) figureIncomprise = lignes;
  }

  // UN MESSAGE ENVOYÉ DEUX FOIS APRÈS UNE COUPURE (#128, retest d'Adam du 04/12/2026) : chaque message de l'élève
  // reçoit un identifiant d'envoi, REPRIS tel quel par le nouvel essai et par « Relancer » (il voyage dans l'action
  // gardée par PROF_SILENCIEUX). Le serveur rejoue alors la réponse déjà produite au lieu d'enregistrer le message
  // une 2e fois et de payer une 2e réponse. Accueil et annonces n'ont pas de message élève : pas d'identifiant.
  const envoiId = contenu !== null && !annonce ? (action.payload.envoiId ?? nouvelEnvoiId()) : null;

  const args = [
    conversationId, contenu, annonce, secondesRestantes, pieceJointeIds, dureeChoisieMinutes,
    controleId, mode, epreuveCode, vitesseEcoute, sonJuste, figureIncomprise, nouvelleSeance, ditAuMicro, envoiId,
  ];
  const argsRelance = [...args, delaisFlux.FLUX_MUET_RELANCE_MS];

  // LE PROFESSEUR QUI SE FIGE (retour d'une maman, 04/12/2026) : « la conversation se figeait, ils n'entendent plus
  // le professeur » ; un enfant attendait, l'autre devait quitter la séance et revenir. La connexion de la réponse
  // mourait sans se fermer et rien ne la relançait. Désormais :
  //   1. le serveur a peut-être fini sa réponse : on la reprend dans l'historique (aucun appel au modèle) ;
  //   2. sinon, UN nouvel essai automatique (« Le professeur revient… ») ;
  //   3. s'il échoue aussi, l'écran propose « Relancer », qui redispatche cette même action.
  // Les réponses déjà à l'écran. PAS les identifiants : un message reçu en flux garde un id négatif jusqu'au
  // rechargement, seul le compte dit si le serveur en a enregistré une de plus.
  const reponsesAvant = yield select((etat) => (etat?.chat?.messages ?? []).filter((m) => m.role === 'assistant').length);

  if (relance && (yield call(recupererReponse, conversationId, reponsesAvant, envoiId))) return;

  if (!(yield call(jouerFlux, args))) return;
  if (yield call(recupererReponse, conversationId, reponsesAvant, envoiId)) return;

  yield put({ type: PROF_REVIENT });
  if (!(yield call(jouerFlux, argsRelance))) return;
  if (yield call(recupererReponse, conversationId, reponsesAvant, envoiId)) return;

  yield put({
    type: PROF_SILENCIEUX,
    payload: { type: action.type, payload: { ...action.payload, relance: true, ...(envoiId ? { envoiId } : {}) } },
  });
}

/** Le serveur ne renvoie que les 30 derniers messages (AgentPedagogiqueService.PlancherHistorique). */
export const PLANCHER_HISTORIQUE = 30;

/** Joue un flux jusqu'au bout. Rend vrai si la connexion est morte en route (FluxMuet). */
function* jouerFlux(args) {
  const canal = yield call(creerCanalStream, ...args);
  let muet = false;

  try {
    // `takeMaybe` et non `take` : avec `take`, END termine la saga qui le reçoit ET celle qui l'a appelée, et
    // l'essai suivant ne partirait jamais.
    for (;;) {
      const evenement = yield takeMaybe(canal);
      if (evenement === END) break;
      if (evenement.type === FLUX_MUET) muet = true;
      else yield put(evenement);
    }
  } finally {
    canal.close();
  }

  return muet;
}

/**
 * Le serveur a-t-il quand même enregistré la réponse du professeur ? Si oui, on recharge l'historique et on s'arrête
 * là : redemander coûterait un appel au modèle et doublerait la réponse.
 *
 * #128 (retest d'Adam, 04/12/2026) : on comptait « réponses du serveur > réponses à l'écran ». Or l'historique ne
 * renvoie que les 30 DERNIERS messages, l'écran garde toute la séance : passé 30 messages, le compte du serveur ne
 * dépasse jamais celui de l'écran, et la réponse produite pendant la coupure n'était jamais reconnue → message renvoyé,
 * doublé en base, payé deux fois. Désormais :
 *   - un message de l'élève (identifiant d'envoi) : on ne recharge JAMAIS l'historique (il est tronqué à 30 et
 *     remplacerait tout l'écran). Nouvel essai avec le même envoiId : le serveur rejoue la réponse s'il l'a (« fini »),
 *     attend le 1er essai (« en_cours ») ou génère (« inconnu ») — jamais de 2e génération. L'état sert seulement à
 *     reconnaître une API plus ancienne (route absente → repli sur le compte) ;
 *   - accueil / annonce, ou serveur sans cette route : le compte, SEULEMENT si l'historique est complet (moins de
 *     30 messages : il contient alors toute la séance, le remplacer ne fait rien disparaître) — sinon il ne prouve
 *     rien, et le nouvel essai décide.
 * Délai court (1,5 s) : si le réseau est encore coupé, inutile d'attendre, le nouvel essai le dira.
 */
export function* recupererReponse(conversationId, reponsesAvant, envoiId = null) {
  const options = { timeout: delaisFlux.RELECTURE_MS };
  try {
    if (envoiId) {
      let etat = null;
      try {
        etat = (yield call(getEtatEnvoi, conversationId, envoiId, options))?.data?.etat ?? null;
      } catch (erreur) {
        // Pas de réponse du tout (réseau coupé, délai dépassé) : rien à relire, le nouvel essai le dira.
        if (!erreur?.response) return false;
        // Le serveur a répondu mais ne connaît pas la route (API plus ancienne) : on retombe sur le compte.
      }
      // « fini » comme « en_cours » ou « inconnu » : le nouvel essai repart avec le MÊME envoiId. Si la réponse
      // existe, le serveur la REJOUE (0 jeton, rien en base) et la bulle s'AJOUTE à l'écran. Surtout pas de
      // rechargement de l'historique ici (contrôle d'Ismail, #128) : il ne rend que les 30 derniers messages et
      // MESSAGES_LOAD_SUCCESS REMPLACE tout l'écran → dans une séance longue, les messages anciens disparaissaient.
      if (etat) return false;
    }

    const messages = (yield call(getMessages, conversationId, options))?.data ?? [];
    const complet = messages.length < PLANCHER_HISTORIQUE;
    const nouvelle = complet
      && messages[messages.length - 1]?.role === 'assistant'
      && messages.filter((m) => m.role === 'assistant').length > reponsesAvant;
    if (!nouvelle) return false;

    yield put({ type: MESSAGES_LOAD_SUCCESS, payload: messages });
    yield put({ type: REPONSE_RECUPEREE });
    return true;
  } catch {
    return false;
  }
}

/**
 * UNE SEULE GÉNÉRATION À LA FOIS, quelle qu'en soit l'origine.
 * =============================================================
 *
 * Trois choses peuvent faire parler le professeur : le message de l'élève,
 * l'accueil à l'ouverture, et les annonces du minuteur. Elles avaient chacune
 * leur veilleur — `takeLatest` pour la première, `takeLeading` pour les deux
 * autres — et c'est là qu'était le défaut : `takeLatest` n'annule que les
 * tâches de SON type d'action. Une annonce de minuteur et un message d'élève
 * pouvaient donc streamer en même temps.
 *
 * Les trois écrivent pourtant dans le même tampon, `reponseEnCours`, par
 * simple concaténation. Deux flux simultanés donnaient très exactement ceci,
 * relevé en séance :
 *
 *     a_revParoir: Confirmer par une évaluation notée…
 *     [/RAPPORT]fait Bilal, à la prochaine alors !
 *
 * — le « Par » de « Parfait » inséré au milieu de « a_revoir ». Pire, le
 * `MESSAGE_START` du second flux remet le tampon à vide : le début du message
 * disparaît (« travaille: » devenu « ille: »), et avec lui la balise ouvrante
 * du bloc `[RAPPORT]`. Le filtre ne trouvant plus d'ouverture ne masque plus
 * rien, et le compte rendu destiné à la base s'est affiché en clair sous les
 * yeux de l'élève, `[/RAPPORT]` compris.
 *
 * D'où un veilleur unique, qui arbitre entre les trois :
 *
 *   — un message de l'élève ANNULE ce qui est en cours. C'est la coupure de
 *     parole, et c'est voulu : il parle pendant que le professeur répond.
 *   — une annonce ou un accueil qui arrive pendant une génération est
 *     ABANDONNÉ. Ce sont des relances du système, pas des tours de parole :
 *     mieux vaut en perdre une que l'intercaler dans une phrase. Le minuteur
 *     repassera, et son marqueur voyage de toute façon avec le tour suivant.
 *
 * Cette seconde règle ne suffisait PAS à elle seule, contrairement à ce qui
 * était écrit ici : elle suppose que le doublon arrive pendant que le premier
 * tourne. Au double montage de React, le second accueil n'est dispatché
 * qu'après trois requêtes HTTP de réouverture — largement le temps que le
 * premier ait fini. La garde ne voyait alors plus rien à écarter, et l'élève
 * recevait deux messages de bienvenue.
 *
 * D'où la troisième règle : CHAT_RESET — l'élève quitte l'écran — annule la
 * génération en cours.
 */
function* superviseurGeneration() {
  let tache = null;

  for (;;) {
    const action = yield take([
      MESSAGE_SEND_REQUEST, ACCUEIL_REQUEST, ANNONCE_REQUEST, CHAT_RESET, FORFAIT_ATTEINT,
    ]);
    const occupe = Boolean(tache && tache.isRunning());

    // QUITTER L'ÉCRAN COUPE LA GÉNÉRATION EN COURS.
    //
    // Rien ne le faisait, et c'est ce qui produisait DEUX accueils. Au double
    // montage de React en mode strict : le premier accueil partait, le
    // démontage ne l'arrêtait pas, et le second montage rejouait l'ouverture —
    // trois requêtes HTTP, assez de temps pour que le premier accueil ait fini.
    // La garde « occupé ? » ne voyait donc plus rien à écarter, et l'élève
    // recevait deux messages de bienvenue.
    //
    // C'est aussi ce qu'il faut faire en soi : un professeur qui parle à un
    // écran que l'élève a quitté coûte des jetons pour personne.
    // LE FORFAIT ATTEINT COUPE AUSSI LA GÉNÉRATION (16/10/2026) : le professeur
    // s'arrête net, et le serveur cesse de produire une réponse qui ne sera
    // ni lue ni dite.
    if (action.type === CHAT_RESET || action.type === FORFAIT_ATTEINT) {
      if (occupe) yield cancel(tache);
      tache = null;
      continue;
    }

    if (action.type === MESSAGE_SEND_REQUEST) {
      // L'annulation ferme le canal, qui interrompt la requête : le serveur
      // cesse de générer, et on ne paie plus une réponse que personne
      // n'écoutera.
      if (occupe) yield cancel(tache);
    } else if (occupe) {
      continue;
    }

    tache = yield fork(envoyerMessageSaga, action);
  }
}

export default function* chatSaga() {
  yield takeLatest(CONVERSATION_OPEN_REQUEST, ouvrirConversationSaga);
  yield fork(superviseurGeneration);
}
