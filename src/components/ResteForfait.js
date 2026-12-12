import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getMonQuota, getSuiviEssai, enregistrerHeurePremierCours } from '../lib/api/abonnementApi';
import { creneauxPremierCours } from '../lib/creneauxPremierCours';
import { heures, destinationPremierCours } from './Quota';

/**
 * LE TEMPS QUI RESTE, SUR LA PAGE « MES ENFANTS » — Camara, le 01/11/2026 :
 * « je voudrais que tu affiches le temps qui reste sur le forfait du parent
 * pour que ce soit visible directement, avec un lien qui emmène sur l'onglet
 * Mon forfait ».
 *
 * C'est la première page qu'un parent voit après connexion. Le chiffre était
 * deux clics plus loin, dans « Mon compte » : un parent ne le regardait
 * qu'une fois ses enfants bloqués.
 *
 * UN RÉSUMÉ, PAS LE FORFAIT. Les achats, la pause et la résiliation restent
 * dans l'onglet ; ici une ligne et un lien. Le même calcul que l'onglet
 * (même route), donc jamais deux chiffres différents à l'écran.
 *
 * RIEN QUAND IL N'Y A RIEN À DIRE : pas d'abonnement (204), une erreur, ou un
 * compte qui n'y a pas droit. Un bandeau d'erreur sur la page d'accueil du
 * parent pour une information secondaire ferait plus de mal que son absence.
 *
 * LE BANDEAU D'ESSAI REFAIT (plan de Slimane, oui de Min's 6820, 12/12/2026) :
 * a) après un 1er cours, « Continuer son essai » et la carte de ce qui a été travaillé (rapport de séance) ;
 * b) avant le 1er cours, « Préparer son contrôle » ;  c) le choix de l'heure du 1er cours ;
 * d) essai épuisé : la carte « Essai terminé » et « Choisir sa formule ».
 * Les données du rapport viennent de `/abonnements/essai/suivi` (contrat avec Mins) ; sans elles, rien ne casse :
 * pas de carte de rapport, le reste s'affiche.
 */
export const ESSAI_MINUTES = 30;

/** Essai en cours avec du temps : le seul cas où le bandeau change (reco 4). */
export const estEssaiActif = (etat) =>
  etat?.estEssai === true && !etat.enPause && etat.minutesRestantes > 0;

/** Essai épuisé (0 minute), hors pause : la carte « Essai terminé » (point d). */
export const estEssaiTermine = (etat) =>
  etat?.estEssai === true && !etat.enPause && etat.minutesRestantes === 0;

const CLE_HEURE = 'mimia.essai.heurePremierCours';

const lireHeureLocale = () => {
  try { return localStorage.getItem(CLE_HEURE); } catch { return null; }
};

/** Un cours a-t-il déjà eu lieu ? Le serveur le dit (`nombreCours`), sinon l'activité des enfants ou le temps consommé. */
export const aDejaEuUnCours = (etat, suivi, eleves) =>
  (suivi?.enfants ?? []).some((e) => (e.nombreCours ?? 0) > 0 || e.dateDernierCours)
  || (eleves ?? []).some((e) => e.derniereActivite)
  || (typeof etat?.minutesRestantes === 'number' && etat.minutesRestantes < ESSAI_MINUTES)
  || (etat?.partConsommee ?? 0) > 0;

const aUnRapport = (e) => Boolean(e?.travaille || e?.a_revoir);

function LignesRapport({ enfant }) {
  return (
    <ul className="essai-carte__rapport">
      {enfant.travaille && <li><strong>Travaillé :</strong> {enfant.travaille}</li>}
      {enfant.a_revoir && <li><strong>À revoir :</strong> {enfant.a_revoir}</li>}
    </ul>
  );
}

/** a) La carte du 1er cours : seulement avec un rapport de séance. */
function CarteCours({ enfant, minutesRestantes }) {
  const utilisees = Math.max(0, ESSAI_MINUTES - minutesRestantes);
  const titre = (enfant.nombreCours ?? 1) > 1 ? `Le dernier cours de ${enfant.prenom}` : `Le 1er cours de ${enfant.prenom}`;

  return (
    <div className="essai-carte essai-carte--cours">
      <h2 className="essai-carte__titre">{titre} : ce qui a été travaillé</h2>
      <LignesRapport enfant={enfant} />
      <div
        className="essai-carte__jauge"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={ESSAI_MINUTES}
        aria-valuenow={utilisees}
        aria-label="Minutes d’essai utilisées"
      >
        <span style={{ width: `${(utilisees / ESSAI_MINUTES) * 100}%` }} />
      </div>
      <p className="essai-carte__texte">
        <strong>{utilisees} min utilisées sur {ESSAI_MINUTES} : il reste {heures(minutesRestantes)} offertes.</strong>
        {' '}Le bon moment pour le cours suivant : avant le prochain contrôle.
      </p>
      <Link to={`/eleves/${enfant.eleveId}/matieres`} className="btn btn--principal essai-carte__bouton">
        Continuer avec son professeur <span aria-hidden="true">→</span>
      </Link>
    </div>
  );
}

