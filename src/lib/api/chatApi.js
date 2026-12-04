import httpClient, { API_BASE_URL, enTeteAuth } from './httpClient';
import { avecBillet } from '../affluence/salleDAttente';

export const getConversations = (eleveId) =>
  httpClient.get('/conversations', { params: { eleveId } });

export const creerConversation = (data) => httpClient.post('/conversations', data);

export const getMessages = (conversationId, options = {}) =>
  httpClient.get(`/conversations/${conversationId}/messages`, options);

/**
 * #128 (04/12/2026) : le serveur a-t-il fini la réponse de cet envoi ? `{ etat: 'fini' | 'en_cours' | 'inconnu' }`.
 * Sert à la relecture au retour du réseau (l'historique, lui, ne renvoie que les 30 derniers messages).
 */
export const getEtatEnvoi = (conversationId, envoiId, options = {}) =>
  httpClient.get(`/conversations/${conversationId}/envois/${encodeURIComponent(envoiId)}`, options);

/** Identifiant d'un envoi : aléatoire, réutilisé par tout nouvel essai du même message (le serveur le rejoue). */
export const nouvelEnvoiId = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  // Repli (Safari ancien, contexte non sécurisé) : assez aléatoire pour distinguer deux envois d'un même élève.
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
};

/** Signale que l'élève quitte le cours : il sera accueilli à son retour. */
/**
 * Signale le départ AU MOMENT OÙ LA PAGE SE FERME.
 *
 * POURQUOI PAS `quitterCours`
 * ---------------------------
 * Une requête ordinaire lancée pendant la fermeture est annulée par le
 * navigateur : la page meurt avant que la connexion ne parte. L'élève qui ferme
 * son onglet — ce que font la plupart des enfants, plutôt que de cliquer sur
 * « Quitter le cours » — n'était donc jamais signalé.
 *
 * `sendBeacon` est fait pour ça : le navigateur prend la charge, garantit
 * l'envoi, et laisse la page mourir. Rien à attendre, rien à annuler.
 *
 * CE QUE ÇA CHANGE POUR LA FACTURE
 * --------------------------------
 * Sans ce signal, la séance n'est analysée qu'au balayage périodique, une
 * demi-heure plus tard. Avec lui, l'analyse part tout de suite et le balayage
 * redevient ce qu'il doit être : un filet pour les cas rares — coupure de
 * réseau, batterie vide, navigateur qui plante.
 *
 * SANS JETON D'AUTORISATION, et c'est une limite assumée : `sendBeacon` ne
 * permet pas d'en-tête. La route doit donc accepter cet appel sur le seul
 * identifiant de conversation. Ce qu'il déclenche — marquer une sortie — n'ouvre
 * aucune donnée et ne coûte rien à un tiers qui le rejouerait.
 */
export const signalerFermeture = (conversationId) => {
  if (typeof navigator === 'undefined' || !navigator.sendBeacon) return false;

  return navigator.sendBeacon(
    `${API_BASE_URL}/conversations/${conversationId}/fermeture`,
  );
};

export const quitterCours = (conversationId) =>
  httpClient.post(`/conversations/${conversationId}/quitter`);

/**
 * LA PAUSE DU COURS (03/11/2026) : le serveur décompte le forfait au tour de
 * parole, sur le temps écoulé depuis le précédent. Il doit donc savoir combien de
 * ce temps était de la pause, et ne pas conclure une séance simplement en pause.
 */
export const mettreCoursEnPause = (conversationId) =>
  httpClient.post(`/conversations/${conversationId}/pause`);

export const reprendreCours = (conversationId) =>
  httpClient.post(`/conversations/${conversationId}/reprise`);

/**
 * Le cours vient d'être coupé à l'échéance du forfait (essai ou formule,
 * 16/10/2026) : le serveur décompte ce qui restait et marque la sortie (le
 * compte rendu est dû).
 */
