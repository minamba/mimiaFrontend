import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import BarrePreparation from './BarrePreparation';
import PastillePret, { STATUTS_PRET } from './PastillePret';
import './examensBlancs.css';
import BlocDate, { BlocDateControle } from './BlocDate';
import {
  dernierJour, etendueCourte, etendueExamen, heureDeLaMatiere, isoDuJour, jourDeLaMatiere, joursAvantLe, majuscule,
  premierJour, prochainJour, surPlusieursJours,
} from '../lib/datesExamenBlanc';


/**
 * LES PASTILLES D'UNE CARTE D'EXAMEN BLANC : UNE PAR MATIÈRE (signalement #73 ; décision de Min's, 24/11/2026).
 * La carte prenait le statut de la PREMIÈRE matière qui en avait un : « Bientôt prêt » (Maths) alors que Français
 * était « Pas encore prêt », sans dire de quelle matière il s'agissait.
 *
 * Désormais chaque matière a SA pastille, précédée de son nom (« Mathématiques · Bientôt prêt », « Français · Pas
 * encore prêt »), dans l'ordre de l'examen : la carte redit ligne à ligne ce que dit la page de l'examen blanc.
 * Rien n'est recalculé ni résumé : chaque statut reste celui du serveur, et chaque infobulle l'observation du
 * professeur de SA matière (plus de question d'ex æquo).
 *
 * Rend une liste `{ cle, matiere, preparation }` (vide = pas de pastille) :
 * - une matière sans statut connu (absent, null, inconnu) n'a pas de ligne, comme `PastillePret` qui ne rend rien
 *   plutôt qu'une pastille fausse ;
 * - examen à une seule matière : sa pastille SANS nom (le titre de la carte le dit déjà), comme l'ancien badge,
 *   qui prenait celui de `seule` ;
 * - matière sans libellé (absent, vide ou blanc) : sa pastille sans nom, jamais « undefined » ni un nom vide.
 */
export function etatsDeLaCarte(matieresDeLExamen) {
  const toutes = matieresDeLExamen ?? [];
  const nommer = toutes.length > 1;
  return toutes
    .map((m, rang) => ({ m, rang }))
    .filter(({ m }) => Object.prototype.hasOwnProperty.call(STATUTS_PRET, m.preparation?.pretStatut ?? ''))
    .map(({ m, rang }) => ({
      cle: m.id ?? m.matiereId ?? `rang-${rang}`,
      matiere: nommer ? (m.matiereLibelle ?? '').trim() : '',
      preparation: m.preparation,
    }));
}

/**
 * LA CARTE D'UN EXAMEN BLANC, PARMI LES CONTRÔLES — Camara, le 23/11/2026 : une seule carte « Brevet blanc » par
 * date, ses matières, son pourcentage global ; en cliquant, la page de l'examen blanc (comme la préparation au
 * brevet). Habillage à part (étiquette dorée) : on la distingue d'un coup d'œil d'un simple contrôle.
 *
 * Le pourcentage reste à zéro tant que le programme n'est pas validé avec les professeurs (étape 3).
 */
