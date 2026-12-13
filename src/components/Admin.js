import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { choisirLigne } from '../lib/ligneChoisie';
import { nomVoix } from '../lib/nomVoix';
import { useDispatch, useSelector } from 'react-redux';
import {
  chargerAdmin,
  changerGranularite,
  filtrerParEleve,
  rechercher,
  reinitialiserFiltres,
  rechercherEleve,
  filtrerParParent,
  ouvrirFiche,
  fermerFiche,
  muter,
  changerPeriodeCout,
} from '../lib/actions/adminActions';
import { chargerReferentiel } from '../lib/actions/referentielActions';
// La création d'un parent commence par son identité, sur le serveur
// d'identité — l'inverse de la suppression, qui finit par elle.
import { creerIdentite, reinitialiserMotDePasseDe, changerEmailDe, getConfirmationsEmail } from '../lib/api/profilApi';
import { lireMotDePasse, sansMotDePasse } from '../lib/utils/motDePasseAdmin';
// L'ORDRE DES DEUX APPELS D'IDENTITÉ, tenu à part et testé : l'adresse avant
// le mot de passe, parce que la seconde route désigne le compte par la
// première. Voir `identiteAdmin.js`.
import { etapesIdentite, sansSub, toucheAuxIdentifiants } from '../lib/utils/identiteAdmin';
import { trier, inverser } from '../lib/utils/tri';
import { aLaSeconde } from '../lib/utils/duree';
// LES MÊMES BRIQUES QUE LE FORMULAIRE PARENT — Camara, le 16/09/2026 : « je
// suis admin, je dois tout contrôler ». La modale d'administration ne
// proposait ni la classe ni les spécialités ; on reprend les règles du parent
// (classes groupées par voie, série à préciser, LVB, spécialités) au lieu de
// les recopier, pour qu'elles ne divergent jamais.
import {
  grouperClasses,
  serieAPreciser,
  specialitesDeLaClasse,
  specialitesAEnvoyer,
} from '../lib/niveauxScolaires';
import ChoixSpecialites from './ChoixSpecialites';
import ChoixAvatar from './ChoixAvatar';
import {
  getHistoriqueEvaluations,
  getHistoriqueRapports,
  getCout,
  getHistoriqueHeures,
  getHistoriqueCreditsFiches,
  getRoles,
  definirRoleParent,
  definirAjoutEnfant,
  definirFichesParent,
  creerParent,
  getRepartitionParents,
  bannirParent,
  getRapportEleve,
  getCopieEleve,
  getDicteeEleve,
  getMesOnglets,
  arreterAbonnementOffert,
  modifierAdressesCopieParent,
} from '../lib/api/adminApi';
import RolesAdmin from './RolesAdmin';
import CreationEnfantAdmin from './CreationEnfantAdmin';
import OffrirAbonnementAdmin from './OffrirAbonnementAdmin';
import ChoixEleve from './ChoixEleve';
import FicheEleve from './FicheEleve';
import Graphique from './Graphique';
import Frequentation from './Frequentation';
import RelectureAvis from './RelectureAvis';
import Loader from './Loader';
import Modes from './Modes';
import Diffusion from './Diffusion';
import CalendrierEleveModale from './CalendrierEleveModale';
import Messagerie from './Messagerie';
import MessageParent from './MessageParent';
import SignaturesMail from './SignaturesMail';
import MessageInformation from './MessageInformation';
import PromosAdmin from './PromosAdmin';
import CodesPromoAdmin from './CodesPromoAdmin';
import HistoriqueMails from './HistoriqueMails';
import PopupsAdmin from './PopupsAdmin';
import PeriodesVacancesAdmin from './PeriodesVacancesAdmin';
import ProgrammeScolaireAdmin from './ProgrammeScolaireAdmin';
import SessionsExamensAdmin from './SessionsExamensAdmin';
import AnnalesAdmin from './AnnalesAdmin';
import SignalementsAdmin from './SignalementsAdmin';
import IdeesAdmin from './IdeesAdmin';
import JeuxTestsAdmin from './JeuxTestsAdmin';
import FournisseursIA from './FournisseursIA';
import ReseauxSociauxAdmin from './ReseauxSociauxAdmin';
import Onglets from './Onglets';
import Bannis from './Bannis';
import Planches from './Planches';
import RevenuTotal from './RevenuTotal';
import { ranger, suivant, annoncerTri } from '../lib/triTableau';
import { accord } from '../lib/accord';
import { entrerVueParent } from '../lib/api/vueParentApi';

const GRANULARITES = [
  { cle: 'jour', libelle: 'Jour' },
  { cle: 'semaine', libelle: 'Semaine' },
  { cle: 'mois', libelle: 'Mois' },
  { cle: 'annee', libelle: 'Année' },
];

/**
 * Un en-tête de colonne qui range le tableau.
 *
 * Un BOUTON dans le `th`, pas un `th` cliquable : c'est le bouton qui rend
 * la colonne atteignable au clavier et annonçable par un lecteur d'écran.
 * `aria-sort` sur le `th` dit ensuite dans quel sens elle est rangée.
 */
function ColonneTriable({ libelle, colonne, tri, onTrier, aDroite = false }) {
  const actif = tri.colonne === colonne;

  return (
    <th scope="col" aria-sort={annoncerTri(tri, colonne)} className={aDroite ? 'num' : undefined}>
      <button
        type="button"
        className={`tri-colonne ${actif ? 'tri-colonne--actif' : ''}`}
        onClick={() => onTrier(colonne)}
      >
        {libelle}
        {/* La flèche n'apparaît que sur la colonne active : en afficher une
            partout ferait chercher laquelle est grise. */}
        <span className="tri-colonne__fleche" aria-hidden="true">
          {actif ? (tri.ascendant ? '↑' : '↓') : ''}
        </span>
      </button>
    </th>
  );
}

/** Valeurs de l'énumération Sexe côté serveur. */
const SEXES = { 0: '—', 1: 'Fille', 2: 'Garçon' };

/**
 * Champ de recherche à propagation différée.
 *
 * Une frappe recharge tout le tableau de bord — six requêtes. Taper « Emma »
 * en lancerait donc quatre séries pour un seul résultat utile. On attend que
 * la saisie se stabilise avant d'interroger le serveur.
 */
function useSaisieDifferee(appliquer, delai = 350, valeurInitiale = '') {
  // ELLE PART DE CE QUE LE STORE CONTIENT, ET C'EST TOUT LE CORRECTIF ICI.
  //
  // Le commentaire ci-dessous affirmait depuis toujours « au montage, la
  // valeur est déjà celle du store » — sauf qu'elle démarrait vide. Un filtre
  // survivant au démontage donnait donc un champ vierge devant une liste
  // filtrée : l'écran mentait sur son propre état, et rien ne permettait de
  // défaire ce qu'on ne voyait pas.
  const [valeur, setValeur] = useState(valeurInitiale);
  const premierRendu = useRef(true);
  const dernierApplique = useRef('');

  useEffect(() => {
    // Au montage, la valeur est déjà celle du store : la propager relancerait
    // un chargement identique à celui que le composant vient de déclencher.
    if (premierRendu.current) {
      premierRendu.current = false;
      return undefined;
    }

    // Ne relance rien si le terme finalement retenu est celui déjà appliqué :
    // vider un champ déjà vide ne doit pas recharger le tableau de bord.
    if (valeur === dernierApplique.current) return undefined;

    const minuteur = setTimeout(() => {
      dernierApplique.current = valeur;
      appliquer(valeur);
    }, delai);

    return () => clearTimeout(minuteur);
  }, [valeur]); // eslint-disable-line react-hooks/exhaustive-deps

  return [valeur, setValeur];
}

/** Chiffre de tête : pas de graphique pour une valeur unique. */
function Tuile({ libelle, valeur, precision }) {
  return (
    <div className="stat">
      <span className="stat__valeur">{(valeur ?? 0).toLocaleString('fr-FR')}</span>
      <span className="stat__libelle">{libelle}</span>
      {precision && <span className="stat__precision">{precision}</span>}
    </div>
  );
}

/**
 * Ce qu'une famille consomme de son forfait, sur la période en cours.
 *
 * POURQUOI CE CHIFFRE ET PAS LE NOMBRE DE REQUÊTES
 * ------------------------------------------------
 * Le prix d'une formule est calculé sur un pot d'heures. Tant qu'on ignore
 * quelle PART de ce pot est réellement consommée, la marge reste une
 * hypothèse : au pot plein elle vaut la moitié de ce qu'elle vaut à moitié
 * consommé. Le nombre de requêtes ne dit rien de ça — dix messages courts et
 * dix longues séances s'y ressemblent.
 *
 * LA BARRE CHANGE DE TON, ET SEULEMENT AUX SEUILS QUI COMPTENT
 * -----------------------------------------------------------
 * En dessous de 80 %, la famille est dans son forfait et il n'y a rien à
 * signaler — une couleur neutre. Au-delà, elle approche du pot : c'est le
 * moment où elle achètera des heures ou se sentira bridée. À 100 %, elle y
 * est. Trois teintes suffisent ; une échelle continue ferait joli et ne
 * dirait rien.
 *
 * SANS ABONNEMENT, ON ÉCRIT UN TIRET
 * ----------------------------------
 * Compte tout neuf, essai fini, résiliation : un « 0 % » s'y lirait comme
 * « cette famille n'utilise pas ce qu'elle paie », alors qu'elle ne paie rien.
 */
function Consommation({ parent }) {
  const { formule, minutesPot, minutesConsommees } = parent;

  if (!formule || !minutesPot) return <span className="conso__vide">—</span>;

  const part = Math.round((minutesConsommees / minutesPot) * 100);
  const ton = part >= 100 ? 'plein' : part >= 80 ? 'proche' : 'normal';

  return (
    <div className="conso" title={`${formule} — ${minutesConsommees} min sur ${minutesPot}`}>
      <div className="conso__jauge">
        {/* Bornée à 100 % : les recharges entrent dans le pot, donc dépasser
            est impossible — mais une barre qui sortirait de son cadre sur une
            donnée aberrante casserait la colonne entière. */}
        <span
          className={`conso__part conso__part--${ton}`}
          style={{ width: `${Math.min(part, 100)}%` }}
        />
      </div>

      {/* Le pourcentage ET les heures. Le premier situe dans le forfait, les
          secondes disent l'usage réel : 16 % ne pèse pas pareil sur un pot de
          neuf heures et sur un pot de vingt-quatre. */}
      <span className="conso__chiffre">
        {part} %
        <span className="conso__heures">
          {enHeures(minutesConsommees)} / {enHeures(minutesPot)}
        </span>
      </span>
    </div>
  );
}

/**
 * Ce qu'il reste dans le pot, en heures.
 *
 * POURQUOI UNE COLONNE À PART PLUTÔT QU'UN TROISIÈME CHIFFRE DANS LA JAUGE
 * -----------------------------------------------------------------------
 * La cellule voisine répond à « quelle part du forfait est utilisée » — une
 * question de rentabilité, celle de l'exploitant. Celle-ci répond à « combien
 * de temps de cours reste-t-il » — la question du parent, celle qu'il pose au
 * support. Deux lectures différentes, deux colonnes.
 *
 * C'est aussi le chiffre qu'on compare à ce que le parent voit sur son écran :
 * mélangé à un pourcentage et à un total, il aurait fallu le calculer de tête.
 */
function Restant({ parent }) {
  const { formule, minutesPot, minutesConsommees } = parent;

  if (!formule || !minutesPot) return <span className="conso__vide">—</span>;

  // Borné à zéro : un pot dépassé — ça n'arrive pas, les recharges entrent
  // dedans — afficherait « -20 min », ce qui ne veut rien dire pour personne.
  const reste = Math.max(0, minutesPot - (minutesConsommees ?? 0));

  // Les mêmes trois seuils que la jauge, lus dans l'autre sens : il reste peu
  // quand il est beaucoup consommé. Une famille à court d'heures est celle
  // qu'on appelle, ou à qui on propose une recharge.
  const part = minutesPot > 0 ? (reste / minutesPot) * 100 : 0;
  const ton = part <= 0 ? 'plein' : part <= 20 ? 'proche' : 'normal';

  return (
    <span className={`restant restant--${ton}`} title={`${reste} min restantes sur ${minutesPot}`}>
      {enHeures(reste)}
    </span>
  );
}

/**
 * Le taux de change euro/dollar.
 *
 * FIGÉ, ET C'EST UN CHOIX. Le chiffre sert à comparer un coût à un abonnement
 * encaissé en euros, pas à tenir une comptabilité. Un appel à un service de
 * change à chaque affichage du tableau ajouterait une dépendance réseau — et
 * un écran qui tombe en panne parce qu'un convertisseur ne répond pas — pour
 * une précision dont personne n'a besoin ici.
 *
 * À relire si l'euro bouge de plus de dix pour cent.
 */
const EURO_PAR_DOLLAR = 0.92;

/**
 * Ce qu'une famille a coûté depuis son inscription.
 *
 * LE DIALOGUE EST MESURÉ, LA VOIX EST ESTIMÉE
 * -------------------------------------------
 * Chaque tour de parole enregistre ses jetons — entrée, sortie, cache lu,
 * cache écrit — et le modèle qui les a produits. Le coût du dialogue est donc
 * un relevé, pas une moyenne. La synthèse vocale, elle, n'est mesurée nulle
 * part par famille : on la déduit des minutes de séance.
 *
 * Les deux sont additionnés parce que c'est le total qui répond à « suis-je
 * déficitaire ». Le détail reste lisible au survol, pour qu'on sache toujours
 * quelle part est relevée et quelle part est déduite.
 *
 * Les frais Stripe n'y sont pas : ils pèsent sur l'encaissement, pas sur
 * l'usage, et se lisent dans le tableau de bord Stripe.
 */
function Cout({ parent }) {
  const { coutDollars, coutDialogueDollars, prixMensuelCentimes } = parent;

  if (coutDollars === null || coutDollars === undefined) {
    return <span className="conso__vide">—</span>;
  }

  const euros = coutDollars * EURO_PAR_DOLLAR;
  // LES FICHES ET LES PODCASTS DE LA FAMILLE (Camara, 04/12/2026) : compris dans le total, dits à part.
  const fiches = parent.coutFichesDollars ?? 0;
  const podcasts = parent.coutPodcastsDollars ?? 0;
  const voix = coutDollars - (coutDialogueDollars ?? 0) - fiches - podcasts;
  const prix = (prixMensuelCentimes ?? 0) / 100;

  /**
   * LA COULEUR DIT LE RAPPORT AU PRIX PAYÉ, PAS LE MONTANT.
   *
   * « 22 € » ne veut rien dire seul : c'est excellent en face de 99 €,
   * catastrophique en face de 39,90 €. Colorer le montant selon sa taille
   * aurait donc coloré la mauvaise chose — et rassuré sur les familles
   * chères parce qu'elles paient beaucoup.
   *
   * Les seuils sont ceux où une décision change : au-delà de la moitié du
   * prix, la marge cesse d'être confortable ; aux deux tiers, la formule est
   * à revoir. En dessous, il n'y a rien à signaler et le montant reste en
   * encre ordinaire — colorer ce qui va bien apprend à ignorer la couleur.
   */
  const part = prix > 0 ? euros / prix : null;
  const ton = part === null ? 'neutre'
    : part >= 0.66 ? 'critique'
      : part >= 0.5 ? 'vigilant'
        : 'sain';

  // LA VOIX, MODÈLE PAR MODÈLE, quand le serveur la détaille ; sinon le
  // reste du total, comme avant.
  // MESURÉE OU ESTIMÉE — depuis le 03/10/2026, le serveur journalise chaque
  // appel de synthèse avec ses jetons : quand la fenêtre en a, le chiffre est
  // celui que le fournisseur facture, et il se dit sans tilde.
  const voixDetaillee = (parent.coutVoix ?? []).filter((v) => v.tours > 0 || v.appels > 0);
  const lignesVoix = voixDetaillee.length > 0
    ? voixDetaillee.map((v) => (v.mesure
      ? `voix ${nomVoix(v)} ${v.dollars.toFixed(2)} $ (mesurée)`
      : `voix ${nomVoix(v)} ~${v.dollars.toFixed(2)} $ (estimée)`))
    : [`voix ~${voix.toFixed(2)} $ (estimée)`];

  const detail = [
    `dialogue ${(coutDialogueDollars ?? 0).toFixed(2)} $ (mesuré)`,
    ...lignesVoix,
    fiches > 0 ? `fiches de révision ${fiches.toFixed(2)} $ (mesuré)` : null,
    podcasts > 0 ? `podcasts ${podcasts.toFixed(2)} $ (mesuré)` : null,
    prix > 0 ? `soit ${Math.round(part * 100)} % des ${prix.toFixed(2)} € payés` : null,
  ].filter(Boolean).join(' · ');

  return (
    <div className="cout" title={detail}>
      <span className="cout__dollars">{coutDollars.toFixed(2)} $</span>
      {(fiches > 0 || podcasts > 0) && (
        <span className="cout__extras">
          {[fiches > 0 ? `dont fiches ${fiches.toFixed(2)} $` : null,
            podcasts > 0 ? `podcasts ${podcasts.toFixed(2)} $` : null].filter(Boolean).join(' · ')}
        </span>
      )}
      <span className="cout__euros">
        {euros.toFixed(2).replace('.', ',')} €
        {part !== null && (
          <span className={`cout__part cout__part--${ton}`}>
            {' · '}{Math.round(part * 100)} % du prix
          </span>
        )}
      </span>
    </div>
  );
}

/**
 * Le temps RÉELLEMENT passé en cours, sur la période du filtre, à la seconde.
 *
 * PAS LE FORFAIT CONSOMMÉ, qui est global et ignore le filtre. Celui-ci est
 * recalculé depuis les échanges, sur la MÊME fenêtre et les MÊMES tours que
 * « Ce qu’il a coûté » : les deux se lisent ensemble. Un enfant qui prend
 * quinze minutes et part au bout de cinq compte cinq minutes ici.
 *
 * UN CHAMP ABSENT S’ÉCRIT « — », pas « 0 s » : c’est une API pas encore
 * redémarrée, et zéro affirmerait que personne n’a travaillé.
 */
function TempsReel({ parent }) {
  const { secondesReellesPeriode: secondes } = parent;

  if (secondes === null || secondes === undefined) {
    return <span className="conso__vide">—</span>;
  }

  return (
    <span
      className={`temps-reel ${secondes === 0 ? 'temps-reel--nul' : ''}`}
      title="Temps réellement passé en cours sur la période choisie — même fenêtre que le coût"
    >
      {aLaSeconde(secondes)}
    </span>
  );
}

/**
 * Ce que toutes les familles coûtent sur la période courante.
 *
 * COURANTE, ET NON GLISSANTE. « Mois » veut dire depuis le 1er, pas les trente
 * derniers jours : c'est ce qu'on compare à des abonnements encaissés au mois.
 * Une fenêtre glissante donnerait un chiffre qui ne correspond à aucune
 * recette.
 *
 * IL SE RECHARGE SEUL À CHAQUE CHANGEMENT DE PÉRIODE, et pas au montage
 * seulement : sans ça, passer de « jour » à « mois » afficherait l'ancien
 * chiffre sous le nouveau libellé — la pire des erreurs, celle qu'on ne
 * remarque pas.
 */
const PERIODES = [
  { cle: 'jour', libelle: 'Jour' },
  { cle: 'semaine', libelle: 'Semaine' },
  { cle: 'mois', libelle: 'Mois' },
  { cle: 'annee', libelle: 'Année' },
];