export const terminerForfait = (conversationId) =>
  httpClient.post(`/conversations/${conversationId}/fin-forfait`);

/**
 * Envoie un message et consomme la réponse en flux.
 *
 * Axios ne sait pas lire un corps de réponse au fil de l'eau : il attend la
 * réponse complète. On passe donc par fetch + ReadableStream, seule façon
 * d'afficher la réponse token par token.
 *
 * EventSource n'est pas utilisable non plus : il ne fait que du GET et ne
 * permet pas d'envoyer l'en-tête Authorization.
 *
 * @param onDelta  appelé à chaque fragment de texte
 * @param onErreur appelé si le serveur signale une erreur
 * @param onQuota  appelé si le forfait de la famille est épuisé
 * @param signal   AbortSignal pour interrompre la génération
 */
export const envoyerMessageStream = (conversationId, contenu, options = {}) => {
  const {
    secondesRestantes, pieceJointeIds, vitesseEcoute, sonJuste = null, figureIncomprise = null, ditAuMicro = false,
    envoiId = null,
    ...flux
  } = options;

  // Le chronomètre est tenu ici, dans le navigateur : le serveur ne sait pas
  // quelle durée l'élève a choisie ni quand il a commencé. Sans cette valeur,
  // le professeur devine le temps restant — et il conclut trop tôt.
  // LA VITESSE D'ÉCOUTE PART AVEC LE MESSAGE, pour la même raison que le
  // chronomètre : elle est choisie ici, dans le navigateur. Sans elle, le
  // professeur ne saurait pas de quel cran descendre quand l'élève demande
  // « plus lent », ni qu'il n'y en a plus en dessous.
  // LE VERDICT DE LA VOIX part avec le son jugé (04/11/2026) : le serveur le
  // garde sur le message, pour que la bulle le réaffiche au rechargement.
  // LES LIGNES DE FIGURE NON DESSINÉES (11/11/2026) : l'écran les a lues dans le message précédent du professeur, le
  // serveur les lui renvoie pour qu'il récrive sa figure — voir figureGeo.lignesIncomprises.
  return consommerFlux(
    `/conversations/${conversationId}/messages`,
    {
      contenu, secondesRestantes, pieceJointeIds, vitesseEcoute, sonJuste,
      ...(figureIncomprise?.length ? { figureIncomprise } : {}),
      // DIT AU MICRO (29/11/2026) : seulement quand c'est vrai — un message tapé n'envoie rien de plus.
      ...(ditAuMicro ? { ditAuMicro: true } : {}),
      // #128 : le même identifiant à chaque essai de CE message → le serveur rejoue au lieu de doubler.
      ...(envoiId ? { envoiId } : {}),
    },
    flux,
  );
};

/**
 * Dépose un document AVANT de l'envoyer.
 *
 * Deux temps et non un seul, et c'est délibéré : le fichier monte pendant que
 * l'élève écrit sa phrase. Tout envoyer d'un bloc au moment du « Envoyer »
 * ferait attendre plusieurs secondes devant un écran figé, avec une photo de
 * trois mégaoctets sur un réseau de collège.
 *
 * Le serveur refuse ce qu'il ne sait pas lire, et son motif est écrit pour
 * l'élève — on l'affiche tel quel plutôt que d'en inventer un autre.
 */
export const deposerPieceJointe = (conversationId, fichier, options = {}) => {
  const corps = new FormData();
  corps.append('fichier', fichier, fichier.name);

  return httpClient.post(`/conversations/${conversationId}/pieces-jointes`, corps, {
    signal: options.signal,
    onUploadProgress: options.onProgression,
  });
};

/**
 * La réponse à « L'énoncé et ta copie sont-ils séparés ? » — HORS de la
 * conversation : un clic ne demande aucune réponse du professeur.
 */
export const poserChoixCopie = (conversationId, controleId, separee) =>
  httpClient.post(`/conversations/${conversationId}/copie-controle/choix`, { controleId, separee });

