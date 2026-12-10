import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useConsentement } from '../lib/storage/consentement';
import { chargerClarity, clarityConfigure, refuserClarity } from '../lib/analytics/clarity';
import {
  chargerPixel, endormirPixel, pixelConfigure, refuserPixel, reveillerPixel, signalerPage,
} from '../lib/analytics/metaPixel';
import { prefixePrive } from '../lib/seo/pages';
import { enVueParent } from '../lib/storage/vueParent';

/**
 * LE BANDEAU DE CONSENTEMENT.
 *
 * Camara, le 23/09/2026 : « va falloir mettre la petite fenêtre pour les
 * cookies ». Le 01/12/2026, le pixel Meta s'y ajoute : DEUX FINALITÉS, la
 * mesure d'audience (Clarity) et la publicité (Meta), chacune avec sa réponse.
 *
 * UNE FENÊTRE CENTRÉE SUR FOND VOILÉ (Min's, 05/12/2026, maquette validée) :
 * l'ancien bandeau du bas cachait « Commencer gratuitement » sur téléphone.
 * Le visiteur répond d'abord — refuser ou accepter, au même prix — puis le
 * site est entier. Sur /confidentialite seulement, la carte reste dans le
 * coin sans voile, pour qu'on puisse lire ce qu'« En savoir plus » promet.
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

  // « VOIR COMME LE PARENT » (Min's, 11/12/2026) : un admin qui regarde le compte d'un parent n'a rien à consentir
  // ici, et rien ne doit se charger — la vue admin est traitée comme l'espace connecté, quelle que soit la page.
  const dansLEspacePrive = Boolean(prefixePrive(pathname)) || enVueParent();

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

  const fenetre = useRef(null);
  const aRepondre = quelqueChoseADemander && !choix && !dansLEspacePrive;

  // SUR LA PAGE DE CONFIDENTIALITÉ, PAS DE VOILE : « En savoir plus » y mène,
  // et la fenêtre centrée cacherait justement ce qu'on vient y lire. La
  // question reste posée, en carte dans le coin, comme avant.
  const centree = aRepondre && pathname !== '/confidentialite';

  // LE FOCUS ENTRE DANS LA FENÊTRE dès qu'elle s'ouvre : au clavier et au
  // lecteur d'écran, la question est la première chose rencontrée.
  useEffect(() => {
    if (centree) fenetre.current?.focus();
  }, [centree]);

  // Rien à demander, question déjà tranchée, ou espace connecté.
  if (!aRepondre) return null;

  // TAB TOURNE DANS LA FENÊTRE ; ÉCHAP NE FAIT RIEN. Le fond est voilé et
  // inerte : en sortir au clavier, ce serait atteindre un site qu'on ne peut
  // pas utiliser. Et Échap n'est PAS un « oui » (ni un « non ») : on ne
  // décide jamais à la place du visiteur.
  const garderLeFocus = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (e.key !== 'Tab' || !fenetre.current) return;
    const cibles = fenetre.current.querySelectorAll('button, a[href], input');
    if (!cibles.length) return;
    const premier = cibles[0];
    const dernier = cibles[cibles.length - 1];
    const actif = document.activeElement;
    if (e.shiftKey && (actif === premier || actif === fenetre.current)) {
      e.preventDefault();
      dernier.focus();
    } else if (!e.shiftKey && actif === dernier) {
      e.preventDefault();
      premier.focus();
    }
  };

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

  // FENÊTRE CENTRÉE SUR FOND VOILÉ — Min's, le 05/12/2026 (maquette validée) :
  // en bas, le bandeau (≈ 270 px sur téléphone) cachait « Commencer
  // gratuitement ». Centrée, elle se répond d'abord ; une fois tranchée, le
  // premier écran est entier. Refuser reste aussi simple qu'accepter : deux
  // boutons jumeaux, et aucun des deux n'est imposé.
  const proprietes = centree
    ? {
      className: 'cookies cookies--centre',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': 'cookies-titre',
      'aria-describedby': 'cookies-texte',
      tabIndex: -1,
      ref: fenetre,
      onKeyDown: garderLeFocus,
    }
    : { className: 'cookies', role: 'region', 'aria-labelledby': 'cookies-titre' };

  return (
    <>
    {centree && <div className="cookies-voile" aria-hidden="true" />}
    <div {...proprietes}>
      <div className="cookies__texte">
        <strong className="cookies__titre" id="cookies-titre">Vos cookies, votre choix</strong>
        <p id="cookies-texte">
          Nous utilisons des cookies de mesure et publicitaires (Meta). Si vous
          refusez, le site marche exactement pareil.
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

      {/* « En savoir plus » et « Choisir » en liens discrets, dessous. */}
      <div className="cookies__liens">
        <Link to="/confidentialite" className="cookies__personnaliser">En savoir plus</Link>
        {!ouvert && (
          <button type="button" className="cookies__personnaliser" onClick={() => setOuvert(true)}>
            Choisir
          </button>
        )}
      </div>
    </div>
    </>
  );
}