/** b) « Préparer son contrôle » : ouvre l'ajout d'un contrôle de l'enfant, puis la séance en mode contrôle. */
function CarteControle({ enfants }) {
  return (
    <div className="essai-carte essai-carte--controle">
      <p className="essai-carte__texte">
        <strong>Un contrôle arrive ?</strong> Son 1er cours peut servir à le préparer : il dit la date et le
        chapitre, son professeur s’organise.
      </p>
      <div className="essai-carte__boutons">
        {enfants.map((e) => (
          <Link
            key={e.id}
            to={`/eleves/${e.id}/controles?ajouter=1`}
            className="btn btn--principal essai-carte__bouton"
          >
            {enfants.length > 1 ? `Préparer le contrôle de ${e.prenom}` : 'Préparer son contrôle'}
            <span aria-hidden="true"> →</span>
          </Link>
        ))}
      </div>
    </div>
  );
}

/** c) L'heure du 1er cours : 4 créneaux au plus, calculés à l'ouverture de la page. */
function CarteCreneaux({ enfants, heureChoisie, onChoisir }) {
  const [creneaux] = useState(() => creneauxPremierCours(new Date()));
  const titre = enfants.length === 1
    ? `${enfants[0].prenom} n’est pas là maintenant ?`
    : 'Vos enfants ne sont pas là maintenant ?';

  return (
    <div className="essai-carte essai-carte--creneaux">
      <h2 className="essai-carte__titre">{titre}</h2>
      <p className="essai-carte__texte">
        Choisissez l’heure de son 1er cours : nous vous enverrons un rappel à ce moment-là, avec le lien direct.
      </p>
      <div className="essai-creneaux" role="group" aria-label="Heure du 1er cours">
        {creneaux.map((c) => {
          const iso = c.date.toISOString();
          const choisi = heureChoisie === iso;
          return (
            <button
              key={iso}
              type="button"
              className={`essai-creneau${choisi ? ' essai-creneau--choisi' : ''}`}
              aria-pressed={choisi}
              onClick={() => onChoisir(iso)}
            >
              {c.libelle}
            </button>
          );
        })}
      </div>
      <p className="essai-carte__note">Un seul rappel, à l’heure choisie. Vous pouvez le changer à tout moment.</p>
    </div>
  );
}

/** d) Essai épuisé : ce qui a été travaillé, puis un seul bouton. */
function CarteFinEssai({ suivi, eleves }) {
  const avecRapport = (suivi?.enfants ?? [])
    .filter(aUnRapport)
    .sort((x, y) => new Date(y.dateDernierCours ?? 0) - new Date(x.dateDernierCours ?? 0));
  const dernier = avecRapport[0] ?? null;
  const prenomUnique = (eleves ?? []).length === 1 ? eleves[0].prenom : null;

  return (
    <div className="essai-carte essai-carte--fin">
      <h2 className="essai-carte__titre">
        {prenomUnique
          ? `Essai terminé : ${prenomUnique} a utilisé ses ${ESSAI_MINUTES} minutes offertes`
          : `Essai terminé : les ${ESSAI_MINUTES} minutes offertes sont utilisées`}
      </h2>
      {dernier && <LignesRapport enfant={dernier} />}
      <p className="essai-carte__texte">
        Pour continuer avec ses professeurs, choisissez la formule qui correspond à votre famille.
      </p>
      <Link to="/tarifs" className="btn btn--principal essai-carte__bouton">
        Choisir sa formule <span aria-hidden="true">→</span>
      </Link>
      {/* ESSAI10 : réglage serveur ÉTEINT par défaut, allumé seulement après le oui de Min's (action 2). */}
      {suivi?.afficherEssai10 === true && (
        <p className="essai-carte__remise">
          <strong>−10 % sur le 1er mois</strong> avec le code ESSAI10
        </p>
      )}
    </div>
  );
}