/** Le choix déjà enregistré : `{ separee: true | false | null }`. */
export const getChoixCopie = (conversationId, controleId) =>
  httpClient.get(`/conversations/${conversationId}/copie-controle/${controleId}`);

/**
 * Un QR code pour envoyer une photo depuis le téléphone : `{ jeton, expireLe }`.
 * Voir `ScanMobileModale`.
 */
export const creerScanMobile = (conversationId) =>
  httpClient.post(`/conversations/${conversationId}/scan-mobile`);

/** La photo est-elle arrivée ? `{ etat: 'attente' | 'recu' | 'expire', piece }`. */
export const etatScanMobile = (conversationId, jeton) =>
  httpClient.get(`/conversations/${conversationId}/scan-mobile/${encodeURIComponent(jeton)}`);

/**
 * L'adresse d'un document, pour l'afficher.
 *
 * Elle passe par l'API et non par un fichier statique : ce sont des copies
 * d'enfants, elles ne doivent être lisibles que par le compte qui les a
 * déposées. La contrepartie est qu'un `<img src>` nu ne suffit pas — il faut
 * le jeton — d'où le chargement en blob par `chargerPieceJointe`.
 */
export const urlPieceJointe = (conversationId, pieceId) =>
  `${API_BASE_URL}/conversations/${conversationId}/pieces-jointes/${pieceId}`;

/**
 * Charge un document et rend une URL locale utilisable par `<img>`.
 *
 * L'appelant DOIT appeler `URL.revokeObjectURL` quand il a fini : sans ça,
 * chaque ouverture de conversation laisse plusieurs mégaoctets accrochés au
 * document, et l'onglet enfle jusqu'à ramer.
 */
export const chargerPieceJointe = async (conversationId, pieceId) => {
  const reponse = await httpClient.get(
    `/conversations/${conversationId}/pieces-jointes/${pieceId}`,
    { responseType: 'blob' },
  );

  return URL.createObjectURL(reponse.data);
};

/**
 * Fait parler l'agent en premier, à l'ouverture de la séance.
 * Aucun message élève n'est envoyé ni enregistré.
 *
 * @param dureeChoisieMinutes la durée choisie par l'élève (voir DUREES dans
 *   GrilleMatieres.js), pour que le compte rendu de cette séance la porte à
 *   son tour — voir le calendrier de l'élève. Absente sur un simple retour
 *   sur une séance déjà commencée : elle a déjà été transmise à l'accueil
 *   qui a ouvert cette séance-ci.
 * @param mode d'où vient l'élève ('controle', 'bilan', 'examen') ; absent pour
 *   un cours normal, que le serveur pose alors lui-même.
 * @param epreuveCode l'épreuve préparée, en mode 'examen'.
 * @param nouvelleSeance aucun départ gardé pour cette séance : ce n'est pas un
 *   rechargement (signalement #74 v2). Envoyé seulement quand il est vrai.
 */
export const accueilStream = (
  conversationId, options, dureeChoisieMinutes = null, controleId = null,
  mode = null, epreuveCode = null, nouvelleSeance = false,
) =>
  consommerFlux(
    `/conversations/${conversationId}/accueil`,
    dureeChoisieMinutes || controleId || mode || epreuveCode || nouvelleSeance
      ? {
        dureeChoisieMinutes, controleId, mode, epreuveCode, ...(nouvelleSeance ? { nouvelleSeance: true } : {}),
      }
      : null,
    options,
  );

/**
 * Prise de parole commandée par l'horloge de séance.
 * @param type 'fin-proche' à cinq minutes du terme, 'fin' à l'échéance.
 */
export const annonceStream = (conversationId, type, options) =>
  consommerFlux(`/conversations/${conversationId}/annonce?type=${type}`, null, options);

