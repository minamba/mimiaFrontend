import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { chargerReferentiel } from '../lib/actions/referentielActions';
import { chargerEleves } from '../lib/actions/elevesActions';
import { couleurEleve, couleurEleveClaire } from '../lib/couleurEleve';
import { sessionEleve } from '../lib/storage/sessionEleve';
import { enVueParent } from '../lib/storage/vueParent';
import { useVueIllustree } from '../lib/vueIllustree';
import { cycleDuNiveau } from '../lib/niveauCycle';
import { useFichesRevision, useJeuxOuverts, usePodcasts } from '../lib/storage/modeTest';
import {
  getNombreFiches, getEvaluations, getMatieresEleve, getNombreDictees,
  getNombreComprehensionsOrales,
  getNombreExpressionsOrales, getNombreExpressionsEcrites, getControles, getExamen,
} from '../lib/api/elevesApi';
import { estMatiereLangue } from '../lib/matieresLangues';
import { compterRapportsOrientation } from '../lib/api/orientationApi';
import Avatar from './Avatar';
import MotifMatiere from './MotifMatiere';
import Loader from './Loader';
import BoutonAvis from './BoutonAvis';
import MesControles from './MesControles';
import iconeCarte from '../assets/carte.png';
import iconeCalendrier from '../assets/calendrier.png';
import iconeJeux from '../assets/games.webp';
import iconeCahier from '../assets/cahier.webp';
import iconeCasque from '../assets/casque.webp';
import PreparationExamen from './PreparationExamen';
import ControleForm from './ControleForm';
import { ChoixCasque, ChoixDuree } from './OuvertureSeance';
import Tutoriel from './tutoriel/Tutoriel';
import './premierCours.css';
import AvisMobile from './AvisMobile';
import CoursDemonstration from './tutoriel/CoursDemonstration';
import VisiteDemonstration from './tutoriel/VisiteDemonstration';
import { getProfil, marquerTutorielVu } from '../lib/api/profilApi';
import useAncreSection from '../lib/hooks/useAncreSection';
import useAccesForfait, { compteInactif, fichesConsultables, messageForfait } from '../lib/hooks/useAccesForfait';
import useRelectureApresSeance from '../lib/hooks/useRelectureApresSeance';
import PodcastsNonInclus from './podcasts/PodcastsNonInclus';
import { useAffichageEleve } from '../lib/besoins';
import { paletteDeMatiere, sceneDeMatiere } from '../lib/scenesMatieres';
import { avatarEnfant } from '../lib/avatarEnfant';
import FenetreSansForfait from './FenetreSansForfait';
import ExamenBlancForm from './ExamenBlancForm';
import { estPasse } from '../lib/datesExamenBlanc';
import { getExamensBlancs, getTypeExamenBlanc } from '../lib/api/examensBlancsApi';

/**
 * Ce qu'on promet à l'élève pour chaque matière, en une phrase.
 * Un nom de matière seul ne donne envie à personne ; « on lit, on écrit, on
 * raconte » dit à un enfant ce qu'il va faire.
 */
/**
 * La carte d'une matière, et sous elle l'accès à ses fiches de révision.
 *
 * Le lien est en dehors du bouton, pas dedans : un lien imbriqué dans un
 * bouton n'est pas du HTML valide et se comporte mal au clavier. Il ne
 * s'affiche qu'à partir d'une fiche — annoncer « Fiches · 0 » avant le premier
 * cours ne dit rien à personne.
 */
/** La conseillère d'orientation : pas un professeur comme les autres (11/10/2026). */
const estConseillere = (matiere) => matiere?.code === 'ORIENTATION';

