import { Fragment, useCallback, useEffect, useState } from 'react';
import { getApercuBilan, envoyerBilan } from '../lib/api/adminApi';
import {
  getCopieEvaluation,
  getRapport,
  getDictee,
  getExpressionEcrite,
  getExpressionOrale,
  getComprehensionOrale,
  chargerPhotoExpressionEcrite,
} from '../lib/api/elevesApi';
import { couleurEleve, couleurEleveClaire } from '../lib/couleurEleve';
import { styleMatiere } from '../lib/couleurMatiere';
import Avatar from './Avatar';
import FenetreBilan from './FenetreBilan';
import ProjetOrientationFiche from './ProjetOrientationFiche';
import RaccourcisFiche from './RaccourcisFiche';
import Loader from './Loader';
import ProgressionMatiere from './ProgressionMatiere';
import Controle from './Controle';
import Rapport from './Rapport';
import DicteeCopie from './DicteeCopie';
// Les trois documents ouverts depuis une séance, en plus de la dictée —
// Camara, le 24/09/2026. Les expressions s'impriment, la compréhension orale
// se consulte seulement : elle porte un enregistrement, qu'une feuille de
// papier ne rejoue pas.
import ExpressionCopie from './ExpressionCopie';
import ComprehensionOraleDetail from './ComprehensionOraleDetail';
import Pagination, { usePage } from './Pagination';
import TriHistorique from './TriHistorique';
// La fiche rend ses historiques en tableau sur ordinateur et en cartes sur
// téléphone : sept colonnes ne se replient pas, elles se réécrivent.
import useSurMobile from '../lib/hooks/useSurMobile';

const SEXES = { 0: 'Non précisé', 1: 'Fille', 2: 'Garçon' };

/**
 * La tranche d'historique demandée à chaque fois.
 *
 * Dix, comme la première que la fiche apporte déjà (`TaillePage` côté
 * serveur) : deux tailles différentes donneraient un premier « voir plus »
 * qui n'ajoute pas ce que le bouton d'à côté vient d'annoncer.
 */
const PAS = 10;

/**
 * LA LARGEUR OÙ LES TABLEAUX DE LA FICHE DEVIENNENT DES CARTES. 860 px : en
 * dessous, sept colonnes ne tiennent plus sans défilement latéral, et la
 * colonne « Remarque » étire chaque rangée sur toute la hauteur de l'écran.
 * La même borne que la bande de preuves de l'accueil, pour une raison
 * voisine : c'est là que les mises en page à plusieurs colonnes cèdent.
 */
const SEUIL_CARTES = '(max-width: 860px)';

/** Sous ce score, une compétence est fragile : `SeuilsMaitrise.Fragile` côté serveur. */
const SEUIL_FRAGILE = 0.5;

/**
 * « sur N compétences » : N = celles que la moyenne compte vraiment (vues au
 * moins deux fois), et le reste annoncé à part (#102).
 */
export function noteMoyenne(assises, evaluees) {
  const n = assises || 0;
  const reste = Math.max((evaluees || 0) - n, 0);
  const base = `sur ${n} compétence${n > 1 ? 's' : ''} vue${n > 1 ? 's' : ''} au moins deux fois`;
  return reste > 0 ? `${base} (${reste} autre${reste > 1 ? 's' : ''} à confirmer)` : base;
}

/**
 * Le message de la colonne « Points fragiles » vide. « Aucune lacune
 * identifiée » rassurait le parent alors que des notions à 40 % attendaient,
 * plus bas, une seconde observation (#102) : on le lui dit.
 */
export function videFragiles(aConfirmer, matiere) {
  const faibles = (aConfirmer || []).filter(
    (c) => typeof c.score === 'number' && c.score < SEUIL_FRAGILE
  ).length;
  const ou = matiere ? ` en ${matiere}` : '';
  if (faibles === 0) {
    return matiere ? `Aucune lacune identifiée${ou}.` : "Aucune lacune identifiée pour l'instant.";
  }
  return `Aucune lacune confirmée${ou} pour l'instant, mais ${faibles} notion${
    faibles > 1 ? 's' : ''
  } à surveiller : voir « À confirmer » plus bas.`;
}

/**
 * Un historique servi par tranches.
 *
 * La fiche apporte la première — sans quoi le tableau resterait vide le temps
 * d'un aller-retour de plus. Les suivantes se demandent au serveur et
 * S'AJOUTENT : le parent garde sous les yeux ce qu'il a déjà lu, ce qui est
 * tout l'intérêt du déroulé sur des pages numérotées.
 *
 * Le curseur vient du serveur et n'est jamais fabriqué ici : c'est lui, et non
 * un compte de lignes, qui sait où reprendre.
 */
function useHistorique(premierePage, charger) {
  const [etat, setEtat] = useState(() => depart(premierePage));
  const [tri, setTri] = useState(TRI_PAR_DEFAUT);
  // LA PAGE MONTRÉE (12/10/2026) : dix lignes à la fois, comme les tranches.
  const [page, setPage] = useState(0);
  const [chargement, setChargement] = useState(false);
  const [erreur, setErreur] = useState(null);

  // Une autre fiche est arrivée — un autre enfant, ou la même rechargée :
  // l'historique accumulé était le sien, il repart de sa première tranche, et
  // le tri avec. Garder « matière : maths » en passant d'un enfant à l'autre
  // ferait croire que le second n'en a pas fait.
  useEffect(() => {
    setEtat(depart(premierePage));
    setTri(TRI_PAR_DEFAUT);
    setPage(0);
    setErreur(null);
  }, [premierePage]);

  const plus = async () => {
    if (!etat.suite || chargement) return;

    setChargement(true);
    setErreur(null);

    try {
      const { data } = await charger(etat.suite, tri);

      setEtat((precedent) => ({
        elements: [...precedent.elements, ...(data.elements ?? [])],
        // Le total est relu à chaque tranche plutôt que gardé : entre deux
        // clics, l'enfant a pu terminer une séance de plus.
        total: data.total ?? precedent.total,
        suite: data.suite ?? null,
      }));
    } catch {
      setErreur("La suite n'a pas pu être chargée.");
    } finally {
      setChargement(false);
    }
  };

  /**
   * Un autre tri : on REPART du serveur, sans curseur.
   *
   * Le curseur dit « ce qui vient après cette ligne-ci DANS CET ORDRE » — il
   * n'a aucun sens dans un autre. Le réutiliser après un changement de tri
   * servirait une tranche prise au hasard dans la nouvelle liste.
   */
  const ranger = async (nouveau) => {
    setTri(nouveau);
    setChargement(true);
    setErreur(null);

    try {
      const { data } = await charger(null, nouveau);
      setEtat(depart(data));
      setPage(0);
    } catch {
      setErreur("La liste n'a pas pu être réordonnée.");
    } finally {
      setChargement(false);
    }
  };

  /**
   * ALLER À UNE PAGE (12/10/2026). Si ses lignes ne sont pas encore là, on
   * demande les tranches manquantes au serveur, une à une, avec le curseur
   * qu'il rend — jamais un numéro de page fabriqué ici.
   */
  const allerA = async (n) => {
    if (n < 0 || chargement) return;
    const besoin = (n + 1) * PAS;

    if (etat.elements.length >= besoin || !etat.suite) {
      setPage(Math.min(n, Math.max(0, Math.ceil(etat.elements.length / PAS) - 1)));
      return;
    }

    setChargement(true);
    setErreur(null);

    try {
      let { elements, total, suite } = etat;
      while (elements.length < besoin && suite) {
        // eslint-disable-next-line no-await-in-loop
        const { data } = await charger(suite, tri);
        elements = [...elements, ...(data.elements ?? [])];
        total = data.total ?? total;
        suite = data.suite ?? null;
      }
      setEtat({ elements, total, suite });
      setPage(Math.min(n, Math.max(0, Math.ceil(elements.length / PAS) - 1)));
    } catch {
      setErreur("La page n'a pas pu être chargée.");
    } finally {
      setChargement(false);
    }
  };

  const pages = Math.max(1, Math.ceil(Math.max(etat.total, etat.elements.length) / PAS));
  const visibles = etat.elements.slice(page * PAS, (page + 1) * PAS);

  return {
    ...etat, tri, chargement, erreur, plus, ranger, page, pages, visibles, allerA,
  };
}

const TRI_PAR_DEFAUT = { matiereId: null, ancien: false };

/**
 * Le nom de la matière filtrée, pour l'écrire dans le message de liste vide.
 *
 * « Aucune séance en histoire-géographie » dit au parent que le filtre est
 * la cause ; « aucun compte rendu » lui laisserait croire que l'enfant n'a
 * jamais travaillé.
 */