/**
 * Délais sans AUCUN octet reçu. Le battement du serveur part toutes les 2 s : même pendant que le modèle réfléchit,
 * il arrive au moins un octet toutes les 2 s.
 * - FLUX_LENT_MS (5 s, deux battements perdus) : connexion lente, l'écran dit « <Prof> revient… » SANS rien relancer.
 *   Un simple hoquet du réseau mobile (3 à 5 s) ne coûte donc aucun appel au modèle.
 * - FLUX_MUET_MS (10 s) : connexion morte. On l'interrompt ; la saga relit l'historique puis relance une fois.
 * DÉLAIS COURTS (Min's, 04/12/2026) : « 40 secondes c'est beaucoup trop, les gens vont quitter d'eux-mêmes ».
 * Un objet modifiable, pour que les tests les raccourcissent.
 */
export const delaisFlux = {
  FLUX_LENT_MS: 5000,
  FLUX_MUET_MS: 10000,
  // « RELANCER » VERS 20 S, COMME ANNONCÉ (#128, point 6 d'Adam) : réseau coupé pour de bon, l'enchaînement était
  // 10 s (1er essai) + 10 s (relecture) + 10 s (nouvel essai) + 10 s (relecture) ≈ 40 s. Désormais
  // 10 + 1,5 + 7 + 1,5 = 20 s au pire. Relire vite ne perd rien : un nouvel essai du même envoi est REJOUÉ par le
  // serveur (aucune 2e génération) ; et le nouvel essai garde 3 battements de marge (2 s) avant d'être jugé mort.
  FLUX_MUET_RELANCE_MS: 7000,
  RELECTURE_MS: 1500,
};

const consommerFlux = async (chemin, corps, {
  onDelta, onErreur, onQuota, onEcheance, onVerdict, onLent, signal, muetMs = null,
} = {}) => {
  // `enTeteAuth` ET PAS `getAccessToken` : une session enfant n'a pas de jeton
  // OIDC. L'enfant entre par un code, ce qui lui ouvre une session « Eleve » —
  // un schéma d'autorisation différent, que seule `enTeteAuth` sait produire.
  //
  // Avec `getAccessToken`, l'en-tête valait littéralement « Bearer null » pour
  // un enfant : le serveur répondait 401 et l'écran affichait « La connexion a
  // été interrompue ». Or ce flux porte TOUTES les prises de parole du cours —
  // l'accueil, chaque message, les annonces de fin. Autrement dit le produit
  // fonctionnait pour le parent qui teste, et pour personne d'autre.
  const entete = await enTeteAuth();

  // LE PROFESSEUR QUI SE FIGE (retour d'une maman, 04/12/2026) : « la conversation se figeait, ils n'entendent plus
  // le professeur ». Ni le `fetch` ni le `read()` n'avaient de délai : une connexion morte sans fermeture (réseau
  // mobile, wifi qui décroche une seconde, box qui oublie la connexion) laissait la séance suspendue POUR TOUJOURS,
  // « le professeur écrit » affiché, le micro fermé. Seul remède de l'enfant : quitter et revenir.
  // Le serveur envoie maintenant un battement (« : ping ») toutes les 10 s, même pendant que le modèle réfléchit :
  // un silence complet de FLUX_MUET_MS veut donc dire que la connexion est morte. On l'interrompt et on le dit
  // (erreur nommée `FluxMuet`) : la saga relance une fois, puis propose « Relancer » à l'enfant.
  const veille = new AbortController();
  let muet = false;
  const surAbandon = () => veille.abort();
  if (signal?.aborted) veille.abort();
  signal?.addEventListener?.('abort', surAbandon);

  let minuteur = null;
  let minuteurLent = null;
  let lent = false;
  const rearmer = () => {
    clearTimeout(minuteur);
    clearTimeout(minuteurLent);
    // Un octet après le bandeau : la connexion est revenue d'elle-même, le bandeau s'efface.
    if (lent) {
      lent = false;
      onLent?.(false);
    }
    minuteurLent = setTimeout(() => {
      lent = true;
      onLent?.(true);
    }, delaisFlux.FLUX_LENT_MS);
    minuteur = setTimeout(() => {
      muet = true;
      veille.abort();
    }, muetMs ?? delaisFlux.FLUX_MUET_MS);
  };

  try {
    rearmer();

    const reponse = await fetch(`${API_BASE_URL}${chemin}`, {
      method: 'POST',
      headers: avecBillet({
        'Content-Type': 'application/json',
        ...(entete ? { Authorization: entete } : {}),
      }),
      body: corps ? JSON.stringify(corps) : undefined,
      signal: veille.signal,
    });

    if (!reponse.ok) {
      throw new Error(`Le serveur a répondu ${reponse.status}.`);
    }

    await lireFlux(reponse, {
      onDelta, onErreur, onQuota, onEcheance, onVerdict, rearmer,
    });
  } catch (erreur) {
    if (muet && !signal?.aborted) {
      throw Object.assign(new Error('Le professeur ne répond plus.'), { name: 'FluxMuet' });
    }
    throw erreur;
  } finally {
    clearTimeout(minuteur);
    clearTimeout(minuteurLent);
    signal?.removeEventListener?.('abort', surAbandon);
  }
};