export default function ExamenBlancCarte({ examen, eleveId, illustre = false, onPreparer = null, passe = false }) {
  // UNE DATE PAR MATIÈRE (28/11/2026) : le compte à rebours vise la prochaine épreuve à passer ; le calendrier dit
  // l'étendue quand l'examen blanc tient sur plusieurs jours.
  const premier = premierJour(examen);
  const plusieursJours = surPlusieursJours(examen);
  const jours = joursAvantLe(prochainJour(examen) ?? premier);
  const heure = plusieursJours ? null : heureDeLaMatiere(examen, examen.matieres?.[0]) ?? examen.heureExamen;
  const nommees = (examen.matieres ?? []).filter((m) => m.matiereLibelle);
  // LA MATIÈRE DU JOUR — Camara, le 28/11/2026 : « un petit indicateur quand il y a plusieurs matières, pour qu'on
  // voie quand la matière à passer est aujourd'hui ». Son nom change de couleur et luit, dans le titre et dans les
  // pastilles. Une seule matière : le bloc de date dit déjà « Aujourd'hui ».
  const aujourdhui = isoDuJour(new Date());
  const duJour = new Set((examen.matieres ?? []).length > 1
    ? (examen.matieres ?? []).filter((m) => jourDeLaMatiere(examen, m) === aujourdhui).map((m) => m.id ?? m.matiereId)
    : []);
  const lien = `/eleves/${eleveId}/examens-blancs/${examen.id}`;

  // « COMMENCER / CONTINUER LA PRÉPARATION » (Camara, le 23/11/2026), comme la carte d'un contrôle. Une seule matière :
  // la séance s'ouvre sur elle (son contrôle caché). Plusieurs : la page de l'examen blanc, où chacune a son bouton.
  const avecControle = (examen.matieres ?? []).filter((m) => m.controleId);
  const seule = avecControle.length === 1 && (examen.matieres ?? []).length === 1 ? avecControle[0] : null;
  const commence = (examen.matieres ?? []).some((m) => m.preparation?.commence);
  // PASSÉ : « Faire le point », comme un contrôle passé (la séance de bilan, sur le contrôle caché de la matière).
  const libelleAction = passe
    ? 'Faire le point'
    : commence ? 'Continuer la préparation' : 'Commencer la préparation';

  // LES BADGES D'ÉTAT, un par matière : voir `etatsDeLaCarte` (signalement #73, décision de Min's du 24/11/2026).
  const etats = etatsDeLaCarte(examen.matieres);

  return (
    <li className={`controle-carte eb-carte${illustre ? ' eb-carte--illustree' : ''}`}>
      <div className="eb-carte__tete">
        <span className="eb-carte__icone" aria-hidden="true">🎓</span>
        <div className="eb-carte__ident">
          <span className="eb-carte__etiquette">{examen.libelle}</span>
          <Link to={lien} className="controle-carte__titre eb-carte__titre">
            {nommees.length > 0 ? nommees.map((m, rang) => (
              <Fragment key={m.id ?? m.matiereId ?? rang}>
                {rang > 0 && ' · '}
                {duJour.has(m.id ?? m.matiereId) ? (
                  <span className="matiere-du-jour">
                    {m.matiereLibelle}
                    <span className="lecteur-seul"> (aujourd’hui)</span>
                  </span>
                ) : m.matiereLibelle}
              </Fragment>
            )) : 'Ajoute tes matières'}
          </Link>
          {passe && (
            <p className="controle-carte__quand">
              <span className="controle-carte__jour">{majuscule(etendueExamen(examen))}</span>
              {heure && ` · ${heure.slice(0, 5)}`}
            </p>
          )}
        </div>
      </div>

      {/* LE BLOC DE DATE DES ÉPREUVES (Camara, 25/11/2026), comme les contrôles. */}
      {!passe && (plusieursJours ? (
        <BlocDate
          date={premier}
          dateFin={dernierJour(examen)}
          titre={etendueCourte(examen)}
          jours={Math.max(0, jours)}
        />
      ) : (
        <BlocDateControle date={premier} heure={heure} jours={jours} />
      ))}

      {/* « On ne sait pas encore ce qu'il y a dessus » serait faux ici : ses documents sont là, rangés. La note qui
          suit dit ce qui manque (le programme à valider). */}
      <div className="eb-carte__preparation">
        <BarrePreparation pourcent={examen.pourcent ?? 0} perimetreConnu compact />
      </div>

      {(examen.matieres ?? []).some((m) => !m.programmeValide) && (
        <p className="eb-carte__note">Programme à valider avec tes professeurs.</p>
      )}

      {/* EN BAS DE LA CARTE, COMME LES AUTRES (Camara, le 23/11/2026) : le badge d'état, puis le bouton. */}
      <div className="eb-carte__bas">
      {/* « Prêt pour l'épreuve » (décision de Min's, 24/11/2026) : un examen blanc se passe en épreuves, comme le
          brevet ; « Prêt pour le contrôle » serait le mauvais mot. Les trois autres statuts sont inchangés. */}
      {etats.length > 0 && (
        <ul className="eb-carte__etats" aria-label="Où tu en es, matière par matière">
          {etats.map(({ cle, matiere, preparation }) => (
            <li key={cle} className="eb-carte__etat">
              {/* L'espace sépare le nom du mot pour un lecteur d'écran (« Français Pas encore prêt ») ; dans la
                  ligne flex, une espace seule ne s'affiche pas. */}
              {matiere && (
                <>
                  <span className={`eb-carte__etat-matiere${duJour.has(cle) ? ' matiere-du-jour' : ''}`}>{matiere}</span>
                  {' '}
                </>
              )}
              <PastillePret statut={preparation.pretStatut} titre={preparation.pretObservation} cible="epreuve" />
            </li>
          ))}
        </ul>
      )}
      {seule && onPreparer ? (
        <button
          type="button"
          className="btn btn--compact controle-carte__action eb-carte__action"
          onClick={() => onPreparer({ id: seule.controleId, matiereId: seule.matiereId })}
        >
          {libelleAction}
        </button>
      ) : (
        <Link to={lien} className="btn btn--compact controle-carte__action eb-carte__action">
          {libelleAction}
        </Link>
      )}
      </div>
    </li>
  );
}