/**
 * Le libellé d'une période, construit sur les bornes RENVOYÉES PAR LE SERVEUR.
 *
 * Et non recalculées ici : lui seul sait où commence une semaine ou un mois, et
 * deux calendriers qui divergent d'un jour donneraient un titre qui ment sur
 * les chiffres affichés dessous.
 */
function libellePeriode(periode, debut) {
  if (!debut) return '—';

  const d = new Date(debut);

  if (periode === 'jour') {
    return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  if (periode === 'semaine') {
    const fin = new Date(d);
    fin.setDate(fin.getDate() + 6);
    const court = { day: 'numeric', month: 'short' };
    return `${d.toLocaleDateString('fr-FR', court)} – ${fin.toLocaleDateString('fr-FR', court)}`;
  }

  if (periode === 'annee') return String(d.getFullYear());

  return d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
}

/** Des minutes en « 3 h 52 », parce qu'on ne compte pas un cours en minutes. */
function enHeures(minutes) {
  const m = Math.max(0, Math.round(minutes ?? 0));
  const h = Math.floor(m / 60);
  return h === 0 ? `${m} min` : `${h} h ${String(m % 60).padStart(2, '0')}`;
}

/**
 * Ce que toutes les familles coûtent, et le temps de cours, sur une période.
 *
 * LA PÉRIODE EST ENTIÈRE, PAS GLISSANTE. « Mois » va du 1er au dernier jour :
 * c'est ce qu'on compare à des abonnements encaissés au mois. Une fenêtre
 * glissante donnerait un chiffre qui ne correspond à aucune recette.
 *
 * LES CHEVRONS DÉPLACENT LA FENÊTRE D'UNE PÉRIODE, et le serveur seul calcule
 * les bornes — l'écran ne fait que demander « la précédente ». Celui de droite
 * s'éteint sur la période courante : on ne navigue pas dans un futur qui n'a
 * pas eu lieu.
 */
/**
 * Ce que chaque poste de fond veut dire, en français.
 *
 * Les clés sont celles écrites par l'API au moment de l'appel. Un poste
 * inconnu affiche sa clé brute plutôt que de disparaître : un coût sans nom
 * reste un coût, et le cacher rendrait le total à nouveau inexplicable.
 */
const LIBELLES_POSTES = {
  bilan: 'bilans envoyés aux familles',
  'reperes-planche': 'repères relevés sur les planches',
  'description-planche': 'descriptions de planches',
  'observation-competences': 'observations de séances',
  'transcription-document': 'transcriptions de documents',
  'rechauffeur-cache': 'réchauffage du cache (noyau gardé chaud)',
};

/**
 * Où en est le fichier clients, en une bulle.
 *
 * SANS FENÊTRE, et c'est délibéré : le bandeau du dessus compte ce qui
 * s'est passé pendant une période, celui-ci dit ce qui EST. Le sélecteur
 * Jour/Semaine/Mois ne le concerne pas, et l'écrire sous le titre évite de
 * chercher pourquoi les chiffres ne bougent pas en changeant de période.
 *
 * LES CASES SONT EXHAUSTIVES : payants, essais, en pause, résiliés et
 * jamais abonnés retombent sur le total. Un parent est dans une case et
 * une seule — sans quoi le bloc laisserait croire à des départs qu'il
 * faudrait aller vérifier à la main.
 */
function FichierClients() {
  const [donnees, setDonnees] = useState(null);
  const [erreur, setErreur] = useState(false);

  useEffect(() => {
    let vivant = true;

    getRepartitionParents()
      .then(({ data }) => { if (vivant) setDonnees(data); })
      .catch(() => { if (vivant) setErreur(true); });

    return () => { vivant = false; };
  }, []);

  if (erreur || !donnees) return null;

  const total = donnees.total ?? 0;
  const forfaits = donnees.forfaits ?? [];
  const payants = forfaits.reduce((n, f) => n + (f.total ?? 0), 0);
  const pourcent = (n) => (total > 0 ? Math.round((n / total) * 100) : 0);

  // Les six cases, dans l'ordre du cycle de vie : on paie, on essaie, on
  // reçoit en cadeau, on suspend, on part, on n'est jamais venu. Chaque
  // couleur sert à la fois au segment de la barre et à sa tuile.
  const cases = [
    { cle: 'payants', libelle: 'abonnés payants', valeur: payants },
    { cle: 'essais', libelle: 'en essai gratuit', valeur: donnees.essais ?? 0 },
    // Les abonnements offerts par l'admin, à part des payants (Camara, 10/12/2026).
    { cle: 'offerts', libelle: 'abonnements offerts', valeur: donnees.offerts ?? 0 },
    { cle: 'pause', libelle: 'en pause', valeur: donnees.enPause ?? 0 },
    { cle: 'resilies', libelle: 'désabonnés', valeur: donnees.resilies ?? 0 },
    { cle: 'jamais', libelle: 'jamais abonnés', valeur: donnees.jamaisAbonnes ?? 0 },
  ];

  const plusGrosseFormule = Math.max(1, ...forfaits.map((f) => f.total ?? 0));

  return (
    <div className="fichier">
      <div className="fichier__entete">
        <h3 className="fichier__titre">Le fichier clients</h3>
        <span className="fichier__note">état du jour, indépendant de la période</span>
      </div>

      <div className="fichier__haut">
        <div className="fichier__total">
          <span className="fichier__total-valeur">{total}</span>
          <span className="fichier__total-libelle">
            compte{total > 1 ? 's' : ''} parent{total > 1 ? 's' : ''}
          </span>
          <span className="fichier__total-payants">
            dont <strong>{payants}</strong> payant{payants > 1 ? 's' : ''} · {pourcent(payants)} %
          </span>
        </div>

        <div className="fichier__repartition">
          {/* LA BARRE : les six cases bout à bout, à l'échelle du total. */}
          <div className="fichier__barre" role="img"
               aria-label={cases.map((c) => `${c.valeur} ${c.libelle}`).join(', ')}>
            {cases.filter((c) => c.valeur > 0).map((c) => (
              <span key={c.cle}
                    className={`fichier__segment fichier--${c.cle}`}
                    style={{ flexGrow: c.valeur }}
                    title={`${c.valeur} ${c.libelle} (${pourcent(c.valeur)} %)`} />
            ))}
          </div>

          <ul className="fichier__cases">
            {cases.map((c) => (
              <li key={c.cle} className={`fichier__case fichier--${c.cle}${c.valeur === 0 ? ' fichier__case--vide' : ''}`}>
                <span className="fichier__case-pastille" aria-hidden="true" />
                <strong>{c.valeur}</strong>
                <span className="fichier__case-libelle">{c.libelle}</span>
                <span className="fichier__case-part">{pourcent(c.valeur)} %</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* LE DÉTAIL PAR FORMULE ET PAR RYTHME — abonnements PAYANTS et ACTIFS
          seulement (Camara, 10/12/2026). Le mensuel et l'annuel ne se valent
          pas — un annuel encaisse onze mois d'avance et ne peut pas partir le
          mois prochain — et les additionner effacerait ce qui les distingue. */}
      {forfaits.length > 0 && (
        <div className="fichier__formules">
          <div className="fichier__formules-titre">
            Abonnements payants actifs, par formule
          </div>
          <table className="fichier__forfaits">
            <thead>
              <tr>
                <th>Formule</th>
                <th>Mensuel</th>
                <th>Annuel</th>
                <th>Total</th>
                <th aria-label="Part" />
              </tr>
            </thead>
            <tbody>
              {forfaits.map((f) => (
                <tr key={f.code}>
                  <td>{f.libelle ?? f.code}</td>
                  <td>{f.mensuel ?? 0}</td>
                  <td>{f.annuel ?? 0}</td>
                  <td className="fichier__forfaits-total">{f.total ?? 0}</td>
                  <td className="fichier__forfaits-jauge">
                    <span style={{ width: `${((f.total ?? 0) / plusGrosseFormule) * 100}%` }} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/**
 * LES DEUX BLOCS D'ARGENT, VISIBLES SELON LES DROITS — voulu par Camara le
 * 19/09/2026. Le super-administrateur les voit toujours ; un administrateur
 * seulement s'il a « cout » ou « revenu » coché dans ses droits.
 *
 * MASQUÉS, JAMAIS DÉMONTÉS. La période choisie ici pilote aussi le tableau des
 * parents : retirer le composant l'aurait laissé sans période. L'attribut
 * `hidden` les cache et laisse tout le reste en place.
 *
 * LE CHOIX DE LA PÉRIODE SUIT LE BLOC VISIBLE : dans le coût quand on le
 * voit, sinon dans le revenu. Un administrateur qui n'a que le revenu doit
 * pouvoir changer de mois.
 */
function CoutTotal({ voirCout = true, voirRevenu = true }) {
  // LA FENÊTRE VIT DANS L'ÉTAT PARTAGÉ, pas ici. Le tableau du dessous en
  // dépend autant que ce bandeau : la garder locale afficherait un total de
  // juillet au-dessus de lignes d'août, sans que rien ne le signale.
  const dispatch = useDispatch();
  const { periodeCout: periode, decalageCout: decalage } =
    useSelector((state) => state.admin);

  const setPeriode = (p) => dispatch(changerPeriodeCout(p, 0));
  const setDecalage = (calculer) =>
    dispatch(changerPeriodeCout(periode, calculer(decalage)));

  const [cout, setCout] = useState(null);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState(null);

  useEffect(() => {
    let vivant = true;

    setChargement(true);
    setErreur(null);

    getCout(periode, decalage)
      .then(({ data }) => { if (vivant) setCout(data); })
      .catch(() => { if (vivant) setErreur("Le coût n'a pas pu être calculé."); })
      .finally(() => { if (vivant) setChargement(false); });

    return () => { vivant = false; };
  }, [periode, decalage]);

  const dollars = cout?.totalDollars ?? 0;
  const pale = chargement ? 'cout-total__pale' : '';

  // Ce que les familles consomment vraiment : le dialogue, la voix, et depuis le
  // 15/10/2026 les fiches de révision que leurs enfants génèrent. Additionnés
  // poste par poste plutôt que déduits du total : sinon les frais de fond
  // resteraient dedans le jour où l'API en ajoute un.
  const famillesDollars = (cout?.dialogueDollars ?? 0) + (cout?.voixDollars ?? 0) + (cout?.fichesDollars ?? 0)
    + (cout?.podcastsDollars ?? 0) + (cout?.documentsDollars ?? 0);

  const postes = cout?.postes ?? [];

  const entete = (
      <div className="cout-total__entete">
        <div className="cout-total__periodes">
          {PERIODES.map((p) => (
            <button
              key={p.cle}
              type="button"
              className={`onglet onglet--mini ${periode === p.cle ? 'onglet--actif' : ''}`}
              onClick={() => setPeriode(p.cle)}
            >
              {p.libelle}
            </button>
          ))}
        </div>

        <div className="cout-total__navigation">
          <button
            type="button"
            className="chevron"
            aria-label="Période précédente"
            onClick={() => setDecalage((d) => d - 1)}
          >
            ‹
          </button>

          <span className="cout-total__quand">{libellePeriode(periode, cout?.debut)}</span>

          <button
            type="button"
            className="chevron"
            aria-label="Période suivante"
            disabled={decalage >= 0}
            onClick={() => setDecalage((d) => Math.min(0, d + 1))}
          >
            ›
          </button>

          <button
            type="button"
            className="onglet onglet--mini"
            disabled={decalage === 0}
            onClick={() => setDecalage(() => 0)}
          >
            Aujourd'hui
          </button>
        </div>
      </div>
  );

  return (
    <>
    <div className="cout-total" hidden={!voirCout}>
      {voirCout && entete}

      {erreur && <div className="alert">{erreur}</div>}

      {!erreur && (
        <>
          <h3 className="cout-total__titre">Ce que le produit me coûte</h3>

          <div className="cout-total__corps">
            <div className="cout-total__montant">
              {/* Le chiffre reste affiché pendant le rechargement, en retrait :
                  le vider ferait clignoter la page à chaque clic, et un blanc
                  se lit comme « zéro ». */}
              <span className={pale}>{dollars.toFixed(2)} $</span>
              <span className="cout-total__euros">
                {(dollars * EURO_PAR_DOLLAR).toFixed(2).replace('.', ',')} €
              </span>
            </div>

            {/* DEUX BULLES, ET C'EST TOUTE LA CORRECTION.

                Le total mêlait ce que les familles consomment et ce que le
                produit dépense tout seul — bilans, planches, observations.
                On lisait donc « ce que les familles me coûtent : 0,04 $ »
                au-dessus d'un tableau où aucune famille n'avait rien
                dépensé, sans rien pour expliquer l'écart. Les postes de fond
                étaient déjà calculés par l'API et simplement jamais affichés.

                DEUX SURFACES PLUTÔT QUE DEUX TITRES : les deux groupes ne
                s'additionnent pas dans la même logique — l'un suit les
                familles, l'autre suit le produit — et une liste unique, même
                bien espacée, invite à les lire comme une seule colonne de
                chiffres. La séparation doit être visible, pas déduite. */}
            <div className="cout-total__groupes">
              <section className="cout-bulle">
                <header className="cout-bulle__entete">
                  <div className="cout-bulle__nom">
                    Consommé par les familles
                    <small>ce que les cours ont brûlé</small>
                  </div>
                  <strong className="cout-bulle__somme">
                    {famillesDollars.toFixed(2)} $
                  </strong>
                </header>

                <ul className="cout-bulle__lignes">
                  <li>
                    <span>
                      Dialogue
                      <small>mesuré sur {(cout?.tours ?? 0).toLocaleString('fr-FR')} {accord(cout?.tours ?? 0, 'tour')} de parole</small>
                    </span>
                    <strong>{(cout?.dialogueDollars ?? 0).toFixed(2)} $</strong>
                  </li>
                  {/* UNE LIGNE PAR VOIX QUI A PARLÉ — Camara, le 28/09/2026 :
                      « si je bascule de l'un à l'autre, les prix doivent être
                      différenciés ; si je n'utilise pas l'un ou l'autre, il
                      n'apparaîtra pas ». Le serveur ne renvoie que les modèles
                      qui ont dit au moins un tour sur la période. */}
                  {(cout?.voix?.length ?? 0) > 0 ? (
                    cout.voix.map((v) => (
                      <li key={v.modele}>
                        <span>
                          Synthèse vocale — {nomVoix(v)}
                          <small>
                            {v.mesure
                              ? `mesurée sur ${Number(v.appels).toLocaleString('fr-FR')} ${accord(v.appels, 'appel')}`
                                + ` · ${Number(v.jetonsSortie).toLocaleString('fr-FR')} ${accord(v.jetonsSortie, 'jeton audio facturé', 'jetons audio facturés')}`
                              : `estimée sur ${v.tours.toLocaleString('fr-FR')} ${accord(v.tours, 'tour')}`
                                + ` · ${Number(v.prixMinute).toLocaleString('fr-FR', { maximumFractionDigits: 5 })} $ la minute`}
                          </small>
                        </span>
                        <strong>{v.dollars.toFixed(2)} $</strong>
                      </li>
                    ))
                  ) : (
                    <li>
                      <span>
                        Synthèse vocale
                        <small>estimée d'après ces mêmes tours</small>
                      </span>
                      <strong>{(cout?.voixDollars ?? 0).toFixed(2)} $</strong>
                    </li>
                  )}

                  {/* LA GÉNÉRATION DES FICHES — Camara, le 15/10/2026 : « il
                      faudrait une nouvelle ligne génération de fiches ». La
                      lecture des cours et la rédaction des fiches, au tarif
                      exact des jetons ; ce qu'elles ont produit en dessous. */}
                  <li>
                    <span>
                      Génération de fiches
                      <small>
                        {(cout?.fichesCreees ?? 0).toLocaleString('fr-FR')} fiche{(cout?.fichesCreees ?? 0) > 1 ? 's' : ''}
                        {' · '}
                        {(cout?.coursLus ?? 0).toLocaleString('fr-FR')} cours lu{(cout?.coursLus ?? 0) > 1 ? 's' : ''}
                        {' · '}
                        {(cout?.fichesAppels ?? 0).toLocaleString('fr-FR')} appel{(cout?.fichesAppels ?? 0) > 1 ? 's' : ''}
                      </small>
                    </span>
                    <strong>{(cout?.fichesDollars ?? 0).toFixed(2)} $</strong>
                  </li>

                  {/* LES PODCASTS — Camara, le 15/11/2026 : « je veux une ligne podcasts avec le montant, même si
                      c'est lié à Gemini ; ça ne vient pas de la discussion avec les élèves ». Le texte et la voix des
                      épisodes, sortis des frais de fond et de la synthèse vocale des cours. */}
                  <li>
                    <span>
                      Podcasts
                      <small>
                        {(cout?.podcastsEpisodes ?? 0).toLocaleString('fr-FR')} épisode{(cout?.podcastsEpisodes ?? 0) > 1 ? 's' : ''}
                        {' · '}
                        texte {(cout?.podcastsTexteDollars ?? 0).toFixed(2)} $
                        {' · '}
                        voix {(cout?.podcastsVoixDollars ?? 0).toFixed(2)} $
                        {' · '}
                        {(cout?.podcastsAppels ?? 0).toLocaleString('fr-FR')} appel{(cout?.podcastsAppels ?? 0) > 1 ? 's' : ''}
                      </small>
                    </span>
                    <strong>{(cout?.podcastsDollars ?? 0).toFixed(2)} $</strong>
                  </li>

                  {/* LES DOCUMENTS ENVOYÉS — Camara, le 26/11/2026 : « le prix de quand un enfant upload un document ».
                      La lecture des photos et des PDF à l'envoi (séance, cours d'un contrôle, examen blanc), sortie des
                      frais de fond. Ce que le professeur en dit ensuite est dans le dialogue. */}
                  <li>
                    <span>
                      Documents envoyés
                      <small>
                        lecture à l'envoi · {(cout?.documentsAppels ?? 0).toLocaleString('fr-FR')} appel{(cout?.documentsAppels ?? 0) > 1 ? 's' : ''}
                      </small>
                    </span>
                    <strong>{(cout?.documentsDollars ?? 0).toFixed(2)} $</strong>
                  </li>
                </ul>
              </section>

              <section className="cout-bulle">
                <header className="cout-bulle__entete">
                  <div className="cout-bulle__nom">
                    Frais de fond
                    <small>hors forfait des familles</small>
                  </div>
                  <strong className="cout-bulle__somme">
                    {(cout?.tachesDeFondDollars ?? 0).toFixed(2)} $
                  </strong>
                </header>

                <ul className="cout-bulle__lignes">
                  {postes.length === 0 && (
                    <li className="cout-bulle__vide">
                      Aucun appel de fond sur la période.
                    </li>
                  )}
                  {postes.map((poste) => (
                    <li key={poste.origine}>
                      <span>
                        {LIBELLES_POSTES[poste.origine] ?? poste.origine}
                        <small>
                          {(poste.appels ?? 0).toLocaleString('fr-FR')} appel
                          {(poste.appels ?? 0) > 1 ? 's' : ''}
                        </small>
                      </span>
                      <strong>{(poste.dollars ?? 0).toFixed(2)} $</strong>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>

          {/* Le temps de cours, sous le coût : c'est ce qui le produit. Les
              deux se lisent ensemble — un coût qui monte sans que les heures
              suivent, c'est un problème ; les deux ensemble, c'est le produit
              qui marche. */}
          <div className="cout-total__heures">
            <span className={`cout-total__heures-valeur ${pale}`}>
              {enHeures(cout?.minutesTravaillees)}
            </span>
            <span className="cout-total__heures-note">
              de cours donnés sur la période, recalculés depuis les échanges —
              légèrement inférieurs au compteur des forfaits, dont les
              conversations purgées ont emporté la trace.
            </span>
          </div>
        </>
      )}
    </div>

    {/* SOUS LE COÛT, SUR LA MÊME PÉRIODE : le revenu, puis le bénéfice ou la
        perte. Le coût lui est passé en euros tant qu'il est connu. */}
    <RevenuTotal
      periode={periode}
      decalage={decalage}
      coutEuros={cout ? dollars * EURO_PAR_DOLLAR : null}
      visible={voirRevenu}
      entete={voirCout ? null : entete}
      afficherResultat={voirCout}
    />
    </>
  );
}

/**
 * LES CRÉDITS DE FICHES DE RÉVISION D'UNE FAMILLE — 16/10/2026. Le solde et
 * ses mouvements, affichés là où on les ajuste, comme pour les heures.
 */
function HistoriqueCreditsFiches({ parentId }) {
  const [donnees, setDonnees] = useState(null);
  const [erreur, setErreur] = useState(null);

  useEffect(() => {
    let vivant = true;

    getHistoriqueCreditsFiches(parentId)
      .then(({ data }) => { if (vivant) setDonnees(data ?? { solde: 0, lignes: [] }); })
      .catch(() => { if (vivant) setErreur("L'historique n'a pas pu être chargé."); });

    return () => { vivant = false; };
  }, [parentId]);

  if (erreur) return <p className="modale__note">{erreur}</p>;
  if (!donnees) return <p className="modale__note">Chargement de l’historique…</p>;

  const credits = (n) => `${n > 0 ? '+' : ''}${n} crédit${Math.abs(n) > 1 ? 's' : ''}`;

  return (
    <div className="historique-heures">
      <p className="modale__note">
        Solde actuel : <strong>{donnees.solde} crédit{donnees.solde > 1 ? 's' : ''}</strong>
        {' '}(1 crédit = 1 cours importé, une fois les 10 cours du mois de l’enfant utilisés).
      </p>

      {donnees.lignes.length === 0 ? (
        <p className="modale__note">Aucun crédit acheté ni ajusté sur ce compte.</p>
      ) : (
        <>
          <h3 className="historique-heures__titre">Historique</h3>
          <ul className="historique-heures__lignes">
            {donnees.lignes.map((l, i) => (
              <li key={`${l.date}-${i}`} className={l.dateRemboursement ? 'est-repris' : ''}>
                <span className="historique-heures__quand">
                  {new Date(l.date).toLocaleDateString('fr-FR')}
                </span>

                <span className={`historique-heures__minutes ${l.credits < 0 ? 'est-retrait' : ''}`}>
                  {credits(l.credits)}
                </span>

                <span className="historique-heures__motif" title={l.motif ?? undefined}>
                  {l.motif
                    ? l.motif
                    : l.prixCentimes > 0
                      ? `Acheté ${(l.prixCentimes / 100).toFixed(2).replace('.', ',')}\u00A0€`
                      : 'Offert'}
                </span>

                {l.dateRemboursement && (
                  <span className="historique-heures__repris">
                    repris le {new Date(l.dateRemboursement).toLocaleDateString('fr-FR')}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/**
 * L'historique du pot d'heures supplémentaires d'un compte.
 *
 * AFFICHÉ LÀ OÙ ON AJUSTE, et pas dans un écran à part : le moment où l'on a
 * besoin de savoir ce qui a déjà été donné est exactement celui où l'on
 * s'apprête à donner. Un historique rangé ailleurs ne serait pas consulté.
 */
function HistoriqueHeures({ parentId }) {
  const [lignes, setLignes] = useState(null);
  const [erreur, setErreur] = useState(null);

  useEffect(() => {
    let vivant = true;

    getHistoriqueHeures(parentId)
      .then(({ data }) => { if (vivant) setLignes(data ?? []); })
      .catch(() => { if (vivant) setErreur("L'historique n'a pas pu être chargé."); });

    return () => { vivant = false; };
  }, [parentId]);

  if (erreur) return <p className="modale__note">{erreur}</p>;
  if (!lignes) return <p className="modale__note">Chargement de l’historique…</p>;

  if (lignes.length === 0) {
    return <p className="modale__note">Aucune heure supplémentaire sur ce compte.</p>;
  }

  return (
    <div className="historique-heures">
      <h3 className="historique-heures__titre">Historique</h3>

      <ul className="historique-heures__lignes">
        {lignes.map((l, i) => (
          <li key={`${l.date}-${i}`} className={l.dateRemboursement ? 'est-repris' : ''}>
            <span className="historique-heures__quand">
              {new Date(l.date).toLocaleDateString('fr-FR')}
            </span>

            <span className={`historique-heures__minutes ${l.minutes < 0 ? 'est-retrait' : ''}`}>
              {l.minutes > 0 ? '+' : ''}{l.minutes} min
            </span>

            {/* Le motif pour un ajustement, le prix pour un achat : les deux
                répondent à « d'où viennent ces heures », jamais en même temps. */}
            {/* Le texte complet au survol : la mise en page le fait tenir dans
                tous les cas testés, mais un motif de deux cents caractères
                reste possible — le champ les autorise. Mieux vaut un recours
                qui ne sert jamais qu'un motif qu'on devine. */}
            <span className="historique-heures__motif" title={l.motif ?? undefined}>
              {l.motif
                ? l.motif
                : l.prixCentimes > 0
                  ? `Acheté ${(l.prixCentimes / 100).toFixed(2).replace('.', ',')}\u00A0€`
                  : 'Offert'}
            </span>

            {l.dateRemboursement && (
              <span className="historique-heures__repris">
                repris le {new Date(l.dateRemboursement).toLocaleDateString('fr-FR')}
              </span>
            )}
          </li>
        ))}
      </ul>

      {/* UNE RECHARGE NE SE REPORTE PAS. Sans ce rappel, on additionne les
          lignes de tête et on ne comprend pas pourquoi le pot ne correspond
          pas : seules celles de la période en cours comptent. */}
      <p className="modale__note">
        Seules les lignes de la période en cours alimentent le pot : les heures
        supplémentaires ne se reportent pas d’une période à l’autre.
      </p>
    </div>
  );
}

/**
 * LES ÉTATS D'UN COMPTE — Camara, le 16/10/2026. Les clés viennent du serveur
 * (`EtatsCompte`), qui les calcule ; l'écran ne fait que les nommer.
 */
// La valeur du filtre « Forfait » pour un parent sans abonnement (aucune formule ne s'appelle ainsi).
const SANS_FORFAIT = '__sans_forfait__';

const ETATS_COMPTE = [
  { cle: 'actif', libelle: 'Actif', aide: 'Tout est en ordre : formule payée, ou compte exempté.' },
  { cle: 'offert', libelle: 'Offert', aide: 'Abonnement offert par l’administration, en cours.' },
  { cle: 'essai', libelle: 'En essai', aide: 'L’essai gratuit est en cours.' },
  { cle: 'inactif', libelle: 'Inactif', aide: 'Aucun abonnement en cours : jamais souscrit, résilié, essai terminé ou en pause.' },
  { cle: 'refuse', libelle: 'Paiement refusé', aide: 'Un prélèvement n’est pas passé ; Stripe réessaie pendant deux semaines. Séances suspendues jusqu’au règlement.' },
  { cle: 'suspendu', libelle: 'Suspendu', aide: 'Paiement refusé et rien de réglé depuis deux semaines : suspendu jusqu’au règlement de la facture.' },
  { cle: 'banni', libelle: 'Banni', aide: 'L’adresse de ce parent est bannie.' },
];

function EtatCompte({ etat }) {
  const connu = ETATS_COMPTE.find((e) => e.cle === (etat ?? 'inactif')) ?? ETATS_COMPTE.find((e) => e.cle === 'essai');
  return (
    <span className={`etat-compte etat-compte--${connu.cle}`} title={connu.aide}>
      {connu.libelle}
    </span>
  );
}

/**
 * Les places aux séances d'une famille au-delà de sa formule (#69 v5, recherche élargie : accord plus loin dans la phrase) :
 * « seul un enfant aura une place, le premier arrivé », jamais « seuls un enfant auront une place, les premiers arrivés ».
 */
export function placesAuxSeances(maximum) {
  return maximum > 1
    ? `seuls ${maximum} enfants auront une place, les premiers arrivés`
    : 'seul un enfant aura une place, le premier arrivé';
}

/**
 * Ce que la confirmation de suppression d'un parent annonce. « ses 1 profil(s) » sonnait faux (même famille que le
 * signalement #69) : le déterminant suit le nombre, et un compte sans enfant n'annonce aucun profil.
 */
export function libelleSuppressionParent(p) {
  const profils = p.nombreEleves > 1
    ? ` et ses ${p.nombreEleves} profils`
    : p.nombreEleves === 1 ? ' et son profil' : '';
  const abonnement = p.formule ? `, en résiliant son abonnement ${p.formule} chez Stripe` : '';
  return `le compte ${p.mail}${profils}${abonnement}`;
}

/**
 * F5 GARDE LA SECTION OUVERTE (Camara, le 24/11/2026 : « quand je fais un F5 dans l'admin, ça me ramène
 * toujours à la page des statistiques »). L'onglet et le sous-onglet des mails vivent dans `sessionStorage` :
 * propre à l'onglet du NAVIGATEUR, il survit au rechargement, et un nouvel onglet repart des statistiques.
 * Une adresse `?onglet=…` (notification de courriel, jeu de test) garde la priorité : ses effets passent après.
 * Une section qui n'est plus permise se replie sur la première autorisée, comme avant.
 */
const CLE_ONGLET_ADMIN = 'mimia-admin-onglet';
const CLE_SOUS_ONGLET_ADMIN = 'mimia-admin-sous-onglet';

function lireMemoireAdmin(cle, defaut) {
  try { return sessionStorage.getItem(cle) || defaut; } catch { return defaut; }
}

function ecrireMemoireAdmin(cle, valeur) {
  try { sessionStorage.setItem(cle, valeur); } catch { /* navigation privée stricte : F5 ramènera au défaut */ }
}

export default function Admin() {
  const dispatch = useDispatch();
  const {
    resume, serieRequetes, serieParents, serieEleves, serieAbonnements,
    parents, eleves, elevesTableau,
    granularite, eleveFiltre, recherche, rechercheEleve, parentFiltre, loading, muting, error,
    fiche, ficheLoading, ficheError,
  } = useSelector((state) => state.admin);

  // Les Modes ferment ou ouvrent le site pour tout le monde : ils restent au
  // super-administrateur. Cacher l onglet n est PAS l autorisation — l API
  // refuse ces routes de son côté ; c est seulement ne pas montrer une porte
  // qu on n ouvrira pas.
  const { estSuperAdmin } = useSelector((state) => state.auth);
  const { niveaux, academies } = useSelector((state) => state.referentiel);

  /**
   * LES SECTIONS QUE CE COMPTE A LE DROIT DE VOIR — Camara, le 17/09/2026.
   *
   * `null` tant que le serveur n'a pas répondu : la barre reste vide pendant
   * ce temps-là, et c'est le bon défaut. Afficher tout puis retirer aurait
   * montré, une fraction de seconde, des sections auxquelles la personne n'a
   * pas droit — et sur une connexion lente, bien plus longtemps.
   *
   * CACHER N'EST PAS AUTORISER, et ça vaut d'être écrit : ces droits règlent
   * ce qui s'affiche. Les routes de l'API restent ouvertes à tout
   * administrateur. Segmenter l'API section par section est un autre
   * chantier — voir la note remise à Camara le 17/09/2026.
   */
  const [ongletsAutorises, setOngletsAutorises] = useState(null);

  const [onglet, setOnglet] = useState(() => lireMemoireAdmin(CLE_ONGLET_ADMIN, 'stats'));

  // La messagerie d'abord : c'est celle qu'on ouvre tous les jours, alors
  // qu'une diffusion se prépare trois fois par an.
  const [sousOnglet, setSousOnglet] = useState(() => lireMemoireAdmin(CLE_SOUS_ONGLET_ADMIN, 'messagerie'));

  useEffect(() => { ecrireMemoireAdmin(CLE_ONGLET_ADMIN, onglet); }, [onglet]);
  useEffect(() => { ecrireMemoireAdmin(CLE_SOUS_ONGLET_ADMIN, sousOnglet); }, [sousOnglet]);
  // Dans la messagerie : « Ma boîte » ou la boîte commune du support (17/10/2026).
  const [boiteMessagerie, setBoiteMessagerie] = useState('moi');

  // VENU D'UNE NOTIFICATION DE COURRIEL (19/10/2026) : `?onglet=mails&boite=moi`
  // ouvre la messagerie, sur la bonne boîte — même si la page était déjà là.
  //
  // RELU À CHAQUE CLIC, MÊME VERS LA MÊME ADRESSE (20/10/2026) : après un premier
  // passage, l'adresse garde ?onglet=mails ; changer d'onglet à la main ne la
  // touche pas, et l'icône des mails renvoyait vers une adresse identique, sans
  // effet. La clé de navigation, elle, change à chaque clic.
  const { search, key: cleNavigation } = useLocation();

  // LE MENU DES SECTIONS SE COLLE SOUS LA BARRE DU SITE, SUR TÉLÉPHONE
  // (Camara, le 20/10/2026). La hauteur de cette barre change (connexion,
  // thème, bandeau d'information) : on la mesure plutôt que de la deviner.
  useEffect(() => {
    const barre = document.querySelector('.navbar');
    if (!barre) return undefined;
    const poser = () => document.documentElement.style.setProperty(
      '--hauteur-navbar', `${Math.round(barre.getBoundingClientRect().height)}px`,
    );
    poser();
    const Observateur = window.ResizeObserver;
    const observateur = Observateur ? new Observateur(poser) : null;
    observateur?.observe(barre);
    window.addEventListener('resize', poser);
    return () => {
      observateur?.disconnect();
      window.removeEventListener('resize', poser);
    };
  }, []);
  // LE JEU DE TEST À OUVRIR, venu d'un signalement admin (06/11/2026) : par un clic dans l'onglet, ou par
  // l'adresse `?onglet=jeux_tests&jeu=…&ligne=…` (Ctrl+clic, nouvel onglet). L'onglet « Jeux de tests »
  // l'ouvre une fois puis le rend : revenir plus tard sur l'onglet montre la liste, comme d'habitude.
  const [cibleJeu, setCibleJeu] = useState(null);
  const ouvrirJeuDeTest = useCallback((jeuId, ligneId) => {
    setCibleJeu({ jeuId, ligneId, cle: Date.now() });
    setOnglet('jeux_tests');
  }, []);

  useEffect(() => {
    const parametres = new URLSearchParams(search);
    if (parametres.get('onglet') !== 'jeux_tests') return;
    const jeuId = Number(parametres.get('jeu'));
    const ligneId = Number(parametres.get('ligne'));
    setOnglet('jeux_tests');
    if (jeuId > 0) setCibleJeu({ jeuId, ligneId: ligneId > 0 ? ligneId : null, cle: cleNavigation });
  }, [search, cleNavigation]);

  // L'ADRESSE DIRECTE `/admin?onglet=reseaux` (07/12/2026), comme `onglet=jeux_tests`.
  // `&sous=planning` (Min's 6344, 10/12/2026) : le sous-onglet à ouvrir, relu à chaque clic (clé de navigation).
  const [demandeReseaux, setDemandeReseaux] = useState(null);
  useEffect(() => {
    const parametres = new URLSearchParams(search);
    if (parametres.get('onglet') !== 'reseaux') return;
    setOnglet('reseaux');
    const sous = parametres.get('sous');
    if (sous) setDemandeReseaux({ sous, cle: cleNavigation });
  }, [search, cleNavigation]);
  // Quitter l'onglet oublie la demande : y revenir à la main rouvre le sous-onglet habituel. Seulement au vrai
  // passage « reseaux → autre onglet » : au 1er affichage, cet effet tourne dans le même passage que celui qui pose
  // la demande (l'onglet vaut encore l'ancien) et l'aurait effacée aussitôt.
  const ongletPrecedent = useRef(onglet);
  useEffect(() => {
    if (ongletPrecedent.current === 'reseaux' && onglet !== 'reseaux') setDemandeReseaux(null);
    ongletPrecedent.current = onglet;
  }, [onglet]);

  useEffect(() => {
    const parametres = new URLSearchParams(search);
    if (parametres.get('onglet') !== 'mails') return;
    setOnglet('mails');
    setSousOnglet('messagerie');
    setBoiteMessagerie(parametres.get('boite') === 'support' ? 'support' : 'moi');

    // EN HAUT DE L'ÉCRAN : LE CHOIX « MA BOÎTE / SUPPORT » (Camara, le 20/10/2026),
    // sur téléphone comme sur ordinateur. On attend que l'onglet soit peint, puis
    // on cale ce choix juste sous la barre du site — collante, elle le cacherait.
    let fini = false;
    let essais = 0;
    const viser = () => {
      if (fini) return;
      const cible = document.querySelector('.boites-onglets');
      if (!cible) {
        essais += 1;
        if (essais < 60) window.requestAnimationFrame(viser);
        return;
      }
      const barre = document.querySelector('.navbar')?.getBoundingClientRect().height ?? 0;

      // SUR TÉLÉPHONE, LE MENU DES SECTIONS EST COLLÉ SOUS LA BARRE (20/10/2026) :
      // il recouvrait « Ma boîte / Support ». Quand il est collant, sa hauteur
      // et son décalage s'ajoutent à ce qu'il faut laisser libre en haut.
      const menu = document.querySelector('.onglets--admin');
      const menuColle = menu && window.getComputedStyle(menu).position === 'sticky'
        ? menu.getBoundingClientRect().height + 8
        : 0;

      const doux = !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      window.scrollTo({
        top: Math.max(0, cible.getBoundingClientRect().top + window.scrollY - barre - menuColle - 12),
        behavior: doux ? 'smooth' : 'auto',
      });
      cible.querySelector('[aria-selected="true"]')?.focus?.({ preventScroll: true });
    };
    window.requestAnimationFrame(viser);
    return () => { fini = true; };
  }, [search, cleNavigation]);
  const [edition, setEdition] = useState(null);

  // L'élève dont on regarde le calendrier — l'objet entier, pas seulement
  // son id : la fenêtre a besoin du prénom pour son titre, et le tableau l'a
  // déjà sous la main, pas la peine de le redemander.
  const [calendrierEleve, setCalendrierEleve] = useState(null);

  // Le parent qu’on s’apprête à bannir, et le compteur qui fait relire la
  // liste après coup. Deux états plutôt qu’un couplage entre les deux
  // composants : le tableau n’a pas à connaître la liste, il annonce
  // seulement qu’elle a changé.
  const [aBannir, setABannir] = useState(null);

  /** Le compte dont le super-administrateur règle les droits, ou null. */
  /**
   * LES RÔLES (17/10/2026), pour les listes déroulantes de la table et du
   * formulaire « Nouveau parent ». Le super-administrateur seul les lit et les
   * attribue ; les autres voient le nom du rôle, sans pouvoir le changer.
   */
  const [roles, setRoles] = useState([]);
  const chargerRoles = useCallback(async () => {
    try {
      const { data } = await getRoles();
      setRoles(data.roles ?? []);
    } catch {
      setRoles([]);
    }
  }, []);

  useEffect(() => {
    if (estSuperAdmin) chargerRoles();
  }, [estSuperAdmin, chargerRoles]);

  /** Le parent pour qui l'on crée un enfant (16/10/2026), ou null. */
  const [creationEnfantPour, setCreationEnfantPour] = useState(null);
  // LA MODIFICATION D'UN ENFANT, DANS LA FENÊTRE DU PARENT (05/12/2026) : l'identifiant de l'enfant, ou null.
  const [modificationEnfant, setModificationEnfant] = useState(null);

  /** Le parent à qui l'on offre un abonnement (13/11/2026), ou null. */
  const [offrirPour, setOffrirPour] = useState(null);
  // LE BOUTON « MAIL » (Camara, 04/12/2026) : la fenêtre « Nouveau message du support », adresse du parent saisie.
  const [mailPour, setMailPour] = useState(null);

  // ARRÊTER UN ABONNEMENT OFFERT (13/11/2026) : tout de suite, sur
  // confirmation ; le parent repasse sans forfait.
  const arreterOffre = async (p) => {
    const nom = [p.prenom, p.nom].filter(Boolean).join(' ') || p.mail;
    if (!window.confirm(`Arrêter maintenant l’abonnement offert à ${nom} ? Ses cours s’arrêtent aussitôt.`)) return;
    try {
      await arreterAbonnementOffert(p.id);
    } catch (ex) {
      window.alert(ex?.response?.data?.message ?? 'L’abonnement offert n’a pas pu être arrêté. Réessayez.');
    }
    dispatch(chargerAdmin());
  };

  // LA CRÉATION SE DIT (16/10/2026) : sans un mot, on ne savait pas si
  // l'enfant existait — la liste se recharge, mais son compteur seul ne se
  // remarque pas. Le message s'efface tout seul après huit secondes.
  const [enfantCree, setEnfantCree] = useState(null);

  // ET CELLE D'UN PARENT, avec son essai (16/10/2026) : ouvert d'office à la
  // création, sauf essais fermés ou adresse qui a déjà eu le sien.
  const [parentCree, setParentCree] = useState(null);
  useEffect(() => {
    if (!parentCree) return undefined;
    const minuteur = setTimeout(() => setParentCree(null), 10000);
    return () => clearTimeout(minuteur);
  }, [parentCree]);
  useEffect(() => {
    if (!enfantCree) return undefined;
    const minuteur = setTimeout(() => setEnfantCree(null), enfantCree.horsFormule ? 15000 : 8000);
    return () => clearTimeout(minuteur);
  }, [enfantCree]);

  /**
   * LE TRI DU TABLEAU DES PARENTS — Camara, le 17/09/2026.
   *
   * `inscription` en décroissant est le défaut, c'est-à-dire l'ordre que
   * l'API rend déjà : le tableau ne bouge pas tant qu'on n'a rien demandé.
   *
   * ICI ET NON SUR LE SERVEUR. Les parents sont tous chargés — c'est ce même
   * tableau qui affiche leur consommation et leur coût —, et un aller-retour
   * par changement de tri rendrait lent un classement qui doit être immédiat.
   * Le jour où la liste comptera des milliers de lignes, elle sera paginée,
   * et le tri suivra la pagination côté serveur.
   */
  const [triParents, setTriParents] = useState({ cle: 'inscription', sens: 'desc' });

  // LA LIGNE CHOISIE RESTE SURLIGNÉE (Camara, 07/12/2026) : un clic sur une ligne des Parents ou des Élèves la
  // marque, pour ne pas la perdre en faisant défiler un tableau large. Un 2e clic l'enlève ; les boutons, liens et
  // champs de la ligne gardent leur rôle (ils ne la choisissent pas).
  const [ligneParent, setLigneParent] = useState(null);
  const [ligneEleve, setLigneEleve] = useState(null);

  // LE FILTRE PAR ÉTAT DU COMPTE (16/10/2026) : '' = tous.
  const [etatFiltre, setEtatFiltre] = useState('');
  const [formuleFiltre, setFormuleFiltre] = useState('');
  const [versionBannis, setVersionBannis] = useState(0);

  // Son propre message d'erreur, et non celui de l'écran : `error` vient du
  // magasin Redux, il s'affiche tout en haut de la page — donc DERRIÈRE la
  // modale, invisible pour qui vient de cliquer.
  const [erreurBannissement, setErreurBannissement] = useState(null);

  /**
   * Le compte dont on est en train de changer le rôle.
   *
   * Un identifiant plutôt qu'un booléen : c'est ce qui permet de n'attendre que
   * sur la ligne cliquée, et pas sur toutes.
   */
  const [roleEnCours, setRoleEnCours] = useState(null);

  /**
   * Autorise ou interdit l'ajout d'un enfant, pour CE parent.
   *
   * LE MÊME VERROU PAR LIGNE que le droit d'administration : sans lui, un
   * double clic sur deux lignes voisines laisserait croire que la seconde
   * n'a pas répondu.
   */
  const [ajoutEnfantEnCours, setAjoutEnfantEnCours] = useState(null);

  const basculerAjoutEnfant = async (parent) => {
    setAjoutEnfantEnCours(parent.id);

    try {
      await definirAjoutEnfant(parent.id, parent.peutAjouterEnfant === false);

      // On recharge plutôt que de retoucher la ligne : même raison que pour
      // le droit d'administration juste en dessous.
      dispatch(chargerAdmin());
    } catch {
      // Silencieux à dessein : un droit non accordé se voit à la ligne qui
      // n'a pas changé.
    } finally {
      setAjoutEnfantEnCours(null);
    }
  };

  /**
   * L'ESPACE PARENT ET SES FICHES (16/10/2026) — Camara : « dans les droits, il
   * faut cette option à cocher pour donner l'autorisation ». Pour tout parent ;
   * un administrateur coché n'a ni limite ni quota. Même verrou par ligne.
   */
  const [fichesParentEnCours, setFichesParentEnCours] = useState(null);

  const basculerFichesParent = async (parent) => {
    setFichesParentEnCours(parent.id);
    try {
      await definirFichesParent(parent.id, !parent.peutCreerFiches);
      dispatch(chargerAdmin());
    } catch {
      // Silencieux, comme l'ajout d'enfant : la ligne qui n'a pas changé le dit.
    } finally {
      setFichesParentEnCours(null);
    }
  };

  const changerRole = async (parent, roleId) => {
    setRoleEnCours(parent.id);

    try {
      await definirRoleParent(parent.id, roleId ? Number(roleId) : null);
      chargerRoles();

      // On recharge plutôt que de retoucher la ligne à la main : le tableau
      // porte une douzaine de chiffres dérivés, et en corriger un seul ferait
      // diverger l'affichage de la base au premier oubli.
      dispatch(chargerAdmin());
    } catch {
      // Silencieux à dessein : un droit non accordé se voit à la ligne qui n'a
      // pas changé, et l'erreur globale du tableau de bord dit le reste.
    } finally {
      setRoleEnCours(null);
    }
  };

  /**
   * Le rangement du tableau des élèves.
   *
   * ICI ET NON DANS LE STORE : c'est une préférence d'affichage du moment, qui
   * n'a pas à survivre à la visite — les filtres, eux, viennent tout juste
   * d'être remis à plat au départ pour cette raison exacte.
   *
   * Le tri est fait dans le NAVIGATEUR parce que la liste y est déjà entière :
   * la demander au serveur ajouterait un aller-retour pour ranger ce qu'on a
   * déjà sous la main.
   */
  const [triEleves, setTriEleves] = useState({ colonne: 'activite', ascendant: false });

  const elevesRanges = useMemo(
    () => ranger(elevesTableau, triEleves.colonne, triEleves.ascendant),
    [elevesTableau, triEleves],
  );

  const trierEleves = (colonne) => setTriEleves((actuel) => suivant(actuel, colonne));

  const [saisieParents, setSaisieParents] = useSaisieDifferee(
    (terme) => dispatch(rechercher(terme)), 350, recherche,
  );
  const [saisieEleves, setSaisieEleves] = useSaisieDifferee(
    (terme) => dispatch(rechercherEleve(terme)), 350, rechercheEleve,
  );

  /**
   * CE QUE CE COMPTE A LE DROIT DE VOIR.
   *
   * Demandé au serveur À CHAQUE VISITE, et non lu dans le jeton : un claim se
   * fige à la connexion, et le super-administrateur qui coche une section
   * verrait l'intéressé sans elle jusqu'à sa prochaine reconnexion — sans
   * savoir pourquoi, ni que c'est ce qu'il faut faire.
   *
   * UN ÉCHEC NE DONNE RIEN. Une liste vide vaut mieux qu'une liste complète
   * par défaut : on ne montre pas des sections parce qu'une requête a raté.
   */
  /**
   * LA BARRE D’ONGLETS, RÉDUITE À CE QUE CE COMPTE A LE DROIT DE VOIR.
   *
   * L'ORDRE EST CELUI DE LA LISTE, PAS CELUI DES DROITS. Un administrateur
   * qui reçoit « Idées » et « Parents » les voit dans le même ordre que tout
   * le monde : deux personnes qui se parlent décrivent alors la même barre.
   *
   * LES MODES RESTENT AU SUPER-ADMINISTRATEUR et ne passent pas par les
   * droits : ils ferment ou ouvrent le site pour tout le monde, et ça ne se
   * délègue pas. C'est pour ça qu'ils ne figurent pas dans la fenêtre des
   * cases à cocher.
   */
  const sections = useMemo(() => {
    const toutes = [
      { cle: 'stats', libelle: 'Statistiques' },
      { cle: 'frequentation', libelle: 'Fréquentation' },
      { cle: 'parents', libelle: `Parents (${parents.length})` },
      // JUSTE APRÈS LES PARENTS (Camara, 07/12/2026) : on passe de l'un à l'autre sans traverser la barre.
      { cle: 'eleves', libelle: `Élèves (${eleves.length})` },
      { cle: 'mails', libelle: 'Mails' },
      // L'HISTORIQUE DES COURRIELS ENVOYÉS (06/12/2026) : à côté des mails.
      { cle: 'historique_mails', libelle: 'Historique des mails' },
      // LES POPUPS À LA CONNEXION (11/12/2026) : à côté de l'historique des mails.
      { cle: 'popups', libelle: 'Popups' },

      // JUSTE APRÈS LES MAILS, parce que c'est de là qu'il vient : ce fut un
      // sous-onglet du courrier, et c'est là que la main va le chercher
      // pendant quelques semaines. Un onglet déplacé à l'autre bout de la
      // barre se perd, même quand la nouvelle place est plus juste.
      { cle: 'promos', libelle: 'Promos' },
      // LES CODES PROMO ET LE PARRAINAGE (05/12/2026) : à côté des bandeaux promotionnels.
      { cle: 'codes_promo', libelle: 'Codes promo' },
      { cle: 'avis', libelle: 'Avis' },
      ...(estSuperAdmin ? [{ cle: 'modes', libelle: 'Modes' }] : []),
      // LES RÔLES (17/10/2026) : super-administrateur seul, comme les Modes.
      ...(estSuperAdmin ? [{ cle: 'roles', libelle: 'Rôles' }] : []),
      { cle: 'schemas', libelle: 'Schémas' },

      // JUSTE AVANT LES PÉRIODES SCOLAIRES — voulu par Camara le 13/09/2026,
      // les deux se lisent ensemble : l'un dit QUAND l'année scolaire se
      // déroule, l'autre QUEL programme y est enseigné.
      { cle: 'programme', libelle: 'Programme scolaire' },
      // LES DATES OFFICIELLES DES ÉPREUVES (25/11/2026) : la veille propose, on valide ici.
      { cle: 'sessions_examens', libelle: 'Sessions d’examens' },
      // LES SUJETS DE L'ANNÉE PRÉCÉDENTE ET LEURS FICHES (29/11/2026) : exercices type pour un enfant prêt.
      { cle: 'annales', libelle: 'Les annales' },
      { cle: 'periodes', libelle: 'Périodes scolaires' },
      { cle: 'signalements', libelle: 'Signalements' },
      // CEUX DES ADMINISTRATEURS, RELIÉS AUX JEUX DE TEST (05/11/2026).
      { cle: 'signalements_admin', libelle: 'Signalements Admin' },

      // APRÈS LES SIGNALEMENTS, AVANT LA SURVEILLANCE DES FOURNISSEURS : les
      // deux premiers disent ce qui ne va pas aujourd'hui, le carnet dit ce
      // qu'on voudrait demain. Le dernier onglet, lui, ne se lit qu'en cas de
      // panne.
      { cle: 'idees', libelle: 'Idées' },
      { cle: 'jeux_tests', libelle: 'Jeux de tests' },
      { cle: 'fournisseurs', libelle: 'Anthropic / OpenAI / Gemini' },
      // L'ONGLET « RÉSEAUX SOCIAUX » (07/12/2026) : pubs Meta, puis Instagram, calendrier, X.
      { cle: 'reseaux', libelle: 'Réseaux sociaux' },
    ];

    // LE SUPER-ADMINISTRATEUR VOIT TOUT, ET SANS PASSER PAR LA LISTE DES
    // DROITS — Camara, le 17/09/2026 : « le compte super admin a accès à tous
    // les onglets d'office, actuels et futurs, et personne ne peut lui enlever
    // quoi que ce soit ».
    //
    // LE RACCOURCI EST LE POINT. On pourrait se fier à ce que le serveur lui
    // renvoie — il lui rend bien la liste complète — mais alors une section
    // ajoutée demain à cette barre et oubliée dans `OngletsAdmin.Toutes`
    // disparaîtrait de SON écran à lui, silencieusement. Ici, rien à tenir
    // à jour : il ne passe pas par le filtre, donc il ne peut pas en sortir.
    if (estSuperAdmin) return toutes;

    // Rien tant que le serveur n’a pas répondu : montrer puis retirer aurait
    // laissé voir, le temps d'une requête, des sections auxquelles cette
    // personne n'a pas droit.
    if (ongletsAutorises === null) return [];

    return toutes.filter((s) => s.cle === 'modes' || ongletsAutorises.includes(s.cle));
  }, [ongletsAutorises, estSuperAdmin, parents.length, eleves.length]);

  /**
   * LA SECTION OUVERTE DOIT ÊTRE UNE SECTION AUTORISÉE.
   *
   * `stats` est le défaut de toujours, et il ne vaut plus rien pour qui n’y a
   * pas droit : la barre s'afficherait sans onglet actif, et la page en
   * dessous serait vide. On se replie donc sur la première section ouverte.
   */
  useEffect(() => {
    if (sections.length === 0) return;
    if (sections.some((s) => s.cle === onglet)) return;

    setOnglet(sections[0].cle);
  }, [sections, onglet]);

  useEffect(() => {
    let vivant = true;

    getMesOnglets()
      .then(({ data }) => { if (vivant) setOngletsAutorises(data.onglets ?? []); })
      .catch(() => { if (vivant) setOngletsAutorises([]); });

    return () => { vivant = false; };
  }, []);

  useEffect(() => {
    dispatch(chargerAdmin());

    // Les académies servent au champ « Académie » de la fenêtre de
    // modification d'un élève — chargées une fois, comme le reste du
    // référentiel côté parent.
    dispatch(chargerReferentiel());

    // ON REPART PROPRE À CHAQUE VISITE.
    //
    // Les filtres vivent dans le store et survivaient donc au démontage :
    // quitter l'administration avec « ceo » en recherche, revenir, et un seul
    // parent s'affichait — sans qu'aucun champ ne dise pourquoi.
    //
    // La remise à plat se fait AU DÉPART et non à l'arrivée : au montage, elle
    // relancerait un chargement par-dessus celui de la ligne du dessus.
    return () => { dispatch(reinitialiserFiltres()); };
  }, [dispatch]);

  /**
   * Bascule sur l'onglet élèves, restreint au compte cliqué.
   * La recherche en cours est levée : garder « Emma » en filtre donnerait
   * l'impression que ce parent n'a qu'un seul enfant.
   */
  const voirLesEnfants = (parent) => {
    setSaisieEleves('');
    dispatch(rechercherEleve(''));
    dispatch(
      filtrerParParent({
        id: parent.id,
        libelle: [parent.prenom, parent.nom].filter(Boolean).join(' ') || parent.mail,
      }),
    );
    setOnglet('eleves');
  };

  // `donnee` porte, pour un parent, le `sub` de son compte de connexion, qui
  // vit dans l'autre base : il sert à l'effacer aussi.
  //
  // L'ADRESSE LE FAISAIT AVANT, et c'était un piège — elle peut avoir divergé
  // entre les deux bases, et l'identité n'était alors pas trouvée : les
  // données partaient, l'accès restait. Le `sub`, lui, ne bouge jamais.
  const confirmerSuppression = (operation, id, libelle, donnee) => {
    // Une suppression de parent emporte ses enfants et toutes leurs
    // conversations : elle mérite une confirmation explicite.
    if (window.confirm(`Supprimer ${libelle} ? Cette action est irréversible.`)) {
      dispatch(muter(operation, id, donnee));
    }
  };

  // Ce que la classe choisie dans la modale autorise : la case LVB n'existe
  // que dans les classes à LVB, les spécialités que dans la voie générale.
  // Mêmes règles que `LigneEnfant` côté parent, sur les mêmes helpers.
  /**
   * CE QU’ON LIT SUR CHAQUE LIGNE POUR LA CLASSER.
   *
   * Le rôle se trie sur TROIS NIVEAUX et non sur un booléen : le
   * super-administrateur, les administrateurs, puis tout le monde. Décroissant,
   * les rôles remontent — c'est ce qu'on attend en demandant « type
   * d'utilisateur », puisque c'est la minorité qu'on cherche. Un simple
   * « administrateur ou non » aurait mélangé le compte au-dessus de tous les
   * autres avec ceux à qui on vient d'ouvrir deux onglets.
   */
  const VALEUR_TRI = {
    inscription: (p) => p.dateCreation,
    role: (p) => (p.estSuperAdministrateur ? 2 : p.estAdministrateur ? 1 : 0),
    connexion: (p) => p.derniereConnexion,
    activite: (p) => p.derniereActivite,
    cout: (p) => p.coutDollars,
    tempsReel: (p) => p.secondesReellesPeriode,
    echanges: (p) => p.toursPeriode,
    // PRÉNOM ET NOM (Camara, 08/12/2026) : texte comparé en français ; un parent sans nom va en bas.
    prenom: (p) => p.prenom?.trim() || null,
    nom: (p) => p.nom?.trim() || null,
  };

  // LE FILTRE PAR FORMULE (Camara, 08/12/2026) : '' = toutes, SANS_FORFAIT = aucun abonnement.
  const formuleDe = (p) => p.formule || SANS_FORFAIT;
  const parentsTries = useMemo(
    () => trier(
      parents.filter((p) => (!etatFiltre || (p.etatCompte ?? 'inactif') === etatFiltre)
        && (!formuleFiltre || formuleDe(p) === formuleFiltre)),
      VALEUR_TRI[triParents.cle] ?? VALEUR_TRI.inscription,
      triParents.sens,
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- VALEUR_TRI est une table de fonctions pures, recréée à chaque rendu mais toujours identique ; la citer relancerait le tri à chaque frappe dans la recherche.
    [parents, triParents, etatFiltre, formuleFiltre],
  );

  // Les formules présentes dans la liste reçue, avec leur nombre de parents.
  const nombreParFormule = useMemo(() => {
    const compte = {};
    parents.forEach((p) => { compte[formuleDe(p)] = (compte[formuleDe(p)] ?? 0) + 1; });
    return compte;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- formuleDe est pure.
  }, [parents]);
  const formulesPresentes = Object.keys(nombreParFormule)
    .filter((f) => f !== SANS_FORFAIT)
    .sort((a, b) => a.localeCompare(b, 'fr'));

  // L'ADRESSE CONFIRMÉE (29/11/2026) : lue sur le serveur d'identité pour les parents affichés, `{ [sub]: vrai/faux }`.
  // Avant la réponse (ou si le serveur d'identité ne répond pas), la colonne affiche « — » : jamais un « Non » inventé.
  const [emailsConfirmes, setEmailsConfirmes] = useState({});
  const subsParents = useMemo(
    () => parents.map((p) => p.identityUserId).filter(Boolean).sort().join(','),
    [parents],
  );
  useEffect(() => {
    if (!subsParents) return undefined;
    let vivant = true;
    getConfirmationsEmail(subsParents.split(','))
      .then(({ data }) => { if (vivant) setEmailsConfirmes(data ?? {}); })
      .catch(() => {});
    return () => { vivant = false; };
  }, [subsParents]);

  // Combien de parents dans chaque état, sur la liste reçue (la recherche
  // s'applique donc aussi) : le compteur de chaque entrée du filtre.
  const nombreParEtat = useMemo(() => {
    const compte = {};
    parents.forEach((p) => {
      const etat = p.etatCompte ?? 'inactif';
      compte[etat] = (compte[etat] ?? 0) + 1;
    });
    return compte;
  }, [parents]);

  const classeEdition = edition?.operation === 'modifierEleve' ? edition.niveauScolaireId : '';
  const lv2PossibleEdition = Boolean(
    niveaux.find((n) => String(n.id) === String(classeEdition))?.lv2Possible,
  );
  const specialitesEdition = specialitesDeLaClasse(niveaux, classeEdition);
  const choisirAvatarEdition = useCallback((avatar) => setEdition((ed) => (ed ? { ...ed, avatar } : ed)), []);

  /**
   * LA CRÉATION D'UN PARENT, EN TROIS APPELS ET DANS CET ORDRE : l'identité
   * sur le serveur d'identité, la fiche sur l'API métier, le rôle enfin. C'est
   * l'inverse de la suppression, et pour la même raison — le `sub` rendu par
   * le premier appel est ce qui relie la fiche au compte.
   *
   * Si le deuxième appel échouait, l'identité existerait sans fiche : la
   * première connexion du parent la créerait, rien ne serait perdu. L'erreur
   * est montrée dans la fenêtre, qui reste ouverte pour corriger.
   */
  const [creation, setCreation] = useState({ enCours: false, erreur: null });

  const creerCompteParent = async ({
    prenom, nom, mail, roleId, motDePasse, confirmation,
  }) => {
    // LES DEUX SAISIES SE COMPARENT AVANT TOUT APPEL. Un compte créé avec un
    // mot de passe mal tapé n'est rattrapable que par « mot de passe oublié »,
    // alors que l'administrateur croit l'avoir donné de vive voix.
    const mdp = lireMotDePasse({ motDePasse, confirmation });

    if (mdp.erreur) {
      setCreation({ enCours: false, erreur: mdp.erreur });
      return;
    }

    setCreation({ enCours: true, erreur: null });

    try {
      // `valeur` vaut `undefined` quand les champs sont vides : le serveur
      // retombe alors sur le courriel de choix du mot de passe.
      const propre = {
        email: mail.trim(),
        prenom: prenom.trim(),
        nom: nom.trim(),
        motDePasse: mdp.valeur,
      };

      const { data: identite } = await creerIdentite(propre);
      // LE RÔLE PART AVEC LA FICHE (17/10/2026) : le serveur ne le retient que
      // pour le super-administrateur.
      const { data: parent } = await creerParent({
        identityUserId: identite.id,
        mail: propre.email,
        prenom: propre.prenom,
        nom: propre.nom,
        roleId: estSuperAdmin && roleId ? Number(roleId) : null,
      });

      setCreation({ enCours: false, erreur: null });
      setEdition(null);
      setParentCree({ nom: [propre.prenom, propre.nom].filter(Boolean).join(' ') || propre.email, essai: parent?.essai });
      dispatch(chargerAdmin());
    } catch (e) {
      setCreation({
        enCours: false,
        erreur: e?.response?.data?.message
          ?? 'La création a échoué. Vérifiez l’adresse et réessayez.',
      });
    }
  };

  /**
   * MODIFIER UN PARENT : LA BASE D'IDENTITÉ D'ABORD, LA FICHE ENSUITE.
   *
   * Un compte vit dans deux bases — les identifiants sur le serveur
   * d'identité, la fiche de famille dans l'API métier — et cette fenêtre peut
   * toucher aux deux. L'ordre n'est pas indifférent.
   *
   * 1. L'ADRESSE DE CONNEXION — ajouté le 23/09/2026, après le signalement de
   *    Camara : « j'ai changé l'adresse mail d'un parent, mais elle ne peut
   *    plus se connecter ». La fenêtre n'appelait QUE l'API métier, qui écrit
   *    `Parents.Mail` — l'adresse d'affichage et d'envoi. L'identité gardait
   *    l'ancienne : le parent recevait ses bilans ici et ne pouvait entrer que
   *    par là. Aucune donnée perdue (la fiche tient au `sub`), mais un compte
   *    injoignable pour qui ne devinait pas.
   *
   * 2. LE MOT DE PASSE — Camara, le 17/09/2026. APRÈS l'adresse, et c'est tout
   *    l'intérêt de les avoir réunis : cette route désigne le compte PAR SON
   *    ADRESSE. Dans l'autre sens, changer les deux d'un coup aurait cherché
   *    le compte sous la nouvelle adresse, pas encore posée — un 404 pour une
   *    saisie pourtant valable.
   *
   * 3. LA FICHE, en dernier. Si l'une des étapes d'identité échoue — adresse
   *    déjà prise, compte protégé, politique de mot de passe —, la fenêtre
   *    reste ouverte avec la raison et la fiche n'a pas bougé. Dans l'autre
   *    sens, on aurait enregistré la fiche puis annoncé un échec, en laissant
   *    les deux bases en désaccord : exactement le défaut qu'on répare.
   *
   * VIDE VEUT DIRE « ON N'Y TOUCHE PAS », pour les deux : cette fenêtre sert
   * d'abord à corriger un nom mal saisi.
   */
  const [reinit, setReinit] = useState({ enCours: false, erreur: null });

  // L’ERREUR NE SURVIT PAS À LA FENÊTRE. Sans ça, un refus sur un parent —
  // « le mot de passe doit contenir un chiffre » — se raffichait à
  // l’ouverture de la fiche du suivant, qui n’y était pour rien.
  useEffect(() => {
    setReinit({ enCours: false, erreur: null });
  }, [edition?.operation, edition?.id]);

  const enregistrerParent = async (donnees, operation, id) => {
    const etapes = etapesIdentite(donnees);
    const fiche = sansMotDePasse(sansSub(donnees));

    if (etapes.erreur) {
      setReinit({ enCours: false, erreur: etapes.erreur });
      return;
    }

    setReinit({ enCours: true, erreur: null });

    try {
      if (etapes.adresse) {
        await changerEmailDe(etapes.adresse.sub, etapes.adresse.email);
      }
    } catch (e) {
      setReinit({
        enCours: false,
        erreur: e?.response?.data?.message
          ?? "L’adresse de connexion n’a pas pu être changée.",
      });
      return;
    }

    try {
      if (etapes.motDePasse) {
        await reinitialiserMotDePasseDe(etapes.motDePasse.sub, etapes.motDePasse.valeur);
      }
    } catch (e) {
      setReinit({
        enCours: false,
        // L'ADRESSE, ELLE, A BIEN CHANGÉ. Le dire évite que l'administrateur
        // réessaie tout depuis le début et se heurte à « aucun compte avec
        // cette adresse » — puisque c'est désormais la nouvelle qui existe.
        erreur: (e?.response?.data?.message ?? "Le mot de passe n’a pas pu être changé.")
          + (etapes.adresse ? " L’adresse de connexion, elle, a bien été changée." : ''),
      });
      return;
    }

    setReinit({ enCours: false, erreur: null });
    dispatch(muter(operation, id, fiche));
    setEdition(null);
  };

  const enregistrer = async (evenement) => {
    evenement.preventDefault();
    const { operation, id, mailCopie1, mailCopie2, copiesInitiales, ...donnees } = edition;

    // LES ADRESSES EN COPIE D'ABORD (Camara, 13/12/2026), et seulement si elles ont changé : refusées (adresse mal
    // écrite, celle du compte…), la fenêtre reste ouverte avec le message, et rien d'autre n'est enregistré.
    if (operation === 'modifierParent') {
      const copies = [mailCopie1 ?? '', mailCopie2 ?? ''].map((a) => a.trim());
      if (copies.join('|') !== (copiesInitiales ?? '')) {
        try {
          setReinit({ enCours: true, erreur: null });
          await modifierAdressesCopieParent(id, copies.filter(Boolean));
          setReinit({ enCours: false, erreur: null });
        } catch (e) {
          setReinit({
            enCours: false,
            erreur: e?.response?.data?.message ?? 'Les adresses en copie n’ont pas pu être enregistrées.',
          });
          return;
        }
      }
    }

    if (operation === 'creerParent') {
      creerCompteParent(sansSub(donnees));
      return;
    }

    // L'ADRESSE OU LE MOT DE PASSE TOUCHENT À L'IDENTITÉ : on passe par
    // l'enchaînement, qui sait dans quel ordre s'y prendre. Sinon — le cas le
    // plus fréquent, un nom mal saisi —, la fiche part seule.
    if (operation === 'modifierParent' && toucheAuxIdentifiants(donnees)) {
      enregistrerParent(donnees, operation, id);
      return;
    }

    // NORMALISÉ COMME LE PARENT L'ENVOIE. Une classe vide vaut « pas de
    // changement » ; une case LVB cochée dans une classe sans LVB ne part pas ;
    // les spécialités sont ramenées à ce que la classe permet.
    const charge = operation === 'modifierEleve'
      ? {
        ...donnees,
        niveauScolaireId: donnees.niveauScolaireId ? Number(donnees.niveauScolaireId) : null,
        lv2Espagnol: lv2PossibleEdition && Boolean(donnees.lv2Espagnol),
        specialites: specialitesAEnvoyer(donnees.specialites ?? [], specialitesEdition),
      }
      : operation === 'modifierParent'
        // LES DEUX CHAMPS DE MOT DE PASSE NE SONT PAS DES CHAMPS DE FICHE.
        // Laissés dans la charge, ils partiraient à l'API métier, qui les
        // ignorerait — mais on aurait envoyé un mot de passe en clair à une
        // route qui n’a rien à en faire, et il serait dans ses journaux.
        // `sub` non plus : c'est la clé du compte sur l'AUTRE base.
        ? sansMotDePasse(sansSub(donnees))
        : donnees;

    dispatch(muter(operation, id, charge));
    setEdition(null);
  };

  if (loading && !resume) return <Loader texte="Chargement du tableau de bord…" />;

  if (error && !resume) {
    return (
      <section className="page">
        <div className="alert">{error}</div>
      </section>
    );
  }

  // Les deux séries d'inscriptions sont fusionnées sur l'axe des périodes :
  // elles partagent la même granularité, donc les mêmes seaux.
  const serieComptes = serieParents.map((p, i) => ({
    periode: p.periode,
    parents: p.valeur,
    eleves: serieEleves[i]?.valeur ?? 0,
  }));

  // DEUX GRAPHIQUES ET NON UN SEUL, PARCE QU'IL Y A DEUX ÉCHELLES.
  //
  // Les abonnements actifs sont un STOCK : quelques dizaines, bientôt quelques
  // centaines. Les demandes d'arrêt et les résiliations sont des FLUX : zéro,
  // un, parfois trois. Sur un axe commun, les flux s'écrasent contre la ligne
  // du zéro et deviennent illisibles — or ce sont eux qu'on surveille.
  //
  // Deux axes sur un même graphique règlerait le problème d'affichage en en
  // créant un pire : deux échelles superposées se lisent comme une seule, et
  // on croit voir des courbes qui se croisent alors qu'elles ne partagent
  // rien. Deux graphiques disent la vérité.
  const serieAbonnesActifs = serieAbonnements.map((p) => ({
    periode: p.periode,
    actifs: p.actifs,
  }));

  const serieSorties = serieAbonnements.map((p) => ({
    periode: p.periode,
    demandes: p.demandes,
    arrets: p.arrets,
  }));

  // L'état à l'instant présent, c'est-à-dire le dernier point de la série.
  const dernierAbonnement = serieAbonnements[serieAbonnements.length - 1];

  // Les flux se lisent sur toute la fenêtre affichée, pas sur la dernière
  // période : « trois arrêts ce mois-ci » n'a de sens qu'additionné.
  const totalDemandes = serieAbonnements.reduce((n, p) => n + p.demandes, 0);
  const totalArrets = serieAbonnements.reduce((n, p) => n + p.arrets, 0);

  return (
    // `page--admin` ne sert qu'à DÉSIGNER cette page : en Blue Sky, elle y
    // redéfinit le bleu des surfaces pour ses treize sections d'un coup —
    // voir `.page--admin` dans App.css. Aucune règle d'allure ici.
    <section className="page page--large page--admin">
      <div className="page__entete">
        <div>
          <h1>Administration</h1>
          <p className="page__sous-titre">Comptes, usage et consommation.</p>
        </div>
      </div>

      {error && <div className="alert">{error}</div>}

      {/* HUIT SECTIONS : la rangée ne tient pas sur un téléphone. `Onglets`
          la replie en menu déroulant sous 760 px, en gardant le nom de la
          section courante sur le déclencheur — une barre d'onglets sert
          autant à se situer qu'à naviguer. */}
      <Onglets
        etiquette="Sections"
        actif={onglet}
        onChoisir={setOnglet}
        items={sections}
        variante="admin"
      />

      {/* UN TABLEAU DE BORD SANS AUCUNE SECTION SE DIT — Camara, le
          17/09/2026 : « de base quand le super admin passe un utilisateur en
          admin, tout est décoché ». Sans ce message, l'intéressé tomberait sur
          une page nue et croirait à une panne. La phrase dit à qui
          demander. */}
      {ongletsAutorises !== null && sections.length === 0 && (
        <p className="admin__sans-droit">
          Aucune section ne vous est ouverte pour l’instant. Demandez vos accès
          à l’administrateur principal.
        </p>
      )}

      {/* ------------------------------------------------------ statistiques */}
      {onglet === 'stats' && (
        <>
          <div className="stats">
            <Tuile libelle="Comptes parents" valeur={resume?.nombreParents} />
            <Tuile libelle="Profils élèves" valeur={resume?.nombreEleves} />
            <Tuile libelle="Conversations" valeur={resume?.nombreConversations} />
            <Tuile
              libelle="Requêtes au total"
              valeur={resume?.nombreRequetes}
              precision={`${(resume?.requetesAujourdhui ?? 0).toLocaleString('fr-FR')} aujourd'hui`}
            />
            <Tuile
              libelle="Tokens en entrée"
              valeur={resume?.tokensEntree}
              precision={`dont ${(resume?.tokensCacheLecture ?? 0).toLocaleString('fr-FR')} ${accord(resume?.tokensCacheLecture ?? 0, 'lu')} en cache`}
            />
            <Tuile libelle="Tokens en sortie" valeur={resume?.tokensSortie} />

            {/* Les trois chiffres d'abonnement, à côté des graphiques qui les
                détaillent. La tuile donne l'état, la courbe donne la tendance —
                et un chiffre seul se lit plus vite qu'un point sur un axe. */}
            <Tuile
              libelle="Abonnements actifs"
              valeur={dernierAbonnement?.actifs}
              precision="à la fin de la période affichée"
            />
            <Tuile
              libelle="Demandes d’arrêt"
              valeur={totalDemandes}
              precision="sur la période affichée"
            />
            <Tuile
              libelle="Abonnements arrêtés"
              valeur={totalArrets}
              precision="sur la période affichée"
            />
          </div>

          {/* Les filtres tiennent sur une seule ligne, au-dessus des graphiques. */}
          <div className="filtres">
            <div className="segmente" role="group" aria-label="Granularité">
              {GRANULARITES.map((g) => (
                <button
                  key={g.cle}
                  type="button"
                  className={granularite === g.cle ? 'actif' : ''}
                  onClick={() => dispatch(changerGranularite(g.cle))}
                >
                  {g.libelle}
                </button>
              ))}
            </div>

            <ChoixEleve
              eleves={eleves}
              valeur={eleveFiltre}
              onChanger={(v) => dispatch(filtrerParEleve(v))}
            />
          </div>

          <Graphique
            titre="Requêtes envoyées au professeur"
            description={
              eleveFiltre
                ? 'Filtré sur un élève.'
                : 'Tous élèves confondus. Une requête = une réponse générée.'
            }
            granularite={granularite}
            series={[{ nom: 'Requêtes', cle: 'valeur' }]}
            donnees={serieRequetes}
            type="barres"
          />

          <Graphique
            titre="Nouveaux comptes par période"
            granularite={granularite}
            series={[
              { nom: 'Parents', cle: 'parents' },
              { nom: 'Élèves', cle: 'eleves' },
            ]}
            donnees={serieComptes}
            type="barres"
          />

          {/* « TOTAL CUMULÉ » A ÉTÉ RETIRÉ.
              Il redisait la même chose que « nouveaux comptes par période » :
              sur un produit où personne ne se désinscrit encore, la courbe
              cumulée est l addition des barres du dessus. Deux graphiques pour
              une seule information, et le second occupait la place sans jamais
              rien apprendre que le premier ne montrait déjà. */}

          <Graphique
            titre="Abonnements actifs"
            description={
              eleveFiltre
                ? "Contrat de la famille de cet élève — un abonnement appartient au parent."
                : "Abonnements en cours à la fin de chaque période. Une ligne, parce que c'est un état qui se suit, pas un volume qui se compare."
            }
            granularite={granularite}
            series={[{ nom: 'Actifs', cle: 'actifs' }]}
            donnees={serieAbonnesActifs}
            type="lignes"
          />

          <Graphique
            titre="Sorties d'abonnement"
            description="Résiliations demandées, et abonnements réellement arrivés à leur terme. L'écart entre les deux, c'est le délai de préavis : une demande de mars se traduit par un arrêt en avril."
            granularite={granularite}
            series={[
              { nom: 'Demandes d’arrêt', cle: 'demandes' },
              { nom: 'Arrêts effectifs', cle: 'arrets' },
            ]}
            donnees={serieSorties}
            type="barres"
          />
        </>
      )}

      {/* ----------------------------------------------------- fréquentation
          UN ONGLET À PART, ET PAS UNE SECTION DE PLUS DANS « STATISTIQUES ».

          Les deux ne se lisent pas de la même façon. L'autre montre une
          fenêtre GLISSANTE dont on ne peut pas sortir — les trente derniers
          jours, les vingt-quatre derniers mois — et répond à « comment ça
          évolue ». Celui-ci montre une période CHOISIE, dans laquelle on se
          déplace, et répond à « qu'est-ce qui s'est passé ce jour-là ». Les
          mêler obligerait à un jeu de filtres qui vaudrait pour l'un et pas
          pour l'autre. */}
      {onglet === 'frequentation' && <Frequentation />}

      {onglet === 'idees' && <IdeesAdmin />}

      {/* ------------------------------------------------------------- avis */}
      {onglet === 'avis' && <RelectureAvis />}

      {/* ------------------------------------------------------------ mails */}
      {onglet === 'mails' && (
        <>
          {/* SOUS-ONGLETS, ET NON DEUX ONGLETS DE PREMIER NIVEAU.
              Lire son courrier et écrire à tout le monde sont deux gestes
              très différents — l'un se fait tous les jours, l'autre trois
              fois par an — mais ils vivent au même endroit dans la tête :
              « mes mails ». Les séparer en haut ferait chercher. */}
          <Onglets
            mini
            etiquette="Courrier"
            actif={sousOnglet}
            onChoisir={setSousOnglet}
            items={[
              { cle: 'messagerie', libelle: 'Messagerie' },

              // « ÉCRIRE À UN PARENT » N'EST PLUS UN ONGLET (Camara, le
              // 17/10/2026) : il s'ouvre en fenêtre depuis la messagerie,
              // avec « Écrire un nouveau message ».

              // LE MESSAGE DE DIFFUSION — Min's, le 20/11/2026 : à TOUS les
              // parents par défaut, comme avant. Une case « Promotion » le
              // réserve aux seuls parents qui ont accepté les offres (avec le
              // lien pour se désinscrire) : la même structure qu'avant.
              { cle: 'diffusion', libelle: 'Message de diffusion' },

              // TROISIÈME PARCE QUE C'EST LE PLUS RARE, mais au même
              // endroit que les deux autres : c'est une prise de parole,
              // pas un réglage. On la cherche là où on écrit aux gens.
              { cle: 'information', libelle: 'Message d’information' },

              // LES SIGNATURES (17/10/2026) : super-administrateur seul.
              ...(estSuperAdmin ? [{ cle: 'signatures', libelle: 'Signatures' }] : []),

              // LE BANDEAU PROMO EST PARTI D'ICI, et c'était le bon geste.
              // Ces trois-là sont du COURRIER — des mots qu'on adresse à
              // quelqu'un. Une bibliothèque d'affiches de campagne n'en est
              // pas : on l'y rangeait par commodité, parce que les deux
              // servent à communiquer, et cette parenté-là est trop lâche
              // pour ranger quoi que ce soit. Elle a maintenant son onglet.
            ]}
          />

          {/* « MA BOÎTE » ET « SUPPORT » (17/10/2026) — la boîte de la personne
              connectée, ou la boîte commune du support. `key` : changer de
              boîte repart d'un écran propre (message ouvert, réponse en cours). */}
          {sousOnglet === 'messagerie' && (
            <>
              <div className="boites-onglets" role="tablist" aria-label="Boîte">
                {[{ cle: 'moi', libelle: 'Ma boîte' }, { cle: 'support', libelle: 'Support' }].map((o) => (
                  <button
                    key={o.cle}
                    type="button"
                    role="tab"
                    aria-selected={boiteMessagerie === o.cle}
                    className={`boites-onglets__onglet${boiteMessagerie === o.cle ? ' est-actif' : ''}`}
                    onClick={() => setBoiteMessagerie(o.cle)}
                  >
                    {o.libelle}
                  </button>
                ))}
              </div>
              <Messagerie key={boiteMessagerie} boite={boiteMessagerie} parents={parents} />
            </>
          )}
          {sousOnglet === 'diffusion' && <Diffusion nombreParents={parents.length} />}
          {sousOnglet === 'information' && <MessageInformation />}
          {sousOnglet === 'signatures' && estSuperAdmin && <SignaturesMail />}
        </>
      )}

      {/* ---------------------------------------------------------- parents */}
      {onglet === 'parents' && (
        <>
          <CoutTotal
            voirCout={estSuperAdmin || (ongletsAutorises ?? []).includes('cout')}
            voirRevenu={estSuperAdmin || (ongletsAutorises ?? []).includes('revenu')}
          />

          {/* Droit « Fichier clients » (Min's, 12/12/2026) : sans lui, ni bloc ni appel. */}
          {(estSuperAdmin || (ongletsAutorises ?? []).includes('fichier_clients')) && <FichierClients />}

          <Bannis version={versionBannis} />

          {/* CRÉER UN PARENT — Camara, le 16/09/2026 : « je peux tout faire
              sauf créer un parent et lui donner un rôle ».

              DEUX FAÇONS DE NAÎTRE depuis le 17/09/2026. Avec un mot de passe
              saisi ici, le compte est utilisable dans la seconde et aucun
              courriel ne part. Champs laissés vides, le comportement d’avant
              est conservé : le parent reçoit le lien pour choisir le sien. */}
          <div className="admin__creation">
            <button
              type="button"
              className="btn btn--compact"
              onClick={() =>
                setEdition({
                  operation: 'creerParent',
                  prenom: '',
                  nom: '',
                  mail: '',
                  motDePasse: '',
                  confirmation: '',
                  roleId: '',
                })
              }
            >
              Nouveau parent
            </button>
          </div>

          <div className="filtres">
            <input
              type="search"
              className="filtres__recherche"
              placeholder="Rechercher par email, nom ou prénom…"
              value={saisieParents}
              onChange={(e) => setSaisieParents(e.target.value)}
            />

            {/* LE CRITÈRE ET LE SENS SONT DEUX COMMANDES SÉPARÉES.

                Doubler les entrées de la liste — « du plus récent », « du plus
                ancien » — aurait donné dix lignes à lire pour cinq critères,
                et il aurait fallu rouvrir la liste pour inverser. Un bouton à
                côté suffit, et il dit dans quel sens on est. */}
            <label className="filtres__tri">
              <span>Trier par</span>
              <select
                value={triParents.cle}
                onChange={(e) => setTriParents({
                  cle: e.target.value,
                  // Les noms se lisent de A à Z ; le reste, du plus grand au plus petit.
                  sens: ['prenom', 'nom'].includes(e.target.value) ? 'asc' : 'desc',
                })}
              >
                <option value="inscription">Date d’inscription</option>
                <option value="prenom">Prénom</option>
                <option value="nom">Nom</option>
                <option value="role">Type d’utilisateur</option>
                <option value="connexion">Dernière connexion</option>
                <option value="activite">Dernière activité</option>
                <option value="cout">Ce qu’il a coûté</option>
                <option value="tempsReel">Temps réel en cours</option>
                <option value="echanges">Échanges facturés</option>
              </select>
            </label>

            {/* L'ÉTAT DU COMPTE — Camara, le 16/10/2026 : une liste des états,
                et le nombre de parents dans celui qu'on choisit. */}
            <label className="filtres__tri">
              <span>État</span>
              <select value={etatFiltre} onChange={(e) => setEtatFiltre(e.target.value)} aria-label="État du compte">
                <option value="">Tous les états ({parents.length})</option>
                {ETATS_COMPTE.map((etat) => (
                  <option key={etat.cle} value={etat.cle}>
                    {etat.libelle} ({nombreParEtat[etat.cle] ?? 0})
                  </option>
                ))}
              </select>
            </label>
            <label className="filtres__tri">
              <span>Forfait</span>
              <select value={formuleFiltre} onChange={(e) => setFormuleFiltre(e.target.value)} aria-label="Forfait">
                <option value="">Tous les forfaits ({parents.length})</option>
                {formulesPresentes.map((f) => (
                  <option key={f} value={f}>{f} ({nombreParFormule[f]})</option>
                ))}
                {nombreParFormule[SANS_FORFAIT] > 0 && (
                  <option value={SANS_FORFAIT}>Sans forfait ({nombreParFormule[SANS_FORFAIT]})</option>
                )}
              </select>
            </label>
            {(etatFiltre || formuleFiltre) && (
              <span className={`filtres__compteur etat-compte etat-compte--${etatFiltre || 'actif'}`} role="status">
                {parentsTries.length} parent{parentsTries.length > 1 ? 's' : ''}
              </span>
            )}

            <button
              type="button"
              className="btn-ghost btn-ghost--mini filtres__sens"
              onClick={() => setTriParents((t) => ({ ...t, sens: inverser(t.sens) }))}
              title={triParents.sens === 'desc'
                ? 'Du plus grand au plus petit — cliquez pour inverser'
                : 'Du plus petit au plus grand — cliquez pour inverser'}
            >
              {triParents.sens === 'desc' ? '↓ Décroissant' : '↑ Croissant'}
            </button>
          </div>

          {/* EN PLEINE LARGEUR SUR ORDINATEUR, ET SEULEMENT LUI — voulu par
              Camara le 19/09/2026 : treize colonnes ne tiennent pas dans
              les 1 180 pixels de la page, et on défilait de côté. */}
          <div className="tableau tableau--parents">
            <table>
              <thead>
                <tr>
                  {/* En tête de ligne : c'est la formule qui donne son sens à
                      tout le reste — un pot de 540 minutes et un pot de 1 440
                      ne se lisent pas de la même façon. */}
                  <th scope="col">Forfait</th>
                  <th scope="col">Email</th>
                  <th scope="col">Nom</th>
                  {/* JUSTE APRÈS LE NOM (16/10/2026) : qui est-ce, puis où en est son compte. */}
                  <th scope="col">État</th>
                  <th scope="col">Élèves</th>
                  {/* JUSTE APRÈS LE NOMBRE D'ÉLÈVES : les deux colonnes parlent
                      des enfants, l'une de ceux qui sont là, l'autre du droit
                      d'en ajouter. Séparées, on lirait le droit sans savoir
                      combien il y en a déjà. */}
                  <th scope="col">Peut ajouter</th>
                  {/* L'ESPACE PARENT (16/10/2026) : ses propres fiches de révision. */}
                  <th scope="col">Espace parent</th>
                  {/* L'ADRESSE CONFIRMÉE (29/11/2026) : lue sur le serveur d'identité. */}
                  <th scope="col">Email confirmé</th>
                  {/* Entre les élèves et les requêtes : c'est le chiffre qui
                      dit si une formule gagne ou perd de l'argent, il mérite
                      d'être lu avant le volume brut de messages. */}
                  <th scope="col">Forfait consommé</th>
                  {/* Juste après la consommation : les deux se lisent
                      ensemble, et l'un est le complément de l'autre. */}
                  <th scope="col">Restantes</th>
                  <th scope="col">Ce qu'il a coûté</th>
                  {/* JUSTE APRÈS LE COÛT, et sur la même période : « 6,69 $
                      pour combien de cours ? » se lit d’un coup d’œil. */}
                  <th scope="col" className="temps-reel__entete">
                    Temps réel en cours
                    <span className="temps-reel__precision">sur la période choisie</span>
                  </th>
                  {/* LES ÉCHANGES FACTURÉS, SUR LA MÊME PÉRIODE — voulu par Camara le
                      19/09/2026. Chaque réponse du professeur est un appel payé :
                      c'est l'unité de « Ce qu'il a coûté ». « Requêtes », plus
                      loin, compte depuis l'inscription. */}
                  <th scope="col" className="temps-reel__entete">
                    Échanges facturés
                    <span className="temps-reel__precision">sur la période choisie</span>
                  </th>
                  <th scope="col">Requêtes</th>
                  <th scope="col">Inscrit le</th>
                  {/* DEUX COLONNES VOISINES QUI NE DISENT PAS LA MÊME CHOSE.
                      « Dernière connexion » est celle du PARENT ; « dernière
                      activité » celle de ses ENFANTS. Un enfant qui travaille
                      tous les jours pendant que son parent n a rien ouvert
                      depuis deux mois est un désabonnement qui se prépare, et
                      rien ne le montrait tant qu on ne lisait qu une colonne. */}
                  <th scope="col">Dernière connexion</th>
                  <th scope="col">Dernière activité</th>
                  <th scope="col" />
                </tr>
              </thead>
              <tbody>
                {parentsTries.map((p) => (
                  <tr
                    key={p.id}
                    className={ligneParent === p.id ? 'ligne-choisie' : undefined}
                    aria-selected={ligneParent === p.id}
                    onClick={(ev) => choisirLigne(ev, p.id, setLigneParent)}
                  >
                    <td>
                      {p.formule
                        ? <span className="forfait">{p.formule}</span>
                        : <span className="conso__vide">—</span>}
                    </td>
                    <td>{p.mail}</td>
                    <td>{[p.prenom, p.nom].filter(Boolean).join(' ') || '—'}</td>
                    <td>
                      <EtatCompte etat={p.etatCompte} />
                      {/* LE COURRIEL « PAIEMENT REFUSÉ » EST-IL PARTI ? (Camara, 04/12/2026) — sous l'état, en impayé. */}
                      {p.mailPaiementRefuseEnvoye != null && (
                        <span className={`etat-compte__mail${p.mailPaiementRefuseEnvoye ? ' est-envoye' : ''}`}>
                          {p.mailPaiementRefuseEnvoye ? 'Mail envoyé' : 'Mail non envoyé'}
                        </span>
                      )}
                    </td>
                    <td className="num">{p.nombreEleves}</td>

                    {/* UN INTERRUPTEUR QUI DIT SON ÉTAT, pas une case à cocher.
                        « Oui » ou « Non » se lit sans survoler et sans deviner ce
                        que coché veut dire — voulu par Camara le 17/09/2026. */}
                    <td>
                      <button
                        type="button"
                        className={`bascule-droit ${
                          p.peutAjouterEnfant === false ? 'bascule-droit--non' : 'bascule-droit--oui'
                        }`}
                        disabled={ajoutEnfantEnCours === p.id}
                        aria-pressed={p.peutAjouterEnfant !== false}
                        onClick={() => basculerAjoutEnfant(p)}
                        title={
                          p.peutAjouterEnfant === false
                            ? "Rendre le droit d'ajouter un enfant"
                            : "Retirer le droit d'ajouter un enfant"
                        }
                      >
                        {/* UN CHAMP ABSENT VAUT « OUI », PAS « NON ». Tant que l'API n'a pas
                            redémarré, le champ est absent de la réponse : le lire comme
                            un refus afficherait TOUS les parents en rouge, et on
                            croirait le droit retiré à tout le monde. */}
                        {ajoutEnfantEnCours === p.id
                          ? '…'
                          : p.peutAjouterEnfant === false ? 'Non' : 'Oui'}
                      </button>
                    </td>

                    {/* Le super-administrateur l'a toujours : la configuration, pas la case. */}
                    <td>
                      {p.estSuperAdministrateur ? (
                        <span className="bascule-droit bascule-droit--oui" title="Le super-administrateur a toujours l'espace parent">Toujours</span>
                      ) : (
                        <button
                          type="button"
                          className={`bascule-droit ${p.peutCreerFiches ? 'bascule-droit--oui' : 'bascule-droit--non'}`}
                          disabled={fichesParentEnCours === p.id}
                          aria-pressed={Boolean(p.peutCreerFiches)}
                          onClick={() => basculerFichesParent(p)}
                          title={p.peutCreerFiches
                            ? "Retirer l'espace parent et ses fiches de révision"
                            : p.estAdministrateur
                              ? "Ouvrir l'espace parent (administrateur : sans limite ni quota)"
                              : "Ouvrir l'espace parent (crédits de la famille)"}
                        >
                          {fichesParentEnCours === p.id ? '…' : p.peutCreerFiches ? 'Oui' : 'Non'}
                        </button>
                      )}
                    </td>

                    {/* L'ADRESSE CONFIRMÉE : une étiquette, pas un bouton — elle se confirme par le lien du courriel. */}
                    <td>
                      {emailsConfirmes[p.identityUserId] === undefined ? (
                        <span title="Inconnu du serveur d'identité, ou pas encore lu">—</span>
                      ) : (
                        <span
                          className={`bascule-droit ${emailsConfirmes[p.identityUserId] ? 'bascule-droit--oui' : 'bascule-droit--non'}`}
                          title={emailsConfirmes[p.identityUserId]
                            ? 'Adresse confirmée par le lien du courriel'
                            : "Adresse pas encore confirmée : le parent n'a pas cliqué sur le lien du courriel"}
                        >
                          {emailsConfirmes[p.identityUserId] ? 'Oui' : 'Non'}
                        </span>
                      )}
                    </td>
                    <td><Consommation parent={p} /></td>
                    <td className="num"><Restant parent={p} /></td>
                    <td><Cout parent={p} /></td>
                    <td className="num"><TempsReel parent={p} /></td>
                    <td className="num">
                      {p.toursPeriode === null || p.toursPeriode === undefined
                        ? <span className="conso__vide">—</span>
                        : p.toursPeriode.toLocaleString('fr-FR')}
                    </td>
                    <td className="num">{p.nombreRequetes.toLocaleString('fr-FR')}</td>
                    <td>{new Date(p.dateCreation).toLocaleDateString('fr-FR')}</td>
                    <td>
                      {/* Le tiret est la bonne réponse pour un parent qui n est
                          pas revenu depuis l ajout de la colonne : on n invente
                          pas un passé qu on n a pas mesuré. */}
                      {p.derniereConnexion
                        ? new Date(p.derniereConnexion).toLocaleDateString('fr-FR')
                        : '—'}
                    </td>
                    <td>
                      {p.derniereActivite
                        ? new Date(p.derniereActivite).toLocaleDateString('fr-FR')
                        : '—'}
                    </td>
                    <td className="actions">
                      {/* LE DROIT D'ADMINISTRER, ET SEUL LE SUPER-ADMINISTRATEUR
                          LE VOIT. Un administrateur qui pourrait promouvoir se
                          donnerait un successeur, puis pourrait être retiré sans
                          perdre la main. L'API refuse cette route de son côté :
                          l'absence du bouton n'est pas la protection.

                          Le changement ne prend effet qu'à la PROCHAINE
                          CONNEXION du parent — son rôle voyage dans un jeton
                          signé, qu'on ne réécrit pas à distance. */}
                      {/* LE COMPTE SUPER-ADMINISTRATEUR NE SE TOUCHE PAS.
                          Son rôle vient de la configuration du serveur, pas
                          de la base : il n'y a rien à basculer ici, et une
                          étiquette le dit mieux qu’un bouton grisé. */}
                      {estSuperAdmin && p.estSuperAdministrateur && (
                        <span className="badge badge--discret" title="Rôle défini dans la configuration du serveur.">
                          Super-admin
                        </span>
                      )}
                      {/* LE RÔLE DU COMPTE — Camara, le 17/10/2026 : une liste des
                          rôles créés dans l'onglet « Rôles », à la place du
                          bouton Utilisateur / Administrateur et de « Droits » :
                          les droits sont désormais ceux du rôle. Super-admin
                          n'y figure pas — il ne s'attribue pas. */}
                      {estSuperAdmin && !p.estSuperAdministrateur && (
                        <select
                          className={`role-parent${p.estAdministrateur ? ' role-parent--acces' : ''}`}
                          value={p.roleId ?? ''}
                          disabled={roleEnCours === p.id}
                          onChange={(e) => changerRole(p, e.target.value)}
                          aria-label={`Rôle de ${p.mail}`}
                          title={p.estAdministrateur ? 'Ce rôle ouvre l’administration' : 'Ce rôle n’ouvre pas l’administration'}
                        >
                          {roles.filter((r) => r.code !== 'super_admin').map((r) => (
                            <option key={r.id} value={r.code === 'utilisateur' ? '' : r.id}>{r.nom}</option>
                          ))}
                          {/* Un rôle pas encore relu (liste en chargement) reste affiché. */}
                          {p.roleId && !roles.some((r) => r.id === p.roleId) && (
                            <option value={p.roleId}>{p.roleNom ?? '…'}</option>
                          )}
                        </select>
                      )}
                      {!estSuperAdmin && (
                        <span className="badge badge--discret">{p.roleNom ?? 'Utilisateur'}</span>
                      )}
                      {/* CRÉER UN ENFANT POUR CE PARENT — Camara, le 16/10/2026.
                          Toujours au super-administrateur ; à un administrateur,
                          seulement si « Création d'enfant » est cochée dans ses
                          droits. Sinon le bouton n'existe pas (et le serveur
                          refuse de toute façon). */}
                      {(estSuperAdmin || (ongletsAutorises ?? []).includes('creation_enfant')) && (
                        <button
                          type="button"
                          className="btn-ghost btn-ghost--mini btn-ghost--creer"
                          onClick={() => setCreationEnfantPour(p)}
                          title="Créer le profil d'un enfant rattaché à ce parent"
                        >
                          + Créer un enfant
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-ghost btn-ghost--mini"
                        disabled={p.nombreEleves === 0}
                        onClick={() => voirLesEnfants(p)}
                      >
                        {p.nombreEleves === 0
                          ? 'Aucun enfant'
                          : `Voir ${p.nombreEleves === 1 ? "l'enfant" : 'les enfants'}`}
                      </button>
                      {/* Placé avant « Modifier » : c'est le geste le plus
                          fréquent des trois — dédommager, corriger, solder un
                          remboursement partiel. */}
                      <button
                        type="button"
                        className="btn-ghost btn-ghost--mini"
                        disabled={!p.formule}
                        title={p.formule ? undefined : 'Ce compte n’a aucun forfait en cours.'}
                        onClick={() =>
                          setEdition({
                            operation: 'ajusterHeures',
                            id: p.id,
                            mail: p.mail,
                            minutes: 60,
                            motif: '',
                            prevenir: true,
                          })
                        }
                      >
                        Heures
                      </button>
                      {/* LES CRÉDITS DE FICHES, À CÔTÉ DES HEURES (16/10/2026).
                          Sans forfait exigé : ils tiennent à la famille. */}
                      <button
                        type="button"
                        className="btn-ghost btn-ghost--mini"
                        onClick={() =>
                          setEdition({
                            operation: 'ajusterCreditsFiches',
                            id: p.id,
                            mail: p.mail,
                            credits: 5,
                            motif: '',
                            prevenir: true,
                          })
                        }
                      >
                        Crédit fiche
                      </button>
                      <button
                        type="button"
                        className="btn-ghost btn-ghost--mini"
                        disabled={!p.mail}
                        title="Écrire à ce parent depuis la boîte du support : template ou message personnel"
                        onClick={() => setMailPour(p)}
                      >
                        Mail
                      </button>
                      {/* « VOIR COMME LE PARENT » (09/12/2026) : ouvre l'espace de ce parent tel qu'il le voit, en
                          lecture seule, avec un bandeau rouge. Sa dernière connexion n'est pas touchée. */}
                      <button
                        type="button"
                        className="btn-ghost btn-ghost--mini"
                        title="Ouvrir l'espace de ce parent comme s'il était connecté (lecture seule)"
                        onClick={async () => {
                          try {
                            await entrerVueParent(p.id);
                          } catch (e) {
                            window.alert(e?.response?.data?.message ?? "Impossible d'ouvrir le compte de ce parent.");
                          }
                        }}
                      >
                        Voir comme le parent
                      </button>
                      {/* OFFRIR UN ABONNEMENT (13/11/2026). Un abonnement offert
                          en cours se montre et s'arrête ici ; sinon on l'offre.
                          Un abonnement payant en cours : le serveur refuse et
                          la fenêtre affiche son message. */}
                      {p.abonnementOffert ? (
                        <>
                          <span className="badge badge--offert" title="Abonnement offert par l’administration">
                            Offert {p.offertJusquau
                              ? `jusqu’au ${new Date(p.offertJusquau).toLocaleDateString('fr-FR')}`
                              : 'sans fin'}
                          </span>
                          <button
                            type="button"
                            className="btn-ghost btn-ghost--mini"
                            onClick={() => arreterOffre(p)}
                          >
                            Arrêter l’offre
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="btn-ghost btn-ghost--mini"
                          onClick={() => setOffrirPour(p)}
                          title="Associer une formule à ce parent, sans paiement"
                        >
                          Offrir
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-ghost btn-ghost--mini"
                        disabled={p.estSuperAdministrateur}
                        title={
                          p.estSuperAdministrateur
                            ? "Le compte super-administrateur ne peut pas être modifié : son adresse porte le rôle."
                            : undefined
                        }
                        onClick={() =>
                          setEdition({
                            operation: 'modifierParent',
                            id: p.id,
                            prenom: p.prenom ?? '',
                            nom: p.nom ?? '',
                            mail: p.mail ?? '',
                            // Les adresses en copie (13/12/2026) : enregistrées à part, seulement si elles ont changé.
                            mailCopie1: p.mailCopie1 ?? '',
                            mailCopie2: p.mailCopie2 ?? '',
                            copiesInitiales: [p.mailCopie1 ?? '', p.mailCopie2 ?? ''].join('|'),
                            // LA CLÉ DU COMPTE SUR LE SERVEUR D'IDENTITÉ.
                            // L'adresse ne peut pas servir de clé : c'est
                            // justement elle qui peut avoir divergé entre les
                            // deux bases, et un compte désynchronisé devenait
                            // alors irréparable depuis cet écran. Le `sub`, lui,
                            // ne bouge jamais.
                            sub: p.identityUserId ?? '',
                          })
                        }
                      >
                        Modifier
                      </button>
                      {/* PAS DE BOUTON GRISÉ POUR LE SUPER-ADMINISTRATEUR : il
                          n'y a rien à lui expliquer, ce compte ne se supprime
                          jamais. Un bouton désactivé se lit comme une
                          permission manquante — donc comme quelque chose qu'on
                          pourrait obtenir — là où c'est une règle définitive.

                          L'API refuse cette route de son côté ; l'absence du
                          bouton ne fait que ne pas montrer une porte murée. */}
                      {/* BANNIR N’EST PAS SUPPRIMER, et les deux boutons se
                          suivent pour qu’on choisisse en connaissance de
                          cause. Bannir ferme la porte et se lève ;
                          supprimer efface et ne se reprend pas. */}
                      {!p.estSuperAdministrateur && (
                      <button
                        type="button"
                        className="btn-ghost btn-ghost--mini"
                        disabled={muting}
                        onClick={() => setABannir({ id: p.id, mail: p.mail, motif: '' })}
                      >
                        Bannir
                      </button>
                      )}
                      {!p.estSuperAdministrateur && (
                      <button
                        type="button"
                        className="btn-ghost btn-ghost--mini btn-ghost--danger"
                        disabled={muting}
                        onClick={() =>
                          confirmerSuppression(
                            'supprimerParent',
                            p.id,
                            libelleSuppressionParent(p),
                            p.identityUserId,
                          )
                        }
                      >
                        Supprimer
                      </button>
                      )}
                    </td>
                  </tr>
                ))}
                {(etatFiltre || formuleFiltre) && parentsTries.length === 0 && (
                  <tr>
                    <td colSpan={99} className="conso__vide">Aucun parent ne correspond à ces filtres.</td>
                  </tr>
                )}
              </tbody>
            </table>

            {parents.length === 0 && <div className="vide">Aucun compte.</div>}
          </div>
        </>
      )}

      {/* ----------------------------------------------------------- élèves */}
      {onglet === 'eleves' && (
        <>
          <div className="filtres">
            <input
              type="search"
              className="filtres__recherche"
              placeholder="Rechercher par prénom, nom, âge, classe ou compte parent…"
              value={saisieEleves}
              onChange={(e) => setSaisieEleves(e.target.value)}
            />

            {/* Le filtre parent vient d'un clic dans l'autre onglet : sans
                rappel visible, on croirait la liste des élèves incomplète. */}
            {parentFiltre && (
              <button
                type="button"
                className="puce-filtre"
                onClick={() => dispatch(filtrerParParent(null))}
                title="Retirer le filtre"
              >
                Enfants de {parentFiltre.libelle}
                <span aria-hidden="true">×</span>
              </button>
            )}
          </div>

          {/* Même exception que le tableau des parents : pleine largeur sur
              ordinateur — voulu par Camara le 19/09/2026. */}
          <div className="tableau tableau--pleine-largeur">
          <table>
            <thead>
              <tr>
                <th scope="col">Prénom</th>
                <th scope="col">Nom</th>
                <ColonneTriable libelle="Classe" colonne="classe" tri={triEleves} onTrier={trierEleves} />
                <ColonneTriable libelle="Âge" colonne="age" tri={triEleves} onTrier={trierEleves} aDroite />
                <ColonneTriable libelle="Fille / Garçon" colonne="sexe" tri={triEleves} onTrier={trierEleves} />
                <th scope="col">Compte parent</th>
                <ColonneTriable libelle="Requêtes" colonne="requetes" tri={triEleves} onTrier={trierEleves} aDroite />
                <ColonneTriable libelle="Dernière activité" colonne="activite" tri={triEleves} onTrier={trierEleves} />
                <th scope="col" />
              </tr>
            </thead>
            <tbody>
              {elevesRanges.map((e) => (
                <tr
                  key={e.id}
                  className={ligneEleve === e.id ? 'ligne-choisie' : undefined}
                  aria-selected={ligneEleve === e.id}
                  onClick={(ev) => choisirLigne(ev, e.id, setLigneEleve)}
                >
                  <td>{e.prenom}</td>
                  <td>{e.nom || '—'}</td>
                  <td>{e.niveauLibelle}</td>
                  <td className="num">{e.age}</td>
                  <td>{SEXES[e.sexe] ?? SEXES[0]}</td>
                  <td>{e.parentMail}</td>
                  <td className="num">{e.nombreRequetes.toLocaleString('fr-FR')}</td>
                  <td>
                    {e.derniereActivite
                      ? new Date(e.derniereActivite).toLocaleDateString('fr-FR')
                      : '—'}
                  </td>
                  <td className="actions">
                    <button
                      type="button"
                      className="btn-ghost btn-ghost--mini btn-ghost--accent"
                      onClick={() => dispatch(ouvrirFiche(e.id))}
                    >
                      Fiche
                    </button>
                    <button
                      type="button"
                      className="btn-ghost btn-ghost--mini"
                      onClick={() => setCalendrierEleve(e)}
                    >
                      Calendrier
                    </button>
                    <button
                      type="button"
                      className="btn-ghost btn-ghost--mini"
                      // LA FENÊTRE DU PARENT (Camara, 05/12/2026 : « que je puisse tout modifier ») : langues,
                      // filière, établissement et besoins particuliers compris.
                      onClick={() => setModificationEnfant(e.id)}
                    >
                      Modifier
                    </button>
                    <button
                      type="button"
                      className="btn-ghost btn-ghost--mini btn-ghost--danger"
                      disabled={muting}
                      onClick={() =>
                        confirmerSuppression('supprimerEleve', e.id, `le profil de ${e.prenom}`)
                      }
                    >
                      Supprimer
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {elevesTableau.length === 0 && (
            <div className="vide">
              {rechercheEleve
                ? `Aucun profil ne correspond à « ${rechercheEleve} ».`
                : parentFiltre
                  ? `Ce compte n'a aucun profil enfant.`
                  : 'Aucun profil élève.'}
            </div>
          )}
          </div>
        </>
      )}

      {/* --------------------------------------------------------- édition */}
      {/* ------------------------------------------------------ fiche élève */}
      {(fiche || ficheLoading || ficheError) && (
        <FicheEleve
          fiche={fiche}
          chargement={ficheLoading}
          erreur={ficheError}
          onFermer={() => dispatch(fermerFiche())}
          avecApercuBilan
          chargerEvaluations={getHistoriqueEvaluations}
          chargerRapports={getHistoriqueRapports}
          chargerRapport={getRapportEleve}
          chargerCopie={getCopieEleve}
          chargerDictee={getDicteeEleve}
        />
      )}

      {/* --------------------------------------------------- calendrier élève */}
      {calendrierEleve && (
        <CalendrierEleveModale
          eleve={calendrierEleve}
          onFermer={() => setCalendrierEleve(null)}
        />
      )}

      {/* UNE MODALE À PART, ET NON UN CAS DE PLUS DANS CELLE D’ÉDITION.
          Cette dernière est déjà une chaîne de ternaires sur trois
          opérations ; y greffer une quatrième branche aurait rendu les
          quatre illisibles pour économiser un composant. */}
      {mailPour && (
        <div className="modale messagerie-ecrire">
          <div className="modale__boite messagerie-ecrire__boite" role="dialog" aria-modal="true" aria-label="Nouveau message">
            <header className="messagerie-ecrire__tete">
              <h3>Nouveau message du support</h3>
              <button type="button" className="messagerie-grand__fermer" aria-label="Fermer" onClick={() => setMailPour(null)}>
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none"
                  stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </header>
            <div className="messagerie-ecrire__corps">
              <MessageParent
                key={mailPour.id}
                parents={parents}
                boite="support"
                destinataireInitial={mailPour.mail ?? ''}
                onConnecterBoite={() => setMailPour(null)}
              />
            </div>
          </div>
        </div>
      )}

      {offrirPour && (
        <OffrirAbonnementAdmin
          parent={offrirPour}
          onFermer={() => setOffrirPour(null)}
          onOffert={() => dispatch(chargerAdmin())}
        />
      )}

      {modificationEnfant != null && (
        <CreationEnfantAdmin
          eleveId={modificationEnfant}
          onFermer={() => setModificationEnfant(null)}
          onModifie={() => dispatch(chargerAdmin())}
        />
      )}

      {creationEnfantPour && (
        <CreationEnfantAdmin
          parent={creationEnfantPour}
          onFermer={() => setCreationEnfantPour(null)}
          onCree={(reponse) => {
            const parentCree = creationEnfantPour;
            setEnfantCree({
              prenom: reponse?.eleve?.prenom ?? 'L’enfant',
              parent: [parentCree.prenom, parentCree.nom].filter(Boolean).join(' ') || parentCree.mail,
              // Qui a le droit crée sans limite : au-delà de la
              // formule, on le lui dit — à l'usage, les places restent comptées.
              horsFormule: Boolean(reponse?.horsFormule),
              maximum: reponse?.maximum,
              offre: reponse?.offre,
            });
            dispatch(chargerAdmin());
          }}
        />
      )}

      {parentCree && (
        <div className={`admin-confirmation${parentCree.essai === false ? ' admin-confirmation--attention' : ''}`} role="status">
          <span className="admin-confirmation__coche" aria-hidden="true">✓</span>
          <span>
            Le compte de <strong>{parentCree.nom}</strong> est créé.
            {parentCree.essai === true && ' Sa séance d’essai est ouverte.'}
            {parentCree.essai === false && (
              <span className="admin-confirmation__attention">
                Pas de séance d’essai : les essais sont fermés (Admin › Modes), ou cette adresse a déjà eu le sien.
              </span>
            )}
          </span>
          <button type="button" className="admin-confirmation__fermer" aria-label="Fermer" onClick={() => setParentCree(null)}>×</button>
        </div>
      )}

      {enfantCree && (
        <div className={`admin-confirmation${enfantCree.horsFormule ? ' admin-confirmation--attention' : ''}`} role="status">
          <span className="admin-confirmation__coche" aria-hidden="true">✓</span>
          <span>
            <strong>{enfantCree.prenom}</strong> a été créé pour {enfantCree.parent}.
            {' '}Son profil est dans « Voir les enfants ».
            {enfantCree.horsFormule && (
              <span className="admin-confirmation__attention">
                Au-delà de sa formule{enfantCree.offre ? ` ${enfantCree.offre}` : ''} ({enfantCree.maximum} enfant{enfantCree.maximum > 1 ? 's' : ''}) :
                {/* Un seul enfant (#69 v5, recherche élargie : accord plus loin dans la phrase) : « seul un enfant aura une place,
                    le premier arrivé », jamais « seuls un enfant auront une place, les premiers arrivés ». */}
                {' '}aux séances, {placesAuxSeances(enfantCree.maximum)}.
              </span>
            )}
          </span>
          <button type="button" className="admin-confirmation__fermer" aria-label="Fermer" onClick={() => setEnfantCree(null)}>×</button>
        </div>
      )}

      {aBannir && (
        <div className="modale" role="dialog" aria-modal="true">
          <form
            className="modale__boite"
            onSubmit={async (e) => {
              e.preventDefault();

              setErreurBannissement(null);

              try {
                await bannirParent(aBannir.id, aBannir.motif);
                setABannir(null);
                setVersionBannis((v) => v + 1);
              } catch (err) {
                // LA MODALE RESTE OUVERTE. La refermer sur un échec ferait
                // disparaître le motif qu’on vient de taper, et laisserait
                // croire que le bannissement est passé.
                setErreurBannissement(
                  err?.response?.data?.message
                  ?? "Le bannissement n’a pas pu être enregistré.",
                );
              }
            }}
          >
            <h2>Bannir {aBannir.mail}</h2>

            <div className="modale__corps">
              {erreurBannissement && (
                <div className="alert">{erreurBannissement}</div>
              )}

              <p className="modale__note">
                Son compte <strong>n’est pas supprimé</strong> : il reste en
                l’état, avec ses élèves et son abonnement. Mais il ne pourra
                plus se connecter, ni recréer de compte avec cette adresse
                s’il la supprime.
              </p>

              <p className="modale__note">
                Le bannissement se lève à tout moment depuis la liste des
                adresses bannies, en haut de cet onglet.
              </p>

              <div className="champ">
                <label htmlFor="bannir-motif">Motif</label>
                <input
                  id="bannir-motif"
                  maxLength={300}
                  value={aBannir.motif}
                  onChange={(e) => setABannir({ ...aBannir, motif: e.target.value })}
                  placeholder="Impayés répétés, comportement abusif…"
                />
                <span className="champ__aide">
                  Facultatif. C’est lui qui rendra la décision révisable dans
                  six mois, quand le compte aura disparu et qu’il ne restera
                  que l’adresse.
                </span>
              </div>
            </div>

            <div className="modale__actions">
              <button type="submit" className="btn btn--compact btn--danger">
                Bannir cette adresse
              </button>

              <button
                type="button"
                className="btn btn--compact btn--fantome"
                onClick={() => { setABannir(null); setErreurBannissement(null); }}
              >
                Annuler
              </button>
            </div>
          </form>
        </div>
      )}

      {edition && (
        <div className="modale" role="dialog" aria-modal="true">
          <form className="modale__boite" onSubmit={enregistrer}>
            <h2>
              {edition.operation === 'ajusterHeures'
                ? 'Ajuster les heures'
                : edition.operation === 'ajusterCreditsFiches'
                  ? 'Ajuster les crédits de fiches'
                : edition.operation === 'creerParent'
                  ? 'Nouveau parent'
                  : edition.operation === 'modifierParent'
                    ? 'Modifier le compte'
                    : 'Modifier le profil'}
            </h2>

            {/* TROIS PARTIES : titre figé, corps qui défile, boutons figés.
                Une barre collante dans un conteneur qui défile laisse toujours
                du contenu affleurer dans le rembourrage sous elle — on voyait
                la bulle passer derrière les boutons. Ici le corps est le seul
                à défiler, et rien ne peut passer sous quoi que ce soit. */}
            <div className="modale__corps">

            {edition.operation === 'ajusterHeures' && (
              <>
                <HistoriqueHeures parentId={edition.id} />

                <p className="modale__note">
                  Compte <strong>{edition.mail}</strong>. Ces minutes s’ajoutent
                  au pot d’heures SUPPLÉMENTAIRES de la période en cours — le
                  forfait de la formule n’est jamais entamé, il est facturé.
                </p>

                <div className="champ">
                  <label htmlFor="ed-minutes">Minutes</label>
                  <input
                    id="ed-minutes"
                    type="number"
                    step={30}
                    value={edition.minutes}
                    onChange={(e) => setEdition({ ...edition, minutes: Number(e.target.value) })}
                  />
                  <span className="champ__aide">
                    Positif pour ajouter, négatif pour retirer. 60 = une heure.
                  </span>
                </div>

                <div className="champ">
                  <label htmlFor="ed-motif">Motif</label>
                  <input
                    id="ed-motif"
                    maxLength={200}
                    value={edition.motif}
                    onChange={(e) => setEdition({ ...edition, motif: e.target.value })}
                    placeholder="Remboursement partiel du 19/08, incident du 12/08…"
                  />
                  <span className="champ__aide">
                    {edition.prevenir
                      ? 'Obligatoire, et LU PAR LE PARENT : il devient le texte du courriel. Écrivez-le pour lui.'
                      : 'Obligatoire. Sans lui, cette ligne sera dans six mois un cadeau que personne ne s’explique.'}
                  </span>
                </div>

                {/* COCHÉE PAR DÉFAUT, ET C'EST LE SENS QUI COMPTE. Un solde qui
                    bouge sans explication ne se lit pas comme une
                    régularisation mais comme une panne — ou comme un
                    prélèvement qu'on n'a pas demandé. On la décoche pour les
                    corrections internes, pas l'inverse. */}
                {/* HORS DE LA CLASSE `champ`, ET C'EST NÉCESSAIRE. Elle impose
                    `width: 100%` et un padding de douze pixels à tout `input`
                    qu'elle contient : la case devenait un bloc pleine largeur
                    et chassait son propre libellé hors de la boîte. */}
                <label className={`case-bulle ${edition.prevenir ? 'est-active' : ''}`}>
                  <input
                    type="checkbox"
                    checked={edition.prevenir}
                    onChange={(e) => setEdition({ ...edition, prevenir: e.target.checked })}
                  />

                  <span className="case-bulle__texte">
                    <strong>Prévenir le parent par courriel</strong>
                    <span className="case-bulle__aide">
                      {edition.prevenir
                        ? 'Le motif ci-dessus lui sera envoyé, avec son nouveau solde.'
                        : 'Aucun message ne partira. À réserver aux corrections internes — une erreur reprise dans la minute, que le parent n’a jamais vue.'}
                    </span>
                  </span>
                </label>
              </>
            )}

            {edition.operation === 'ajusterCreditsFiches' && (
              <>
                <HistoriqueCreditsFiches parentId={edition.id} />

                <p className="modale__note">
                  Compte <strong>{edition.mail}</strong>. Ces crédits vont dans la réserve de la
                  famille : chaque enfant s’en sert une fois ses 10 cours du mois utilisés. Ils
                  n’expirent pas.
                </p>

                <div className="champ">
                  <label htmlFor="ed-credits">Crédits</label>
                  <input
                    id="ed-credits"
                    type="number"
                    step={1}
                    value={edition.credits}
                    onChange={(e) => setEdition({ ...edition, credits: Number(e.target.value) })}
                  />
                  <span className="champ__aide">
                    Positif pour ajouter, négatif pour retirer. 1 crédit = 1 cours importé.
                  </span>
                </div>

                <div className="champ">
                  <label htmlFor="ed-motif-credits">Motif</label>
                  <input
                    id="ed-motif-credits"
                    maxLength={200}
                    value={edition.motif}
                    onChange={(e) => setEdition({ ...edition, motif: e.target.value })}
                    placeholder="Geste commercial après l’incident du 12/10…"
                  />
                  <span className="champ__aide">
                    {edition.prevenir
                      ? 'Obligatoire, et LU PAR LE PARENT : il devient le texte du courriel. Écrivez-le pour lui.'
                      : 'Obligatoire. Il reste dans l’historique ci-dessus.'}
                  </span>
                </div>

                {/* DANS LES DEUX SENS, COMME LES HEURES — Camara, le 16/10/2026 :
                    un solde qui baisse sans explication se lit comme une panne.
                    Cochée par défaut ; on la décoche pour une correction interne. */}
                <label className={`case-bulle ${edition.prevenir ? 'est-active' : ''}`}>
                  <input
                    type="checkbox"
                    checked={edition.prevenir}
                    onChange={(e) => setEdition({ ...edition, prevenir: e.target.checked })}
                  />
                  <span className="case-bulle__texte">
                    <strong>Prévenir le parent par courriel</strong>
                    <span className="case-bulle__aide">
                      {edition.prevenir
                        ? `Le motif ci-dessus lui sera envoyé, avec son nouveau solde de crédits${edition.credits < 0 ? ' — pour un retrait aussi' : ''}.`
                        : 'Aucun message ne partira. À réserver aux corrections internes.'}
                    </span>
                  </span>
                </label>
              </>
            )}

            {edition.operation !== 'ajusterHeures' && edition.operation !== 'ajusterCreditsFiches' && (
              <div className="champ">
                <label htmlFor="ed-prenom">Prénom</label>
                <input
                  id="ed-prenom"
                  value={edition.prenom}
                  onChange={(e) => setEdition({ ...edition, prenom: e.target.value })}
                />
              </div>
            )}

            {edition.operation === 'ajusterHeures' || edition.operation === 'ajusterCreditsFiches' ? null : edition.operation === 'modifierParent' || edition.operation === 'creerParent' ? (
              <>
                <div className="champ">
                  <label htmlFor="ed-nom">Nom</label>
                  <input
                    id="ed-nom"
                    value={edition.nom}
                    onChange={(e) => setEdition({ ...edition, nom: e.target.value })}
                  />
                </div>
                <div className="champ">
                  <label htmlFor="ed-mail">Email</label>
                  <input
                    id="ed-mail"
                    type="email"
                    required={edition.operation === 'creerParent'}
                    value={edition.mail}
                    onChange={(e) => setEdition({ ...edition, mail: e.target.value })}
                  />
                  {/* DIT AVANT DE CLIQUER, ET SEULEMENT QUAND ÇA ARRIVE.
                      Cette adresse n'est pas une ligne de fiche : c'est
                      l'identifiant de connexion. Le changer déconnecte le
                      parent et lui demande d'entrer par la nouvelle — s'il ne
                      le sait pas, il appelle en disant que son compte ne
                      marche plus. C'est exactement ce qui s'est passé le
                      23/09/2026, quand les deux bases ne bougeaient pas
                      ensemble. */}
                  {edition.operation === 'modifierParent' && (
                    <p className="champ__aide">
                      {edition.sub
                        ? 'C’est aussi son identifiant de connexion : le changer ferme ses sessions en cours, et il devra entrer avec la nouvelle adresse. Le mot de passe, lui, ne change pas.'
                        // SANS `sub`, ON NE TOUCHE PAS À L'IDENTITÉ — et il
                        // faut le dire, sinon l'administrateur croit avoir
                        // changé la connexion alors qu'il n'a changé que
                        // l'adresse d'envoi. C'est exactement le malentendu qui
                        // a coûté une soirée le 23/09/2026.
                        : 'Cette fiche n’est reliée à aucun compte de connexion : seule l’adresse d’envoi des courriels changera.'}
                    </p>
                  )}
                </div>

                {/* LES ADRESSES EN COPIE (Camara, 13/12/2026) : elles reçoivent tous les courriels de l'API envoyés
                    au compte, jamais la connexion. Vider une case la supprime. */}
                {edition.operation === 'modifierParent' && (
                  <div className="duo">
                    {['mailCopie1', 'mailCopie2'].map((cle, i) => (
                      <div className="champ" key={cle}>
                        <label htmlFor={`ed-${cle}`}>Adresse en copie {i + 1}</label>
                        <input
                          id={`ed-${cle}`}
                          type="email"
                          autoComplete="off"
                          maxLength={256}
                          placeholder="facultatif"
                          value={edition[cle] ?? ''}
                          onChange={(e) => setEdition({ ...edition, [cle]: e.target.value })}
                        />
                      </div>
                    ))}
                    <p className="champ__aide" style={{ gridColumn: '1 / -1', marginTop: -6 }}>
                      Reçoivent tous les courriels envoyés au compte, sauf les liens de connexion et de mot de passe.
                      Elles ne permettent pas de se connecter. Vider une case supprime l’adresse.
                    </p>
                  </div>
                )}

                {/* LE MOT DE PASSE EST POSÉ ICI — Camara, le 17/09/2026 : « je
                    dois créer aussi le mot de passe… et quand je crée le compte,
                    il doit être directement actif ». Le compte est utilisable
                    dans la seconde, et aucun courriel ne part.

                    DEUX CHAMPS ET NON UN. Une faute de frappe dans un mot de
                    passe qu'on donne de vive voix ne se découvre qu'au moment où
                    le parent n'arrive pas à se connecter — et personne ne pense
                    d'abord à ça. */}
                {edition.operation === 'creerParent' && (
                  <>
                    <div className="champ">
                      <label htmlFor="ed-mdp">Mot de passe</label>
                      <input
                        id="ed-mdp"
                        type="password"
                        autoComplete="new-password"
                        value={edition.motDePasse ?? ''}
                        onChange={(e) => setEdition({ ...edition, motDePasse: e.target.value })}
                      />
                      <span className="champ__aide">
                        Dix caractères au moins, avec une majuscule et un chiffre.
                        Laissez vide pour que le parent le choisisse par courriel.
                      </span>
                    </div>

                    <div className="champ">
                      <label htmlFor="ed-mdp2">Confirmer le mot de passe</label>
                      <input
                        id="ed-mdp2"
                        type="password"
                        autoComplete="new-password"
                        value={edition.confirmation ?? ''}
                        onChange={(e) => setEdition({ ...edition, confirmation: e.target.value })}
                      />
                    </div>
                  </>
                )}

                {/* LE RÔLE DU NOUVEAU COMPTE (17/10/2026) : « Utilisateur » par
                    défaut, ou un rôle de l'onglet « Rôles ». Le super-
                    administrateur seul le choisit — l'API le revérifie ; les
                    autres créent un « Utilisateur ». */}
                {edition.operation === 'creerParent' && estSuperAdmin && (
                  <div className="champ">
                    <label htmlFor="ed-role">Rôle</label>
                    <select
                      id="ed-role"
                      value={edition.roleId ?? ''}
                      onChange={(e) => setEdition({ ...edition, roleId: e.target.value })}
                    >
                      {roles.filter((r) => r.code !== 'super_admin').map((r) => (
                        <option key={r.id} value={r.code === 'utilisateur' ? '' : r.id}>
                          {r.nom}{r.ouvreAdministration ? ' — accès à l’administration' : ''}
                        </option>
                      ))}
                    </select>
                    <span className="champ__aide">Ses droits sont ceux du rôle (onglet « Rôles »).</span>
                  </div>
                )}

                {/* RÉINITIALISER LE MOT DE PASSE D'UN PARENT — Camara, le
                    17/09/2026 : « je peux réinitialiser le mot de passe du
                    parent directement quand je vais dans les modifications ».

                    VIDE VEUT DIRE « ON N’Y TOUCHE PAS ». Cette fenêtre sert
                    d’abord à corriger un nom mal saisi : exiger un mot de passe
                    à chaque passage serait absurde, et en poser un par
                    inadvertance couperait les sessions du parent.

                    AUCUN COURRIEL NE PART. C’est un dépannage demandé de vive
                    voix, et c’est l’administrateur qui redonne le mot de
                    passe. */}
                {edition.operation === 'modifierParent' && (
                  <>
                    <div className="champ">
                      <label htmlFor="ed-mdp-reinit">Nouveau mot de passe</label>
                      <input
                        id="ed-mdp-reinit"
                        type="password"
                        autoComplete="new-password"
                        value={edition.motDePasse ?? ''}
                        onChange={(e) => setEdition({ ...edition, motDePasse: e.target.value })}
                      />
                      <span className="champ__aide">
                        Laissez vide pour ne pas y toucher. Dix caractères au moins,
                        avec une majuscule et un chiffre. Le parent n’est pas
                        prévenu, et ses sessions en cours sont coupées.
                      </span>
                    </div>

                    {edition.motDePasse?.trim() && (
                      <div className="champ">
                        <label htmlFor="ed-mdp-reinit2">Confirmer le mot de passe</label>
                        <input
                          id="ed-mdp-reinit2"
                          type="password"
                          autoComplete="new-password"
                          value={edition.confirmation ?? ''}
                          onChange={(e) => setEdition({ ...edition, confirmation: e.target.value })}
                        />
                      </div>
                    )}

                    {reinit.erreur && (
                      <p className="champ__erreur" role="alert">{reinit.erreur}</p>
                    )}
                  </>
                )}

                {edition.operation === 'creerParent' && creation.erreur && (
                  <p className="champ__erreur" role="alert">{creation.erreur}</p>
                )}
              </>
            ) : (
              <>
                <div className="champ">
                  <label htmlFor="ed-nom-eleve">Nom de famille</label>
                  <input
                    id="ed-nom-eleve"
                    value={edition.nom}
                    onChange={(e) => setEdition({ ...edition, nom: e.target.value })}
                  />
                </div>

                {/* LA CLASSE, LA LVB ET LES SPÉCIALITÉS — ce que le parent a
                    toujours pu régler, et que l'administration ne voyait pas.
                    Même disposition que dans « Mes enfants ». */}
                <div className="champ">
                  <label htmlFor="ed-niveau">Classe</label>
                  <select
                    id="ed-niveau"
                    value={edition.niveauScolaireId ?? ''}
                    onChange={(e) => setEdition({ ...edition, niveauScolaireId: e.target.value })}
                  >
                    <option value="">Inchangée</option>
                    {grouperClasses(niveaux, edition.niveauScolaireId).map(([cycle, duCycle]) => (
                      <optgroup key={cycle} label={cycle}>
                        {duCycle.map((niveau) => (
                          <option key={niveau.id} value={niveau.id}>
                            {niveau.libelle}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>

                  {serieAPreciser(niveaux, edition.niveauScolaireId) && (
                    <span className="champ__aide champ__aide--alerte" role="alert">
                      Précisez la série : sans elle, ses spécialités n’apparaissent pas.
                    </span>
                  )}

                  {lv2PossibleEdition && (
                    <label className="case">
                      <input
                        type="checkbox"
                        checked={Boolean(edition.lv2Espagnol)}
                        onChange={(e) => setEdition({ ...edition, lv2Espagnol: e.target.checked })}
                      />
                      Espagnol en LVB
                    </label>
                  )}

                  <ChoixSpecialites
                    id="ed-specialites"
                    nombre={specialitesEdition.nombre}
                    possibles={specialitesEdition.possibles}
                    valeur={edition.specialites ?? []}
                    onChange={(specialites) => setEdition({ ...edition, specialites })}
                  />
                </div>

                <div className="champ">
                  <label htmlFor="ed-age">Âge</label>
                  <input
                    id="ed-age"
                    type="number"
                    min={5}
                    max={25}
                    value={edition.age}
                    onChange={(e) => setEdition({ ...edition, age: Number(e.target.value) })}
                  />
                </div>

                <div className="champ">
                  <label htmlFor="ed-sexe">Fille ou garçon</label>
                  <select
                    id="ed-sexe"
                    value={edition.sexe ?? 0}
                    onChange={(e) => setEdition({ ...edition, sexe: Number(e.target.value) })}
                  >
                    <option value={0}>Non précisé</option>
                    <option value={1}>Fille</option>
                    <option value={2}>Garçon</option>
                  </select>
                  <span className="champ__aide">
                    Détermine les accords du professeur quand il lui parle.
                  </span>
                </div>

                {/* SON AVATAR, comme côté parent (16/11/2026) — facultatif, invisible tant qu'il n'y a pas
                    d'avatars (ni de classe choisie). Envoyé tel quel : '' ramène à celui par défaut. */}
                <ChoixAvatar
                  classe={niveaux.find((n) => String(n.id) === String(edition.niveauScolaireId))?.code}
                  sexe={edition.sexe}
                  valeur={edition.avatar ?? ''}
                  onChange={choisirAvatarEdition}
                  prenom={edition.prenom || null}
                />

                <div className="champ">
                  <label htmlFor="ed-academie">Académie</label>
                  <select
                    id="ed-academie"
                    value={edition.academieId ?? ''}
                    onChange={(e) =>
                      setEdition({ ...edition, academieId: e.target.value ? Number(e.target.value) : null })}
                  >
                    <option value="">Non renseignée</option>
                    <optgroup label="Zones A, B, C">
                      {academies
                        .filter((a) => ['A', 'B', 'C'].includes(a.zone))
                        .map((a) => (
                          <option key={a.id} value={a.id}>{a.libelle}</option>
                        ))}
                    </optgroup>
                    <optgroup label="Corse et outre-mer">
                      {academies
                        .filter((a) => !['A', 'B', 'C'].includes(a.zone))
                        .map((a) => (
                          <option key={a.id} value={a.id}>{a.libelle}</option>
                        ))}
                    </optgroup>
                  </select>
                  <span className="champ__aide">
                    Détermine les périodes de vacances affichées dans « Mon calendrier ».
                  </span>
                </div>
              </>
            )}

            </div>

            <div className="modale__actions">
              <button type="button" className="btn-ghost" onClick={() => setEdition(null)}>
                Annuler
              </button>
              <button
                type="submit"
                className="btn btn--compact"
                disabled={
                  creation.enCours
                  || reinit.enCours
                  || muting
                  || (edition.operation === 'ajusterHeures'
                      && (!edition.motif.trim() || !edition.minutes))
                  || (edition.operation === 'ajusterCreditsFiches'
                      && (!edition.motif.trim() || !edition.credits))
                }
              >
                {edition.operation === 'creerParent'
                  ? (creation.enCours ? 'Création…' : 'Créer le compte')
                  : reinit.enCours
                    // « Identifiants » et non « mot de passe » : l'attente
                    // couvre maintenant aussi le changement d'adresse de
                    // connexion, qui peut être seul en jeu.
                    ? 'Mise à jour des identifiants…'
                    : 'Enregistrer'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ---------------------------------------------------------- promos */}
      {onglet === 'promos' && <PromosAdmin />}
      {onglet === 'codes_promo' && <CodesPromoAdmin parents={parents} />}
      {onglet === 'historique_mails' && <HistoriqueMails parents={parents} />}
      {onglet === 'popups' && <PopupsAdmin parents={parents} />}

      {onglet === 'modes' && <Modes />}
      {onglet === 'roles' && estSuperAdmin && (
        <RolesAdmin onChange={() => { chargerRoles(); dispatch(chargerAdmin()); }} />
      )}

      {/* Les schémas : quelles figures sont importées, lesquelles restent au
          crayon du professeur. */}
      {onglet === 'schemas' && <Planches />}

      {onglet === 'programme' && <ProgrammeScolaireAdmin />}

      {onglet === 'sessions_examens' && <SessionsExamensAdmin />}
      {onglet === 'annales' && <AnnalesAdmin />}

      {onglet === 'periodes' && <PeriodesVacancesAdmin />}

      {onglet === 'signalements' && <SignalementsAdmin />}

      {onglet === 'signalements_admin' && <SignalementsAdmin admin onOuvrirJeu={ouvrirJeuDeTest} />}

      {onglet === 'jeux_tests' && <JeuxTestsAdmin cible={cibleJeu} onCibleVue={() => setCibleJeu(null)} />}

      {onglet === 'fournisseurs' && <FournisseursIA />}

      {onglet === 'reseaux' && <ReseauxSociauxAdmin demande={demandeReseaux} />}
    </section>
  );
}