const lireFlux = async (reponse, {
  onDelta, onErreur, onQuota, onEcheance, onVerdict, rearmer,
}) => {
  const reader = reponse.body.getReader();

  // INTERROMPRE UNE REQUÊTE REJETTE DEUX PROMESSES, PAS UNE.
  //
  // Celle du `read()` en cours, qu'on attend juste en dessous et dont
  // l'AbortError est traitée par l'appelant — c'est le déroulement normal d'une
  // coupure de parole. Et celle-ci, `reader.closed`, que `getReader()` crée
  // toute seule et que personne n'observe : le navigateur la signale alors
  // comme rejet non géré.
  //
  // D'où le grand écran rouge « signal is aborted without reason » à chaque
  // fois que l'élève coupait la parole au professeur, alors que rien n'était
  // cassé — la trace pointait notre propre `controller.abort()`. L'overlay
  // n'existe qu'en développement, mais un rejet non géré reste un rejet non
  // géré : on le reconnaît explicitement au lieu de le laisser remonter.
  reader.closed.catch(() => {});

  const decoder = new TextDecoder();
  let tampon = '';

  // Un chunk réseau ne correspond pas à un événement SSE : il peut en contenir
  // plusieurs, ou couper le dernier en deux. On accumule et on ne traite que
  // les événements complets (séparés par une ligne vide).
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;

    // Chaque octet reçu — battement compris — prouve que la connexion vit.
    rearmer();
    tampon += decoder.decode(value, { stream: true });

    const evenements = tampon.split('\n\n');
    tampon = evenements.pop() ?? '';

    for (const evenement of evenements) {
      const ligne = evenement.split('\n').find((l) => l.startsWith('data: '));
      if (!ligne) continue;

      let charge;
      try {
        charge = JSON.parse(ligne.slice(6));
      } catch {
        continue; // fragment illisible : on l'ignore plutôt que de casser le flux
      }

      if (charge.type === 'delta') onDelta?.(charge.texte);
      // Distinct d'une erreur : « il n'y a plus d'heures » n'appelle ni le même
      // message ni la même action que « c'est cassé ».
      else if (charge.type === 'quota') onQuota?.(charge.motif);
      // L'échéance du forfait, en tête de chaque tour (16/10/2026).
      else if (charge.type === 'echeance') onEcheance?.(charge.secondesRestantes, charge.motif);
      // Le verdict d'une lecture tapée au clavier, posé par le serveur avant la réponse (signalement #49).
      else if (charge.type === 'verdict') onVerdict?.(charge.sonJuste, charge.contenu);
      else if (charge.type === 'erreur') onErreur?.(charge.message);
    }
  }
};
