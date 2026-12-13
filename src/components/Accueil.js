import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { login } from '../lib/actions/authActions';
import useCommencerEssai from '../lib/hooks/useCommencerEssai';
import { signalerVisite } from '../lib/storage/visite';
import { useBesoinsParticuliers } from '../lib/storage/modeTest';
import { getEquipe, getAnneeScolaire } from '../lib/api/referentielApi';
import { libelleProgrammes } from '../lib/storage/anneeScolaire';
import Avatar from './Avatar';
import FondCraie from './FondCraie';
import MotifMatiere from './MotifMatiere';
import { murMatiere } from '../lib/couleurMatiere';
import { imageDuMur } from '../lib/mursMatiere';
import AvisClients from './AvisClients';
import FicheProfesseur from './FicheProfesseur';
import Faq from './Faq';
import ApercuParent from './ApercuParent';
import Comparatif from './Comparatif';
import MentionTva from './MentionTva';
import ExercicesLangue from './ExercicesLangue';
import './preuveIllustree.css';
import './parentsIllustre.css';
import './herosIllustre.css';
import './remonteeIllustree.css';
import JeuxApercu from './JeuxApercu';
import BandeauPromo from './BandeauPromo';
import CompteARebours from './CompteARebours';
import ToutCompris from './ToutCompris';
import EncartParrainage, { chiffresParrainage } from './EncartParrainage';
import { getOffres, verifierCode } from '../lib/api/abonnementApi';
import { oublierParrain, parrainMemorise } from '../lib/storage/parrainLien';
import iconeVoix from '../assets/voix.png';
import iconeTableau from '../assets/tableau.png';
import iconeCerveau from '../assets/cerveau.png';
import iconeSuivi from '../assets/suivi.png';
import iconeNoReponse from '../assets/noreponse.png';
import iconeDonnees from '../assets/data.png';
import iconeEnfants from '../assets/many.png';
import iconeAge from '../assets/age.png';
import iconeAdapte from '../assets/suggestion.png';
import portraitMaelle from '../assets/profs/p_orientation.png';
// LA FRISE DU CP À LA TERMINALE — deux illustrations, deux tailles chacune.
//
// DEUX ILLUSTRATIONS : un garçon sur grand écran, une fille sur téléphone
// (Camara, le 23/09/2026). Ce n'est pas la même image redimensionnée, c'est un
// autre dessin — d'où `<picture>` et non un simple `srcset`, qui ne sait
// changer que la définition, jamais le sujet.
//
// DEUX TAILLES : servir les 1250 px à un téléphone qui en affiche 390
// coûterait 170 Ko pour rien, sur la connexion la plus lente des deux.
import friseAccompagnement from '../assets/accompagnement.webp';
import friseAccompagnementPetite from '../assets/accompagnement-760.webp';
import friseAccompagnementFille from '../assets/accompagnement_f.webp';
import friseAccompagnementFillePetite from '../assets/accompagnement_f-760.webp';

/**
 * « TROIS CHOSES QU'UN CHATBOT NE FAIT PAS » EST MASQUÉE — Camara, le
 * 23/09/2026 : « cette section ne sert plus pour l'instant ».
 *
 * UN INTERRUPTEUR PLUTÔT QU'UNE SUPPRESSION, parce que « pour l'instant »
 * veut dire qu'elle peut revenir : repasser cette constante à `true` la
 * remet en place, avec ses trois tuiles et son ancre, sans rien réécrire.
 *
 * UN INTERRUPTEUR PLUTÔT QU'UN BLOC EN COMMENTAIRE, parce que du JSX mis en
 * commentaire sort du champ de tout ce qui relit le code — ni le lint ni le
 * compilateur ne le voient, et il pourrit en silence jusqu'à ne plus
 * fonctionner le jour où on le décommente.
 *
 * L'ANCRE `#methode` SUIT. Deux liens y mènent — « Voir la méthode » sous le
 * héros, « La méthode » au pied de page — et un lien qui ne mène nulle part
 * se remarque tout de suite. Tant que la section est masquée, l'ancre est
 * portée par « Il entraîne votre enfant à l'écrit comme à l'oral », qui
 * démontre la méthode au lieu de l'énoncer et porte d'ailleurs la même
 * étiquette : « Ce qu'un chatbot ne fait pas ».
 */
const MONTRER_METHODE = false;

/**
 * Les quatre mots qui disent le produit, sous la démonstration.
 *
 * Les icônes sont des images depuis le 12/09/2026, à la place des emojis :
 * elles ne dépendent plus de la police du système — c'est ce qui faisait
 * afficher « GB » au lieu d'un drapeau sous Windows, un peu plus bas.
 *
 * `alt` vide, et c'est voulu : le titre est juste en dessous, en toutes
 * lettres. Le décrire une seconde fois ferait répéter chaque item aux
 * lecteurs d'écran.
 */
const PREUVES = [
  {
    icone: iconeVoix,
    titre: 'Une vraie conversation',
    texte: 'Il écoute votre enfant et lui répond en temps réel.',
    halo: true,
  },
  {
    icone: iconeTableau,
    titre: 'Un tableau',
    texte: 'Il écrit ce qui doit être vu pour être compris.',
  },
  {
    icone: iconeCerveau,
    titre: 'Une mémoire',
    texte: 'Il se souvient, d’une séance à l’autre.',
  },
  {
    icone: iconeSuivi,
    titre: 'Un vrai suivi',
    texte: 'Vous recevez son bilan chaque semaine.',
  },
];

/**
 * Les quatre craintes d'un parent, dans l'ordre où elles se présentent.
 *
 * « Il va lui donner les réponses » vient en premier : c'est celle qui fait
 * renoncer. Les icônes sont des images, comme celles de la bande de preuve.
 */
/**
 * DEUX CARTES DE PLUS, SOUS CONDITION — Camara, le 11/10/2026 : « ne plus
 * ajouter de grosses sections à chaque nouvelle fonctionnalité, les faire
 * entrer dans les sections existantes ». Chacune ne paraît que si son module
 * est allumé : la page ne promet jamais ce que l'application cache.
 *   - l'orientation : quand Maëlle est dans l'équipe (le serveur la retire
 *     quand la conseillère est éteinte) ;
 *   - l'apprentissage adapté : quand les besoins particuliers sont ouverts.
 */
const CONFIANCE_ORIENTATION = {
  icone: portraitMaelle,
  portrait: true,
  titre: 'Orientation scolaire',
  // Texte de Camara, le 11/10/2026 : le projet, les forces, et les professeurs
  // qu'elle coordonne (voir ForcesEleve et ProjetPourLesProfesseurs, côté API).
  texte: 'Maëlle construit son projet avec lui, identifie ses forces et ses points à renforcer, puis coordonne ses professeurs pour l’aider à avancer vers son objectif.',
};

const CONFIANCE_ADAPTE = {
  icone: iconeAdapte,
  titre: 'Apprentissage adapté',
  texte: 'Dyslexie, dyscalculie, TDAH : vous le signalez, le professeur adapte sa façon d’expliquer et l’écran s’allège.',
};

