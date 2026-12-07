import { Fragment, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ouvrirConversation,
  envoyerMessage,
  resetChat,
  forfaitAtteint,
  annoncer,
} from '../lib/actions/chatActions';
import {
  quitterCours, terminerForfait, signalerFermeture, mettreCoursEnPause, reprendreCours, deposerPieceJointe, poserChoixCopie, getChoixCopie,
} from '../lib/api/chatApi';
import {
  mesurerEcoute, mesurerVoix, mesurerTrouVoix, nouvelleSeanceDeMesure,
} from '../lib/api/mesuresApi';
import {
  departDeLaSeance, departGarde, ecouleDepuisLeDepart, oublierLeDepart,
  pauseEnregistree, poserPause, leverPause,
} from '../lib/storage/departSeance';
import { sortirDeSeance } from '../lib/storage/sortieDeSeance';
import { chargerEleves } from '../lib/actions/elevesActions';
import { retirerMarqueursApplication } from '../lib/storage/texteAffiche';
import { masquerPourLEcran } from '../lib/reponseADictee';
import { voixService, nombreDeMots } from '../lib/storage/voixService';
import {
  marquerCopieAuCahier,
  marquerCopieAuClavier,
  retirerMarqueurCahier,
  marquerPendantDicteeAuClavier,
} from '../lib/storage/copieCahier';
import {
  texteDicteDepuis,
} from '../lib/storage/comparaisonDictee';
import { estUnMessagePourLeProfesseur, partagerLeRendu } from '../lib/storage/ligneDeCopie';
import {
  annonceAvantDictee,
  carteDeChoixVisible,
  debutDeDictee,
  finDeDictee,
  tableauVerrouille,
} from '../lib/storage/etatDictee';
import { ecouteService } from '../lib/storage/ecouteService';
import { langueTranscription } from '../lib/storage/langueTranscription';
import { ecouteTempsReel, estUnTourDeParole, ecritureDuCours } from '../lib/storage/ecouteTempsReel';
import { rangExercice } from '../lib/storage/fenetreExercice';
import { ecrireEnMaths, estMatiereMaths } from '../lib/storage/mathsOrales';
import { estUnEcho } from '../lib/storage/echo';
import { estUneRedite } from '../lib/storage/redite';
import { suiteADire, resteApres, sansBorneEntamee } from '../lib/storage/suiteADire';
import { estIOS } from '../lib/storage/appareil';
import { estCommandePhoto } from '../lib/storage/commandePhoto';
import {
  etatCopieControle, lireDemandeCopie, marquerPieceControle, marquerPiecesControle, marquerStyleCorrection,
} from '../lib/storage/copieControle';
import CopieControle from './CopieControle';
import PreparationCorrection from './PreparationCorrection';
import EnonceExercice from './EnonceExercice';
import {
  choixAvecCopieActif, etatEnonce, marquerAvecCopie, marquerEnonce,
  marquerRetourChoix,
} from '../lib/storage/enonceExercice';
import {
  supportChoisi, marquerSupport, CAHIER,
  // RENOMMÉ À L'IMPORT : `copieRendue` existe déjà dans ce fichier, et c'est un
  // BOOLÉEN — « le professeur vient de rendre la note ». Sans cet alias, l'appel
  // plus bas tombait sur lui et levait « copieRendue is not a function ».
  copieRendue as copieEvaluationRendue,
} from '../lib/storage/supportEvaluation';
import SupportEvaluation from './SupportEvaluation';
import RetraitNotion, { useRetraitNotion } from './RetraitNotion';
import {
  supportEcritChoisi, marquerSupportEcrit,
  QUESTION_SUPPORT_ECRIT, CAHIER as ECRIT_CAHIER, CLAVIER as ECRIT_CLAVIER,
  rangSupportEcrit, marquerTexteRendu, lireReponseSupportEcrit,
} from '../lib/storage/supportEcrit';
import {
  supportSonChoisi, copieSonAttendue, marquerSupportSon, marquerSonAuCahier, marquerSonAuClavier, marquerPhotoDesSons,
  QUESTION_SUPPORT_SON, SON_CAHIER, SON_CLAVIER,
} from '../lib/storage/supportSon';
import {
  typeDicteeChoisi, typeDeLaDictee, marquerTypeDictee, lireReponseTypeDictee, demandeRedite,
  QUESTION_TYPE_DICTEE, MOTS as DICTEE_MOTS, PHRASES as DICTEE_PHRASES,
} from '../lib/storage/typeDictee';
import { figerTableauDeCorrection } from '../lib/storage/tableauFige';
import ScanMobileModale from './ScanMobileModale';
import { styleMatiere, murMatiere } from '../lib/couleurMatiere';
import scannerPng from '../assets/scanner.png';
import micFermePng from '../assets/mic_b.png';
import micOuvertPng from '../assets/mic_o.png';
import hautParleurPng from '../assets/haut_parleur.webp';
import { camera } from '../lib/storage/camera';
import {
  CLE_MAINS_LIBRES, CLE_MAINS_LIBRES_CP, estClasseCP, mainsLibresAuDepart, texteDeFinDeParole,
} from '../lib/storage/appuiPourParler';
import { formeDuNombre, libelleDuNombre } from '../lib/nombresALire';
import { delaiAssemblage, doitAttendreAvantEnvoi, amorceSeule, gardienDoitEnvoyer, demandeSonTenu, SON_TENU_MIN_S, demandeUnMotDit, MOT_COURT_MIN_S, PAS_BIEN_ENTENDU } from '../lib/storage/tourEleve';
import { dessinAvecTexte, estUnSchema } from '../lib/storage/schemaSvg';
import {
  decouper,
  texteParle,
  contientDictee,
  contientCorrectionDictee,
  dicteeAbandonnee,
  dicteeSupprimee,
  dicteeAuTableau,
  extraireEcoutes,
  REPERE_DICTEE_ARCHIVEE,
  nettoyerArdoise,
  extraireArdoises,
  effaceLeTableau,
  evaluationOuverte,
  evaluationRendue,
  evaluationAbandonnee,
  aQuelqueChoseAMontrer,
  ardoiseOuverte,
  seanceClose,
  sembleDireAuRevoir,
  clotureDejaDite,
  prendConge,
  demandeArret,
  demandeDocument,
  jeuPropose,
} from '../lib/storage/ardoise';
import { getEvaluations, getCopieEvaluation, getDictee } from '../lib/api/elevesApi';
import Avatar from './Avatar';
import CarteJeuProposee from './jeux/CarteJeuProposee';

/* LES DEUX DESSINS DU CHOIX DE SUPPORT — Camara, le 18/09/2026.

   EN WEBP ET NON EN PNG : les originaux pesaient 1,41 et 1,31 Mo, pour
   deux dessins montrés à 72 px. Réencodés à 240 px de côté, ils font 21 et
   20 Ko — 2,79 Mo devenus 41. Même traitement que les treize décors de
   matière, et pour la même raison : un enfant en 4G ne télécharge pas
   trois mégaoctets pour deux icônes. */
import iconeCahier from '../assets/cahier.webp';
import iconeClavier from '../assets/clavier.webp';
import iconeAgrandir from '../assets/agrandir.webp';
import LignesCopie from './LignesCopie';
import { ContenuTableau, tableauDeDictee } from './ComparaisonDictee';
import VerdictSon, { estVerdictDEcoute, estTraductionEntendue, estPrononciationEnLangue } from './VerdictSon';
import { motTrouve } from '../lib/imagesMots';
import { sonAnglaisTrouve } from '../lib/imagesSonsAnglais';
import { lectureAuTableau, estVerdictDeLecture, estMotEntierLu, LIBELLE_MOT_ENTIER } from '../lib/lectureDImage';
import {
  exerciceSonsChoisi, exercicesProposes, phraseDuChoix, sujetDuChoix, QUESTION_CHOIX_EXERCICE_SONS,
  lireReponseChoixExerciceSons, marquerChoixExerciceSons,
} from '../lib/storage/choixExerciceSons';
import {
  estLectureEntendue, LIBELLE_LU, lectureEnCours, marquerLecture, phrasesATaire,
} from '../lib/lectureAVoixHaute';
import { demandeDeChangement } from '../lib/changementDExercice';
import { jouerSonDuVerdict } from '../lib/storage/sonDuVerdict';
import { copieDeReference } from '../lib/storage/diffDictee';
import { estMatiereLangue } from '../lib/matieresLangues';
import {
  VITESSES, VITESSE_PAR_DEFAUT, carteVitesseVisible, estVitesseConnue,
} from '../lib/storage/vitesseEcoute';
import { demandeChoixVitesse, vitesseDemandee } from '../lib/storage/ardoise';
import {
  conversationEnCours, marquerVitesseChoisie, rangConversation,
} from '../lib/storage/conversationLangue';
import HorlogeReelle from './HorlogeReelle';
import Schema from './Schema';
import ZoomSchema from './ZoomSchema';
import {
  BoutonPieceJointe, VignetteEnAttente, PieceJointeBulle, TAILLE_MAX, PIECES_MAX, reduire,
} from './PieceJointe';
import CameraVoix from './CameraVoix';
import Loader from './Loader';
import Controle from './Controle';
import PauseCours from './PauseCours';
import ChoixChapitre from './ChoixChapitre';
import { useChoixChapitre } from '../lib/storage/modeTest';
import { chapitreDeLaDerniereFiche } from '../lib/choixDuChapitre';
import { useAffichageEleve } from '../lib/besoins';
import { nombreEt } from '../lib/accord';
import './coursIllustre.css';

/**
 * Affiche un message.
 *
 * Ce qui est écrit au tableau n'apparaît PAS dans le fil : il vit dans le
 * panneau à côté, où il reste visible. Le fil n'en garde qu'une pastille
 * cliquable — sinon un schéma remonterait hors de vue dès la phrase suivante,
 * exactement ce qu'un vrai tableau ne fait jamais.
 */
/**
 * Un clic sur le tableau, tel qu'il part au professeur.
 *
 * Le message est écrit POUR LUI, pas pour l'élève : il porte la zone, la clé de
 * la figure et les coordonnées. Affiché tel quel dans la conversation, ça
 * donnait un pavé technique avec « POINTAGE:hg-france-regions@53,27 » en clair
 * au milieu — l'enfant y lisait du charabia à la place de son propre geste.
 */
/*
 * Le motif s'arrête volontairement au jeton, PAS À LA FIN DU MESSAGE.
 *
 * Des blocs entre crochets s'ajoutent derrière — le nom de l'étiquette
 * calculée, et ce qui viendra après. Un `$` collé au jeton faisait échouer la
 * reconnaissance dès le premier ajout, et l'enfant retrouvait tout le pavé
 * technique dans sa propre bulle.
 */
const POINTAGE = /^\[L'élève montre un endroit de la figure.*POINTAGE:[a-z0-9-]+(?:\/muette)?@\d+,\d+\]/s;

/**
 * L'heure d'un message, sous sa bulle — « 05:52 ».
 *
 * SANS LA DATE : dans une séance, tout s'est passé aujourd'hui. « 18/09 05:52 »
 * sous chaque bulle répéterait trente fois une information qu'on connaît.
 */
const heureCourte = (iso) => {
  const date = new Date(iso);

  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
};

function Contenu({ texte, onRappelerTableau, duProf = false }) {
  const segments = useMemo(
    // Une seule liste de marqueurs pour tous les écrans — voir `texteAffiche.js`.
    // CE QUE LE PROFESSEUR DICTE À ÉCRIRE NE S'AFFICHE PAS (11/11/2026) : voir `reponseADictee.js`. La voix le lit.
    () => {
      const affiche = retirerMarqueursApplication(texte);
      // [A_ECOUTER] et le nombre seul au tableau aussi (14/11/2026) : voir `masquerPourLEcran`.
      return decouper(duProf ? masquerPourLEcran(affiche) : affiche);
    },
    [texte, duProf],
  );

  if (POINTAGE.test((texte ?? '').trim())) {
    return (
      <span className="bulle__geste">
        <span aria-hidden="true">◎</span> Tu as montré un endroit sur le schéma
      </span>
    );
  }

  // LE JEU PROPOSÉ, SOUS LE TEXTE — Camara, le 23/09/2026. La balise est
  // retirée du texte par `decouper` ; c'est la carte qui la remplace, après
  // la phrase du professeur qui l'annonce. Voir `CarteJeuProposee` pour ce
  // qu'elle vérifie avant de se dessiner.
  const jeu = jeuPropose(texte);

  return (
    <>
      {segments.map((segment, index) =>
        segment.type === 'ardoise' ? (
          <button
            key={index}
            type="button"
            className="rappel-tableau"
            onClick={() => onRappelerTableau?.(nettoyerArdoise(segment.contenu))}
          >
            <span aria-hidden="true">▦</span> Revoir ce qui est au tableau
          </button>
        ) : (
          <span key={index}>{segment.contenu}</span>
        ),
      )}
      {jeu && <CarteJeuProposee classe={jeu.classe} cle={jeu.cle} />}
    </>
  );
}

/**
 * UN NOMBRE ÉCRIT AU TABLEAU (12/11/2026) — la lecture des nombres, tant que son image n'est pas là : la fraction en
 * étage, l'exposant en haut, la racine avec sa barre. C'est ce que l'enfant LIT : rien n'y est dit en toutes lettres.
 */
function NombreAuTableau({ cible }) {
  const f = formeDuNombre(cible);
  let corps;
  if (f.genre === 'fraction') {
    corps = (
      <>
        {f.signe && <span className="nombre-tableau__signe">{f.signe}</span>}
        <span className="nombre-tableau__fraction">
          <span className="nombre-tableau__num">{f.num}</span>
          <span className="nombre-tableau__den">{f.den}</span>
        </span>
      </>
    );
  } else if (f.genre === 'puissance') {
    corps = <>{f.base}<sup className="nombre-tableau__exposant">{f.exposant}</sup></>;
  } else if (f.genre === 'scientifique') {
    corps = <>{f.mantisse} × 10<sup className="nombre-tableau__exposant">{f.exposant}</sup></>;
  } else if (f.genre === 'racine') {
    corps = <>{f.signe}{f.coef}<span className="nombre-tableau__racine">√<span className="nombre-tableau__sous-racine">{f.sous}</span></span></>;
  } else {
    corps = f.texte;
  }
  return <p className="nombre-tableau" aria-hidden="true">{corps}</p>;
}

/**
 * Durées de séance acceptées. Une valeur hors liste retombe sur 25 minutes.
 *
 * Le 6 est la séance de test, et il RESTE : son bouton n'est proposé qu'aux
 * comptes administrateurs, dans GrilleMatieres. Le retirer d'ici casserait les
 * séances de test sans rien protéger — une séance plus courte consomme moins
 * d'heures, pas plus.
 */
/**
 * Les durées qu'une adresse peut demander.
 *
 * 1 et 6 sont les séances de test de l'administration ; les quatre autres sont
 * celles qu'un parent choisit. La liste est ici parce que c'est ici qu'on s'en
 * sert pour valider le paramètre d'URL — une valeur inconnue retombe sur 25.
 *
 * Aucun risque à les laisser accessibles : une séance plus courte consomme
 * MOINS de quota. Un parent qui devinerait `?duree=1` ne s'accorderait rien,
 * il se priverait.
 */
const DUREES_VALIDES = [1, 6, 15, 25, 35, 45];

// Le plus long délai qu'accepte setTimeout (2^31-1 ms) : au-delà, il se
// déclenche aussitôt (#115).
const DELAI_MAX_MINUTEUR = 2147483647;

/**
 * Sous ce reste, le minuteur passe en « bientôt » à l'écran.
 *
 * Il déclenchait aussi une annonce parlée — le professeur disait « il nous
 * reste cinq minutes ». Elle a été retirée : le marqueur de temps voyage avec
 * chaque message de l'élève, le professeur le sait donc en permanence et le
 * place lui-même dans le fil de ce qu'il dit. L'annonce, elle, tombait
 * n'importe quand et répétait ce qu'il venait d'annoncer.
 *
 * Il ne reste que le signal visuel : il informe sans interrompre.
 */
const PREAVIS = 5 * 60;

/**
 * Dernier préavis : le professeur salue l'élève.
 *
 * C'est le seul moment où il clôt de sa propre initiative. Avant, le temps
 * restant appartient à l'élève, même s'il n'en reste que deux minutes.
 *
 * Trois secondes, et non trente : sur un quart d'heure, trente secondes
 * représentaient trois pour cent de la séance rendus avant l'heure, chaque
 * fois. Le temps est payé, il revient à l'élève jusqu'au bout.
 *
 * Conséquence assumée : l'au revoir se PRONONCE après le zéro. Entre le
 * déclenchement, la génération et la synthèse, il s'écoule une dizaine de
 * secondes — le minuteur affichera donc 00:00 pendant que le professeur parle
 * encore. C'est le bon sens de la chose : la politesse déborde, elle ne se
 * prend pas sur le cours. Rien ne se ferme brutalement derrière, le marqueur
 * de fin est posé au moment du déclenchement et empêche toute annonce de
 * partir par-dessus.
 *
 * Le seuil jumeau vit côté serveur, dans `MarqueurTemps` : c'est lui qui
 * s'applique quand c'est l'ÉLÈVE qui parle à la toute fin. Les deux doivent
 * bouger ensemble, sinon le professeur conclut encore à trente secondes dès
 * que l'élève dit un mot.
 */
const PREAVIS_FINAL = 3;

/**
 * En dessous de ce reste, un au revoir du professeur est accepté sans
 * corroboration.
 *
 * Le garde-fou sert à l'empêcher de voler des minutes payées ; à moins d'une
 * minute de la fin, il n'y a plus rien à voler, et le refuser produit une
 * seconde conclusion par le minuteur — ce qui est bien pire.
 */
const FIN_TOLEREE = 60;

/**
 * Le rab accordé à un contrôle qui déborde, en secondes.
 *
 * Dix minutes de dépassement, puis un avertissement, puis deux minutes de
 * plus. Le sursis ne peut pas être infini : un contrôle abandonné en cours
 * laisserait la séance ouverte indéfiniment, micro compris.
 */
const RAB_AVERTISSEMENT = 10 * 60;
const RAB_MAXIMUM = 12 * 60;

/**
 * Deux minutes avant la fin de la séance, on rappelle la copie — Camara, le
 * 18/09/2026.
 *
 * DEUX MINUTES ET PAS CINQ : le rappel doit laisser le temps de photographier
 * une page, pas celui de finir l'exercice. Trop tôt, il presse un élève qui
 * travaille encore ; trop tard, il arrive après la fin.
 *
 * UNE SEULE FOIS, jamais répété : « il ne fera qu'une fois ce rappel, c'est
 * tout ». Un contrôle n'est pas un endroit où l'on se fait harceler.
 */
const RAPPEL_COPIE = 2 * 60;

/** mm:ss, et hh:mm:ss au-delà de l'heure. */
function formaterDuree(secondes) {
  const h = Math.floor(secondes / 3600);
  const m = Math.floor((secondes % 3600) / 60);
  const s = secondes % 60;

  const deuxChiffres = (n) => String(n).padStart(2, '0');

  return h > 0
    ? `${h}:${deuxChiffres(m)}:${deuxChiffres(s)}`
    : `${deuxChiffres(m)}:${deuxChiffres(s)}`;
}

/**
 * Ce que le lecteur d'écran annonce sur la jauge de la séance (#69 v3) : la dernière minute se dit au singulier,
 * jamais « Il reste 1 minutes de séance ». Arrondi au-dessus, comme avant : 61 s restantes = 2 minutes.
 */
export const libelleTempsRestant = (secondes) => {
  const minutes = Math.ceil(secondes / 60);
  return minutes === 1 ? 'Il reste 1 minute de séance' : `Il reste ${minutes} minutes de séance`;
};

/**
 * La durée d'une séance, au titre de la jauge et à la fin de la séance (#69 v4) : la durée de 1 minute existe
 * (`DUREES_VALIDES`), elle se dit « 1 minute », jamais « 1 minutes ».
 */
export const libelleDureeSeance = (minutes) => nombreEt(minutes, 'minute');

/**
 * Nombre d'écoutes sans un mot avant de rompre le mode mains libres.
 *
 * Vingt fenêtres de douze secondes, soit environ quatre minutes de silence
 * complet. C'était trois — une demi-minute — et c'était beaucoup trop court :
 * un élève peut rester deux minutes sur un problème sans dire un mot, et se
 * faire relancer pendant qu'il cherche est exactement ce qui casse la
 * concentration qu'on essaie de construire.
 *
 * Passé ce délai, il a vraiment quitté son bureau. On coupe le micro pour ne
 * pas le laisser ouvert indéfiniment — sans un mot, par un simple message à
 * l'écran.
 */
const SILENCES_AVANT_RELANCE = 20;

/**
 * Combien de pannes CONSÉCUTIVES de la liaison temps réel avant de se rabattre
 * sur le moteur du navigateur, pour le reste de la séance.
 *
 * Trois, parce que les deux situations à départager ne se ressemblent pas. Une
 * liaison morte — jeton refusé, pare-feu — échoue à chaque tentative, donc trois
 * fois en moins d'une seconde : on renonce vite, et l'élève parle. Un incident
 * passager échoue une fois puis passe : le compteur repart de zéro à
 * l'ouverture suivante et le cours n'en garde aucune trace.
 */
const ECHECS_AVANT_REPLI = 3;

/**
 * Combien de temps on reste sur le moteur du navigateur après un renoncement.
 *
 * LE REPLI ÉTAIT DÉFINITIF, ET C’ÉTAIT UN DÉFAUT COÛTEUX.
 *
 * Trois coupures de WebSocket — ce qui arrive à CHAQUE redémarrage de l'API,
 * donc à chaque déploiement — et l'élève finissait le cours sur la
 * reconnaissance vocale de Chrome. Même une fois le serveur revenu.
 *
 * Or ce moteur-là ÉMET UN SON à chaque démarrage et à chaque arrêt : c'est
 * une sonnerie du navigateur, qu’aucune option ne désactive. En mode mains
 * libres le micro se relance à chaque tour — et depuis qu’il reste ouvert
 * pendant les explications, ces sonneries tombent PENDANT que le professeur
 * parle. Des « bips intempestifs », exactement.
 *
 * Deux minutes : assez pour laisser passer un redéploiement, assez court
 * pour que la séance retrouve le temps réel sans recharger la page.
 */
const REPLI_MS = 120000;

/**
 * Délai avant de rouvrir le micro après que le professeur s'est tu.
 *
 * 300 ms suffit à éviter que deux reconnaissances démarrent dans la même
 * image — une pure question de séquencement JavaScript, sans rapport avec
 * le matériel.
 */
const DELAI_REOUVERTURE_MS = 300;

/**
 * Le même délai, mais sur iPhone/iPad ET sans casque.
 *
 * LE MICRO SE MET À CLIGNOTER, « TOUTES LES SECONDES », UNE FOIS SUR DEUX.
 * -------------------------------------------------------------------------
 * Relevé le 06/09/2026, uniquement sur iOS, uniquement en mode haut-parleur,
 * et seulement après que le professeur a fini de parler. Jamais sur Android.
 *
 * En haut-parleur, le micro est FERMÉ pendant toute l'explication — voir
 * `auDebutDeParole` — pour ne pas capter la voix du professeur. Dès qu'elle
 * se tait, on le rouvre. Mais la voix qu'on vient d'entendre est sortie par
 * un `AudioContext` (voir `voixService`) que rien ne suspend jamais : il
 * reste actif pour toute la séance, prêt à parler à nouveau.
 *
 * Rouvrir le micro, c'est demander à iOS de faire cohabiter DEUX usages du
 * son en même temps — la sortie qui vient de jouer, l'entrée qu'on réclame —
 * et iOS ne les fait pas cohabiter instantanément : il doit reconfigurer sa
 * session audio pour que le haut-parleur ET le micro restent actifs
 * ensemble. Sur Android, chaque appli a son propre flux ; sur iOS, un seul
 * partagé par tout le système, et la bascule prend un instant.
 *
 * 300 ms suffit quand cet instant est déjà passé, et ne suffit pas sinon —
 * d'où le « une fois sur deux » : ce n'est pas un hasard, c'est une course
 * contre une transition matérielle qu'on ne voit pas. Le micro échoue,
 * l'effet de réouverture retente 300 ms plus tard, retombe dans la même
 * course, et ça se répète : c'est le clignotement.
 *
 * ON NE SAIT PAS COMBIEN DE TEMPS IL FAUT, exactement — cela dépend du
 * modèle d'iPhone, de la version d'iOS. Un délai plus large ne supprime
 * donc pas la course, il la rend moins probable. Écarté sur Android et sur
 * iOS au casque, où le micro reste ouvert en permanence et ce délai ne
 * s'applique jamais : aucun autre appareil n'est concerné par ce chiffre.
 */
const DELAI_REOUVERTURE_IOS_HP_MS = 900;

/**
 * Cette transcription justifie-t-elle de couper la parole au professeur ?
 *
 * Deux caractères au moins. Une syllabe isolée arrachée au bruit de fond n'est
 * pas une prise de parole, et le moteur du navigateur en produit à chaque
 * redémarrage — soit toutes les huit secondes environ, puisqu'il se referme dès
 * que le silence dure.
 *
 * ELLE EXISTE PARCE QUE LA RÈGLE ÉTAIT ÉCRITE À UN SEUL ENDROIT SUR DEUX.
 * Le gardien vivait dans `onPartiel` ; `onFinal`, quatre lignes plus bas,
 * coupait sans rien vérifier. Les deux chemins mènent pourtant au même geste
 * irréversible. Une fonction nommée, appelée des deux côtés, rend l'oubli
 * visible : on ne peut plus en protéger un et pas l'autre sans le voir.
 */
const assezPourCouper = (texte) => (texte ?? '').trim().length >= 2;

/**
 * Ce qu'on affiche quand le forfait ne permet plus de travailler.
 *
 * Quatre situations, quatre messages. « Vous n'avez plus d'heures » là où le
 * problème est un abonnement en pause laisserait le parent chercher au mauvais
 * endroit — et l'enfant, lui, ne doit jamais se sentir en faute.
 */
function MessageQuota({ motif, prof }) {
  const textes = {
    // LA FIN DE L'ESSAI GRATUIT — Camara, le 16/10/2026 : la séance est coupée
    // net à la trentième minute, et le professeur dit pourquoi.
    EssaiEpuise: {
      titre: 'Ton essai gratuit est terminé',
      detail:
        'Merci d’avoir travaillé avec moi ! Pour continuer, demande à tes parents de choisir un forfait.',
    },
    // LE COURS S'ARRÊTE ICI (16/10/2026) : la séance vient d'être coupée net à
    // la seconde où les heures du forfait sont tombées à zéro — le professeur
    // dit pourquoi, sans que l'enfant se sente en faute.
    PotEpuise: {
      titre: 'Le cours s’arrête ici : les heures du forfait sont utilisées',
      detail:
        "Tu as bien travaillé. Demande à tes parents d'ajouter des heures, ou on se retrouve au renouvellement du forfait.",
    },
    PlafondEnfant: {
      titre: 'Le cours s’arrête ici : tu as utilisé toutes tes heures du mois',
      detail:
        "Ta part des heures de ce mois est terminée. Tes parents peuvent t'en donner plus dans leur forfait, ou on se retrouve le mois prochain.",
    },
    TropDEnfants: {
      titre: 'La formule ne couvre pas ta place ce mois-ci',
      detail:
        "D'autres enfants de la famille travaillent déjà sur ce forfait. Tes parents peuvent passer à une formule plus large.",
    },
    EnPause: {
      titre: 'Le forfait est en pause',
      detail: 'Tes parents ont mis les cours en pause. Ils peuvent les reprendre quand ils veulent.',
    },
    // LE PAIEMENT DU FORFAIT N'EST PAS PASSÉ (option A, 16/10/2026). Sans ce
    // texte, l'enfant lisait « Aucun forfait en cours » : faux, et inquiétant.
    // Rien qui le mette en cause : c'est l'affaire de ses parents.
    Impaye: {
      titre: 'Le forfait attend son règlement',
      detail: 'Le paiement du forfait n’est pas encore passé. Dès que tes parents l’auront réglé, tu pourras reprendre.',
    },
    // LA CONSEILLÈRE À PARTIR DE SOLO (14/11/2026, essai compris le 15/11/2026) : seules ses séances sont concernées,
    // les cours restent ouverts.
    ConseillereNonIncluse: {
      titre: 'La conseillère d’orientation n’est pas dans ta formule',
      detail: 'Il faut au minimum l’abonnement Solo pour parler avec la conseillère d’orientation. Demande à tes parents. Tes cours avec tes professeurs restent ouverts.',
    },
    SansAbonnement: {
      titre: 'Aucun forfait en cours',
      detail: 'Tes parents doivent choisir une formule pour que tu puisses travailler.',
    },

    // Le disjoncteur. Réglé si haut qu'aucun élève ne devrait jamais lire ce
    // texte — mais s'il le lit, il doit comprendre que ce n'est pas sa faute
    // et que ce n'est pas une punition. D'où « demain » plutôt qu'un délai
    // vague : il sait quand revenir.
    PlafondJetons: {
      titre: 'On arrête pour aujourd’hui',
      detail:
        "Tu as énormément travaillé aujourd'hui — plus que ce qu'une journée permet. Repose-toi, on reprend demain.",
    },
  };

  const { titre, detail } = textes[motif] ?? textes.SansAbonnement;

  return (
    <div className="fin-seance fin-seance--quota">
      <strong>{titre}</strong>
      <span>{detail}</span>
      <Link to="/profil" className="btn btn--compact">
        Voir le forfait
      </Link>
      {prof && <span className="fin-seance__signature">— {prof}</span>}
    </div>
  );
}

/** Le filet de l'image retenue : une voix en pause ou bloquée ne la garde pas indéfiniment. */
const IMAGE_RETENUE_MAX_MS = 15000;

/**
 * L'ardoise : ce que le professeur a écrit, toujours sous les yeux.
 *
 * Nommée `ardoise` et non `tableau` : cette dernière classe désigne déjà les
 * tableaux de données de l'administration, et le panneau en héritait leur
 * bordure et leur fond — d'où son allure de simple carte.
 */
function Ardoise({
  contenu, prof, onMontrer, copieReference = null, tableauxPrecedents = [], imageMot = null, lecture = false,
}) {
  /**
   * L'IMAGE DU MOT TROUVÉ, AU TABLEAU — Camara, le 06/11/2026 : « les images ne doivent pas apparaître dans la
   * discussion mais au tableau ». Elle passe devant ce qui y était écrit (elle est plus récente : voir
   * `imageAuTableau`), mais SEULEMENT UNE FOIS CHARGÉE : une syllabe encore sans dessin laisse le tableau tel quel.
   */
  const [imageChargee, setImageChargee] = useState(null);
  // LE MOT À LIRE (07/11/2026) n'a pas d'image : il s'écrit en grand, tout de suite (voir `lib/lectureDImage.js`).
  const motALire = imageMot?.type === 'a-lire';
  // UN NOMBRE À LIRE (12/11/2026) : écrit en grand tant que son image n'est pas chargée (pas encore déposée, ou lente).
  const nombreEcrit = imageMot?.type === 'nombre' && imageChargee !== imageMot.image;
  const montrerImage = Boolean(imageMot && (motALire || nombreEcrit || imageChargee === imageMot.image));

  // Le tableau en grand. Une planche d'anatomie porte une douzaine de
  // légendes dans un panneau large comme un téléphone : lisible pour situer,
  // pas pour lire. L'agrandissement n'est donc pas un confort, c'est ce qui
  // rend la figure exploitable.
  const [agrandi, setAgrandi] = useState(false);
  // UN DESSIN ET SON ÉNONCÉ (29/11/2026), tout exercice : le dessin en haut, le texte dessous — voir `dessinAvecTexte`.
  const mixte = contenu ? dessinAvecTexte(contenu) : null;
  const dessin = mixte ? mixte.figure : contenu;

  /**
   * LE TABLEAU SE REPLIE SUR TÉLÉPHONE — Camara, le 23/09/2026 : « on perd
   * pas mal de place ; un bouton en bas "Afficher le tableau", comme ça
   * l'utilisateur l'affichera de lui-même quand il en a besoin ».
   *
   * IL PREND 42 % DE LA HAUTEUR, et la plupart du temps il est vide : ce
   * qu'on montre alors, c'est la phrase qui dit qu'il n'y a rien à montrer.
   *
   * MAIS IL S'OUVRE TOUT SEUL QUAND LE PROFESSEUR Y ÉCRIT. Un repli purement
   * manuel avait un défaut grave : le professeur écrit une fraction, dit
   * « regarde le tableau », et l'enfant l'a caché. À sept ans, on ne se dit
   * pas « il faut que j'appuie sur Afficher le tableau » — c'est le défaut,
   * déjà corrigé deux fois ailleurs, du professeur qui renvoie à ce que
   * l'enfant ne voit pas.
   *
   * ET IL NE SE ROUVRE PAS DANS LE DOS DE L'ENFANT. `contenuVu` retient ce
   * qui a déclenché l'ouverture : refermé, le tableau reste fermé tant que le
   * professeur n'écrit pas AUTRE CHOSE. Sans cette mémoire, le moindre rendu
   * rouvrirait un panneau que l'enfant vient de fermer.
   *
   * L'état vit ici et non dans `Chat` : il ne dépend que de `contenu`, qui est
   * la propriété de ce composant. Le hisser plus haut, c'est le faire voyager
   * à travers un fichier de cinq mille lignes pour rien.
   */
  const [ouvert, setOuvert] = useState(false);
  const contenuVu = useRef(null);

  useEffect(() => {
    if (!contenu || contenu === contenuVu.current) return;

    contenuVu.current = contenu;
    setOuvert(true);
  }, [contenu]);

  // Une image de mot qui arrive ouvre le tableau, comme un tableau écrit — une fois par image.
  const imageVue = useRef(null);
  useEffect(() => {
    if (!montrerImage || imageVue.current === imageMot.cle) return;
    imageVue.current = imageMot.cle;
    setOuvert(true);
  }, [montrerImage, imageMot]);

  /**
   * L'endroit montré, tenu ICI et non dans la figure.
   *
   * Il y a DEUX vues de la même figure — le panneau et le plein écran — donc
   * deux instances du composant. Tant que chacune gardait sa propre marque,
   * cliquer en grand la posait sur une vue qui se refermait aussitôt : le
   * professeur commentait un clic dont il ne restait aucune trace à l'écran, et
   * l'élève ne pouvait plus dire de quoi on parlait.
   *
   * Remis à zéro quand le tableau change : une marque survivante désignerait un
   * point sur une figure qui n'est plus là.
   */
  const [pointMontre, setPointMontre] = useState(null);
  useEffect(() => setPointMontre(null), [contenu]);

  /**
   * LA RAINURE À CRAIE DISPARAÎT DÈS QUE LE TABLEAU DÉFILE — Camara, le
   * 19/09/2026 : « quand il y a un scroll sur le tableau, cette barre ne doit
   * jamais apparaître, même si le contenu fait la taille de cent tableaux ».
   *
   * Elle est dessinée DANS la surface qui défile : dès que le texte dépasse,
   * elle remontait avec lui et coupait le tableau en deux, comme la fin d'un
   * tableau et le début d'un autre. On mesure donc le débordement — au
   * changement de contenu ET quand la surface change de taille — et la classe
   * `ardoise__surface--defile` la retire.
   */
  const surfaceRef = useRef(null);
  const [defile, setDefile] = useState(false);

  useEffect(() => {
    const surface = surfaceRef.current;
    if (!surface) return undefined;

    const mesurer = () => setDefile(surface.scrollHeight > surface.clientHeight + 1);
    mesurer();

    if (typeof ResizeObserver === 'undefined') return undefined;

    const observateur = new ResizeObserver(mesurer);
    observateur.observe(surface);
    if (surface.firstElementChild) observateur.observe(surface.firstElementChild);

    return () => observateur.disconnect();
  }, [contenu]);

  // Échap referme, comme partout ailleurs. Sans ça, un élève au clavier reste
  // coincé dans la vue plein écran.
  useEffect(() => {
    if (!agrandi) return undefined;

    const auClavier = (evenement) => {
      if (evenement.key === 'Escape') setAgrandi(false);
    };

    // LE FOND NE DÉFILE PLUS PENDANT L'AGRANDISSEMENT.
    //
    // Sans ça, la molette traverse la vue plein écran et fait défiler la
    // conversation derrière : l'élève croit faire glisser le schéma, et c'est
    // le cours qui bouge. On rend la barre au démontage, y compris si le
    // composant disparaît autrement qu'en refermant.
    const debordementInitial = window.document.body.style.overflow;
    window.document.body.style.overflow = 'hidden';

    window.addEventListener('keydown', auClavier);

    return () => {
      window.document.body.style.overflow = debordementInitial;
      window.removeEventListener('keydown', auClavier);
    };
  }, [agrandi]);

  return (
    <aside
      className={`ardoise${ouvert ? '' : ' ardoise--repliee'}`}
      aria-label="Le tableau du professeur"
    >
      <header className="ardoise__entete">
        <span className="ardoise__titre">Le tableau</span>
        {prof && <span className="ardoise__prof">écrit par {prof}</span>}

        {/* UN BOUTON QUI SE LIT, PAS UNE ICÔNE À DEVINER.
            Une double flèche dans un coin ne dit rien à un enfant de dix ans :
            il ne l'essaie pas, et il travaille sur une planche trop petite en
            croyant que c'est ainsi. Le mot fait ce qu'aucun pictogramme ne
            fait — il appelle le clic.

            SEULEMENT POUR UNE FIGURE. Un calcul ou une liste de mots à la craie
            n'a rien à gagner à l'agrandissement : le texte se lit déjà. Le
            proposer quand même apprendrait à l'élève que ce bouton ne sert à
            rien — et il ne l'essaierait plus le jour où une planche
            d'anatomie arrive.

            IL A QUITTÉ L'EN-TÊTE — Camara, le 23/09/2026 : sur téléphone,
            l'en-tête du tableau disparaît (on vient d'appuyer sur « Afficher
            le tableau », on sait ce qu'on regarde), mais « il faut quand même
            montrer le bouton Agrandir le schéma ». Il est donc posé sur la
            surface elle-même, où il survit à la disparition du bandeau — et
            où il est de toute façon mieux : un bouton qui agrandit une figure
            appartient à la figure, pas au titre au-dessus. */}
      </header>

      {/* Le même composant rendu en grand, et non une image à part : un
          schéma de la bibliothèque comme un dessin du professeur passent par
          le même chemin, donc il n'y a qu'un rendu à maintenir.

          RENDU DANS `document.body`, PAS ICI.

          Sous 1040 px, l'ardoise devient collante avec `z-index: 10` — ce qui
          crée un CONTEXTE D'EMPILEMENT. Le `z-index: 70` de la vue plein écran
          ne valait alors que dans ce contexte, lui-même sous la barre de
          navigation : sur mobile, la croix de fermeture et le bandeau
          d'interaction se retrouvaient cachés derrière l'en-tête, et l'élève
          ne pouvait plus refermer la figure.

          Un portail sort la vue de toute la hiérarchie. Elle ne dépend plus
          d'aucun ancêtre — ni de celui-ci, ni de ceux qu'on ajoutera. */}
      {agrandi && contenu && createPortal(
        <div
          className="tableau-plein"
          role="dialog"
          aria-modal="true"
          aria-label="Le tableau en grand"
          onClick={() => setAgrandi(false)}
        >
          <div className="tableau-plein__surface" onClick={(e) => e.stopPropagation()}>
            {dessin && estUnSchema(dessin) ? (
              // Montrer marche AUSSI en plein écran, et c'est même là qu'on
              // vise le mieux : une carte de France dans un panneau de trois
              // cents pixels ne se pointe pas au doigt.
              //
              // Le zoom n'entoure QUE la figure, jamais le texte : un calcul à
              // la craie se lit déjà, et des commandes de zoom au-dessus d'une
              // liste de mots inviteraient à un geste sans effet.
              <ZoomSchema>
                {(zoome) => (
                  <Schema
                    contenu={dessin}
                    point={pointMontre}
                    onPoint={setPointMontre}
                    // ZOOMÉ, ON NE MONTRE PLUS : ON DÉPLACE.
                    //
                    // Les deux gestes se terminent de la même façon — un
                    // relâchement — et les départager aux pixels marchait mal.
                    // Tant qu'on est zoomé, la figure se promène ; revenu à
                    // 100 %, elle se pointe de nouveau.
                    // LA VUE RESTE OUVERTE.
                    //
                    // Elle se refermait au clic, du temps où la marque était
                    // interne à chaque instance : la garder ouverte aurait
                    // affiché le point en grand et laissé le panneau vierge.
                    // La marque est partagée maintenant, et refermer coûterait
                    // à l'élève tout ce qu'il vient d'obtenir — un schéma
                    // lisible pendant que le professeur lui en parle. Il
                    // montre, il écoute, il montre encore.
                    onMontrer={zoome ? undefined : onMontrer}
                  />
                )}
              </ZoomSchema>
            ) : (
              <ContenuTableau
                contenu={contenu}
                copieReference={copieReference}
                tableauxPrecedents={tableauxPrecedents}
              />
            )}
          </div>

          <button
            type="button"
            className="tableau-plein__fermer"
            onClick={() => setAgrandi(false)}
            aria-label="Fermer"
          >
            ×
          </button>
        </div>,
        document.body,
      )}

      {/* Le contenu est centré dans la surface plutôt que collé en haut à
          gauche : une figure de six lignes perdue dans un panneau qui fait
          toute la hauteur de l'écran donne l'impression d'un espace vide.

          UNE FIGURE N'A PAS BESOIN DES MÊMES MARGES QU'UN TEXTE. Du texte à la
          craie se lit mal collé au cadre ; une planche d'anatomie, elle, ne
          demande qu'à être grande — chaque pixel rendu à la marge est un mot de
          légende en moins. Le modificateur ne sert qu'à ça. */}

      {/* AU-DESSUS DU TABLEAU, PAS DESSUS — Camara, le 23/09/2026 : « je
          trouve que la position est sur le schéma, tu peux pas le mettre un
          peu plus haut ? ». Posé en absolu dans un coin de la surface, il
          masquait forcément un bout de la figure ; et une figure n'a pas de
          coin libre — c'est une planche remplie jusqu'aux bords.

          Sur sa propre ligne, il ne peut plus recouvrir quoi que ce soit,
          quelle que soit l'image. Il ne coûte cette ligne que lorsqu'il
          existe, c'est-à-dire quand le professeur a dessiné. */}
      {dessin && estUnSchema(dessin) && !montrerImage && (
        <div className="ardoise__outils">
          {/* UNE ICÔNE ILLUSTRÉE, ET SEULEMENT ELLE — Camara, le 23/09/2026 :
              « mets l'icône agrandir.png dans le coin droit du tableau ».

              LE LIBELLÉ AVAIT ÉTÉ CHOISI CONTRE UNE ICÔNE, et la note d'alors
              disait vrai : une double flèche grise dans un coin ne dit rien à
              un enfant, il ne l'essaie pas. Mais ce n'est pas de cela qu'il
              s'agit ici — quatre flèches dorées qui écartent un cadre, dans le
              langage des jeux qu'il connaît, se lisent sans qu'on les explique.
              Le mot, lui, coûtait une ligne au-dessus du tableau ou un pavé
              posé sur la figure : les deux ont été essayés, les deux gênaient.

              `aria-label` REMPLACE LE MOT DISPARU : ce que l'œil comprend du
              dessin, un lecteur d'écran ne l'a pas. */}
          <button
            type="button"
            className="ardoise__agrandir"
            aria-label="Agrandir le schéma"
            title="Agrandir le schéma"
            onClick={() => setAgrandi(true)}
          >
            <img src={iconeAgrandir} alt="" />
          </button>
        </div>
      )}

      <div
        ref={surfaceRef}
        className={[
          'ardoise__surface',
          contenu && !mixte && estUnSchema(contenu) && !montrerImage ? 'ardoise__surface--figure' : '',
          mixte && !montrerImage ? 'ardoise__surface--figure-texte' : '',
          montrerImage ? 'ardoise__surface--image' : '',
          // LA LECTURE À VOIX HAUTE (06/11/2026) : le texte à lire, en gros, pour un enfant qui apprend à lire.
          lecture && !montrerImage && contenu && !mixte && !estUnSchema(contenu) ? 'ardoise__surface--lecture' : '',
          defile ? 'ardoise__surface--defile' : '',
        ].filter(Boolean).join(' ')}
      >
        {/* Une clé qui change avec le contenu : React remonte le bloc, et
            l'animation d'écriture rejoue à chaque fois que le professeur
            efface pour écrire autre chose. */}
        {/* Deux registres sur la MÊME surface, et non deux panneaux : un
            calcul reste du texte à la craie, un schéma devient un dessin. Le
            cadre, l'en-tête et le fond ne bougent pas — pour l'élève c'est le
            même tableau, le professeur y écrit ou y dessine. */}
        {/* L'image se charge en coulisse ; elle ne remplace le tableau qu'une fois prête. */}
        {imageMot && imageMot.image && imageChargee !== imageMot.image && (!montrerImage || nombreEcrit) && (
          <img src={imageMot.image} alt="" hidden onLoad={() => setImageChargee(imageMot.image)} />
        )}
        {montrerImage ? (
          <figure
            className={`image-mot image-mot--tableau image-mot--${imageMot.type}`}
            aria-label={motALire ? 'Le mot à lire' : imageMot.type === 'nombre' ? `Le nombre à lire : ${libelleDuNombre(imageMot.mot)}` : `Image ${imageMot.type === 'syllabe' ? 'de la syllabe' : imageMot.type === 'son' ? 'du son de' : 'du mot'} ${imageMot.mot}`}
            key={imageMot.cle}
          >
            {motALire
              ? <p className="image-mot__a-lire" lang="fr">{imageMot.mot}</p>
              : nombreEcrit
                ? <NombreAuTableau cible={imageMot.mot} />
                : <img className="image-mot__image" src={imageMot.image} alt={imageMot.type === 'nombre' ? libelleDuNombre(imageMot.mot) : imageMot.mot} width="240" height="240" />}
            {/* L'image d'une syllabe porte déjà son mot, la syllabe en couleur (« BElette ») : rien à écrire dessous.
                Celle d'un son anglais aussi (« cAt / Chat »). */}
            {imageMot.type === 'mot' && <figcaption className="image-mot__mot">{imageMot.mot}</figcaption>}
          </figure>
        ) : mixte ? (
          <div className="ardoise__figure-et-texte">
            <div className="ardoise__figure-et-texte__dessin">
              <Schema
                contenu={mixte.figure}
                key={mixte.figure}
                onMontrer={onMontrer}
                point={pointMontre}
                onPoint={setPointMontre}
              />
            </div>
            <ContenuTableau
              contenu={mixte.texte}
              copieReference={copieReference}
              tableauxPrecedents={tableauxPrecedents}
              key={mixte.texte}
            />
          </div>
        ) : contenu && estUnSchema(contenu) ? (
          <Schema
            contenu={contenu}
            key={contenu}
            onMontrer={onMontrer}
            point={pointMontre}
            onPoint={setPointMontre}
          />
        ) : contenu ? (
          // Une correction de dictée s'y affiche avec ses erreurs numérotées,
          // au même endroit des deux textes — voir `ComparaisonDictee`.
          <ContenuTableau
            contenu={contenu}
            copieReference={copieReference}
            tableauxPrecedents={tableauxPrecedents}
            key={contenu}
          />
        ) : (
          <p className="ardoise__vide">
            <span className="ardoise__craie" aria-hidden="true" />
            Ce que ton professeur écrit apparaîtra ici,
            <br />
            et y restera tant qu'il n'écrit pas autre chose.
          </p>
        )}
      </div>

      {/* LE BOUTON D'AFFICHAGE, EN BAS — voulu là par Camara. Écrit en dernier
          dans l'`aside`, qui est une colonne : il tombe donc sous le tableau,
          et l'ardoise étant collée au bas de l'écran sur téléphone, il reste
          atteignable sans rien dérouler.

          LA PASTILLE DIT QU'IL Y A QUELQUE CHOSE À VOIR. Refermé par l'enfant
          alors que le professeur avait écrit, le bandeau serait muet : rien ne
          distinguerait un tableau vide d'un tableau plein qu'on a rangé.
          `aria-expanded` porte la même information pour un lecteur d'écran.

          Masqué au-dessus de 1040 px : en colonnes, le tableau est à côté de
          la discussion et ne prend la place de rien. */}
      <button
        type="button"
        className="ardoise__bascule"
        aria-expanded={ouvert}
        onClick={() => setOuvert((etait) => !etait)}
      >
        <span className="ardoise__bascule-fleche" aria-hidden="true" />
        {ouvert ? 'Cacher le tableau' : 'Afficher le tableau'}
        {!ouvert && contenu && (
          <span className="ardoise__bascule-pastille" aria-hidden="true" />
        )}
      </button>
    </aside>
  );
}

/**
 * Où survit l'état d'une dictée en cours, séance par séance.
 *
 * Hors du composant : une fonction recréée à chaque rendu compterait comme
 * dépendance des effets qui la lisent, et les relancerait sans cesse.
 */
const cleDictee = (id) => `school-ia-dictee-${id}`;

/**
 * UN ÉTAT DE DICTÉE SE PÉRIME, ET VITE.
 *
 * Il sert à survivre à un F5 — quelques secondes. Gardé sans limite, il
 * ressuscitait la dictée de la veille au début de la séance suivante :
 * panneau « Ta copie » ouvert d'office, question du support jamais posée, et
 * un professeur qui renvoie l'élève vers des boutons qui ne s'affichent pas.
 *
 * Deux heures : au-delà, l'enfant n'est plus devant le même écran, et
 * reposer la question vaut mieux que deviner à sa place.
 */
const VIE_ETAT_DICTEE = 2 * 60 * 60 * 1000;
/** Le même texte que `PromptsPedagogiques.SonFait` : le professeur en connaît le sens. */
const SON_FAIT = '🔊 Bien reçu';

export default function Chat() {
  const { eleveId, matiereId } = useParams();
  // L'affichage adapté aux besoins particuliers de l'élève (11/10/2026) — voir `lib/besoins.js`.
  useAffichageEleve(eleveId);
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const {
    conversation, messages, reponseEnCours, streaming, loading, error, quota, echeance, profRevient, profLent, relance,
  } = useSelector((state) => state.chat);
  const { liste } = useSelector((state) => state.eleves);
  const eleve = liste.find((e) => String(e.id) === String(eleveId));

  // La classe règle le temps laissé avant d'envoyer une réponse dite : voir `delaiAssemblage`.
  const classeRef = useRef(null);
  classeRef.current = eleve?.niveauLibelle;

  const [tableauRappele, setTableauRappele] = useState(null);
  const [saisie, setSaisie] = useState('');

  /**
   * LE CHAMP APPARTIENT À CELUI QUI L'A REMPLI.
   *
   * Relevé en séance, une fois sur deux : « j'écris et d'un coup tout s'efface
   * dans ce que j'ai écrit ». La voix et le clavier écrivent dans le MÊME
   * champ, et la voix ne regardait jamais ce qui s'y trouvait déjà. Un souffle,
   * un bruit de clavier, la voix du professeur dans le micro — n'importe quelle
   * transcription provisoire remplaçait la phrase en cours de frappe.
   *
   * Pire que l'effacement : le tour partait. Un envoi vide le champ, donc ce
   * qu'il tapait disparaissait ET une phrase qu'il n'avait pas dite partait au
   * professeur.
   *
   * Dès qu'il y a du texte TAPÉ dans le champ, la voix se met en retrait : elle
   * n'affiche plus, elle n'accumule plus, elle n'envoie plus. Quelqu'un qui tape
   * n'est pas en train de dicter, et le geste pour lui rendre la parole est
   * celui qu'il ferait de toute façon — vider le champ.
   *
   * Deux formes du même fait : l'état pour l'affichage, la ref pour les
   * rappels du micro, qui sont créés une fois et ne verraient jamais l'état
   * changer.
   */
  const [saisieTapee, setSaisieTapee] = useState(false);
  const saisieTapeeRef = useRef(false);

  // « armerEnvoi » est défini plus bas que les endroits qui rendent le micro sourd
  // (26/10/2026) : une référence le leur tend.
  const armerEnvoiRef = useRef(null);

  /**
   * Le champ vient du clavier.
   *
   * On coupe aussi l'ÉMISSION du micro : garder les trois verrous sans cesser
   * d'envoyer le son reviendrait à payer des minutes de transcription pour un
   * texte qu'on jette. La liaison, elle, reste ouverte — sa consigne demande au
   * professeur de faire taper trois lettres quand une terminaison ne s'entend
   * pas, et rouvrir une session pour « ée » coûterait plus que l'économie.
   */
  const taper = (valeur) => {
    const tapee = valeur.trim().length > 0;
    saisieTapeeRef.current = tapee;
    setSaisieTapee(tapee);
    setSaisie(valeur);

    // IL CORRIGE SA TRANSCRIPTION : LE CHAMP DEVIENT LA SEULE VÉRITÉ — remonté
    // par un parent le 26/10/2026 : sa fille effaçait ce que le micro avait
    // écrit, réécrivait, envoyait, et le professeur recevait l'ancien texte ET
    // le nouveau. Trois causes, toutes ici : l'envoi programmé sur l'ancien
    // texte partait quand même ; la mémoire de la parole, intacte, revenait
    // dans le champ dès qu'il était vidé ; et le micro continuait de
    // transcrire la phrase d'avant. Dès la première touche, tout cela cesse.
    const encours = assemblageRef.current;
    if (encours.minuteur) clearTimeout(encours.minuteur);
    assemblageRef.current = { texte: '', minuteur: null };
    partielRef.current = '';
    partielConsommeRef.current = false;
    ecouteRef.current?.oublierLeTourEnCours?.();

    // Le moteur du navigateur, en repli, n'a pas de pause : d'où l'appel
    // facultatif. Les trois verrous, eux, valent pour les deux.
    // Vider le champ pendant un passage d'écoute ne rouvre pas le micro.
    ecouteRef.current?.suspendre?.(tapee || lecteurRef.current?.ecouteEnCours);
  };

  /** Le champ est vidé : la voix reprend la main, et la parole aussi. */
  const viderSaisie = () => {
    saisieTapeeRef.current = false;
    setSaisieTapee(false);
    setSaisie('');
    ecouteRef.current?.suspendre?.(Boolean(lecteurRef.current?.ecouteEnCours));
  };

  // La copie du contrôle qui vient d'être rendu : l'identifiant pour la
  // récupérer, et son contenu quand l'élève l'ouvre.
  const [copieId, setCopieId] = useState(null);
  const [copie, setCopie] = useState(null);
  const [copieEnCours, setCopieEnCours] = useState(false);

  /**
   * ALLUMÉ PAR DÉFAUT, ET C’EST UN CHANGEMENT DU 04/09/2026.
   *
   * Le défaut était « éteint » : le mode ne s’allumait que si l’élève
   * l’avait activé une fois sur CET appareil. Invisible sur les machines
   * de test, où il l’avait été depuis longtemps ; flagrant sur un
   * téléphone neuf, où le micro restait fermé et où l’élève devait
   * cliquer avant chaque phrase — dans un produit dont toute la promesse
   * est de PARLER à un professeur.
   *
   * `!== '0'` ET NON `=== '1'` : la nuance est ce qui distingue « jamais
   * répondu » de « répondu non ». Celui qui a explicitement éteint le mode
   * garde son choix ; celui qui n’a jamais rien touché reçoit le défaut.
   * Tester l’égalité à `'1'` confondait les deux, au détriment du second.
   */
  /**
   * AU CP, « APPUIE ET PARLE » PAR DÉFAUT — Camara, le 12/11/2026, après Vanessa et Nour (téléphone sur haut-parleur,
   * la maman à côté, des phrases qui ne partaient pas). Un enfant de CP ne maîtrise pas l'outil et son parent parle à
   * côté de lui : on ne devine plus quand il a fini, il le DIT par un appui sur « J'ai fini ». Le parent peut remettre
   * les mains libres (choix gardé à part, `school-ia-mains-libres-cp`) ; les autres classes ne changent pas.
   */
  const estCP = estClasseCP(eleve?.niveauLibelle);
  const lireMainsLibres = (cp) => mainsLibresAuDepart(cp, (cle) => localStorage.getItem(cle));

  const [mainsLibres, setMainsLibres] = useState(() => lireMainsLibres(estCP));
  const [envoiParole, setEnvoiParole] = useState(false);

  // Incrémenté chaque fois que le professeur se tait. C'est le signal qui
  // rend la parole à l'élève : un simple effet sur `streaming` ouvrirait le
  // micro pendant que la voix joue encore, et le professeur s'entendrait.
  const [tourDeParole, setTourDeParole] = useState(0);

  // Durée de la séance en cours. Repart de zéro à chaque entrée dans le
  // cours : c'est le temps de travail du moment qui intéresse l'élève, pas le
  // cumul depuis l'inscription.
  //
  // LU DÈS LE PREMIER RENDU, et pas seulement dans l'effet qui suit. Ce qui en
  // dépend — la séance est-elle déjà terminée ? — se décide avant que le
  // premier effet ne s'exécute. Partir de zéro puis corriger laissait une
  // fenêtre où la séance paraissait neuve, et l'au revoir repartait.
  //
  // `seance` vaut 1 au montage : c'est le numéro de la séance d'origine, celui
  // sous lequel le départ a été enregistré.
  const [secondes, setSecondes] = useState(
    () => ecouleDepuisLeDepart({ eleveId, matiereId, seance: 1 }),
  );

  // UNE NOUVELLE SÉANCE, PAS UN RECHARGEMENT (signalement #74 v2) : aucun départ
  // gardé pour elle (« Quitter » l'efface, un F5 le garde). Lu au PREMIER rendu,
  // avant que le chronomètre n'en pose un — y compris au double montage de React.
  const [nouvelleSeance] = useState(() => !departGarde({ eleveId, matiereId, seance: 1 }));

  // Numéro de la séance dans cette visite. Sert uniquement à faire repartir le
  // chronomètre quand l'élève en relance une : changer cette valeur suffit à
  // redémarrer l'effet, sans remonter tout le composant ni recharger la page.
  const [seance, setSeance] = useState(1);

  // LE COURS EN PAUSE — Camara, le 03/11/2026 : « le timer s'arrête, la détection
  // de voix est coupée, l'enfant ne peut plus du tout écrire ». Lu dès le premier
  // rendu : une page rechargée pendant la pause y reste, sans ouvrir le micro.
  const [enPause, setEnPause] = useState(
    () => pauseEnregistree({ eleveId, matiereId, seance: 1 }),
  );
  const enPauseRef = useRef(enPause);
  enPauseRef.current = enPause;

  // Le micro ouvert à la main, hors détection automatique : il se rouvre à la reprise.
  const micManuelAvantPauseRef = useRef(false);

  // Ce que les pauses ont repoussé de la coupure du forfait.
  const decalageEcheanceRef = useRef(0);
  const echeanceVueRef = useRef(null);

  // Le document en attente d'envoi. Trois choses à retenir en même temps : le
  // fichier local (pour le nom, la taille et l'aperçu immédiat), son identifiant
  // une fois monté (c'est lui qui partira avec le message), et l'état du dépôt.
  // LES DOCUMENTS EN ATTENTE, dans l'ordre où l'élève les a ajoutés — Camara,
  // le 16/09/2026 : plusieurs photos ou fichiers, une liste, un seul envoi,
  // et le professeur a tout en tête d'un coup. Chaque entrée :
  // { cle, fichier, apercu, enCours, id, erreur }.
  const [piecesEnAttente, setPiecesEnAttente] = useState([]);

  // Image agrandie, ou null. Une visionneuse plutôt qu'un nouvel onglet : le
  // blob a une URL locale, et l'ouvrir ailleurs sortirait l'élève du cours.
  const [agrandie, setAgrandie] = useState(null);

  const [parametres] = useSearchParams();
  const dureeChoisie = Number(parametres.get('duree'));

  /**
   * L'élève a-t-il dit écouter sur un haut-parleur ?
   *
   * DANS L'ADRESSE, ET PAS DANS UN ÉTAT REACT : un rechargement de page en
   * plein cours — un enfant qui tire sur le câble, un téléphone qui met
   * l'onglet en veille — ferait sinon repartir la séance en duplex intégral
   * sur un appareil qui ne le supporte pas, sans que personne ne repose la
   * question.
   *
   * Le défaut est « avec casque » : c'est le comportement historique, et
   * c'est celui qu'on veut pour un lien ancien ou recopié à la main.
   */
  const sansCasque = parametres.get('casque') === '0';

  /**
   * Le contrôle que l'élève vient préparer, quand il est arrivé par
   * « Préparer ce contrôle » — le professeur ouvre alors dessus au lieu de le
   * proposer.
   *
   * DANS L'ADRESSE POUR LA MÊME RAISON QUE LE CASQUE : un F5 en plein cours ne
   * doit pas faire perdre le sujet de la séance. Le serveur revérifie qu'il
   * appartient bien à cet élève, dans cette matière ; un lien recopié ou
   * périmé est simplement ignoré.
   */
  const controleId = Number(parametres.get('controleId')) || null;

  /**
   * D'OÙ VIENT L'ÉLÈVE — 'controle', 'bilan', 'examen', ou rien pour un cours
   * normal — et l'épreuve préparée. Voulu par Camara le 14/09/2026 : le
   * professeur sait par quel bouton l'élève est entré, et ne parle que de ça.
   * Dans l'adresse pour la même raison que le contrôle ; le serveur revérifie.
   */
  const modeSeance = parametres.get('mode');
  const epreuveCode = parametres.get('epreuve');

  const dureeSeance = DUREES_VALIDES.includes(dureeChoisie) ? dureeChoisie : 25;

  const restant = Math.max(0, dureeSeance * 60 - secondes);

  // Un contrôle est-il commencé et non rendu ? On regarde le dernier message
  // du professeur, ou le flux en cours s'il est en train de parler.
  //
  // On remonte l'historique et on s'arrête au PREMIER marqueur rencontré :
  // trois le referment — la copie rendue, l'abandon, et rien d'autre — un seul
  // l'ouvre. L'abandon est le cas qui manquait : le serveur l'écrit dans un
  // message à lui seul, qui n'ouvrait ni ne fermait rien et se faisait donc
  // ignorer. On remontait jusqu'à l'ouverture restée béante, et l'indicateur
  // « Contrôle » ne s'éteignait plus jamais — avec, derrière, le rab de
  // dépassement accordé à tort et la séance qui refusait de se terminer.
  const evaluationEnCours = useMemo(() => {
    if (evaluationOuverte(reponseEnCours)) return true;
    if (evaluationRendue(reponseEnCours)) return false;

    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role !== 'assistant') continue;
      if (evaluationAbandonnee(messages[i].contenu)) return false;
      if (evaluationRendue(messages[i].contenu)) return false;
      if (evaluationOuverte(messages[i].contenu)) return true;
    }

    return false;
  }, [messages, reponseEnCours]);

  // Secondes écoulées au-delà du temps prévu.
  const depasse = Math.max(0, secondes - dureeSeance * 60);

  // Le rab est épuisé : on reprend la main. Une fois posé, l'état ne se
  // retire pas — sinon la fin du contrôle rouvrirait la séance.
  const [rabEpuise, setRabEpuise] = useState(false);

  // L'EXCEPTION DE DÉPASSEMENT. Le temps est écoulé, mais l'élève est au
  // milieu d'un contrôle : on laisse tourner. Le couper avant qu'il ait rendu
  // sa copie lui laisserait une note qui ne veut rien dire et le sentiment
  // d'avoir été sanctionné par une horloge.
  const depassement = restant === 0 && evaluationEnCours && !rabEpuise;

  /**
   * L'élève a demandé à s'arrêter, le professeur a dit au revoir.
   *
   * Le marqueur du professeur ne suffit PAS à fermer la séance : il lui est
   * arrivé de conclure de son propre chef avec près de quatre minutes au
   * compteur. Trois minutes perdues par séance, sur un abonnement, c'est du
   * temps payé qui n'est jamais rendu.
   *
   * On n'accepte donc l'adieu que dans deux cas :
   *   — l'application a déjà invité le professeur à saluer (les trente
   *     secondes, l'échéance, la clôture forcée d'un contrôle) ;
   *   — le dernier message de l'élève dit qu'il s'en va.
   *
   * Sinon le marqueur est ignoré, il est retiré de l'affichage comme les
   * autres balises, et le cours continue. Le professeur enchaînera au tour
   * suivant.
   *
   * On retient l'INDICE du message validé, pas un simple booléen. Un booléen
   * ne redescendait jamais : en rouvrant une séance close, l'historique
   * chargé portait l'ancien au revoir, la séance se verrouillait, et le
   * message d'accueil qui arrivait derrière ne la rouvrait pas — l'élève se
   * retrouvait salué par son professeur devant un clavier mort.
   */
  const [indexAdieu, setIndexAdieu] = useState(null);

  // Le dernier message du professeur. C'est lui seul qui compte : dès qu'il en
  // arrive un nouveau sans balise, la séance se rouvre d'elle-même.
  const indexDernierProf = useMemo(
    () => messages.map((m) => m.role).lastIndexOf('assistant'),
    [messages],
  );

  // La balise, OU un au revoir mutuel en toutes lettres — voir l'effet qui
  // valide l'adieu, plus bas : c'est lui qui a posé `indexAdieu`, et il ne le
  // fait que corroboré.
  const adieuFait =
    indexDernierProf !== -1
    && indexDernierProf === indexAdieu
    && (seanceClose(messages[indexDernierProf].contenu)
      || prendConge(messages[indexDernierProf].contenu));

  /**
   * LE PROFESSEUR VIENT DE DEMANDER UN DOCUMENT : LES DEUX BOUTONS S'ALLUMENT.
   *
   * Éteints tant que le tour actuel n'a rien demandé. Le trombone et la
   * caméra restent alors des icônes parmi d'autres — rien ne les distingue
   * quand rien ne les réclame.
   */
  const [docDemande, setDocDemande] = useState(false);

  /**
   * LA COPIE D'UN CONTRÔLE PASSÉ — voir `copieControle.js`. Lue dans les
   * messages à chaque rendu : un F5 retrouve la carte où elle en était.
   */
  /**
   * La réponse à « L'énoncé et ta copie sont-ils séparés ? », par contrôle.
   * ELLE NE VIT PAS DANS LES MESSAGES : un clic n'envoie rien au professeur —
   * voir `choisirCopie`. Posée au clic, relue sur le serveur après un F5.
   */
  const [choixCopie, setChoixCopie] = useState({});

  /**
   * LA FILE DE LA COPIE — Camara, le 26/09/2026 : « le fichier rentre dans la
   * file d'attente le temps que l'élève importe sa copie ». L'énoncé et la
   * copie importés depuis la carte sont DÉPOSÉS sur le serveur, mais ne partent
   * au professeur qu'ENSEMBLE, une fois tout là. Avant, chaque pièce partait
   * seule : le professeur répondait entre les deux, redemandait la copie, et la
   * question « séparés ? » revenait.
   *
   * `cle` rattache la file à UNE demande de copie : une nouvelle demande
   * repart d'une file vide.
   */
  const [fileCopie, setFileCopie] = useState({
    cle: null, enonce: null, copie: null, envoi: false, erreur: null,
  });

  const etatCopie = useMemo(
    () => etatCopieControle(messages, choixCopie),
    [messages, choixCopie],
  );

  /**
   * L'ÉNONCÉ SEUL, POUR SE FAIRE EXPLIQUER UN EXERCICE — Camara, le
   * 20/09/2026. Relu dans le fil comme la copie : un F5 retrouve la carte.
   * Voir `enonceExercice.js` pour ce qui la referme.
   */
  const etatEnonceSeul = useMemo(() => etatEnonce(messages), [messages]);
  const enonceDemande = Boolean(etatEnonceSeul);

  /**
   * LE CHOIX « JUSTE L'ÉNONCÉ », PAR OUVERTURE DE FENÊTRE.
   *
   * Il ne part PAS au professeur : l'écran sait déjà quoi afficher, et un
   * aller-retour au modèle pour une question déjà répondue se paie en jetons
   * comme en secondes d'attente. Même motif que `choixCopie`.
   */
  const [choixEnonce, setChoixEnonce] = useState({});

  /**
   * L'ÉTIQUETTE DE L'ÉNONCÉ, posée au clic et consommée par l'envoi.
   *
   * Séparée de `rolePieceRef`, qui appartient à la copie d'un contrôle et
   * porte un numéro de contrôle : les deux fenêtres ne peuvent pas être
   * ouvertes en même temps, mais partager la même référence les aurait liées
   * pour rien — et un énoncé serait parti étiqueté « copie du contrôle n° 0 ».
   */
  const enonceEnAttenteRef = useRef(false);

  /**
   * SUR QUOI IL COMPOSE SON ÉVALUATION — Camara, le 18/09/2026.
   *
   * `null` veut dire « la question est posée, sans réponse » : c'est le
   * moment où la carte s'affiche. `undefined`, elle n'a jamais été posée.
   *
   * À NE PAS CONFONDRE AVEC `etatCopie` juste au-dessus, qui parle du
   * contrôle passé à l'ÉCOLE et dont on regarde la copie après coup. Ici,
   * c'est l'évaluation que le professeur fait passer MAINTENANT.
   */
  const support = useMemo(() => supportChoisi(messages), [messages]);

  /**
   * SUR QUOI IL ÉCRIT SON TEXTE — Camara, le 18/09/2026, « comme pour la
   * dictée ».
   *
   * TROISIÈME SUPPORT DE CE FICHIER, et ils ne se confondent pas : `support`
   * juste au-dessus est celui d'une ÉVALUATION (cahier ou ordinateur),
   * `modeDictee` plus bas celui d’une DICTÉE, et celui-ci celui d’un TEXTE à
   * rédiger. Trois exercices, trois questions, trois faits différents envoyés
   * au professeur.
   */
// LUS DANS `envoyerTexte`, HORS DU CYCLE DE RENDU : une réponse dite à voix
  // haute à une carte de choix doit valoir un clic — voir plus bas. Des refs,
  // parce que `envoyerTexte` est mémorisé et ne voit pas l'état du rendu.
  const dicteeEnAttenteRef = useRef(false);
  const choisirModeDicteeRef = useRef(null);
  const supportEcritEnAttenteRef = useRef(false);

  const supportEcrit = useMemo(() => supportEcritChoisi(messages), [messages]);

  supportEcritEnAttenteRef.current = supportEcrit === null;

  // L'ENFANT ÉCRIT LE SON QU'IL ENTEND — Camara, le 05/11/2026, voir supportSon.js. Des refs lues
  // dans `envoyerTexte`, pour la raison de `cahierRef` : son identité ne doit pas changer.
  const supportSon = useMemo(() => supportSonChoisi(messages), [messages]);
  const copieSonEnAttente = useMemo(() => copieSonAttendue(messages), [messages]);
  const supportSonEnAttenteRef = useRef(false);
  const copieSonEnAttenteRef = useRef(false);
  supportSonEnAttenteRef.current = supportSon === null;
  const sonAuClavierRef = useRef(false);
  sonAuClavierRef.current = supportSon === SON_CLAVIER;
  copieSonEnAttenteRef.current = copieSonEnAttente;

  // DES MOTS OU DES PHRASES (01/11/2026) — voir typeDictee.js. Au lycée, le
  // serveur dit `dicteeAuChoix: false` : la carte ne s'affiche jamais.
  const typeDictee = useMemo(() => typeDicteeChoisi(messages), [messages]);
  // QUEL EXERCICE DE SONS (07/11/2026) : null = la carte attend son choix.
  const exerciceSons = useMemo(() => exerciceSonsChoisi(messages), [messages]);
  // Ce qu'il a demandé (« mots », « syllabes ») : la carte ne propose que ces exercices.
  const sujetExerciceSons = useMemo(
    () => sujetDuChoix([...messages].reverse().find((m) => m?.role === 'assistant')?.contenu),
    [messages],
  );
  const exerciceSonsEnAttenteRef = useRef(false);
  exerciceSonsEnAttenteRef.current = exerciceSons === null;
  const sujetExerciceSonsRef = useRef(null);
  sujetExerciceSonsRef.current = sujetExerciceSons;
  const typeDicteeEnAttente = typeDictee === null && conversation?.dicteeAuChoix !== false;
  const typeDicteeEnAttenteRef = useRef(false);
  typeDicteeEnAttenteRef.current = typeDicteeEnAttente;

  /**
   * LA CARTE ATTEND : LES AUTRES CHEMINS D'ENVOI SONT FERMÉS.
   *
   * Voulu par Camara le 13/09/2026 : « tout ce qui est envoi de copie et
   * d'énoncé de contrôle doit forcément passer par cette question ». Tant que
   * la carte n'a pas tout reçu, le trombone, la caméra et le scanner généraux
   * sont désactivés — sinon la feuille partirait sans étiquette, et sans que
   * la question ait été posée.
   */
  const copieBloquante = Boolean(etatCopie && !etatCopie.complet);

  useEffect(() => {
    const contenu = indexDernierProf !== -1 ? messages[indexDernierProf]?.contenu : null;

    // UNE COPIE DE CONTRÔLE NE PASSE PAS PAR LE TROMBONE : si le message porte
    // [COPIE_CONTROLE], c'est la carte qui répond — le trombone ne s'allume pas.
    if (!demandeDocument(contenu) || lireDemandeCopie(contenu) !== null) {
      setDocDemande(false);
      return undefined;
    }

    setDocDemande(true);

    // LE TEXTE PEUT ÊTRE FINI SANS QUE LA VOIX LE SOIT : la synthèse lit en
    // retard sur ce qui s'affiche. Tant qu'il reste quelque chose en file —
    // `streaming` ou `estOccupe()` — les boutons restent en évidence.
    if (streaming || lecteurRef.current.estOccupe()) {
      const minuteur = setInterval(() => {
        if (!streaming && !lecteurRef.current.estOccupe()) {
          setDocDemande(false);
          clearInterval(minuteur);
        }
      }, 250);

      return () => clearInterval(minuteur);
    }

    return undefined;
  }, [messages, indexDernierProf, streaming]);

  /**
   * Les au revoir déjà REFUSÉS, par index de message.
   *
   * UN REFUS DOIT ÊTRE DÉFINITIF, ET IL NE L'ÉTAIT PAS.
   *
   * Cet effet se rejoue à chaque seconde — le temps restant est dans ses
   * dépendances. Un au revoir refusé à quatre-vingts secondes était donc
   * réexaminé soixante fois, et finissait par être ACCEPTÉ dès que le reste
   * passait sous le seuil de tolérance. La séance se fermait alors sur une
   * salutation prononcée une minute plus tôt, dans un contexte qui n'existait
   * plus : entre-temps l'élève avait répondu, et le professeur lui avait
   * répondu à son tour.
   *
   * Relevé en séance : le professeur salue à 1 min 20 en cours d'anglais, sa
   * consigne du moment lui disant « fais le bilan, ne dis pas encore au
   * revoir ». La séance s'est refermée avec du temps payé au compteur.
   *
   * On garde donc la décision. Ce qui a été jugé prématuré une fois le reste
   * pour toujours — c'est au professeur de saluer à nouveau quand l'heure sera
   * vraiment venue, et le minuteur l'y invite de lui-même à zéro.
   */
  const adieuxRefusesRef = useRef(new Set());

  useEffect(() => {
    if (indexDernierProf === -1 || indexDernierProf === indexAdieu) return;
    if (adieuxRefusesRef.current.has(indexDernierProf)) return;

    const contenu = messages[indexDernierProf].contenu;
    const balise = seanceClose(contenu);

    // L'AU REVOIR MUTUEL, MÊME SANS LA BALISE.
    //
    // Relevé par Camara le 11/09/2026 : « OK, à la prochaine » — « À bientôt
    // Bilal ! » — et la séance restait ouverte jusqu'à la fin du minuteur, le
    // professeur ayant oublié [FIN_SEANCE]. Deux personnes qui se sont dit au
    // revoir ont fini leur cours ; la balise n'est qu'un moyen de le savoir.
    //
    // Trois verrous, pour ne jamais fermer un cours par erreur :
    // - le professeur PREND CONGÉ en toutes lettres (`prendConge`, sans
    //   « salut », qui dit aussi bonjour) ;
    // - il répond DIRECTEMENT à l'élève — le message juste avant est le sien.
    //   À l'accueil, le message précédent est l'au revoir de la dernière fois,
    //   celui du professeur : rien ne peut se refermer sur une arrivée ;
    // - et ce message de l'élève annonce qu'il part.
    const repondDirectement = messages[indexDernierProf - 1]?.role === 'user';
    const conge = !balise && repondDirectement && prendConge(contenu);

    if (!balise && !conge) return;

    // Le message de l'élève auquel ce dernier tour répond.
    const question = messages
      .slice(0, indexDernierProf)
      .reverse()
      .find((m) => m.role === 'user');

    if (conge) {
      if (demandeArret(question?.contenu)) {
        setIndexAdieu(indexDernierProf);
        annoncesRef.current.fin = true;
      }

      // Un au revoir en mots que l'élève n'a pas demandé ne ferme rien — et
      // ne se condamne pas non plus : ce n'était peut-être qu'une formule.
      return;
    }

    // Troisième cas d'acceptation : il ne reste presque plus rien.
    //
    // Le garde-fou existe pour empêcher le professeur de voler des minutes
    // payées. À moins d'une minute de la fin, il n'y a plus rien à voler — et
    // refuser son au revoir coûte bien plus cher que de l'accepter : la séance
    // reste ouverte, le minuteur atteint zéro, et l'élève se fait dire au
    // revoir une seconde fois par l'annonce d'échéance.
    const presqueFini = restant > 0 && restant <= FIN_TOLEREE;

    if (annoncesRef.current.fin || presqueFini || demandeArret(question?.contenu)) {
      setIndexAdieu(indexDernierProf);

      // Plus aucune annonce derrière : les adieux sont dits.
      annoncesRef.current.fin = true;
      return;
    }

    adieuxRefusesRef.current.add(indexDernierProf);

    if (process.env.NODE_ENV !== 'production') {
      console.warn(
        '[seance] Au revoir ignore : le professeur conclut de lui-meme alors que '
          + "l'eleve n'a rien demande et que le temps n'est pas ecoule. "
          + `Restant : ${restant} s.`,
      );
    }
  }, [messages, indexDernierProf, indexAdieu, restant]);

  // Le temps est écoulé : l'élève ne peut plus rien envoyer. Le professeur, lui,
  // termine sa conclusion — c'est la parole de l'élève qu'on ferme, pas la sienne.
  // Un forfait épuisé et un au revoir ferment la séance de la même façon.
  const seanceTerminee =
    quota !== null || adieuFait || (restant === 0 && (!evaluationEnCours || rabEpuise));

  // « CHOISIR MON CHAPITRE » (30/11/2026) : cours classique seulement (pas de `mode`), interrupteur des Modes.
  // La séance « a commencé » dès que l'enfant a envoyé un message DANS CETTE SÉANCE : la fenêtre demande alors
  // confirmation. `sujetChoisi` : le dernier chapitre choisi ici, pour lui rappeler ce qu'il quitte.
  const choixChapitreActif = useChoixChapitre();
  const [sujetChoisi, setSujetChoisi] = useState(null);
  // Le chapitre affiché dans la pastille quand il n'a rien choisi ici : la notion de la dernière fiche du professeur.
  const chapitreDeLaFiche = useMemo(() => chapitreDeLaDerniereFiche(messages), [messages]);
  const debutSeanceMs = Date.now() - secondes * 1000 - 5000;
  const seanceCommencee = messages.some(
    (m) => m.role === 'user' && (!m.dateCreation || Date.parse(m.dateCreation ?? '') >= debutSeanceMs),
  );

  // Doublon en référence : les rappels du micro se déclenchent hors rendu et
  // liraient sinon la valeur figée à la création de la fonction d'écoute.
  const seanceTermineeRef = useRef(false);

  // Le temps restant, en référence : il change chaque seconde, et le mettre
  // dans les dépendances de l'envoi recréerait la fonction soixante fois par
  // minute — jusque dans les écouteurs du micro.
  const restantRef = useRef(0);
  restantRef.current = restant;

  // Même raison que pour le chronomètre : `envoyerTexte` est aussi appelé par
  // la reconnaissance vocale, dont les rappels sont posés une fois pour toutes.
  // Le mettre dans les dépendances recréerait la fonction à chaque frappe, et
  // le micro enverrait son texte à une version périmée.
  const piecesRef = useRef([]);
  piecesRef.current = piecesEnAttente;

  // La caméra pilotée à la voix : capturer() prend la frame courante, et le
  // drapeau dit à l'effet plus bas d'envoyer le tour dès que la photo est
  // montée — sans lui, la photo resterait accrochée en attente d'un clic
  // que l'élève, qui vient de le demander à voix haute, ne fera jamais.
  const cameraRef = useRef(null);
  const autoEnvoiPhotoRef = useRef(false);

  /**
   * CE QUE LA PROCHAINE PIÈCE ENVOYÉE EST, quand elle part de la carte de
   * copie : `{ role: 'enonce' | 'copie', controleId }`. Consommée par
   * `envoyerTexte`, qui l'étiquette. Posée au moment du CHOIX du fichier, pas
   * du clic : un élève qui ouvre le sélecteur puis annule n'étiquette rien.
   */
  const rolePieceRef = useRef(null);

  /**
   * LA CAMÉRA A ÉTÉ OUVERTE DEPUIS LA CARTE DE COPIE — `{ role }`. La prochaine
   * photo prise rejoint la file de la copie au lieu de partir au professeur.
   * `envoyerPieceCopieRef` : la fonction qui l'y range, déclarée plus bas.
   */
  const photoCopieRef = useRef(null);
  const envoyerPieceCopieRef = useRef(null);

  /** La fenêtre du QR code du scanner est-elle ouverte ? */
  const [scanOuvert, setScanOuvert] = useState(false);
  const [confirmationPhoto, setConfirmationPhoto] = useState(false);

  /**
   * Une caméra est-elle branchée ? Sert au panneau de dictée au cahier :
   * le bouton « Prendre ma copie en photo » n'a rien à proposer sur un
   * appareil qui n'en a pas — la question n'est réglée qu'une fois, elle ne
   * change pas en cours de séance.
   */
  const [cameraDispo, setCameraDispo] = useState(false);

  useEffect(() => {
    let vivant = true;
    camera.disponible().then((oui) => { if (vivant) setCameraDispo(oui); });
    return () => { vivant = false; };
  }, []);

  /**
   * Les annonces déjà faites. Une référence, pas un état : un rendu tardif
   * remettrait un état à zéro, et l'annonce repartirait.
   *
   * ET ELLES SONT CONSIDÉRÉES COMME FAITES SI LA SÉANCE ÉTAIT DÉJÀ FINIE
   * AU CHARGEMENT DE LA PAGE.
   *
   * Une annonce marque le FRANCHISSEMENT d'un seuil pendant que l'élève est
   * là. Arriver sur une séance déjà terminée n'est pas un franchissement :
   * c'est un constat.
   *
   * Sans cette distinction, un rechargement sur une séance finie relançait
   * l'au revoir — le professeur disait « à bientôt » à chaque F5, et chaque
   * F5 était un appel au modèle facturé. Trois bulles identiques à la suite
   * l'ont montré, et rien n'empêchait d'en faire trois cents.
   */
  const annoncesRef = useRef(null);

  if (annoncesRef.current === null) {
    const dejaFinie = restant <= 0;

    annoncesRef.current = {
      preavisFinal: dejaFinie,
      fin: dejaFinie,
      clotureProche: dejaFinie,

      // Le rappel des deux minutes ne se rejoue pas sur une séance qu'on
      // rouvre : elle est déjà finie, la copie ne partira plus.
      copieAttendue: dejaFinie,
      clotureForcee: dejaFinie,
    };
  }

  const silencesRef = useRef(0);

  /**
   * Quel moteur d'écoute est en service.
   *
   * La transcription par le serveur est le mode normal : elle marche sur tous
   * les navigateurs — Firefox n'a aucune reconnaissance vocale — et sa
   * détection de fin de tour est réglable, contrairement au silence long et
   * figé du Web Speech.
   *
   * Le moteur du navigateur reste en repli. Le jour où la liaison échoue,
   * l'élève perd en fluidité, pas en usage.
   *
   * LA BASCULE N'EST PLUS DÉFINITIVE.
   * --------------------------------
   * Elle l'a été : un `tempsReelRef.current = false` à la première panne, et la
   * séance finissait sur le moteur du navigateur. Or celui-ci se referme de
   * lui-même après quelques secondes de silence et se rouvre aussitôt — le
   * micro clignote toutes les huit secondes, « je t'écoute » disparaît, et
   * l'élève croit que ça plante. Une coupure réseau d'une seconde suffisait à
   * lui infliger ça pour le reste de l'heure.
   *
   * On compte donc les échecs CONSÉCUTIFS, et une liaison qui s'ouvre remet le
   * compteur à zéro. Trois pannes d'affilée valent un renoncement ; trois
   * pannes réparties sur une heure ne valent rien du tout.
   *
   * Pourquoi une limite malgré tout : sans elle, une liaison définitivement
   * morte — un jeton refusé, un pare-feu — serait réessayée toutes les trois
   * cents millisecondes jusqu'à la fin du cours, sans que l'élève puisse jamais
   * parler.
   */
  /**
   * Depuis quand on est retombé sur le moteur du navigateur. 0 = jamais.
   *
   * Une DATE et non un booléen : c'est ce qui rend le repli temporaire.
   */
  const replriDepuisRef = useRef(0);
  const echecsTempsReelRef = useRef(0);

  // Le micro est disponible dès qu'UN des deux moteurs l'est. La transcription
  // par le serveur ne demande rien de plus qu'un micro et un WebSocket : c'est
  // ce qui débloque Firefox et Safari, où le Web Speech n'existe pas ou tient
  // mal le mode continu.
  const vocalDispo = ecouteTempsReel.supporte || ecouteService.supporte;
  const mainsLibresRef = useRef(mainsLibres);

  // LE MODE « APPUIE ET PARLE » DU CP — voir `estCP`. Tenu à jour à CHAQUE rendu, et non dans un effet : les rappels
  // du micro, créés une fois pour la séance, le lisent pour savoir s'ils ont le droit d'envoyer tout seuls.
  const appuiPourParler = estCP && !mainsLibres && vocalDispo;
  const appuiPourParlerRef = useRef(appuiPourParler);
  appuiPourParlerRef.current = appuiPourParler;
  const envoiParoleRef = useRef(false);
  const saisieCouranteRef = useRef('');

  // L'élève a coupé l'écoute lui-même. Couper le micro juste après une
  // question, c'est vouloir réfléchir au calme : lui répondre « je n'ai rien
  // entendu » serait exactement le contraire de ce qu'il demande.
  const arretVolontaireRef = useRef(false);

  // Ce que le professeur vient de dire, et quand il s'est tu. Sert à
  // reconnaître sa propre voix si elle revient par le micro.
  const paroleProfRef = useRef({ texte: '', finLe: 0 });

  // LE CURSEUR REVIENT DANS LE CHAMP — Camara, le 05/11/2026 : « au clavier,
  // quand je fais Entrée, je perds le focus, le professeur parle et je dois
  // recliquer dans le champ ». Le champ est désactivé tant que la réponse
  // arrive, et un champ désactivé perd le curseur. Il le retrouve dès que la
  // réponse est arrivée — seulement si l'élève avait envoyé depuis le clavier :
  // une réponse dictée au micro n'ouvre pas le clavier d'une tablette.
  const champSaisieRef = useRef(null);
  const rendreLeCurseurRef = useRef(false);

  useEffect(() => {
    if (streaming || !rendreLeCurseurRef.current) return;
    rendreLeCurseurRef.current = false;
    champSaisieRef.current?.focus();
  }, [streaming]);

  /**
   * Le professeur est-il en train de parler, à cet instant ?
   *
   * UNE RÉFÉRENCE ET NON UN ÉTAT : elle est lue depuis les rappels du
   * lecteur, qui ne sont pas rejoués au rendu. Un `useState` y renverrait la
   * valeur figée à la dernière exécution de l’effet.
   */
  const profParleRef = useRef(false);

  /**
   * Le micro est-il en pause parce que le professeur parle ?
   *
   * UN ÉTAT EN PLUS DE LA RÉFÉRENCE, et les deux sont nécessaires. La
   * référence sert aux rappels du lecteur, qui ne sont pas rejoués au
   * rendu ; l'état sert à l'écran, qu'une référence ne redessine jamais.
   *
   * Sans lui, l'onde bleue continuait d'annoncer « Je t'écoute… » pendant
   * une explication où le micro était fermé. Le pire mensonge possible :
   * l'élève parle dans le vide en croyant être entendu.
   */
  const [micEnPause, setMicEnPause] = useState(false);

  /**
   * Le professeur parle-t-il, quel que soit le mode ?
   *
   * DISTINCT DE `micEnPause`, qui ne vaut que sans casque. Celui-ci est vrai
   * dans les deux cas, parce que le bandeau doit rester à l’écran dans les
   * deux cas — seul son message change.
   *
   * Avec casque, le micro reste ouvert : l'élève peut couper la parole, et
   * c'est précisément ce qu'il faut lui dire à ce moment-là. Sans casque, le
   * micro est fermé et il doit attendre. Deux situations opposées, un seul
   * bandeau, deux phrases.
   */
  const [profParle, setProfParle] = useState(false);
  const [ecoute, setEcoute] = useState(false);

  /** Le niveau de la voix du professeur, lu par l'avatar à chaque image. */
  const niveauVoix = useCallback(() => lecteurRef.current?.niveau?.() ?? null, []);

  /**
   * Le professeur écrit au tableau : une ardoise est ouverte dans le flux et
   * la voix attend qu'elle se referme. Le silence est normal, l'écran doit le
   * dire à la place de « Le professeur parle… ». Voir `ardoiseOuverte`.
   */
  const ecritAuTableau = streaming && ardoiseOuverte(reponseEnCours);

  /**
   * Un silence de dictée est en cours : l élève doit écrire.
   *
   * Vingt à quarante secondes sans un son ni un mouvement à l écran, c est
   * indiscernable d une panne pour un enfant de dix ans — il clique ailleurs
   * et la dictée s arrête. L attente est voulue, elle doit se voir.
   */
  const [pauseDictee, setPauseDictee] = useState(false);

  /**
   * LA RELECTURE COMPLÈTE, APRÈS LA DERNIÈRE PHRASE.
   *
   * `null` avant, `'en_cours'` pendant, `'finie'` ou `'interrompue'` après.
   * Dite par le service de voix, qui en tient l'écran au courant : un
   * bandeau pendant qu'elle se fait, puis le geste suivant mis en avant —
   * « Rendre ma copie » au clavier, la photo au cahier.
   *
   * JAMAIS UN VERROU. Sans voix — son coupé, synthèse en panne — il n'y a pas
   * de relecture du tout, et l'élève doit pouvoir rendre sa copie quand même.
   */
  const [relectureDictee, setRelectureDictee] = useState(null);
  const relectureTerminee = relectureDictee === 'finie' || relectureDictee === 'interrompue';

  /**
   * LA VITESSE DE LECTURE D'UN EXERCICE D'ÉCOUTE, CHOISIE PAR L'ÉLÈVE.
   *
   * Voulu par Camara le 12/09/2026 : avant chaque compréhension orale, quatre
   * boutons — très lent, lent, normal, rapide. Celui qui n'a rien compris
   * n'ose pas toujours demander qu'on ralentisse ; là, on le lui demande.
   *
   * `tourVitesseRef` retient le tour où le choix a été fait, `passageChoisiRef`
   * le texte de l'exercice : le professeur qui RELIT le même passage garde la
   * vitesse choisie, seul un passage inédit repose la question.
   */
  const [vitesseEcoute, setVitesseEcoute] = useState(VITESSE_PAR_DEFAUT);
  const vitesseEcouteRef = useRef(VITESSE_PAR_DEFAUT);
  const tourVitesseRef = useRef(null);
  const passageEcouteChoisiRef = useRef('');

  /**
   * Le décompte du délai que ressent l'élève, maillon par maillon.
   *
   * CE QU'ON MESURAIT NE COUVRAIT QU'UN CINQUIÈME DU CHEMIN.
   * -------------------------------------------------------
   * `delaiMs` va du texte affiché à la première syllabe entendue. Sur 759
   * mesures il est sain — médiane 699 ms. Mais l'élève attend jusqu'à cinq
   * secondes entre le moment où il se tait et celui où le professeur parle,
   * et le reste du chemin n'était pas mesuré du tout.
   *
   * Trois repères suffisent à le découper :
   *
   *   `silenceLe`  — l'instant où l'on clôt le tour de parole. C'est
   *                  `onSilence` : le navigateur vient de mesurer assez de
   *                  silence et envoie l'ordre de transcrire.
   *   `envoiLe`    — l'instant où le message part au serveur.
   *   et les deux durées qui en découlent.
   *
   * DANS UNE RÉFÉRENCE ET NON DANS UN ÉTAT : ces valeurs ne s'affichent nulle
   * part, et un rendu de plus par tour de parole pour une statistique serait
   * un mauvais échange.
   */
  const chronoRef = useRef({
    silenceLe: 0,
    envoiLe: 0,
    transcriptionMs: null,
    assemblageMs: null,
    reponseMs: null,
  });

  /**
   * La copie de DICTÉE en cours, quand elle se fait au clavier.
   *
   * Nommée `copieDictee` et non `copie` : ce dernier existe déjà, pour la
   * copie d un CONTRÔLE. Deux choses différentes, deux noms.
   *
   * `null` = pas de dictée au clavier. Un tableau = une dictée est en cours,
   * et chaque entrée est une phrase que l'élève a validée par Entrée.
   *
   * POURQUOI RIEN N'EST ENVOYÉ AVANT LA FIN
   * ---------------------------------------
   * Chaque message envoyé déclenche un tour du professeur. Dix phrases
   * validées, ce sont dix réponses — donc dix commentaires au milieu de la
   * dictée, et dix appels au modèle payés pour rien. Le professeur DOIT se
   * taire pendant qu'on écrit ; le seul moyen sûr de le garantir n'est pas de
   * le lui demander, c'est de ne rien lui envoyer.
   *
   * Les phrases s'accumulent donc ici, à l'écran, et partent en UN message
   * quand l'élève rend sa copie.
   */
  const [copieDictee, setCopieDictee] = useState(null);

  /**
   * LE TEXTE D’EXPRESSION ÉCRITE EN COURS, quand il se tape au clavier.
   *
   * VOULU PAR CAMARA LE 18/09/2026 : « j’ai dit que je voulais écrire au
   * clavier, mais j’ai pas de copie comme avec la dictée. Je veux exactement
   * le même système de copie avec possibilité de modifier une ligne, d’en
   * ajouter une ou supprimer. »
   *
   * IL N’AVAIT QUE LE CHAMP DE SAISIE ORDINAIRE. Donc : chaque phrase envoyée
   * faisait répondre le professeur au milieu de sa rédaction, rien ne se
   * relisait d’un bloc, et une phrase oubliée ne pouvait plus se glisser à sa
   * place. Exactement les trois défauts que la dictée avait déjà réglés.
   *
   * MÊME PANNEAU, MÊME COMPOSANT, MÊME RAISON DE FOND que `copieDictee` :
   * rien ne part avant la fin, parce que le seul moyen sûr de faire taire le
   * professeur pendant qu’on écrit n’est pas de le lui demander, c’est de ne
   * rien lui envoyer.
   */
  const [copieEcrite, setCopieEcrite] = useState(null);

  /**
   * Le rang du dernier texte RENDU. Zéro tant qu’aucun ne l’a été.
   *
   * SANS LUI, LE PANNEAU SE ROUVRIRAIT AUSSITÔT : `supportEcritChoisi` vaut
   * toujours `clavier` après l’envoi — c’est un fait de la séance, pas un
   * état d’écran. On compare donc le rang rendu au rang de la question en
   * cours. Même remède que pour la carte des vitesses, et pour la même
   * raison.
   */
  const [rangEcritRendu, setRangEcritRendu] = useState(0);

  /**
   * LE MÊME ÉTAT, LU DEPUIS LE MICRO — qui ne doit pas changer d'identité à
   * chaque frappe : la fonction d'écoute est reconstruite avec ses
   * dépendances, et la rebâtir couperait le micro en pleine phrase. Même
   * raison que `cahierRef`.
   */
  const copieEcriteRef = useRef(false);

  /** Combien de fois la question du support a été posée dans la séance. */
  const rangEcrit = useMemo(() => rangSupportEcrit(messages), [messages]);

  /**
   * LE PANNEAU S'OUVRE SUR LE CHOIX DU CLAVIER, et se referme sur l'envoi.
   *
   * UNE DICTÉE EN COURS PASSE AVANT, ET CE N’EST PAS UN DÉTAIL : les deux
   * panneaux se ressemblent trait pour trait, et deux « Ta copie » ouverts en
   * même temps feraient taper la dictée dans le texte à rédiger. Si une
   * dictée au clavier est ouverte, celui-ci attend son tour.
   */
  useEffect(() => {
    if (supportEcrit !== ECRIT_CLAVIER || rangEcrit <= rangEcritRendu || copieDictee) {
      setCopieEcrite(null);
      return;
    }

    setCopieEcrite((actuelle) => actuelle ?? []);
  }, [supportEcrit, rangEcrit, rangEcritRendu, copieDictee]);

  useEffect(() => { copieEcriteRef.current = copieEcrite !== null; }, [copieEcrite]);

  /**
   * LE TEXTE VIENT D'ÊTRE RENDU : le prochain envoi porte le fait qui dit au
   * professeur de le mettre au tableau, surligné. Voir `marquerTexteRendu`.
   *
   * DES REFS ET NON DE L’ÉTAT, lues dans `envoyerTexte` : cette fonction ne
   * doit pas changer d’identité, elle est en dépendance de l’écoute, et la
   * rebâtir couperait le micro en pleine phrase. Même raison que `cahierRef`.
   */
  const texteRenduRef = useRef(false);

  /**
   * Une copie de CAHIER est attendue : la prochaine photo EST le texte.
   *
   * BORNÉE PAR LE RANG, comme la feuille du clavier : sans cette borne, une
   * photo envoyée une heure plus tard pour tout autre chose partirait avec
   * « voici son texte, recopie-le au tableau ».
   */
  const ecritCahierRef = useRef(false);
  const rangEcritRef = useRef(0);

  useEffect(() => {
    ecritCahierRef.current = supportEcrit === ECRIT_CAHIER && rangEcrit > rangEcritRendu;
    rangEcritRef.current = rangEcrit;
  }, [supportEcrit, rangEcrit, rangEcritRendu]);

  /**
   * Une dictée est en cours SUR LE CAHIER, et sa photo n'est pas arrivée.
   *
   * Le pendant exact de `copieDictee` pour l'autre support. Le clavier avait
   * son panneau et son bouton « Rendre ma copie » ; le cahier n'avait rien du
   * tout — une phrase dans la consigne du professeur, et c'est tout. D'où la
   * panne : l'élève dit « j'ai fini », et plus personne ne sait quoi faire de
   * cette phrase.
   *
   * Le cahier IMPOSE la photo : c'est le seul chemin par lequel l'orthographe
   * peut arriver jusqu'au professeur. La voix ne la porte pas — dire « fermée »
   * à voix haute ne dit pas combien de « e » on a écrits. Cet état existe donc
   * pour réclamer cette photo, à l'écran comme au professeur, tant qu'elle
   * manque.
   *
   * Il se referme sur l'envoi d'un document, jamais autrement : c'est le seul
   * événement qui prouve que la copie est arrivée.
   */
  const [cahierOuvert, setCahierOuvert] = useState(false);

  // Lu dans `envoyerTexte`, qui ne doit pas changer d'identité à chaque
  // ouverture de cahier : elle est en dépendance de l'écoute et de
  // l'assemblage, et les rebâtir couperait le micro au milieu d'une dictée.
  const cahierRef = useRef(false);
  useEffect(() => { cahierRef.current = cahierOuvert; }, [cahierOuvert]);

  // LA COPIE DÉJÀ ENVOYÉE REFERME LE CAHIER, MÊME APRÈS UN RETOUR — Camara, le
  // 01/11/2026 : parti en pleine correction, revenu, « la fenêtre pour envoyer
  // la copie reste toujours présente ». L'état gardé par le navigateur dit
  // « cahier », et le rouvrait sans savoir que la photo était partie. Le fil,
  // lui, le sait : une photo de l'élève après la dernière dictée, ou le
  // tableau « La dictée / Ta copie » du professeur, et la copie est rendue.
  useEffect(() => {
    if (!cahierOuvert) return;

    let debut = -1;
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i]?.role === 'assistant' && contientDictee(messages[i].contenu)) {
        debut = i;
        break;
      }
    }
    if (debut < 0) return;

    const suite = messages.slice(debut + 1);
    const photoEnvoyee = suite.some((m) => m?.role === 'user'
      && ((m.piecesJointes?.length ?? 0) > 0 || Boolean(m.pieceJointe)));
    const correctionOuverte = suite.some((m) => m?.role === 'assistant'
      && /\[ARDOISE\][\s\S]*?^\s*La dictée\s*$[\s\S]*?^\s*Ta copie\s*$[\s\S]*?\[\/ARDOISE\]/im.test(m.contenu ?? ''));

    if (photoEnvoyee || correctionOuverte) setCahierOuvert(false);
  }, [messages, cahierOuvert]);

  /**
   * Comment l'élève écrit ses dictées : `null` tant qu'il n'a pas choisi,
   * puis `'cahier'` ou `'clavier'`.
   *
   * POURQUOI C'EST L'ÉCRAN QUI POSE LA QUESTION, ET PLUS LE PROFESSEUR
   * ------------------------------------------------------------------
   * Sa consigne le lui demandait, en tête de section, en capitales, avec la
   * mention « rien ne commence avant cette question ». Il ne l'a pas fait :
   * dans une séance où il avait déjà dicté deux fois sans demander, il a suivi
   * son propre précédent plutôt que la règle. C'est le comportement normal
   * d'un modèle de langue, et aucune formulation ne le rend fiable.
   *
   * UNE GARANTIE D'USAGE NE SE DEMANDE PAS, ELLE S'IMPOSE. Le même
   * raisonnement que pour les matières hors programme : le filtre d'interface
   * était un confort, ce qui interdisait devait être ailleurs. Ici la question
   * est posée par l'écran, avant que le premier mot ne soit prononcé — le
   * professeur n'a plus rien à décider.
   *
   * La question est reposée à CHAQUE dictée : voir `tourModeRef`.
   */
  const [modeDictee, setModeDictee] = useState(null);

  /**
   * UNE DICTÉE RESTE OUVERTE JUSQU'À SA CORRECTION, PAS JUSQU'À LA COPIE.
   *
   * Relevé le 11/09/2026 : l'élève rend sa copie sans avoir eu le temps de
   * retenir la dernière phrase, le professeur la relit — et l'écran, croyant
   * la dictée terminée puisque la copie était partie, redemandait « comment
   * veux-tu écrire ? » et repartait sur une copie vide. L'enfant perdait de
   * vue ce qu'il avait déjà écrit, au moment précis où il devait le compléter.
   *
   * Ce que la copie rendue signifie, c'est « j'ai fini d'écrire pour
   * l'instant » — pas « la dictée est finie ». Seule la correction la clôt.
   */
  const [dicteeOuverte, setDicteeOuverte] = useState(false);

  // « ATTENDS ! » AU CAHIER (01/11/2026) — l'élève en retard fige la dictée
  // jusqu'à « C'est bon, continue ». Voir `suspendreDictee` dans voixService.
  const [attendsDictee, setAttendsDictee] = useState(false);

  /**
   * Le prochain envoi EST une copie de dictée tapée au clavier.
   *
   * Posé par « Rendre ma copie » et consommé par l'envoi : c'est le seul
   * moment où l'écran peut affirmer au professeur qu'il a la copie entière
   * sous les yeux. Un tour plus tard, il ne le saurait plus.
   */
  const copieAuClavierRef = useRef(false);

  /**
   * OÙ COMMENCE LA DICTÉE EN COURS, dans le fil des messages.
   *
   * Sert à distinguer une dictée NEUVE d'une relecture de celle en cours :
   * on ne compare le passage qui arrive qu'à ce qui a été dicté depuis ce
   * repère. Il se pose au choix du support — c'est l'instant précis où une
   * dictée commence, et le seul que l'écran connaisse à coup sûr.
   */
  const debutDicteeRef = useRef(0);

  /**
   * UNE DICTÉE DOIT SURVIVRE À UN RECHARGEMENT DE PAGE.
   *
   * Tout ce qui la décrit — le support choisi, les lignes déjà tapées, le
   * fait qu'elle soit en cours — vivait en mémoire et en mémoire seulement.
   * Un F5, et il ne restait rien.
   *
   * Relevé le 11/09/2026 : l'élève rafraîchit sa page en pleine dictée,
   * demande au professeur de la redire, choisit le clavier — et se retrouve
   * avec un panneau « prends ta page en photo », sa phrase partie dans le fil
   * au lieu de sa copie, et une demande de photo alors qu'il n'a pas de
   * cahier. Trois symptômes, une seule cause.
   *
   * LE NAVIGATEUR EST LE SEUL À SAVOIR. La copie en cours n'est jamais
   * envoyée au serveur avant d'être rendue — c'est ce qui garantit que
   * l'élève ne souffle rien pendant qu'il écrit. Elle ne peut donc être
   * gardée que là.
   */

  /**
   * Vrai une fois l'état relu, et pas avant.
   *
   * Sans ce garde, l'effet d'écriture tournerait au premier rendu avec les
   * valeurs vides du départ et EFFACERAIT ce qu'on venait de sauver.
   */
  const dicteeRestauree = useRef(false);

  /** L identifiant seul : l objet `conversation` change d identité sans raison. */
  const seanceEnCours = conversation?.id ?? null;

  useEffect(() => {
    dicteeRestauree.current = false;
    if (!seanceEnCours) return;

    try {
      const brut = localStorage.getItem(cleDictee(seanceEnCours));

      const etat = brut ? JSON.parse(brut) : null;
      const perime = !etat?.quand || (Date.now() - etat.quand) > VIE_ETAT_DICTEE;

      if (perime) {
        // Trop vieux pour dire quoi que ce soit de l'écran d'aujourd'hui.
        localStorage.removeItem(cleDictee(seanceEnCours));
      } else {
        setModeDictee(etat.mode ?? null);
        setDicteeOuverte(Boolean(etat.ouverte));
        setCopieDictee(etat.copie ?? null);
        setCahierOuvert(etat.mode === 'cahier');
        debutDicteeRef.current = etat.debut ?? 0;
        tourModeRef.current = etat.tour ?? null;
      }
    } catch {
      // Navigation privée, quota, JSON abîmé : la dictée repart à zéro,
      // ce qui est exactement l'ancien comportement.
    }

    dicteeRestauree.current = true;
  }, [seanceEnCours]);

  useEffect(() => {
    if (!seanceEnCours || !dicteeRestauree.current) return;

    try {
      // Dictée close : la trace part avec elle. Sinon la prochaine séance
      // rouvrirait une copie qui n'a plus lieu d'être.
      if (!dicteeOuverte) {
        localStorage.removeItem(cleDictee(seanceEnCours));
        return;
      }

      localStorage.setItem(cleDictee(seanceEnCours), JSON.stringify({
        mode: modeDictee,
        ouverte: dicteeOuverte,
        copie: copieDictee,
        debut: debutDicteeRef.current,
        quand: Date.now(),
        tour: tourModeRef.current,
      }));
    } catch {
      // Le stockage peut refuser. Une dictée qui ne survit pas au F5 reste
      // préférable à une séance qui s'arrête.
    }
  }, [seanceEnCours, dicteeOuverte, modeDictee, copieDictee]);

  /**
   * Le tour de parole pour lequel le mode a été choisi.
   *
   * LA QUESTION SE REPOSE À CHAQUE NOUVELLE DICTÉE, pas une fois par séance.
   * Un élève peut prendre son cahier pour la première et taper la suivante,
   * ou l'inverse — c'est même le cas le plus courant quand il découvre les
   * deux modes.
   *
   * Le repère est le nombre de messages : il ne bouge pas pendant qu'une
   * dictée se déroule — le message du professeur n'est versé au fil qu'à la
   * fin de son flux — et il a forcément changé quand la suivante arrive,
   * puisqu'il a fallu au moins la demander. La carte ne peut donc ni
   * réapparaître au milieu d'une dictée, ni manquer au début de la suivante.
   */
  const tourModeRef = useRef(null);

  /**
   * Le repère d'un tour : le nombre de messages DE L'ÉLÈVE.
   *
   * PAS `messages.length`, ET C'EST TOUT LE PROBLÈME QU'ON CORRIGE ICI.
   *
   * Ce total change AU MILIEU d'une dictée : le message du professeur est
   * versé au fil à la fin de son flux, et le compte passe de L à L+1. La carte
   * de choix, qui comparait ce nombre, disparaissait donc toute seule au bout
   * d'une seconde — et le professeur enchaînait sans que l'élève ait choisi.
   *
   * Le nombre de messages de l'ÉLÈVE, lui, ne bouge pas pendant que le
   * professeur parle. Et il a forcément augmenté quand une nouvelle dictée
   * arrive, puisqu'il a fallu la demander. Les deux propriétés qu'on cherchait,
   * sans celle qui gênait.
   */
  const tourEleve = useMemo(
    () => messages.filter((m) => m.role !== 'assistant').length,
    [messages],
  );

  /**
   * La dictée du moment : celle qui arrive en flux, ou celle que le professeur
   * vient de finir d'écrire.
   *
   * LES DEUX SOURCES COMPTENT. Le texte vit d'abord dans `reponseEnCours`,
   * puis passe dans `messages` — et la voix a deux chemins, un par étape. Ne
   * regarder que le premier laissait le second jouer la dictée sans attendre
   * le choix.
   */
  const dicteeCourante =
    contientDictee(reponseEnCours)
    || (
      // ENCORE FAUT-IL QUE CE SOIT LE DERNIER MOT DE LA CONVERSATION.
      //
      // Sans cette condition, la carte revenait au pire moment : l'élève rend
      // sa copie, le professeur n'a pas encore répondu, et le dernier message
      // DU PROFESSEUR est toujours la dictée. On lui aurait redemandé comment
      // il voulait écrire une dictée qu'il vient de terminer.
      indexDernierProf === messages.length - 1
      && contientDictee(messages[indexDernierProf]?.contenu)
    );

  /**
   * Une dictée attend son mode : la voix est retenue tant que l'élève n'a pas
   * répondu.
   *
   * Sans cette retenue, le professeur commencerait à dicter pendant que la
   * question s'affiche — l'élève écouterait la première phrase en cherchant
   * son stylo, ou en cliquant sur un bouton.
   */
  /**
   * Une dictée attend son mode : la voix est retenue, et son message reste
   * masqué, tant que l'élève n'a pas répondu.
   *
   * LA DÉCISION EST SORTIE DU COMPOSANT — voir `etatDictee.js`. Elle a cédé
   * trois fois en une journée, chaque fois pour une condition oubliée, et
   * aucun test ne pouvait l'atteindre ici. Les quatre conditions sont
   * désormais éprouvées une par une.
   */
  const dicteeEnAttente = carteDeChoixVisible({
    dicteeCourante,
    tourDuMode: tourModeRef.current,
    tourEleve,
    copieOuverte: copieDictee !== null,
    dicteeOuverte,
  });
  /** Enregistre le choix de l'élève, pour cette dictée-ci. */
  const choisirModeDictee = (mode) => {
    tourModeRef.current = tourEleve;
    setDicteeOuverte(true);

    debutDicteeRef.current = debutDeDictee({
      dicteeDansLeFlux: contientDictee(reponseEnCours),
      nombreMessages: messages.length,
      indexDernierProf,
    });
    setModeDictee(mode);

    // La copie repart vide : celle d'une dictée précédente n'a rien à faire
    // dans celle-ci, et un mode « cahier » ferme le cahier à l'écran.
    setCopieDictee(mode === 'clavier' ? [] : null);

    // Et symétriquement : le cahier s'ouvre, en attente de sa photo.
    setCahierOuvert(mode === 'cahier');

    // La relecture de la dictée précédente ne dit rien de celle-ci.
    setRelectureDictee(null);
  };

  dicteeEnAttenteRef.current = dicteeEnAttente;
  choisirModeDicteeRef.current = choisirModeDictee;

  // La voix doit savoir sur quoi l'élève écrit : c'est ce qui décide de la
  // consigne dite après la relecture — la photo, ou « Rendre ma copie ».
  useEffect(() => {
    if (lecteurRef.current) lecteurRef.current.supportDictee = modeDictee;
  }, [modeDictee]);

  const basculerAttenteDictee = () => {
    const suite = !attendsDictee;
    setAttendsDictee(suite);
    lecteurRef.current?.suspendreDictee?.(suite);
  };

  // Le bouton ne vit que pendant la dictée au cahier, avant la relecture : la
  // dictée finie, abandonnée, ou passée au clavier, il se relâche de lui-même.
  // Seulement s'il était appuyé — le relâcher écourte la pause en cours.
  // LA VOIX EST EN TRAIN DE DICTER — et c'est un fait de CETTE page, jamais
  // relu du navigateur. Camara, le 01/11/2026 : sorti puis revenu, « Redis le
  // mot » était encore là, la dictée finie depuis longtemps. L'état restauré
  // disait « dictée ouverte, relecture pas faite » (la relecture n'est pas
  // gardée) : les boutons y croyaient. Ils ne s'allument plus qu'à la
  // première pause d'écriture réellement entendue ici, et s'éteignent à la
  // relecture ou à la fin de la dictée.
  //
  // C'EST LA VOIX QUI LE DIT, PAS L'ÉCRAN QUI LE DÉDUIT — second relevé le
  // même jour : les boutons manquaient encore, dictée en cours au cahier. Je
  // les déduisais de « pause en cours » et « dictée ouverte », deux états que
  // la mémoire du navigateur et les rechargements dérèglent. La voix, elle,
  // SAIT qu'elle dicte : elle le signale au premier morceau dicté
  // (`surDicteeEnCours`), et le retire à la relecture ou à l'arrêt.
  const [dicteeEnVoix, setDicteeEnVoix] = useState(false);

  // Lu dans `envoyerTexte`, hors du cycle de rendu : « répète le mot » dit à
  // voix haute pendant la dictée vaut le clic sur « Redis le mot ».
  const dicteeEnVoixRef = useRef(false);
  dicteeEnVoixRef.current = dicteeEnVoix;

  const boutonAttendsVisible = dicteeEnVoix && modeDictee === 'cahier';

  // « Redis le mot » : au cahier comme au clavier, pendant toute la dictée,
  // jusqu'à la relecture (01/11/2026).
  const boutonRediteVisible = dicteeEnVoix && Boolean(modeDictee);
  useEffect(() => {
    if (boutonAttendsVisible || !attendsDictee) return;
    setAttendsDictee(false);
    lecteurRef.current?.suspendreDictee?.(false);
  }, [boutonAttendsVisible, attendsDictee]);

  // « PREMIER MOT » OU « PREMIÈRE PHRASE » (01/11/2026) : la voix doit savoir
  // quelle dictée elle annonce. Posé avant que le texte ne lui soit confié —
  // cet effet est déclaré avant ceux qui l'alimentent.
  const dicteeDeMots = useMemo(
    () => typeDeLaDictee(messages, reponseEnCours) === DICTEE_MOTS,
    [messages, reponseEnCours],
  );

  useEffect(() => {
    if (lecteurRef.current) lecteurRef.current.dicteeDeMots = dicteeDeMots;
  }, [dicteeDeMots]);

  // OÙ EN EST LA COPIE AU CLAVIER (01/11/2026) — voir `noterCopie` : le
  // morceau suivant attend que l'élève ait rattrapé la voix, et Entrée
  // n'écourte la pause que s'il l'a rattrapée.
  useEffect(() => {
    const lignes = copieDictee ?? [];
    const mots = lignes.reduce((total, ligne) => total + nombreDeMots(ligne), 0);
    lecteurRef.current?.noterCopie?.(lignes.length, mots);
  }, [copieDictee]);

  /**
   * Le passage d'écoute du moment — celui qui arrive en flux, ou celui que le
   * professeur vient de finir d'écrire. Les deux comptent, comme pour la
   * dictée : la voix a deux chemins, un par étape.
   */
  const passageEcoute = useMemo(() => {
    const enFlux = extraireEcoutes(reponseEnCours);
    if (enFlux) return enFlux;

    return indexDernierProf === messages.length - 1
      ? extraireEcoutes(messages[indexDernierProf]?.contenu)
      : '';
  }, [reponseEnCours, messages, indexDernierProf]);

  /**
   * LA VITESSE, EN CONVERSATION — Camara, le 18/09/2026 : « elle me demande
   * la vitesse, mais j’ai pas la fenêtre ».
   *
   * DEUX DÉFAUTS OPPOSÉS, ET IL FALLAIT LES RÉGLER ENSEMBLE.
   *
   * `carteVitesseVisible` attend un PASSAGE dans la langue pour s'afficher,
   * et repose la question dès qu'il est inédit. En compréhension orale c'est
   * exactement ce qu'il faut. En conversation, les deux moitiés tombent à
   * côté :
   *
   *   - au moment où le professeur DEMANDE la vitesse, il n'a encore rien dit
   *     dans la langue — pas de passage, donc pas de fenêtre. C'est ce que
   *     Camara a vu ;
   *   - et une fois la conversation lancée, chaque réplique est un texte
   *     inédit — la fenêtre serait revenue à chaque tour de parole.
   *
   * Ici, c'est donc l'OUVERTURE de la conversation qui pose la question, une
   * fois, sans attendre de passage ; et plus rien ensuite.
   */
  const enConversation = useMemo(
    () => conversationEnCours(messages, reponseEnCours),
    [messages, reponseEnCours],
  );

  // L'identité de la conversation en cours — voir `rangConversation`, où le
  // choix du RANG plutôt que de l'index est expliqué et vérifié.
  const ouvertureConversation = useMemo(
    () => rangConversation(messages, reponseEnCours),
    [messages, reponseEnCours],
  );

  // L’ouverture pour laquelle l’élève a déjà choisi. `undefined` tant qu’il
  // n’a rien choisi — jamais `null`, qui est une valeur possible ci-dessus.
  const vitesseConversationRef = useRef(undefined);

  /**
   * LE CHOIX DOIT PRODUIRE UN RENDU, MÊME QUAND LA VITESSE NE CHANGE PAS —
   * Camara, le 28/09/2026, compréhension orale en anglais : « j'ai choisi ma
   * vitesse, la professeure m'a dit qu'elle allait lire le texte, et rien
   * derrière ». Il avait cliqué la vitesse déjà en place (« Normal », celle
   * par défaut) : `setVitesseEcoute('normal')` sur un état déjà à 'normal' ne
   * re-rend rien, les deux marqueurs du choix sont des refs, et la carte
   * restait « en attente » aux yeux des effets — le passage, retenu jusqu'au
   * choix, ne partait jamais. La relecture, elle, ne repasse pas par la
   * carte : c'est pour ça que « la deuxième fois, ça marchait ».
   *
   * Ce compteur ne sert qu'à ça : rendre à chaque choix, quel qu'il soit.
   */
  const [, marquerChoixVitesse] = useReducer((n) => n + 1, 0);

  // UNE FOIS PAR EXERCICE, QUOI QU'IL ARRIVE — voir `rangExercice`. L'exercice
  // pour lequel l'élève a déjà choisi sa vitesse ; `undefined` tant qu'il n'a
  // rien choisi, ou quand le professeur rouvre la question ([VITESSE]).
  const exerciceEnCours = useMemo(() => rangExercice(messages), [messages]);
  const exerciceVitesseRef = useRef(undefined);

  const vitesseEnAttente = enConversation
    ? vitesseConversationRef.current !== ouvertureConversation
    // PAS DE VITESSE PENDANT QUE L'ENFANT ÉCRIT LE SON — Camara, le 05/11/2026 : la fenêtre surgissait au
    // milieu de l'exercice, les mots dictés étant pris pour un passage d'écoute.
    : supportSon === undefined && exerciceVitesseRef.current !== exerciceEnCours && carteVitesseVisible({
      passageEcoute,
      passageChoisi: passageEcouteChoisiRef.current,
      tourDuChoix: tourVitesseRef.current,
      tourEleve,
    });

  /** Enregistre la vitesse choisie, pour cet exercice-ci. */
  const choisirVitesseEcoute = (cle) => {
    setVitesseEcoute(cle);
    tourVitesseRef.current = tourEleve;
    passageEcouteChoisiRef.current = passageEcoute;
    exerciceVitesseRef.current = exerciceEnCours;
    marquerChoixVitesse();

    // EN CONVERSATION, LE CHOIX VAUT POUR TOUT L’ÉCHANGE : on retient
    // laquelle, pour ne plus reposer la question jusqu'à l'archivage.
    if (!enConversation) return;

    vitesseConversationRef.current = ouvertureConversation;

    // ET IL PART AU PROFESSEUR, sinon il attend un signal qui ne vient
    // jamais — voir `marquerVitesseChoisie`. En compréhension orale le clic
    // ne produit aucun tour, et c’est correct : le passage est déjà écrit.
    // Ici, rien ne se passait.
    envoyerTexte(marquerVitesseChoisie());
  };

  /**
   * L'ÉLÈVE CHANGE DE VITESSE EN PLEIN EXERCICE — Camara, le 16/09/2026.
   *
   * « Il peut choisir une vitesse et se rendre compte qu'elle n'est pas
   * adaptée » : il doit pouvoir en changer quand il veut, autant de fois qu'il
   * veut. C'est le professeur qui le signale, par une balise que l'élève ne
   * voit ni n'entend :
   *
   *   [VITESSE]        « change la vitesse » — la fenêtre se rouvre, il
   *                    choisit de nouveau.
   *   [VITESSE:lent]   « plus lent », « plus vite » — le professeur connaît le
   *                    débit en cours et pose le cran voisin. Pas de fenêtre :
   *                    l'élève a déjà dit ce qu'il voulait.
   *
   * LU PENDANT LE FLUX, et pas seulement sur le message terminé : le
   * professeur relit le passage DANS CE MÊME message, et la voix attend que la
   * question de vitesse soit réglée avant de prononcer quoi que ce soit. Poser
   * le choix trop tard laisserait partir la lecture à l'ancien débit.
   *
   * Une clé inconnue est ignorée : mieux vaut relire au débit en cours que
   * partir sur une valeur inventée par le modèle.
   */
  const vitesseTraiteeRef = useRef('');
  useEffect(() => {
    const texte = reponseEnCours
      || (indexDernierProf === messages.length - 1
        ? messages[indexDernierProf]?.contenu ?? ''
        : '');

    if (!texte) return;

    const cible = vitesseDemandee(texte);
    const rouvre = demandeChoixVitesse(texte);
    if (!cible && !rouvre) return;

    // Le même message arrive plusieurs fois — à chaque fragment du flux, puis
    // versé dans l'historique. Sans cette signature, la fenêtre se rouvrirait
    // juste après que l'élève a cliqué.
    const signature = `${indexDernierProf}|${cible ?? ''}|${rouvre}`;
    if (vitesseTraiteeRef.current === signature) return;
    vitesseTraiteeRef.current = signature;

    if (cible && estVitesseConnue(cible)) {
      setVitesseEcoute(cible);
      tourVitesseRef.current = tourEleve;
      passageEcouteChoisiRef.current = passageEcoute;
      exerciceVitesseRef.current = exerciceEnCours;
      marquerChoixVitesse();
      return;
    }

    if (rouvre) {
      // Oublier le choix précédent SUFFIT à rouvrir la fenêtre : elle
      // s'affiche dès qu'un passage d'écoute n'a pas encore sa vitesse.
      tourVitesseRef.current = null;
      passageEcouteChoisiRef.current = '';
      exerciceVitesseRef.current = undefined;
      marquerChoixVitesse();
    }
  }, [reponseEnCours, messages, indexDernierProf, tourEleve, passageEcoute, exerciceEnCours]);

  // LE PASSAGE GRANDIT PENDANT QUE LE PROFESSEUR ÉCRIT. Le choix a été fait
  // sur ses premiers mots ; sans cette mise à jour, la relecture du texte
  // ENTIER passerait pour un exercice inédit et reposerait la question.
  useEffect(() => {
    if (tourVitesseRef.current === tourEleve && passageEcoute) {
      passageEcouteChoisiRef.current = passageEcoute;
    }
  }, [passageEcoute, tourEleve]);

  // La voix lit les passages de la langue étudiée à cette vitesse-là.
  useEffect(() => {
    if (lecteurRef.current) lecteurRef.current.vitesseEcoute = vitesseEcoute;

    // ET DANS UNE RÉFÉRENCE, POUR L'ENVOI. Le professeur reçoit le débit en
    // cours avec chaque message de l'élève — sans quoi il ne saurait ni de
    // quel cran descendre, ni qu'il lit déjà au plus lent. Une référence, et
    // non l'état : la fonction d'envoi est mémorisée, et la lister dans ses
    // dépendances la ferait recréer à chaque changement de vitesse.
    vitesseEcouteRef.current = vitesseEcoute;
  }, [vitesseEcoute]);

  // En cours de langue, les tirets sont muets : le professeur ne dit pas
  // « moins » devant un tiret de ponctuation — voir `sansTiretsMuets`.
  useEffect(() => {
    if (lecteurRef.current) {
      lecteurRef.current.matiereLangue = estMatiereLangue(conversation?.matiereCode);
    }
  }, [conversation?.matiereCode]);

  /**
   * LA FIN D'UNE DICTÉE.
   *
   * La correction la clôt. Une AUTRE dictée la clôt aussi, corrigée ou non :
   * sans cela l'état de la précédente survivait à la suivante, qui héritait
   * d'un support que l'élève n'avait pas choisi. Voir `finDeDictee`.
   */
  useEffect(() => {
    if (!dicteeOuverte) return;

    const dansLeFlux = contientDictee(reponseEnCours);
    const arrivant = messages[indexDernierProf]?.contenu;

    const fin = finDeDictee({
      dicteeOuverte,
      correctionArrivee: contientCorrectionDictee(arrivant),
      // L'abandon est posé par le serveur dans un message à part, et
      // l'accueil du retour vient juste après : on le cherche donc dans tout
      // ce qui a suivi le début de la dictée, pas seulement au dernier mot.
      abandonArrive: messages
        .slice(debutDicteeRef.current)
        .some((m) => m.role === 'assistant'
          && (dicteeAbandonnee(m.contenu) || dicteeSupprimee(m.contenu))),
      passageArrivant: texteDicteDepuis([
        { role: 'assistant', contenu: dansLeFlux ? reponseEnCours : arrivant },
      ]),
      dejaDicte: texteDicteDepuis(messages.slice(
        debutDicteeRef.current,
        dansLeFlux ? messages.length : indexDernierProf,
      )),
      indexDernierProf,
      debutDictee: debutDicteeRef.current,
      dicteeDansLeFlux: dansLeFlux,
    });

    if (!fin) return;

    setDicteeOuverte(false);

    // Une dictée ABANDONNÉE — pour une autre, ou parce que l'élève est parti
    // avant de la rendre — referme aussi le cahier et la copie : la suivante
    // repart de zéro. Une dictée CORRIGÉE laisse l'écran tel quel — il n'y a
    // plus rien à y écrire de toute façon.
    if (fin === 'nouvelle' || fin === 'abandon') {
      setCopieDictee(null);
      setCahierOuvert(false);
      setRelectureDictee(null);
    }
  }, [dicteeOuverte, messages, indexDernierProf, reponseEnCours]);

  /**
   * UNE NOUVELLE DICTÉE SE PRÉPARE, OU L'ANCIENNE EST ANNULÉE : SA COPIE SE
   * REFERME — Camara, le 01/11/2026 : « j'ai annulé une dictée, j'ai demandé
   * une nouvelle, pourquoi la copie apparaît déjà alors que je n'ai pas encore
   * dit ce que je veux ? »
   *
   * L'élève était sorti puis revenu : l'état de la dictée, gardé dans le
   * navigateur pour survivre à un rechargement, a rouvert la copie de
   * l'ancienne. L'effet du dessus ne la refermait pas — il ne surveille qu'une
   * dictée encore « ouverte ». Ici, trois signes qui ne trompent pas :
   * la question « mots ou phrases ? » posée pour la suivante, la dictée
   * supprimée à sa demande, ou abandonnée par le serveur.
   */
  useEffect(() => {
    // L'ABANDON SE CHERCHE APRÈS LA DERNIÈRE DICTÉE, PAS SEULEMENT AU DERNIER
    // MOT — Camara, le 01/11/2026. Sorti puis revenu : le serveur avait posé
    // [DICTEE_ABANDONNEE], mais l'accueil du retour venait juste après, et
    // l'écran gardait la dictée « au cahier, copie attendue ». Le premier
    // message de l'enfant (« je veux qu'on en refasse une ») partait avec ce
    // fait périmé, puis la question « cahier ou clavier ? » ne se reposait
    // plus pour la dictée suivante.
    let derniereDictee = -1;
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i]?.role === 'assistant' && contientDictee(messages[i].contenu)) {
        derniereDictee = i;
        break;
      }
    }

    const abandonnee = derniereDictee >= 0 && messages
      .slice(derniereDictee + 1)
      .some((m) => m?.role === 'assistant'
        && (dicteeAbandonnee(m.contenu) || dicteeSupprimee(m.contenu)));

    const ferme = typeDicteeEnAttente || abandonnee;

    if (!ferme) return;

    setDicteeOuverte(false);
    setCopieDictee(null);
    setCahierOuvert(false);
    setRelectureDictee(null);

    // ET LA DICTÉE SUIVANTE REPART DE ZÉRO : sans mode ni tour retenus, la
    // question « cahier ou clavier ? » se repose pour elle. Un mode resté d'une
    // dictée finie la faisait partir sans demander — et sans les boutons
    // « Attends ! » et « Redis le mot », qui supposent un choix fait.
    setModeDictee(null);
    tourModeRef.current = null;
  }, [typeDicteeEnAttente, messages]);

  const [erreurMicro, setErreurMicro] = useState(null);

  /**
   * LA REPRISE APRÈS « OREILLE MORTE », RENDUE VISIBLE.
   *
   * `ecouteTempsReel` se remet en route toute seule huit secondes après
   * avoir cessé d'entendre — mais rien ne le disait à l'écran pendant ces
   * huit secondes : « Je t'écoute… » restait affiché sans changer, comme si
   * de rien n'était. Relevé : un élève qui répète la même phrase trois fois
   * de suite, croyant son micro coupé, pendant que l'appli attendait en
   * silence de son côté aussi. Les deux se taisaient chacun en pensant que
   * l'autre parlait.
   */
  const [oreilleMorte, setOreilleMorte] = useState(false);
  const oreilleMorteMinuteurRef = useRef(null);

  const signalerOreilleMorte = useCallback(() => {
    setOreilleMorte(true);

    if (oreilleMorteMinuteurRef.current) clearTimeout(oreilleMorteMinuteurRef.current);
    oreilleMorteMinuteurRef.current = setTimeout(() => setOreilleMorte(false), 4000);
  }, []);

  useEffect(() => () => {
    if (oreilleMorteMinuteurRef.current) clearTimeout(oreilleMorteMinuteurRef.current);
  }, []);

  const [sonBloque, setSonBloque] = useState(false);
  const [muet, setMuet] = useState(() => localStorage.getItem('school-ia-muet') === '1');

  const filRef = useRef(null);
  const lecteurRef = useRef(null);
  /**
   * CE QUI A DÉJÀ ÉTÉ CONFIÉ AU LECTEUR — le TEXTE, pas sa longueur.
   *
   * C'était un nombre de caractères, et ce nombre voyageait entre DEUX
   * chaînes : le tampon du flux (`reponseEnCours`) pour le chemin normal, le
   * message enregistré (`messages[index].contenu`) pour le rattrapage de fin.
   * Tant que les deux sont identiques, découper l'une à la longueur lue sur
   * l'autre tombe juste. Dès qu'elles diffèrent d'un seul caractère, la
   * découpe glisse — et ce qui repart au lecteur est un morceau DÉJÀ dit.
   *
   * Camara, le 03/10/2026 : « parfois les professeurs répètent plusieurs fois
   * la même phrase ». Le texte ne s'affiche qu'une fois, les deux chemins du
   * serveur s'excluent, et Gemini a redit la phrase juste 10 fois sur 10 au
   * banc : restait ce curseur.
   *
   * Avec le texte, la question n'est plus « combien » mais « est-ce la
   * suite ? » — et elle a une réponse sûre : `commence par`.
   */
  const ditJusquaRef = useRef('');
  const ecouteRef = useRef(null);

  /**
   * LE SON DU VERDICT D'UNE LECTURE TAPÉE — signalement #49 (20/11/2026) : jugée au serveur, elle reçoit son verdict
   * avec la réponse (`verdictServeur`, voir VERDICT_ELEVE) ; le son des bonnes et des mauvaises réponses part alors une
   * fois, comme au micro. Un verdict du micro a déjà joué le sien : il n'est pas marqué.
   */
  const verdictsJouesRef = useRef(new Set());
  useEffect(() => {
    const dernier = messages?.[messages.length - 1];
    if (!dernier?.verdictServeur || typeof dernier.sonJuste !== 'boolean') return;
    if (verdictsJouesRef.current.has(dernier.id)) return;
    verdictsJouesRef.current.add(dernier.id);
    jouerSonDuVerdict({
      juste: dernier.sonJuste,
      muet: localStorage.getItem('school-ia-muet') === '1',
      sansCasque,
      ecoute: ecouteRef.current,
      professeurParle: () => profParleRef.current,
      eleveTape: () => saisieTapeeRef.current,
    });
  }, [messages, sansCasque]);

  /**
   * L'INDICE DE DÉFILEMENT DU FIL — Camara, le 23/09/2026 : « une flèche à
   * deux têtes animée à droite de la discussion pour dire à l'enfant qu'il
   * peut défiler en haut et en bas ».
   *
   * POURQUOI IL LE FAUT : sur un téléphone, le fil est une zone qui défile À
   * L'INTÉRIEUR d'une page qui défile aussi. Rien ne distingue les deux, et un
   * enfant qui veut relire ce que le professeur a dit plus haut fait glisser
   * la page entière. La flèche dit que ce cadre-là a sa propre course.
   *
   * IL EST LÀ DÈS L'OUVERTURE, ET NON QUAND LE FIL DÉBORDE. Premier essai :
   * ne le montrer que si le fil avait de quoi défiler. Camara : « justement
   * je la vois pas » — et il avait raison, pour une raison que sa capture
   * donne : au début d'une séance le fil tient en entier, c'est LA PAGE qui
   * défile, pour aller de la discussion au tableau posé dessous. Le moment où
   * l'enfant a le plus besoin du repère était exactement celui où il ne
   * s'affichait pas.
   *
   * IL RESTE TOUTE LA SÉANCE — Camara, le 23/09/2026 : « sur mobile, je veux
   * pas que la flèche animée disparaisse, je veux qu'elle soit tout le temps
   * là ».
   *
   * La première version l'effaçait au premier défilement, en se disant qu'un
   * repère permanent devient un meuble qu'on ne voit plus. Le raisonnement
   * vaut pour un adulte qui apprend une interface une fois ; il ne vaut pas
   * ici. Une séance dure vingt minutes, l'enfant fait dix allers-retours entre
   * le fil et le tableau, et rien ne dit que celui qui a fait défiler UNE fois
   * a compris que le cadre avait sa propre course. Le repère est peu
   * encombrant — une pastille de 30 px dans la marge — et il ne recouvre
   * jamais le texte : le coût de le laisser est bien moindre que celui de
   * l'avoir retiré trop tôt.
   *
   * Il n'y a donc plus d'état du tout : la flèche est rendue tant que la
   * séance est ouverte, et c'est le CSS seul qui décide de la montrer — sous
   * 1040 px, là où le tableau passe sous la discussion.
   */
  if (lecteurRef.current === null) lecteurRef.current = voixService.creerLecteur();

  // ------------------------------------------------------------------ cycle
  useEffect(() => {
    // LA SÉANCE ÉTAIT-ELLE DÉJÀ FINIE QUAND LA PAGE S'EST CHARGÉE ?
    //
    // Seul le navigateur peut le dire : le serveur ignore la durée choisie et
    // l'heure de départ. Sans cette information, recharger une séance terminée
    // déclenchait un accueil — et un appel au modèle — à chaque F5.
    //
    // `restantRef` n'existe pas encore à ce stade du montage : on relit le
    // temps écoulé à la source, comme pour le chronomètre.
    const dejaFinie =
      ecouleDepuisLeDepart({ eleveId, matiereId, seance: 1 }) >= dureeSeance * 60;

    dispatch(ouvrirConversation(
      Number(eleveId), Number(matiereId), dejaFinie, dureeSeance, controleId,
      modeSeance, epreuveCode, nouvelleSeance,
    ));
    if (liste.length === 0) dispatch(chargerEleves());

    const lecteur = lecteurRef.current;

    // Ouvrir la conversation, c'est trois requêtes enchaînées côté serveur,
    // puis la génération de l'accueil. On profite de ce temps mort pour sonder
    // la synthèse et ouvrir le graphe audio, au lieu de les payer au moment où
    // l'élève attend la première syllabe.
    if (!muet) lecteur.prechauffer();

    return () => {
      lecteur.arreter();
      ecouteRef.current?.arreter();
      dispatch(resetChat());
    };
  }, [dispatch, eleveId, matiereId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Qui parle, et à qui : chaque professeur a sa propre voix, et le débit
  // s'adapte à l'âge. Les deux arrivent de façon asynchrone, d'où l'effet.
  useEffect(() => {
    lecteurRef.current.configurer({
      avatar: conversation?.profAvatar,
      age: eleve?.age,
      // La classe règle le temps laissé pour écrire une dictée (01/11/2026).
      niveau: eleve?.niveauLibelle,
    });
  }, [eleve, conversation]);

  useEffect(() => {
    filRef.current?.scrollTo({ top: filRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, reponseEnCours]);

  // LES GESTES DE LA DICTÉE SE MONTRENT — Camara, le 01/11/2026 : « il faut
  // scroller pour les voir, si on ne scrolle pas on peut croire qu'ils
  // n'existent pas ». Ils apparaissent au premier mot dicté, sous le panneau
  // de la copie : le fil descend jusqu'à eux. Au prochain rendu, pour que
  // leur hauteur soit déjà comptée.
  useEffect(() => {
    if (!boutonRediteVisible) return undefined;

    const trame = requestAnimationFrame(() => {
      filRef.current?.scrollTo({ top: filRef.current.scrollHeight, behavior: 'smooth' });
    });
    return () => cancelAnimationFrame(trame);
  }, [boutonRediteVisible]);

  /**
   * Recoller au bas du fil quand il RÉTRÉCIT.
   *
   * L'effet ci-dessus ne suit que le contenu, et c'est ce qui manquait : la
   * hauteur du fil change aussi toute seule. Quand quelque chose s'insère en
   * dessous et prend sa place, le bas de la conversation passe sous le bord
   * sans qu'un seul message n'ait bougé. On croit voir un recouvrement, c'est
   * un défilement qui manque.
   *
   * La barre « je t'écoute » fut le cas le plus visible ; elle ne l'est plus,
   * elle vit maintenant DANS le fil et défile avec les bulles. Restent
   * l'avertissement de son bloqué, le bandeau de quota, l'interrupteur mains
   * libres, une fenêtre redimensionnée.
   *
   * Un observateur de taille plutôt qu'une liste de dépendances : les énumérer
   * serait s'engager à ne jamais en oublier une.
   */
  useEffect(() => {
    const fil = filRef.current;
    if (!fil || typeof ResizeObserver === 'undefined') return undefined;

    // Sans animation ici : le déplacement accompagne un changement de mise en
    // page, il doit être déjà fait quand l'œil arrive.
    const observateur = new ResizeObserver(() => {
      fil.scrollTo({ top: fil.scrollHeight });
    });

    observateur.observe(fil);
    return () => observateur.disconnect();
  }, []);

  // ------------------------------------------------------------- tableau
  // Le dernier contenu écrit, qu'il vienne du flux en cours ou du dernier
  // message reçu. C'est ce qui reste affiché à côté de la conversation.
  /**
   * LES TABLEAUX DE LA SÉANCE, dans l'ordre — depuis le dernier coup de gomme
   * ([TABLEAU_EFFACE], posé à chaque arrivée). Ils servent à deux choses :
   * figer le tableau de correction d'une expression écrite (voir
   * `tableauFige`), et garder aux badges leur numéro (voir
   * `surlignesTableau.numerosStables`). Bornés à la séance : la consigne
   * d'une séance passée ne doit pas figer celle d'aujourd'hui.
   */
  const tousLesTableaux = useMemo(() => {
    let debut = 0;
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'assistant' && effaceLeTableau(messages[i].contenu)) {
        debut = i;
        break;
      }
    }

    return messages
      .slice(debut)
      .filter((m) => m.role === 'assistant')
      // Le tableau cache ce que l'élève doit écrire en l'entendant (14/11/2026) : voir `masquerPourLEcran`.
      .flatMap((m) => extraireArdoises(masquerPourLEcran(m.contenu)));
  }, [messages]);

  const tableauAuto = useMemo(() => {
    // ON REMONTE JUSQU'AU PREMIER GESTE, ÉCRITURE OU EFFACEMENT.
    //
    // La gomme doit s'arrêter au même endroit que l'écriture, sinon elle ne
    // gomme rien : sans elle, la boucle continuait de remonter et retrouvait
    // l'exercice d'avant. C'est très exactement ce que voyait l'élève à qui on
    // venait d'annoncer « effacé ».
    const lire = (texte) => {
      // Une dictée archivée remise au tableau par son numéro : l'écran ira
      // chercher l'archive elle-même — voir `dicteeAuTableau`.
      const archivee = dicteeAuTableau(texte);
      if (archivee) return { valeur: `${REPERE_DICTEE_ARCHIVEE}${archivee}` };

      const trouves = extraireArdoises(masquerPourLEcran(texte));
      if (trouves.length > 0) {
        // LE TABLEAU DE COMPARAISON D'UNE DICTÉE, C'EST CELUI DE L'APPLICATION.
        // Depuis le 19/09/2026 le serveur l'écrit lui-même, en tête du message,
        // avant la réponse du professeur. Si celui-ci en a réécrit un derrière,
        // c'est le premier qui compte : le serveur retire le second de
        // l'historique, l'écran l'ignore dès le flux.
        const comparaison = trouves.find(
          (t) => /^[ \t]*La dictée[ \t]*$/im.test(t) && /^[ \t]*Ta copie[ \t]*$/im.test(t),
        );
        return { valeur: comparaison ?? trouves[trouves.length - 1] };
      }
      if (effaceLeTableau(texte)) return { valeur: null };
      return null;
    };

    const dernier = () => {
      const enCours = lire(reponseEnCours);
      if (enCours) return enCours.valeur;

      for (let i = messages.length - 1; i >= 0; i -= 1) {
        if (messages[i].role !== 'assistant') continue;
        const geste = lire(messages[i].contenu);
        if (geste) return geste.valeur;
      }

      return null;
    };

    // LE TABLEAU DE CORRECTION D'UNE EXPRESSION ÉCRITE RESTE LE PREMIER — voir
    // `tableauFige` : une réécriture, même en cours de flux, ne remplace pas
    // le tableau qui porte les badges.
    return figerTableauDeCorrection(dernier(), tousLesTableaux);
  }, [messages, reponseEnCours, tousLesTableaux]);

  // Le professeur vient d'écrire : ce qu'il montre l'emporte sur ce que
  // l'élève avait rappelé d'un message plus ancien.
  useEffect(() => setTableauRappele(null), [tableauAuto]);

  /**
   * L'IMAGE DU MOT (OU DE LA SYLLABE) TROUVÉ, AU TABLEAU — Camara, le 06/11/2026 : « les images ne doivent pas
   * apparaître dans la discussion mais au tableau ». Voir `lib/imagesMots.js` pour la règle.
   *
   * ELLE RESTE TANT QUE RIEN DE PLUS RÉCENT NE LA REMPLACE. On remonte la séance depuis la fin : le professeur qui
   * écrit ou efface le tableau l'emporte ; la dernière réponse JUGÉE de l'élève décide — juste et illustrée, son
   * image ; fausse ou sans image, plus d'image (celle du mot d'avant tromperait l'enfant).
   */
  /**
   * LA LECTURE À VOIX HAUTE (06/11/2026) : pendant l'exercice, les phrases du texte au tableau que l'élève n'a pas
   * encore lues ne passent jamais par la voix — voir `lib/lectureAVoixHaute.js`. Lue par les deux effets de parole
   * à travers une référence, pour ne pas changer ce qui les relance.
   */
  const aTaireLecture = useMemo(() => phrasesATaire(messages, reponseEnCours), [messages, reponseEnCours]);
  const aTaireLectureRef = useRef([]);
  aTaireLectureRef.current = aTaireLecture;
  const enLecture = useMemo(
    () => lectureEnCours([...messages, { role: 'assistant', contenu: reponseEnCours }]),
    [messages, reponseEnCours],
  );
  const enLectureRef = useRef(false);
  enLectureRef.current = enLecture;

  /**
   * LA PROCHAINE IMAGE ATTEND QUE LE PROFESSEUR EN PARLE — Camara, le 08/11/2026 : « je dis "ba", il dit bonne réponse
   * et il affiche la prochaine image, une robe, en me donnant l'explication sur le mot ballon ». Le message arrive d'un
   * bloc, sa voix non. Retenue dès que l'enfant a répondu, libérée quand la voix commence la consigne (voir
   * `estConsigneDeLecture`), ou quand elle n'a plus rien à dire : muet, voix coupée, voix en panne.
   */
  const [imageRetenue, setImageRetenue] = useState(false);
  const nombreDeMessagesRef = useRef(null);
  useEffect(() => {
    const avant = nombreDeMessagesRef.current;
    nombreDeMessagesRef.current = messages.length;
    // UN MESSAGE DE PLUS, PAS UN FIL CHARGÉ : au rechargement, personne ne va relire la question.
    if (avant !== null && messages.length === avant + 1 && messages[messages.length - 1]?.role === 'user') {
      setImageRetenue(true);
    }
  }, [messages]);

  useEffect(() => {
    if (!imageRetenue || streaming || messages[messages.length - 1]?.role !== 'assistant') return undefined;

    const debut = Date.now();
    const verifier = () => {
      if (!lecteurRef.current?.estOccupe?.() || Date.now() - debut > IMAGE_RETENUE_MAX_MS) setImageRetenue(false);
    };
    verifier();
    const minuteur = setInterval(verifier, 250);
    return () => clearInterval(minuteur);
  }, [imageRetenue, streaming, messages]);

  const imageAuTableau = useMemo(() => {
    const geste = (texte) => Boolean(
      texte && (dicteeAuTableau(texte) || extraireArdoises(texte).length > 0 || effaceLeTableau(texte)),
    );
    if (geste(reponseEnCours)) return null;

    // LA LECTURE EN IMAGES (07/11/2026) : tant que le professeur montre une syllabe ou un mot à lire, c'est le tableau.
    const aLireAuTableau = lectureAuTableau(messages, eleve, { retenue: imageRetenue });
    if (aLireAuTableau) return aLireAuTableau;

    // CHAQUE LANGUE A SES IMAGES — Camara, le 06/11/2026 : « je suis en anglais et elle me sort des syllabes en
    // français » (la « ri » de « rideau » au tableau de Marine). Le français montre ses mots et ses syllabes
    // (`imagesMots.js`), l'anglais ses sons (`imagesSonsAnglais.js`), aucun autre cours rien.
    const matiere = (conversation?.matiereCode ?? '').toUpperCase();
    const trouver = matiere === 'FRANCAIS' ? motTrouve : matiere === 'ANGLAIS' ? sonAnglaisTrouve : null;
    if (!trouver) return null;

    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const m = messages[i];
      if (m.role === 'assistant') {
        if (geste(m.contenu)) return null;
      } else if (m.role === 'user' && typeof m.sonJuste === 'boolean') {
        let question = null;
        for (let j = i - 1; j >= 0 && !question; j -= 1) {
          if (messages[j].role === 'assistant' && aQuelqueChoseAMontrer(messages[j].contenu)) question = messages[j];
        }
        const trouve = trouver(m, question, eleve);
        return trouve ? { ...trouve, cle: m.id } : null;
      }
    }
    return null;
  }, [messages, reponseEnCours, eleve, conversation?.matiereCode, imageRetenue]);

  /**
   * LE TABLEAU RESTE VIDE TANT QUE LA COPIE N'EST PAS RENDUE.
   *
   * Relevé le 11/09/2026 : le texte dicté écrit AU TABLEAU, en entier, face
   * à une copie à laquelle il manquait deux fins de phrase. À partir de là
   * il n'y a plus de dictée — l'enfant n'a qu'à recopier ce qu'il a sous les
   * yeux, et l'exercice ne mesure plus rien.
   *
   * La consigne le lui interdit déjà. Elle n'a pas suffi, comme elle n'avait
   * pas suffi pour la photo au cahier ni pour l'annonce avant le choix du
   * support. Une garantie d'usage ne se demande pas, elle s'impose : tant
   * que la dictée est ouverte, le tableau ne montre rien.
   *
   * Il se libère dès que la copie est rendue — tapée, ou arrivée en photo :
   * c'est là que le professeur y pose le texte dicté et, dessous, la copie
   * de l'élève, pour corriger devant les deux. Voir `tableauVerrouille`.
   */
  const verrouTableau = tableauVerrouille({
    carteDeChoix: dicteeEnAttente,
    dicteeOuverte,
    copieClavierOuverte: copieDictee !== null,
    cahierEnAttente: cahierOuvert,
  });
  const tableauAffiche = verrouTableau ? null : (tableauRappele ?? tableauAuto);

  /**
   * UNE DICTÉE ARCHIVÉE AU TABLEAU : on va chercher l'archive, telle que
   * « Mes dictées » la montre — texte dicté et copie d'origine. Gardée en
   * mémoire pour la séance : le tableau se redessine souvent, l'archive ne
   * change pas.
   */
  const [dicteesArchivees, setDicteesArchivees] = useState({});

  const idDicteeAuTableau = typeof tableauAffiche === 'string'
    && tableauAffiche.startsWith(REPERE_DICTEE_ARCHIVEE)
    ? Number(tableauAffiche.slice(REPERE_DICTEE_ARCHIVEE.length))
    : null;

  useEffect(() => {
    if (!idDicteeAuTableau || !eleveId || idDicteeAuTableau in dicteesArchivees) return;

    getDictee(eleveId, idDicteeAuTableau)
      .then(({ data }) => {
        setDicteesArchivees((c) => ({ ...c, [idDicteeAuTableau]: tableauDeDictee(data) }));
      })
      .catch(() => {
        // Introuvable — supprimée entre-temps, ou pas la sienne : le tableau
        // reste vide plutôt que d'afficher un repère technique.
        setDicteesArchivees((c) => ({ ...c, [idDicteeAuTableau]: null }));
      });
  }, [idDicteeAuTableau, eleveId, dicteesArchivees]);

  const contenuTableau = idDicteeAuTableau
    ? (dicteesArchivees[idDicteeAuTableau] ?? null)
    : tableauAffiche;

  // La vraie copie de l'élève, quand le professeur a écrit lui-même la
  // comparaison au tableau — voir `copieDeReference`. Une archive remise au
  // tableau porte déjà la sienne.
  const copieReference = useMemo(
    () => (idDicteeAuTableau
      ? null
      : copieDeReference(messages, contenuTableau, { retirerMarqueur: retirerMarqueurCahier })),
    [messages, contenuTableau, idDicteeAuTableau],
  );

  /**
   * LES TABLEAUX QUI ONT PRÉCÉDÉ CELUI QUI EST AFFICHÉ, dans l'ordre — pour
   * que les badges d'une correction gardent leur numéro quand le professeur
   * réécrit le texte sans les fautes déjà corrigées. Voir
   * `surlignesTableau.numerosStables`.
   *
   * Coupés au DERNIER passage du tableau affiché : un tableau rappelé d'un
   * message ancien se numérote avec ce qui le précédait alors, pas avec ce
   * qui est venu après.
   */
  const tableauxPrecedents = useMemo(() => {
    const i = tousLesTableaux.lastIndexOf(contenuTableau);
    return i < 0 ? tousLesTableaux : tousLesTableaux.slice(0, i);
  }, [tousLesTableaux, contenuTableau]);

  // -------------------------------------------------------- mains libres
  useEffect(() => {
    mainsLibresRef.current = mainsLibres;
  }, [mainsLibres]);

  saisieCouranteRef.current = saisie;

  // L'ÉLÈVE CONNU APRÈS L'OUVERTURE : sa classe arrive parfois après le premier rendu. Au CP, on reprend alors le choix
  // propre au CP (le bouton, sauf si le parent a remis les mains libres) et on referme un micro déjà rouvert seul.
  useEffect(() => {
    if (!estCP) return;
    const choix = lireMainsLibres(true);
    setMainsLibres(choix);
    if (!choix && ecoutePourGardienRef.current) {
      arretVolontaireRef.current = true;
      ecouteRef.current?.arreter();
      setEcoute(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estCP]);

  // LE PROFESSEUR RÉPOND : AU CP, LE MICRO SE FERME. L'enfant rappuiera pour parler — c'est tout le principe : rien
  // n'est capté tant qu'il n'a pas appuyé, ni le haut-parleur, ni la maman qui l'aide.
  useEffect(() => {
    if (!streaming || !appuiPourParlerRef.current || !ecoutePourGardienRef.current) return;
    arretVolontaireRef.current = true;
    ecouteRef.current?.arreter();
    setEcoute(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streaming]);

  // Chronomètre de séance. Calculé à partir de l'heure de départ plutôt qu'en
  // incrémentant un compteur : un onglet mis en arrière-plan voit ses timers
  // ralentis par le navigateur, et le décompte dériverait.
  useEffect(() => {
    // Forfait refusé : aucune séance n'a lieu, donc aucun temps ne s'écoule.
    // Laisser le décompte tourner à côté d'un « les cours sont en pause »
    // donnait l'impression que le temps payé filait pendant le blocage.
    //
    // Après l'au revoir, même raison : ils se sont dit au revoir, plus rien
    // ne se passe, le compteur n'a plus de sens.
    //
    // En pause, le compteur est arrêté : `leverPause` avance le départ d'autant,
    // et cet effet repart de là à la reprise.
    if (quota || adieuFait || enPause) return undefined;

    // LE DÉPART SURVIT AU RECHARGEMENT.
    //
    // Il valait `Date.now()` — donc l'instant du montage. Un F5 remettait le
    // chronomètre à zéro, et avec lui le temps restant annoncé au professeur :
    // il cessait de conclure, la séance terminée redevenait en cours, et
    // l'évaluation des compétences ne se déclenchait jamais.
    //
    // Relancer une séance change `seance`, ce qui remet bien le compteur à
    // zéro : on distingue « je rafraîchis » de « je recommence ».
    const depart = departDeLaSeance({ eleveId, matiereId, seance });

    // Recalé tout de suite : sans ça, l'affichage montre zéro pendant une
    // seconde avant que le battement ne le corrige — assez pour qu'un élève
    // qui recharge croie avoir retrouvé une séance entière.
    setSecondes(Math.floor((Date.now() - depart) / 1000));

    const battement = setInterval(
      () => setSecondes(Math.floor((Date.now() - depart) / 1000)),
      1000,
    );

    return () => clearInterval(battement);
  }, [eleveId, matiereId, seance, quota, adieuFait, enPause]);

  // LA PAUSE, CÔTÉ VOIX ET CÔTÉ SERVEUR. Le serveur la connaît pour ne pas la
  // décompter du forfait. Le nettoyage la lui lève aussi bien à la reprise qu'au
  // départ de la page par le bouton retour : une page revenue la reposera ici.
  useEffect(() => {
    if (enPause) lecteurRef.current?.mettreEnPause();
  }, [enPause]);

  const idConversation = conversation?.id;
  useEffect(() => {
    if (!enPause || !idConversation) return undefined;

    mettreCoursEnPause(idConversation).catch(() => {
      // Sans importance pour l'enfant : le temps serait décompté, le cours reste en pause.
    });

    return () => {
      reprendreCours(idConversation).catch(() => {});
    };
  }, [enPause, idConversation]);

  // LE COURS COUPÉ NET À L'ÉCHÉANCE DU FORFAIT — Camara, le 16/10/2026 : d'abord
  // pour l'essai (« ça clôt directement sans pitié, même si le professeur est en
  // pleine phrase, même si l'élève parle »), puis pour toute formule arrivée au
  // bout de ses heures — « ne coupe pas avant » : l'échéance tombe à la seconde
  // où le pot (ou la part de l'enfant) atteint zéro. Tout s'arrête dans le même
  // geste, sans attendre un rendu : la voix, le micro, la saisie, la génération
  // en cours. Puis le serveur décompte ce qui restait et marque la sortie (le
  // compte rendu est dû). L'échéance est relue au début de chaque tour.
  const forfaitCoupeRef = useRef(false);
  useEffect(() => {
    if (!echeance || !conversation || forfaitCoupeRef.current) return undefined;

    // UNE NOUVELLE ÉCHÉANCE VIENT DU SERVEUR, qui a déjà retiré les pauses passées.
    if (echeanceVueRef.current !== echeance) {
      echeanceVueRef.current = echeance;
      decalageEcheanceRef.current = 0;
    }

    // Le temps est arrêté : le forfait ne s'épuise pas pendant la pause.
    if (enPause) return undefined;

    const couper = () => {
      if (forfaitCoupeRef.current) return;
      forfaitCoupeRef.current = true;

      seanceTermineeRef.current = true;
      arretVolontaireRef.current = true;
      aStreameRef.current = false;
      lecteurRef.current?.arreter();
      ecouteRef.current?.arreter();
      setEcoute(false);
      setMainsLibres(false);
      viderSaisie();
      dispatch(forfaitAtteint(echeance.motif));

      oublierLeDepart();
      sortieSignalee.current = true;
      // L'échéance aussi dépose la séance dans la file de conclusion (`MarquerSortieAsync`) : notée (#65 v2).
      sortirDeSeance(terminerForfait, conversation.id).catch(() => {
        // Le serveur refusera le tour suivant de toute façon (forfait épuisé).
      });
    };

    const delai = echeance.le + decalageEcheanceRef.current - Date.now();
    if (delai <= 0) {
      couper();
      return undefined;
    }
    // ÉCHÉANCE LOINTAINE = PAS DE MINUTEUR (signalement #115, 30/11/2026) :
    // setTimeout déborde au-delà de 2^31-1 ms (24,8 jours) et se déclenche
    // AUSSITÔT. Sur un compte « offert à vie », la séance était coupée dès le
    // 1er tour et le serveur décomptait tout le reste du forfait. Aucune
    // séance ne dure 24 jours, et l'échéance est relue à chaque tour.
    if (delai > DELAI_MAX_MINUTEUR) return undefined;

    const minuteur = setTimeout(couper, delai);
    return () => clearTimeout(minuteur);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [echeance, conversation, enPause]);

  // L'au revoir clôt la séance côté serveur, exactement comme le bouton
  // « Quitter le cours » : c'est ce marqueur qui déclenche l'évaluation des
  // compétences. Sans lui, une séance terminée par un adieu ne serait analysée
  // qu'au balayage périodique, une demi-heure plus tard.
  const sortieSignalee = useRef(false);

  useEffect(() => {
    if (!adieuFait || streaming || !conversation || sortieSignalee.current) return;

    sortieSignalee.current = true;
    // La conclusion part en arrière-plan : les cartes de l'accueil se reliront le temps qu'elle arrive (#65).
    sortirDeSeance(quitterCours, conversation.id).catch(() => {
      // Sans importance : le balayage périodique rattrapera la séance.
    });
  }, [adieuFait, streaming, conversation]);

  /**
   * L'élève ferme son onglet sans cliquer sur « Quitter le cours ».
   *
   * C'est le cas le plus fréquent : un enfant ferme la fenêtre, éteint la
   * tablette, ou passe à autre chose. Le serveur ne l'apprenait alors qu'au
   * balayage périodique — une demi-heure de séances qui s'accumulent, et une
   * analyse tardive.
   *
   * `pagehide` PLUTÔT QUE `beforeunload` : le second ne se déclenche pas de
   * façon fiable sur mobile, où l'application passe en arrière-plan sans être
   * « déchargée ». `pagehide` couvre les deux, y compris le retour arrière.
   *
   * Le drapeau `sortieSignalee` est partagé avec l'effet du dessus : une séance
   * conclue par un au revoir puis fermée ne doit pas être signalée deux fois.
   */
  useEffect(() => {
    if (!conversation) return undefined;

    const auDepart = () => {
      if (sortieSignalee.current) return;

      sortieSignalee.current = true;
      // La fermeture demande aussi la conclusion (`MarquerFermetureAsync`) ; un retour arrière dans le même onglet
      // retrouve alors un accueil qui se relit (#65 v2).
      sortirDeSeance(signalerFermeture, conversation.id);
    };

    window.addEventListener('pagehide', auDepart);
    return () => window.removeEventListener('pagehide', auDepart);
  }, [conversation]);

  // Une copie vient d'être rendue : on récupère son identifiant pour que
  // l'élève puisse la télécharger. C'est le serveur qui l'a créée en lisant le
  // bloc du professeur, donc il faut la lui redemander.
  const dernierMessage = messages[messages.length - 1];
  const copieRendue = !streaming
    && dernierMessage?.role === 'assistant'
    && evaluationRendue(dernierMessage.contenu);

  useEffect(() => {
    if (!copieRendue || !eleveId) return;

    let vivant = true;

    getEvaluations(eleveId)
      .then(({ data }) => {
        if (vivant && data?.length) setCopieId(data[0].id);
      })
      .catch(() => {
        // Sans identifiant, pas de bouton de téléchargement. L'élève a quand
        // même entendu sa note, et la copie reste dans sa fiche.
      });

    return () => {
      vivant = false;
    };
  }, [copieRendue, eleveId]);

  const ouvrirCopie = async () => {
    if (!copieId) return;

    setCopieEnCours(true);
    try {
      const { data } = await getCopieEvaluation(eleveId, copieId);
      setCopie(data);
    } finally {
      setCopieEnCours(false);
    }
  };

  // Le temps vient de tomber à zéro : on ferme le micro. `arretVolontaire`
  // évite le « je n'ai rien entendu » — ce n'est pas une panne, c'est la fin.
  useEffect(() => {
    seanceTermineeRef.current = seanceTerminee;
    if (!seanceTerminee) return;

    arretVolontaireRef.current = true;
    ecouteRef.current?.arreter();
    setEcoute(false);
  }, [seanceTerminee]);

  // Le lecteur prévient quand il s'est tu : c'est le moment de rouvrir le micro.
  useEffect(() => {
    const lecteur = lecteurRef.current;

    lecteur.auSilence = () => {
      paroleProfRef.current.finLe = Date.now();

      // SANS CASQUE, LE MICRO REVIENT ICI — et nulle part ailleurs. C'est
      // la seconde moitié du demi-duplex : la première ferme, celle-ci
      // rouvre, et le tour de parole redevient celui de l'élève.
      profParleRef.current = false;
      setMicEnPause(false);
      setProfParle(false);

      // IL NE SE ROUVRE PLUS : IL N'AVAIT PAS ÉTÉ FERMÉ.
      //
      // Le temps réel est resté ouvert et sourd pendant l'explication (voir
      // `auDebutDeParole`) : il suffit de lui rendre l'oreille, et il écoute
      // à l'instant même. Si l'élève est en train de taper, SA pause continue
      // — lever la surdité ne doit pas lever le clavier.
      //
      // Le moteur du navigateur, lui, a bien été fermé : c'est l'effet de
      // réouverture qui en crée un neuf, au tour suivant.
      arretVolontaireRef.current = false;
      ecouteRef.current?.suspendre?.(saisieTapeeRef.current);

      setTourDeParole((n) => n + 1);
    };

    // LE DEMI-DUPLEX, ET POURQUOI IL N'EST PAS LE DÉFAUT.
    //
    // Le micro reste normalement ouvert pendant que le professeur parle :
    // c'est ce qui permet de l'interrompre, et l'interruption est la moitié
    // de ce qui fait un cours vivant. On ne la retire qu'à ceux qui ne
    // peuvent pas en profiter.
    //
    // Sur un haut-parleur, ce micro ouvert capte la voix du professeur, la
    // transcrit et la lui renvoie comme une interruption : il se coupe
    // lui-même, indéfiniment. `estUnEcho` rattrape le cas en aval, mais
    // APRÈS coup — il coupe alors le mode mains libres, ce qui règle la
    // boucle en supprimant le dialogue. Fermer le micro à la source règle
    // le même problème sans rien retirer.
    lecteur.auDebutDeParole = () => {
      profParleRef.current = true;
      setProfParle(true);

      // UNIQUEMENT EN MAINS LIBRES.
      //
      // Hors de ce mode, le micro ne s’ouvre que sur un clic délibéré de
      // l’élève : le fermer d’office annulerait son geste, et il devrait
      // recliquer sans comprendre pourquoi. C’est aussi la seule situation où
      // la réouverture automatique existe pour le rallumer ensuite.
      if (sansCasque && mainsLibresRef.current) {
        setMicEnPause(true);

        // LE MICRO RESTE OUVERT, MAIS SOURD — décision de Camara du
        // 13/09/2026, qui renverse le choix précédent de le FERMER.
        //
        // Le fermer réglait l'écho, et coûtait la première phrase de l'élève
        // à CHAQUE tour. La réouverture reconstruisait tout — liaison, micro,
        // contexte audio, programme de capture — pendant qu'à l'écran
        // « Je t'écoute… » s'affichait déjà : l'enfant répondait dès que le
        // professeur se taisait, et tout ce qu'il disait avant que la capture
        // tourne n'était jamais enregistré. « Les premières phrases que je
        // dis ne sont jamais prises en compte. »
        //
        // `suspendre(true, false)` règle l'écho sans rien fermer : pendant que
        // le professeur parle, ce que capte le micro n'est ni envoyé, ni gardé
        // — la réserve est jetée à la reprise (voir `microPendantExplication`).
        // À l'instant où il se tait, le micro écoute DÉJÀ.
        //
        // LE MOTEUR DU NAVIGATEUR, EN REPLI, N'A PAS DE PAUSE : lui seul est
        // encore fermé. Il ne sait pas être sourd, et le laisser ouvert sur un
        // haut-parleur rouvrirait la boucle d'écho.
        if (ecouteRef.current?.suspendre) {
          ecouteRef.current.suspendre(true, false);
          // Sourd, le micro ne signalera plus de silence : la phrase déjà
          // transcrite partirait seulement au clic. On l'arme ici (26/10/2026) ;
          // l'envoi attend de toute façon que le professeur ait fini (tenter).
          armerEnvoiRef.current?.();
        } else {
          arretVolontaireRef.current = true;
          ecouteRef.current?.arreter();
          setEcoute(false);
        }
      }
    };

    // Le navigateur exige une interaction avant de jouer un son. En arrivant
    // par un clic il n'y a pas de problème ; en rechargeant la page sur
    // l'URL du cours, si.
    lecteur.surBlocage = () => setSonBloque(true);

    // CE QUE L'ÉLÈVE A VÉCU, REMONTÉ AU SERVEUR.
    //
    // Les deux chiffres qu'on ne pouvait pas avoir autrement : combien de temps
    // il a attendu la première syllabe, et si la voix qu'il a entendue était
    // bien celle du professeur. Le second compte autant que le premier — un
    // repli sur la voix du navigateur SONNE robotique, et c'est précisément le
    // reproche qu'on cherche à mesurer.
    //
    // Nouveau tirage à chaque montage : une séance, un identifiant, qui ne
    // désigne personne.
    nouvelleSeanceDeMesure();
    // LE TOUR ENTIER PART EN UNE SEULE MESURE.
    //
    // Les quatre durées appartiennent au même tour de parole : les envoyer
    // séparément obligerait à les recoller en base, et une ligne par maillon
    // rendrait impossible de dire « CE tour-là a duré cinq secondes, et voici
    // où elles sont passées ».
    lecteur.surDelai = (delaiMs) => {
      const c = chronoRef.current;
      mesurerVoix({
        delaiMs,
        transcriptionMs: c.transcriptionMs,
        assemblageMs: c.assemblageMs,
        reponseMs: c.reponseMs,
      });

      c.transcriptionMs = null;
      c.assemblageMs = null;
      c.reponseMs = null;
    };

    lecteur.surRepli = () => mesurerVoix({ repli: true });

    // Le son s'est épuisé en plein passage : le relevé part au serveur, avec
    // la durée du trou. Rien à l'écran — le lecteur reprend de lui-même.
    lecteur.surTrou = (secondes) => mesurerTrouVoix(secondes);

    // Une vraie coupure réseau en plein passage : le professeur a déjà
    // commencé à parler, puis plus rien, sans que l'élève sache pourquoi.
    // Le même canal que les autres soucis de voix — il n'y a pas besoin
    // d'un second type de bandeau pour un problème de plus.
    // La voix commence la consigne de lecture : c'est le moment de la prochaine image.
    lecteur.surConsigneLecture = () => setImageRetenue(false);

    lecteur.surCoupure = () => {
      setErreurMicro(
        'Le professeur a été coupé par un problème de connexion en plein milieu '
        + 'de sa phrase. Redis-lui ce qui te manque, ou continue — il suivra.',
      );
    };

    // LE PASSAGE D'ÉCOUTE SE LIT D'UNE TRAITE, CASQUE COMPRIS — décision de
    // Camara du 04/10/2026. Relevé à la console : « voix détectée au micro
    // Elgato Wave:XLR, niveau 0.164, 45/49 blocs voisés » — un bruit pris pour
    // une prise de parole, et le texte de la compréhension orale coupé net.
    //
    // Le micro devient sourd le temps du texte, comme sans casque, et revient
    // dès que le dernier mot du passage est dit. Sans casque il l'est déjà
    // pour tout le tour : rien à faire. Le clic sur le micro, lui, coupe
    // toujours — c'est un geste, pas un bruit.
    lecteur.surEcoute = (oui) => {
      if (sansCasque) return;

      setMicEnPause(oui);
      if (oui) {
        ecouteRef.current?.suspendre?.(true, false);
        armerEnvoiRef.current?.();
      } else {
        ecouteRef.current?.suspendre?.(saisieTapeeRef.current);
      }
    };

    // Le silence de dictée : l'écran doit dire qu'il est voulu.
    lecteur.surPauseDictee = setPauseDictee;

    // La dictée se dit : ses boutons (« Attends ! », « Redis le mot »)
    // s'affichent — voir `dicteeEnVoix`.
    lecteur.surDicteeEnCours = setDicteeEnVoix;

    // La relecture complète : l'écran dit qu'elle se fait, puis met en avant
    // le geste qui rend la copie.
    lecteur.surRelectureDictee = setRelectureDictee;

    return () => {
      lecteur.auSilence = null;
      lecteur.auDebutDeParole = null;
      lecteur.surBlocage = null;
      lecteur.surDelai = null;
      lecteur.surRepli = null;
      lecteur.surCoupure = null;
      lecteur.surConsigneLecture = null;
      lecteur.surTrou = null;
      lecteur.surEcoute = null;
      lecteur.surPauseDictee = null;
      lecteur.surDicteeEnCours = null;
      lecteur.surRelectureDictee = null;
    };

  // `sansCasque` vient de l’adresse et ne bouge pas d’une séance à l’autre.
  // Il figure quand même ici : le jour où l’élève pourra changer d’avis en
  // plein cours, l’oubli laisserait les deux rappels branchés sur l’ancienne
  // valeur, et le micro resterait fermé sans raison.
  }, [sansCasque]);

  // Un clic, n'importe où, rend l'autorisation de jouer du son. On le dit à
  // l'élève plutôt que de le laisser devant un professeur muet.
  useEffect(() => {
    if (!sonBloque) return undefined;

    // LE CLIC RÉVEILLE AUSSI LE SON (04/12/2026) : il ne faisait que cacher le bandeau. Un graphe audio endormi en
    // pleine phrase restait endormi — voir `reveillerSon`.
    const debloquer = () => {
      lecteurRef.current?.reveillerSon?.();
      setSonBloque(false);
    };
    document.addEventListener('pointerdown', debloquer, { once: true });
    document.addEventListener('keydown', debloquer, { once: true });

    return () => {
      document.removeEventListener('pointerdown', debloquer);
      document.removeEventListener('keydown', debloquer);
    };
  }, [sonBloque]);

  // RETOUR SUR L'ONGLET (04/12/2026) : le navigateur endort le son d'une page cachée (autre onglet, appli, écran
  // verrouillé) et ne le réveille pas toujours au retour. On le demande ; s'il refuse, le bandeau « clique » part.
  useEffect(() => {
    const surRetour = () => {
      if (document.visibilityState === 'visible') lecteurRef.current?.reveillerSon?.();
    };
    document.addEventListener('visibilitychange', surRetour);
    return () => document.removeEventListener('visibilitychange', surRetour);
  }, []);

  // ------------------------------------------------- lecture à voix haute
  // On lit au fil du flux, pas à la fin : attendre la génération complète
  // ajouterait plusieurs secondes de silence après chaque question.
  useEffect(() => {
    if (muet || !voixService.supporte) return;
    lecteurRef.current.taire(aTaireLectureRef.current);

    // On attend de savoir QUI parle : la voix est celle du professeur, et
    // commencer sans elle ferait changer de timbre au milieu du message. La
    // conversation est là bien avant le premier fragment — elle conditionne le
    // flux lui-même —, donc cette attente ne coûte rien.
    //
    // On n'attend PLUS de savoir à qui. `eleve` ne détermine que le registre
    // de jeu (débit, ton), pas l'identité de la voix, et il vient d'un autre
    // appel qui court en parallèle. Quand l'accueil arrivait en premier, la
    // lecture restait bloquée jusqu'à ce que la liste des élèves tombe : le
    // texte s'affichait, rien ne sortait, et l'attente se comptait en
    // secondes. Un registre par défaut sur les quarante premiers caractères
    // est un défaut sans commune mesure avec ce silence-là.
    if (!conversation) return;

    // LE MODE DICTÉE EST POSÉ AVANT DE METTRE QUOI QUE CE SOIT EN FILE.
    //
    // Il vaut pour tout le tour de parole : la consigne du professeur lui
    // demande de ne rien mettre d'autre dans un message qui porte une dictée.
    // Un grain plus fin obligerait à suivre la frontière du marqueur à travers
    // un flux qui la coupe en deux un fragment sur trois — pour un gain nul,
    // puisque le message ne contient que ça.
    // RIEN N'EST PRONONCÉ TANT QUE L'ÉLÈVE N'A PAS CHOISI.
    //
    // La question s'affiche à l'écran ; la voix attend. Le texte déjà reçu
    // n'est pas perdu — `luJusqua` ne bouge pas, et tout partira d'un bloc au
    // moment du choix.
    // LE PREMIER CARACTÈRE DU MODÈLE FERME CE MAILLON.
    //
    // On mesure sur `reponseEnCours` brut et non sur le texte prononçable :
    // un tour qui commence par une balise — un bloc de dictée, une ardoise —
    // n'a rien à prononcer pendant plusieurs fragments, et le chiffre
    // compterait alors l'écriture du bloc au lieu du temps de réflexion.
    const c = chronoRef.current;
    if (c.envoiLe && reponseEnCours) {
      c.reponseMs = performance.now() - c.envoiLe;
      c.envoiLe = 0;
    }

    if (dicteeEnAttente) {
      // L'ANNONCE PART, LA DICTÉE ATTEND — voir `annonceAvantDictee`
      // (01/11/2026). Le repère `ditJusquaRef` avance sur l'annonce : au clic,
      // seule la suite — la dictée — reste à dire.
      const annonce = sansBorneEntamee(annonceAvantDictee(
        texteParle(reponseEnCours, { bornes: true }),
      ));
      const { aDire, dit } = suiteADire(ditJusquaRef.current, annonce);
      ditJusquaRef.current = dit;

      if (aDire) {
        lecteurRef.current.marquerDebutTour();
        lecteurRef.current.alimenter(aDire);
      }
      return;
    }

    // MÊME RETENUE POUR L'ÉCOUTE : le passage ne se prononce pas avant que
    // l'élève ait choisi sa vitesse. Sans elle, il l'entendrait une première
    // fois au débit par défaut — l'exercice serait déjà entamé.
    if (vitesseEnAttente) return;

    // LE MODE CLAVIER OUVRE LE CAHIER DÈS LE PREMIER MOT DICTÉ : l'élève doit
    // pouvoir taper la première phrase pendant qu'il entend la deuxième.
    if (contientDictee(reponseEnCours) && modeDictee === 'clavier') {
      setCopieDictee((c) => c ?? []);
    }

    // Le drapeau n'est plus posé ici : les bornes voyagent DANS le texte, et
    // c'est le service de voix qui bascule au bon endroit. Le poser pour tout
    // le tour donnait sa pause à la phrase d'annonce.
    const parlable = texteParle(reponseEnCours, { bornes: true });

    // Le chronomètre part ici, à l'instant où il y a quelque chose à dire, et
    // non à la mise en file : entre les deux il peut se passer un groupe à
    // remplir et un aller-retour de synthèse, et c'est précisément ce que
    // l'élève ressent.
    if (parlable.length > 0) lecteurRef.current.marquerDebutTour();

    // Un texte plus court que le compteur signifie qu'un NOUVEAU tour a
    // commencé — le flux repart de zéro alors que le compteur pointe encore
    // sur la réponse précédente.
    //
    // C'est le cas quand l'élève coupe la parole : il envoie son message
    // pendant que le professeur parle, donc `streaming` ne repasse jamais à
    // faux entre les deux et la remise à zéro de fin de flux n'a pas lieu. Le
    // compteur restait par exemple à 250, et les 250 premiers caractères de la
    // réponse suivante n'étaient jamais prononcés — une réponse plus courte
    // que ça restait muette en entier.
    //
    // `parlable` non vide est essentiel : un flux VIDE ne signale pas un
    // nouveau tour plus court, il signale qu'aucun tour n'est en cours — c'est
    // l'état juste après la fin d'un message. Sans cette condition, le
    // compteur retombait à zéro à chaque fin de flux, et l'effet de rattrapage
    // ci-dessous reprononçait le message en entier.
    //
    // EN FLUX, UN TEXTE QUI EN CONTREDIT UN AUTRE EST UN NOUVEAU TOUR, et il
    // se dit en entier : c'est le cas de l'élève qui coupe la parole, où le
    // flux enchaîne sans jamais repasser par la fin de message.
    //
    // UNE BORNE À MOITIÉ ARRIVÉE ATTEND LE PAQUET SUIVANT — voir
    // `sansBorneEntamee` : « [E » en fin de paquet n'est pas encore « [EN] »,
    // et confié tel quel il faussait le repère au point que le passage
    // d'écoute n'était plus jamais lu.
    const stable = sansBorneEntamee(parlable);
    const { aDire, dit } = suiteADire(ditJusquaRef.current, stable);
    ditJusquaRef.current = dit;

    if (aDire) {
      lecteurRef.current.alimenter(aDire);
      paroleProfRef.current.texte = stable;
    }
  }, [
    reponseEnCours, muet, conversation, dicteeEnAttente, vitesseEnAttente,
    modeDictee, messages.length,
  ]);

  // Le dernier tour a-t-il vraiment été diffusé ? Sert à distinguer un message
  // qui vient d'arriver d'un message déjà présent dans l'historique chargé.
  const aStreameRef = useRef(false);
  useEffect(() => {
    if (streaming) aStreameRef.current = true;
  }, [streaming]);

  // Le message qui a déjà été confié au lecteur.
  const indexDitRef = useRef(-1);

  /**
   * Fin du flux : on prononce ce qui n'a pas encore été dit, puis on vide.
   *
   * On repart du message COMPLET et non du seul tampon de flux. Un message
   * court dont toute la réponse arrive dans un même paquet réseau ne produit
   * qu'un seul rendu : `reponseEnCours` y passe de vide à vide — le texte a
   * été versé dans l'historique dans la même fournée — et l'effet de lecture
   * ne voit jamais rien à dire. Le message s'affichait sans être prononcé.
   *
   * C'est ce qui rendait l'au revoir muet : court, et arrivé d'un bloc.
   */
  useEffect(() => {
    if (streaming || muet || !voixService.supporte) return;
    if (!eleve || !conversation) return;
    lecteurRef.current.taire(aTaireLectureRef.current);

    const index = indexDernierProf;
    if (index === -1 || index === indexDitRef.current) return;

    // LE SECOND CHEMIN ATTEND LUI AUSSI LE CHOIX.
    //
    // Il n'y avait qu'un garde-fou, sur le chemin du flux. Celui-ci, qui
    // rattrape ce qui n'a pas été prononcé une fois le message versé au fil,
    // partait sans rien demander : la carte s'affichait une seconde, le flux
    // se terminait, et la dictée démarrait toute seule.
    //
    // On sort AVANT de poser `indexDitRef` : sans ça, le tour serait marqué
    // comme déjà dit et l'effet ne repasserait jamais après le choix.
    //
    // L'ANNONCE, ELLE, PART TOUT DE SUITE (01/11/2026) — même règle que sur le
    // chemin du flux, pour le message arrivé d'un bloc sans passer par lui.
    // Jamais sur un historique qu'on vient de charger : la question serait
    // reposée à chaque rechargement.
    if (dicteeEnAttente) {
      if (aStreameRef.current) {
        const annonce = annonceAvantDictee(
          texteParle(messages[index].contenu, { bornes: true }),
        );
        const { aDire, dit } = suiteADire(ditJusquaRef.current, annonce);
        ditJusquaRef.current = dit;
        if (aDire) lecteurRef.current.alimenter(aDire);
      }
      return;
    }

    // Et la même chose pour la vitesse d'écoute : ce second chemin prononce
    // le message une fois versé au fil, et il partirait sans attendre le clic.
    if (vitesseEnAttente) return;

    indexDitRef.current = index;

    // Rien n'a été diffusé : c'est l'historique qu'on vient de charger. Le
    // relire à voix haute réciterait toute la séance précédente.
    if (!aStreameRef.current) return;
    aStreameRef.current = false;

    const attendu = texteParle(messages[index].contenu, { bornes: true });
    const { aDire, nouveauTour } = suiteADire(ditJusquaRef.current, attendu);

    if (!nouveauTour) {
      // Le cas ordinaire, et aussi celui du message jamais diffusé — le
      // repère est alors vide, et c'est le message ENTIER qui part. C'est ce
      // chemin qui sauvait l'au revoir muet.
      if (aDire) lecteurRef.current.alimenter(aDire);
    } else {
      // LE MESSAGE ENREGISTRÉ N'EST PAS CELUI QUI A ÉTÉ DIT. ON NE SE TAIT
      // PAS POUR AUTANT — corrigé le 04/10/2026 : la première version
      // choisissait le silence, et un passage d'écoute entier n'était plus
      // lu. `resteApres` retrouve où ce qui a été dit s'arrête dans le texte
      // final ; au pire quelques mots sont redits. Le relevé dit que c'est
      // arrivé.
      const reste = resteApres(ditJusquaRef.current, attendu);
      if (reste) lecteurRef.current.alimenter(reste);

      mesurerEcoute({
        cause: 'ecran-redite',
        message: `flux ${ditJusquaRef.current.length} car. ≠ message ${attendu.length} car.`
          + ` ; ${reste.length} car. repris : « ${reste.slice(0, 60)} »`,
      });
    }

    lecteurRef.current.terminer();
    ditJusquaRef.current = '';
  }, [
    streaming, indexDernierProf, messages, muet, eleve, conversation,
    dicteeEnAttente, vitesseEnAttente,
  ]);

  // Une panne côté serveur doit s'entendre, pas seulement s'afficher : sans
  // ça l'élève attend une réponse qui ne viendra jamais.
  const erreurDite = useRef(null);
  useEffect(() => {
    if (!error || muet || erreurDite.current === error) return;
    erreurDite.current = error;
    lecteurRef.current.dire("Désolée, j'ai un problème technique. Tu peux réessayer ?");
  }, [error, muet]);

  /**
   * L'élève quitte le cours.
   *
   * On prévient le serveur AVANT de naviguer, mais sans bloquer : si l'appel
   * échoue, on part quand même — au pire le professeur retombe sur le délai de
   * silence pour décider s'il doit accueillir.
   */
  const quitter = async () => {
    lecteurRef.current.arreter();
    ecouteRef.current?.arreter();

    // Le départ enregistré meurt avec la séance. Sans ça, revenir dans la même
    // matière un quart d'heure plus tard reprendrait le décompte de la
    // précédente : l'enfant retrouverait un chronomètre déjà entamé, voire
    // épuisé, sans comprendre pourquoi.
    oublierLeDepart();

    if (conversation) {
      // LE VERDICT DE LA SÉANCE ARRIVE APRÈS NOUS (signalement #65) : le serveur conclut en arrière-plan, quelques
      // secondes après ce retour. Noté ici, l'accueil se relit le temps qu'il arrive — sinon sa carte gardait
      // « Pas encore prêt » quand la page de l'examen blanc disait déjà « Bientôt prêt ».
      try {
        await sortirDeSeance(quitterCours, conversation.id);
      } catch {
        // Sans importance : la navigation prime sur le marqueur.
      }
    }

    navigate(`/eleves/${eleveId}/matieres`);
  };

  /**
   * L'élève repart pour une séance, de la même durée que celle qui vient de
   * finir. On ne recharge pas la page : la conversation, donc la mémoire du
   * professeur, doit rester la même — c'est le compteur qu'on remet à zéro.
   */
  const relancer = async () => {
    if (!conversation) return;

    lecteurRef.current.arreter();
    ecouteRef.current?.arreter();

    // Déverrouillé tout de suite : l'élève a cliqué, l'interface doit répondre
    // sans attendre l'aller-retour réseau.
    annoncesRef.current = {
      preavisFinal: false,
      fin: false,
      clotureProche: false,
      copieAttendue: false,
      clotureForcee: false,
    };

    // Les index repartent sur une nouvelle séance : un refus d'avant ne doit
    // pas condamner un au revoir légitime de celle-ci.
    adieuxRefusesRef.current = new Set();
    setRabEpuise(false);
    setIndexAdieu(null);
    sortieSignalee.current = false;
    silencesRef.current = 0;
    setErreurMicro(null);
    viderSaisie();
    setSecondes(0);
    setSeance((n) => n + 1);

    // Clôture la séance écoulée côté serveur : c'est ce marqueur qui déclenche
    // l'évaluation des compétences. Sans lui, deux séances enchaînées n'en
    // feraient qu'une seule aux yeux de l'observateur.
    // La séance écoulée est conclue en arrière-plan, elle aussi (#65 v2) : noté comme une sortie.
    try {
      await sortirDeSeance(quitterCours, conversation.id);
    } catch {
      // Tant pis pour le marqueur : la nouvelle séance démarre quand même.
    }

    dispatch(annoncer(conversation.id, 'nouvelle-seance'));
  };

  const basculerSon = () => {
    const nouveau = !muet;
    setMuet(nouveau);
    localStorage.setItem('school-ia-muet', nouveau ? '1' : '0');
    if (nouveau) lecteurRef.current.arreter();
  };

  // ------------------------------------------------- assemblage du tour
  //
  // Les fragments de transcription s'accumulent ici avant d'être envoyés.
  // `texte` est ce qui a déjà été dit dans ce tour, `minuteur` le compte à
  // rebours qui décidera qu'il est clos.
  const assemblageRef = useRef({ texte: '', minuteur: null });

  // La dernière transcription provisoire, et le fait qu'on l'ait déjà prise
  // pour définitive. C'est le filet quand le fournisseur ne tranche pas.
  const partielRef = useRef('');
  const partielConsommeRef = useRef(false);

  // La demande de son tenu à laquelle on a déjà répondu : voir `onSonSansTexte`.
  const sonFaitPourRef = useRef(null);

  // La demande de mot à laquelle on a déjà dit « je n'ai pas bien entendu » : voir `onSonSansTexte`.
  const pasEntenduPourRef = useRef(null);

  // La dernière nouvelle du micro : voir le gardien de l'envoi.
  const derniereParoleRef = useRef(0);

  // La dernière question du professeur, pour régler la patience : c'est lui
  // qui sait s'il attend un nombre ou une explication. Dans une ref plutôt
  // qu'un état — elle est lue dans des rappels, jamais rendue.
  const demandeProfRef = useRef('');
  useEffect(() => {
    const dernier = messages.map((m) => m.role).lastIndexOf('assistant');
    if (dernier === -1) return;

    // CE QUI EST ÉCRIT AU TABLEAU FAIT PARTIE DE LA QUESTION.
    //
    // `texteParle` retirait le contenu des ardoises — c'est son rôle, il rend
    // ce qui se PRONONCE. Mais pour régler la patience, on ne cherche pas ce
    // que le professeur a dit : on cherche ce qu'il a DEMANDÉ. Or en
    // mathématiques il écrit l'énoncé au tableau et se contente de dire
    // « vas-y, je t'écoute » : un « explique-moi pourquoi » posé sur
    // l'ardoise était invisible ici, et l'élève n'avait droit qu'à la
    // patience d'une réponse courte pour justifier tout un raisonnement.
    const contenu = messages[dernier].contenu ?? '';

    demandeProfRef.current = decouper(contenu)
      .map((segment) => segment.contenu)
      .join(' ');
  }, [messages]);

  // LE DERNIER MESSAGE DE L'ÉLÈVE, ET QUAND — pour ne pas renvoyer une phrase
  // que le micro rend une seconde fois. Voir `redite.js`.
  const dernierEnvoiRef = useRef(null);
  useEffect(() => {
    const dernier = [...messages].reverse().find((m) => m.role === 'user');
    if (!dernier) return;
    if (dernierEnvoiRef.current?.texte === dernier.contenu) return;

    dernierEnvoiRef.current = {
      texte: dernier.contenu ?? '',
      le: Date.parse(dernier.dateCreation ?? '') || Date.now(),
    };
  }, [messages]);

  // ------------------------------------------------------------- envoi
  /**
   * Retire le document en attente et relâche son aperçu local.
   *
   * Défini AVANT `envoyerTexte`, qui l'appelle : un `const` n'est pas hissé,
   * et l'ordre inverse produirait une référence morte au premier envoi.
   */
  const retirerDocument = useCallback((cle) => {
    // Sans clé, on vide tout — c'est l'envoi qui l'appelle ainsi. Avec une
    // clé, c'est la croix d'une vignette : les autres restent.
    setPiecesEnAttente((actuelles) => actuelles.filter((p) => {
      if (cle !== undefined && p.cle !== cle) return true;
      if (p.apercu) URL.revokeObjectURL(p.apercu);
      return false;
    }));
  }, []);

  const envoyerTexte = useCallback(
    (contenu, { sonJuste = null, auMicro = false, pendantDicteeClavier = false } = {}) => {
      // En pause, rien ne part : le texte reste, et repartira à la reprise.
      if (enPauseRef.current) return;

      // Un envoi, d'où qu'il vienne, clôt le tour en cours. Sans cette purge,
      // l'élève qui tape sur « Envoyer » pendant qu'un fragment attend verrait
      // partir son message, puis le fragment derrière, comme deux questions.
      if (assemblageRef.current.minuteur) clearTimeout(assemblageRef.current.minuteur);
      assemblageRef.current = { texte: '', minuteur: null };

      const propre = contenu.trim();

      // Un document SANS texte est un tour valide : l'élève montre sa feuille.
      // On l'encourage à dire ce qui le bloque — le texte d'invite change quand
      // un document est accroché — mais on ne le lui impose pas.
      const documentsPrets = piecesRef.current
        .filter((p) => p.id && !p.enCours)
        .map((p) => p.id);
      const documentPret = documentsPrets[0] ?? null;
      if ((!propre && !documentPret) || !conversation) return;

      // UNE RÉPONSE DITE À VOIX HAUTE À UNE CARTE DE CHOIX VAUT UN CLIC —
      // Camara, le 19/09/2026 : « quand une fenêtre de choix s'affiche,
      // l'élève peut le signaler à voix haute et ça sera pris en compte ».
      // Relevé le jour même : « Au clavier. » dit devant la carte de la
      // dictée est parti au professeur, qui a relancé la dictée, et la carte
      // est réapparue. Pour la dictée, le clic n'envoie rien : la réponse
      // orale n'envoie rien non plus. Pour l'expression écrite, le clic part
      // avec son marqueur : la réponse orale part avec le même.
      const supportDit = documentPret ? undefined : lireReponseSupportEcrit(propre);

      // « TU PEUX RÉPÉTER LE MOT ? » PENDANT LA DICTÉE VAUT « REDIS LE MOT » —
      // Camara, le 01/11/2026. Envoyée au professeur, la phrase lui faisait
      // redicter TOUTE la dictée depuis le début (message 9237 en local). Le
      // dernier mot est redit par la voix, rien ne part, la dictée continue.
      if (!documentPret && dicteeEnVoixRef.current && demandeRedite(propre)
        && lecteurRef.current?.redireLeMot?.()) {
        viderSaisie();
        return;
      }

      // « Des mots ! » dit devant la carte de la dictée vaut le clic (01/11/2026).
      const typeDit = documentPret || !typeDicteeEnAttenteRef.current
        ? undefined
        : lireReponseTypeDictee(propre);

      // « Lire ! » dit devant la carte des exercices de sons vaut le clic (07/11/2026) : la carte connaît le sujet.
      const exerciceDit = documentPret || !exerciceSonsEnAttenteRef.current
        ? undefined
        : lireReponseChoixExerciceSons(propre, sujetExerciceSonsRef.current);

      if (supportDit && dicteeEnAttenteRef.current) {
        choisirModeDicteeRef.current?.(supportDit === ECRIT_CAHIER ? 'cahier' : 'clavier');
        viderSaisie();
        return;
      }

      // CE QUE L'ÉCRAN SAIT, LE PROFESSEUR DOIT LE SAVOIR AUSSI.
      //
      // Tant que la photo du cahier n'est pas là, il n'a RIEN à corriger — et
      // c'est un fait, pas une consigne : il n'a matériellement pas la copie.
      // Le lui dire au moment du tour vaut mieux que le lui avoir écrit dans
      // sa consigne, où il l'a déjà ignoré quatre fois.
      //
      // Le document en attente referme le cahier : son arrivée EST la copie.
      const enAttenteDeCopie = cahierRef.current && !documentPret;
      if (cahierRef.current && documentPret) setCahierOuvert(false);

      // ET SYMÉTRIQUEMENT, QUAND LA COPIE ARRIVE AU CLAVIER.
      //
      // Relevé le 11/09/2026 : la copie s'affiche entière dans le fil, et le
      // professeur répond « envoie-moi la photo dès que tu peux ». L'élève
      // n'a pas de cahier.
      const copieAuClavier = copieAuClavierRef.current;
      copieAuClavierRef.current = false;

      // ET LE TEXTE D’UNE EXPRESSION ÉCRITE, sous ses deux formes : la
      // feuille du clavier qu’on vient d’envoyer, ou la photo du cahier
      // qu’on attendait. Dans les deux cas c’est LE moment où le professeur
      // doit l’écrire au tableau et le surligner — voir `marquerTexteRendu`.
      const texteAuCahier = ecritCahierRef.current && Boolean(documentPret);
      const texteRendu = texteRenduRef.current || texteAuCahier;
      texteRenduRef.current = false;

      // La photo REND le texte du cahier, exactement comme « Envoyer mon
      // texte » rend celui du clavier : la question est close.
      if (texteAuCahier) setRangEcritRendu(rangEcritRef.current);

      // UN MESSAGE ÉCRIT PANNEAU « TA COPIE » OUVERT (v3, 23/11/2026) : le
      // professeur doit savoir que la dictée est en cours — voir
      // `marquerPendantDicteeAuClavier`.
      const charge = pendantDicteeClavier && !documentPret
        ? marquerPendantDicteeAuClavier(propre)
        : enAttenteDeCopie
        ? marquerCopieAuCahier(propre)
        : copieAuClavier
          ? marquerCopieAuClavier(propre)
          : texteRendu
            ? marquerTexteRendu(propre)
            : supportDit && supportEcritEnAttenteRef.current
              ? marquerSupportEcrit(propre, supportDit)
              : supportDit && supportSonEnAttenteRef.current
                ? marquerSupportSon(propre, supportDit)
                : copieSonEnAttenteRef.current
                  ? (documentPret ? marquerPhotoDesSons(propre) : marquerSonAuCahier(propre))
                  : sonAuClavierRef.current
                    ? marquerSonAuClavier(propre, { auMicro: !saisieTapeeRef.current })
                    : exerciceDit
                      ? marquerChoixExerciceSons(propre, exerciceDit)
                    : typeDit
                      ? marquerTypeDictee(propre, typeDit)
                      // LU AU MICRO PENDANT LA LECTURE (06/11/2026) : la transcription va au professeur, la
                      // bulle dit seulement « Lu à voix haute ». Tapé au clavier, il reste affiché.
                      // SAUF S'IL DEMANDE À CHANGER D'EXERCICE (14/11/2026) : ce n'est pas une lecture, sa bulle l'affiche.
                      : enLectureRef.current && sonJuste === null && !documentPret && !saisieTapeeRef.current
                        && !demandeDeChangement(propre)
                        ? marquerLecture(propre)
                        : propre;

      // Une transcription peut arriver après l'échéance : le micro était encore
      // ouvert quand le temps est tombé. Elle ne part pas.
      if (seanceTermineeRef.current) return;

      // L'élève reprend la parole : le professeur se tait, comme dans la vraie vie.
      lecteurRef.current.arreter();

      // On envoie MÊME si une réponse est en cours de génération. C'est la
      // saga qui s'en charge : le nouveau message annule le précédent, comme
      // un professeur qui abandonne sa phrase pour écouter. Retenir le message
      // le temps que la génération finisse produisait deux réponses à une
      // seule question — la seconde répondant à ce que l'élève venait de dire,
      // la première à plus rien du tout.
      //
      // Le chronomètre part avec : c'est la seule façon pour le professeur de
      // savoir combien il reste. Sans lui, il devine — et il conclut avec
      // trois minutes au compteur.
      // Le départ du maillon le plus lourd : du message envoyé au premier
      // caractère écrit par le modèle.
      chronoRef.current.envoiLe = performance.now();

      // Un aperçu minimal de la pièce déjà envoyée, pour que sa bulle
      // l'affiche tout de suite. `chargerPieceJointe` sait aller la chercher
      // dès maintenant : le dépôt a déjà réussi, c'est ce que dit `documentPret`.
      // La bulle se dessine tout de suite, avec TOUTES les pièces : n'en
      // montrer qu'une ferait croire que les autres ne sont pas parties.
      const piecesJointesApercu = piecesRef.current
        .filter((p) => p.id && !p.enCours)
        .map((p) => ({
          id: p.id,
          estImage: p.fichier?.type !== 'application/pdf',
          consultable: true,
          nomFichier: p.fichier?.name ?? null,
          nombrePages: 0,
        }));

      // LA PIÈCE PART ÉTIQUETÉE quand elle vient de la carte de copie : c'est
      // ce qui dit au professeur — et au serveur — si c'est l'énoncé ou la
      // copie. L'étiquette ne sert qu'une fois.
      const rolePiece = documentPret ? rolePieceRef.current : null;
      if (documentPret) rolePieceRef.current = null;

      // L'ÉNONCÉ SEUL A SON PROPRE MARQUEUR : il dit au professeur qu'il n'y a
      // pas de copie à attendre, et qu'il doit demander SUR QUEL EXERCICE
      // l'enfant bloque avant d'expliquer. L'étiquette ne sert qu'une fois.
      const enonceSeul = documentPret && enonceEnAttenteRef.current;
      if (documentPret) enonceEnAttenteRef.current = false;

      const aEnvoyer = rolePiece
        ? marquerPieceControle(charge, rolePiece.role, rolePiece.controleId)
        : enonceSeul
          ? marquerEnonce(charge)
          : charge;

      // DIT AU MICRO (29/11/2026) : la réponse vient de la reconnaissance vocale. En cours de langue, le serveur
      // dit alors au professeur de juger le SON (« se » transcrit « C »), jamais pour un texte tapé — où
      // l'orthographe compte (« yama » tapé pour « llama » reste faux). Envoyé AUSSI avec un son déjà jugé ou un
      // document (contrôle d'Omar, espagnol v2) : sinon le serveur prenait la transcription pour un texte tapé et
      // comptait faux un mot juste mal transcrit. Le serveur garde, lui, le fait « juge le son » hors de ces deux cas.
      const ditAuMicro = auMicro;

      dispatch(envoyerMessage(
        conversation.id, aEnvoyer, restantRef.current, documentsPrets, piecesJointesApercu,
        vitesseEcouteRef.current, sonJuste, ditAuMicro,
      ));
      viderSaisie();

      // Le document part avec le message : il ne doit pas repartir avec le
      // suivant. L'aperçu local est relâché ici — la conversation affichera
      // désormais celui que le serveur rend.
      if (documentsPrets.length > 0) retirerDocument();
    },
    [dispatch, conversation, retirerDocument],
  );

  /**
   * L'élève montre un endroit du tableau.
   *
   * CE QUI PART EST DU TEXTE, PAS UNE IMAGE.
   * ---------------------------------------
   * La tentation était de capturer le tableau et de l'envoyer au professeur.
   * Ç'aurait été un appel de vision par clic, plusieurs secondes d'attente, et
   * une photo à effacer derrière. Or l'information tient en deux nombres : le
   * professeur sait déjà ce que la planche contient — c'est le relevé de ses
   * légendes, injecté dans sa consigne — il lui manquait seulement OÙ.
   *
   * Le message est écrit entre crochets, comme les marqueurs de séance : ce
   * n'est pas l'élève qui parle, c'est son geste qu'on rapporte.
   *
   * IL EST ENVOYÉ COMME UN TOUR NORMAL, et c'est voulu : montrer, c'est
   * répondre. Le professeur enchaîne, la voix repart, et l'élève n'a rien à
   * taper — ce qui est tout l'intérêt pour un enfant de CE2.
   */
  const montrerSurLeTableau = useCallback(
    ({
      x, y, position, titre, cle, variante, mot,
    }) => {
      const pct = (v) => Math.round(v * 100);
      const figure = titre ? ` « ${titre} »` : '';

      /**
       * LE NOM, QUAND C'EST LE NAVIGATEUR QUI PEUT LE DIRE.
       *
       * Sur un schéma dessiné, les légendes sont des balises `text` avec leur
       * position : le navigateur mesure, il ne devine pas. Le serveur, lui, ne
       * verra jamais ce SVG — la bibliothèque vit dans le front et l'ardoise ne
       * transporte que la clé.
       *
       * La formulation est EXACTEMENT celle que le serveur produit pour les
       * planches importées : le professeur reçoit la même phrase quelle que
       * soit l'origine de la figure, et sa consigne n'a qu'une règle à suivre.
       */
      const nomme = mot
        ? `\n[L'ÉLÈVE A MONTRÉ : ${mot.toUpperCase()}.]`
          + "\n[Réponse CALCULÉE à partir de la position du clic et des étiquettes "
          + 'du schéma. Elle ne se discute pas.]'
          // Même rappel que côté serveur, et pour la même raison : la règle est
          // dans la consigne système, mais l'historique est plein de ses propres
          // remerciements — et c'est ce qu'elle relit.
          + "\n[COMMENCE PAR LE NOM. Pas de « merci », pas de commentaire sur "
          + "l'image. L'élève a cliqué pour apprendre, pas pour être remercié.]"
        : '';

      // LA CLÉ VOYAGE AVEC LE CLIC, ET C'EST ELLE QUI FAIT TOUT MARCHER.
      //
      // Le serveur la lit pour rattacher la planche à ce tour : le professeur
      // reçoit alors l'IMAGE en même temps que la position, et regarde au lieu
      // de calculer. Sans elle il n'avait que des pourcentages, et sur une
      // image qui contient des marges blanches et cinq encarts d'outre-mer,
      // « 52 % de la largeur » ne désigne rien de géographique — d'où le
      // Grand-Est annoncé pour un clic sur l'Île-de-France.
      // COURT, PARCE QUE L'IMAGE PORTE DÉSORMAIS L'INFORMATION.
      //
      // La première version détaillait la position en toutes lettres et en
      // pourcentages — utile tant que le professeur ne voyait rien. Depuis que
      // la cible est dessinée sur la planche jointe, ce préambule ne fait que
      // répéter ce qu'il a sous les yeux, et se paie à chaque tour tant qu'il
      // reste dans la fenêtre d'historique.
      //
      // Reste le strict nécessaire : le geste, la zone en un mot — seul repli
      // quand la figure ne peut pas être jointe — et le jeton technique.
      // LA VARIANTE VOYAGE AVEC LA CLÉ.
      //
      // Sans elle, le serveur joindrait au professeur la planche LÉGENDÉE
      // alors que l'enfant regarde la muette : il verrait les mots que
      // l'enfant cherche, et lui répondrait en lisant au lieu de le faire
      // deviner. La correction, elle, se lit sur la carte de la légendée dans
      // les deux cas — même fond, même cadrage.
      const suffixe = variante === 'muette' ? '/muette' : '';

      envoyerTexte(
        `[L'élève montre un endroit de la figure${figure} : ${position}. `
        + `POINTAGE:${cle}${suffixe}@${pct(x)},${pct(y)}]${nomme}`,
      );
    },
    [envoyerTexte],
  );

  /**
   * Un fragment de plus dans le tour en cours.
   *
   * Chaque fragment repousse l'échéance : tant que l'élève reprend, on
   * continue de recoller. Le délai est recalculé à chaque fois, parce qu'un
   * fragment qui s'achève sur « parce que » change le verdict même si le
   * précédent semblait complet.
   */
  /**
   * Programme l'envoi du tour assemblé dans `delai` millisecondes.
   *
   * Séparé de l'accumulation, et c'est tout le correctif du 10/09/2026 : le
   * compte à rebours partait à l'ARRIVÉE D'UN FRAGMENT DE TEXTE, c'est-à-dire
   * potentiellement pendant que l'élève parlait encore. Sur une explication
   * d'une minute, le fournisseur rend une phrase toutes les dix ou quinze
   * secondes ; chacune armait 150 ms, expirait avant qu'il ait repris son
   * souffle, et partait SEULE — en annulant au passage la réponse en cours
   * sur la précédente (voir `envoyerTexte`). L'élève parlait une minute et
   * voyait arriver une réponse à ses trois derniers mots.
   */
  // LES FILETS DE L'ENVOI AUTOMATIQUE (26/10/2026) — voir `tenter` et `accumuler`.
  const FILET_AMORCE_MS = 4000;
  const FILET_PAROLE_MS = 5000;

  const programmerEnvoi = useCallback(
    (delai) => {
      const encours = assemblageRef.current;
      if (encours.minuteur) clearTimeout(encours.minuteur);

      // AU CP, EN « APPUIE ET PARLE », RIEN NE PART TOUT SEUL (12/11/2026) : la phrase s'assemble dans le champ et
      // attend l'appui sur « J'ai fini » — voir `terminerParole`. Seul un son jugé (syllabe) part de lui-même.
      if (appuiPourParlerRef.current) {
        assemblageRef.current = { ...assemblageRef.current, minuteur: null };
        return;
      }

      const debutAttente = Date.now();

      // LE DÉLAI EXPIRÉ NE SUFFIT PLUS : IL FAUT QUE TOUT SOIT TRANSCRIT.
      //
      // Relevé par Camara le 13/09/2026 : une justification de trente
      // secondes partie en un bout de phrase — « Alors, comme D appartient à
      // AB et E à » —, le reste s'écrivant puis s'effaçant à l'écran. Le délai
      // partait au silence, alors que le dernier morceau dit n'était pas
      // encore revenu de la transcription. On vérifie donc, à l'échéance, que
      // plus rien n'est en route ; sinon on repasse un quart de seconde plus
      // tard. Voir `doitAttendreAvantEnvoi`.
      const tenter = () => {
        // Un morceau revenu de la transcription après la pause attend la reprise.
        if (enPauseRef.current) {
          assemblageRef.current = { ...assemblageRef.current, minuteur: null };
          return;
        }

        const ecoute = ecouteRef.current;

        if (doitAttendreAvantEnvoi({
          parle: ecoute?.parleEnCeMoment?.(),
          transcriptionEnCours: ecoute?.transcriptionEnCours?.(),
          attenteMs: Date.now() - debutAttente,
        })) {
          const minuteur = setTimeout(tenter, 250);
          assemblageRef.current = { ...assemblageRef.current, minuteur };
          return;
        }

        const complet = assemblageRef.current.texte;

        // UNE AMORCE SEULE NE PART PAS — « je », « euh », « je suis » : un tour
        // complet du professeur pour un mot attrapé avant une hésitation. Le
        // texte reste dans le champ, le morceau suivant s'y recollera, et le
        // prochain silence relancera l'envoi. Voir `amorceSeule` dans tourEleve.
        if (amorceSeule(complet) && !assemblageRef.current.amorceRetenue) {
          // UNE SEULE FOIS (26/10/2026) : retenue sans limite, « je pense »
          // restait dans le champ jusqu'à ce que l'enfant clique Envoyer. Elle
          // est reprise dans quatre secondes et part alors telle quelle.
          const minuteur = setTimeout(tenter, FILET_AMORCE_MS);
          assemblageRef.current = { texte: complet, minuteur, amorceRetenue: true };
          return;
        }

        assemblageRef.current = { texte: '', minuteur: null };
        if (complet.trim()) envoyerTexte(complet, { auMicro: true });
      };

      const minuteur = setTimeout(tenter, delai);

      assemblageRef.current = { ...assemblageRef.current, minuteur };
    },
    [envoyerTexte],
  );

  /**
   * Le micro est silencieux et il reste du texte : on programme son départ.
   *
   * Appelé quand le silence de fin de tour est constaté — la seule mesure
   * fiable de « il a fini », puisqu'elle vient du niveau sonore et non d'une
   * devinette sur la ponctuation.
   */
  const armerEnvoi = useCallback(() => {
    const { texte } = assemblageRef.current;
    if (!texte.trim()) return;

    const attente = delaiAssemblage({
      demandeProf: demandeProfRef.current, fragment: '', accumule: texte, classe: classeRef.current,
    });

    chronoRef.current.assemblageMs = attente;
    programmerEnvoi(attente);
  }, [programmerEnvoi]);
  armerEnvoiRef.current = armerEnvoi;

  /**
   * EN MATHS, CE QUI EST DIT S'ÉCRIT EN SYMBOLES — Camara, le 26/09/2026, sur
   * la remontée d'un parent : « x est égal moins cinq » arrivait en toutes
   * lettres, alors que le professeur attend « x = -5 ». Voir `mathsOrales.js`.
   *
   * SUR LA PHRASE ASSEMBLÉE, PAS SUR CHAQUE MORCEAU : « x est égal » et « moins
   * cinq » arrivent parfois en deux fragments. La réécriture peut se refaire
   * sans rien changer à ce qui l'est déjà.
   *
   * PAR UNE RÉFÉRENCE : les rappels du micro sont créés une fois pour la
   * séance, et doivent lire la matière du moment.
   */
  const mathsRef = useRef(false);
  mathsRef.current = estMatiereMaths(conversation?.matiereCode);
  const enMaths = useCallback((texte) => (mathsRef.current ? ecrireEnMaths(texte) : texte), []);

  const accumuler = useCallback(
    (fragment) => {
      // LE DERNIER VERROU, ET LE PLUS IMPORTANT DES TROIS.
      //
      // Les deux autres protègent l'affichage ; celui-ci protège l'ENVOI. Sans
      // lui, la voix continuait d'assembler en silence et finissait par
      // expédier au professeur une phrase que l'élève n'avait pas dite — en
      // vidant au passage le champ qu'il était en train de remplir.
      if (saisieTapeeRef.current) return;

      derniereParoleRef.current = Date.now();

      const encours = assemblageRef.current;

      // LA MÊME PHRASE, RENDUE UNE SECONDE FOIS PAR LE MICRO : elle n'entre
      // pas. Ni dans le champ, ni dans l'envoi — voir `redite.js`. Le
      // minuteur n'est pas touché : ce qui attend part comme prévu.
      if (estUneRedite(fragment, {
        assemble: encours.texte,
        dernierEnvoi: dernierEnvoiRef.current,
        demandeProf: demandeProfRef.current,
      })) {
        // Le provisoire déjà affiché s'efface : sinon il restait dans le champ,
        // sans minuteur, et l'enfant le croyait en attente d'envoi (26/10/2026).
        setSaisie(encours.texte);
        return;
      }

      if (encours.minuteur) clearTimeout(encours.minuteur);

      const texte = enMaths(encours.texte ? `${encours.texte} ${fragment.trim()}` : fragment.trim());
      assemblageRef.current = { texte, minuteur: null };
      setSaisie(texte);

      // TANT QUE LE MICRO L'ENTEND, RIEN NE PART — MÊME PAS DANS DEUX SECONDES.
      //
      // Un fragment qui arrive pendant qu'il parle ne dit rien de la fin de son
      // tour : il dit seulement que le fournisseur a fini de transcrire ce
      // qu'il a déjà dit. C'est le silence du micro qui clôt un tour, et lui
      // seul — voir `armerEnvoi`, appelé depuis `onSilence`.
      if (ecouteRef.current?.parleEnCeMoment?.()) {
        // AVEC UN FILET (26/10/2026). Le silence devait relancer l'envoi — mais
        // il ne vient pas toujours : un bruit de fond au-dessus du seuil, ou le
        // micro rendu sourd entre-temps, et la phrase restait dans le champ.
        // Dans quelques secondes sans nouvelle parole, elle part quand même ;
        // une reprise de parole annule ce filet comme les autres (onReprise).
        programmerEnvoi(FILET_PAROLE_MS);
        return;
      }

      const attente = delaiAssemblage({
        demandeProf: demandeProfRef.current, fragment, accumule: texte, classe: classeRef.current,
      });

      chronoRef.current.assemblageMs = attente;
      programmerEnvoi(attente);
    },
    [programmerEnvoi, enMaths],
  );

  // Quitter la page en plein assemblage laisserait un compte à rebours courir
  // sur un composant démonté.
  useEffect(() => () => {
    if (assemblageRef.current.minuteur) clearTimeout(assemblageRef.current.minuteur);
  }, []);

  /**
   * Un document choisi : on l'affiche tout de suite, on l'envoie derrière.
   *
   * L'aperçu local est posé AVANT que le fichier ne parte : l'élève voit sa
   * photo apparaître à l'instant où il la choisit, et l'envoi se fait pendant
   * qu'il écrit sa phrase. Attendre la réponse du serveur pour afficher quoi
   * que ce soit donnerait plusieurs secondes d'écran mort sur un réseau lent.
   */
  const deposer = useCallback(
    async (fichier) => {
      if (!conversation || !fichier) return;

      const cle = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      // LE PLAFOND SE VOIT DANS LA LISTE, comme un fichier refusé : c'est là
      // que l'élève regarde. Il retire la bande d'une croix et continue.
      if (piecesRef.current.filter((p) => !p.erreur).length >= PIECES_MAX) {
        setPiecesEnAttente((actuelles) => [
          ...actuelles,
          { cle, erreur: `Au plus ${PIECES_MAX} documents par message. Retires-en un pour en ajouter.` },
        ]);
        return;
      }

      // L'aperçu est posé à partir du fichier D'ORIGINE, avant la réduction :
      // il doit apparaître à l'instant du choix. La réduction, elle, prend
      // quelques centaines de millisecondes sur une photo de douze mégapixels.
      const apercu = fichier.type.startsWith('image/') ? URL.createObjectURL(fichier) : null;

      const poser = (changement) => setPiecesEnAttente((actuelles) =>
        actuelles.map((p) => (p.cle === cle ? { ...p, ...changement } : p)));

      setPiecesEnAttente((actuelles) => [
        ...actuelles, { cle, fichier, apercu, enCours: true, id: null },
      ]);

      try {
        const aEnvoyer = await reduire(fichier);

        // Le plafond est vérifié APRÈS la réduction : une photo de huit
        // mégaoctets prise en pleine définition passe très bien une fois
        // ramenée à la taille utile. La refuser d'entrée aurait bloqué le cas
        // le plus courant — un téléphone récent tenu à bout de bras.
        if (aEnvoyer.size > TAILLE_MAX) {
          if (apercu) URL.revokeObjectURL(apercu);
          poser({
            fichier: null, apercu: null, enCours: false,
            erreur: 'Ce fichier est trop lourd. Essaie une photo un peu moins grande.',
          });
          return;
        }

        const { data } = await deposerPieceJointe(conversation.id, aEnvoyer);
        poser({ enCours: false, id: data.id });
      } catch (erreur) {
        if (apercu) URL.revokeObjectURL(apercu);

        // Le motif vient du serveur et il est écrit pour l'élève — « ce PDF
        // fait 40 pages » — donc on l'affiche tel quel. Un message générique
        // ne lui dirait pas quoi faire.
        poser({
          fichier: null, apercu: null, enCours: false,
          erreur:
            erreur?.response?.data?.message
            ?? "Je n'ai pas réussi à recevoir ce fichier. Tu peux réessayer ?",
        });
      }
    },
    [conversation],
  );

  /**
   * L'élève a dit « Photo » : on capture, on dépose, et on envoie le tour
   * tout seul dès que la photo est montée — voir l'effet plus bas.
   *
   * Rien à faire si la caméra n'est pas allumée : `capturer()` répond alors
   * `null`, et un enfant qui aurait dit « photo » sans avoir ouvert la
   * caméra ne voit rien partir de travers, juste rien se passer.
   */
  const prendrePhoto = useCallback(async () => {
    const fichier = await cameraRef.current?.capturer();
    if (!fichier) return;

    // « PHOTOGRAPHIER MA COPIE » — Camara, le 26/09/2026 : la photo rejoint
    // la file de la copie, comme un fichier importé depuis la carte, et la
    // caméra se referme. Elle partira avec l'autre feuille.
    // SEULEMENT TANT QUE LA COPIE ATTEND ENCORE : une caméra ouverte depuis la
    // carte puis refermée sans photo ne doit pas détourner la photo suivante,
    // prise pour tout autre chose.
    const pourLaCopie = photoCopieRef.current;
    photoCopieRef.current = null;
    if (pourLaCopie && etatCopie && !etatCopie.complet) {
      cameraRef.current?.fermer();
      envoyerPieceCopieRef.current?.(pourLaCopie.role, fichier);
      return;
    }

    autoEnvoiPhotoRef.current = true;
    deposer(fichier);
  }, [deposer, etatCopie]);

  // LE TOUR PART DÈS QUE LA PHOTO EST MONTÉE, SANS CLIC.
  //
  // `deposer` met à jour `piecesEnAttente` en deux temps — l'aperçu tout de
  // suite, l'identifiant une fois l'envoi terminé — et c'est ce SECOND
  // instant qu'on attend ici plutôt que d'enchaîner à la suite de
  // `prendrePhoto` : lire `piecesRef.current` juste après l'avoir déposée
  // risquerait de retomber sur le rendu d'avant, avant que React n'ait posé
  // le nouvel état. Réagir au changement d'état lui-même ne peut pas se
  // tromper de rendu.
  useEffect(() => {
    if (!autoEnvoiPhotoRef.current) return;

    if (piecesEnAttente.some((p) => p.erreur)) {
      autoEnvoiPhotoRef.current = false;
      rolePieceRef.current = null;
      return;
    }

    // TOUTES déposées, aucune en cours : c'est le moment. Une seule qui monte
    // encore, et le professeur recevrait un message incomplet.
    const pretes = piecesEnAttente.filter((p) => !p.erreur);
    if (pretes.length > 0 && pretes.every((p) => p.id && !p.enCours)) {
      autoEnvoiPhotoRef.current = false;

      // La carte de copie coche elle-même ce qui est arrivé : la pastille
      // « la photo est envoyée » ferait doublon — et mentirait pour un PDF.
      const depuisCarteCopie = Boolean(rolePieceRef.current) || enonceEnAttenteRef.current;

      envoyerTexte('');
      if (!depuisCarteCopie) setConfirmationPhoto(true);

      // LA CAMÉRA SE FERME TOUTE SEULE, ELLE AUSSI.
      //
      // La photo est partie : l'aperçu qui restait ouvert par-dessus la
      // conversation n'a plus rien à montrer, et il cachait le message du
      // professeur pendant qu'il répondait. L'élève qui veut reprendre une
      // photo peut toujours rallumer la caméra d'un clic.
      cameraRef.current?.fermer();
    }
  }, [piecesEnAttente, envoyerTexte]);

  // La confirmation se referme TOUTE SEULE : l'élève vient de parler et de
  // capturer sans toucher l'écran, lui demander un clic de plus pour fermer
  // une pastille casserait exactement le geste qu'on vient de lui épargner.
  useEffect(() => {
    if (!confirmationPhoto) return undefined;
    const minuteur = setTimeout(() => setConfirmationPhoto(false), 2600);
    return () => clearTimeout(minuteur);
  }, [confirmationPhoto]);

  // COLLER UNE CAPTURE. C'est le geste le plus naturel sur ordinateur, et il
  // ne coûte qu'un écouteur : l'élève fait une capture de son exercice à
  // l'écran et la colle directement dans le champ.
  const auCollage = useCallback(
    (evenement) => {
      const fichier = Array.from(evenement.clipboardData?.items ?? [])
        .find((element) => element.kind === 'file')
        ?.getAsFile();

      if (fichier) {
        evenement.preventDefault();
        deposer(fichier);
      }
    },
    [deposer],
  );

  const auDepot = useCallback(
    (evenement) => {
      evenement.preventDefault();
      const fichier = evenement.dataTransfer?.files?.[0];
      if (fichier) deposer(fichier);
    },
    [deposer],
  );

  /**
   * LA CARTE DE COPIE : répondre à la question, envoyer une pièce, scanner.
   *
   * Tout passe par les chemins existants — `envoyerTexte` pour la réponse,
   * `deposer` puis l'envoi automatique pour la pièce, la caméra de séance
   * pour le scan sur ordinateur. Aucun second chemin d'envoi.
   */
  /**
   * OUI / NON : ENREGISTRÉ EN SILENCE, SANS TOUR DE CONVERSATION.
   *
   * Relevé par Camara le 13/09/2026 : le clic partait comme un message, et le
   * professeur y répondait « J'ai bien reçu, envoie-moi le second dès que tu
   * peux » — alors que rien n'avait été envoyé. Un clic sur un bouton ne
   * demande aucune réponse : sans message, la phrase ne peut plus exister. Le
   * professeur apprend le choix avec la première pièce, par le rappel que le
   * serveur joint à chaque tour.
   *
   * La carte avance tout de suite ; si l'enregistrement échoue, elle revient à
   * la question et le dit.
   */
  /**
   * L'élève choisit son support, et le fait part avec son message.
   *
   * UN TOUR NORMAL, comme le clic sur le tableau : le professeur enchaîne
   * tout de suite — il affiche le sujet, ou il pose sa première question.
   * Un choix enregistré à part aurait laissé l'élève devant une carte
   * refermée, sans rien qui se passe.
   */
  const choisirSupport = useCallback(
    (choix) => envoyerTexte(marquerSupport('', choix)),
    [envoyerTexte],
  );

  // « Oui, retirer » / « Non, la garder » (#67 v7) : toute la logique du clic est dans `useRetraitNotion`.
  const retrait = useRetraitNotion(messages, eleveId, envoyerTexte);

  /**
   * « Je t'aide à te corriger » / « Je corrige et t'explique » — Camara, le
   * 26/09/2026. Un tour normal, pour la même raison que le support : le
   * professeur attendait ce choix pour commencer, il enchaîne tout de suite.
   * Le serveur l'enregistre avant sa réponse et le lui rappelle ensuite à
   * chaque tour.
   */
  const choisirStyleCorrection = useCallback(
    (style) => {
      if (!etatCopie) return;
      envoyerTexte(marquerStyleCorrection(style, etatCopie.controleId));
    },
    [envoyerTexte, etatCopie],
  );

  /**
   * Le support du TEXTE à rédiger — cahier ou clavier.
   *
   * POSÉE ICI ET NON PRÈS DE SON `useMemo`, et ce n'est pas du rangement :
   * une dépendance de `useCallback` est évaluée AU RENDU. Déclarée avant
   * `envoyerTexte`, elle lève « Cannot access before initialization » et
   * l’écran reste blanc. Le lint l’a vu ; l’essai en séance l’aurait vu
   * aussi, plus tard et plus mal.
   */
  const choisirSupportEcrit = useCallback(
    (choix) => envoyerTexte(marquerSupportEcrit('', choix)),
    [envoyerTexte],
  );

  const choisirSupportSon = useCallback(
    (choix) => envoyerTexte(marquerSupportSon('', choix)),
    [envoyerTexte],
  );

  // QUEL EXERCICE DE SONS (07/11/2026) : le clic part comme une phrase d'enfant — voir choixExerciceSons.js.
  const choisirExerciceSons = useCallback(
    (code) => envoyerTexte(phraseDuChoix(code)),
    [envoyerTexte],
  );

  const choisirTypeDictee = useCallback(
    (type) => envoyerTexte(marquerTypeDictee('', type)),
    [envoyerTexte],
  );

  const choisirCopie = useCallback(
    async (separee) => {
      if (!etatCopie || !conversation) return;

      const { cle, controleId } = etatCopie;
      setChoixCopie((actuel) => ({ ...actuel, [cle]: separee }));

      try {
        await poserChoixCopie(conversation.id, controleId, separee);
      } catch {
        setChoixCopie((actuel) => {
          const suite = { ...actuel };
          delete suite[cle];
          return suite;
        });
        setErreurMicro('Ta réponse n’a pas pu être enregistrée. Tu peux réessayer ?');
      }
    },
    [etatCopie, conversation],
  );

  // APRÈS UN RECHARGEMENT, LE CHOIX SE RELIT SUR LE SERVEUR : sans ça, la
  // carte reposerait une question à laquelle l'élève a déjà répondu. Une
  // seule lecture par DEMANDE — le serveur remet le choix à zéro à chaque
  // nouvelle demande, il répond donc « pas encore choisi » pour une demande
  // neuve, et la question passe.
  const choixLusRef = useRef(new Set());
  const demandeSansChoix = etatCopie && etatCopie.separee === null ? etatCopie : null;
  const cleSansChoix = demandeSansChoix?.cle ?? null;
  const controleSansChoix = demandeSansChoix?.controleId ?? null;

  useEffect(() => {
    if (!conversation?.id || cleSansChoix === null) return;
    if (choixLusRef.current.has(cleSansChoix)) return;

    choixLusRef.current.add(cleSansChoix);

    getChoixCopie(conversation.id, controleSansChoix)
      .then(({ data }) => {
        if (typeof data?.separee === 'boolean') {
          setChoixCopie((actuel) => ({ ...actuel, [cleSansChoix]: data.separee }));
        }
      })
      .catch(() => { /* la question reste posée, rien de cassé */ });
  }, [conversation?.id, cleSansChoix, controleSansChoix]);

  /** Une pièce de la copie rejoint la file de SA demande. */
  const mettreEnFileCopie = useCallback((cle, role, piece) => {
    setFileCopie((f) => ({
      ...(f.cle === cle ? f : { cle, enonce: null, copie: null }),
      [role]: piece,
      envoi: false,
      erreur: null,
    }));
  }, []);

  const envoyerPieceCopie = useCallback(
    async (role, fichier) => {
      if (!etatCopie || !fichier || !conversation) return;

      const { cle } = etatCopie;
      setFileCopie((f) => ({
        ...(f.cle === cle ? f : { cle, enonce: null, copie: null }), envoi: true, erreur: null,
      }));

      try {
        // Réduite ici, comme toute photo de séance : c'est le téléphone de
        // l'élève qui est lent, pas le serveur.
        const aEnvoyer = await reduire(fichier).catch(() => fichier);
        const { data } = await deposerPieceJointe(conversation.id, aEnvoyer);

        mettreEnFileCopie(cle, role, {
          id: data.id,
          nomFichier: fichier.name,
          estImage: fichier.type !== 'application/pdf',
        });
      } catch (e) {
        setFileCopie((f) => ({
          ...f,
          envoi: false,
          erreur: e?.response?.data?.message ?? 'Ce document n’a pas pu être importé. Tu peux réessayer ?',
        }));
      }
    },
    [etatCopie, conversation, mettreEnFileCopie],
  );

  envoyerPieceCopieRef.current = envoyerPieceCopie;

  /** « Photographier l'énoncé / ma copie » : la caméra de l'ordinateur s'ouvre pour CETTE feuille. */
  const photographierPieceCopie = useCallback((role) => {
    if (!etatCopie) return;
    photoCopieRef.current = { role };
    cameraRef.current?.ouvrir();
  }, [etatCopie]);

  const retirerPieceCopie = useCallback((role) => {
    setFileCopie((f) => ({ ...f, [role]: null, erreur: null }));
  }, []);

  // TOUT EST LÀ : L'ÉNONCÉ ET LA COPIE PARTENT ENSEMBLE, dans un seul message,
  // marqueurs et documents dans le même ordre. Seulement ce qui manque encore
  // au professeur : une pièce déjà reçue ne repart pas. Et jamais pendant
  // qu'il parle — l'envoi attend la fin de sa phrase.
  useEffect(() => {
    if (!etatCopie || etatCopie.separee === null || etatCopie.complet) return;
    if (streaming || seanceTerminee || !conversation) return;
    if (fileCopie.cle !== etatCopie.cle || fileCopie.envoi) return;

    const besoinEnonce = etatCopie.separee && !etatCopie.enonceRecu;
    const besoinCopie = !etatCopie.copieRecue;

    if ((besoinEnonce && !fileCopie.enonce) || (besoinCopie && !fileCopie.copie)) return;

    const pieces = [
      ...(besoinEnonce ? [['enonce', fileCopie.enonce]] : []),
      ...(besoinCopie ? [['copie', fileCopie.copie]] : []),
    ];

    if (pieces.length === 0) return;

    setFileCopie({
      cle: fileCopie.cle, enonce: null, copie: null, envoi: false, erreur: null,
    });

    dispatch(envoyerMessage(
      conversation.id,
      marquerPiecesControle('', pieces.map(([role]) => role), etatCopie.controleId),
      restantRef.current,
      pieces.map(([, piece]) => piece.id),
      pieces.map(([, piece]) => ({
        id: piece.id,
        estImage: piece.estImage,
        consultable: true,
        nomFichier: piece.nomFichier,
        nombrePages: 0,
      })),
      vitesseEcouteRef.current,
    ));
  }, [etatCopie, fileCopie, streaming, seanceTerminee, conversation, dispatch]);

  /**
   * LA PHOTO ENVOYÉE PAR LE TÉLÉPHONE EST ARRIVÉE.
   *
   * Elle est déjà sur le serveur : on n'a rien à téléverser, seulement à la
   * remettre en attente comme si l'élève venait de la déposer — et le même
   * envoi automatique que la photo dite à la voix la fait partir au
   * professeur. Aucun second chemin d'envoi.
   */
  const recevoirScan = useCallback((piece) => {
    if (!piece?.id) return;

    // LA COPIE SCANNÉE REJOINT LA FILE DE LA COPIE, comme un fichier importé
    // depuis la carte : elle partira avec l'énoncé. UNE page — la première.
    const pourLaCopie = rolePieceRef.current;
    if (pourLaCopie && etatCopie?.controleId === pourLaCopie.controleId) {
      setFileCopie((f) => (f.cle === etatCopie.cle && f[pourLaCopie.role]
        ? f
        : {
          ...(f.cle === etatCopie.cle ? f : { cle: etatCopie.cle, enonce: null, copie: null }),
          [pourLaCopie.role]: {
            id: piece.id,
            nomFichier: piece.nomFichier ?? 'photo.jpg',
            estImage: (piece.typeMime ?? 'image/jpeg') !== 'application/pdf',
          },
          envoi: false,
          erreur: null,
        }));
      return;
    }

    // ELLE REJOINT LA LISTE, ET N'ENVOIE RIEN. Le téléphone peut en avoir
    // plusieurs à donner ; c'est son « terminé » (`terminerScan`) qui fait
    // partir le tout — Camara, le 16/09/2026.
    setPiecesEnAttente((actuelles) => (actuelles.some((p) => p.id === piece.id)
      ? actuelles
      : [...actuelles, {
        cle: `scan-${piece.id}`,
        fichier: {
          name: piece.nomFichier ?? 'photo.jpg',
          type: piece.typeMime ?? 'image/jpeg',
          size: piece.taille ?? 0,
        },
        apercu: null,
        enCours: false,
        id: piece.id,
      }]));
  }, [etatCopie]);

  /**
   * LE TÉLÉPHONE A APPUYÉ SUR « ENVOYER » : tout ce qu'il a donné part au
   * professeur d'un coup, par le même envoi automatique que la photo dite à
   * la voix. La copie de liste force l'effet à repasser, même si la dernière
   * photo était déjà arrivée avant le signal.
   */
  const terminerScan = useCallback(() => {
    // La copie scannée attend dans sa file : c'est elle qui l'enverra, avec
    // l'énoncé.
    if (rolePieceRef.current) {
      rolePieceRef.current = null;
      return;
    }

    autoEnvoiPhotoRef.current = true;
    setPiecesEnAttente((actuelles) => [...actuelles]);
  }, []);

  /**
   * L'ÉNONCÉ CHOISI DANS LES FICHIERS, ou photographié par l'appareil natif
   * du téléphone : le fichier part tout seul, l'enfant a déjà fait son geste.
   */
  const envoyerEnonce = useCallback(
    (fichier) => {
      if (!fichier) return;

      enonceEnAttenteRef.current = true;
      autoEnvoiPhotoRef.current = true;
      deposer(fichier);
    },
    [deposer],
  );

  /**
   * L'ENFANT A RÉPONDU À « QU'EST-CE QUE TU VEUX M'ENVOYER ? »
   *
   * « Juste l'énoncé » reste ici : l'écran enchaîne sur les trois boutons,
   * sans déranger le professeur.
   *
   * « La copie et l'énoncé » doit, lui, lui parvenir — c'est le professeur,
   * et lui seul, qui ouvre le workflow de la copie avec [COPIE_CONTROLE]. Le
   * clic part donc comme une phrase d'élève, avec le fait qui garantit la
   * balise. Voir `marquerAvecCopie`.
   */
  const choisirEnonce = useCallback(
    (avecCopie) => {
      if (!etatEnonceSeul) return;

      // `null` = « ce n'est pas ce que je voulais » : on repose la question.
      // Gratuit, puisque ce choix-là n'a jamais quitté le navigateur.
      if (avecCopie === null) {
        setChoixEnonce((actuels) => ({ ...actuels, [etatEnonceSeul.cle]: null }));
        return;
      }

      if (!avecCopie) {
        setChoixEnonce((actuels) => ({ ...actuels, [etatEnonceSeul.cle]: 'seul' }));
        return;
      }

      envoyerTexte(marquerAvecCopie(etatEnonceSeul.controleId));
    },
    [etatEnonceSeul, envoyerTexte],
  );

  /**
   * IL S'EST TROMPÉ ET VEUT REVENIR DEPUIS LA FENÊTRE DE LA COPIE.
   *
   * Celui-ci coûte un tour, et c'est inévitable : le professeur a déjà ouvert
   * la fenêtre de la copie, et lui seul peut la refermer. Proposé uniquement
   * quand l'enfant est arrivé là par un choix — jamais dans un bilan
   * ordinaire, où il n'y a rien sur quoi revenir.
   */
  const venuDuChoixEnonce = useMemo(() => choixAvecCopieActif(messages), [messages]);

  const revenirAuChoix = useCallback(() => {
    envoyerTexte(marquerRetourChoix());
  }, [envoyerTexte]);

  /** Sur ordinateur, « Scanner l'énoncé » passe par le QR code du téléphone. */
  const scannerEnonce = useCallback(() => {
    enonceEnAttenteRef.current = true;
    setScanOuvert(true);
  }, []);

  /**
   * « PRENDRE EN PHOTO » ouvre la caméra de la séance — celle qui sert déjà à
   * montrer un cahier. L'étiquette est posée maintenant et consommée par
   * l'envoi : la photo prise partira avec le marqueur de l'énoncé, quel que
   * soit le chemin qu'elle emprunte ensuite (clic ou « photo » dit à la voix).
   */
  const photographierEnonce = useCallback(() => {
    enonceEnAttenteRef.current = true;
    cameraRef.current?.ouvrir();
  }, []);

  // « SCANNER MA COPIE » SUR ORDINATEUR = LE QR CODE DU TÉLÉPHONE. La photo
  // qui arrive part étiquetée « copie » : `recevoirScan` la remet en attente,
  // et `envoyerTexte` consomme l'étiquette posée ici.
  const scannerCopie = useCallback((role = 'copie') => {
    if (!etatCopie) return;

    rolePieceRef.current = { role, controleId: etatCopie.controleId };
    setScanOuvert(true);
  }, [etatCopie]);

  /**
   * UN TÉLÉPHONE SCANNE AVEC SON APPAREIL PHOTO NATIF — `capture` sur le
   * sélecteur de fichier l'ouvre directement. Sur ordinateur, `capture` est
   * ignoré : on passe alors par la caméra de la séance, si elle existe.
   */
  const scannerNatif = useMemo(
    () => typeof window !== 'undefined'
      && Boolean(window.matchMedia?.('(pointer: coarse)')?.matches),
    [],
  );

  const soumettre = (evenement) => {
    evenement.preventDefault();

    // Envoyé depuis le champ (Entrée) ou le bouton juste à côté : il écrivait.
    const actif = document.activeElement;
    if (actif && (actif === champSaisieRef.current || actif.type === 'submit')) {
      rendreLeCurseurRef.current = true;
    }

    // LE BOUTON « ENVOYER » FAIT LA MÊME CHOSE QU'ENTRÉE quand la feuille est
    // ouverte : il ajoute la ligne, il n'envoie rien.
    //
    // SANS ÇA, LE MÊME GESTE AURAIT DEUX SENS. L'élève qui tape sa phrase puis
    // clique sur le bouton — le geste le plus naturel de tout l'écran — aurait
    // envoyé sa première phrase au professeur, qui aurait répondu au milieu de
    // sa rédaction. C'est exactement ce que la feuille existe pour empêcher.
    if (copieEcrite) {
      const ligne = saisie.trim();
      if (!ligne) return;

      setCopieEcrite((lignes) => [...(lignes ?? []), ligne]);
      viderSaisie();
      return;
    }

    // Ce que le micro a encore en route décrit une parole déjà envoyée : il
    // ne doit pas la renvoyer en second message (26/10/2026).
    ecouteRef.current?.oublierLeTourEnCours?.();
    // Le champ rempli par le micro et jamais touché au clavier : c'est une réponse dite (29/11/2026).
    envoyerTexte(saisie, { auMicro: !saisieTapeeRef.current });
  };

  const auClavier = (evenement) => {
    if (evenement.key !== 'Enter' || evenement.shiftKey) return;

    evenement.preventDefault();

    // EN DICTÉE AU CLAVIER, ENTRÉE VALIDE UNE PHRASE — ELLE N'ENVOIE RIEN.
    //
    // C'est le geste d'un élève qui passe à la ligne suivante, pas celui d'un
    // élève qui pose une question. Envoyer ferait répondre le professeur au
    // milieu de la dictée.
    if (copieDictee) {
      const ligne = saisie.trim();
      if (!ligne) return;

      // SAUF SI CE N'EST PAS UNE LIGNE DE COPIE — Adam, le 22/11/2026 (#58,
      // commentaire 34) : « Je voudrais écouter une petite histoire… »,
      // tapé panneau ouvert, est parti avec la copie et a été archivé comme
      // copie de dictée. Une phrase qui ne reprend presque rien de ce qui a
      // été dicté est un message : elle part au professeur, la copie reste
      // telle quelle. Voir `ligneDeCopie.js`.
      if (estUnMessagePourLeProfesseur(ligne, texteDicteEnCours(), conversation?.profPrenom)) {
        ecouteRef.current?.oublierLeTourEnCours?.();
        rendreLeCurseurRef.current = true;
        envoyerTexte(saisie, { pendantDicteeClavier: true });
        return;
      }

      setCopieDictee((lignes) => [...(lignes ?? []), ligne]);
      viderSaisie();

      // LA VOIX EST PRÉVENUE PAR L'EFFET DE LA COPIE (01/11/2026) — voir
      // `noterCopie` : la ligne validée n'écourte la pause que si l'élève a
      // rattrapé la voix. L'appeler ici sans condition faisait partir le mot
      // suivant quand il validait celui d'AVANT, et les mots de retard
      // s'accumulaient sans qu'il puisse les rattraper.

      return;
    }

    // MÊME GESTE POUR UN TEXTE À RÉDIGER, sans la pause : il n’y a rien à
    // dicter ici, donc rien à interrompre. Entrée passe à la ligne suivante,
    // elle n’envoie pas — sinon le professeur répondrait entre chaque phrase
    // de sa rédaction.
    if (copieEcrite) {
      const ligne = saisie.trim();
      if (!ligne) return;

      setCopieEcrite((lignes) => [...(lignes ?? []), ligne]);
      viderSaisie();
      return;
    }

    // Ce que le micro a encore en route décrit une parole déjà envoyée : il
    // ne doit pas la renvoyer en second message (26/10/2026).
    ecouteRef.current?.oublierLeTourEnCours?.();
    // Entrée au clavier : le curseur reviendra dans le champ (voir `champSaisieRef`).
    rendreLeCurseurRef.current = true;
    envoyerTexte(saisie, { auMicro: !saisieTapeeRef.current });
  };

  /**
   * L'élève envoie son texte : tout part en un seul message.
   *
   * La dernière ligne est prise même sans Entrée — personne n'y pense avant
   * de cliquer sur le bouton. Même règle que « Rendre ma copie ».
   */
  const rendreMonTexte = () => {
    const lignes = (copieEcrite ?? []).map((l) => l.trim()).filter(Boolean);
    const derniere = saisie.trim();
    if (derniere) lignes.push(derniere);

    // LE RANG EST NOTÉ AVANT L’ENVOI : sans lui, l’effet d’ouverture
    // rouvrirait le panneau au tour suivant, vide, sur un texte déjà parti.
    setRangEcritRendu(rangEcrit);
    setCopieEcrite(null);
    viderSaisie();

    // Le fait part avec CE message-là, et lui seul : `envoyerTexte` lit le
    // drapeau et le remet à zéro dans le même tour.
    texteRenduRef.current = true;

    if (lignes.length > 0) envoyerTexte(lignes.join("\n"));
  };

  /**
   * L'élève rend sa copie : tout part en un seul message.
   *
   * La dernière phrase est prise même si elle n'a pas été validée par Entrée —
   * personne ne pense à appuyer sur Entrée avant de cliquer sur « Rendre ».
   */
  const rendreLaCopie = () => {
    // Les lignes ouvertes puis laissées vides ne sont pas de la copie. Ce qui
    // reste dans le champ n'est pris que s'il RESSEMBLE à la copie — même
    // règle qu'Entrée (22/11/2026) : une phrase pour le professeur ne part
    // jamais avec le marqueur de copie rendue. Voir `partagerLeRendu`.
    const { copie: lignes, message } = partagerLeRendu(copieDictee, saisie, texteDicteEnCours(), conversation?.profPrenom);

    if (message && lignes.length === 0) {
      // Rien d'écrit pour la copie : c'est un message, la copie reste ouverte.
      ecouteRef.current?.oublierLeTourEnCours?.();
      envoyerTexte(message, { pendantDicteeClavier: true });
      return;
    }

    copieAuClavierRef.current = lignes.length > 0;

    setCopieDictee(null);
    viderSaisie();

    if (lignes.length > 0) envoyerTexte(lignes.join('\n'));

    // La phrase pour le professeur reste dans le champ (l'envoi l'a vidé) :
    // il l'enverra ensuite. L'envoyer dans le même geste annulerait la
    // correction de la copie qui vient de partir.
    if (message) taper(message);
  };

  /**
   * Ce qui a été dicté depuis le début de la dictée en cours — déjà versé au
   * fil, ou encore dans le flux. Vide si l'écran ne le connaît pas.
   */
  const texteDicteEnCours = () => [
    texteDicteDepuis(messages.slice(debutDicteeRef.current)),
    texteDicteDepuis([{ role: 'assistant', contenu: reponseEnCours ?? '' }]),
  ].filter(Boolean).join(' ');

  // ------------------------------------------------------------- micro
  /**
   * Signale un incident : le professeur le dit à voix haute, et le détail
   * technique s'affiche pour l'adulte qui regarde l'écran.
   */
  const signaler = useCallback(
    (aDire, aEcrire) => {
      setErreurMicro(aEcrire);
      if (!muet) lecteurRef.current.dire(aDire);
    },
    [muet],
  );

  /**
   * L'élève vient de prendre la parole alors que le professeur parlait.
   *
   * Dans un vrai cours on coupe son professeur : on dit « attends », « non
   * mais », « j'ai pas compris », et le professeur s'arrête net. Attendre la
   * fin de sa phrase pour pouvoir placer un mot n'a rien d'une conversation.
   */
  const couperLaParole = useCallback(() => {
    if (!lecteurRef.current.estOccupe()) return;

    // Une coupure laisse une trace : sans elle, un professeur interrompu par
    // un bruit et un professeur dont le son n'arrive pas se ressemblent.
    console.warn('[voix] le professeur est coupé : l’élève a pris la parole (micro ou clic).');

    lecteurRef.current.arreter();

    // La fenêtre de détection d'écho part de MAINTENANT : le professeur vient
    // d'être coupé, sa voix n'a pas fini de s'éteindre dans la pièce.
    paroleProfRef.current.finLe = Date.now();

    // Le tour du professeur est abandonné, pas suspendu. Sans cela, le
    // rattrapage de fin de flux prononcerait la suite du message une fois
    // l'élève terminé — le professeur reprendrait sa phrase là où on l'a
    // coupé, ce qui est exactement ce qu'on cherche à éviter.
    aStreameRef.current = false;

    // IL NE PARLE PLUS, ET IL FAUT LE DIRE — remonté par un parent le
    // 05/10/2026 : « Miyah a cliqué sur le micro, ça a coupé la parole à la
    // prof, et c'est là que tout a basculé : la détection ne fonctionnait
    // plus. On a quitté le cours et on est revenu. »
    //
    // Le lecteur ne signale son silence (`auSilence`) que lorsqu'il FINIT de
    // lui-même ; coupé, il se tait sans rien dire. « Le professeur parle »
    // restait donc vrai pour toujours. Au casque, ce n'était qu'un bandeau
    // menteur. Sur haut-parleur — le cas de Miyah —, c'est le verrou du micro :
    // tant que le professeur « parle », l'écouteur naît sourd et la
    // réouverture automatique s'abstient. Plus rien n'entendait l'élève, et
    // le professeur, qui n'entendait plus rien, ne reparlait jamais pour
    // lever le verrou.
    //
    // Ce que fait `auSilence`, on le fait donc ici aussi.
    profParleRef.current = false;
    setProfParle(false);
    setMicEnPause(false);
    ecouteRef.current?.suspendre?.(saisieTapeeRef.current);
    setTourDeParole((n) => n + 1);
  }, []);

  const demarrerEcoute = useCallback(() => {
    setErreurMicro(null);

    // Libère l'instance précédente avant d'en créer une autre : deux
    // reconnaissances concurrentes se disputent le micro, et la seconde
    // démarre sans jamais recevoir d'audio.
    ecouteRef.current?.arreter();

    setEcoute(true);

    /**
     * Transcription par le serveur : le micro reste ouvert pour toute la
     * séance, et c'est le fournisseur qui décide de la fin d'un tour.
     *
     * Il n'y a donc plus de fenêtres d'écoute à rouvrir, plus de compteur de
     * silences, plus de « je n'entends rien » : l'élève peut réfléchir dix
     * minutes sans que rien ne se referme derrière lui. Tout ce mécanisme
     * n'existait que pour compenser le Web Speech du navigateur.
     */
    // Le temps réel reprend la main dès que le repli a expiré. Le compteur
    // d'échecs repart de zéro à la première ouverture réussie, donc un
    // serveur toujours en panne rebascule en trois essais, sans insister.
    const enRepli = Date.now() - replriDepuisRef.current < REPLI_MS;

    if (ecouteTempsReel.supporte && !enRepli && conversation) {
      ecouteRef.current = ecouteTempsReel.ecouter({
        conversationId: conversation.id,

        // En chinois et en arabe, une réponse dans la langue n'a pas une
        // lettre latine : le filtre d'alphabet doit le savoir.
        ecriture: ecritureDuCours(conversation.matiereCode),

        // Au PREMIER son, pas à la première transcription : couper la parole
        // au professeur doit être instantané, pas attendre l'aller-retour.
        onVoix: couperLaParole,

        // Ce qui est déjà assemblé reste affiché devant le fragment en cours :
        // pendant une justification, l'élève doit voir sa phrase entière se
        // construire, pas seulement son dernier morceau.
        onPartiel: (texte) => {
          // IL TAPE : ON NE TOUCHE PAS À SON CHAMP. Voir saisieTapeeRef.
          if (saisieTapeeRef.current) return;

          // Une nouvelle transcription provisoire, c'est une nouvelle prise de
          // parole : le verrou anti-doublon est levé.
          partielRef.current = texte;
          partielConsommeRef.current = false;
          derniereParoleRef.current = Date.now();

          const debut = assemblageRef.current.texte;
          setSaisie(enMaths(debut ? `${debut} ${texte}` : texte));
        },

        // Le filet. L'élève s'est tu et le fournisseur n'a toujours pas
        // tranché : on prend le provisoire pour définitif et on l'envoie.
        // Sans ça, sa phrase reste en suspens jusqu'à ce qu'il dise un mot de
        // plus — et il croit, à juste titre, que l'application est cassée.
        onSilence: () => {
          // L'ordre de transcrire vient de partir : c'est le vrai départ du
          // délai, et le seul instant où on le connaisse.
          chronoRef.current.silenceLe = performance.now();

          // LE MÊME JUGE QUE SUR L'AUTRE CHEMIN, ET C'EST TOUT LE CORRECTIF.
          //
          // Ce filet prenait le provisoire pour définitif SANS RIEN VÉRIFIER,
          // alors que le verdict du fournisseur, lui, passait par deux
          // garde-fous. Un point arraché au silence partait donc en message :
          // des bulles vides, envoyées pendant que l'élève ne disait rien.
          if (saisieTapeeRef.current) {
            partielRef.current = '';
            return;
          }

          const partiel = partielRef.current.trim();
          if (!estUnTourDeParole(partiel, ecritureDuCours(conversation.matiereCode))) {
            // TROISIÈME CHEMIN D'EFFACEMENT, ET LE DERNIER QUI ÉTAIT MUET.
            // Un provisoire non vide écarté ici disparaît de l'écran sans
            // laisser de trace : c'est le cas qu'il faut pouvoir nommer quand
            // l'élève dit « ça s'écrit puis ça s'efface ».
            if (process.env.NODE_ENV !== 'production' && partiel) {
              console.warn('[ecoute] provisoire écarté au silence :', partiel);
            }

            // Le champ est vidé quand même : ce qui s'y affichait n'était pas
            // de la parole, et le laisser ferait partir ce point avec la
            // phrase suivante.
            partielRef.current = '';
            setSaisie(assemblageRef.current.texte);

            // RIEN DE NEUF À AJOUTER NE VEUT PAS DIRE RIEN À ENVOYER.
            //
            // Le tour peut être déjà entièrement assemblé — le fournisseur
            // ayant tranché lui-même juste avant, il ne reste aucun partiel.
            // Sans cette ligne, ce qui était accumulé pendant qu'il parlait
            // n'avait plus personne pour le faire partir, et restait dans le
            // champ jusqu'à ce qu'il appuie lui-même sur Envoyer.
            armerEnvoi();
            return;
          }

          partielRef.current = '';
          partielConsommeRef.current = true;

          // « Photo » ne s'accumule pas comme le reste : la caméra doit être
          // allumée pour que le mot compte comme une commande, sinon un
          // élève qui répond « une photo » à une question ordinaire
          // déclencherait une capture inexistante.
          if (cameraRef.current?.actif && estCommandePhoto(partiel)) {
            setSaisie(assemblageRef.current.texte);
            prendrePhoto();
            return;
          }

          accumuler(partiel);
        },

        // IL REPREND SON SOUFFLE, IL N'A PAS FINI.
        //
        // L'envoi programmé pendant la pause est annulé net : ce qui est déjà
        // assemblé attendra la suite de sa phrase. C'est ce qui permet à un
        // enfant d'expliquer pendant une minute, en respirant entre ses
        // phrases, sans que son explication parte en six messages dont cinq
        // annulés.
        // LE SON QUE LE MICRO NE SAIT PAS ÉCRIRE — Camara, le 03/11/2026, voir
        // `demandeSonTenu`. Le professeur l'a demandé, l'enfant l'a fait, le modèle
        // rend du vide : sans ce message, chacun attendrait l'autre. Une seule fois par
        // demande. Son sens est expliqué au professeur (`MarqueurSonsIsoles`).
        onSonSansTexte: (secondes) => {
          const demande = demandeProfRef.current;

          // UN MOT TROP COURT POUR LE MICRO — retest d'Adam, #57 (21/11/2026) : « un » dit seul,
          // transcription vide, et personne ne répondait. Le professeur attendait un mot : il dit
          // qu'il n'a pas bien entendu. Une fois par demande, rien n'est envoyé au serveur.
          if (
            secondes >= MOT_COURT_MIN_S
            && !saisieTapeeRef.current
            && !demandeSonTenu(demande)
            && demandeUnMotDit(demande)
            && pasEntenduPourRef.current !== demande
            && !assemblageRef.current.texte.trim()
          ) {
            pasEntenduPourRef.current = demande;
            signaler(
              PAS_BIEN_ENTENDU,
              'Le mot était sans doute trop court pour le micro : redis-le un peu plus fort, ou écris-le.',
            );
            return;
          }

          if (secondes < SON_TENU_MIN_S || saisieTapeeRef.current) return;
          if (!demandeSonTenu(demande) || sonFaitPourRef.current === demande) return;

          // Il a aussi dit quelque chose : ces mots-là partent comme d'habitude.
          if (assemblageRef.current.texte.trim()) return;

          sonFaitPourRef.current = demande;
          envoyerTexte(SON_FAIT);
        },

        onReprise: () => {
          derniereParoleRef.current = Date.now();

          const { minuteur } = assemblageRef.current;
          if (!minuteur) return;

          clearTimeout(minuteur);
          assemblageRef.current = { ...assemblageRef.current, minuteur: null };
        },

        // Pas de détection d'écho sur ce chemin, contrairement au moteur du
        // navigateur : on demande ici l'annulation d'écho au micro lui-même,
        // et le risque s'inverse. Un élève qui reprend les mots du professeur
        // — « ça donne trois quarts », juste après qu'elle les a dits — serait
        // pris pour un retour de haut-parleur, et sa réponse jetée.
        // On n'envoie PAS tout de suite : le transcripteur dit qu'une phrase
        // est finie, pas que l'élève a fini de parler. Voir tourEleve.js.
        onFinal: (texte, verdict = null) => {
          // Du départ de l'ordre au texte reçu. Nul si le transcripteur a
          // tranché de lui-même avant qu'on ne clôture : il n'y a alors aucun
          // départ à mesurer, et zéro serait un mensonge.
          const { silenceLe } = chronoRef.current;
          if (silenceLe) {
            chronoRef.current.transcriptionMs = performance.now() - silenceLe;
            chronoRef.current.silenceLe = 0;
          }

          partielRef.current = '';

          // Le fournisseur finit par trancher, parfois après qu'on a conclu à
          // sa place : son verdict porte alors sur une phrase DÉJÀ envoyée. La
          // reprendre la poserait deux fois.
          if (partielConsommeRef.current) {
            partielConsommeRef.current = false;
            return;
          }

          // UN SON JUGÉ PART SUR-LE-CHAMP — Camara, le 04/11/2026 : « quand il
          // répond, il y a écrit Bonne prononciation », et « On réessaie » depuis le même soir. Le serveur a
          // déjà entendu tout le son du tour et tranché : attendre le délai du CP
          // (une correction possible) n'apporterait rien, le verdict est posé. Rien
          // n'entre dans le champ, rien ne s'y assemble : la bulle montre le verdict.
          if (verdict?.son && texte?.trim() && !saisieTapeeRef.current) {
            if (assemblageRef.current.minuteur) clearTimeout(assemblageRef.current.minuteur);
            assemblageRef.current = { texte: '', minuteur: null };
            derniereParoleRef.current = Date.now();

            mesurerEcoute({
              cause: 'verdict-son',
              message: typeof verdict.juste === 'boolean' ? (verdict.juste ? 'juste' : 'faux') : 'non-juge',
            });

            // « Bien reçu » n'est ni bon ni mauvais : il n'a pas de son.
            if (typeof verdict.juste === 'boolean') {
              jouerSonDuVerdict({
                juste: verdict.juste,
                // Lu ici : ce rappel vit plus longtemps que l'état `muet` qu'il a vu naître.
                muet: localStorage.getItem('school-ia-muet') === '1',
                sansCasque,
                ecoute: ecouteRef.current,
                professeurParle: () => profParleRef.current,
                eleveTape: () => saisieTapeeRef.current,
              });
            }

            // Dit au micro (le relais l'a jugé) : même « non jugé », le serveur doit le savoir (contrôle d'Omar, espagnol v2).
            envoyerTexte(texte, { sonJuste: verdict.juste, auMicro: true });
            return;
          }

          if (texte?.trim()) {
            if (cameraRef.current?.actif && estCommandePhoto(texte)) {
              setSaisie(assemblageRef.current.texte);
              prendrePhoto();
              return;
            }

            accumuler(texte);
          }
        },

        // LA LIAISON EST DÉFINITIVEMENT PERDUE — et seulement dans ce cas.
        //
        // Depuis le 13/09/2026, une coupure ordinaire ne remonte plus ici :
        // l'écoute rappelle le serveur toute seule, en gardant la parole dite
        // pendant la coupure dans sa mémoire tampon (voir `tamponParole`).
        // Ce signal ne part qu'après une longue série de rappels ratés : on
        // repasse alors en « micro fermé », et l'effet de réouverture laisse la
        // place au moteur du navigateur. Sans lui, l'interface afficherait
        // « je t'écoute » alors que plus rien ne peut partir.
        onFermeture: () => setEcoute(false),

        // Le chien de garde vient de déclencher une reprise : ce silence-là
        // avait une cause, l'élève mérite de le savoir plutôt que de croire
        // son micro cassé.
        onOreilleMorte: signalerOreilleMorte,

        // La liaison tient : les échecs d'avant ne comptent plus. Sans cet
        // oubli, trois incidents espacés d'une demi-heure finiraient par
        // condamner le temps réel aussi sûrement que trois d'affilée.
        onOuverture: () => { echecsTempsReelRef.current = 0; },

        onErreur: (message, definitif = false) => {
          // UN REFUS DÉFINITIF SE DIT TOUT DE SUITE — Camara, le 28/09/2026 :
          // plus d'heures sur la séance, le serveur l'a dit une fois. Ni
          // troisième échec à attendre, ni rappel : le message, et le champ.
          if (definitif) {
            replriDepuisRef.current = Date.now();
            setErreurMicro(message);
            setEcoute(false);
            return;
          }

          echecsTempsReelRef.current += 1;

          // On ne renonce qu'après plusieurs échecs de suite. Avant ça, l'effet
          // de réouverture retente le temps réel — c'est le mode normal, et une
          // panne passagère ne doit pas coûter le reste de la séance.
          if (echecsTempsReelRef.current >= ECHECS_AVANT_REPLI) {
            // On bascule sur le moteur du navigateur plutôt que de laisser
            // l'élève sans micro. Il perd en fluidité, pas en usage.
            //
            // ON DATE LE RENONCEMENT AU LIEU DE LE GRAVER : voir `REPLI_MS`.
            // Sans cette date, une panne de dix secondes coûtait le reste du
            // cours, sonneries de Chrome comprises.
            replriDepuisRef.current = Date.now();
            setErreurMicro(message);
          }

          setEcoute(false);
        },
      });

      // NÉ SUSPENDU SI LE PROFESSEUR PARLE DÉJÀ.
      //
      // C'est ICI que la garde doit être posée, et pas seulement dans
      // l'effet qui programme la réouverture. `profParleRef` est une
      // référence : la changer ne rejoue aucun effet. Un micro déjà
      // programmé — la réouverture passe par un délai de 300 ms — naissait
      // donc ouvert quand le professeur prenait la parole entre-temps, et
      // sa voix repartait aussitôt dans la transcription de l'élève.
      //
      // La règle est vraie par construction à l'endroit où l'écouteur est
      // créé : quel que soit le chemin qui y mène, il ne peut pas naître
      // ouvert pendant une explication.
      if ((sansCasque && profParleRef.current) || lecteurRef.current?.ecouteEnCours) {
        ecouteRef.current?.suspendre?.(true, false);
      }

      return;
    }

    ecouteRef.current = ecouteService.ecouter({
      // CE MOTEUR NE SAIT PAS ÊTRE BILINGUE, CONTRAIREMENT AU SERVEUR.
      //
      // `SpeechRecognition.lang` n'accepte qu'une langue à la fois — pas de
      // détection automatique. Sans ce réglage, un cours d'anglais restait
      // transcrit en français, et « cat » en ressortait « carte » : le
      // professeur corrigeait alors une réponse juste. Voir
      // `langueTranscription.js` pour l'arbitrage.
      langue: langueTranscription(conversation?.matiereCode),
      onPartiel: (texte) => {
        if (saisieTapeeRef.current) return;
        if (assezPourCouper(texte)) couperLaParole();
        setSaisie(enMaths(texte));
      },
      onFinal: (texte) => {
        // LA MÊME RÈGLE QU'EN PARTIEL, ET C'EST TOUT LE CORRECTIF.
        //
        // Cette ligne coupait SANS CONDITION, alors que la ligne du dessus s'en
        // gardait depuis toujours. Un fragment d'un caractère arraché au bruit
        // de fond — le moteur du navigateur en produit à chaque redémarrage,
        // c'est-à-dire toutes les huit secondes — suffisait donc à couper le
        // professeur.
        //
        // Et couper n'est pas suspendre : `couperLaParole` ABANDONNE le tour.
        // Le texte continuait de s'écrire à l'écran pendant que la voix, elle,
        // ne reprenait jamais. On croyait le professeur arrêté au milieu d'une
        // phrase « comme s'il n'y avait plus rien derrière ».
        if (saisieTapeeRef.current) return;
        if (assezPourCouper(texte)) couperLaParole();
        setSaisie(enMaths(texte));
      },
      onFin: (texte, diagnostic) => {
        setEcoute(false);

        // Arrêt demandé par l'élève : aucun message, aucun décompte. Le
        // silence qui suit lui appartient.
        if (arretVolontaireRef.current) {
          arretVolontaireRef.current = false;
          if (texte?.trim() && !saisieTapeeRef.current) setSaisie(texte);
          return;
        }

        if (texte?.trim()) {
          silencesRef.current = 0;

          if (cameraRef.current?.actif && estCommandePhoto(texte)) {
            viderSaisie();
            prendrePhoto();
            return;
          }

          // Le micro a rendu au professeur ce qu'il venait de dire : l'élève
          // est sur haut-parleurs. On ne l'envoie surtout pas — le cours
          // partirait en boucle sur lui-même — et on le dit franchement,
          // parce que c'est un problème d'équipement que l'élève peut régler.
          const { texte: parole, finLe } = paroleProfRef.current;

          if (estUnEcho(texte, parole, finLe)) {
            // LE RELEVÉ, POUR NE PLUS DEVINER — Camara, le 30/09/2026 : Syan,
            // sur haut-parleurs, micro relancé dix fois en quarante-cinq minutes
            // sans une seule coupure réseau. Chaque arrêt décidé par l'écran part
            // dans le même journal que les coupures (« Coupure d'ecoute »), avec
            // sa raison. Ici : combien de temps après la fin du professeur, et
            // ce que le micro a cru entendre. Un relevé, rien d'autre.
            mesurerEcoute({
              cause: 'ecran-echo',
              message: `${Date.now() - (finLe ?? Date.now())} ms après la fin du professeur : « ${texte.slice(0, 100)} »`,
            });
            setMainsLibres(false);
            viderSaisie();
            lecteurRef.current.arreter();

            signaler(
              "Attends, je crois que je m'entends parler dans ton micro. Mets un casque, ou coupe le micro quand je parle : sinon je confonds ta voix et la mienne.",
              'Le micro a capté la voix du professeur. Un casque règle le problème ; le mode mains libres a été coupé.',
            );
            return;
          }

          // SA VOIX REMPLIT LE CHAMP, ELLE NE L’ENVOIE PAS, tant que le panneau
          // d’écriture est ouvert.
          //
          // LE DÉFAUT, VU PAR CAMARA LE 18/09/2026 dans une séance d’expression
          // écrite : pendant qu’il rédigeait, le micro a attrapé « Je » et l’a
          // envoyé tout seul. Le professeur a répondu « je ne vois pas encore
          // ton texte » — au milieu d’une rédaction qui n’était pas finie.
          //
          // ICI ET PAS POUR LA DICTÉE : là-bas, le professeur parle pendant
          // qu’on écrit et le micro est déjà tenu autrement ; cette mécanique
          // est éprouvée, on n’y touche pas. Un texte à rédiger, lui, se tape
          // en silence — une parole qui part toute seule n’y est jamais voulue.
          // L'écho se juge sur la transcription BRUTE, plus haut : c'est elle
          // qu'on compare aux mots du professeur. Ce qui part, en maths, est
          // réécrit en symboles.
          if (copieEcriteRef.current) {
            setSaisie(enMaths(texte));
            return;
          }

          // Envoi automatique après un court silence : l'élève porte un casque,
          // lui demander de cliquer « Envoyer » casserait la conversation.
          // IL A REPRIS LA MAIN AU CLAVIER (26/10/2026) : son texte prime, le
          // moteur ne l'envoie pas à sa place — ni ne l'écrase.
          if (saisieTapeeRef.current) return;

          envoyerTexte(enMaths(texte), { auMicro: true });
          return;
        }

        // Le professeur parlait encore : ce silence n'est pas celui de l'élève,
        // c'est le sien. Depuis que le micro reste ouvert pendant qu'elle
        // parle — pour qu'on puisse la couper — les fenêtres d'écoute défilent
        // PENDANT l'énoncé de la question. L'élève ne l'a pas fini d'entendre
        // que deux silences sont déjà comptés, et elle lui annonce qu'elle
        // n'entend rien. On ne compte pas, on se remet simplement à l'écoute.
        if (lecteurRef.current.estOccupe()) {
          setTourDeParole((n) => n + 1);
          return;
        }

        // En mains libres, un silence n'est pas une panne : l'élève réfléchit.
        // On se remet à l'écoute sans rien dire. Ce n'est qu'au bout de
        // plusieurs tours à vide qu'on s'inquiète — sinon le professeur
        // répéterait « je ne t'ai pas entendu » toutes les vingt secondes.
        //
        // Le cas « micro muet » passe par le MÊME compteur. Il en était exclu,
        // et c'était un contresens : un enfant qui réfléchit avec un casque
        // sur les oreilles ne produit aucun son, donc son micro est déclaré
        // muet — et il se faisait rappeler à l'ordre au premier blanc.
        if (mainsLibresRef.current) {
          silencesRef.current += 1;

          if (silencesRef.current < SILENCES_AVANT_RELANCE) {
            setTourDeParole((n) => n + 1);
            return;
          }

          silencesRef.current = 0;
          mesurerEcoute({
            cause: 'ecran-silences',
            message: `${SILENCES_AVANT_RELANCE} silences d'affilée${diagnostic?.muet ? ' (micro muet)' : ''}`,
          });
          setMainsLibres(false);

          // Le professeur ne parle JAMAIS du matériel. Un professeur particulier
          // ne s'interrompt pas pour dire « je n'entends rien, vérifie ton
          // micro » — et l'entendre le dire alors qu'on réfléchit casse tout.
          // Le diagnostic reste, mais il s'écrit, il ne se prononce pas.
          if (diagnostic?.muet) {
            setErreurMicro(
              diagnostic.peripherique
                ? `Aucun son ne sort de « ${diagnostic.peripherique} ». Change de micro via l'icône 🎤 dans la barre d'adresse, ou écris ton message.`
                : "Aucun son n'a été capté. Vérifie le micro dans les réglages du navigateur, ou écris ton message.",
            );
            return;
          }

          // Silencieux lui aussi. « Tu es toujours là ? » sonne juste dans la
          // bouche d'un professeur, mais il n'a aucun moyen de distinguer un
          // élève parti d'un élève en train de chercher — et se tromper coûte
          // beaucoup plus cher que de se taire.
          setErreurMicro(
            'Le micro s’est mis en veille après un long silence. '
              + 'Reclique dessus quand tu veux reprendre la parole.',
          );
          return;
        }

        // Rien transcrit. Le micro n'a-t-il rien capté, ou n'a-t-on rien
        // compris ? Les deux appellent une consigne opposée — répéter ne sert
        // à rien si le périphérique est muet.
        //
        // Le cas « rien capté » est un problème d'équipement : il s'affiche,
        // il ne se prononce pas. Le professeur ne fait pas de support
        // technique, et l'entendre en parler casse le cours.
        if (diagnostic?.muet) {
          setErreurMicro(
            diagnostic.peripherique
              ? `Aucun son ne sort de « ${diagnostic.peripherique} ». Change de micro via l'icône 🎤 dans la barre d'adresse, ou écris ton message.`
              : "Aucun son n'a été capté. Vérifie le micro dans les réglages du navigateur, ou écris ton message.",
          );
          return;
        }

        // Celui-ci se dit : l'élève a cliqué sur le micro et a parlé, mais on
        // n'a rien compris. « Tu peux répéter ? » est une phrase de professeur.
        signaler(
          "Je ne t'ai pas entendu. Tu peux répéter ?",
          'Le micro fonctionne mais rien n’a été transcrit. Parle un peu plus fort, ou écris ton message.',
        );
      },
      // LE MICRO EST OUVERT MAIS N'ENTEND RIEN — Camara, le 16/09/2026 : trois
      // familles sur PC, « comme si leur micro était en mute », casque ou
      // haut-parleur, et rien à reproduire chez lui. Le moteur du navigateur
      // savait le dire (voir `onFin` plus haut) ; celui-ci ne mesurait rien.
      //
      // ÉCRIT, JAMAIS PRONONCÉ, ET SANS COUPER L'ÉCOUTE : si la mesure se
      // trompe, l'élève continue comme si de rien. Le message dit quoi faire
      // sur Windows, parce que c'est là que ça arrive.
      onMuet: (diagnostic) => {
        setErreurMicro(
          diagnostic?.pisteMuette
            ? "Ton micro est coupé par l'ordinateur, pas par le site. Sur Windows : Paramètres › Confidentialité › Microphone, autorise le navigateur ; vérifie aussi la touche « muet » du casque. Ou écris ton message."
            : diagnostic?.peripherique
              ? `Aucun son ne sort de « ${diagnostic.peripherique} ». Un autre micro est peut-être sélectionné : change-le via l'icône 🎤 dans la barre d'adresse, vérifie qu'il n'est pas coupé, ou écris ton message.`
              : "Aucun son n'a été capté. Vérifie le micro dans les réglages du navigateur, ou écris ton message.",
        );
      },
      onErreur: (message) => {
        setEcoute(false);

        // Une panne de micro rend le mains libres inopérant : on le coupe
        // plutôt que de boucler sur la même erreur. Là encore, sans un mot :
        // c'est le navigateur qui a un problème, pas la leçon.
        // Relevée comme les autres arrêts décidés par l'écran (voir l'écho).
        mesurerEcoute({ cause: 'ecran-erreur', message: String(message ?? '').slice(0, 150) });
        setMainsLibres(false);
        setErreurMicro(message);
      },
    });
  }, [envoyerTexte, accumuler, armerEnvoi, signaler, couperLaParole, conversation, sansCasque,
      prendrePhoto, signalerOreilleMorte, enMaths,
      ]);

  /**
   * LE GARDIEN DE L'ENVOI AUTOMATIQUE — voir `gardienDoitEnvoyer`, qui dit pourquoi
   * une règle unique plutôt qu'un filet de plus.
   *
   * IL ENVOIE LUI-MÊME, SANS PASSER PAR `programmerEnvoi` : dans le bruit, `tenter`
   * attendrait encore le silence qui ne vient pas, et une reprise l'annulerait.
   *
   * CHAQUE ENVOI LAISSE UNE TRACE (`cause=gardien-envoi` dans docker logs mimia) : il
   * n'agit que là où le chemin normal a échoué, donc la trace dit lequel, et combien
   * de fois.
   */
  const envoyerParLeGardien = () => {
    const assemble = assemblageRef.current.texte;
    const partiel = partielRef.current.trim();
    const parle = Boolean(ecouteRef.current?.parleEnCeMoment?.());
    let complet = assemble;

    if (partiel) {
      partielRef.current = '';

      // Son verdict, s'il arrive encore, porterait sur une phrase déjà partie.
      partielConsommeRef.current = true;

      const aPrendre = estUnTourDeParole(partiel, ecritureDuCours(conversation?.matiereCode))
        && !estUneRedite(partiel, {
          assemble,
          dernierEnvoi: dernierEnvoiRef.current,
          demandeProf: demandeProfRef.current,
        });

      if (aPrendre) complet = enMaths(assemble ? `${assemble} ${partiel}` : partiel);
    }

    assemblageRef.current = { texte: '', minuteur: null };

    // Ce qui s'affichait n'était pas une réponse : le champ ne doit pas le garder.
    if (!complet.trim()) {
      setSaisie('');
      return;
    }

    mesurerEcoute({
      cause: 'gardien-envoi',
      message: `${partiel ? 'provisoire' : 'assemble'} ; parle=${parle} ; `
        + `depuis ${Date.now() - derniereParoleRef.current} ms ; ${complet.length} car.`,
    });

    if (cameraRef.current?.actif && estCommandePhoto(complet)) {
      setSaisie('');
      prendrePhoto();
      return;
    }

    envoyerTexte(complet, { auMicro: true });
  };

  const envoyerParLeGardienRef = useRef(envoyerParLeGardien);
  envoyerParLeGardienRef.current = envoyerParLeGardien;

  const ecoutePourGardienRef = useRef(false);
  ecoutePourGardienRef.current = ecoute;

  useEffect(() => {
    const garde = setInterval(() => {
      // Le micro fermé à la main : ce qui reste dans le champ attend son clic.
      if (!mainsLibresRef.current && !ecoutePourGardienRef.current) return;
      // Au CP, en « Appuie et parle », c'est l'appui sur « J'ai fini » qui envoie, jamais le gardien.
      if (appuiPourParlerRef.current) return;

      const micro = ecouteRef.current;
      const { texte, minuteur } = assemblageRef.current;

      if (gardienDoitEnvoyer({
        aDuTexte: Boolean(texte.trim() || partielRef.current.trim()),
        minuteurArme: Boolean(minuteur),
        tapee: saisieTapeeRef.current,
        enPause: enPauseRef.current,
        finie: seanceTermineeRef.current,
        depuisTexteMs: Date.now() - derniereParoleRef.current,
        parle: micro?.parleEnCeMoment?.(),
        voixRecenteMs: micro?.voixRecenteMs?.(),
        transcriptionEnCours: micro?.transcriptionEnCours?.(),
      })) {
        envoyerParLeGardienRef.current();
      }
    }, 500);

    return () => clearInterval(garde);
  }, []);

  /**
   * METTRE LE COURS EN PAUSE — Camara, le 03/11/2026.
   *
   * PAS PENDANT UN CONTRÔLE NOTÉ : le temps arrêté, l'enfant pourrait ouvrir ses
   * cahiers. Le bouton n'y est pas proposé.
   *
   * RIEN N'EST PERDU : ni la phrase du professeur (figée, pas coupée), ni ce que
   * l'enfant avait commencé à dire (le texte reste, son envoi repart à la reprise).
   */
  const mettreEnPause = () => {
    if (enPauseRef.current || seanceTerminee || evaluationEnCours) return;

    poserPause({ eleveId, matiereId, seance });
    enPauseRef.current = true;
    setEnPause(true);

    lecteurRef.current.mettreEnPause();

    micManuelAvantPauseRef.current = ecoute && !mainsLibres;
    arretVolontaireRef.current = true;
    ecouteRef.current?.arreter();
    setEcoute(false);

    clearTimeout(assemblageRef.current.minuteur);
    assemblageRef.current = { ...assemblageRef.current, minuteur: null };
  };

  const reprendreLeCours = () => {
    decalageEcheanceRef.current += leverPause({ eleveId, matiereId, seance });

    enPauseRef.current = false;
    setEnPause(false);

    lecteurRef.current.reprendreApresPause();

    // En détection automatique, c'est l'effet de réouverture qui rouvre le micro.
    arretVolontaireRef.current = false;
    if (micManuelAvantPauseRef.current) {
      micManuelAvantPauseRef.current = false;
      demarrerEcoute();
    }

    derniereParoleRef.current = Date.now();
    armerEnvoiRef.current?.();
  };

  const basculerMicro = () => {
    if (seanceTerminee) return;

    if (ecoute) {
      arretVolontaireRef.current = true;
      ecouteRef.current?.arreter();

      // L'état doit retomber ICI. Le moteur du navigateur le faisait lui-même
      // en signalant sa fin d'écoute ; la liaison temps réel n'a pas cet
      // événement, et une fermeture volontaire ne déclenche pas non plus la
      // reprise. Sans cette ligne, `ecoute` restait à vrai pour toujours et le
      // micro ne se rouvrait plus jamais.
      setEcoute(false);
      return;
    }

    // Cliquer sur le micro pendant que le professeur parle, c'est lever la
    // main : on n'attend pas de l'entendre parler pour le faire taire.
    couperLaParole();
    demarrerEcoute();
  };

  /**
   * « J'AI FINI » — le second appui du mode CP (12/11/2026). On attend que le dernier morceau dit soit revenu de la
   * transcription (6 s au plus), puis tout ce qui est assemblé part d'un coup, et le micro se ferme. Rien n'est
   * coupé avant cet appui : l'enfant peut chercher ses mots aussi longtemps qu'il veut.
   */
  const terminerParole = () => {
    if (envoiParoleRef.current) return;
    envoiParoleRef.current = true;
    setEnvoiParole(true);

    const debut = Date.now();
    const ATTENTE_MAX_MS = 6000;

    const tenter = () => {
      const micro = ecouteRef.current;
      const attendre = Date.now() - debut < ATTENTE_MAX_MS
        && doitAttendreAvantEnvoi({
          parle: micro?.parleEnCeMoment?.(),
          transcriptionEnCours: micro?.transcriptionEnCours?.(),
          attenteMs: Date.now() - debut,
        });
      if (attendre) {
        setTimeout(tenter, 250);
        return;
      }

      // Ce qui est assemblé, plus le provisoire pas encore tranché par le fournisseur ; à défaut, ce qu'il a tapé.
      const partiel = partielConsommeRef.current ? '' : partielRef.current.trim();
      const texte = texteDeFinDeParole({
        assemble: assemblageRef.current.texte,
        partiel,
        tapee: saisieTapeeRef.current,
        saisie: saisieCouranteRef.current,
      });

      if (assemblageRef.current.minuteur) clearTimeout(assemblageRef.current.minuteur);
      assemblageRef.current = { texte: '', minuteur: null };
      partielRef.current = '';
      partielConsommeRef.current = Boolean(partiel);

      arretVolontaireRef.current = true;
      ecouteRef.current?.arreter();
      setEcoute(false);

      envoiParoleRef.current = false;
      setEnvoiParole(false);

      if (texte) envoyerTexte(enMaths(texte), { auMicro: true });
      else setSaisie('');
    };

    tenter();
  };

  /**
   * Mains libres : l'élève n'a plus à cliquer, le micro reste ouvert — y
   * compris pendant que le professeur parle, pour qu'il puisse le couper.
   */
  const basculerMainsLibres = () => {
    const nouveau = !mainsLibres;
    setMainsLibres(nouveau);
    // Au CP, le choix est gardé à part : remettre les mains libres pour un enfant de CP ne doit pas les retirer à
    // son grand frère sur le même appareil, ni l'inverse.
    try {
      localStorage.setItem(estCP ? CLE_MAINS_LIBRES_CP : CLE_MAINS_LIBRES, nouveau ? '1' : '0');
    } catch { /* stockage indisponible : le choix vaut pour cette séance */ }

    silencesRef.current = 0;
    setErreurMicro(null);

    if (!nouveau) {
      arretVolontaireRef.current = true;
      ecouteRef.current?.arreter();

      // Même raison qu'au bouton micro : sans ce retour à « fermé », rallumer
      // la détection automatique ne rouvrait rien — la réouverture se croyait
      // déjà faite.
      setEcoute(false);
    }
  };

  // Annonces de fin de séance. Le professeur prend la parole de lui-même :
  // c'est l'horloge du navigateur qui commande, le serveur ne connaît ni la
  // durée choisie ni l'heure d'entrée.
  useEffect(() => {
    // En pause, le professeur ne prend pas la parole de lui-même.
    if (!conversation || streaming || enPauseRef.current) return;

    // Les adieux sont dits : plus une seule annonce. L'élève peut prendre
    // congé à trente secondes de la fin — le professeur lui répond, la séance
    // se ferme, et l'annonce d'échéance partait derrière comme si de rien
    // n'était. Il disait donc au revoir DEUX fois, à quelques secondes
    // d'intervalle, la seconde fois sans que personne lui ait rien demandé.
    if (adieuFait) return;

    // #120 — LA CONCLUSION EST DÉJÀ DITE : PAS DE SECOND APPEL AU PROFESSEUR.
    //
    // L'élève répond dans les 90 dernières secondes, le professeur fait son
    // bilan et salue (« On s'arrête là pour aujourd'hui… ¡Hasta pronto,
    // Adam! ») sans balise acceptée. À zéro, l'annonce « fin » partait quand
    // même : un appel IA de plus pour redire le même bilan et un second au
    // revoir. Si le DERNIER message est le sien et qu'il conclut déjà (adieu en
    // fin de message ou fin du jour annoncée, toutes langues), on demande la
    // fin SILENCIEUSE : le serveur ne fait déposer que les traces de la séance
    // ([FICHE], [RAPPORT], [FIN_SEANCE]) et ne renvoie AUCUN texte — rien
    // d'affiché, rien de dit. Supprimer l'appel aurait perdu le compte rendu
    // (le serveur l'aurait ensuite conclu en « départ anticipé »).
    // ⚠️ Exige le back #120 (type « fin-silencieuse ») : mettre le back en
    // ligne AVANT ce front.
    if (
      restant <= PREAVIS_FINAL
      && !evaluationEnCours
      && !annoncesRef.current.fin
      && indexDernierProf !== -1
      && indexDernierProf === messages.length - 1
      && clotureDejaDite(messages[indexDernierProf]?.contenu)
    ) {
      annoncesRef.current.fin = true;
      annoncesRef.current.preavisFinal = true;
      setMainsLibres(false);
      // Ses traces sont déjà déposées dans ce message ([RAPPORT] écrit avec
      // une balise refusée) : aucun appel du tout, pas de second compte rendu.
      if (!/\[RAPPORT\]/.test(messages[indexDernierProf]?.contenu ?? '')) {
        dispatch(annoncer(conversation.id, 'fin-silencieuse'));
      }
      return;
    }

    // MÊME SANS LA BALISE, S'IL A DÉJÀ DIT AU REVOIR EN TOUTES LETTRES.
    //
    // C'est arrivé : le professeur répond à l'élève qui prend congé par un
    // « À bientôt Bilal ! » tout à fait réel, mais sans poser [FIN_SEANCE].
    // `adieuFait` reste alors faux, rien n'arrête cet effet, et dix secondes
    // plus tard l'annonce d'échéance partait quand même — un second
    // « au revoir » que personne n'avait demandé, cette fois avec la balise.
    // Ce filet ne ferme rien d'autre que cette annonce : le chronomètre et
    // le micro restent gouvernés par la vraie balise, comme avant.
    if (
      indexDernierProf !== -1
      && sembleDireAuRevoir(messages[indexDernierProf]?.contenu)
    ) {
      return;
    }

    // Pendant un contrôle, le professeur se tait : ni préavis ni conclusion.
    // Annoncer « il reste cinq minutes » au milieu d'une question est
    // exactement l'interruption qu'on cherche à éviter, et conclure avant la
    // copie rendue couperait l'élève en plein travail.
    //
    // Une exception : le rab n'est pas illimité. Passé dix minutes on
    // prévient, passé douze on clôture — sinon un contrôle abandonné en cours
    // laisserait la séance et le micro ouverts sans fin.
    if (evaluationEnCours && !rabEpuise) {
      /**
       * DEUX MINUTES AVANT LA FIN, ET SA COPIE N’EST PAS ARRIVÉE.
       *
       * Camara, le 18/09/2026 : « il préviendra l’élève en lui disant de
       * commencer à conclure et d’essayer d’envoyer sa copie… il ne fera
       * qu’une fois ce rappel, c’est tout, pas de répétition ».
       *
       * AU CAHIER SEULEMENT. À l’ordinateur, chaque réponse arrive au fil
       * des questions : il n’y a pas de copie qui pourrait rester sur la
       * table, et prévenir n’aurait aucun sens.
       *
       * ET SEULEMENT SI RIEN N’EST ENCORE ARRIVÉ. Presser celui qui vient
       * d’envoyer sa photo serait le pire des deux mondes : il croirait
       * que son envoi a échoué.
       *
       * LE RAB NE LE REJOUE PAS. Le drapeau est posé une fois pour la
       * séance ; passé l’heure, ce sont les deux annonces de clôture qui
       * prennent le relais, et elles disent déjà ce qu’il faut.
       */
      if (
        support === CAHIER
        && restant <= RAPPEL_COPIE
        && !annoncesRef.current.copieAttendue
        && !copieEvaluationRendue(messages)
      ) {
        annoncesRef.current.copieAttendue = true;
        dispatch(annoncer(conversation.id, 'copie-attendue'));
        return;
      }

      if (depasse >= RAB_MAXIMUM && !annoncesRef.current.clotureForcee) {
        annoncesRef.current.clotureForcee = true;

        // La clôture forcée porte aussi la conclusion : sans ce marqueur,
        // l'annonce de fin partirait derrière et le professeur dirait au
        // revoir deux fois.
        annoncesRef.current.fin = true;
        setRabEpuise(true);
        setMainsLibres(false);
        dispatch(annoncer(conversation.id, 'cloture-forcee'));
        return;
      }

      if (depasse >= RAB_AVERTISSEMENT && !annoncesRef.current.clotureProche) {
        annoncesRef.current.clotureProche = true;
        dispatch(annoncer(conversation.id, 'cloture-proche'));
      }

      return;
    }

    if (restant <= 0 && !annoncesRef.current.fin) {
      annoncesRef.current.fin = true;
      setMainsLibres(false);
      dispatch(annoncer(conversation.id, 'fin'));
      return;
    }

    // Le professeur salue. Ce message VAUT conclusion, d'où le marqueur `fin`
    // posé en même temps — sans lui, l'annonce d'échéance partirait quelques
    // secondes plus tard et il dirait au revoir deux fois.
    if (restant <= PREAVIS_FINAL && restant > 0 && !annoncesRef.current.preavisFinal) {
      annoncesRef.current.preavisFinal = true;
      annoncesRef.current.fin = true;
      setMainsLibres(false);
      dispatch(annoncer(conversation.id, 'fin-imminente'));
      return;
    }

    // L'ANNONCE DES CINQ MINUTES A ÉTÉ RETIRÉE.
    //
    // Elle faisait doublon, et de la pire façon : le marqueur de temps voyage
    // désormais avec chaque message de l'élève, le professeur connaît donc le
    // temps restant en permanence et l'annonce de lui-même, au bon moment,
    // dans le fil de ce qu'il est en train de dire. Relevé en séance :
    //
    //   « On a 5 minutes, donc je te propose juste un petit exercice… »
    //   « Il nous reste cinq minutes, Bilal, on va prendre le temps de… »
    //
    // Deux messages d'affilée pour dire la même chose, le second coupant
    // l'exercice que le premier venait de lancer. Une annonce déclenchée par
    // l'horloge ne peut pas savoir ce qu'il était en train de faire ; lui, si.
    //
    // Le préavis reste VISIBLE — le minuteur passe en « bientôt » sous cinq
    // minutes. Il informe sans interrompre, ce qui est exactement le rôle
    // qu'on attendait de cette annonce.
  }, [
    restant, depasse, conversation, streaming, evaluationEnCours, rabEpuise, adieuFait,
    messages, indexDernierProf, support, dispatch,
  ]);

  /**
   * Rouvre le micro dès qu'une réponse est possible — Y COMPRIS pendant que le
   * professeur parle.
   *
   * Il attendait auparavant que le lecteur soit silencieux, ce qui rendait
   * l'interruption impossible : tant que le professeur parlait, le micro était
   * fermé, et l'élève ne pouvait que subir la fin de l'explication.
   *
   * Le risque, sans casque, est que le micro capte la voix du professeur et la
   * prenne pour une interruption. C'est déjà traité en aval : `estUnEcho`
   * reconnaît le retour, coupe le mode mains libres et explique le problème.
   */
  useEffect(() => {
    if (!mainsLibres || seanceTerminee || streaming || ecoute || !vocalDispo || enPause) {
      return undefined;
    }

    // SANS CASQUE, ON N'OUVRE PAS PENDANT QU'IL PARLE.
    //
    // Suspendre l’écouteur en cours ne suffisait pas : cet effet en crée un
    // NEUF à chaque tour, et un écouteur neuf naît ouvert. La suspension
    // posée par `auDebutDeParole` serait alors perdue au premier
    // renouvellement, c’est-à-dire aussitôt.
    //
    // `tourDeParole` fait partie des dépendances et change au silence : la
    // réouverture se rejoue donc toute seule dès que le professeur a fini.
    if (sansCasque && profParleRef.current) return undefined;

    // Un court délai évite de rouvrir le micro dans la même image que sa
    // fermeture, ce qui ferait démarrer deux reconnaissances concurrentes.
    //
    // SUR iOS SANS CASQUE, CE DÉLAI EST PLUS LONG : voir
    // `DELAI_REOUVERTURE_IOS_HP_MS`. La sortie qui vient de jouer et
    // l'entrée qu'on réclame se disputent la même session audio, et 300 ms
    // ne laisse pas toujours à iOS le temps de la reconfigurer.
    const delai = sansCasque && estIOS() ? DELAI_REOUVERTURE_IOS_HP_MS : DELAI_REOUVERTURE_MS;
    const minuteur = setTimeout(demarrerEcoute, delai);
    return () => clearTimeout(minuteur);
  }, [mainsLibres, seanceTerminee, streaming, ecoute, tourDeParole, vocalDispo,
      sansCasque, demarrerEcoute, enPause]);

  if (loading) return <Loader texte="Le professeur arrive…" />;

  /**
   * LE DÉCOMPTE, DANS LA BULLE DU PROFESSEUR — Camara, le 17/09/2026 : « au
   * final, sur PC aussi, mets le chrono dans la même bulle que le professeur ».
   *
   * Il n'a plus qu'une seule place, à toutes les largeurs. Il en a eu deux le
   * temps d'une étape — une pour le téléphone, une pour l'ordinateur, le CSS
   * masquant celle qui ne servait pas — parce qu'aucune feuille de style ne
   * déplace un élément d'un parent à l'autre. La bulle valant pour les deux,
   * cette copie n'a plus lieu d'être : un seul décompte dans la page, donc un
   * seul dans l'arbre d'accessibilité.
   *
   * DÉCOMPTE ET NON TEMPS ÉCOULÉ : ce qui compte pour l'élève, c'est le temps
   * qu'il lui RESTE. La couleur change aux paliers plutôt que progressivement
   * — un dégradé continu ne se remarque jamais.
   */
  const decompte = (
    <span
      className={`chrono chrono--${
        quota
          ? 'suspendu'
          : depassement
            ? 'depassement'
            : restant === 0
              ? 'fini'
              : restant <= 60
                ? 'urgence'
                : restant <= PREAVIS
                  ? 'bientot'
                  : 'normal'
      }`}
      title={
        quota
          ? "Le forfait ne permet pas de suivre de cours"
          : depassement
            ? 'Le temps est écoulé, mais le contrôle se termine'
            : `Séance de ${libelleDureeSeance(dureeSeance)}`
      }
      aria-label={
        quota
          ? 'Séance suspendue, le forfait ne le permet pas'
          : depassement
            ? 'Temps dépassé, le contrôle se termine'
            : restant === 0
              ? 'Séance terminée'
              : libelleTempsRestant(restant)
      }
    >
      {/* Pas de jauge quand la séance est suspendue : une barre à moitié
          pleine laisserait croire qu'un temps a été consommé. */}
      {!quota && (
        <span className="chrono__jauge" aria-hidden="true">
          <span style={{ width: `${(restant / (dureeSeance * 60)) * 100}%` }} />
        </span>
      )}
      {quota
        ? 'Suspendu'
        : depassement
          ? 'Contrôle en cours'
          : restant === 0
            ? 'Terminé'
            : formaterDuree(restant)}
    </span>
  );

  return (
    // LE COURS ILLUSTRÉ — Camara, le 15/11/2026 : la maquette du cours (cadre lumineux, bulles en verre, tableau
    // noir à cadre doré). Une classe de portée et rien d'autre : tout est dans coursIllustre.css.
    <div className="chat-espace cours-illu">
    {copie && <Controle copie={copie} onFermer={() => setCopie(null)} />}

    {enPause && !quota && <PauseCours onReprendre={reprendreLeCours} onQuitter={quitter} />}

    {/* LA FLÈCHE DE DÉFILEMENT, EN MARGE DROITE DE L'ÉCRAN — Camara, le
        23/09/2026 : « elle sera à droite en dehors de la discussion sur
        mobile ». Posée en fixe dans la marge plutôt que dans le panneau :
        dedans, elle passerait sur les bulles ou défilerait avec elles.
        Décorative et inerte — elle signale une possibilité, elle ne s'actionne
        pas ; le geste, c'est le fil qui le reçoit. Elle ne sort qu'en dessous
        de 1040 px, là où le tableau passe sous la discussion. */}
    <span className="chat-defilement" aria-hidden="true">
      <svg viewBox="0 0 12 34">
        <path d="M6 1.5 1.5 7h9zM6 32.5 1.5 27h9z" />
        <path d="M6 9v16" />
      </svg>
    </span>

    {/* `inert` : plus un clic, plus une frappe, sur rien de ce que porte le cours. */}
    <section className="chat" inert={enPause}>
      {/* LA CONFIRMATION DE LA PHOTO PRISE À LA VOIX.
          Se referme toute seule après quelques secondes : l'élève vient de
          parler sans toucher l'écran, il n'a rien à fermer non plus. */}
      {confirmationPhoto && (
        <div className="toast-photo" role="status">
          <span aria-hidden="true">✅</span> La photo est envoyée, le professeur l&apos;analyse.
        </div>
      )}

      {/* LE BANDEAU ET L'EN-TÊTE NE FONT QU'UN BLOC COLLANT.

          Collés séparément, ils se posaient au même décalage sous la barre
          de navigation — et celui du dessus recouvrait l'autre. L'en-tête
          n'avait pas disparu : « Quitter », « Relancer » et le nom du
          professeur étaient simplement cachés derrière le temps.

          Les réunir évite de calculer un décalage qui dépendrait de la
          hauteur du bandeau, laquelle change avec la taille de l'écran et
          avec l'état de la séance. Un seul bloc, un seul point de collage. */}
      {/* LA COULEUR DE LA MATIÈRE SUR LE BANDEAU — Camara, le 17/09/2026 :
          « améliore le background derrière les éléments, peut-être en fonction
          de la matière ». Les deux teintes sont posées ici et c'est la feuille
          de style qui tranche selon le thème : choisir en React ne suivrait
          pas un changement de thème système. Voir `styleMatiere`.

          `conversation` peut être nulle au premier rendu — `styleMatiere` rend
          alors la teinte de repli, et le bandeau ne clignote pas. */}
      <div
        className="chat__tete"
        data-mur={murMatiere(conversation)}
        style={styleMatiere(conversation)}
      >

      {/* LE TEMPS, SEUL ET EN GRAND, SOUS LA BARRE DE NAVIGATION.

          Il vivait au bout de la rangée des boutons, à la taille d'une
          pastille. C'est pourtant la seule information que l'élève consulte
          sans arrêt : il organise sa séance dessus, et il doit pouvoir la
          lire d'un coup d'œil sans la chercher.

          Sorti de l'en-tête, il ne se bat plus pour la place avec « Quitter »
          et « Relancer » — c'est ce qui le faisait rogner sur mobile — et il
          reste au même endroit quel que soit l'état de la séance.

          Collé sous la barre : il ne quitte jamais l'écran, au bureau comme
          sur téléphone. */}
      {/* L'HEURE QU'IL EST, ET ELLE SEULE.

          Le décompte est retourné dans l'en-tête, à sa place et à sa taille :
          il appartient à la séance, aux côtés de « Quitter » et « Relancer ».

          L'heure, elle, appartient à la journée — c'est elle qu'on regarde pour
          savoir s'il faut descendre dîner, et c'est elle qu'un parent qui passe
          derrière son enfant cherche en premier. D'où sa place à part, en haut
          et au centre. */}
      <div className="chrono-bandeau">
        <HorlogeReelle />
      </div>

      <header className="chat__entete">
        {/* LE PROFESSEUR DANS SA BULLE, SOUS L'HORLOGE — Camara, le 17/09/2026 :
            « fais en sorte que la bulle soit centrée bien en dessous de
            l'horloge ».

            SUR SA PROPRE LIGNE, et c'est ce qui la centre vraiment. Laissée dans
            la rangée des boutons, elle ne pouvait pas l'être : « Quitter » et
            « Relancer » pèsent à gauche bien plus que le décompte à droite, et
            l'espace libre se répartissant autour d'elle, elle tombait une
            centaine de pixels à droite du milieu — sous rien du tout.

            La bulle réunit avatar, prénom et matière parce que c'est une seule
            information : qui fait cours, et en quoi. Le prénom de l'ÉLÈVE en a
            été retiré — on le lui affichait au milieu de SA séance, sur SON
            écran. */}
        <div className="chat__prof-ligne">
          <span className="chat__prof">
            <Avatar
              nom={conversation?.profAvatar}
              couleur={conversation?.profCouleur}
              // EN GRAND — Camara, le 04/10/2026 : « plus gros, pour que quand
              // le gif sera là on voie le professeur parler ». À 38 px, des
              // lèvres qui bougent ne se voyaient pas. Sur téléphone, la
              // feuille de style le ramène à 46 px (voir `.chat__prof .avatar`).
              taille={64}
              // LA VOIX, PAS LE TEXTE — le 04/10/2026. `streaming` allumait
              // l'avatar avant le premier son et l'éteignait parfois en pleine
              // phrase ; `profParle` vient du lecteur, au début et à la fin
              // réels de la parole. Et `niveau` donne aux ondes le son du
              // moment.
              parle={profParle && !muet && !enPause}
              niveau={niveauVoix}
            />

            {/* LE PRÉNOM SEUL — Camara, le 30/11/2026 : « plus besoin du nom de la matière, on est déjà dedans ». La
                place gagnée va à la pastille du chapitre ; la matière reste dans l'infobulle. */}
            <span className="chat__titre" title={conversation?.matiereLibelle ?? undefined}>
              {conversation?.profPrenom ?? conversation?.matiereLibelle}
            </span>

            {/* Il n'apparaît que sur téléphone — voir `.chat__prof-chrono`. La
                matière lui cède la place : elle est déjà écrite en toutes
                lettres dans le premier message du professeur. */}
            <span className="chat__prof-chrono">{decompte}</span>
          </span>
        </div>

        <span className="chat__gestes">
          {/* « QUITTER » SUFFIT — Camara, le 17/09/2026. Le libellé complet
              prenait la moitié de la rangée pour dire ce que le bouton dit déjà
              par sa place et sa couleur.

              LE NOM ACCESSIBLE GARDE LA PHRASE : un lecteur d'écran annonce
              « Quitter le cours », et la commande vocale accepte les deux — le
              nom contient le texte visible, c'est ce qu'exige la règle. */}
          {/* « PAUSE » JUSTE SOUS « QUITTER » — Camara, le 03/11/2026. L'un sur
              l'autre, ils n'élargissent pas la rangée : sur téléphone, la bulle du
              professeur reste centrée. */}
          <span className="chat__depart">
            <button
              type="button"
              className="btn-quitter"
              onClick={quitter}
              title="Quitter le cours"
              aria-label="Quitter le cours"
            >
              Quitter
            </button>

            {!seanceTerminee && !evaluationEnCours && (
              <button
                type="button"
                className="btn-pause-cours"
                onClick={mettreEnPause}
                title="Mettre le cours en pause"
                aria-label="Mettre le cours en pause"
              >
                <span className="btn-pause-cours__barres" aria-hidden="true" />
                Pause
              </button>
            )}
          </span>

          {/* Une séance finie laisse deux issues, et une seule est mise en avant :
              repartir. « Quitter » reste en retrait plutôt que de rivaliser —
              deux boutons pleins côte à côte ne hiérarchisent plus rien. */}
          {/* Le contrôle reste téléchargeable quand tout le reste est verrouillé :
              c'est le document de l'élève, la fin de séance ne le lui retire pas. */}
          {copieId && (
            <button
              type="button"
              className="btn-copie"
              onClick={ouvrirCopie}
              disabled={copieEnCours}
            >
              <span aria-hidden="true">▤</span>{' '}
              {copieEnCours ? 'Ouverture…' : 'Mon contrôle'}
            </button>
          )}

        </span>

        <span className="chat__etat">
          {/* Le rappel du contrôle vit ICI, dans l'en-tête, et non au-dessus de
              la saisie où il repoussait le champ et le micro. Il reste sous les
              yeux — un enfant qui revient après deux minutes doit voir qu'il est
              en évaluation — mais il ne mange plus la place de ce qui sert à
              répondre. Le détail est dans l'infobulle : la consigne complète a
              déjà été dite à l'oral. */}
          {evaluationEnCours && !depassement && (
            <span
              className="chip-controle"
              title={`${conversation?.profPrenom ?? 'Ton professeur'} ne t'aide plus pendant l'évaluation. Prends ton temps, et réponds du mieux que tu peux.`}
            >
              <span className="chip-controle__pastille" aria-hidden="true" />
              Contrôle
            </span>
          )}

          {!modeSeance && choixChapitreActif && (
            <ChoixChapitre
              eleveId={eleveId}
              matiereId={matiereId}
              professeur={conversation?.profPrenom ?? 'ton professeur'}
              desactive={evaluationEnCours || seanceTerminee || enPause || streaming}
              seanceCommencee={seanceCommencee}
              sujetActuel={sujetChoisi ?? chapitreDeLaFiche}
              onChoisir={(texte, libelle) => {
                setSujetChoisi(libelle);
                envoyerTexte(texte);
              }}
            />
          )}

          <button
            type="button"
            className={`chat__son ${muet ? 'chat__son--coupe' : ''}`}
            onClick={basculerSon}
            title={muet ? 'Réactiver la voix' : 'Couper la voix'}
            aria-label={muet ? 'Réactiver la voix' : 'Couper la voix'}
          >
            {/* LE DESSIN NE DIT RIEN, ET C'EST VOULU : `alt` vide et
                `aria-hidden`. C'est le bouton qui porte le sens, dans son
                `aria-label` — sans quoi un lecteur d'écran annoncerait deux
                fois la même chose. La barre du son coupé est tracée par la
                feuille de style : il n'existe qu'un seul dessin. */}
            <img
              className="chat__son-icone"
              src={hautParleurPng}
              alt=""
              aria-hidden="true"
            />
          </button>
        </span>

        {/* SA PROPRE RANGÉE, SOUS LES TROIS AUTRES — Camara, le 17/09/2026 :
            « sur mobile, mets le bouton relancer en dessous de la ligne où on a
            Quitter, la bulle du professeur et le haut-parleur ».

            IL A FALLU LA SORTIR DU GROUPE DE GAUCHE. Restée dedans, elle ne
            pouvait occuper que le tiers gauche de la rangée — une boîte flex ne
            laisse pas sortir ses enfants —, et c'est ce qui lui faisait pousser
            la bulle et le son à mi-hauteur. */}
        {seanceTerminee && !quota && (
          // Inactif tant que le professeur conclut : sa parole ne se coupe pas,
          // et la saga d'annonce ignore une demande pendant qu'elle en traite une
          // autre — la nouvelle séance démarrerait sans un mot.
          <span className="chat__relance">
            <button
              type="button"
              className="btn-relancer"
              onClick={relancer}
              disabled={streaming}
              title={streaming ? 'Laisse le professeur terminer' : undefined}
            >
              <span aria-hidden="true">↻</span> Relancer {dureeSeance} min
            </button>
          </span>
        )}

      </header>
      </div>

      {/* DIT UNE FOIS, EN HAUT, ET PAS À CHAQUE TOUR.
          L’élève a répondu qu’il écoutait sur haut-parleur : il doit savoir
          que parler pendant l’explication ne servira à rien, sinon il
          essaiera, échouera, et croira que le micro est cassé. */}
      {sansCasque && mainsLibres && (
        <p className="chat__demi-duplex">
          <span aria-hidden="true">🔊</span>
          Tu écoutes sur haut-parleur : ton micro se met en pause pendant que
          le professeur parle, et se rouvre dès qu’il a fini.
        </p>
      )}

      <div className="chat__fil" ref={filRef}>
        {messages.length === 0 && !streaming && (
          <div className="chat__accueil">
            <Avatar
              nom={conversation?.profAvatar}
              couleur={conversation?.profCouleur}
              taille={82}
            />
            <p>Mets ton casque.</p>
            <p className="chat__accueil-note">
              {conversation?.profPrenom ?? 'Ton professeur'} va te parler.
            </p>
          </div>
        )}

        {/* Certains messages ne s'adressent pas à l'élève : [EVALUATION_ABANDONNEE]
            est enregistré seul, dans son propre message, et une fois les
            marqueurs retirés il ne reste rien. La bulle, elle, se dessinait
            quand même — un rectangle vide au milieu de la conversation. */}
        {/* LE MESSAGE QUI PORTE UNE DICTÉE ATTEND LE CHOIX DU SUPPORT.

            La voix, elle, attendait déjà. Le texte, non : l'élève lisait
            « Écoute bien, je te la lis en entier. Prends ton temps, et
            dis-moi quand tu as fini d'écrire » AU-DESSUS de la question
            « Comment veux-tu écrire cette dictée ? » — trois phrases qui
            parlent d'une lecture qui n'a pas eu lieu et d'une écriture qui
            n'a pas commencé.

            LA CONSIGNE NE SUFFIT PAS, C'EST MESURÉ. La règle est écrite dans
            le prompt depuis le 11/09/2026, le serveur tournait bien avec, et
            le professeur a réécrit les mêmes phrases au test suivant. Une
            garantie d'usage ne se demande pas au modèle, elle s'impose ici —
            c'est la leçon déjà tirée pour le marqueur de cahier.

            Rien n'est perdu : le message s'affiche entier dès le clic, au
            moment même où la voix le prononce. */}
        {messages
          .filter((m) => aQuelqueChoseAMontrer(m.contenu) || m.pieceJointe)
          .filter((m, i, liste) => !(
            // LE DERNIER SEULEMENT : les dictées passées restent lisibles.
            // Sans cette borne, une nouvelle dictée en attente de choix
            // effaçait du fil toutes celles des séances précédentes.
            dicteeEnAttente
            && i === liste.length - 1
            && contientDictee(m.contenu)
          ))
          .map((message) => {
            const duProf = message.role !== 'user';

            return (
              <Fragment key={message.id}>
              {/* LE TOUR DE PAROLE : la bulle et son heure.
                 -----------------------------------------------------------
                 SANS AVATAR — Camara, le 18/09/2026 : « c'est redondant avec
                 le prof qui est déjà dans le header ». Je l'avais ajouté en
                 me disant que rien ne disait QUI parlait ; c'est faux, son
                 visage et son prénom sont en haut de l'écran en permanence, et
                 il n'y a jamais deux professeurs dans une séance.

                 L'HEURE EST SOUS LA BULLE, PAS DEDANS : dedans, elle se lisait
                 comme la fin du message. */}
              <div className={`tour tour--${duProf ? 'prof' : 'eleve'}`}>
                <div className="tour__corps">
                  <div className={`bulle bulle--${duProf ? 'agent' : 'eleve'}${typeof message.sonJuste === 'boolean' ? ` bulle--verdict-${message.sonJuste ? 'juste' : 'faux'}` : (message.contenu === SON_FAIT || (!duProf && (estLectureEntendue(message.contenu) || estMotEntierLu(message.contenu))) ? ' bulle--verdict-recu' : '')}`}>
                    {(message.piecesJointes ?? (message.pieceJointe ? [message.pieceJointe] : []))
                      .map((piece) => (
                        <PieceJointeBulle
                          key={piece.id}
                          conversationId={conversation?.id}
                          piece={piece}
                          onAgrandir={(url, nom) => setAgrandie({ url, nom })}
                        />
                      ))}
                    {/* UN SON JUGÉ N'ÉCRIT PAS CE QUE L'ENFANT A DIT (04/11/2026) : le
                        professeur lit le son dans le contenu, l'élève voit le verdict. */}
                    {typeof message.sonJuste === 'boolean'
                      ? <VerdictSon juste={message.sonJuste} ecoute={estVerdictDEcoute(message.contenu)} lecture={estVerdictDeLecture(message.contenu)} traduction={estTraductionEntendue(message.contenu)} langue={estPrononciationEnLangue(message.contenu)} />
                      : !duProf && estMotEntierLu(message.contenu)
                        ? <span className="verdict-son">{LIBELLE_MOT_ENTIER}</span>
                      : !duProf && estLectureEntendue(message.contenu)
                        ? <span className="verdict-son">{LIBELLE_LU}</span>
                        : <Contenu texte={message.contenu} onRappelerTableau={setTableauRappele} duProf={duProf} />}
                  </div>

                  {/* Pas d'heure sur le message en cours d'écriture : il n'en a
                      pas encore, et un « --:-- » clignotant sous chaque phrase
                      serait pire que rien. */}
                  {message.dateCreation && (
                    <span className="tour__heure">{heureCourte(message.dateCreation)}</span>
                  )}
                </div>
              </div>
              </Fragment>
            );
          })}

        {/* LE SUPPORT DE L'ÉVALUATION, À LA SUITE DU MESSAGE QUI LE DEMANDE.

            Masquée pendant que le professeur parle, comme les deux autres
            cartes : sa préconisation arrive en flux, et la question se
            serait posée avant qu'il ait fini de dire laquelle il conseille.

            Masquée aussi quand la séance est finie : un choix de support
            sur un contrôle qui ne commencera jamais. */}
        {support === null && !streaming && !seanceTerminee && (
          <SupportEvaluation
            disabled={streaming || seanceTerminee}
            onChoisir={choisirSupport}
          />
        )}

        {/* LE RETRAIT D'UNE NOTION DU PROGRAMME (#67 v7) : seulement sous la balise du serveur, jamais pendant que le
            professeur parle. */}
        {retrait.attendu && !streaming && !seanceTerminee && (
          <RetraitNotion
            libelle={retrait.attendu.libelle}
            onRepondre={retrait.repondre}
            desactive={retrait.desactive}
            erreur={retrait.erreur}
          />
        )}

        {/* LE SUPPORT DU TEXTE À RÉDIGER — Camara, le 18/09/2026 : « comme
            pour la dictée ». Volontairement la MÊME carte que celle de la
            dictée, au mot près : un enfant qui a déjà répondu à cette
            question-là n'a pas à en apprendre une nouvelle. */}
        {supportEcrit === null && !streaming && !seanceTerminee && (
          <div className="choix-dictee">
            <p className="choix-dictee__question">{QUESTION_SUPPORT_ECRIT}</p>

            <div className="choix-dictee__boutons">
              <button
                type="button"
                className="btn btn--fantome"
                onClick={() => choisirSupportEcrit(ECRIT_CAHIER)}
              >
                <img className="choix-dictee__image" src={iconeCahier} alt="" />
                Sur mon cahier
                <small>Tu m’enverras une photo à la fin</small>
              </button>

              <button
                type="button"
                className="btn btn--fantome"
                onClick={() => choisirSupportEcrit(ECRIT_CLAVIER)}
              >
                <img className="choix-dictee__image" src={iconeClavier} alt="" />
                Au clavier
                <small>Tu écris ici, puis tu envoies</small>
              </button>
            </div>
          </div>
        )}

        {/* L'ENFANT ÉCRIT LE SON QU'IL ENTEND — Camara, le 05/11/2026. La même carte, au mot près :
            un enfant qui en a déjà vu une sait y répondre. */}
        {supportSon === null && !streaming && !seanceTerminee && (
          <div className="choix-dictee">
            <p className="choix-dictee__question">{QUESTION_SUPPORT_SON}</p>

            <div className="choix-dictee__boutons">
              <button
                type="button"
                className="btn btn--fantome"
                onClick={() => choisirSupportSon(SON_CAHIER)}
              >
                <img className="choix-dictee__image" src={iconeCahier} alt="" />
                Sur mon cahier
                <small>Tu m’enverras une photo à la fin</small>
              </button>

              <button
                type="button"
                className="btn btn--fantome"
                onClick={() => choisirSupportSon(SON_CLAVIER)}
              >
                <img className="choix-dictee__image" src={iconeClavier} alt="" />
                Au clavier
                <small>Tu écris ici, puis tu envoies</small>
              </button>
            </div>
          </div>
        )}

        {/* QUEL EXERCICE DE SONS — Camara, le 07/11/2026 : écouter ou lire, des syllabes ou des mots. Tout se fait à
            l'oral ensuite : la carte ne fait que choisir l'exercice. */}
        {exerciceSons === null && !streaming && !seanceTerminee && (
          <div className="choix-dictee">
            <p className="choix-dictee__question">{QUESTION_CHOIX_EXERCICE_SONS}</p>

            <div className="choix-dictee__boutons">
              {exercicesProposes(conversation?.matiereCode, sujetExerciceSons).map((exercice) => (
                <button
                  key={exercice.code}
                  type="button"
                  className="btn btn--fantome"
                  onClick={() => choisirExerciceSons(exercice.code)}
                >
                  {exercice.libelle}
                  <small>{exercice.aide}</small>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* DES MOTS OU DES PHRASES — Camara, le 01/11/2026 : un enfant de CP qui
            révisait « un, deux, trois » a reçu ces mots pris dans des phrases,
            qu'il ne sait pas encore écrire. La même carte que les autres
            choix : un enfant qui en a déjà vu une sait y répondre. */}
        {typeDicteeEnAttente && !streaming && !seanceTerminee && (
          <div className="choix-dictee">
            <p className="choix-dictee__question">{QUESTION_TYPE_DICTEE}</p>

            <div className="choix-dictee__boutons">
              <button
                type="button"
                className="btn btn--fantome"
                onClick={() => choisirTypeDictee(DICTEE_MOTS)}
              >
                Une dictée de mots
                <small>Des mots seuls, un par ligne</small>
              </button>

              <button
                type="button"
                className="btn btn--fantome"
                onClick={() => choisirTypeDictee(DICTEE_PHRASES)}
              >
                Une dictée de phrases
                <small>De vraies phrases à écrire</small>
              </button>
            </div>
          </div>
        )}

        {/* LA COPIE DU CONTRÔLE, À LA SUITE DU MESSAGE QUI LA PROPOSE.
            Masquée pendant que le professeur parle : elle apparaît quand il a
            fini sa phrase, comme la question du choix de dictée. */}
        {etatCopie && !enonceDemande && !streaming && !seanceTerminee && (
          <CopieControle
            etat={etatCopie}
            disabled={streaming || seanceTerminee || piecesEnAttente.length >= PIECES_MAX}
            onChoisir={choisirCopie}
            onFichier={envoyerPieceCopie}
            onScanner={scannerNatif ? undefined : scannerCopie}
            onPhoto={cameraDispo && !scannerNatif ? photographierPieceCopie : null}
            onRevenir={venuDuChoixEnonce ? revenirAuChoix : null}
            onStyle={choisirStyleCorrection}
            importes={fileCopie.cle === etatCopie.cle
              ? { enonce: Boolean(fileCopie.enonce), copie: Boolean(fileCopie.copie) }
              : { enonce: false, copie: false }}
            enImport={fileCopie.cle === etatCopie.cle && fileCopie.envoi}
            erreur={fileCopie.cle === etatCopie.cle ? fileCopie.erreur : null}
            onRetirer={retirerPieceCopie}
          />
        )}

        {/* L'ÉNONCÉ SEUL — Camara, le 20/09/2026. Même place et même règle que
            la carte de copie : elle attend que le professeur ait fini de
            parler. Les deux ne s'affichent jamais ensemble, puisque la balise
            de l'une referme la fenêtre de l'autre. */}
        {enonceDemande && !streaming && !seanceTerminee && (
          <EnonceExercice
            choix={choixEnonce[etatEnonceSeul.cle] ?? null}
            disabled={streaming || seanceTerminee || piecesEnAttente.length >= PIECES_MAX}
            cameraDispo={cameraDispo}
            onChoisir={choisirEnonce}
            onFichier={envoyerEnonce}
            onPhoto={photographierEnonce}
            onScanner={scannerNatif ? undefined : scannerEnonce}
          />
        )}

        {/* Même règle pendant que le professeur écrit : la dictée arrive
            souvent en flux, et la bulle se remplissait sous la question. */}
        {/* « NORA RÉFLÉCHIT… » TANT QU'ELLE N'A RIEN ÉCRIT — Camara, le
            26/09/2026. Avant de corriger une copie entière, la professeure
            peut réfléchir quarante secondes et plus sans écrire un mot : la
            bulle restait vide, l'enfant croyait que plus rien ne se passait,
            et en reparlant il coupait la réponse qui allait venir. */}
        {/* LA CORRECTION SE PRÉPARE — Camara, le 26/09/2026 : pendant la
            correction d'une copie (tout reçu, pas encore finie), une fenêtre bien
            visible tant que la professeure n'a rien écrit. Elle se ferme
            d'elle-même au premier mot. */}
        <PreparationCorrection
          visible={Boolean(streaming && !reponseEnCours?.trim() && etatCopie?.complet && !etatCopie?.termine)}
          profPrenom={conversation?.profPrenom}
        />

        {streaming && !dicteeEnAttente && (
          <div className="bulle bulle--agent">
            {reponseEnCours?.trim() ? (
              <>
                <Contenu texte={reponseEnCours} onRappelerTableau={setTableauRappele} duProf />
                <span className="curseur" />
              </>
            ) : (
              <span className="bulle__reflexion" role="status">
                {conversation?.profPrenom ?? 'Ton professeur'} réfléchit
                <span className="bulle__points" aria-hidden="true">
                  <span>.</span><span>.</span><span>.</span>
                </span>
              </span>
            )}
          </div>
        )}

        {/* DANS LE FIL, ET NON EN DESSOUS.
            Retour explicite pendant l'écoute : sans lui, l'élève ne sait pas si
            le professeur l'entend et finit par répéter ou abandonner.

            Il vivait sous le fil, en frère. Il lui prenait donc sa hauteur en
            apparaissant, et le bas de la conversation passait sous le bord —
            un message coupé en plein milieu, sans qu'aucun n'ait bougé. Un
            observateur de taille recollait bien le fil, mais après coup, et
            jamais tout à fait : pendant que le professeur écrit, la hauteur du
            contenu change plus vite que le défilement ne rattrape.

            Ici la question ne se pose plus. L'indicateur EST du contenu : il se
            place à la suite du dernier message comme le ferait une bulle, il
            défile avec lui, et il ne peut rien cacher puisqu'il ne recouvre
            rien et ne rogne aucune hauteur. */}
        {/* LE SILENCE DE DICTÉE, DIT À L'ÉCRAN.

            L'élève entend une phrase puis plus rien pendant vingt à quarante
            secondes, selon sa classe. C'est voulu — c'est le temps d'écrire —
            mais rien ne le disait : un enfant croit que ça a planté et clique
            ailleurs, ce qui coupe la dictée.

            Même place que l'indicateur d'écoute, et pour la même raison : il
            est DU CONTENU, à la suite du dernier message. Il défile avec le
            fil, ne recouvre rien et ne rogne aucune hauteur.

            Il passe avant l'écoute : pendant une dictée le micro est fermé,
            les deux ne peuvent pas se présenter ensemble — et si cela
            arrivait, c'est celui-ci qui dit la vérité du moment. */}
        {/* LA COPIE EN COURS, quand la dictée se fait au clavier.

            Elle est DANS LE FIL et non dans un panneau à part : c'est le
            cahier de l'élève, il doit être là où il regarde déjà. Les phrases
            validées s'empilent, numérotées comme des lignes de cahier.

            Rien de tout cela n'est envoyé au professeur avant que l'élève
            rende sa copie — c'est ce qui garantit qu'il ne dit rien pendant la
            dictée. */}
        {/* LE CHOIX DU MODE, POSÉ PAR L'ÉCRAN ET NON PAR LE PROFESSEUR.

            Il apparaît dès qu'une dictée arrive et que l'élève n'a pas encore
            dit comment il écrit. La voix attend ce clic : sans ça, la première
            phrase serait prononcée pendant qu'il cherche son stylo.

            Deux boutons et rien d'autre. Pas de croix, pas d'échappatoire :
            une dictée sans support n'a pas de sens, et laisser fermer la
            question rendrait la voix muette pour toujours. */}
        {/* LA VITESSE, AVANT D'ENTENDRE QUOI QUE CE SOIT.
            La voix attend ce clic, comme elle attend le support d'une dictée :
            entendre le passage une première fois au mauvais débit, c'est
            l'exercice qui commence sans l'élève. */}
        {vitesseEnAttente && (
          <div className="choix-dictee choix-dictee--vitesse">
            {/* « QUE JE PARLE » EN CONVERSATION, « que je lise » ailleurs.
                Le professeur ne lit pas un passage, il discute : lui demander
                à quelle vitesse il va LIRE annoncerait un exercice qui ne
                vient pas. */}
            <p className="choix-dictee__question">
              À quelle vitesse veux-tu que je
              {enConversation ? " parle" : " lise"}
              &nbsp;?
            </p>

            <div className="choix-dictee__boutons">
              {VITESSES.map((vitesse) => (
                <button
                  key={vitesse.cle}
                  type="button"
                  className="btn btn--fantome"
                  onClick={() => choisirVitesseEcoute(vitesse.cle)}
                >
                  {/* LE DESSIN SUFFIT, SANS SA PHRASE — Camara, le 16/09/2026 :
                      « enlève les sous-titres ». Le personnage qui traîne ou
                      qui court dit le débit mieux que « mot à mot », et
                      l'enfant choisit ici en une seconde. La phrase reste sur
                      la page d'accueil, où c'est un parent qui lit. */}
                  <img className="choix-dictee__image" src={vitesse.image} alt="" />
                  {vitesse.libelle}
                </button>
              ))}
            </div>
          </div>
        )}

        {dicteeEnAttente && (
          <div className="choix-dictee">
            <p className="choix-dictee__question">
              Comment veux-tu écrire cette dictée&nbsp;?
            </p>

            <div className="choix-dictee__boutons">
              <button
                type="button"
                className="btn btn--fantome"
                onClick={() => choisirModeDictee('cahier')}
              >
                <img className="choix-dictee__image" src={iconeCahier} alt="" />
                Sur mon cahier
                <small>Tu m’enverras une photo à la fin</small>
              </button>

              <button
                type="button"
                className="btn btn--fantome"
                onClick={() => choisirModeDictee('clavier')}
              >
                <img className="choix-dictee__image" src={iconeClavier} alt="" />
                Au clavier
                <small>Une phrase, puis Entrée</small>
              </button>
            </div>
          </div>
        )}

        {copieDictee && (
          <div className={`copie-dictee${relectureTerminee ? ' copie-dictee--pret' : ''}`}>
            <div className="copie-dictee__entete">
              <span className="copie-dictee__titre">Ta copie</span>
            </div>

            {copieDictee.length === 0 ? (
              <p className="copie-dictee__vide">
                Écris ta première phrase dans le champ en bas.
              </p>
            ) : (
              // Modifiables jusqu'au rendu, avec insertion à sa place —
              // voir `LignesCopie`.
              <LignesCopie lignes={copieDictee} onLignes={setCopieDictee} />
            )}

            {/* LES DEUX GESTES, SOUS LA COPIE — voulu par Camara le 11/09/2026.
                En gris au bout de l'en-tête, personne ne les lisait ; en
                pastilles au-dessus, ils prenaient plus de place que la copie
                et ressemblaient à des boutons. Une ligne lisible, sans forme
                de bouton, là où l'élève regarde quand il se relit : juste
                au-dessus de « Rendre ma copie ». */}
            {copieDictee.length > 0 && (
              <p className="copie-dictee__astuces">
                <span aria-hidden="true">✏️</span> Clique sur une ligne pour la corriger
                <span className="copie-dictee__astuces-sep" aria-hidden="true">·</span>
                <span className="copie-dictee__astuces-plus" aria-hidden="true">＋</span> ajoute une ligne en dessous
              </p>
            )}

            <div className="copie-dictee__actions">
              <button
                type="button"
                className={`btn btn--compact copie-dictee__rendre${
                  relectureTerminee ? ' copie-dictee__rendre--pret' : ''}`}
                onClick={rendreLaCopie}
                disabled={streaming || (copieDictee.length === 0 && !saisie.trim())}
              >
                Rendre ma copie
              </button>

              {/* UNE COPIE VIDE ÉTAIT UN PIÈGE SANS SORTIE.
                  « Rendre ma copie » est désactivé tant qu'aucune ligne n'est
                  écrite — c'est juste. Mais c'était la SEULE sortie : un élève
                  dont la dictée a échoué — rien n'a été prononcé, il en demande
                  une autre — restait avec ce panneau ouvert pour le reste de la
                  séance. Et tant qu'il est ouvert, la question « cahier ou
                  clavier ? » ne se repose plus : l'écran croit que la dictée
                  est toujours la même. */}
              {copieDictee.length === 0 && !saisie.trim() && (
                <button
                  type="button"
                  className="btn btn--fantome btn--compact"
                  onClick={() => setCopieDictee(null)}
                >
                  Annuler
                </button>
              )}
            </div>
          </div>
        )}

        {/* LE TEXTE À RÉDIGER, AU CLAVIER — Camara, le 18/09/2026 : « je veux
            exactement le même système de copie ».

            VOLONTAIREMENT LES MÊMES CLASSES QUE LA DICTÉE, au pixel près :
            un enfant qui a déjà écrit une dictée ici sait déjà s’en servir.
            Seuls les mots changent — « Ton texte » et non « Ta copie », parce
            que ce n’est pas une copie de quelque chose. */}
        {copieEcrite && (
          <div className="copie-dictee">
            <div className="copie-dictee__entete">
              <span className="copie-dictee__titre">Ton texte</span>
            </div>

            {copieEcrite.length === 0 ? (
              <p className="copie-dictee__vide">
                Écris ta première phrase dans le champ en bas.
              </p>
            ) : (
              <LignesCopie lignes={copieEcrite} onLignes={setCopieEcrite} />
            )}

            {copieEcrite.length > 0 && (
              <p className="copie-dictee__astuces">
                <span aria-hidden="true">✏️</span> Clique sur une ligne pour la corriger
                <span className="copie-dictee__astuces-sep" aria-hidden="true">·</span>
                <span className="copie-dictee__astuces-plus" aria-hidden="true">＋</span> ajoute une ligne en dessous
              </p>
            )}

            <div className="copie-dictee__actions">
              <button
                type="button"
                className="btn btn--compact copie-dictee__rendre"
                onClick={rendreMonTexte}
                disabled={streaming || (copieEcrite.length === 0 && !saisie.trim())}
              >
                Envoyer mon texte
              </button>

              {/* LA MÊME SORTIE QUE POUR LA DICTÉE, et pour la même panne :
                  le bouton d’envoi est désactivé tant que rien n’est écrit —
                  c’est juste — mais sans cette porte, un élève qui change
                  d’avis garderait le panneau ouvert pour le reste de la
                  séance. */}
              {copieEcrite.length === 0 && !saisie.trim() && (
                <button
                  type="button"
                  className="btn btn--fantome btn--compact"
                  onClick={() => { setRangEcritRendu(rangEcrit); setCopieEcrite(null); }}
                >
                  Annuler
                </button>
              )}
            </div>
          </div>
        )}

        {/* LE PENDANT DU PANNEAU « RENDRE MA COPIE », POUR LE CAHIER.
            L'élève qui écrit à la main n'a rien à taper : son seul geste de
            fin, c'est la photo. Sans ce bouton il devait le deviner, trouver
            le trombone, et comprendre tout seul qu'une dictée au cahier se
            rend en image. Le professeur, lui, n'a aucun moyen de la réclamer
            de façon fiable — il ne l'a pas fait. */}
        {(cahierOuvert || copieSonEnAttente) && (
          <div className={`copie-dictee${relectureTerminee ? ' copie-dictee--pret' : ''}`}>
            <div className="copie-dictee__entete">
              <span className="copie-dictee__titre">Ta copie</span>
              <span className="copie-dictee__aide">Sur ton cahier</span>
            </div>

            <p className="copie-dictee__vide">
              {relectureTerminee
                ? 'La relecture est finie : prends ta page en photo et envoie-la-moi.'
                : 'Quand tu as fini d’écrire, prends ta page en photo — c’est comme ça que je vois ton orthographe.'}
            </p>

            {/* DEUX BOUTONS, L'UN AU-DESSUS DE L'AUTRE.
                Côte à côte ils se sont déjà disputé la largeur de la carte,
                surtout sur téléphone. Empilés, chacun garde toute sa place. */}
            <div className="copie-dictee__boutons">
              <BoutonPieceJointe
                onFichier={deposer}
                disabled={streaming || seanceTerminee || piecesEnAttente.length >= PIECES_MAX}
                libelle="Envoyer ma copie"
              />

              {/* N'existe que si l'appareil a une caméra : sur un ordinateur
                  qui n'en a pas, ce bouton n'aurait rien à ouvrir. */}
              {cameraDispo && (
                <button
                  type="button"
                  className="btn btn--compact piece-jointe__rendre"
                  onClick={() => cameraRef.current?.ouvrir()}
                  disabled={streaming || seanceTerminee}
                >
                  <span aria-hidden="true">📸</span>
                  <span className="piece-jointe__libelle">Prendre ma copie en photo</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* LA RELECTURE COMPLÈTE SE VOIT, COMME LE SILENCE D'ÉCRITURE.
            Le texte n'est pas affiché — c'est toujours une dictée —, mais
            l'élève doit savoir que ce qu'il entend est la relecture, et
            qu'il peut corriger en même temps. */}
        {relectureDictee === 'en_cours' && !pauseDictee && (
          <div className="dictee-pause">
            <span className="dictee-pause__plume" aria-hidden="true">🔁</span>
            Je te relis toute la dictée : relis-toi et vérifie que tu n’as rien oublié.
          </div>
        )}

        {pauseDictee && (
          <div className="dictee-pause">
            <span className="dictee-pause__plume" aria-hidden="true">✍️</span>
            {attendsDictee
              ? 'Je t’attends. Appuie sur « C’est bon » quand tu as fini.'
              : 'Écris… je reprends dans un instant.'}
          </div>
        )}

        {/* « ATTENDS ! » — Camara, le 01/11/2026. Au cahier, l'écran ne sait
            pas où en est l'enfant : la pause calculée par classe règle le
            rythme, et ce bouton sert quand il est en retard. Au clavier, il
            n'existe pas — c'est Entrée qui dit où il en est. */}
        {/* « REDIS LE MOT » — Camara, le 01/11/2026 : au cahier comme au
            clavier. Un enfant qui n'a pas entendu le mot ne pouvait pas le
            redemander — le micro est coupé pendant la dictée. */}
        {boutonRediteVisible && (
          <div className="dictee-gestes">
            {boutonAttendsVisible && (
              <button
                type="button"
                className={`dictee-attends${attendsDictee ? ' dictee-attends--actif' : ''}`}
                aria-pressed={attendsDictee}
                onClick={basculerAttenteDictee}
              >
                <span className="dictee-attends__icone" aria-hidden="true">{attendsDictee ? '▶️' : '✋'}</span>
                <span>
                  {attendsDictee ? 'C’est bon, continue' : 'Attends !'}
                  <small>
                    {attendsDictee
                      ? (dicteeDeMots ? 'Je dis le mot suivant.' : 'Je dis la phrase suivante.')
                      : 'Je n’ai pas fini d’écrire.'}
                  </small>
                </span>
              </button>
            )}

            <button
              type="button"
              className="dictee-attends dictee-attends--redite"
              onClick={() => lecteurRef.current?.redireLeMot?.()}
            >
              <span className="dictee-attends__icone" aria-hidden="true">🔁</span>
              <span>
                {dicteeDeMots ? 'Redis le mot' : 'Redis la phrase'}
                <small>Je ne l’ai pas bien entendu.</small>
              </span>
            </button>
          </div>
        )}

        {/* LE BANDEAU RESTE PENDANT QUE LE PROFESSEUR PARLE.

            Il ne s’affichait que si le micro était ouvert. En mode sans
            casque, le micro se ferme pendant l’explication : le bandeau
            disparaissait donc, et l’élève se retrouvait sans aucun repère au
            moment précis où il en avait le plus besoin.

            Il reste, et c’est son TEXTE qui change. L’onde continue de
            bouger : ce qu’elle signale, c’est que la séance est vivante, pas
            que le micro est ouvert. */}
        {(ecoute || profParle) && !pauseDictee && relectureDictee !== 'en_cours' && (
          <div className="ecoute-active">
            <span className="ecoute-active__onde"><i /><i /><i /><i /></span>

            {/* UN RETRAIT SILENCIEUX SERAIT PIRE QUE LE DÉFAUT.
                S'il tape et que la voix se tait sans rien dire, il parlerait
                dans le vide sans comprendre pourquoi. On le dit. */}
            {/* « TU PEUX LE COUPER » N’EST DIT QU’À QUI LE PEUT.

                Ce message ne regardait que `micEnPause`, vrai seulement
                quand le mode mains libres tourne. Mains libres éteint et
                haut-parleur choisi, l’élève lisait donc qu’il pouvait
                interrompre le professeur — alors que son micro était fermé.
                Il essaie, rien ne se passe, et il en conclut que le micro
                est cassé.

                La promesse dépend maintenant de sa CAUSE — le choix du
                haut-parleur — et non d’un état qui n’en est qu’une
                conséquence. */}
            {oreilleMorte
              ? 'Petit souci de connexion — je me remets à t’écouter…'
              : ecritAuTableau
              ? 'Le professeur écrit au tableau…'
              : micEnPause || (sansCasque && profParle)
              ? 'Le professeur parle…'
              : profParle && !saisieTapee && !saisie
                ? 'Le professeur parle — tu peux le couper en parlant.'
              : saisieTapee
                ? 'Tu écris — je t’écoute à nouveau dès que le champ est vide.'
                : saisie ? `« ${saisie} »` : 'Je t’écoute…'}
          </div>
        )}
      </div>

      {error && <div className="alert alert--chat">{error}</div>}

      {/* LE PROFESSEUR QUI SE FIGE (04/12/2026) : un message à l'enfant au lieu d'un silence. Dès 5 s sans un octet
          (connexion lente, `profLent`), puis pendant le nouvel essai (`profRevient`) — délais courts voulus par Min's. */}
      {(profRevient || (profLent && streaming)) && (
        <div className="alert alert--chat" role="status">
          {conversation?.profPrenom ?? 'Ton professeur'} revient…
        </div>
      )}
      {relance && !streaming && (
        <div className="alert alert--chat" role="alert">
          {conversation?.profPrenom ?? 'Ton professeur'} ne répond plus. Vérifie ta connexion internet, puis{' '}
          <button
            type="button"
            className="btn btn--compact"
            onClick={() => {
              lecteurRef.current?.reveillerSon?.();
              dispatch(relance);
            }}
          >
            Relancer
          </button>
        </div>
      )}
      {erreurMicro && <div className="alert alert--chat">{erreurMicro}</div>}

      {/* La photo en grand. Une visionneuse et non un nouvel onglet : l'URL
          est un blob local, et l'ouvrir ailleurs sortirait l'élève du cours.
          Un clic n'importe où referme — un enfant ne cherche pas la croix. */}
      {agrandie && (
        <div
          className="visionneuse"
          role="dialog"
          aria-modal="true"
          aria-label={agrandie.nom ?? 'Document'}
          onClick={() => setAgrandie(null)}
        >
          <img src={agrandie.url} alt={agrandie.nom ?? 'Document envoyé'} />
          <button type="button" className="visionneuse__fermer" aria-label="Fermer">
            ×
          </button>
        </div>
      )}

      {scanOuvert && conversation && (
        <ScanMobileModale
          conversationId={conversation.id}
          profPrenom={conversation.profPrenom}
          onRecu={recevoirScan}
          onTermine={terminerScan}
          onFermer={() => {
            setScanOuvert(false);

            // Fermée sans photo : l'étiquette « copie » ne doit pas coller au
            // prochain document envoyé par un autre chemin.
            if (!piecesRef.current.some((p) => p.id)) rolePieceRef.current = null;
          }}
        />
      )}

      {sonBloque && (
        <div className="alert alert--chat">
          Ton navigateur a mis le son en pause. Clique n'importe où et{' '}
          {conversation?.profPrenom ?? 'ton professeur'} se remettra à parler.
        </div>
      )}

      {/* ------------------------------------------------------------------
          LE BLOC DU BAS, D'UN SEUL TENANT — Camara, le 18/09/2026 : « intègre
          dans le bloc la partie détection automatique de voix ».

          L'INTERRUPTEUR FLOTTAIT ENTRE LES DEUX PANNEAUX, posé sur le fond de
          la page, alors qu'il commande le micro qui est juste en dessous. Ce
          qui commande une chose se range avec elle.

          TOUT CE QUI EST ENTRE LES DEUX Y ENTRE AUSSI — l'avertissement de
          dépassement, le forfait épuisé, la fin de séance, les documents en
          attente. Ce sont tous des états de la BARRE : ils disent pourquoi
          elle est grisée, ou ce qui partira avec le prochain envoi.
          ------------------------------------------------------------------ */}
      <div className="chat__bas">
      {/* Interrupteur placé juste au-dessus du micro, pas dans l'en-tête :
          c'est ici que l'élève regarde quand il se demande comment parler. */}
      {vocalDispo && !seanceTerminee && (
        <div className="barre-vocale">
          <button
            type="button"
            className={`bascule ${mainsLibres ? 'bascule--active' : ''}`}
            onClick={basculerMainsLibres}
            role="switch"
            aria-checked={mainsLibres}
          >
            <span className="bascule__piste" aria-hidden="true">
              <span className="bascule__bouton" />
            </span>
            Détection automatique de la voix
          </button>

          <span className="barre-vocale__aide">
            {mainsLibres
              ? 'Parle quand tu veux, le micro se rouvre tout seul.'
              : 'Clique sur le micro pour parler.'}
          </span>

        </div>
      )}

      {/* Un contrôle est en cours. Le professeur l'a annoncé à l'oral, mais un
          enfant qui s'absente deux minutes et revient ne voit rien qui
          distingue un contrôle noté d'un exercice ordinaire. */}
      {/* Le temps est dépassé mais on continue : le dire, sinon l'élève voit
          un chrono à zéro et croit que tout va se couper d'un instant à l'autre. */}
      {depassement && (
        <div
          className={`fin-seance fin-seance--depassement ${
            depasse >= RAB_AVERTISSEMENT ? 'fin-seance--dernier-quart' : ''
          }`}
        >
          {depasse >= RAB_AVERTISSEMENT ? (
            <>
              <strong>Dernières minutes.</strong>
              <span>
                On a déjà bien dépassé l'heure. Termine ta question en cours :
                {' '}{conversation?.profPrenom ?? 'ton professeur'} clôture et te
                donne ta note dans un instant.
              </span>
            </>
          ) : (
            <>
              <strong>Le temps est écoulé, mais on ne coupe pas ton contrôle.</strong>
              <span>
                Termine tranquillement. La séance se fermera quand
                {' '}{conversation?.profPrenom ?? 'ton professeur'} t'aura donné ta note.
              </span>
            </>
          )}
        </div>
      )}

      {/* Forfait épuisé : on l'explique à l'enfant sans le culpabiliser, et on
          renvoie le parent vers l'endroit où il peut agir. Le motif change le
          message — un plafond individuel n'est pas un pot vide. */}
      {quota && <MessageQuota motif={quota} prof={conversation?.profPrenom} />}

      {/* Dire pourquoi la saisie est grisée. Un champ verrouillé sans
          explication se lit comme une panne. */}
      {seanceTerminee && !quota && !streaming && (
        <div className="fin-seance">
          <strong>
            {adieuFait ? 'Vous vous êtes dit au revoir.' : 'La séance est terminée.'}
          </strong>
          <span>
            Tu peux repartir pour {libelleDureeSeance(dureeSeance)}, ou revenir plus tard —
            {conversation?.profPrenom ?? 'ton professeur'} se souviendra d'où
            vous en êtes.
          </span>
        </div>
      )}

      {/* Le document attend AU-DESSUS de la saisie, accroché au message en
          cours d'écriture. Tant qu'il est là, l'élève n'a rien envoyé. */}
      {piecesEnAttente.length > 0 && (
        <div className="pieces-en-attente">
          {piecesEnAttente.map((p) => (
            <VignetteEnAttente
              key={p.cle}
              fichier={p.fichier}
              apercu={p.apercu}
              enCours={p.enCours}
              erreur={p.erreur}
              onRetirer={() => retirerDocument(p.cle)}
            />
          ))}
        </div>
      )}

      {/* « APPUIE ET PARLE », AU CP (12/11/2026) — voir `estCP`. Un gros bouton à deux temps à la place du petit
          micro : un appui ouvre le micro (et fait taire le professeur), un second envoie. */}
      {appuiPourParler && !seanceTerminee && !quota && (
        <div className={`parole-cp${ecoute ? ' parole-cp--ecoute' : ''}`}>
          {ecoute ? (
            <button
              type="button"
              className="parole-cp__bouton parole-cp__bouton--fini"
              onClick={terminerParole}
              disabled={envoiParole}
            >
              <span aria-hidden="true">✅</span> {envoiParole ? 'J’envoie…' : 'J’ai fini'}
            </button>
          ) : (
            <button
              type="button"
              className="parole-cp__bouton"
              onClick={basculerMicro}
              disabled={streaming || enPause}
            >
              <span aria-hidden="true">🎤</span> {streaming ? 'Le professeur parle…' : 'Appuie et parle'}
            </button>
          )}
          <span className="parole-cp__aide" aria-live="polite">
            {ecoute
              ? (envoiParole ? 'J’envoie ta réponse au professeur.' : 'Je t’écoute… Appuie sur « J’ai fini » quand tu as fini.')
              : 'Appuie sur le bouton, puis parle.'}
          </span>
        </div>
      )}

      <form
        className={`chat__saisie ${seanceTerminee ? 'chat__saisie--close' : ''}`}
        onSubmit={soumettre}
        onDrop={auDepot}
        onDragOver={(evenement) => evenement.preventDefault()}
      >
        <BoutonPieceJointe
          onFichier={deposer}
          disabled={streaming || seanceTerminee || piecesEnAttente.length >= PIECES_MAX || copieBloquante}
          enSurbrillance={docDemande && piecesEnAttente.length === 0}
        />

        {/* La caméra pilotée à la voix : une fois allumée, dire « Photo »
            capture et envoie tout seul — la dictée, un schéma, n'importe
            quelle page du cahier à montrer. */}
        <CameraVoix
          ref={cameraRef}
          onErreur={setErreurMicro}
          onPrendre={prendrePhoto}
          enSurbrillance={docDemande}
          // LE MEME ETAT QUE LES TROIS AUTRES — Camara, le 16/09/2026 : en
          // entrant dans un cours, la caméra restait allumée pendant que le
          // trombone, le scanner et le micro étaient estompés. Tous se
          // coupent et se rallument ensemble.
          desactive={streaming || seanceTerminee || copieBloquante}
        />

        {/* LE SCANNER — voulu par Camara le 13/09/2026. Sur ordinateur, un QR
            code : l'enfant photographie sa copie avec son téléphone, sans s'y
            connecter. Sur téléphone ou tablette, un QR code pour soi-même
            n'aurait aucun sens : le bouton ouvre directement l'appareil photo. */}
        {scannerNatif ? (
          <label
            className={`piece-jointe__bouton scanner-mobile__bouton${
              streaming || seanceTerminee || piecesEnAttente.length >= PIECES_MAX || copieBloquante ? ' est-desactive' : ''
            }${docDemande && piecesEnAttente.length === 0 ? ' piece-jointe__bouton--surbrillance' : ''}`}
            title="Scanner un document"
            aria-label="Scanner un document"
          >
            <img src={scannerPng} alt="" className="icone-png" />
            <input
              type="file"
              hidden
              accept="image/*"
              capture="environment"
              disabled={streaming || seanceTerminee || piecesEnAttente.length >= PIECES_MAX || copieBloquante}
              onChange={(evenement) => {
                const fichier = evenement.target.files?.[0];
                evenement.target.value = '';
                if (fichier) deposer(fichier);
              }}
            />
          </label>
        ) : (
          <button
            type="button"
            className={`piece-jointe__bouton scanner-mobile__bouton${
              docDemande && piecesEnAttente.length === 0 ? ' piece-jointe__bouton--surbrillance' : ''
            }`}
            onClick={() => setScanOuvert(true)}
            disabled={streaming || seanceTerminee || piecesEnAttente.length >= PIECES_MAX || copieBloquante}
            title="Scanner un document avec ton téléphone"
            aria-label="Scanner un document avec ton téléphone"
          >
            <img src={scannerPng} alt="" className="icone-png" />
          </button>
        )}

        {vocalDispo && !appuiPourParler && (
          <button
            type="button"
            className={`micro ${ecoute ? 'micro--actif' : ''}`}
            onClick={basculerMicro}
            disabled={streaming || seanceTerminee}
            title={seanceTerminee ? 'Séance terminée' : ecoute ? 'Arrêter' : 'Parler'}
            aria-label={
              seanceTerminee
                ? 'Micro fermé, la séance est terminée'
                : ecoute
                  ? 'Arrêter de parler'
                  : 'Parler au professeur'
            }
          >
            {/* Deux images et non une teinte : celle du micro ouvert est
                orange, celle du micro fermé bleue — c'est ce qu'un enfant
                lit d'un coup d'œil, avant même le halo. */}
            <img src={ecoute ? micOuvertPng : micFermePng} alt="" className="micro__icone" />
          </button>
        )}

        <textarea
          ref={champSaisieRef}
          value={saisie}
          onChange={(evenement) => taper(evenement.target.value)}
          onKeyDown={auClavier}
          onPaste={auCollage}
          // PAS DE CORRECTEUR PENDANT UNE DICTÉE AU CLAVIER. Relevé le
          // 11/09/2026 : « souvrirent » souligné en rouge sous les yeux de
          // l'élève — le navigateur lui montrait sa faute avant qu'il rende
          // sa copie, et la dictée ne mesurait plus rien.
          // ET PAS DAVANTAGE PENDANT UN TEXTE À RÉDIGER : c’est SON
          // orthographe qu’on archive et qu’on corrige. Le navigateur qui la
          // souligne en rouge la lui fait réparer avant l’envoi, et la
          // correction du professeur parlerait ensuite de fautes devenues
          // invisibles — exactement ce que la dictée a appris le 11/09/2026.
          spellCheck={copieDictee === null && copieEcrite === null}
          autoCorrect={copieDictee === null && copieEcrite === null ? 'on' : 'off'}
          autoCapitalize={
            copieDictee === null && copieEcrite === null ? 'sentences' : 'off'
          }
          placeholder={
            quota
              ? 'Séance suspendue — voir le forfait'
              : seanceTerminee
                ? 'Séance terminée — relance une session pour continuer'
                : ecritAuTableau
                ? 'Le professeur écrit au tableau…'
                : streaming
                ? 'Le professeur parle…'
                // Un document joint change l'invite : c'est une incitation à
                // dire ce qui bloque, pas une obligation. L'envoi reste
                // possible sans un mot.
                : piecesEnAttente.some((p) => p.id)
                  ? 'Dis-lui ce qui te bloque'
                  : copieDictee || copieEcrite
                    ? 'Écris la phrase, puis Entrée'
                    : micEnPause
                      ? 'Le professeur parle…'
                      : ecoute
                        ? 'Je t’écoute…'
                        : vocalDispo
                          ? 'Parle, ou écris ici'
                          : 'Écris ton message…'
          }
          disabled={streaming || seanceTerminee}
          rows={2}
          /* La même limite que le serveur, pour qu'elle ne se manifeste jamais
             par une erreur. Sans elle, un élève qui colle un long texte voit
             son message refusé APRÈS l'envoi — il a tout perdu et ne comprend
             pas pourquoi. Ici la frappe s'arrête, ce qui se comprend seul.

             Dix mille caractères, c'est vingt fois la plus longue
             justification qu'un enfant écrira jamais. */
          maxLength={10000}
        />

        <button
          type="submit"
          className="btn btn--compact"
          /* Un document prêt suffit à autoriser l'envoi : montrer sa feuille
             EST un tour de parole. Tant qu'il monte encore, en revanche, le
             bouton reste fermé — partir sans lui enverrait un message vide. */
          disabled={
            streaming
            || seanceTerminee
            || piecesEnAttente.some((p) => p.enCours)
            || (!saisie.trim() && !piecesEnAttente.some((p) => p.id))
          }
        >
          {/* L'AVION DE PAPIER, REPRIS DE LA MAQUETTE DE CAMARA (18/09/2026).
              `aria-hidden` : le bouton dit déjà « Envoyer », et un lecteur
              d'écran qui annoncerait le pictogramme le dirait deux fois. */}
          <span aria-hidden="true">➤</span>
          Envoyer
        </button>
      </form>

      {!vocalDispo && !seanceTerminee && (
        <p className="chat__note-vocal">
          Le micro n'est pas disponible sur ce navigateur. Utilise Chrome ou Edge
          pour parler au professeur.
        </p>
      )}
      </div>
    </section>

      <Ardoise
        lecture={enLecture}
        contenu={contenuTableau}
        copieReference={copieReference}
        tableauxPrecedents={tableauxPrecedents}
        prof={conversation?.profPrenom}
        onMontrer={montrerSurLeTableau}
        // Pas d'image quand le tableau est verrouillé (dictée en cours) ou que l'élève y a rappelé un ancien tableau.
        imageMot={!verrouTableau && tableauRappele === null && !idDicteeAuTableau ? imageAuTableau : null}
      />
    </div>
  );
}