const libelleMatiere = (fiche, matiereId) =>
  fiche.matieres?.find((m) => m.matiereId === matiereId)?.matiereLibelle
  ?? 'cette matière';

const depart = (page) => ({
  elements: page?.elements ?? [],
  total: page?.total ?? 0,
  suite: page?.suite ?? null,
});

/**
 * Les quatre pictogrammes des chiffres clés.
 *
 * Dessinés au trait plutôt que pris à une police d'icônes : quatre glyphes ne
 * justifient pas une dépendance de plus, et `currentColor` les fait suivre la
 * teinte de leur pastille sans une ligne de style supplémentaire.
 */
const PICTOS = {
  cours: <><path d="M3 5.6c2.6-1.1 5.2-1 7 .6v11c-1.8-1.6-4.4-1.7-7-.6z" /><path d="M21 5.6c-2.6-1.1-5.2-1-7 .6v11c1.8-1.6 4.4-1.7 7-.6z" /></>,
  echanges: <><rect x="2.6" y="4" width="18.8" height="12.4" rx="2.6" /><path d="M8 16.4V20.5l4.6-4.1" /></>,
  competences: <><circle cx="12" cy="9" r="5.4" /><path d="m8.6 13.4-1.4 7.4 4.8-2.5 4.8 2.5-1.4-7.4" /></>,
  activite: <><circle cx="12" cy="12" r="8.4" /><path d="M12 7v5.3l3.4 2" /></>,
};

/**
 * Un chiffre clé.
 *
 * La teinte est portée par la pastille et par un liseré, jamais par le nombre :
 * un chiffre écrit dans sa couleur de série se lit moins bien qu'en encre
 * pleine, et quatre fonds colorés côte à côte crieraient. C'est le picto qui
 * porte l'identité — on retrouve « les compétences » sans relire les libellés.
 */
function Chiffre({ ton, picto, valeur, libelle, precision, dateLongue }) {
  return (
    <div className={`stat stat--${ton}`}>
      <span className="stat__picto" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          {PICTOS[picto]}
        </svg>
      </span>

      <span className="stat__corps">
        <span className={`stat__valeur${dateLongue ? ' stat__valeur--date' : ''}`}>{valeur}</span>
        <span className="stat__libelle">{libelle}</span>
        {precision && <span className="stat__precision">{precision}</span>}
      </span>
    </div>
  );
}

const date = (valeur) =>
  valeur ? new Date(valeur).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '—';

const dateCourte = (valeur) =>
  valeur ? new Date(valeur).toLocaleDateString('fr-FR') : '—';

/**
 * Date ET heure, sur deux lignes.
 *
 * Un parent enchaîne plusieurs séances dans la même journée : trois lignes
 * datées « 04/08/2026 » ne se distinguent plus, et rien ne dit dans quel ordre
 * elles ont eu lieu. L'heure est ce qui les remet en file.
 */