export default function ResteForfait({ onEtat, eleves = null }) {
  const [etat, setEtat] = useState(null);
  const [suivi, setSuivi] = useState(null);
  const [heureChoisie, setHeureChoisie] = useState(lireHeureLocale);

  // La page « Vos enfants » a besoin de savoir si le parent est en essai
  // (reco 4 : encart de formule masqué). Une seule lecture de la route.
  useEffect(() => {
    if (etat && onEtat) onEtat(etat);
  }, [etat, onEtat]);

  useEffect(() => {
    let actif = true;

    // Dans une promesse dès le départ : une exception levée par l'appel
    // lui-même finit dans le `catch`, au lieu de casser la page entière.
    Promise.resolve()
      .then(() => getMonQuota())
      .then(({ data, status }) => {
        if (actif && status !== 204) setEtat(data);
      })
      .catch(() => {
        // Voir plus haut : en cas d'échec, on n'affiche rien.
      });

    return () => { actif = false; };
  }, []);

  // Le suivi n'est lu que pendant l'essai. Un échec (route absente, 204) = pas de carte de rapport.
  const enEssai = etat?.estEssai === true;
  useEffect(() => {
    if (!enEssai) return undefined;
    let actif = true;
    Promise.resolve()
      .then(() => getSuiviEssai())
      .then(({ data, status }) => {
        if (!actif || status === 204 || !data) return;
        setSuivi(data);
        if (data.heurePremierCours) setHeureChoisie(new Date(data.heurePremierCours).toISOString());
      })
      .catch(() => {});
    return () => { actif = false; };
  }, [enEssai]);

  const choisirHeure = (iso) => {
    setHeureChoisie(iso);
    try { localStorage.setItem(CLE_HEURE, iso); } catch { /* navigation privée : tant pis */ }
    Promise.resolve().then(() => enregistrerHeurePremierCours(iso)).catch(() => {});
  };

  if (!etat || typeof etat.minutesRestantes !== 'number') return null;

  // d) ESSAI TERMINÉ : la carte remplace « Essai 0 h : plus d'heures / Voir mon forfait ».
  if (estEssaiTermine(etat)) {
    return <CarteFinEssai suivi={suivi} eleves={eleves} />;
  }

  // Les mêmes trois états que l'onglet du forfait : l'ambre prévient avant la
  // panne, sous 20 % du pot.
  const niveau = etat.minutesRestantes === 0
    ? 'vide'
    : etat.partConsommee >= 0.8
      ? 'bas'
      : 'normal';

  /**
   * L'ESSAI QUI A ENCORE DU TEMPS (reco 4, Min's 07/12/2026) : le bandeau
   * parle d'essai gratuit et mène au 1er cours, pas au forfait. Même règle que
   * la carte « Mon forfait » (`estEssai`, reco 3) et même destination
   * (`destinationPremierCours`). Essai épuisé, abonné ou pause : inchangé.
   */
  if (estEssaiActif(etat)) {
    const dejaUnCours = aDejaEuUnCours(etat, suivi, eleves);
    const enfantsConnus = (eleves ?? []).filter((e) => e?.id);
    const cartesCours = dejaUnCours ? (suivi?.enfants ?? []).filter(aUnRapport) : [];

    return (
      <>
        <div className="reste-forfait reste-forfait--normal reste-forfait--essai">
          <span className="reste-forfait__offre reste-forfait__offre--essai">
            <span className="reste-forfait__essai-titre">
              <strong>Essai gratuit</strong>
              <small>30 min offertes · sans engagement</small>
            </span>
          </span>

          <span className="reste-forfait__temps">
            <strong>{heures(etat.minutesRestantes)}</strong>
            {' restantes'}
          </span>

          <Link
            to={destinationPremierCours(etat.enfants)}
            className="reste-forfait__lien reste-forfait__lien--cours"
          >
            {dejaUnCours ? 'Continuer son essai' : 'Lancer le 1er cours'}
            <span aria-hidden="true"> →</span>
          </Link>

          <p className="reste-forfait__rassure">
            Vous choisirez une formule seulement si vous continuez.
          </p>
        </div>

        {cartesCours.map((e) => (
          <CarteCours key={e.eleveId} enfant={e} minutesRestantes={etat.minutesRestantes} />
        ))}

        {!dejaUnCours && enfantsConnus.length > 0 && (
          <>
            <CarteControle enfants={enfantsConnus} />
            <CarteCreneaux enfants={enfantsConnus} heureChoisie={heureChoisie} onChoisir={choisirHeure} />
          </>
        )}
      </>
    );
  }

  return (
    <Link
      to="/profil?onglet=forfait"
      className={`reste-forfait reste-forfait--${niveau}`}
    >
      <span className="reste-forfait__offre">
        {etat.offreLibelle || 'Votre forfait'}
        {etat.enPause && <small> · en pause</small>}
      </span>

      <span className="reste-forfait__temps">
        <strong>{heures(etat.minutesRestantes)}</strong>
        {etat.minutesRestantes === 0 ? ' : plus d’heures' : ' restantes'}
      </span>

      <span className="reste-forfait__lien">
        Voir mon forfait
        <span aria-hidden="true"> →</span>
      </span>
    </Link>
  );
}