const CONFIANCE = [
  {
    icone: iconeNoReponse,
    titre: 'Jamais la réponse toute faite',
    texte: "Impossible de s'en servir pour faire ses devoirs à sa place. C'est le principe.",
  },
  {
    icone: iconeDonnees,
    titre: 'Vos données restent les vôtres',
    texte: 'Hébergement en Europe, conservation limitée, suppression sur simple demande.',
  },
  {
    icone: iconeEnfants,
    titre: 'Un compte, plusieurs enfants',
    texte: 'Vous créez un profil par enfant. Chacun a son professeur, son niveau, son rythme.',
  },
  {
    icone: iconeAge,
    titre: "Adapté à l'âge, pas seulement à la classe",
    texte: "Un élève de 14 ans en 5e n'est pas traité comme un enfant de 11 ans.",
  },
];

/**
 * Séance rejouée en boucle dans le héros.
 *
 * Tout se joue à l'oral — c'est ça le produit. L'écrit n'apparaît que pour ce
 * qui est pénible à dicter : l'énoncé, posé sur l'ardoise pendant que le
 * professeur continue de parler. La démo doit montrer ces deux registres,
 * sinon on croit à un chat de plus.
 */
const SEANCE = [
  {
    role: 'agent',
    texte: 'Salut Emma, moi c’est Nora. Sur quoi tu as envie de travailler ?',
    duree: 2800,
  },
  {
    role: 'eleve',
    texte: 'Les fractions… j’y comprends rien.',
    duree: 2200,
  },
  {
    role: 'agent',
    texte: 'D’accord. Je te donne un exercice pour voir où tu en es — je te l’écris.',
    ardoise: 'Léa a une tarte coupée en 8 parts égales.\nElle en mange 3 parts.\n\nQuelle fraction a-t-elle mangée ?',
    duree: 4200,
  },
  {
    role: 'agent',
    texte: 'Dis-moi comment tu raisonnes pour trouver la fraction.',
    duree: 3000,
  },
];

/**
 * Barres animées : l'indicateur « quelqu'un est en train de parler ».
 *
 * `muettes` les rend invisibles SANS les retirer du flux. Les ôter ferait
 * gagner trente-deux pixels de largeur à la bulle, qui pourrait alors tenir
 * sur une ligne de moins — et toute la page remonterait d'un cran au moment
 * où le professeur cesse de parler.
 */
function Ondes({ variante, muettes = false }) {
  return (
    <span className={`ondes ondes--${variante}${muettes ? ' ondes--muettes' : ''}`}>
      <i /><i /><i /><i /><i />
    </span>
  );
}