function DateHeure({ valeur }) {
  if (!valeur) return '—';

  const quand = new Date(valeur);

  return (
    <span className="date-heure">
      {quand.toLocaleDateString('fr-FR')}
      <span className="date-heure__heure">
        {quand.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
      </span>
    </span>
  );
}

const pourcent = (valeur) =>
  valeur === null || valeur === undefined ? null : `${Math.round(valeur * 100)} %`;

/** Barre de maîtrise. La couleur suit le score, pas la matière. */
function Jauge({ score }) {
  const niveau = score >= 0.75 ? 'acquis' : score >= 0.4 ? 'fragile' : 'lacune';

  return (
    <span className="jauge" title={pourcent(score)}>
      <span className={`jauge__barre jauge__barre--${niveau}`} style={{ width: `${score * 100}%` }} />
    </span>
  );
}

/**
 * Pastille de note. La couleur ne descend jamais au rouge : une note basse est
 * une information sur le travail qui reste, pas une sanction. C'est la règle
 * que le professeur s'impose à l'oral, elle vaut aussi à l'écran.
 */
function Note({ valeur }) {
  const ton = valeur >= 16 ? 1 : valeur >= 12 ? 2 : valeur >= 10 ? 3 : 0;

  return (
    <span className={`note note--ton${ton}`}>
      {valeur.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}
      <span className="note__sur">/20</span>
    </span>
  );
}

/* ==========================================================================
   LES MÊMES DONNÉES, EN CARTES — Camara, le 24/09/2026 : « il y a possibilité
   sur la fiche de l'enfant d'avoir une autre présentation sans que
   l'utilisateur ait à scroller ? »

   LE DÉFAUT. Ces trois historiques sont des tableaux de SEPT colonnes. Sur un
   téléphone, aucun réglage ne les rend lisibles : la « Remarque » enveloppe
   sur huit lignes, ce qui étire la rangée entière, et une seule évaluation
   occupait un écran complet. Le reste sortait à droite, hors de vue.

   POURQUOI UN AUTRE BALISAGE ET PAS DU CSS. Le CSS sait cacher et réarranger ;
   il ne sait pas changer la structure. Un tableau où la note, la matière et le
   professeur doivent tenir sur une même ligne, le sujet en dessous, et la
   remarque derrière un repli, ce n'est plus un tableau replié — c'est une
   carte. D'où `useSurMobile`, qui choisit l'un ou l'autre.

   CE QUI EST VISIBLE D'EMBLÉE, ET CE QUI SE DÉPLIE. Visible : ce qui se
   compare d'un coup d'œil — la note, la matière, le sujet, la date. Déplié :
   la remarque du professeur, qui est un paragraphe, et qu'on lit quand on
   s'arrête sur une ligne précise. Rien n'est perdu, et `<details>` s'ouvre
   sans une ligne de JavaScript.
   ========================================================================== */

/** L'en-tête commun : la note à gauche, la matière et le professeur à droite. */
function TeteDeCarte({ note, matiere, ligne, prof }) {
  return (
    <div className="carte-histo__tete">
      {note}
      <span className="carte-histo__qui">
        <span className="carte-histo__matiere" style={ligne ? styleMatiere(ligne) : undefined}>
          {matiere}
        </span>
        {prof && <span className="carte-histo__prof">{prof}</span>}
      </span>
    </div>
  );
}

/**
 * La remarque, repliée. Absente quand il n'y a rien à lire : un replieur vide
 * est une promesse qui déçoit, et le parent finit par ne plus en ouvrir aucun.
 */
/** Au-delà, la remarque est repliée sur quelques lignes avec « Lire la suite ». */
export const LONGUEUR_REPLI = 160;

/**
 * LA REMARQUE DANS LES TABLEAUX — Camara, le 06/12/2026 : « quand le bloc est long, ça ne fait pas esthétique ». Une
 * remarque longue est repliée sur 4 lignes avec « Lire la suite » ; « À retravailler » ressort dans un encadré à part,
 * sous la remarque, au lieu d'une petite ligne grise noyée dans le bloc.
 */
export function CelluleRemarque({ remarque, aRevoir, libelleARevoir }) {
  const [ouverte, setOuverte] = useState(false);
  const longue = (remarque ?? '').length > LONGUEUR_REPLI;

  return (
    <div className="cellule-remarque">
      {remarque ? (
        <p className={`cellule-remarque__texte${longue && !ouverte ? ' est-repliee' : ''}`}>{remarque}</p>
      ) : (
        <p className="cellule-remarque__texte cellule-remarque__texte--vide">—</p>
      )}
      {longue && (
        <button
          type="button"
          className="cellule-remarque__suite"
          onClick={() => setOuverte((o) => !o)}
          aria-expanded={ouverte}
        >
          {ouverte ? 'Réduire' : 'Lire la suite'}
        </button>
      )}
      {aRevoir && (
        <p className="cellule-remarque__revoir">
          <span className="cellule-remarque__etiquette">{libelleARevoir}</span>
          {aRevoir}
        </p>
      )}
    </div>
  );
}

function RemarqueRepliee({ remarque, aRevoir, libelleARevoir }) {
  if (!remarque && !aRevoir) return null;

  return (
    <details className="carte-histo__repli">
      <summary>Remarque du professeur</summary>
      {remarque && <p>{remarque}</p>}
      {aRevoir && <span className="a-revoir">{libelleARevoir} : {aRevoir}</span>}
    </details>
  );
}

function CarteEvaluation({ e, onCopie, chargement }) {
  return (
    <li className="carte-histo">
      <TeteDeCarte
        note={<Note valeur={e.note} />}
        matiere={e.matiereLibelle}
        ligne={e}
        prof={e.profPrenom}
      />

      {e.notion && <p className="carte-histo__sujet">{e.notion}</p>}

      <div className="carte-histo__pied">
        <DateHeure valeur={e.dateCreation} />
        <button
          type="button"
          className="btn-copie btn-copie--ligne"
          onClick={onCopie}
          disabled={chargement}
        >
          {chargement ? 'Ouverture…' : 'Voir la copie'}
        </button>
      </div>

      <RemarqueRepliee remarque={e.remarque} aRevoir={e.aRevoir} libelleARevoir="À reprendre" />
    </li>
  );
}

/**
 * Un bouton qui n'existe que si le document existe. Écrit une fois plutôt que
 * trois : les trois ne diffèrent que par leur identifiant et leur libellé, et
 * trois copies auraient divergé au premier ajustement.
 */
function BoutonDocument({ id, prefixe, libelle, onOuvrir, chargement }) {
  if (!id) return null;

  const cle = `${prefixe}${id}`;

  return (
    <button
      type="button"
      className="btn-copie btn-copie--ligne"
      onClick={() => onOuvrir(id)}
      disabled={chargement === cle}
    >
      {chargement === cle ? 'Ouverture…' : libelle}
    </button>
  );
}

function CarteSeance({
  r, onRapport, onDictee, onExpressionEcrite, onExpressionOrale, onComprehension, chargement,
}) {
  const sansNote = r.noteComprehension === null || r.noteComprehension === undefined;

  return (
    <li className="carte-histo">
      {/* PAS DE NOTE DANS L'EN-TÊTE ICI, contrairement à une évaluation —
          Camara, le 24/09/2026 : « on ne sait pas que c'est lié à la
          compréhension ».

          Une séance porte DEUX mesures de même nature, la compréhension et la
          révision. Dans le tableau, chacune avait sa colonne et son en-tête ;
          en carte, l'en-tête disparaît, et une note posée seule à côté de la
          matière ne dit plus de quoi elle est la note. Le parent lisait
          « 17/20 » sans savoir ce qui avait été mesuré.

          Les deux passent donc en liste de définitions, nommées et alignées.
          C'est aussi le bon balisage : le terme porte ce qu'on mesure, la
          définition la valeur, et un lecteur d'écran annonce la paire. */}
      <TeteDeCarte matiere={r.matiereLibelle} ligne={r} />

      <dl className="carte-histo__mesures">
        <dt>Compréhension</dt>
        <dd>
          {sansNote
            ? <span className="note-absente">—</span>
            : <Note valeur={r.noteComprehension} />}
        </dd>

        {/* LA RÉVISION EST DITE EN TOUTES LETTRES, jamais par un tiret : « pas
            évalué dans le cours » est une information, pas une note
            manquante. */}
        <dt>Révision</dt>
        <dd>
          {r.noteRevision === null || r.noteRevision === undefined ? (
            <span className="note-absente">Pas évalué dans le cours</span>
          ) : (
            <Note valeur={r.noteRevision} />
          )}
        </dd>
      </dl>

      {r.travaille && <p className="carte-histo__sujet">{r.travaille}</p>}

      <div className="carte-histo__pied">
        <DateHeure valeur={r.dateCreation} />
        <span className="carte-histo__actions">
          <button
            type="button"
            className="btn-copie btn-copie--ligne"
            onClick={onRapport}
            disabled={chargement === `r${r.id}`}
          >
            {chargement === `r${r.id}` ? 'Ouverture…' : 'Voir le rapport'}
          </button>
          {r.dicteeId && (
            <button
              type="button"
              className="btn-copie btn-copie--ligne"
              onClick={onDictee}
              disabled={chargement === `d${r.dicteeId}`}
            >
              {chargement === `d${r.dicteeId}` ? 'Ouverture…' : 'Voir la dictée'}
            </button>
          )}

          {/* LES TROIS AUTRES DOCUMENTS DE LA SÉANCE, quand il y en a eu — et
              c'est rare : un cours ordinaire n'en produit aucun. Le bouton
              n'apparaît donc que lorsqu'il mène quelque part. */}
          <BoutonDocument
            id={r.expressionEcriteId}
            prefixe="ee"
            libelle="Voir le texte écrit"
            onOuvrir={onExpressionEcrite}
            chargement={chargement}
          />
          <BoutonDocument
            id={r.expressionOraleId}
            prefixe="eo"
            libelle="Voir l’expression orale"
            onOuvrir={onExpressionOrale}
            chargement={chargement}
          />
          <BoutonDocument
            id={r.comprehensionOraleId}
            prefixe="co"
            libelle="Voir la compréhension orale"
            onOuvrir={onComprehension}
            chargement={chargement}
          />
        </span>
      </div>

      <RemarqueRepliee remarque={r.remarque} aRevoir={r.aRevoir} libelleARevoir="À retravailler" />
    </li>
  );
}

/** Pas de note ni de bouton ici : c'est un journal, pas une évaluation. */
function CarteCours({ s }) {
  return (
    <li className="carte-histo">
      <TeteDeCarte matiere={s.matiereLibelle} ligne={s} prof={s.profPrenom} />

      {s.titre && <p className="carte-histo__sujet">{s.titre}</p>}

      <div className="carte-histo__pied">
        <DateHeure valeur={s.dateDernierMessage ?? s.dateCreation} />
        <span className="carte-histo__compte">
          {s.nombreMessages} message{s.nombreMessages > 1 ? 's' : ''}
        </span>
      </div>
    </li>
  );
}


/**
 * Passé ce délai sans y revenir, la mesure ne garantit plus rien : la notion
 * quitte « Compétences acquises » pour « À confirmer ». Le score, lui, n'est
 * jamais retouché — le faire baisser sans observation afficherait un chiffre
 * que rien n'a mesuré. Même valeur que SeuilsMaitrise.JoursAvantPeremption
 * côté serveur, qui décide seul du classement.
 */
const JOURS_AVANT_PEREMPTION = 90;

/** « il y a 4 mois », pour dire l'âge d'une mesure sans afficher une date brute. */
export function anciennete(valeur) {
  if (!valeur) return null;

  const jours = Math.floor((Date.now() - new Date(valeur).getTime()) / 86400000);
  if (jours < JOURS_AVANT_PEREMPTION) return null;

  const mois = Math.floor(jours / 30);
  return mois >= 12 ? "plus d'un an" : `${mois} mois`;
}

/** Au-delà, la colonne se replie — mais rien n'est retiré, tout se déplie. */
const APERCU_COMPETENCES = 8;

function ListeCompetences({ titre, competences, vide }) {
  // LE REPLI SE DÉCIDE ICI, PAS DANS LA REQUÊTE.
  //
  // Le serveur coupait à dix, en silence : six compétences de compréhension
  // orale, mesurées et à jour, n'atteignaient jamais l'écran. Il les envoie
  // toutes désormais, et c'est l'affichage qui replie — visiblement, avec
  // un bouton qui dit combien il en reste.
  const [tout, setTout] = useState(false);

  const visibles = tout ? competences : competences.slice(0, APERCU_COMPETENCES);
  const restantes = competences.length - visibles.length;

  return (
    <div className="fiche__colonne">
      <h3>{titre}</h3>

      {competences.length === 0 ? (
        <p className="vide vide--compact">{vide}</p>
      ) : (
        <ul className="competences">
          {visibles.map((c) => (
            <li key={c.competenceId}>
              <div className="competences__ligne">
                <span className="competences__libelle">{c.libelle}</span>
                <span className="competences__score">{pourcent(c.score)}</span>
              </div>
              <Jauge score={c.score} />
              <span className="competences__meta">
                {/* La matière EN PREMIER et dans sa couleur. Tant qu'il n'y
                    avait que les maths, la préciser n'aurait rien dit ; avec
                    sept référentiels, « Le vivant et son évolution » posé à
                    côté de « Nombres et calculs » ne se rattache à rien sans
                    elle. La teinte se lit avant le mot — c'est exactement ce à
                    quoi sert la palette de matières. */}
                {c.matiereLibelle && (
                  <>
                    <strong className="matiere-nom" style={styleMatiere(c.matiereLibelle)}>
                      {c.matiereLibelle}
                    </strong>
                    {' · '}
                  </>
                )}
                {[c.niveauLibelle, c.domaine].filter(Boolean).join(' · ')}
                {c.nombreObservations > 0 && ` · ${c.nombreObservations} observation${c.nombreObservations > 1 ? 's' : ''}`}
                {/* CE QUI EST VRAI, PLUTÔT QUE CE QUI EST RASSURANT.
                    Une notion montée à 85 % en septembre s'affichait encore
                    85 % en juin, présentée comme une mesure de la veille. On
                    ne dit pas que l'enfant a oublié — personne ne l'a vérifié
                    — on dit depuis quand plus personne ne l'a vu faire. */}
                {anciennete(c.derniereEvaluation) && (
                  <span className="competences__age">
                    {` · pas revu depuis ${anciennete(c.derniereEvaluation)}`}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {(restantes > 0 || tout) && competences.length > APERCU_COMPETENCES && (
        <button
          type="button"
          className="competences__plus"
          onClick={() => setTout((actuel) => !actuel)}
        >
          {tout
            ? 'Réduire'
            : restantes === 1
              ? "Voir l'autre"
              : `Voir les ${restantes} autres`}
        </button>
      )}
    </div>
  );
}

/**
 * Les matières présentes dans la fiche, dans l'ordre où elles apparaissent.
 *
 * Construite à partir des DONNÉES et non du catalogue : un élève qui ne fait
 * que maths et français ne doit pas voir sept pastilles dont cinq vides.
 */
function matieresPresentes(...listes) {
  const vues = [];

  for (const liste of listes) {
    for (const c of liste ?? []) {
      if (c.matiereLibelle && !vues.includes(c.matiereLibelle)) vues.push(c.matiereLibelle);
    }
  }

  return vues;
}

/**
 * Fiche détaillée d'un élève.
 *
 * Organisée par matière même quand une seule est active : c'est la structure
 * qui portera l'année prochaine le français, l'histoire-géo et les sciences,
 * sans redécoupage ni reprise de l'historique accumulé d'ici là.
 */
/**
 * Le titre d'une colonne, avec le nombre RÉEL de compétences qu'elle couvre.
 *
 * Chaque liste est bornée à dix lignes. Sans ce compte, un élève avec douze
 * notions fragiles en montrait dix, et rien ne disait que deux manquaient.
 */
const intitule = (libelle, total, affichees) => {
  const nombre = total ?? affichees?.length ?? 0;
  if (nombre === 0) return libelle;

  const caches = nombre - (affichees?.length ?? 0);

  return caches > 0
    ? `${libelle} · ${nombre} (${caches} non affichée${caches > 1 ? 's' : ''})`
    : `${libelle} · ${nombre}`;
};

export default function FicheEleve({
  fiche,
  chargement,
  erreur,
  onFermer,
  // L'aperçu du bilan passe par une route d'administration : un parent y
  // recevrait un 403. Le bouton n'apparaît donc que pour l'administrateur.
  avecApercuBilan = false,

  // LE BILAN HEBDOMADAIRE POUR LE PARENT (17/10/2026) : la fonction qui le
  // charge (`getBilanEleve`). Présente, elle fait paraître le bouton lumineux
  // au-dessus de « Dernier cours ».
  chargerBilan = null,

  // L.année regardée, et le moyen d.en changer. Absents côté administration
  // tant qu.elle ne recharge pas la fiche : un onglet qui ne fait rien vaut
  // moins que pas d.onglet.
  niveau = null,
  onNiveau = null,

  /**
   * Rendue en pleine page plutôt qu'en fenêtre.
   *
   * C'est le mode normal pour un parent : la fiche porte l'identité, les
   * statistiques, les évaluations avec leurs copies, les comptes rendus et la
   * progression par matière. Une fenêtre modale impose une hauteur et un
   * défilement interne à tout cela, et interdit d'en partager le lien.
   *
   * Elle réglait aussi un vrai défaut technique : la copie et le rapport
   * s'ouvraient DANS cette fenêtre, donc une fenêtre dans une fenêtre — et le
   * PDF sortait coupé à la première page, un ancêtre en position fixe étant
   * toujours clippé à l'impression.
   *
   * L'administration garde la fenêtre : elle y consulte des fiches à la
   * volée depuis une liste, sans quitter son écran.
   */
  enPage = false,

  /**
   * De quoi aller chercher la tranche d'historique suivante.
   *
   * Passées par l'appelant plutôt que choisies ici : le parent lit
   * `/eleves/…`, l'administrateur `/admin/eleves/…`, et cet écran n'a pas à
   * savoir lequel des deux le regarde. Il ne sait qu'une chose : appeler avec
   * un curseur rend la suite.
   */
  chargerEvaluations,
  chargerRapports,

  // L'OUVERTURE DU DÉTAIL SE PARAMÈTRE AUSSI, comme les listes juste au-dessus.
  //
  // Elle était importée en dur depuis `elevesApi` : la fiche appelait donc
  // toujours la route PARENT, qui commence par vérifier que l'enfant appartient
  // au parent du jeton. Côté administration, la liste des séances s'affichait
  // — elle, était injectée — mais « Voir le rapport » renvoyait 404. Le
  // symptôme désignait mal sa cause : on cherchait un rapport manquant, c'était
  // un contrôle d'accès.
  //
  // Par défaut, les routes parent : c'est le cas le plus courant, et l'espace
  // parent n'a rien à passer.
  chargerRapport = getRapport,
  chargerCopie = getCopieEvaluation,
  chargerDictee = getDictee,
}) {
  const [apercuEnCours, setApercuEnCours] = useState(false);

  /** null | 'encours' | 'envoye' | 'rien' | 'echec' */
  const [envoiBilan, setEnvoiBilan] = useState(null);
  const [bilanOuvert, setBilanOuvert] = useState(false);
  const chargerCeBilan = useCallback(
    () => chargerBilan(fiche?.id),
    [chargerBilan, fiche?.id],
  );

  // Matière sur laquelle les deux colonnes sont restreintes. Null = toutes,
  // et c'est le défaut : voir d'un coup d'œil où l'enfant a le plus besoin
  // d'aide est ce que cet écran doit permettre en premier.
  const [matiereFiltre, setMatiereFiltre] = useState(null);

  // La copie ouverte par le parent. `chargement` porte l'identifiant plutôt
  // qu'un booléen : c'est ce qui permet de n'afficher « Ouverture… » que sur
  // la ligne cliquée, et pas sur toutes.
  const [copie, setCopie] = useState(null);
  // Tableau ou cartes : décidé à la largeur, et suivi à la rotation.
  const enCartes = useSurMobile(SEUIL_CARTES);

  const [copieChargement, setCopieChargement] = useState(null);
  const [copieErreur, setCopieErreur] = useState(null);

  const [rapport, setRapport] = useState(null);

  // Les trois documents d'une séance. Chacun son état : deux peuvent être
  // ouverts l'un après l'autre sans que la fermeture du premier efface le
  // second.
  const [expression, setExpression] = useState(null);
  const [photoExpression, setPhotoExpression] = useState(null);
  const [comprehension, setComprehension] = useState(null);
  const [dictee, setDictee] = useState(null);

  // Les deux historiques, chacun avec son curseur. Séparés : un parent
  // déroule les évaluations sans vouloir dérouler les séances, et l'inverse.
  const evaluations = useHistorique(fiche?.evaluations, (curseur, tri) =>
    chargerEvaluations(fiche.id, curseur, PAS, tri));

  const seances = useHistorique(fiche?.rapports, (curseur, tri) =>
    chargerRapports(fiche.id, curseur, PAS, tri));

  // Les listes déjà en mémoire, paginées ici (12/10/2026).
  const pageMatieres = usePage(fiche?.matieres);
  const pageProgression = usePage(fiche?.progression);

  const voirLaCopie = async (evaluationId) => {
    setCopieChargement(evaluationId);
    setCopieErreur(null);

    try {
      const { data } = await chargerCopie(fiche.id, evaluationId);
      setCopie(data);
    } catch {
      setCopieErreur("La copie n'a pas pu être chargée.");
    } finally {
      setCopieChargement(null);
    }
  };

  const voirLeRapport = async (rapportId) => {
    setCopieChargement(`r${rapportId}`);
    setCopieErreur(null);

    try {
      const { data } = await chargerRapport(fiche.id, rapportId);
      setRapport(data);
    } catch {
      setCopieErreur("Le rapport n'a pas pu être chargé.");
    } finally {
      setCopieChargement(null);
    }
  };

  /**
   * La dictée faite pendant CETTE séance, telle que l'élève la voit lui-même
   * dans « Mes dictées » — même composant, même contenu, jusqu'à l'état « pas
   * encore corrigée ». Le parent n'a pas une version résumée, il a exactement
   * ce que son enfant a sous les yeux.
   */
  const voirLaDictee = async (dicteeId) => {
    setCopieChargement(`d${dicteeId}`);
    setCopieErreur(null);

    try {
      const { data } = await chargerDictee(fiche.id, dicteeId);
      setDictee(data);
    } catch {
      setCopieErreur("La dictée n'a pas pu être chargée.");
    } finally {
      setCopieChargement(null);
    }
  };

  /**
   * Les trois autres documents d'une séance, sur le modèle de la dictée : le
   * parent voit EXACTEMENT ce que son enfant a sous les yeux dans son espace,
   * jamais une version résumée pour parents.
   *
   * LA PHOTO NE SE CHARGE QUE QUAND ELLE SERT — même règle que dans « Mes
   * textes » : une copie déjà recopiée a son texte, et la page de cahier pèse
   * des mégaoctets.
   */
  const voirExpressionEcrite = async (expressionId) => {
    setCopieChargement(`ee${expressionId}`);
    setCopieErreur(null);

    try {
      const { data } = await getExpressionEcrite(fiche.id, expressionId);
      setExpression({ type: 'ecrite', document: data });

      if (data?.aPhoto && !data?.transcrit) {
        const lien = await chargerPhotoExpressionEcrite(fiche.id, expressionId);
        if (lien) setPhotoExpression(lien);
      }
    } catch {
      setCopieErreur("Le texte n'a pas pu être chargé.");
    } finally {
      setCopieChargement(null);
    }
  };

  const voirExpressionOrale = async (expressionId) => {
    setCopieChargement(`eo${expressionId}`);
    setCopieErreur(null);

    try {
      const { data } = await getExpressionOrale(fiche.id, expressionId);
      setExpression({ type: 'orale', document: data });
    } catch {
      setCopieErreur("La conversation n'a pas pu être chargée.");
    } finally {
      setCopieChargement(null);
    }
  };

  const voirComprehensionOrale = async (comprehensionId) => {
    setCopieChargement(`co${comprehensionId}`);
    setCopieErreur(null);

    try {
      const { data } = await getComprehensionOrale(fiche.id, comprehensionId);
      setComprehension(data);
    } catch {
      setCopieErreur("La compréhension orale n'a pas pu être chargée.");
    } finally {
      setCopieChargement(null);
    }
  };

  /**
   * L'URL locale de la photo est révoquée à la fermeture : sans ça, chaque
   * ouverture laisserait une page de cahier en mémoire jusqu'au rechargement.
   */
  const fermerExpression = () => {
    setExpression(null);
    setPhotoExpression((actuelle) => {
      if (actuelle) URL.revokeObjectURL(actuelle);
      return null;
    });
  };

  /**
   * Ouvre le bilan hebdomadaire tel que le parent le recevra.
   * Le HTML arrive en blob puis passe par une URL locale : la route exige un
   * jeton, et un onglet ouvert sur l'URL directe recevrait un 401.
   */
  const voirLeBilan = async () => {
    setApercuEnCours(true);
    try {
      const { data } = await getApercuBilan(fiche.id);
      const url = URL.createObjectURL(new Blob([data], { type: 'text/html' }));
      window.open(url, '_blank', 'noopener');

      // Libéré après ouverture : révoquer tout de suite couperait le
      // chargement de l'onglet qui vient de s'ouvrir.
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } finally {
      setApercuEnCours(false);
    }
  };

  /**
   * Envoie le bilan à ce parent, maintenant.
   *
   * POUR CELUI QUI N'A RIEN REÇU — courriel classé en indésirable, adresse
   * changée, panne d'envoi un lundi matin. Sans ce bouton, il fallait lui dire
   * d'attendre la semaine suivante, et le bilan manquant l'était pour toujours.
   *
   * UNE CONFIRMATION, PARCE QU'UN COURRIEL NE SE RATTRAPE PAS. Ce n'est pas un
   * aperçu : ça part chez un vrai parent. Le nom est rappelé dans la question,
   * pour qu'on relise qui l'on s'apprête à écrire.
   */
  const envoyerLeBilan = async () => {
    const nom = [fiche.prenom, fiche.nom].filter(Boolean).join(' ');

    if (!window.confirm(
      `Envoyer le bilan hebdomadaire de ${nom} à son parent, maintenant ?`,
    )) return;

    setEnvoiBilan('encours');

    try {
      const { data } = await envoyerBilan(fiche.id);

      // `envoyes` vaut zéro quand le parent n'a pas d'adresse, ou quand la
      // semaine ne contient aucune séance : dire « envoyé » serait faux, et
      // l'administrateur croirait le problème réglé.
      setEnvoiBilan(data?.envoyes > 0 ? 'envoye' : 'rien');
    } catch {
      setEnvoiBilan('echec');
    }
  };

  // Les matières réellement présentes dans les compétences de cet élève, et
  // le filtre qui en découle. Calculés ici plutôt que dans le rendu : les deux
  // colonnes doivent voir exactement la même liste.
  const matieres = matieresPresentes(
    fiche?.lacunes, fiche?.enCours, fiche?.acquises, fiche?.aConfirmer,
  );

  const filtrer = (liste) =>
    (liste ?? []).filter((c) => !matiereFiltre || c.matiereLibelle === matiereFiltre);

  // EN PAGE, PAS DE CADRE À ELLE : c'est `PageEleve.js` qui pose la
  // `<section className="page page--large">`, avec le lien « Mon compte »
  // DEDANS — sinon ce lien, posé à côté plutôt que dans cette section,
  // n'hérite ni du centrage ni du rembourrage de la page, et se retrouve
  // collé au bord gauche de l'écran pendant que la fiche, elle, est centrée.
  // LES SECTIONS DES RACCOURCIS (11/10/2026), dans l'ordre de la page. Une
  // section absente de la fiche n'a pas de bouton.
  const avecOrientation = Boolean(fiche?.projetOrientation?.objectif)
    || (fiche?.rapportsOrientation?.length ?? 0) > 0
    || (fiche?.observationsOrientation?.length ?? 0) > 0;
  const sections = [
    { id: 'fiche-dernier-cours', libelle: 'Dernier cours' },
    { id: 'fiche-matieres', libelle: 'Par matière' },
    { id: 'fiche-competences', libelle: 'Points à travailler' },
    ...((fiche?.progression?.length ?? 0) > 0 ? [{ id: 'fiche-progression', libelle: 'Progression' }] : []),
    { id: 'fiche-evaluations', libelle: 'Évaluations' },
    { id: 'fiche-seances', libelle: 'Séances' },
    { id: 'fiche-historique', libelle: 'Historique des cours' },
    ...(avecOrientation ? [{ id: 'fiche-orientation', libelle: 'Orientation', orientation: true }] : []),
  ];

  const Cadre = enPage ? Fragment : 'div';
  const attributsCadre = enPage
    ? {}
    : { className: 'modale', role: 'dialog', 'aria-modal': true, 'aria-label': 'Fiche élève' };

  return (
    <Cadre {...attributsCadre}>
      {/* La copie passe par-dessus la fiche : le parent y revient en fermant. */}
      {copie && <Controle copie={copie} onFermer={() => setCopie(null)} />}
      {rapport && <Rapport rapport={rapport} onFermer={() => setRapport(null)} />}
      {dictee && <DicteeCopie copie={dictee} onFermer={() => setDictee(null)} />}

      {expression && (
        <ExpressionCopie
          type={expression.type}
          document={expression.document}
          photo={photoExpression}
          eleve={fiche}
          onFermer={fermerExpression}
        />
      )}

      {comprehension && (
        <ComprehensionOraleDetail
          eleveId={fiche.id}
          fiche={comprehension}
          onFermer={() => setComprehension(null)}
        />
      )}

      <div className={enPage ? 'fiche-eleve' : 'modale__boite modale__boite--large modale__boite--fiche-eleve'}>
        {chargement && <Loader texte="Chargement de la fiche…" />}

        {erreur && <div className="alert">{erreur}</div>}

        {fiche && (
          <>
            {/* Le point où « ↑ En haut » ramène. */}
            <span id="fiche-haut" className="raccourcis-fiche__ancre" aria-hidden="true" />

            {/* LA CROIX QUI SUIT LE DÉFILEMENT — Camara, le 06/12/2026 : « le logo pour fermer une croix, et que le
                bouton soit sticky : le parent pourra fermer la fiche à n'importe quel moment ». */}
            <div className={`fiche-fermer${enPage ? ' fiche-fermer--page' : ''}`}>
              <button
                type="button"
                className="fiche-fermer__bouton"
                onClick={onFermer}
                aria-label={enPage ? 'Fermer la fiche et revenir' : 'Fermer la fiche'}
                title="Fermer"
              >
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
                </svg>
              </button>
            </div>

            {/* ------------------------------------------------- identité

                L'en-tête porte la couleur d'identité de l'enfant — celle de sa
                carte dans la liste et de son prénom sur la page des matières.
                Un parent de quatre enfants reconnaît la fiche avant d'avoir lu
                le nom, et la page cesse d'être un aplat de bleu nuit. */}
            <header
              className="fiche__entete fiche__entete--colore"
              style={{
                '--teinte': couleurEleve(fiche),
                '--teinte-claire': couleurEleveClaire(fiche),
              }}
            >
              <span className="fiche__avatar" aria-hidden="true">
                {(fiche.prenom ?? '?').trim().charAt(0).toUpperCase()}
              </span>

              <div>
                <h2>
                  <span className="fiche__prenom">{fiche.prenom}</span> {fiche.nom}
                </h2>
                <p className="fiche__sous-titre">
                  {[
                    fiche.niveauLibelle,
                    `${fiche.age} ans`,
                    SEXES[fiche.sexe] ?? SEXES[0],
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <p className="fiche__parent">
                  Compte de {fiche.parentNomComplet?.trim() || 'sans nom'} — {fiche.parentMail}
                </p>
              </div>

              {/* La place de la croix, qui flotte au-dessus. */}
              <span className="fiche__entete-place" aria-hidden="true" />
            </header>

            {/* ------------------------------------------------ l'année vue

                POSÉE ICI, AVANT LES CHIFFRES, parce qu'elle les commande tous.
                On suit le niveau d'UNE classe : cumuler « 44 compétences
                maîtrisées » de la 6e à la 3e laisserait croire à un niveau de
                3e qui n'est mesuré nulle part. Tout ce qui suit — cours,
                réponses du professeur, dernier cours, matières, points
                fragiles, progression, évaluations, séances — porte sur l'année
                choisie.

                Seules les années réellement passées chez nous figurent : elles
                viennent du serveur, qui les lit sur le travail daté, et non du
                niveau des notions travaillées. Un élève de 3e qui rattrape une
                notion de CM1 n'a pas fait son CM1 ici. */}
            {/* AFFICHÉ MÊME AVEC UNE SEULE ANNÉE, et ce n'est pas un oubli.
                Tous les chiffres qui suivent portent sur l'année choisie. Un
                parent qui lit « 44 compétences maîtrisées » sans savoir sur
                quoi le compte porte peut l'entendre comme un cumul depuis le
                début — l'étiquette lève l'ambiguïté, seule ou non. */}
            {onNiveau && (fiche.classes?.length ?? 0) > 0 && (
              <div className="classes" role="tablist" aria-label="Année scolaire" data-tuto="fiche-annee">
                {fiche.classes.map((c) => {
                  // `niveau` vaut null tant qu'on n'a rien choisi : c'est
                  // l'année en cours, que le serveur sert par défaut.
                  const actif = niveau === null
                    ? c.courante
                    : niveau === c.niveauScolaireId;

                  return (
                    <button
                      key={c.niveauScolaireId}
                      type="button"
                      role="tab"
                      aria-selected={actif}
                      className={`classes__onglet${actif ? ' est-actif' : ''}`}
                      onClick={() => onNiveau(c.niveauScolaireId)}
                      disabled={chargement}
                    >
                      {c.libelle}
                      {c.courante && <span className="classes__encours">en cours</span>}
                    </button>
                  );
                })}
              </div>
            )}

            {/* ---------------------------------------------------- chiffres

                Quatre mesures de nature différente, donc quatre teintes : ce
                n'est pas de la décoration, c'est ce qui permet de retrouver
                « les compétences » sans relire les quatre libellés. La couleur
                est portée par le chiffre et un liseré, jamais par le fond —
                quatre aplats côte à côte crieraient. */}
            <div className="stats stats--compact stats--teintees">
              <Chiffre
                ton="ton1"
                picto="cours"
                valeur={fiche.nombreCours}
                libelle="Cours suivis"
              />
              <Chiffre
                ton="ton2"
                picto="echanges"
                valeur={fiche.nombreRequetes.toLocaleString('fr-FR')}
                libelle="Réponses du professeur"
              />
              <Chiffre
                ton="ton3"
                picto="competences"
                valeur={fiche.competencesEvaluees}
                libelle="Compétences évaluées"
              />
              <Chiffre
                ton="ton4"
                picto="activite"
                dateLongue
                valeur={dateCourte(fiche.derniereActivite)}
                libelle="Dernière activité"
                precision={`Inscrit le ${date(fiche.dateCreation)}`}
              />
            </div>

            {/* ------------------------------------------------ dernier cours */}
            {/* PAS DE BARRE ICI NON PLUS (Camara, le 11/10/2026) : en haut de la
                fiche, elle ne servait à rien. L'ancre reste, pour le bouton
                « Dernier cours » des autres barres. */}
            {/* « VOIR LE BILAN HEBDOMADAIRE » — Camara, le 17/10/2026 : au-dessus
                de « Dernier cours », avec un effet lumineux pour qu'on le voie. */}
            {chargerBilan && (
              <div className="bilan-hebdo__appel" data-tuto="fiche-bilan">
                <button type="button" className="bilan-hebdo__bouton" onClick={() => setBilanOuvert(true)}>
                  <span aria-hidden="true">✦</span> Voir le bilan hebdomadaire
                </button>
              </div>
            )}
            {bilanOuvert && (
              <FenetreBilan prenom={fiche.prenom} charger={chargerCeBilan} onFermer={() => setBilanOuvert(false)} />
            )}

            <span id="fiche-dernier-cours" className="raccourcis-fiche__ancre" aria-hidden="true" />
            <h3>Dernier cours</h3>
            {fiche.dernierCours ? (
              <div className="dernier-cours">
                <Avatar nom={fiche.dernierCours.profAvatar} taille={44} />
                <div>
                  <strong className="matiere-nom" style={styleMatiere(fiche.dernierCours)}>
                    {fiche.dernierCours.matiereLibelle}
                  </strong>
                  <span className="dernier-cours__meta">
                    avec {fiche.dernierCours.profPrenom} ·{' '}
                    {dateCourte(fiche.dernierCours.dateDernierMessage ?? fiche.dernierCours.dateCreation)} ·{' '}
                    {fiche.dernierCours.nombreMessages} message
                    {fiche.dernierCours.nombreMessages > 1 ? 's' : ''}
                  </span>
                  {fiche.dernierCours.titre && (
                    <span className="dernier-cours__titre">« {fiche.dernierCours.titre} »</span>
                  )}
                </div>
              </div>
            ) : (
              <p className="vide vide--compact">Cet élève n'a encore suivi aucun cours.</p>
            )}

            {/* --------------------------------------------------- matières */}
            <RaccourcisFiche id="fiche-matieres" sections={sections} courante="fiche-matieres" />
            <h3>Par matière</h3>
            <div className="matieres-fiche">
              {pageMatieres.visibles.map((m) => (
                <div key={m.matiereId} className="matiere-fiche">
                  <div className="matiere-fiche__entete">
                    <Avatar nom={m.profAvatar} couleur={m.profCouleur} taille={34} />
                    <div>
                      <strong className="matiere-nom" style={styleMatiere(m)}>
                        {m.matiereLibelle}
                      </strong>
                      <span className="matiere-fiche__prof">{m.profPrenom}</span>
                    </div>
                  </div>

                  {m.nombreCours === 0 ? (
                    <p className="vide vide--compact">Pas encore travaillée.</p>
                  ) : (
                    <>
                      <dl className="matiere-fiche__chiffres">
                        <div>
                          <dt>Cours</dt>
                          <dd>{m.nombreCours}</dd>
                        </div>
                        <div>
                          <dt>Réponses</dt>
                          <dd>{m.nombreRequetes.toLocaleString('fr-FR')}</dd>
                        </div>
                        <div>
                          <dt>Dernier</dt>
                          <dd>{dateCourte(m.dernierCours)}</dd>
                        </div>
                      </dl>

                      {/* LA MOYENNE ET SON « SUR N » DOIVENT PARLER DES MÊMES
                          COMPÉTENCES (#102). Le serveur ne moyenne que celles
                          vues au moins deux fois (`competencesAssises`) ; la
                          note disait « sur 6 compétences » en comptant aussi
                          celles vues une seule fois : 91 % « sur 6 » quand une
                          seule était à 91 % et les cinq autres à 40-65 %. */}
                      {m.maitriseMoyenne === null || m.maitriseMoyenne === undefined ? (
                        <span className="matiere-fiche__note">
                          {m.competencesEvaluees > 0
                            ? `${m.competencesEvaluees} compétence${
                                m.competencesEvaluees > 1 ? 's' : ''
                              } observée${m.competencesEvaluees > 1 ? 's' : ''} une fois, à confirmer`
                            : 'Aucune compétence évaluée'}
                        </span>
                      ) : (
                        <>
                          <div className="matiere-fiche__ligne">
                            <span>Maîtrise moyenne</span>
                            <strong>{pourcent(m.maitriseMoyenne)}</strong>
                          </div>
                          <Jauge score={m.maitriseMoyenne} />
                          <span className="matiere-fiche__note">
                            {noteMoyenne(m.competencesAssises, m.competencesEvaluees)}
                          </span>
                        </>
                      )}
                    </>
                  )}
                </div>
              ))}
            </div>
            <Pagination
              page={pageMatieres.page}
              pages={pageMatieres.pages}
              onPage={pageMatieres.allerA}
              etiquette="Pages des matières"
            />

            {/* ------------------------------------------------ compétences */}
            <span id="fiche-competences" className="raccourcis-fiche__ancre" aria-hidden="true" />

            {/* CE QUI RÉPOND À LA QUESTION PASSE AVANT CE QUI LA DOCUMENTE.
                Les points fragiles étaient sous les deux historiques : un
                parent devait franchir deux cents lignes d'évaluations et de
                séances avant d'atteindre la seule chose qu'il était venu
                chercher. Les listes, elles, sont un journal — on y descend
                quand on veut vérifier une séance précise, pas à l'ouverture. */}

            {/* UN FILTRE, PAS DES ONGLETS.
                Des onglets répondraient à « comment va-t-il en maths ? ». Mais
                la question de cet écran est « où a-t-il besoin d'aide ? », et
                celle-là est transversale : avec des onglets, il faudrait
                cliquer sept fois pour découvrir que le vrai problème est en
                français. Le classement toutes matières confondues reste donc
                l'affichage par défaut, et le filtre ne cache rien tant qu'on
                ne l'active pas.

                La rangée n'apparaît qu'à partir de deux matières : sur une
                seule, elle ne filtrerait rien. */}
            {matieres.length > 1 && (
              <div className="filtre-matieres" role="group" aria-label="Filtrer par matière">
                <button
                  type="button"
                  className={`puce-matiere ${matiereFiltre ? '' : 'puce-matiere--active'}`}
                  onClick={() => setMatiereFiltre(null)}
                >
                  Toutes
                </button>

                {matieres.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`puce-matiere ${matiereFiltre === m ? 'puce-matiere--active' : ''}`}
                    style={styleMatiere(m)}
                    onClick={() => setMatiereFiltre(matiereFiltre === m ? null : m)}
                    aria-pressed={matiereFiltre === m}
                  >
                    {m}
                  </button>
                ))}
              </div>
            )}

            <div className="fiche__colonnes" data-tuto="fiche-competences">
              <ListeCompetences
                titre={intitule('Points fragiles', fiche.totalFragiles, fiche.lacunes)}
                competences={filtrer(fiche.lacunes)}
                vide={videFragiles(filtrer(fiche.aConfirmer), matiereFiltre)}
              />
              <ListeCompetences
                titre={intitule('Compétences acquises', fiche.totalAcquises, fiche.acquises)}
                competences={filtrer(fiche.acquises)}
                vide={
                  matiereFiltre
                    ? `Aucune compétence validée en ${matiereFiltre}.`
                    : "Aucune compétence validée pour l'instant."
                }
              />
            </div>

            {/* EN COURS : COMMENCÉES, PAS ENCORE TENUES.

                Tout ce qui n'était pas acquis tombait dans « points fragiles » :
                une notion à 74 %, travaillée et presque là, s'affichait comme
                une faiblesse. C'est pourtant l'état le plus fréquent d'un
                enfant qui progresse, et celui qui mérite le plus d'être vu. */}
            <div className="fiche__colonnes">
              <ListeCompetences
                titre={intitule("En cours d'acquisition", fiche.totalEnCours, fiche.enCours)}
                competences={filtrer(fiche.enCours)}
                vide={
                  matiereFiltre
                    ? `Rien en cours en ${matiereFiltre}.`
                    : "Rien en cours d'acquisition pour l'instant."
                }
              />

              {/* À CONFIRMER : VUES UNE SEULE FOIS.

                  Un seul jugement porté sur une seule séance devenait « 16 % de
                  maîtrise » présenté comme un fait. Ces notions attendent une
                  seconde observation avant d'être rangées ailleurs. */}
              <ListeCompetences
                titre={intitule('À confirmer', fiche.totalAConfirmer, fiche.aConfirmer)}
                competences={filtrer(fiche.aConfirmer)}
                vide={
                  matiereFiltre
                    ? `Rien à confirmer en ${matiereFiltre}.`
                    : "Rien à confirmer pour l'instant."
                }
              />
            </div>

            {/* ------------------------------------------------- progression */}
            {(fiche.progression?.length ?? 0) > 0 && (
              <>
                <RaccourcisFiche id="fiche-progression" sections={sections} courante="fiche-progression" />
                <h3>Sa progression</h3>

                <div data-tuto="fiche-progression">
                  {pageProgression.visibles.map((m) => (
                    <ProgressionMatiere key={m.matiereId} matiere={m} />
                  ))}
                </div>
                <Pagination
                  page={pageProgression.page}
                  pages={pageProgression.pages}
                  onPage={pageProgression.allerA}
                  etiquette="Pages de la progression"
                />
              </>
            )}

            {/* ------------------------------------------------ évaluations */}
            <RaccourcisFiche id="fiche-evaluations" sections={sections} courante="fiche-evaluations" />
            <h3>Ses évaluations</h3>

            {/* La barre reste même quand la liste est vide : c'est le seul
                moyen de défaire un filtre qui ne rend rien. */}
            <TriHistorique
              matieres={fiche.matieres}
              tri={evaluations.tri}
              onChange={evaluations.ranger}
              chargement={evaluations.chargement}
              nom="Évaluations"
            />

            {evaluations.elements.length === 0 ? (
              <p className="vide vide--compact" data-tuto="fiche-evaluations">
                {evaluations.tri.matiereId
                  ? `Aucune évaluation en ${libelleMatiere(fiche, evaluations.tri.matiereId)}.`
                  : `Aucune évaluation passée. Le professeur en propose une quand il juge
                     une notion acquise.`}
              </p>
            ) : (
              <div className="tableau" data-tuto="fiche-evaluations">
                {enCartes ? (
                  <ul className="cartes-histo">
                    {evaluations.visibles.map((e) => (
                      <CarteEvaluation
                        key={e.id}
                        e={e}
                        onCopie={() => voirLaCopie(e.id)}
                        chargement={copieChargement === e.id}
                      />
                    ))}
                  </ul>
                ) : (
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Note</th>
                      <th scope="col">Matière</th>
                      <th scope="col">Professeur</th>
                      <th scope="col">Sur quoi</th>
                      <th scope="col">Remarque</th>
                      <th scope="col">Date</th>
                      <th scope="col">Copie</th>
                    </tr>
                  </thead>
                  <tbody>
                    {evaluations.visibles.map((e) => (
                      <tr key={e.id}>
                        <td>
                          <Note valeur={e.note} />
                        </td>
                        <td className="matiere-nom" style={styleMatiere(e)}>
                          {e.matiereLibelle}
                        </td>
                        <td>{e.profPrenom}</td>
                        <td>{e.notion || '—'}</td>
                        <td className="cellule-texte cellule-texte--remarque">
                          <CelluleRemarque remarque={e.remarque} aRevoir={e.aRevoir} libelleARevoir="À reprendre" />
                        </td>
                        <td><DateHeure valeur={e.dateCreation} /></td>
                        <td>
                          <button
                            type="button"
                            className="btn-copie btn-copie--ligne"
                            onClick={() => voirLaCopie(e.id)}
                            disabled={copieChargement === e.id}
                          >
                            {copieChargement === e.id ? 'Ouverture…' : 'Voir la copie'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                )}

                <Pagination
                  page={evaluations.page}
                  pages={evaluations.pages}
                  onPage={evaluations.allerA}
                  chargement={evaluations.chargement}
                  etiquette="Pages des évaluations"
                />
                {evaluations.erreur && <div className="alert">{evaluations.erreur}</div>}
              </div>
            )}

            {copieErreur && <div className="alert">{copieErreur}</div>}

            {/* ---------------------------------------------------- rapports */}
            <RaccourcisFiche id="fiche-seances" sections={sections} courante="fiche-seances" />
            <h3>Ses séances</h3>

            <TriHistorique
              matieres={fiche.matieres}
              tri={seances.tri}
              onChange={seances.ranger}
              chargement={seances.chargement}
              nom="Séances"
            />

            {seances.elements.length === 0 ? (
              <p className="vide vide--compact" data-tuto="fiche-seances">
                {seances.tri.matiereId
                  ? `Aucune séance en ${libelleMatiere(fiche, seances.tri.matiereId)}.`
                  : `Aucun compte rendu. Le professeur en rédige un à la fin de chaque
                     séance.`}
              </p>
            ) : (
              <div className="tableau" data-tuto="fiche-seances">
                {enCartes ? (
                  <ul className="cartes-histo">
                    {seances.visibles.map((r) => (
                      <CarteSeance
                        key={r.id}
                        r={r}
                        onRapport={() => voirLeRapport(r.id)}
                        onDictee={() => voirLaDictee(r.dicteeId)}
                        onExpressionEcrite={voirExpressionEcrite}
                        onExpressionOrale={voirExpressionOrale}
                        onComprehension={voirComprehensionOrale}
                        chargement={copieChargement}
                      />
                    ))}
                  </ul>
                ) : (
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Compréhension</th>
                      <th scope="col">Révision</th>
                      <th scope="col">Matière</th>
                      <th scope="col">Travaillé</th>
                      <th scope="col">Remarque</th>
                      <th scope="col">Date</th>
                      <th scope="col">Rapport</th>
                    </tr>
                  </thead>
                  <tbody>
                    {seances.visibles.map((r) => (
                      <tr key={r.id}>
                        <td>
                          {r.noteComprehension === null || r.noteComprehension === undefined ? (
                            <span className="note-absente">—</span>
                          ) : (
                            <Note valeur={r.noteComprehension} />
                          )}
                        </td>
                        <td>
                          {/* Jamais un tiret seul : « pas évalué » est une
                              information, pas une note manquante. */}
                          {r.noteRevision === null || r.noteRevision === undefined ? (
                            <span className="note-absente">Pas évalué dans le cours</span>
                          ) : (
                            <Note valeur={r.noteRevision} />
                          )}
                        </td>
                        <td className="matiere-nom" style={styleMatiere(r)}>
                          {r.matiereLibelle}
                        </td>
                        <td className="cellule-texte">{r.travaille || '—'}</td>
                        <td className="cellule-texte cellule-texte--remarque">
                          <CelluleRemarque remarque={r.remarque} aRevoir={r.aRevoir} libelleARevoir="À retravailler" />
                        </td>
                        <td><DateHeure valeur={r.dateCreation} /></td>
                        <td>
                          <div className="cellule-boutons">
                            <button
                              type="button"
                              className="btn-copie btn-copie--ligne"
                              onClick={() => voirLeRapport(r.id)}
                              disabled={copieChargement === `r${r.id}`}
                            >
                              {copieChargement === `r${r.id}` ? 'Ouverture…' : 'Voir le rapport'}
                            </button>

                            {/* Seulement quand une dictée a été écrite OU
                                corrigée pendant cette séance précise — voir
                                RapportEleve.DicteeId côté serveur. */}
                            {r.dicteeId && (
                              <button
                                type="button"
                                className="btn-copie btn-copie--ligne"
                                onClick={() => voirLaDictee(r.dicteeId)}
                                disabled={copieChargement === `d${r.dicteeId}`}
                              >
                                {copieChargement === `d${r.dicteeId}` ? 'Ouverture…' : 'Voir la dictée'}
                              </button>
                            )}

                            {/* Les mêmes trois documents qu'en carte : la
                                colonne « Rapport » porte tout ce que la séance
                                a produit. */}
                            <BoutonDocument
                              id={r.expressionEcriteId}
                              prefixe="ee"
                              libelle="Voir le texte écrit"
                              onOuvrir={voirExpressionEcrite}
                              chargement={copieChargement}
                            />
                            <BoutonDocument
                              id={r.expressionOraleId}
                              prefixe="eo"
                              libelle="Voir l’expression orale"
                              onOuvrir={voirExpressionOrale}
                              chargement={copieChargement}
                            />
                            <BoutonDocument
                              id={r.comprehensionOraleId}
                              prefixe="co"
                              libelle="Voir la compréhension orale"
                              onOuvrir={voirComprehensionOrale}
                              chargement={copieChargement}
                            />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                )}

                <Pagination
                  page={seances.page}
                  pages={seances.pages}
                  onPage={seances.allerA}
                  chargement={seances.chargement}
                  etiquette="Pages des séances"
                />
                {seances.erreur && <div className="alert">{seances.erreur}</div>}
              </div>
            )}

            {/* ---------------------------------------------- derniers cours */}
            <RaccourcisFiche id="fiche-historique" sections={sections} courante="fiche-historique" />
            <h3>Derniers cours</h3>
            {fiche.dernieresSeances.length === 0 ? (
              <p className="vide vide--compact">Aucun cours enregistré.</p>
            ) : (
              <div className="tableau">
                {enCartes ? (
                  <ul className="cartes-histo">
                    {fiche.dernieresSeances.map((s) => (
                      <CarteCours key={s.conversationId} s={s} />
                    ))}
                  </ul>
                ) : (
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Matière</th>
                      <th scope="col">Professeur</th>
                      <th scope="col">Sujet</th>
                      <th scope="col">Messages</th>
                      <th scope="col">Dernier échange</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fiche.dernieresSeances.map((s) => (
                      <tr key={s.conversationId}>
                        <td className="matiere-nom" style={styleMatiere(s)}>
                          {s.matiereLibelle}
                        </td>
                        <td>{s.profPrenom}</td>
                        <td>{s.titre || '—'}</td>
                        <td className="num">{s.nombreMessages}</td>
                        <td><DateHeure valeur={s.dateDernierMessage ?? s.dateCreation} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                )}
              </div>
            )}

            {/* --------------------------------------------- l'orientation
                À PART DES COURS — Camara, le 11/10/2026 : « une section
                spécifique pour la conseillère d'orientation, ça ne se mélange
                pas avec les cours ». Après tous les blocs de cours, dans son
                propre cadre ; ses séances ne figurent nulle part au-dessus. */}
            <ProjetOrientationFiche
              projet={fiche.projetOrientation}
              rapports={fiche.rapportsOrientation ?? []}
              observations={fiche.observationsOrientation ?? []}
            >
              <RaccourcisFiche sections={sections} courante="fiche-orientation" />
            </ProjetOrientationFiche>

            <div className={`modale__actions${chargerBilan ? ' a-un-bilan' : ''}`}>
              {avecApercuBilan && (
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={voirLeBilan}
                  disabled={apercuEnCours}
                >
                  {apercuEnCours ? 'Génération…' : 'Voir le bilan hebdomadaire'}
                </button>
              )}

              {/* L'ENVOI EST À CÔTÉ DE L'APERÇU, ET APRÈS LUI.
                  On relit avant d'écrire à un parent — l'ordre des deux boutons
                  suggère ce geste sans avoir à l'écrire.

                  Le libellé change après coup et ne revient pas à son état
                  initial : « Envoyé » qui redeviendrait « Envoyer » laisserait
                  croire que rien n'est parti, et on cliquerait deux fois. */}
              {avecApercuBilan && (
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={envoyerLeBilan}
                  disabled={envoiBilan === 'encours' || envoiBilan === 'envoye'}
                  title="Envoie le bilan de la semaine au parent, immédiatement"
                >
                  {envoiBilan === 'encours' ? 'Envoi…'
                    : envoiBilan === 'envoye' ? 'Bilan envoyé ✓'
                      : envoiBilan === 'rien' ? 'Rien à envoyer'
                        : envoiBilan === 'echec' ? "L'envoi a échoué"
                          : 'Envoyer le bilan au parent'}
                </button>
              )}
              {/* LE MÊME BOUTON EN BAS, À CÔTÉ DE « RETOUR » (Camara, le
                  17/10/2026) : qui a lu la fiche jusqu'au bout l'a sous la main. */}
              {chargerBilan && (
                <button type="button" className="bilan-hebdo__bouton bilan-hebdo__bouton--compact" onClick={() => setBilanOuvert(true)}>
                  <span aria-hidden="true">✦</span> Voir le bilan hebdomadaire
                </button>
              )}
              <button type="button" className="btn btn--compact" onClick={onFermer}>
                {enPage ? 'Retour' : 'Fermer'}
              </button>
            </div>
          </>
        )}
      </div>
    </Cadre>
  );
}
