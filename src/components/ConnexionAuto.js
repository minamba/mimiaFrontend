import { useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Navigate, useSearchParams } from 'react-router-dom';
import { login } from '../lib/actions/authActions';
import { CLE_RETOUR_APRES_CONNEXION } from './DonnerAvis';
import Loader from './Loader';

/**
 * La page où mener après la connexion : `?suite=/eleves/nouveau`. Seulement un chemin DU SITE — jamais une adresse
 * extérieure (« //exemple.com » en est une) : un lien piégé ne doit pas pouvoir emmener un parent ailleurs.
 */
export function suiteValide(suite) {
  return typeof suite === 'string' && suite.startsWith('/') && !suite.startsWith('//') && !suite.startsWith('/\\')
    ? suite
    : null;
}

/**
 * « /connexion » — LA PAGE OÙ ARRIVE UN PARENT QUI VIENT DE CONFIRMER SON ADRESSE. Camara, le 28/11/2026 : un parent
 * (akisa77) s'est inscrit, a confirmé son adresse… et n'a jamais eu de fiche.
 *
 * LE TROU QU'ELLE FERME
 * --------------------
 * Le lien du courriel de confirmation s'ouvre dans un onglet NEUF. Le serveur d'identité y confirme l'adresse, connecte
 * le parent DE SON CÔTÉ, puis le renvoyait sur l'accueil (`/`). Mais la session du site vit dans l'onglet
 * (`sessionStorage`) : ce nouvel onglet ne la connaît pas, et le parent voyait la page de présentation, « Commencer
 * gratuitement » et « Connexion », comme s'il ne s'était jamais inscrit. Seul un clic sur « Connexion » créait sa
 * fiche ; sans ce clic, il repartait en croyant que rien n'avait marché. Le lien du courriel de bienvenue
 * (`/eleves/nouveau`, page réservée) tombait dans le même trou : `RouteProtegee` le renvoyait à l'accueil.
 *
 * ICI, LA CONNEXION PART TOUTE SEULE. Le serveur d'identité vient de le connecter : l'aller-retour est instantané, sans
 * mot de passe, et `Callback` l'amène à ses enfants — ou à la page `?suite=` — ; c'est le premier appel à l'API qui
 * crée sa fiche et ouvre son essai. S'il n'est PAS connecté côté identité (lien ouvert dans un autre navigateur), il
 * voit simplement le formulaire de connexion : rien de pire qu'avant.
 *
 * Déjà connecté dans cet onglet : il va directement à la suite.
 */
export default function ConnexionAuto() {
  const dispatch = useDispatch();
  const [parametres] = useSearchParams();
  const { authentifie, loading, error } = useSelector((state) => state.auth);
  const suite = suiteValide(parametres.get('suite'));

  // Une seule redirection : StrictMode exécute les effets deux fois en développement.
  const lancee = useRef(false);

  useEffect(() => {
    if (authentifie || loading || error || lancee.current) return;
    lancee.current = true;

    // `Callback` relit cette clé au retour (la même que « Donner mon avis »).
    if (suite) sessionStorage.setItem(CLE_RETOUR_APRES_CONNEXION, suite);
    dispatch(login());
  }, [authentifie, loading, error, suite, dispatch]);

  if (authentifie) return <Navigate to={suite ?? '/eleves'} replace />;

  if (error) {
    return (
      <section className="centre">
        <div className="alert">{error}</div>
        <button type="button" className="btn" onClick={() => dispatch(login())}>
          Me connecter
        </button>
      </section>
    );
  }

  return <Loader texte="Connexion à votre espace…" />;
}
