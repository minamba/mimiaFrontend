import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getMonQuota } from '../lib/api/abonnementApi';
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
 */
/** Essai en cours avec du temps : le seul cas où le bandeau change (reco 4). */
export const estEssaiActif = (etat) =>
  etat?.estEssai === true && !etat.enPause && etat.minutesRestantes > 0;

export default function ResteForfait({ onEtat }) {
  const [etat, setEtat] = useState(null);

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

  if (!etat || typeof etat.minutesRestantes !== 'number') return null;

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
    return (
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
          Lancer le 1er cours
          <span aria-hidden="true"> →</span>
        </Link>

        <p className="reste-forfait__rassure">
          Vous choisirez une formule seulement si vous continuez.
        </p>
      </div>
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