function CarteMatiere({
  matiere, onOuvrir, fiches, evaluations, dictees, comprehensionsOrales,
  expressionsOrales, expressionsEcrites, eleveId, rapportsOrientation, repereTuto, mention = null, illustree = false,
}) {
  const total = fiches?.total ?? 0;
  const nouveautes = fiches?.nouveautes ?? 0;
  const notes = evaluations ?? 0;
  const dictTotal = dictees?.total ?? 0;
  const dictNouveautes = dictees?.nouveautes ?? 0;
  const coTotal = comprehensionsOrales?.total ?? 0;
  const coNouveautes = comprehensionsOrales?.nouveautes ?? 0;

  // Les conversations d'expression orale — Camara, le 18/09/2026.
  const eoTotal = expressionsOrales?.total ?? 0;
  const eoNouveautes = expressionsOrales?.nouveautes ?? 0;

  const eeTotal = expressionsEcrites?.total ?? 0;
  const eeNouveautes = expressionsEcrites?.nouveautes ?? 0;

  const contenu = (
    <>
      <span className="matiere-carte__halo" aria-hidden="true" />
      <MotifMatiere code={matiere.code} />

      <span className="matiere-carte__avatar">
        {/* LA CARTE ILLUSTRÉE (vue de l'enfant, 15/11/2026) : le même portrait, en grand. */}
        <Avatar nom={matiere.profAvatar} couleur={matiere.profCouleur} taille={illustree ? 124 : 64} />
      </span>

      <strong className="matiere-carte__titre">{matiere.libelle}</strong>

      {matiere.profPrenom && (
        <span className="matiere-carte__prof">avec {matiere.profPrenom}</span>
      )}

      {/* La phrase vient de la base, avec la matière. Elle était écrite ici,
          et le défaut a fini par arriver : une matière ajoutée partout
          ailleurs débarquait dans cette grille avec un professeur, un motif,
          une couleur — et une phrase vide. Rien ne plantait, rien ne le
          disait. Une matière se décrit maintenant à un seul endroit. */}
      <span className="matiere-carte__promesse">{matiere.promesse ?? ''}</span>

      {/* LA CONSEILLÈRE PENDANT L'ESSAI (Camara, le 15/11/2026) : ouverte, mais « spécifie bien qu'elle est dispo
          uniquement à partir de l'abonnement Solo ». */}
      {mention && <span className="matiere-carte__mention">{mention}</span>}

      <span className="matiere-carte__pied">
        {matiere.active ? (
          <>
            Commencer <span aria-hidden="true">→</span>
          </>
        ) : (
          'Bientôt'
        )}
      </span>
    </>
  );

  // LES CARTES DE PROFESSEURS ILLUSTRÉES — Camara, le 15/11/2026 : la scène de la matière sous le portrait, le cadre et
  // le bouton à ses couleurs (lib/scenesMatieres.js). Vue de l'enfant seulement.
  const habillage = illustree
    ? ` matiere-case--illustree${sceneDeMatiere(matiere.code) ? ' matiere-case--scene' : ''}`
    : '';
  const style = illustree
    ? { '--teinte': matiere.profCouleur, ...paletteDeMatiere(matiere) }
    : { '--teinte': matiere.profCouleur };

  if (!matiere.active) {
    // Un <div> et non un <button> désactivé : rien à activer ici, et un bouton
    // grisé invite quand même au clic. On le sort aussi du parcours clavier.
    const bientot = (
      <div className="matiere-carte matiere-carte--bientot" style={illustree ? undefined : style}>
        <span className="ruban">Bientôt</span>
        {contenu}
      </div>
    );
    return illustree ? <div className={`matiere-case${habillage}`} style={style}>{bientot}</div> : bientot;
  }

  return (
    <div
      className={`matiere-case${estConseillere(matiere) ? ' matiere-case--conseillere' : ''}${habillage}`}
      style={style}
    >
      <button type="button" className="matiere-carte" data-tuto={repereTuto} onClick={onOuvrir}>
        {contenu}
      </button>

      {total > 0 && (
        <Link
          to={`/eleves/${eleveId}/matieres/${matiere.id}/fiches`}
          className={`matiere-fiches ${nouveautes > 0 ? 'matiere-fiches--nouveautes' : ''}`}
        >
          {/* 📚 et non 📄 : la page seule est dessinée blanche, sans couleur
              propre, et disparaît sur la pastille. Les livres portent du rouge,
              du vert et du bleu — ils se lisent à 18 px. */}
          <span className="matiere-fiches__emoji" aria-hidden="true">📚</span>

          {/* Le libellé porte l'information nouvelle quand il y en a une : une
              pastille seule laisse l'enfant deviner ce qu'elle compte. */}
          {nouveautes > 0
            ? `${nouveautes} fiche${nouveautes > 1 ? 's' : ''} à consulter`
            : 'Fiches de révision'}

          <span className="matiere-fiches__compte">
            {nouveautes > 0 ? nouveautes : total}
          </span>
          <span className="matiere-fiches__fleche" aria-hidden="true">→</span>
        </Link>
      )}

      {/* Réservé aux matières de langue : une dictée n'existe qu'en français
          et en langue vivante, la proposer ailleurs n'aurait aucun sens.
          Juste sous les fiches — une troisième teinte, pour la distinguer
          des deux bandeaux voisins d'un coup d'œil. */}
      {estMatiereLangue(matiere.code) && dictTotal > 0 && (
        <Link
          to={`/eleves/${eleveId}/matieres/${matiere.id}/dictees`}
          className={`matiere-fiches matiere-fiches--dictees ${dictNouveautes > 0 ? 'matiere-fiches--nouveautes' : ''}`}
        >
          <span className="matiere-fiches__emoji" aria-hidden="true">✏️</span>
          {dictNouveautes > 0
            ? `${dictNouveautes} dictée${dictNouveautes > 1 ? 's' : ''} à consulter`
            : 'Mes dictées'}
          <span className="matiere-fiches__compte">
            {dictNouveautes > 0 ? dictNouveautes : dictTotal}
          </span>
          <span className="matiere-fiches__fleche" aria-hidden="true">→</span>
        </Link>
      )}

      {/* Même restriction que les dictées : réservé aux matières de langue.
          Juste sous « Mes dictées » — même famille d'archives, une quatrième
          teinte pour la distinguer au coup d'œil des trois autres. */}
      {estMatiereLangue(matiere.code) && coTotal > 0 && (
        <Link
          to={`/eleves/${eleveId}/matieres/${matiere.id}/comprehensions-orales`}
          className={`matiere-fiches matiere-fiches--comprehensions-orales ${coNouveautes > 0 ? 'matiere-fiches--nouveautes' : ''}`}
        >
          <span className="matiere-fiches__emoji" aria-hidden="true">🎧</span>
          {coNouveautes > 0
            ? `${coNouveautes} compréhension${coNouveautes > 1 ? 's' : ''} orale${coNouveautes > 1 ? 's' : ''} à consulter`
            : 'Mes compréhensions orales'}
          <span className="matiere-fiches__compte">
            {coNouveautes > 0 ? coNouveautes : coTotal}
          </span>
          <span className="matiere-fiches__fleche" aria-hidden="true">→</span>
        </Link>
      )}

      {/* LES CONVERSATIONS, juste sous les compréhensions orales : même
          famille, même restriction aux matières de langue, cinquième teinte.

          LES DEUX SE SUIVENT PARCE QU'ON LES CONFOND, et les tenir côte à
          côte est justement ce qui les distingue : au-dessus, ce qu'il a
          ÉCOUTÉ ; ici, ce qu'il a DIT. Camara a dû me le préciser deux fois
          pour que je ne les mélange pas dans le code — un enfant n'aura pas
          cette chance, alors les libellés le disent. */}
      {estMatiereLangue(matiere.code) && eoTotal > 0 && (
        <Link
          to={`/eleves/${eleveId}/matieres/${matiere.id}/expressions-orales`}
          className={`matiere-fiches matiere-fiches--expressions-orales ${eoNouveautes > 0 ? 'matiere-fiches--nouveautes' : ''}`}
        >
          <span className="matiere-fiches__emoji" aria-hidden="true">💬</span>
          {eoNouveautes > 0
            ? `${eoNouveautes} conversation${eoNouveautes > 1 ? 's' : ''} à relire`
            : 'Mes conversations'}
          <span className="matiere-fiches__compte">
            {eoNouveautes > 0 ? eoNouveautes : eoTotal}
          </span>
          <span className="matiere-fiches__fleche" aria-hidden="true">→</span>
        </Link>
      )}

      {/* LES TEXTES ÉCRITS, juste sous les conversations : troisième et
          dernier de la famille, même restriction aux matières de langue.

          LES TROIS SE SUIVENT PARCE QU'ILS SE DISTINGUENT MAL DE LOIN, et
          les tenir côte à côte est ce qui les sépare : ce qu’il a ÉCOUTÉ,
          ce qu’il a DIT, ce qu’il a ÉCRIT. */}
      {estMatiereLangue(matiere.code) && eeTotal > 0 && (
        <Link
          to={`/eleves/${eleveId}/matieres/${matiere.id}/expressions-ecrites`}
          className={`matiere-fiches matiere-fiches--expressions-ecrites ${eeNouveautes > 0 ? 'matiere-fiches--nouveautes' : ''}`}
        >
          <span className="matiere-fiches__emoji" aria-hidden="true">✍️</span>
          {eeNouveautes > 0
            ? `${eeNouveautes} texte${eeNouveautes > 1 ? 's' : ''} à relire`
            : 'Expressions écrites'}
          <span className="matiere-fiches__compte">
            {eeNouveautes > 0 ? eeNouveautes : eeTotal}
          </span>
          <span className="matiere-fiches__fleche" aria-hidden="true">→</span>
        </Link>
      )}

      {/* LES RAPPORTS D'ORIENTATION — la conseillère seule (11/10/2026) : ses
          « fiches » à elle, un rapport par séance. */}
      {estConseillere(matiere) && (rapportsOrientation?.total ?? 0) > 0 && (
        <Link
          to={`/eleves/${eleveId}/rapports-orientation`}
          className={`matiere-fiches matiere-fiches--orientation ${rapportsOrientation.nouveaux > 0 ? 'matiere-fiches--nouveautes' : ''}`}
        >
          <span className="matiere-fiches__emoji" aria-hidden="true">🧭</span>
          {rapportsOrientation.nouveaux > 0
            ? `${rapportsOrientation.nouveaux} rapport${rapportsOrientation.nouveaux > 1 ? 's' : ''} à lire`
            : 'Rapports d’orientation'}
          <span className="matiere-fiches__compte">
            {rapportsOrientation.nouveaux > 0 ? rapportsOrientation.nouveaux : rapportsOrientation.total}
          </span>
          <span className="matiere-fiches__fleche" aria-hidden="true">→</span>
        </Link>
      )}

      {/* Ses copies, à lui. Elles n'étaient visibles que du parent — or c'est
          lui qui les a passées, et revoir ce qu'on a écrit à côté de ce qu'il
          fallait écrire est le moment où la correction rentre vraiment. */}
      {notes > 0 && (
        <Link
          to={`/eleves/${eleveId}/matieres/${matiere.id}/evaluations`}
          className="matiere-fiches matiere-fiches--notes"
        >
          <span className="matiere-fiches__emoji" aria-hidden="true">📝</span>
          Mes évaluations
          <span className="matiere-fiches__compte">{notes}</span>
          <span className="matiere-fiches__fleche" aria-hidden="true">→</span>
        </Link>
      )}
    </div>
  );
}