function Seance() {
  const [etape, setEtape] = useState(0);

  // Chaque réplique reste affichée le temps qu'il faudrait pour la dire.
  useEffect(() => {
    const courante = SEANCE[Math.min(etape, SEANCE.length - 1)];
    const minuteur = setTimeout(
      () => setEtape((precedent) => (precedent >= SEANCE.length - 1 ? 0 : precedent + 1)),
      courante.duree,
    );
    return () => clearTimeout(minuteur);
  }, [etape]);

  return (
    <div className="demo" aria-hidden="true">
      <div className="demo__barre">
        <Avatar nom="nora" taille={38} parle={SEANCE[etape].role === 'agent'} />
        <span className="demo__prof">
          <strong>Nora</strong>
          <span>Professeure de mathématiques · 6e</span>
        </span>
        <span className="demo__direct">
          <i /> en cours
        </span>
      </div>

      <div className="demo__fil">
        {/*
          TOUTE LA SCÈNE EST MONTÉE DÈS LE DÉPART, MÊME CE QUI N'EST PAS
          ENCORE DIT.

          Les répliques n'apparaissaient qu'au fil de la boucle : la carte
          grandissait de trois cent quarante à cinq cents pixels, puis
          retombait d'un coup au recommencement. Comme elle est dans le flux
          de la page d'accueil, TOUT ce qui la suit sautait avec elle — et
          quelqu'un en train de faire défiler la page voit un site qui
          tressaute, pas une animation.

          Rendues invisibles plutôt qu'absentes, les répliques à venir
          occupent déjà leur place. La carte a donc, en permanence, la taille
          qu'elle aura à la fin — sans avoir à écrire cette hauteur en dur, ce
          qui redeviendrait faux au premier changement de texte ou de largeur
          d'écran.
        */}
        {SEANCE.map((replique, index) => {
          const parle = index === etape;
          const aVenir = index > etape;

          return (
            <div
              key={index}
              className={`demo__tour demo__tour--${replique.role}${
                aVenir ? ' demo__tour--a-venir' : ''
              }`}
            >
              <div
                className={`demo__bulle demo__bulle--${replique.role} ${
                  parle ? 'demo__bulle--parle' : ''
                }`}
              >
                <Ondes variante={replique.role} muettes={!parle} />
                <span>{replique.texte}</span>
              </div>

              {replique.ardoise && (
                <div className="demo__ardoise">
                  <span className="demo__ardoise-titre">Au tableau</span>
                  <pre>{replique.ardoise}</pre>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="demo__pied">
        <span className="demo__micro">
          <i />
        </span>
        Emma parle à Nora, Nora lui répond à voix haute
      </div>
    </div>
  );
}

/** Le graphe de prérequis : la remontée d'une lacune de 6e vers le CM2. */
function Remontee() {
  return (
    <div className="remontee" aria-hidden="true">
      {/* LES ICÔNES DE LA MAQUETTE DE CAMARA (16/11/2026), dessinées en SVG : la carte « ¼ + ½ », deux parts
          égales, la calculatrice. Le reste (cartes lumineuses, flèches vertes) est dans remonteeIllustree.css. */}
      <div className="remontee__noeud remontee__noeud--bloque">
        <span className="remontee__icone">
          <svg viewBox="0 0 48 48">
            <rect x="5" y="9" width="38" height="33" rx="6" fill="#f4f7ff" stroke="#1f3b8a" strokeWidth="2.5" />
            <path d="M5 15a6 6 0 0 1 6-6h26a6 6 0 0 1 6 6v3H5Z" fill="#ff6b7a" stroke="#1f3b8a" strokeWidth="2.5" />
            <text x="15" y="30" fontSize="9" fontWeight="800" fill="#1f3b8a" textAnchor="middle">1</text>
            <path d="M11.5 32.5h7" stroke="#1f3b8a" strokeWidth="1.6" />
            <text x="15" y="40" fontSize="9" fontWeight="800" fill="#1f3b8a" textAnchor="middle">4</text>
            <text x="24" y="36" fontSize="9" fontWeight="800" fill="#1f3b8a" textAnchor="middle">+</text>
            <text x="33" y="30" fontSize="9" fontWeight="800" fill="#1f3b8a" textAnchor="middle">1</text>
            <path d="M29.5 32.5h7" stroke="#1f3b8a" strokeWidth="1.6" />
            <text x="33" y="40" fontSize="9" fontWeight="800" fill="#1f3b8a" textAnchor="middle">2</text>
          </svg>
        </span>
        <span className="remontee__niveau">6e</span>
        <span className="remontee__libelle">Additionner des fractions</span>
        <span className="remontee__etat">bloqué</span>
      </div>

      <div className="remontee__lien"><span /></div>

      <div className="remontee__noeud remontee__noeud--fragile">
        <span className="remontee__icone">
          <svg viewBox="0 0 48 48">
            <circle cx="12" cy="24" r="9.5" fill="#f4f7ff" stroke="#1f3b8a" strokeWidth="2.2" />
            <path d="M12 24V14.5A9.5 9.5 0 0 1 21.5 24Z" fill="#ffa53a" stroke="#1f3b8a" strokeWidth="2" strokeLinejoin="round" />
            <path d="M21.5 22h5M21.5 26h5" stroke="#f4f7ff" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="36" cy="24" r="9.5" fill="#f4f7ff" stroke="#1f3b8a" strokeWidth="2.2" />
            <path d="M36 24V14.5A9.5 9.5 0 0 1 44.2 19.2ZM36 24l8.2-4.8A9.5 9.5 0 0 1 45.5 24Z" fill="#ffa53a" stroke="#1f3b8a" strokeWidth="1.8" strokeLinejoin="round" />
          </svg>
        </span>
        <span className="remontee__niveau">6e</span>
        <span className="remontee__libelle">Fractions égales</span>
        <span className="remontee__etat remontee__etat--fragile">fragile</span>
      </div>

      <div className="remontee__lien"><span /></div>

      <div className="remontee__noeud remontee__noeud--cause">
        <span className="remontee__icone">
          <svg viewBox="0 0 48 48">
            <rect x="9" y="5" width="30" height="38" rx="6" fill="#5aa8ff" stroke="#1f3b8a" strokeWidth="2.5" />
            <rect x="14" y="10" width="20" height="8" rx="2" fill="#dff0ff" stroke="#1f3b8a" strokeWidth="1.8" />
            <g fill="#f4f7ff" stroke="#1f3b8a" strokeWidth="1.6">
              <rect x="14" y="22" width="8" height="7" rx="2" /><rect x="26" y="22" width="8" height="7" rx="2" fill="#ffa53a" />
              <rect x="14" y="32" width="8" height="7" rx="2" /><rect x="26" y="32" width="8" height="7" rx="2" />
            </g>
            <path d="M16.3 25.5h3.4M18 23.8v3.4M28.3 24l3.4 3M31.7 24l-3.4 3M16.3 35.5h3.4M28.3 34.6h3.4M28.3 36.4h3.4" stroke="#1f3b8a" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        </span>
        <span className="remontee__niveau">CM2</span>
        <span className="remontee__libelle">Multiplication posée</span>
        <span className="remontee__etat remontee__etat--cause">la vraie cause</span>
      </div>
    </div>
  );
}

export default function Accueil() {
  const dispatch = useDispatch();
  const { error, authentifie, loading: sessionEnCours } = useSelector((state) => state.auth);
  const besoinsOuverts = useBesoinsParticuliers();

  /**
   * On compte cette venue.
   *
   * ICI ET PAS DANS LE ROUTEUR : c'est la page de découverte. La compter
   * partout ferait entrer dans le chiffre les parents qui ouvrent
   * l'application tous les jours — ce sont des clients, pas des visiteurs, et
   * on sait déjà les compter autrement.
   *
   * Le module se tait de lui-même s'il s'est déjà signalé dans l'heure :
   * quelqu'un qui va voir les tarifs et revient ne compte qu'une fois.
   */
  useEffect(() => { signalerVisite(); }, []);

  /**
   * L'appel à l'action de l'accueil — le même geste que la pilule « Essai
   * gratuit » de l'en-tête mobile : tout est dans `useCommencerEssai`.
   */
  const { essaisOuverts, commencer: seConnecter } = useCommencerEssai();

  const libelleAction = essaisOuverts ? 'Commencer gratuitement' : "S'inscrire maintenant";

  /**
   * L'équipe pédagogique, lue au chargement.
   *
   * PAS PAR REDUX. Le magasin du référentiel sert l'espace connecté et ses
   * appels exigent un jeton ; cette page s'adresse à quelqu'un qui n'en a pas.
   * Un état local et un appel, c'est tout ce dont elle a besoin.
   *
   * UN ÉCHEC NE FAIT RIEN D'AUTRE QUE MASQUER LA SECTION. La page d'accueil
   * est la seule qu'un visiteur non inscrit verra jamais : elle ne doit ni
   * afficher d'erreur, ni cesser de se charger parce qu'une liste de prénoms
   * n'est pas revenue.
   */
  const [equipe, setEquipe] = useState([]);

  // Le professeur dont la fiche est ouverte, ou null. Une seule fiche à la
  // fois, comme le code d'un enfant sur « Vos enfants ».
  const [profOuvert, setProfOuvert] = useState(null);

  // « PROGRAMMES OFFICIELS 2026-2027 », À CÔTÉ DU TITRE — voulu par Camara le
  // 13/09/2026, et JAMAIS écrit en dur : le serveur le calcule avec le
  // référentiel, et le 1er août il passera à l'année suivante tout seul. Le
  // repli local applique la même règle, pour qu'un réseau capricieux ne
  // laisse pas un badge vide ou une année périmée.
  const [programmes, setProgrammes] = useState(() => libelleProgrammes());

  // LE PARRAINAGE (Min's 6391, 11/12/2026) : les réglages publics servis avec la grille (null = éteint, rien ne
  // s'affiche), et le code d'un visiteur arrivé par un lien `?parrain=` (retenu 30 jours, voir parrainLien.js).
  const [reglagesParrainage, setReglagesParrainage] = useState(null);
  const [codeInvite, setCodeInvite] = useState(() => parrainMemorise());
  // PARENT CONNECTÉ (contrôle d'Omar, 11/12/2026) : un abonné qui ouvre un lien de parrainage ne doit pas lire une
  // promesse qu'il ne peut pas obtenir. La pastille attend donc que le serveur accepte le code (le même appel unique
  // que /tarifs) : refus (400) → code oublié, pas de pastille ; panne réseau → pas de pastille, code gardé. Un parent
  // inscrit pour l'essai, pas encore abonné, est un vrai filleul : le serveur accepte son code et il voit la pastille.
  const [inviteAccepte, setInviteAccepte] = useState(false);

  useEffect(() => {
    setInviteAccepte(false);
    if (!authentifie || !codeInvite) return undefined;
    let vivant = true;
    verifierCode(codeInvite)
      .then(() => { if (vivant) setInviteAccepte(true); })
      .catch((echec) => {
        if (echec?.response?.status !== 400) return;
        oublierParrain();
        if (vivant) setCodeInvite('');
      });
    return () => { vivant = false; };
  }, [authentifie, codeInvite]);

  // Visiteur : inchangé (pastille dès qu'un code est retenu), mais seulement une fois la session connue, pour ne pas
  // montrer la pastille une fraction de seconde à un parent connecté avant que sa session soit relue.
  const pastilleInvite = Boolean(codeInvite) && sessionEnCours !== true && (!authentifie || inviteAccepte);

  useEffect(() => {
    let vivant = true;

    getEquipe()
      .then(({ data }) => {
        if (!vivant) return;
        // MINAMBA FERME LA GRILLE — Camara, le 16/09/2026 : « change la position
        // de Minamba avec Jeanne ». L'ordre du serveur (celui des matières)
        // plaçait la NSI avant l'EPPCS et les arts ; seul l'affichage de
        // l'équipe change, pas l'ordre de la grille des matières. Le tri est
        // stable : les autres gardent leur place.
        const ordre = [...(data ?? [])].sort(
          (a, b) => Number(a.avatar === 'minamba') - Number(b.avatar === 'minamba'),
        );
        setEquipe(ordre);
      })
      .catch(() => { /* section masquée, rien à dire au visiteur */ });

    // Dans une promesse : même une erreur immédiate de l'appel ne doit pas casser la page d'accueil.
    Promise.resolve().then(() => getOffres())
      .then(({ data }) => { if (vivant) setReglagesParrainage(data?.parrainage ?? null); })
      .catch(() => { /* ni encart ni pastille : rien à dire au visiteur */ });

    getAnneeScolaire()
      .then(({ data }) => { if (vivant && data?.libelle) setProgrammes(data.libelle); })
      .catch(() => { /* le repli local est déjà affiché */ });

    // Le drapeau évite d'écrire dans un composant démonté : quelqu'un qui
    // clique sur « Commencer » pendant le chargement quitte la page avant la
    // réponse.
    return () => { vivant = false; };
  }, []);

  return (
    <>
      {/* HORS DE `.landing`, ET C’EST TOUTE LA DIFFÉRENCE.

          Le visuel doit courir d’un bord à l’autre de l’écran. Placé dans
          `.landing` — une colonne de 1 180 px avec 28 px de marge — il
          s’arrêtait à un huitième de l’écran de chaque côté, et on voyait
          deux bandes sombres encadrer une image censée être pleine largeur.

          Le sortir du conteneur plutôt que le déborder au `calc(-50vw)` :
          `100vw` compte la barre de défilement, donc cette astuce ajoute
          une quinzaine de pixels de débordement horizontal sur Windows —
          et une barre de défilement horizontale sur toute la page d’accueil.

          AVANT LE HÉROS, ET SEULEMENT SUR CETTE PAGE. Avant, parce qu’une
          promotion placée sous le héros n’est vue que par ceux qui font
          défiler — et ce sont ceux qui étaient déjà convaincus. Seulement
          ici, parce qu’un parent venu travailler avec son enfant n’a pas à
          voir une remise sur chaque écran.

          Ne rend RIEN quand il n’y a pas de promotion en cours, ce qui est
          l’état ordinaire du site. */}
      {/* LE BANDEAU DE L'OFFRE, JUSTE SOUS LA BARRE (Camara, 03/12/2026) : une bande fine, au-dessus du visuel et du
          héros, au lieu de la grande carte qui cachait l'affiche des saisons. */}
      <CompteARebours />

      <BandeauPromo />

      <div className="landing">

        {/* ----------------------------------------------------------- héros */}
        <section className="heros">
          <FondCraie />

          <div className="heros__texte">
            {/* LE TITRE PART DU PROBLÈME DU PARENT, PAS DE LA CATÉGORIE.
                Personne ne cherche « des cours particuliers d'une nouvelle
                ère » : on cherche parce qu'un enfant bloque, que les notes
                tombent, et qu'on ne sait plus comment l'aider. La formule de
                marque reste, mais au-dessus — elle signe, elle ne vend pas. */}
            {/* Lauriers et deuxième ligne dorée : visibles sur l'affiche Classique en mobile seulement
                (maquette de Camara, 03/12/2026) ; ailleurs, l'étiquette reste d'une seule ligne. */}
            <span className="etiquette">
              <svg className="etiquette__laurier" viewBox="0 0 24 40" aria-hidden="true"><path d="M18 38C8 32 4 22 6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /><path d="M7 12c-4-1-6-4-6-7 4 0 6 3 6 7zM6 20c-4 0-6-3-6-6 4 0 6 2 6 6zM8 28c-4 1-7-1-8-4 4-1 7 1 8 4zM8 12c3-2 6-2 8 0-3 2-6 2-8 0zM8 20c3-2 6-2 8 0-3 2-6 2-8 0zM11 28c3-1 6 0 7 2-3 1-6 0-7-2z" fill="currentColor" /></svg>
              Le professeur particulier <span className="etiquette__suite">d'une nouvelle ère</span>
              <svg className="etiquette__laurier etiquette__laurier--droite" viewBox="0 0 24 40" aria-hidden="true"><path d="M18 38C8 32 4 22 6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /><path d="M7 12c-4-1-6-4-6-7 4 0 6 3 6 7zM6 20c-4 0-6-3-6-6 4 0 6 2 6 6zM8 28c-4 1-7-1-8-4 4-1 7 1 8 4zM8 12c3-2 6-2 8 0-3 2-6 2-8 0zM8 20c3-2 6-2 8 0-3 2-6 2-8 0zM11 28c3-1 6 0 7 2-3 1-6 0-7-2z" fill="currentColor" /></svg>
            </span>

            <h1>
              Votre enfant bloque&nbsp;?
              <br />
              Son professeur cherche <em>pourquoi</em>.
            </h1>

            {/* LE BADGE DES PROGRAMMES, JUSTE SOUS LE TITRE. Essayé sous les
                boutons le 14/09/2026, puis remis ici par Camara : il y perdait
                sa visibilité. Une bulle qui respire — pas un clignotement :
                elle attire l'œil une fois, puis se tient tranquille. Le
                drapeau est dessiné en CSS, pas en emoji : l'emoji 🇫🇷
                s'affiche « FR » en lettres sur Windows, qui n'a pas de
                drapeaux. */}
            <span className="hero__programmes" data-testid="badge-programmes">
              <span className="hero__drapeau" aria-hidden="true" />
              {programmes}
              <svg className="hero__bouclier" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                <path d="m8.5 12 2.5 2.5 4.5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>

            {/* LES TROIS ATOUTS EN CARTES — maquette mobile de Camara (03/12/2026), affiche Classique seulement :
                cachés partout ailleurs (App.css), où le pitch juste dessous dit la même chose. */}
            <ul className="heros__atouts" aria-hidden="true">
              <li>
                <svg viewBox="0 0 32 32"><path d="M4 7a4 4 0 0 1 4-4h11a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4h-7l-5 4v-4a4 4 0 0 1-3-4Z" fill="none" stroke="#4fd8ff" strokeWidth="2.2" strokeLinejoin="round" /><circle cx="9.5" cy="10" r="1.4" fill="#4fd8ff" /><circle cx="13.5" cy="10" r="1.4" fill="#4fd8ff" /><circle cx="17.5" cy="10" r="1.4" fill="#4fd8ff" /><path d="M25 12a4 4 0 0 1 3 4v5a4 4 0 0 1-3 4v3l-4-3h-3" fill="none" stroke="#ffb31a" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                <span>Échanges<br />en temps réel</span>
              </li>
              <li>
                <svg viewBox="0 0 32 32"><rect x="4" y="18" width="5" height="10" rx="1" fill="#4fd8ff" /><rect x="11.5" y="13" width="5" height="15" rx="1" fill="#4fd8ff" /><rect x="19" y="9" width="5" height="19" rx="1" fill="#4fd8ff" /><path d="M4 13 12 6l5 4 9-7m0 0h-5m5 0v5" fill="none" stroke="#ffb31a" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                <span>Identifie<br />les difficultés</span>
              </li>
              <li>
                <svg viewBox="0 0 32 32"><circle cx="15" cy="17" r="11" fill="none" stroke="#4fd8ff" strokeWidth="2.2" /><circle cx="15" cy="17" r="6" fill="none" stroke="#4fd8ff" strokeWidth="2.2" /><circle cx="15" cy="17" r="2" fill="#4fd8ff" /><path d="m15 17 12-12m0 0h-4m4 0v4" fill="none" stroke="#ffb31a" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                <span>Suit<br />les progrès</span>
              </li>
            </ul>

            {/* « IL LUI PARLE » RESTE EN GRAS CORAIL — c'est l'argument que
                Camara tenait à mettre en avant le 12/09/2026, et le seul que
                cette page ne peut pas prouver d'elle-même : la démonstration
                à côté le montre, mais elle ne peut pas se faire entendre. */}
            {/* TOUTE UNE ÉQUIPE, PAS UN PROFESSEUR — Camara, le 19/10/2026 :
                « on dirait qu'on a qu'un prof alors que c'est toute une équipe
                pédagogique ». Courte : une seule phrase. */}
            <p className="heros__pitch">
              Une équipe de professeurs particuliers qui{' '}
              <strong>échangent en temps réel</strong> avec votre enfant
              {/* Raccourcie sur téléphone en Cyber Week (Camara, 03/12/2026) : la phrase s'arrête à « votre enfant. »,
                  pour que « Voir la méthode » tienne dans le premier écran. */}
              <span className="heros__pitch-suite">, identifient ses difficultés et suivent ses progrès</span>.
            </p>

            {error && <div className="alert alert--heros">{error}</div>}

            <div className="heros__actions">
              <button type="button" className="btn btn--principal" onClick={seConnecter}>
                {libelleAction}
                <span className="heros__fleche" aria-hidden="true"> →</span>
              </button>
              <a className="btn btn--fantome" href="#ce-qui-nous-distingue">
                <svg className="heros__lecture" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M10 8.5v7l6-3.5-6-3.5Z" fill="currentColor" /></svg>
                Voir la méthode
              </a>
            </div>

            {/* CE QUI LÈVE LE RISQUE, SOUS LE BOUTON ET NULLE PART AILLEURS.
                Les trois sont vrais : l'offre d'essai ne porte aucun
                identifiant de paiement — donc aucune carte n'est demandée
                pour essayer — et aucune formule n'engage sur la durée. */}
            <p className="heros__note">
              30 minutes offertes · Sans carte bancaire · Du CP à la Terminale
            </p>

            {/* LA PASTILLE DE L'INVITÉ (11/12/2026) : seulement avec un code de parrain retenu ET le parrainage ouvert. Sous la ligne
                « 30 minutes offertes », comme sur la planche validée (revues/2026-12-11-0045-…/source). */}
            {pastilleInvite && chiffresParrainage(reglagesParrainage) && (
              <p className="heros__invite" data-testid="pastille-invite">
                <svg className="heros__invite-icone" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFA51F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="8" width="18" height="4" rx="1" /><path d="M12 8v13" /><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" /><path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5" /></svg>
                <span>
                  Invité par un parent abonné&nbsp;:{' '}
                  <b>−{chiffresParrainage(reglagesParrainage).y}&nbsp;% sur votre 1er mois</b> après l'essai gratuit.
                </span>
              </p>
            )}
          </div>

          <div className="heros__visuel">
            <Seance />
          </div>
        </section>

        {/* ------------------------------------------------------- la preuve
            QUATRE MOTS POUR DIRE LE PRODUIT, JUSTE SOUS LA DÉMO. Le bandeau
            portait trois chiffres — 12 niveaux, 24/7, 1 compte — tous déjà
            dits ailleurs : l'étiquette du héros, son pitch, le bloc des prix.
            À cette place, ce qu'un parent a besoin de comprendre n'est pas un
            chiffre, c'est ce que fait le professeur.

            « 1 seul abonnement pour toute la fratrie » a disparu avec eux, et
            ce n'est pas un regret : c'était vrai du COMPTE, faux du prix, et
            le bloc des tarifs le démentait deux écrans plus bas. */}
        <section className="preuve">
          {PREUVES.map((preuve) => (
            <div key={preuve.titre} className="preuve__item">
              <img
                className={`preuve__icone${preuve.halo ? ' preuve__icone--halo' : ''}`}
                src={preuve.icone}
                alt=""
              />
              <strong className={preuve.halo ? 'preuve__titre--halo' : undefined}>
                {preuve.titre}
              </strong>
              <span>{preuve.texte}</span>
            </div>
          ))}
        </section>

        {/* ---------------------------------------------------------- méthode */}
        {/* Masquée depuis le 23/09/2026 — voir `MONTRER_METHODE` en tête de
            fichier pour la raison et la façon de la remettre. */}
        {MONTRER_METHODE && (
        <section className="methode" id="methode">
          <header className="section__entete">
            <span className="etiquette etiquette--sombre">La méthode</span>
            <h2>Trois choses qu'un chatbot ne fait pas</h2>
          </header>

          <div className="methode__grille">
            <article className="tuile">
              <span className="tuile__num">01</span>
              <h3>Un professeur, pas un outil</h3>
              <p>
                Nora en maths, Adrien en français. Ils ont un prénom, un visage, et
                se souviennent de votre enfant. Ils lui parlent à voix haute, et
                écrivent au tableau ce qui doit être écrit — un calcul, un énoncé.
                Exactement comme en vrai.
              </p>
            </article>

            <article className="tuile">
              <span className="tuile__num">02</span>
              <h3>Il diagnostique avant d'expliquer</h3>
              <p>
                Avant la moindre explication, il demande ce que votre enfant a déjà
                essayé. Une seule question à la fois. On ne soigne pas ce qu'on n'a
                pas identifié.
              </p>
            </article>

            <article className="tuile">
              <span className="tuile__num">03</span>
              <h3>Il remonte à la vraie lacune</h3>
              <p>
                Un blocage en 4e vient rarement de la 4e. Notre graphe de compétences
                relie chaque notion à ses prérequis, jusqu'au primaire s'il le faut.
              </p>
            </article>
          </div>
        </section>
        )}

        {/* LA DICTÉE ET L'ÉCOUTE, MONTRÉES. C'est ce qu'aucun chatbot ne fait,
            et ça ne se raconte pas : la correction affichée ici est rendue par
            le composant du produit lui-même.

            ELLE RECUEILLE L'ANCRE `#methode` tant que la section « Trois
            choses qu'un chatbot ne fait pas » est masquée, pour que les deux
            liens qui y mènent continuent d'aboutir. Voir `MONTRER_METHODE`. */}
        <ExercicesLangue id={MONTRER_METHODE ? undefined : 'methode'} />

        {/* ------------------------------- du CP à la Terminale, en une image */}
        {/* PLACÉE ICI, ET PAS AILLEURS. À ce point de la page, le parent sait
            ce qu'est Mimia et en quoi ce n'est pas un chatbot ; il vient de
            voir comment on y travaille l'écrit et l'oral. L'image lui apporte
            alors une idée neuve — ce n'est pas un dépannage de devoirs, c'est
            un accompagnement qui dure — et elle enchaîne naturellement sur
            « qui accompagne l'enfant », juste dessous. Plus haut, il ne sait
            pas encore pourquoi il devrait s'y intéresser ; plus bas, après les
            jeux, elle arriverait trop tard.

            LE TITRE EST EN HTML, ET PLUS DANS L'IMAGE — Camara a redonné le
            fichier sans son lettrage le 23/09/2026. C'est mieux ainsi, et pas
            seulement par commodité : un titre dessiné n'est lu ni par Google
            ni par un lecteur d'écran, il ne se recherche pas, il ne se
            sélectionne pas, et il rétrécit avec l'image jusqu'à devenir
            illisible sur un téléphone. En HTML, il reste net à toutes les
            tailles et se plie au texte de la page.

            CENTRÉ, contrairement aux autres sections : l'image l'est, et un
            titre calé à gauche au-dessus d'une composition symétrique se lit
            comme un décalage. */}
        <section className="accompagnement" aria-labelledby="accompagnement-titre">
          <header className="accompagnement__entete">
            <span className="etiquette">Toute sa scolarité</span>
            <h2 id="accompagnement-titre">
              Un seul compagnon, <em className="titre-accent">du CP à la Terminale</em>
            </h2>
            {/* « IL » OU « ELLE », SELON LE DESSIN AFFICHÉ — Camara, le
                23/09/2026. C'est un garçon sur grand écran, une fille sur
                téléphone : une phrase qui dirait « il » sous une illustration
                de fille se remarquerait aussitôt, et donnerait l'impression
                d'un texte écrit pour une autre image.

                DEUX MOTS DANS LE DOCUMENT, UN SEUL À L'ÉCRAN. Le pronom seul
                est dédoublé, pas la phrase : c'est le CSS qui montre celui qui
                va avec l'image, à la même borne que `<picture>`.

                PAS DE `content` EN CSS pour écrire le mot : un texte généré
                ainsi n'est pas sélectionnable, ne se traduit pas, et plusieurs
                lecteurs d'écran l'ignorent. Ici les deux mots sont de vrais
                mots, et celui qu'on cache l'est par `display: none`, que les
                lecteurs d'écran sautent comme le fait l'œil. */}
            <p>
              <span className="accompagnement__pronom--bureau">Il</span>
              <span className="accompagnement__pronom--mobile">Elle</span>
              {' '}grandit, Mimia l’accompagne à chaque étape de sa scolarité.
            </p>
          </header>

          <div className="accompagnement__visuel">
            {/* `width` et `height` SONT CEUX DU FICHIER, et ils ne sont pas
                décoratifs : sans eux le navigateur ne connaît la place à
                réserver qu'une fois l'image arrivée, et toute la page saute au
                moment où elle s'affiche. C'est ce que Google mesure sous le
                nom de « décalage de mise en page ».

                `loading="lazy"` parce qu'elle est sous la ligne de flottaison :
                elle ne doit pas retarder ce que le visiteur voit en arrivant. */}
            <picture>
              {/* LA FILLE SUR TÉLÉPHONE, LE GARÇON SUR GRAND ÉCRAN. Le
                  navigateur ne télécharge que celle qu'il retient : la
                  seconde ne coûte rien à qui ne la voit pas.

                  MÊME BORNE QUE LE CSS (760 px), et il faut qu'elles restent
                  d'accord : c'est à cette largeur que le bloc passe pleine
                  page et que les libellés changent de position. Deux bornes
                  différentes donneraient une bande où les mots d'une image
                  se placeraient sous les icônes de l'autre. */}
              <source
                media="(max-width: 760px)"
                srcSet={`${friseAccompagnementFillePetite} 760w, ${friseAccompagnementFille} 1250w`}
                sizes="100vw"
              />
              <img
                className="accompagnement__frise"
                src={friseAccompagnement}
                srcSet={`${friseAccompagnementPetite} 760w, ${friseAccompagnement} 1250w`}
                sizes="min(1250px, 92vw)"
                width="1250"
                height="711"
                loading="lazy"
                decoding="async"
                alt="Le même élève dessiné à cinq âges le long d’une frise : CP, CM2, 6e, 3e, Terminale."
              />
            </picture>

            {/* LES QUATRE LIBELLÉS, EN HTML SOUS LES ICÔNES DE L'IMAGE —
                Camara, le 23/09/2026. Le fichier porte les pictogrammes mais
                plus leurs mots ; seuls, ils n'énonçaient rien.

                POURQUOI EN TEXTE PLUTÔT QUE REDESSINÉS DANS L'IMAGE : ils
                restent nets à toutes les tailles — sur un téléphone, un
                lettrage de cette hauteur tomberait sous six pixels —, ils se
                lisent, se traduisent, s'indexent, et se corrigent sans
                repasser par un outil de dessin.

                LES POSITIONS SONT MESURÉES, PAS ESTIMÉES. Chaque valeur est
                le centre réel d'une icône dans son fichier, relevé en comptant
                les pixels opaques du bandeau du bas, colonne par colonne.
                Elles ne sont pas régulières — l'illustration n'a pas espacé
                les icônes également — et c'est pour ça qu'une simple grille de
                quatre colonnes aurait décalé chaque mot de sa figure.

                DEUX JEUX, PARCE QUE DEUX DESSINS. `--x` pour l'image du
                garçon (grand écran), `--xm` pour celle de la fille
                (téléphone) : le CSS bascule de l'un à l'autre à la même borne
                que `<picture>`. Les icônes ne tombent pas aux mêmes endroits
                d'un dessin à l'autre — jusqu'à cinq points d'écart sur la
                quatrième, soit une cinquantaine de pixels.

                DESSINS DU 13/12/2026 : hero_class2.png (garçon, 1662 × 946) et fille_class.png (fille, 1672 × 941).
                SI UNE IMAGE CHANGE, SES QUATRE NOMBRES MENTENT. Ils sont à
                remesurer, et le décalage se voit tout de suite à l'écran. */}
            <ul className="accompagnement__promesses">
              <li style={{ '--x': '14.65%', '--xm': '12.95%' }}>Cours<br className="accompagnement__coupure" /> expliqués</li>
              <li style={{ '--x': '36.37%', '--xm': '34.60%' }}>Exercices personnalisés</li>
              <li style={{ '--x': '57.67%', '--xm': '56.91%' }}>Suivi des progrès</li>
              <li style={{ '--x': '79.81%', '--xm': '80.35%' }}>Aide à tout moment</li>
            </ul>
          </div>
        </section>

        {/* ------------------------------------------------------------ équipe */}
        {/* La section entière disparaît tant qu'il n'y a personne à montrer.
            Un titre « Une matière, un professeur » au-dessus d'une grille vide
            se lit comme une page cassée — et c'est la page qui vend. */}
        {equipe.length > 0 && (
        <section className="equipe">
          <header className="section__entete">
            <span className="etiquette">L'équipe pédagogique</span>
            <h2>
              Une matière, <em className="titre-accent">un professeur</em>
            </h2>
            <p className="section__intro">
              Votre enfant retrouve le même professeur à chaque séance. C'est ce qui
              fait la différence entre un outil qu'on ouvre et quelqu'un qu'on revoit.
            </p>
          </header>

          {/* L'ÉQUIPE VIENT DU SERVEUR, ELLE N'EST PLUS RECOPIÉE ICI.
              -------------------------------------------------------
              Elle l'a été longtemps, et le défaut est apparu exactement comme on
              l'attendait : la philosophie ajoutée partout ailleurs — semeur,
              grille des matières, avatars — restait invisible sur la page
              d'accueil, parce que c'était le seul endroit qui ne lisait pas la
              base. Avant elle, deux teintes avaient déjà divergé.

              Une liste recopiée ne se trompe pas le jour où on l'écrit ; elle se
              trompe six mois plus tard, silencieusement, et sur la page que voit
              le plus de monde.

              LE REGROUPEMENT PAR VISAGE EST FAIT PAR LE SERVEUR. Yann tient deux
              matières et ne doit apparaître qu'une fois — la promesse de cette
              section est « une matière, un professeur », un Yann en double la
              démentirait à l'écran.

              LE MOTIF EST CELUI DE L'ESPACE ENFANT, PAS UN AUTRE. Ces cartes
              annoncent ce que l'enfant retrouvera : même professeur, même
              couleur, même objet. Deux vocabulaires pour la même matière et la
              promesse sonnerait faux dès la première connexion. */}
          <ul className="equipe__grille">
            {equipe.map((prof) => (
              // LE MÊME HALO QUE DANS LA GRILLE DES COURS pour la conseillère
              // (Camara, le 11/10/2026) : elle n'est pas un professeur comme
              // les autres, et ça se voit dès la page d'accueil.
              <li
                key={prof.avatar}
                className={prof.avatar === 'maelle' ? 'equipe__case--conseillere' : undefined}
              >
                {/* LA CARTE OUVRE SA FICHE — Camara, le 15/09/2026. Un bouton et
                    non un lien : elle ouvre une fenêtre, elle ne mène nulle
                    part. La carte ne dit plus que la matière ; le détail des
                    disciplines est dans la fiche. */}
                <button
                  type="button"
                  className="prof"
                  // LE DÉCOR DU COURS EN FOND (Camara, le 16/11/2026) : le même que le bandeau de la page de cours.
                  data-mur={murMatiere({ code: prof.code })}
                  style={{
                    '--teinte': prof.couleur,
                    '--prof-decor': `url(${imageDuMur(murMatiere({ code: prof.code }))})`,
                  }}
                  aria-haspopup="dialog"
                  onClick={() => setProfOuvert(prof)}
                >
                  <MotifMatiere code={prof.code} />
                  <Avatar nom={prof.avatar} taille={96} couleur={prof.couleur} />
                  <strong>{prof.prenom}</strong>

                  {/* Le titre choisi pour la carte ; la liste d'avant en repli,
                      tant qu'un serveur plus ancien ne le fournit pas. */}
                  <span>{prof.titre || prof.matieres?.join(' · ')}</span>
                  <span className="prof__voir">Voir sa fiche <span aria-hidden="true">→</span></span>
                </button>
              </li>
            ))}
          </ul>

          {profOuvert && (
            <FicheProfesseur prof={profOuvert} onFermer={() => setProfOuvert(null)} />
          )}
        </section>
        )}

        {/* LES JEUX, JUSTE APRÈS L'ÉQUIPE. On sait qui enseigne ; on découvre
            ce que l'enfant fait entre deux séances, et que c'est le professeur
            lui-même qui l'y envoie. Puis on revient au suivi. Voir l'en-tête
            de `JeuxApercu` pour pourquoi elle est courte et sans bouton. */}
        <JeuxApercu />

        {/* ------------------------------------------------------------ graphe */}
        {/* Cible de « Voir la méthode » (Camara, 03/12/2026). */}
        <section className="graphe" id="ce-qui-nous-distingue">
          <div className="graphe__texte">
            <span className="etiquette">Ce qui nous distingue</span>
            {/* La mémoire en sarcelle, comme « la vraie cause » du graphe d'à côté. */}
            <h2>
              La <em className="titre-accent titre-accent--sarcelle">mémoire</em> d'un vrai prof particulier
            </h2>
            <p>
              Chaque échange nourrit un profil qui suit votre enfant d'année en année.
              Quand il bloque sur les fractions en 6e, l'IA sait que la cause est une
              multiplication mal ancrée en CM2 — et reprend là, pas ailleurs.
            </p>
            <p className="graphe__appui">
              C'est exactement ce que fait un professeur particulier expérimenté après
              trois séances. Sauf qu'ici, c'est acquis dès la première.
            </p>
          </div>

          <div className="graphe__visuel">
            <Remontee />
          </div>
        </section>

        {/* ------------------------------------------------------------ parents */}
        <section className="parents">
          {/* RETITRÉE : « Pour les parents » servait deux fois, ici et sur
              l'aperçu du suivi. Celle-ci ne parle pas de suivi, elle répond à
              la peur — « il va lui donner les réponses », « où vont ses
              données ». C'est de la confiance, pas du tableau de bord. */}
          <header className="section__entete">
            <span className="etiquette etiquette--sombre">La confiance</span>
            <h2>
              Conçu pour les <em className="titre-accent">enfants</em>. Pensé pour rassurer les parents.
            </h2>
          </header>

          <div className="parents__grille">
            {[
              ...CONFIANCE,
              ...(equipe.some((p) => p.avatar === 'maelle') ? [CONFIANCE_ORIENTATION] : []),
              ...(besoinsOuverts ? [CONFIANCE_ADAPTE] : []),
            ].map((point) => (
              <div key={point.titre} className="point">
                <img
                  className={`point__icone${point.portrait ? ' point__icone--portrait' : ''}`}
                  src={point.icone}
                  alt=""
                />
                <h3>{point.titre}</h3>
                <p>{point.texte}</p>
              </div>
            ))}
          </div>
        </section>

        {/* LE SUIVI PARENT, MONTRÉ. C'est ce qui fait renouveler l'abonnement :
            le parent doit voir, avant de payer, ce qu'il verra chaque semaine. */}
        <ApercuParent />

        {/* Puis l'objection que tout le monde se pose, traitée de face. */}
        <Comparatif />

        {/* ------------------------------------------------------------- prix
            L'ORDRE DE GRANDEUR AVANT LA PAGE DES TARIFS. Un parent qui parcourt
            toute la page sans voir un prix se dit « ça doit être cher », et
            découvre 39,90 € au pire moment. Comparé à une heure de cours
            particulier, le même chiffre devient bon marché.

            RIEN N'EST ARRONDI EN NOTRE FAVEUR : les heures et les prix sont
            ceux des formules réelles, et le prix par enfant est calculé sur le
            nombre d'enfants réellement couverts. */}
        <section className="prix-apercu">
          <header className="section__entete">
            <span className="etiquette">Les tarifs</span>
            {/* LE TITRE NOMME LES DEUX TERMES DE LA COMPARAISON — relevé par
                Camara le 12/09/2026 : « le prix d'une heure de cours, pour le
                mois entier » laissait deviner de quelle heure on parlait, et
                de quel côté était Mimia. Ici, « cours particulier » désigne
                sans ambiguïté le professeur humain, et « un mois entier » ce
                qu'on obtient pour le même prix. */}
            <h2>Un mois entier, pour le prix d’une heure de cours particulier</h2>
          </header>

          {/* UN SEUL PRIX, PAS TROIS FORMULES — voulu par Camara le
              12/09/2026. Trois cartes obligeaient le parent à comparer et à
              choisir avant même d'avoir envie du produit ; c'est le travail de
              la page des tarifs, pas de la page qui donne envie.

              LA COMPARAISON EST VRAIE, ET C'EST CE QUI LA REND UTILISABLE :
              une heure de cours particulier se paie 30 à 50 €, 39,90 € tombe
              dans cette fourchette. La phrase reste donc défendable devant un
              parent qui connaît les tarifs — et le chiffre est écrit juste en
              dessous pour qu'il puisse vérifier lui-même. */}
          <div className="prix-phare">
            <div className="prix-phare__montant">
              <span className="prix-phare__depuis">À partir de</span>
              {/* STARTER (14/11/2026) : « à partir de » suit la formule la moins chère, sinon la phrase devient
                  fausse. 19,90 € pour 4 h, soit 4,98 € l'heure (Solo : 4,43 € ; 4 h 30 et 4,42 € jusqu'au 14/11). */}
              <strong>19,90 €<small>/mois</small></strong>
              {/* Le prix à l'heure a migré dans la confrontation, plus bas :
                  l'afficher aux deux endroits ferait lire deux fois le même
                  chiffre à quelques centimètres d'écart. */}
            </div>

            <ul className="prix-phare__points">
              <li>4 h de cours par mois, quand il en a besoin</li>
              <li>Toutes les matières, du CP à la Terminale</li>
              <li>Sans engagement : vous arrêtez quand vous voulez</li>
            </ul>

            {/* L'ARGUMENT LE PLUS FORT ÉTAIT LA LIGNE LA PLUS DISCRÈTE.
                ------------------------------------------------------
                Relevé par Camara le 12/09/2026 : « je ne l'avais même pas
                vu ». Le tarif d'un professeur humain justifie tout le titre
                de la section, et il était en gris clair, centré, noyé dans
                une phrase qui parlait aussi de la fratrie.

                COMPARÉ À UNITÉ ÉGALE, ET C'EST CE QUI REND L'ÉCART LISIBLE :
                mettre « 30 à 50 € l'heure » en face de « 39,90 € le mois »
                demande un calcul. En ramenant les deux à l'heure, le parent
                n'a plus rien à calculer — il voit. */}
            <div className="prix-phare__duel">
              <div className="prix-phare__camp">
                <span className="prix-phare__qui">Un professeur particulier</span>
                <strong className="prix-phare__combien">30 à 50 €</strong>
                <span className="prix-phare__unite">l’heure</span>
              </div>

              <span className="prix-phare__contre" aria-hidden="true">vs</span>

              <div className="prix-phare__camp prix-phare__camp--nous">
                <span className="prix-phare__qui">Avec Mimia</span>
                <strong className="prix-phare__combien">4,98 €</strong>
                <span className="prix-phare__unite">l’heure</span>
              </div>
            </div>
            {/* TOUT COMPRIS, EN UNE LIGNE — Camara, le 11/10/2026 : l'argument
                le plus fort était éparpillé dans toute la page. Ici, sous le
                prix, le parent voit d'un coup ce que paient ses 39,90 €.
                L'orientation n'y figure que si la conseillère est visible. */}
            <ToutCompris orientation={equipe.some((p) => p.avatar === 'maelle')} />
            {/* La mention TVA, sous les prix de la carte (décision de Min's, 19/11/2026). */}
            <MentionTva className="prix-phare__tva" />
          </div>

          {/* Les autres formules restent à un clic : cacher qu'elles existent
              se retournerait à l'écran de paiement, où un parent de trois
              enfants découvrirait que Solo n'en couvre qu'un. */}
          {/* Le tarif du professeur humain est remonté dans la carte : il ne
              reste ici que ce qui est vraiment secondaire. */}
          <p className="prix-apercu__note">
            Plusieurs enfants&nbsp;? Les formules Duo et Famille partagent un même
            pot d’heures.{' '}
            <Link to="/tarifs">Voir toutes les formules</Link>
          </p>

          {/* L'ENCART PARRAINAGE, DISCRET, SOUS LE BLOC DES TARIFS (11/12/2026) : le composant de /tarifs, libellé d'Othman. */}
          <EncartParrainage reglages={reglagesParrainage} authentifie={authentifie} variante="accueil" />
        </section>

        {/* PLACÉE JUSTE AVANT L'APPEL FINAL, et pas plus haut : les avis
            répondent à la dernière hésitation, celle qui précède la décision.
            Au milieu de la page, ils seraient lus avant que la question ne se
            pose. */}
        <AvisClients />

        {/* LES QUESTIONS FRÉQUENTES, APRÈS LES AVIS ET AVANT L'APPEL FINAL —
            Camara, le 15/09/2026. Les avis rassurent sur le résultat ; les
            questions lèvent les dernières objections pratiques (triche,
            données, engagement) juste avant le bouton qui décide. */}
        <Faq />

        {/* ------------------------------------------------------------ final */}
        <section className="final">
          <h2>
            Essayez <em className="titre-accent">ce soir</em> sur son prochain devoir.
          </h2>
          <p>Création du compte en une minute. Premier échange dans la foulée.</p>
          {/* Celui-ci dit « créer un compte » : il mène donc au formulaire
              d'INSCRIPTION, pas à celui de connexion. L'essai s'ouvre aussi par
              lui (Camara, le 16/10/2026) : le serveur l'ouvre à la création de
              TOUT compte parent (`ParentService.GetOrCreateAsync`), quel que
              soit le bouton, l'onglet ou l'appareil de la confirmation. */}
          <button
            type="button"
            className="btn btn--principal btn--large"
            onClick={() => dispatch(login({ inscription: true }))}
          >
            Créer mon compte parent
            {/* La flèche du Cyber Monday (29/11/2026) : cachée dans les autres saisons (App.css). */}
            <span className="final__fleche" aria-hidden="true">→</span>
          </button>
        </section>
      </div>
    </>
  );
}
