import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useConsentement } from '../lib/storage/consentement';
import { chargerClarity, clarityConfigure, refuserClarity } from '../lib/analytics/clarity';
import {
  chargerPixel, endormirPixel, pixelConfigure, refuserPixel, reveillerPixel, signalerPage,
} from '../lib/analytics/metaPixel';
import { prefixePrive } from '../lib/seo/pages';

/**
 * LE BANDEAU DE CONSENTEMENT.
 *
 * Camara, le 23/09/2026 : « va falloir mettre la petite fenêtre pour les
 * cookies ». Le 01/12/2026, le pixel Meta s'y ajoute : DEUX FINALITÉS, la
 * mesure d'audience (Clarity) et la publicité (Meta), chacune avec sa réponse.
 *
 * UN BANDEAU EN BAS, PAS UNE FENÊTRE QUI BARRE LA PAGE : le visiteur vient
 * LIRE ; il lit d'abord, il répond quand il veut.
 *
 * « TOUT REFUSER » ET « TOUT ACCEPTER » DU MÊME POIDS, CÔTE À CÔTE, le refus
 * en premier au clavier : refuser doit être aussi simple qu'accepter (CNIL).
 * « Choisir » ouvre les deux cases, décochées : pour dire oui à l'un et non à
 * l'autre.
 *
 * PAS DE CROIX DE FERMETURE : fermer sans répondre laisserait la question en
 * suspens. On revient sur son choix par « Cookies », dans le pied de page.
 *
 * IL NE SORT QUE SUR LE SITE PUBLIC, comme Clarity et le pixel eux-mêmes : dans
 * l'espace connecté il n'y a rien à mesurer, donc rien à demander — et le
 * pixel, s'il avait été chargé dehors, y est mis en sommeil.
 *
 * LE TEXTE RESTE GÉNÉRAL, ET C'EST VOULU — Camara, le 23/09/2026 : « ça fait
 * peur là ». Se défendre d'un soupçon, c'est l'installer. Le détail est dans
 * la page de confidentialité.
 */
export default function BandeauCookies() {
  const { pathname } = useLocation();
  const { choix, accepterTout, refuserTout, enregistrer } = useConsentement();
  const [ouvert, setOuvert] = useState(false);
  const [mesure, setMesure] = useState(false);
  const [publicite, setPublicite] = useState(false);

  const dansLEspacePrive = Boolean(prefixePrive(pathname));

  // LE CHARGEMENT SUIT LE CHOIX, ET NON LE CLIC : il s'applique aussi au
  // visiteur qui revient avec un « oui » déjà enregistré. Le pixel envoie une
  // page vue à chaque page PUBLIQUE (le site est une seule page technique) ;
  // dans l'espace connecté, il dort.
  useEffect(() => {
    if (dansLEspacePrive) {
      endormirPixel();
      return;
    }

    if (choix?.mesure) chargerClarity();

    if (choix?.publicite) {
      if (!chargerPixel()) reveillerPixel();
      signalerPage();
    }
  }, [choix, dansLEspacePrive, pathname]);

  // EN DÉVELOPPEMENT, ON LE VOIT — et rien ne part quand même : sans
  // identifiant (`.env.development` n'en a pas), ni Clarity ni le pixel ne se
  // chargent. On juge la question sans que rien ne démarre.
  const enDeveloppement = process.env.NODE_ENV === 'development';
  const quelqueChoseADemander = clarityConfigure() || pixelConfigure() || enDeveloppement;

  // Rien à demander, question déjà tranchée, ou espace connecté.
  if (!quelqueChoseADemander || choix || dansLEspacePrive) return null;

  const toutRefuser = () => {
    refuserClarity();
    refuserPixel();
    refuserTout();
  };

  const enregistrerMesChoix = () => {
    if (!mesure) refuserClarity();
    if (!publicite) refuserPixel();
    enregistrer({ mesure, publicite });
  };

  return (
    <div className="cookies" role="region" aria-label="Cookies et confidentialité">
      <div className="cookies__texte">
        <strong className="cookies__titre">Nous améliorons le site avec vous</strong>
        <p>
          Des cookies de mesure nous aident à rendre la navigation plus simple,
          et des cookies publicitaires (Meta) à savoir quelles publicités vous
          ont fait connaître Mimia. Vous pouvez refuser&nbsp;: le site marche
          exactement pareil.{' '}
          <Link to="/confidentialite" className="cookies__lien">En savoir plus</Link>
        </p>
      </div>

      {ouvert && (
        <fieldset className="cookies__choix">
          <legend className="cookies__choix-titre">Vos choix</legend>
          <label className="cookies__case">
            <input type="checkbox" checked={mesure} onChange={(e) => setMesure(e.target.checked)} />
            <span>
              <strong>Mesure d’audience</strong>
              <small>Microsoft Clarity : comment le site est parcouru, pour l’améliorer.</small>
            </span>
          </label>
          <label className="cookies__case">
            <input type="checkbox" checked={publicite} onChange={(e) => setPublicite(e.target.checked)} />
            <span>
              <strong>Publicité</strong>
              <small>Meta (Facebook, Instagram) : savoir quelles publicités fonctionnent.</small>
            </span>
          </label>
        </fieldset>
      )}

      {/* Les deux boutons ont la même forme et la même taille : c'est ce qui
          rend le refus aussi accessible que l'accord. Le refus en premier
          dans le DOM, donc atteint en premier au clavier. */}
      <div className="cookies__actions">
        <button type="button" className="btn-ghost cookies__bouton" onClick={toutRefuser}>
          Tout refuser
        </button>
        {ouvert ? (
          <button type="button" className="btn btn--principal cookies__bouton" onClick={enregistrerMesChoix}>
            Enregistrer mes choix
          </button>
        ) : (
          <button type="button" className="btn btn--principal cookies__bouton" onClick={accepterTout}>
            Tout accepter
          </button>
        )}
      </div>

      {!ouvert && (
        <button type="button" className="cookies__personnaliser" onClick={() => setOuvert(true)}>
          Choisir
        </button>
      )}
    </div>
  );
}