export default function GrilleMatieres() {
  const { eleveId } = useParams();
  // L'affichage adapté aux besoins particuliers de l'élève (11/10/2026) — voir `lib/besoins.js`.
  const { calme } = useAffichageEleve(eleveId);
  const dispatch = useDispatch();
  const navigate = useNavigate();

  // Revenir d'une page de détail ramène à SA section, pas en haut de la page.
  // L'ancre voyage dans l'adresse du lien de retour — voir le commentaire du
  // crochet, qui explique pourquoi le retour du navigateur ne suffit pas.
  useAncreSection();

  // La durée retenue entre les deux questions. `null` = on en est encore à
  // la première.
  const [dureeChoisie, setDureeChoisie] = useState(null);

  // LE TUTORIEL (02/11/2026) : en cours ou non, et s'il montre le cours de
  // démonstration. La matière de la démonstration survit à la fermeture des
  // deux fenêtres, puisqu'elles se referment pour y entrer.
  const [tutoriel, setTutoriel] = useState(false);
  const [scene, setScene] = useState(null);
  const [demoMatiere, setDemoMatiere] = useState(null);
  const [demoDuree, setDemoDuree] = useState(null);

  // Le référentiel n est plus lu ici : les matières de l élève viennent de sa
  // propre route, et le niveau ne sert plus à filtrer puisque le serveur s en
  // charge. On garde le chargement, que d autres écrans attendent — la liste
  // des matières sert de dictionnaire de libellés dans les fiches et les
  // évaluations.
  const { matieres } = useSelector((state) => state.referentiel);
  const { liste } = useSelector((state) => state.eleves);
  const { estAdmin } = useSelector((state) => state.auth);

  // Relu à chaque rendu, comme dans la barre de navigation : ouvrir ou fermer
  // une session enfant change l'adresse, donc l'écran se remet à jour au bon
  // moment sans qu'on ait à partager un état.
  const enfant = sessionEleve();
  // LA VUE ILLUSTRÉE (en-tête brillant, grandes cartes, cartes de professeurs) : pour l'enfant ET pour le parent
  // dans l'espace de son enfant — Camara, le 16/11/2026 (lib/vueIllustree.js). `enfant` reste pour ce qui dépend
  // du lecteur : textes, « Mes enfants », tutoriel, messages de forfait.
  const illustre = useVueIllustree();

  // Matière choisie, en attente de la durée. Null = aucune fenêtre ouverte.
  const [enAttente, setEnAttente] = useState(null);

  // Compteurs par matière : `{ [matiereId]: { total, nouveautes } }`. Un échec
  // est silencieux — la grille des matières doit s'afficher même sans eux.
  const [fiches, setFiches] = useState({});

  // Nombre d'évaluations par matière : `{ [matiereId]: nombre }`.
  const [notes, setNotes] = useState({});

  // Compteurs de dictées par matière, même forme que `fiches`. Réservé aux
  // matières de langue à l'affichage — voir `estMatiereLangue`.
  const [dictees, setDictees] = useState({});

  // Compteurs de compréhensions orales par matière, même forme et même
  // restriction que `dictees`.
  const [comprehensionsOrales, setComprehensionsOrales] = useState({});

  // Compteurs de conversations d'expression orale, même forme et même
  // restriction que les deux du dessus.
  const [expressionsOrales, setExpressionsOrales] = useState({});
  const [expressionsEcrites, setExpressionsEcrites] = useState({});
  // Les rapports d'orientation, pour la seule carte de la conseillère.
  const [rapportsOrientation, setRapportsOrientation] = useState(null);

  // Les contrôles à venir, avec leur préparation. `null` tant que rien n'est
  // revenu : la section ne s'affiche pas plutôt que d'annoncer « aucun
  // contrôle » le temps d'un aller-retour.
  const [controles, setControles] = useState(null);

  // Le contrôle qu'on s'apprête à préparer, le temps de traverser les deux
  // modales de durée et de casque.
  const [controleEnAttente, setControleEnAttente] = useState(null);

  // Même chose pour l'épreuve d'examen qu'on s'apprête à préparer. Jamais les
  // deux à la fois : une séance n'a qu'un sujet.
  const [epreuveEnAttente, setEpreuveEnAttente] = useState(null);

  // La préparation à l'examen de sa classe, ou `null` s'il n'en passe pas
  // cette année — la section ne s'affiche alors pas du tout.
  const [examen, setExamen] = useState(null);

  // La fenêtre d'ajout d'un contrôle, ouverte SUR PLACE : renvoyer l'enfant
  // vers la page dédiée pour qu'il y reclique était un détour pour rien.
  const [ajoutControle, setAjoutControle] = useState(false);

  // LES EXAMENS BLANCS (23/11/2026) : le libellé du bouton selon la classe (« Brevet blanc », « Bac blanc »… ou
  // null : pas de bouton), ceux à venir (cartes parmi les contrôles), et leur fenêtre d'ajout.
  const [libelleExamenBlanc, setLibelleExamenBlanc] = useState(null);
  const [examensBlancs, setExamensBlancs] = useState([]);
  const [ajoutExamenBlanc, setAjoutExamenBlanc] = useState(false);

  const chargerExamensBlancs = useCallback((vivant = true) =>
    getExamensBlancs(eleveId)
      .then(({ data }) => {
        if (typeof vivant === 'function' ? vivant() : vivant) setExamensBlancs((data ?? []).filter((e) => !estPasse(e)));
      })
      .catch(() => {}),
  [eleveId]);

  useEffect(() => {
    let vivant = true;
    getTypeExamenBlanc(eleveId)
      .then(({ data }) => { if (vivant) setLibelleExamenBlanc(data?.libelle ?? null); })
      .catch(() => {});
    return () => { vivant = false; };
  }, [eleveId]);

  // `useCallback` parce qu'elle est appelée depuis l'effet de chargement ET
  // après un ajout : sans identité stable, l'effet se relancerait à chaque
  // rendu, donc en boucle.
  // `vivant` : un booléen, ou une fonction relue à l'ARRIVÉE de la réponse (relecture après séance, #65).
  // `silencieuse` : une relecture ratée garde la liste affichée — la vider ferait disparaître les cartes (#65 v2).
  const chargerControles = useCallback((vivant = true, { silencieuse = false } = {}) => {
    const encoreLa = () => (typeof vivant === 'function' ? vivant() : vivant);
    // 12 ET NON PLUS 3 (23/11/2026) : au-delà de trois, « Mes contrôles » les fait défiler en carrousel.
    return getControles(eleveId, 'avenir', 12)
      .then(({ data }) => { if (encoreLa()) setControles(data ?? []); })
      .catch(() => { if (encoreLa() && !silencieuse) setControles([]); });
  }, [eleveId]);

  const eleve = liste.find((e) => String(e.id) === String(eleveId));

  // CE QUE L'ENFANT SAIT DE LUI-MÊME, QUAND LE PARENT NE L'A PAS CHARGÉ.
  //
  // `eleve` vient de la liste du PARENT — un appel réservé à son compte, qui
  // n'a jamais lieu dans la session d'un enfant. Le lien « Ma carte » et le
  // « Bonjour {prénom} » étaient posés sur `eleve` seul : pour l'enfant
  // connecté avec son propre code, `liste` reste vide, `eleve` est undefined,
  // et les deux disparaissaient — alors que SA session (`enfant`, voir
  // sessionEleve()) porte déjà son prénom et sa classe.
  //
  // `enfant` ne porte pas le sexe : `couleurEleve` s'en accommode déjà, en
  // retombant sur la teinte neutre — pas de plantage, juste une couleur par
  // défaut là où le parent, lui, voit celle de l'enfant.
  const identite = eleve
    ? {
      id: eleve.id,
      prenom: eleve.prenom,
      niveauLibelle: eleve.niveauLibelle,
      niveauCode: eleve.niveauCode,
      sexe: eleve.sexe,
      avatar: eleve.avatar,
      // Le cycle décide de la porte des jeux — voir `useJeuxOuverts`.
      cycle: eleve.niveauCycle,
    }
    : enfant
      ? {
        id: enfant.eleveId,
        prenom: enfant.prenom,
        niveauLibelle: enfant.niveau,
        niveauCode: enfant.niveauCode,
        sexe: enfant.sexe,
        avatar: enfant.avatar,
        cycle: enfant.cycle,
      }
      : null;

  const portrait = identite
    ? avatarEnfant({ avatar: identite.avatar, sexe: identite.sexe, niveauCode: identite.niveauCode || identite.niveauLibelle })
    : null;

  // LES JEUX S'OUVRENT CYCLE PAR CYCLE — Camara, le 20/09/2026. Trois
  // interrupteurs d'administration, et cet enfant n'est concerné que par
  // celui de son cycle. Éteint, sa porte n'existe simplement pas : ni la
  // carte de son accueil, ni la pastille de la vue de son parent.
  //
  // LE CYCLE VIENT DE LA SESSION, ou de son libellé de classe quand elle est
  // trop ancienne pour le porter — voir `niveauCycle.js`, et surtout la note
  // qui explique pourquoi ce filet n'appelle PAS le serveur.
  const jeuxOuverts = useJeuxOuverts(
    identite?.cycle || cycleDuNiveau(identite?.niveauLibelle),
  );

  // Les fiches de révision de l'élève (14/10/2026) : un interrupteur, pas de cycle.
  const fichesOuvertes = useFichesRevision();
  // LES PODCASTS (15/11/2026) : un interrupteur, comme les fiches.
  const podcastsOuverts = usePodcasts();

  // EN ESSAI, EN PAUSE OU SANS FORFAIT, LA CARTE DES FICHES EST DÉSACTIVÉE
  // (Camara, le 16/10/2026) et dit pourquoi. `false` seulement quand on sait.
  // SAUF EN ESSAI (18/10/2026) : une fiche offerte, la carte mène à la page.
  const {
    ouvert: forfaitOuvert, motif: motifForfait, conseillere: conseillereIncluse, podcasts: podcastsInclus, premierCours,
  } = useAccesForfait(identite?.id);
  // À PARTIR DE SOLO (Camara, le 15/11/2026) : podcasts et conseillère fermés en essai et avec Starter. « Le bouton
  // est visible mais l'utilisateur est bloqué avec un message » : la carte reste, le clic ouvre la fenêtre.
  // null, 'podcasts' ou 'conseillere'.
  const [reserveSolo, setReserveSolo] = useState(null);
  // COMPTE INACTIF (Camara, le 17/11/2026) : sans forfait en cours, le clic sur un professeur (ou sur « Commencer à
  // réviser » un contrôle, ou sur une épreuve) ouvre une fenêtre au lieu de la séance. Jamais pendant le tutoriel : sa
  // démonstration ne lance aucun vrai cours.
  const [sansForfait, setSansForfait] = useState(false);
  const bloqueSansForfait = () => {
    if (!compteInactif({ ouvert: forfaitOuvert, motif: motifForfait }) || tutoriel) return false;
    setSansForfait(true);
    return true;
  };
  const clicPodcasts = (e) => {
    if (podcastsInclus !== false) return;
    e.preventDefault();
    setReserveSolo('podcasts');
  };
  const fichesFermees = !fichesConsultables({ ouvert: forfaitOuvert, motif: motifForfait });
  // FICHES ET PODCASTS SUR LA MÊME LIGNE (Camara, le 15/11/2026), comme « Ma carte » et « Mon calendrier » ;
  // seule, la carte des fiches garde toute la ligne (une demi-carte à côté d'un vide).
  const paire = fichesOuvertes && podcastsOuverts ? ' carte-mienne--paire' : '';

  useEffect(() => {
    if (matieres.length === 0) dispatch(chargerReferentiel());
    if (liste.length === 0) dispatch(chargerEleves());
  }, [dispatch, matieres.length, liste.length]);

  /**
   * Les compteurs des trois bandeaux, rechargés à chaque RETOUR sur la page.
   *
   * Ils ne l'étaient qu'au montage, et une archive écrite pendant que l'onglet
   * était ailleurs — le professeur rédige son compte rendu quelques secondes
   * APRÈS la sortie du cours — n'apparaissait jamais : il fallait un F5 pour
   * la voir. On réécoute donc le retour de l'onglet et le retour du focus.
   */
  useEffect(() => {
    let vivant = true;

    const charger = () => {
      getNombreFiches(eleveId)
        .then(({ data }) => { if (vivant) setFiches(data ?? {}); })
        .catch(() => {});

      getNombreDictees(eleveId)
        .then(({ data }) => { if (vivant) setDictees(data ?? {}); })
        .catch(() => {});

      getNombreComprehensionsOrales(eleveId)
        .then(({ data }) => { if (vivant) setComprehensionsOrales(data ?? {}); })
        .catch(() => {});

      getNombreExpressionsOrales(eleveId)
        .then(({ data }) => { if (vivant) setExpressionsOrales(data ?? {}); })
        .catch(() => {});

      getNombreExpressionsEcrites(eleveId)
        .then(({ data }) => { if (vivant) setExpressionsEcrites(data ?? {}); })
        .catch(() => {});

      // Un seul appel pour toutes les matières, puis un regroupement ici. Le
      // serveur rend les vingt dernières évaluations d'un élève, toutes
      // matières confondues : une route de comptage par matière ne ferait
      // qu'ajouter un aller-retour pour trier vingt lignes.
      getEvaluations(eleveId)
        .then(({ data }) => {
          if (!vivant) return;

          const parMatiere = {};
          (data ?? []).forEach((evaluation) => {
            parMatiere[evaluation.matiereId] = (parMatiere[evaluation.matiereId] ?? 0) + 1;
          });

          setNotes(parMatiere);
        })
        .catch(() => {});

      // DANS `charger` ET PAS DANS SON PROPRE EFFET : c'est ce qui fait
      // remonter la barre de préparation au retour sur l'onglet. Une séance
      // de révision qui vient de se terminer a fait bouger le pourcentage —
      // il doit se voir sans avoir à recharger la page.
      chargerControles(vivant);
      chargerExamensBlancs(vivant);

      // Même raison : une séance de révision fait bouger la barre de l'examen.
      getExamen(eleveId)
        .then(({ data }) => { if (vivant) setExamen(data?.examen ?? null); })
        .catch(() => {});
    };

    charger();

    const auRetour = () => {
      if (document.visibilityState === 'visible') charger();
    };

    document.addEventListener('visibilitychange', auRetour);
    window.addEventListener('focus', charger);

    return () => {
      vivant = false;
      document.removeEventListener('visibilitychange', auRetour);
      window.removeEventListener('focus', charger);
    };
  }, [eleveId, chargerControles, chargerExamensBlancs]);

  // JUSTE APRÈS « QUITTER », LE VERDICT N'EST PAS ENCORE ÉCRIT (signalement #65) : le professeur conclut la séance en
  // arrière-plan, quelques secondes après ce retour. Ni l'onglet ni le focus ne changent dans une navigation interne :
  // la relecture ci-dessus ne repassait pas, et la carte du brevet blanc gardait « Pas encore prêt » jusqu'au F5.
  // Les cartes de « Mes contrôles » (contrôles, examens blancs) et la barre de l'examen se relisent donc en silence
  // pendant la minute et demie qui suit une sortie de séance ; une visite ordinaire ne relit rien de plus.
  // Un échec ne touche à rien (les cartes restent) ; une réponse arrivée après le démontage est ignorée (v2).
  useRelectureApresSeance((vivant) => {
    chargerControles(vivant, { silencieuse: true });
    chargerExamensBlancs(vivant);
    getExamen(eleveId)
      .then(({ data }) => { if (vivant()) setExamen(data?.examen ?? null); })
      .catch(() => {});
  }, eleveId);

  /**
   * Les matières de CET élève, demandées au serveur.
   *
   * LE FILTRAGE ÉTAIT FAIT ICI, ET IL A CÉDÉ.
   * ----------------------------------------
   * La grille recevait toutes les matières et écartait elle-même celles qui ne
   * concernaient pas l'élève, en comparant le rang de sa classe aux bornes de
   * chaque matière. Deux copies de la même règle — une en C#, une ici — et
   * celle-ci portait un défaut : tant que le niveau de l'élève n'était pas
   * connu, elle n'écartait RIEN. C'était assumé, au nom du clignotement évité.
   *
   * Or l'élève arrive d'un autre appel que les matières. Quand il tardait — ou
   * ne venait pas du tout — la grille restait grande ouverte. Un enfant de
   * sixième s'est vu proposer la philosophie, et a pu l'ouvrir.
   *
   * Le serveur connaît l'élève et la règle : c'est lui qui répond. Il n'y a
   * plus de seconde copie, plus de jointure à faire ici, et plus de moment où
   * l'on montre tout faute de savoir.
   *
   * TANT QUE LA RÉPONSE N'EST PAS LÀ, ON N'AFFICHE RIEN. Une grille vide une
   * demi-seconde est sans conséquence ; une grille qui propose l'absurde, non.
   */
  const [siennes, setSiennes] = useState(null);

  useEffect(() => {
    let vivant = true;

    getMatieresEleve(eleveId)
      .then(({ data }) => { if (vivant) setSiennes(data ?? []); })
      .catch(() => { if (vivant) setSiennes([]); });

    return () => { vivant = false; };
  }, [eleveId]);

  const { ouvertes, aVenir } = useMemo(() => ({
    // LA CONSEILLÈRE D'ORIENTATION EN PREMIER — Camara, le 11/10/2026 : « à la
    // place de Nora ». Les autres gardent l'ordre du serveur, décalées d'un rang.
    ouvertes: (siennes ?? [])
      .filter((m) => m.active)
      .sort((a, b) => Number(estConseillere(b)) - Number(estConseillere(a))),

    // « Bientôt » et « pas pour toi » ne sont pas la même chose : le serveur
    // renvoie les matières à venir de SA classe, avec leur drapeau à faux.
    aVenir: (siennes ?? []).filter((m) => !m.active),
  }), [siennes]);

  // LES RAPPORTS D'ORIENTATION, SEULEMENT SI LA CONSEILLÈRE EST LÀ
  // (11/10/2026) : sans sa carte, rien à compter ni à demander au serveur.
  const aLaConseillere = ouvertes.some(estConseillere);

  // LE PROFESSEUR DU TUTORIEL : les maths d'abord, comme l'a demandé Camara ;
  // à défaut, un vrai professeur plutôt que la conseillère d'orientation.
  const matiereTuto = ouvertes.find((m) => m.code === 'MATHS')
    ?? ouvertes.find((m) => !estConseillere(m))
    ?? ouvertes[0]
    ?? null;

  // UNE FOIS PAR COMPTE PARENT — Camara, le 02/11/2026. Jamais pour un enfant
  // connecté avec son code : la décision appartient au compte du parent. Noté
  // « vu » dès le départ : qui ferme l'onglet au milieu ne le subit pas une
  // seconde fois, et garde le bouton. Tout échec laisse simplement la page.
  const pageChargee = siennes !== null;

  useEffect(() => {
    // « Voir comme le parent » : jamais de tuto automatique pour l'admin, ni de « vu » noté au nom du parent.
    if (!pageChargee || enfant || enVueParent()) return undefined;
    let vivant = true;

    Promise.resolve()
      .then(() => getProfil())
      .then(({ data }) => {
        if (!vivant || data?.tutorielVu !== false) return;
        setTutoriel(true);
        marquerTutorielVu().catch(() => {});
      })
      .catch(() => {});

    return () => { vivant = false; };
    // `enfant` est relu à chaque rendu mais ne change pas sans changer de page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageChargee]);

  const finirTutoriel = () => {
    setTutoriel(false);
    setScene(null);
    setDemoMatiere(null);
    setDemoDuree(null);

    // « Passer » peut tomber sur l'une des deux fenêtres ouvertes.
    setEnAttente(null);
    setDureeChoisie(null);
  };

  // LE BOUTON DU 1ER COURS (Reco 2, 07/12/2026) : ferme le tuto s'il est ouvert (c'en est la dernière étape), puis
  // ouvre la même fenêtre de durée que « Commencer ». Après `finirTutoriel` : son `setEnAttente(null)` est remplacé.
  const lancerPremierCours = () => {
    if (tutoriel) finirTutoriel();
    if (!matiereTuto) return;
    setDureeChoisie(null);
    setControleEnAttente(null);
    setEpreuveEnAttente(null);
    setEnAttente(matiereTuto);
  };

  const versLesMatieres = (e) => {
    e.preventDefault();
    document.getElementById('matieres')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // « PRÉCÉDENT » REMET LA FENÊTRE DE L'ÉTAPE RETROUVÉE. En sortant de la démonstration,
  // les deux fenêtres sont déjà refermées : leur matière et leur durée sont restées là.
  // « PASSER L'ÉTAPE » les ferme : on garde les deux, pour pouvoir y revenir.
  const fenetreDuTutoriel = (fenetre) => {
    const matiere = enAttente ?? demoMatiere;
    const duree = dureeChoisie ?? demoDuree;

    setDemoMatiere(matiere);
    setDemoDuree(duree);
    setEnAttente(fenetre ? matiere : null);
    setDureeChoisie(fenetre === 'casque' ? duree : null);
  };

  useEffect(() => {
    if (!aLaConseillere) return undefined;
    let vivant = true;

    compterRapportsOrientation(eleveId)
      .then(({ data }) => { if (vivant) setRapportsOrientation(data ?? null); })
      .catch(() => { /* le pied ne s'affiche pas, rien de plus */ });

    return () => { vivant = false; };
  }, [eleveId, aLaConseillere]);


  if (siennes === null) {
    return <Loader texte="Chargement des matières…" />;
  }

  return (
    // LA VUE DE L'ENFANT, D'APRÈS LA MAQUETTE DE CAMARA (15/11/2026) : « pour la vue des enfants, je veux que ce soit
    // comme ça » — cartes illustrées (`cartes-mienne--illustrees`), en-tête et boutons brillants (`grille--enfant`).
    <section className={`page page--large${illustre ? ' grille--enfant' : ''}`}>
      {/* SUR TÉLÉPHONE, UN MOT À L'ARRIVÉE (12/11/2026) — voir AvisMobile. Jamais par-dessus le tutoriel.
          NI PAR-DESSUS UNE SÉANCE QU'ON OUVRE (bouton « Lancer mon 1er cours », 07/12/2026) : ce bouton est la
          dernière étape du tuto ; son clic fermait le tuto, ce qui démasquait l'astuce (z-index 80) DEVANT la fenêtre
          de durée (50). Sur Android, le parent voyait « Sur ton téléphone » et croyait la page rechargée : aucun cours.
          Masquée tant que la durée ou le casque sont à l'écran ; elle revient si on annule, comme à l'arrivée. */}
      <AvisMobile masque={tutoriel || Boolean(enAttente)} />

      {reserveSolo && (
        <PodcastsNonInclus enfant={Boolean(enfant)} quoi={reserveSolo} onFermer={() => setReserveSolo(null)} />
      )}

      {sansForfait && <FenetreSansForfait onFermer={() => setSansForfait(false)} />}

      {/* DEUX ÉTAPES, ET LA DURÉE D’ABORD. La question du casque tient à
          l’équipement, pas au cours : la poser en premier ferait commencer
          par de l’intendance quelqu’un qui vient travailler. */}
      {tutoriel && (
        <Tutoriel
          onScene={(nom, vue) => setScene(nom ? { nom, vue } : null)}
          onFenetre={fenetreDuTutoriel}
          onFin={finirTutoriel}
          onLancer={lancerPremierCours}
        />
      )}

      {tutoriel && scene?.nom === 'cours' && (
        <CoursDemonstration
          matiere={demoMatiere ?? matiereTuto}
          duree={demoDuree}
          onQuitter={() => setScene(null)}
        />
      )}

      {tutoriel && scene && scene.nom !== 'cours' && (
        <VisiteDemonstration
          scene={scene.nom}
          vue={scene.vue}
          classe={identite?.niveauCode ?? identite?.niveauLibelle}
        />
      )}

      {enAttente && dureeChoisie === null && (
        <ChoixDuree
          matiere={enAttente}
          calme={calme}
          essai={motifForfait === 'essai'}
          onAnnuler={() => setEnAttente(null)}
          estAdmin={estAdmin}
          onValider={setDureeChoisie}
        />
      )}

      {enAttente && dureeChoisie !== null && (
        <ChoixCasque
          matiere={enAttente}
          onAnnuler={() => {
            setDureeChoisie(null);
            setEnAttente(null);
            setControleEnAttente(null);
            setEpreuveEnAttente(null);
          }}
          onRepondre={(casque) => {
            // PENDANT LE TUTORIEL, ON N'ENTRE JAMAIS DANS UN VRAI COURS : il
            // appellerait le professeur et décompterait le forfait. Les
            // fenêtres se referment, et le tutoriel montre la démonstration.
            if (tutoriel) {
              setDemoMatiere(enAttente);
              setDemoDuree(dureeChoisie);
              setEnAttente(null);
              setDureeChoisie(null);
              return;
            }

            navigate(
              `/eleves/${eleveId}/matieres/${enAttente.id}/chat`
              + `?duree=${dureeChoisie}&casque=${casque ? 1 : 0}`
              // Le mode et sa cible voyagent DANS L'ADRESSE, comme la durée
              // et le casque : un rechargement en plein cours ne doit pas
              // faire perdre le sujet de la séance. Sans mode, c'est un cours
              // normal — le professeur ne parle alors d'aucun contrôle ni
              // d'aucun examen.
              + (controleEnAttente ? `&mode=controle&controleId=${controleEnAttente}` : '')
              + (epreuveEnAttente ? `&mode=examen&epreuve=${encodeURIComponent(epreuveEnAttente)}` : ''),
            );
          }}
        />
      )}

      {/* Le seul chemin de retour était le lien de la navbar, qui ne se lit pas
          comme un retour. Même libellé que lui pour qu'on comprenne qu'ils
          mènent au même endroit.

          RIEN DE TOUT ÇA POUR UN ENFANT. « Mes enfants » n'est pas sa page :
          elle appartient au parent, et le filtre des routes la lui refuse de
          toute façon. Lui montrer le lien, c'est lui promettre une porte qui
          se referme — il clique, il est renvoyé, et il ne comprend pas
          pourquoi. Un enfant n'a d'ailleurs pas de « retour » à faire : ses
          matières SONT son point de départ. */}
      {/* SON PORTRAIT EN HAUT DE SA PAGE — Camara, le 17/11/2026 : « au même niveau que le bouton retour “Mes enfants”,
          je veux l'avatar de l'enfant ». Vue illustrée, à droite de la ligne du retour. LE PARENT SEULEMENT (Camara, le
          même jour) : l'enfant entré par son code a déjà son portrait dans la barre du haut. L'avatar choisi par le
          parent, sinon celui par défaut ; rien si aucun ne convient. */}
      {illustre && portrait && !enfant ? (
        <div className="grille-enfant__haut">
          <Link to="/eleves" className="lien-retour">
            <span aria-hidden="true">←</span> Mes enfants
          </Link>
          <img className="grille-enfant__portrait" src={portrait} alt={identite?.prenom ? `Avatar de ${identite.prenom}` : ''} />
        </div>
      ) : !enfant && (
        <Link to="/eleves" className="lien-retour">
          <span aria-hidden="true">←</span> Mes enfants
        </Link>
      )}

      {/* LA CARTE, ACCESSIBLE DEPUIS L ÉCRAN OÙ L ENFANT ARRIVE — CETTE
          VERSION-CI POUR LE PARENT SEULEMENT.

          Enfouie dans un menu, elle ne serait jamais ouverte — or c est le
          seul endroit du produit où il voit ses progrès. Elle est donc ici,
          à portée du premier regard, à côté de « Mes enfants » : le parent
          sait déjà ce qu il cherche, une pastille discrète suffit.

          Un lien et non un bouton : il mène à une page, et la barre
          d adresse doit pouvoir y revenir.

          Sur `identite`, et non `eleve` seul : voir le commentaire à sa
          définition, plus haut — un enfant connecté avec son propre code n a
          pas de `eleve`, mais il a bien une identité.

          LA GRANDE VERSION, POUR L ENFANT, N EST PLUS ICI : voir plus bas,
          après l accueil. Elle passait avant même son prénom, et elle
          dominait visuellement la grille de matières — qui est pourtant la
          vraie tâche de cet écran. On dit bonjour d abord, on propose
          ensuite.

          EN DESSOUS DE « MES ENFANTS », PAS À CÔTÉ : un `<div>` bloc
          suffit à les renvoyer à la ligne suivante, sans toucher au style
          partagé de `.lien-retour` — qui sert aussi de simple bouton de
          retour sur d'autres pages, où il doit rester sur sa ligne. */}
      {/* LES PASTILLES DU PARENT CÈDENT LA PLACE AUX GRANDES CARTES dans la vue illustrée (16/11/2026) : mêmes portes,
          mêmes verrous, mêmes `data-tuto` (le tutoriel du parent les retrouve sur les grandes cartes). */}
      {identite && !enfant && !illustre && (
        <div className="liens-carte">
          {/* LES ILLUSTRATIONS EN BADGE — Camara, le 15/09/2026 : `carte.png` et
              `calendrier.png`, les mêmes que sur la page de l'enfant, à la
              place des emojis. Posées à cheval sur le bord de la pastille. */}
          <Link to={`/eleves/${identite.id}/progression`} className="lien-carte lien-carte--badge" data-tuto="carte">
            <img className="lien-carte__badge" src={iconeCarte} alt="" />
            Ma carte
          </Link>
          <Link to={`/eleves/${identite.id}/calendrier`} className="lien-carte lien-carte--badge" data-tuto="calendrier">
            <img className="lien-carte__badge" src={iconeCalendrier} alt="" />
            Mon calendrier
          </Link>

          {jeuxOuverts && (
          <>
          {/* MES JEUX ICI AUSSI — Camara, le 20/09/2026. Le parent voit la même
              chose que son enfant, en pastilles : trois portes, trois
              pastilles. En laisser une de côté aurait fait croire que les jeux
              lui sont cachés. */}
          {fichesFermees ? (
            <span
              className="lien-carte lien-carte--badge est-verrouille"
              data-tuto="jeux"
              aria-disabled="true"
              title={messageForfait(false, 'cette fonctionnalité')}
            >
              <img className="lien-carte__badge" src={iconeJeux} alt="" />
              Mes jeux · avec un forfait
            </span>
          ) : (
            <Link to={`/eleves/${identite.id}/jeux`} className="lien-carte lien-carte--badge" data-tuto="jeux">
              <img className="lien-carte__badge" src={iconeJeux} alt="" />
              Mes jeux
            </Link>
          )}
          </>
          )}

          {fichesOuvertes && !fichesFermees && (
            <Link to={`/eleves/${identite.id}/mes-fiches`} className="lien-carte lien-carte--badge" data-tuto="fiches">
              <img className="lien-carte__badge" src={iconeCahier} alt="" />
              Mes fiches de révision
            </Link>
          )}
          {podcastsOuverts && !fichesFermees && (
            <Link
              to={`/eleves/${identite.id}/mes-podcasts`}
              className="lien-carte lien-carte--badge"
              data-tuto="podcasts"
              onClick={clicPodcasts}
            >
              <img className="lien-carte__badge" src={iconeCasque} alt="" />
              Mes podcasts
            </Link>
          )}
          {fichesOuvertes && fichesFermees && (
            <span
              className="lien-carte lien-carte--badge est-verrouille"
              data-tuto="fiches"
              aria-disabled="true"
              title={messageForfait(false, 'cette fonctionnalité')}
            >
              <img className="lien-carte__badge" src={iconeCahier} alt="" />
              Mes fiches de révision · avec un forfait
            </span>
          )}
        </div>
      )}

      <div className="grille-matieres__entete">
        <header className="salutation">
          <h1>
            {/* Le prénom porte la couleur d'identité de l'enfant, la même que
                sur sa carte dans la liste. C'est ce qui lui fait reconnaître sa
                page comme la sienne. */}
            {identite ? (
              <>
                <span>Bonjour</span>
                <span
                  className="salutation__prenom"
                  style={{
                    '--teinte': couleurEleve(identite),
                    '--teinte-claire': couleurEleveClaire(identite),
                  }}
                >
                  {identite.prenom}
                </span>
              </>
            ) : (
              <span>Choisis une matière</span>
            )}
            {/* La main 👋 après le prénom est retirée (Camara, le 17/11/2026). */}
          </h1>

          <p className="salutation__ligne">
            {identite && <span className="badge badge--classe">{identite.niveauLibelle}</span>}
            {/* Espace insécable avant « ? » : le point d'interrogation ne
                part jamais seul à la ligne sur un téléphone. */}
            <span>Sur quoi veux-tu travailler aujourd’hui&nbsp;?</span>
          </p>
        </header>

        <div className="grille-matieres__actions">
          {/* Le bouton de thème a rejoint la barre du haut le 15/09/2026 (voir
              Navbar.js) : il n'est plus répété ici. */}
          {/* MÊME FORMULAIRE QUE « MON COMPTE » ET LA PAGE D'ACCUEIL
              (`MonAvis.js`), ouvert ici en fenêtre : c'est la page où
              l'enfant comme le parent passent vraiment, contrairement aux
              deux autres. */}
          <BoutonAvis />

          {/* « VOIR LE TUTO », QUAND ON VEUT — Camara, le 02/11/2026. Il rejoue
              tout, sans toucher à la date qui empêche le lancement automatique. */}
          <button
            type="button"
            className="bouton-tuto"
            data-tuto="revoir"
            onClick={() => setTutoriel(true)}
          >
            <span aria-hidden="true">🎓</span> Voir le tuto
          </button>
        </div>
      </div>

      {/* « TON PREMIER COURS T'ATTEND » — Reco 2, oui de Min's (Telegram 5168, 07/12/2026) : en essai, tant que
          l'enfant n'a jamais fait de cours (le serveur le dit : `premierCours`), un gros bouton sous « Voir le tuto »,
          avant les tuiles. Même action que « Commencer » du professeur du tuto (les maths d'abord). Il termine aussi
          le tuto (dernière étape, `data-tuto="premier-cours"`). Abonné, essai épuisé ou un cours déjà fait : absent. */}
      {premierCours && matiereTuto && (
        <div className="premier-cours" data-tuto="premier-cours">
          <p className="premier-cours__titre">Ton premier cours t’attend</p>
          <button type="button" className="btn premier-cours__bouton" onClick={lancerPremierCours}>
            <span className="premier-cours__libelle">Lancer mon 1er cours</span>
            <span className="premier-cours__offert">(30&nbsp;min offertes)</span>
          </button>
          <p className="premier-cours__prof">
            <span className="premier-cours__avatar" aria-hidden="true">
              <Avatar nom={matiereTuto.profAvatar} couleur={matiereTuto.profCouleur} taille={28} />
            </span>
            <span>Avec {matiereTuto.profPrenom}, en {matiereTuto.libelle?.toLocaleLowerCase('fr-FR')}</span>
          </p>
          <a href="#matieres" className="premier-cours__autre" onClick={versLesMatieres}>
            ou choisis une autre matière plus bas <span aria-hidden="true">↓</span>
          </a>
        </div>
      )}

      {/* LA GRANDE CARTE, POUR L ENFANT — APRÈS L ACCUEIL, PAS AVANT.
          Elle se tenait au-dessus, avant même « Bonjour {prénom} » : la
          première chose lue sur SA page était une invitation à en repartir,
          plus grande et plus colorée que les matières elle-mêmes, qui sont
          pourtant ce que cet écran demande de choisir. Ordre naturel
          maintenant : on l accueille, on lui montre sa carte, puis ses
          matières. */}
      {identite && illustre && (
        <div className="cartes-mienne cartes-mienne--illustrees">
          <Link to={`/eleves/${identite.id}/progression`} className="carte-mienne carte-mienne--carte" data-tuto="carte">
            <MotifMatiere code="CARTE" />
            <span className="carte-mienne__icone-zone">
              <span className="carte-mienne__halo" aria-hidden="true" />
              {/* Des illustrations depuis le 14/09/2026 (Camara), plus des
                  émojis : de la même famille que celles de l'accueil et de
                  « Mes contrôles ». Décoratives : le titre dit tout. */}
              <span className="carte-mienne__icone" aria-hidden="true">
                <img src={iconeCarte} alt="" />
              </span>
            </span>
            <span className="carte-mienne__texte">
              <strong>Ma carte</strong>
              <span>Vois ce que tu as déjà réussi !</span>
            </span>
            <span className="carte-mienne__fleche" aria-hidden="true">→</span>
          </Link>

          <Link to={`/eleves/${identite.id}/calendrier`} className="carte-mienne carte-mienne--calendrier" data-tuto="calendrier">
            <MotifMatiere code="CALENDRIER" />
            <span className="carte-mienne__icone-zone">
              <span className="carte-mienne__halo" aria-hidden="true" />
              <span className="carte-mienne__icone" aria-hidden="true">
                <img src={iconeCalendrier} alt="" />
              </span>
            </span>
            <span className="carte-mienne__texte">
              <strong>Mon calendrier</strong>
              <span>Tes vacances, tes cours, tes évaluations à venir</span>
            </span>
            <span className="carte-mienne__fleche" aria-hidden="true">→</span>
          </Link>

          {/* MES FICHES DE RÉVISION — Camara, le 14/10/2026 : l'enfant importe
              son cours et en tire ses fiches. Une porte à part, comme les jeux :
              ce n'est ni une matière ni un cours avec un professeur. AVANT les
              jeux (16/10/2026) : le travail d'abord, le jeu ensuite. */}
          {/* DÉSACTIVÉE SANS VRAI FORFAIT (16/10/2026) : la carte reste à sa
              place — l'enfant sait que la porte existe —, grisée, et dit ce
              qu'il manque au lieu de mener à une page fermée. */}
          {fichesOuvertes && fichesFermees && (
            <div className={`carte-mienne carte-mienne--fiches est-verrouillee${paire}`} aria-disabled="true" data-tuto="fiches">
              <MotifMatiere code="FICHES" />
              <span className="carte-mienne__icone-zone">
                <span className="carte-mienne__icone" aria-hidden="true">
                  <img src={iconeCahier} alt="" />
                </span>
              </span>
              <span className="carte-mienne__texte">
                <strong>Mes fiches de révision</strong>
                <span>{messageForfait(Boolean(enfant), 'cette fonctionnalité')}</span>
              </span>
              <span className="carte-mienne__fleche" aria-hidden="true">🔒</span>
            </div>
          )}
          {fichesOuvertes && !fichesFermees && (
            <Link to={`/eleves/${identite.id}/mes-fiches`} className={`carte-mienne carte-mienne--fiches${paire}`} data-tuto="fiches">
              <MotifMatiere code="FICHES" />
              <span className="carte-mienne__icone-zone">
                <span className="carte-mienne__halo" aria-hidden="true" />
                <span className="carte-mienne__icone" aria-hidden="true">
                  <img src={iconeCahier} alt="" />
                </span>
              </span>
              <span className="carte-mienne__texte">
                <strong>Mes fiches de révision</strong>
                <span>Importe ton cours, ta fiche est prête en un instant</span>
              </span>
              <span className="carte-mienne__fleche" aria-hidden="true">→</span>
            </Link>
          )}

          {/* MES PODCASTS — Camara, le 15/11/2026 : son cours, raconté par son professeur. Une porte à part, comme les
              fiches ; grisée sans vrai forfait (même règle : l'essai en offre un). */}
          {podcastsOuverts && fichesFermees && (
            <div className={`carte-mienne carte-mienne--podcasts est-verrouillee${paire}`} aria-disabled="true" data-tuto="podcasts">
              <span className="carte-mienne__icone-zone">
                <span className="carte-mienne__icone" aria-hidden="true"><img src={iconeCasque} alt="" /></span>
              </span>
              <span className="carte-mienne__texte">
                <strong>Mes podcasts</strong>
                <span>{messageForfait(Boolean(enfant), 'cette fonctionnalité')}</span>
              </span>
              <span className="carte-mienne__fleche" aria-hidden="true">🔒</span>
            </div>
          )}
          {podcastsOuverts && !fichesFermees && (
            <Link
              to={`/eleves/${identite.id}/mes-podcasts`}
              className={`carte-mienne carte-mienne--podcasts${paire}`}
              data-tuto="podcasts"
              onClick={clicPodcasts}
            >
              <span className="carte-mienne__icone-zone">
                <span className="carte-mienne__halo" aria-hidden="true" />
                <span className="carte-mienne__icone" aria-hidden="true"><img src={iconeCasque} alt="" /></span>
              </span>
              <span className="carte-mienne__texte">
                <strong>Mes podcasts</strong>
                <span>Ton cours raconté par ton professeur, à écouter partout</span>
              </span>
              <span className="carte-mienne__fleche" aria-hidden="true">→</span>
            </Link>
          )}

          {jeuxOuverts && (
          <>
          {/* MES JEUX — Camara, le 20/09/2026. Sous les deux autres et sur
              toute la largeur : c'est une troisième porte, pas une colonne de
              plus. À deux par ligne, elle serait restée orpheline à côté d'un
              vide, et la manette attire assez l'œil pour ne pas avoir besoin
              d'être serrée contre sa voisine.

              LA SEULE CARTE QUI N'EST PAS DU TRAVAIL : sa couleur le dit —
              violet, quand les deux autres portent la sarcelle. */}
          {/* GRISÉE SANS FORFAIT, COMME LES FICHES ET LES PODCASTS — Camara, le 17/11/2026 : la carte reste à sa place,
              grisée, et dit ce qu'il manque au lieu de mener aux jeux. */}
          {fichesFermees ? (
            <div className="carte-mienne carte-mienne--jeux est-verrouillee" aria-disabled="true" data-tuto="jeux">
              <MotifMatiere code="CONSOLE" cote="gauche" />
              <MotifMatiere code="JEUX" />
              <span className="carte-mienne__icone-zone">
                <span className="carte-mienne__icone carte-mienne__icone--jeux" aria-hidden="true">
                  <img src={iconeJeux} alt="" />
                </span>
              </span>
              <span className="carte-mienne__texte">
                <strong>Mes jeux</strong>
                <span>{messageForfait(Boolean(enfant), 'cette fonctionnalité')}</span>
              </span>
              <span className="carte-mienne__fleche" aria-hidden="true">🔒</span>
            </div>
          ) : (
            <Link
              to={`/eleves/${identite.id}/jeux`}
              className="carte-mienne carte-mienne--jeux"
              data-tuto="jeux"
            >
              {/* UN MOTIF DE CHAQUE CÔTÉ : le contenu étant centré, un seul
                  aurait tiré toute la carte vers la droite. Deux dessins
                  DIFFÉRENTS — une console à gauche, une manette à droite : le
                  même répété en miroir se lisait comme une erreur de copie. */}
              <MotifMatiere code="CONSOLE" cote="gauche" />
              <MotifMatiere code="JEUX" />
              <span className="carte-mienne__icone-zone">
                <span className="carte-mienne__halo" aria-hidden="true" />
                <span className="carte-mienne__icone carte-mienne__icone--jeux" aria-hidden="true">
                  <img src={iconeJeux} alt="" />
                </span>
              </span>
              <span className="carte-mienne__texte">
                <strong>Mes jeux</strong>
                <span>Réviser en jouant, quelques minutes suffisent</span>
              </span>
              <span className="carte-mienne__fleche" aria-hidden="true">→</span>
            </Link>
          )}
          </>
          )}
        </div>
      )}

      <ul className="matieres-grille" id="matieres">
        {ouvertes.map((matiere) => (
          <li key={matiere.id}>
            <CarteMatiere
              matiere={matiere}
              /* La durée repart à zéro à chaque ouverture : sans ça, un élève
                 qui annule au casque puis rouvre une AUTRE matière sauterait
                 directement à la seconde question, avec la durée de la
                 précédente. */
              onOuvrir={() => {
                // LA CONSEILLÈRE, À PARTIR DE SOLO (Camara, le 15/11/2026) : sa carte reste visible et normale ;
                // en essai ou avec Starter, le clic ouvre la fenêtre au lieu de la séance.
                if (bloqueSansForfait()) return;
                if (estConseillere(matiere) && conseillereIncluse === false) {
                  setReserveSolo('conseillere');
                  return;
                }
                setDureeChoisie(null);
                setControleEnAttente(null);
                setEpreuveEnAttente(null);
                setEnAttente(matiere);
              }}
              fiches={fiches[matiere.id]}
              evaluations={notes[matiere.id]}
              dictees={dictees[matiere.id]}
              comprehensionsOrales={comprehensionsOrales[matiere.id]}
              expressionsOrales={expressionsOrales[matiere.id]}
              expressionsEcrites={expressionsEcrites[matiere.id]}
              rapportsOrientation={rapportsOrientation}
              eleveId={eleveId}
              illustree={illustre}
              mention={estConseillere(matiere) && motifForfait === 'essai'
                ? 'Pendant l’essai seulement : incluse à partir de l’abonnement Solo'
                : null}
              repereTuto={
                estConseillere(matiere)
                  ? 'conseillere'
                  : (matiere.id === matiereTuto?.id ? 'professeur' : undefined)
              }
            />
          </li>
        ))}
      </ul>

      {/* « PRÉPARER CE CONTRÔLE » PASSE PAR LES MÊMES DEUX QUESTIONS qu'un
          cours ordinaire — durée puis casque : c'est une vraie séance, avec
          son minuteur et son duplex. Seul le sujet est déjà connu. */}
      <MesControles
        eleveId={eleveId}
        controles={controles}
        onPreparer={(controle) => {
          const matiere = ouvertes.find((m) => m.id === controle.matiereId);
          if (!matiere) return;
          if (bloqueSansForfait()) return;

          setDureeChoisie(null);
          setEpreuveEnAttente(null);
          setControleEnAttente(controle.id);
          setEnAttente(matiere);
        }}
        onAjouter={() => setAjoutControle(true)}
        // COMPTE INACTIF (17/11/2026) : pas d'ajout de contrôle sans forfait en cours.
        ajoutFerme={compteInactif({ ouvert: forfaitOuvert, motif: motifForfait })}
        raisonFerme={messageForfait(Boolean(enfant), 'l’ajout de contrôles')}
        examensBlancs={examensBlancs}
        // RÉSERVÉ AUX ABONNÉS (Camara, le 23/11/2026) : visible en essai, mais fermé avec sa raison.
        examenBlanc={libelleExamenBlanc ? {
          libelle: libelleExamenBlanc,
          onAjouter: () => setAjoutExamenBlanc(true),
          desactive: forfaitOuvert === false,
          raison: 'Les examens blancs sont réservés aux abonnés.',
        } : null}
      />

      {/* LA PRÉPARATION À L'EXAMEN, SOUS LES CONTRÔLES — voulue par Camara le
          14/09/2026. Absente des classes qui n'en passent pas cette année.
          Même parcours d'ouverture qu'un contrôle : durée, casque, puis une
          séance dont le professeur connaît le sujet. */}
      <PreparationExamen
        eleveId={eleveId}
        examen={examen}
        onPreparer={(epreuve, matiereEpreuve) => {
          const matiere = ouvertes.find((m) => m.id === matiereEpreuve.matiereId);
          if (!matiere) return;
          if (bloqueSansForfait()) return;

          setDureeChoisie(null);
          setControleEnAttente(null);
          setEpreuveEnAttente(epreuve.code);
          setEnAttente(matiere);
        }}
      />

      {ajoutExamenBlanc && (
        <div className="modale" role="dialog" aria-modal="true" aria-label={libelleExamenBlanc ?? 'Examen blanc'}>
          <div className="modale__boite">
            <ExamenBlancForm
              eleveId={eleveId}
              matieres={ouvertes}
              libelle={libelleExamenBlanc ?? 'Examen blanc'}
              onEnregistre={() => { setAjoutExamenBlanc(false); chargerExamensBlancs(); }}
              onAnnule={() => setAjoutExamenBlanc(false)}
            />
          </div>
        </div>
      )}

      {ajoutControle && (
        <div className="modale" role="dialog" aria-modal="true" aria-label="Ajouter un contrôle">
          <div className="modale__boite">
            <ControleForm
              eleveId={eleveId}
              matieres={ouvertes}
              jour={null}
              onEnregistre={() => { setAjoutControle(false); chargerControles(); }}
              onAnnule={() => setAjoutControle(false)}
            />
          </div>
        </div>
      )}

      {aVenir.length > 0 && (
        <>
          {/* Montrer les matières fermées plutôt que de les taire : un enfant
              qui ne voit que les maths croit que le produit s'arrête là. */}
          <div className="separateur">
            <h2>Bientôt avec toi</h2>
            <p>Ces professeurs préparent leurs cours. Ils arrivent très vite.</p>
          </div>

          <ul className="matieres-grille matieres-grille--bientot">
            {aVenir.map((matiere) => (
              <li key={matiere.id}>
                <CarteMatiere matiere={matiere} />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
