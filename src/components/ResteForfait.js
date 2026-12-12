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
/**
 * LE TOTAL OFFERT N'EST PAS FIXE (contrôle Ismail F3, 12/12/2026) : 30 min de base, mais des essais ont 90 min
 * (recharge offerte, AVIS_CADEAU). Total = minutes utilisées + minutes restantes du foyer, lues au serveur
 * (`/essai/suivi`), sinon `minutesAllouees` de `/mon-quota` (même calcul serveur). Inconnu = null : aucun chiffre affiché.
 */
export const totalEssai = (etat, suivi) => {
  const e = (suivi?.enfants ?? []).find((x) => typeof x?.minutesUtilisees === 'number' && typeof x?.minutesRestantes === 'number');
  if (e && e.minutesUtilisees + e.minutesRestantes > 0) return e.minutesUtilisees + e.minutesRestantes;
  if (typeof etat?.minutesAllouees === 'number' && etat.minutesAllouees > 0) return etat.minutesAllouees;
  if (typeof etat?.minutesConsommees === 'number' && typeof etat?.minutesRestantes === 'number'
    && etat.minutesConsommees + etat.minutesRestantes > 0) return etat.minutesConsommees + etat.minutesRestantes;
  return null;
};

/** Ismail F6 : en prod, une route inconnue répond 200 avec la page HTML. Tout ce qui n'est pas un objet JSON = route absente. */
export const estObjetJson = (data) => data !== null && typeof data === 'object' && !Array.isArray(data);

/** Ismail F7 : une heure déjà passée (ou illisible) n'est jamais présélectionnée. */
export const heureFuture = (valeur, maintenant = new Date()) => {
  if (!valeur) return null;
  const d = new Date(valeur);
  return Number.isNaN(d.getTime()) || d <= maintenant ? null : d.toISOString();
};

/** Essai en cours avec du temps : le seul cas où le bandeau change (reco 4). */
export const estEssaiActif = (etat) =>
  etat?.estEssai === true && !etat.enPause && etat.minutesRestantes > 0;

/** Essai épuisé (0 minute), hors pause : la carte « Essai terminé » (point d). */
export const estEssaiTermine = (etat) =>
  etat?.estEssai === true && !etat.enPause && etat.minutesRestantes === 0;

const CLE_HEURE = 'mimia.essai.heurePremierCours';

const lireHeureLocale = () => {
  try { return heureFuture(localStorage.getItem(CLE_HEURE)); } catch { return null; }
};

/** Un cours a-t-il déjà eu lieu ? Le serveur le dit (`nombreCours`), sinon l'activité des enfants ou le temps consommé. */
export const aDejaEuUnCours = (etat, suivi, eleves) => {
  const total = totalEssai(etat, suivi);
  return (suivi?.enfants ?? []).some((e) => (e.nombreCours ?? 0) > 0 || e.dateDernierCours)
    || (eleves ?? []).some((e) => e.derniereActivite)
    || (total !== null && typeof etat?.minutesRestantes === 'number' && etat.minutesRestantes < total)
    || (etat?.partConsommee ?? 0) > 0;
};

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
function CarteCours({ enfant, minutesRestantes, total }) {
  const utilisees = total !== null ? Math.max(0, total - minutesRestantes) : null;
  const titre = (enfant.nombreCours ?? 1) > 1 ? `Le dernier cours de ${enfant.prenom}` : `Le 1er cours de ${enfant.prenom}`;

  return (
    <div className="essai-carte essai-carte--cours">
      <h2 className="essai-carte__titre">{titre}{'\u00A0'}: ce qui a été travaillé</h2>
      <LignesRapport enfant={enfant} />
      {utilisees !== null && (
        <div
          className="essai-carte__jauge"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={utilisees}
          aria-label="Minutes d’essai utilisées"
        >
          <span style={{ width: `${Math.min(100, (utilisees / total) * 100)}%` }} />
        </div>
      )}
      <p className="essai-carte__texte">
        <strong>
          {utilisees !== null && `${utilisees} min utilisées sur ${total}\u00A0: `}
          {utilisees !== null ? 'il' : 'Il'} reste {heures(minutesRestantes)} offertes.
        </strong>
        {' '}Le bon moment pour le cours suivant{'\u00A0'}: avant le prochain contrôle.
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
        <strong>Un contrôle arrive{'\u00A0'}?</strong>{' '}
        {enfants.length > 1
          ? 'Leur 1er cours peut servir à le préparer\u00A0: chacun dit la date et le chapitre, son professeur s’organise.'
          : 'Son 1er cours peut servir à le préparer\u00A0: il dit la date et le chapitre, son professeur s’organise.'}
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
    ? `${enfants[0].prenom} n’est pas là maintenant\u00A0?`
    : 'Vos enfants ne sont pas là maintenant\u00A0?';

  return (
    <div className="essai-carte essai-carte--creneaux">
      <h2 className="essai-carte__titre">{titre}</h2>
      <p className="essai-carte__texte">
        Choisissez l’heure de {enfants.length > 1 ? 'leur' : 'son'} 1er cours{'\u00A0'}: nous vous enverrons un rappel
        à ce moment-là, avec le lien direct.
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
function CarteFinEssai({ suivi, eleves, total }) {
  const avecRapport = (suivi?.enfants ?? [])
    .filter(aUnRapport)
    .sort((x, y) => new Date(y.dateDernierCours ?? 0) - new Date(x.dateDernierCours ?? 0));
  const dernier = avecRapport[0] ?? null;
  const prenomUnique = (eleves ?? []).length === 1 ? eleves[0].prenom : null;

  return (
    <div className="essai-carte essai-carte--fin">
      <h2 className="essai-carte__titre">
        {/* Ismail F3 : le vrai total (jamais 30 en dur) ; plusieurs enfants = le pot du foyer. */}
        {`Essai terminé\u00A0: ${prenomUnique ? `${prenomUnique} a utilisé ses` : 'vos enfants ont utilisé les'}`
          + `${total !== null ? ` ${total}` : ''} minutes offertes`}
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
        if (!actif || status === 204 || !estObjetJson(data)) return;
        setSuivi(data);
        const heure = heureFuture(data.heurePremierCours);
        if (heure) setHeureChoisie(heure);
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
    return <CarteFinEssai suivi={suivi} eleves={eleves} total={totalEssai(etat, suivi)} />;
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
    const total = totalEssai(etat, suivi);
    // Ismail F2 : le bloc promet un rappel ; il n'apparaît que si le serveur dit que le rappel part (champ absent = masqué).
    const rappelActif = suivi?.rappelActif === true;

    return (
      <>
        <div className="reste-forfait reste-forfait--normal reste-forfait--essai">
          <span className="reste-forfait__offre reste-forfait__offre--essai">
            <span className="reste-forfait__essai-titre">
              <strong>Essai gratuit</strong>
              <small>{total !== null ? `${heures(total)} offertes` : 'Offert'} · sans engagement</small>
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
          <CarteCours key={e.eleveId} enfant={e} minutesRestantes={etat.minutesRestantes} total={total} />
        ))}

        {!dejaUnCours && enfantsConnus.length > 0 && (
          <>
            <CarteControle enfants={enfantsConnus} />
            {rappelActif && (
              <CarteCreneaux enfants={enfantsConnus} heureChoisie={heureChoisie} onChoisir={choisirHeure} />
            )}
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
