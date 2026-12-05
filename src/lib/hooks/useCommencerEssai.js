import { useDispatch } from 'react-redux';
import { login } from '../actions/authActions';
import { viserEssai } from '../storage/essaiVise';
import { useEssaisOuverts } from '../storage/modeTest';

/**
 * L'APPEL « COMMENCER GRATUITEMENT », EN UN SEUL ENDROIT — 05/12/2026.
 *
 * Le bouton du héros de l'accueil et la pilule « Essai gratuit » de l'en-tête
 * mobile (bilan Clarity du 05/12 : les parents venus des pubs lisent plusieurs
 * minutes sans revoir de bouton d'essai) font EXACTEMENT le même geste. Il vit
 * donc ici, et les deux l'appellent : une règle changée d'un côté ne peut pas
 * oublier l'autre.
 *
 * SON TEXTE ET SON EFFET VONT ENSEMBLE, TOUJOURS.
 *
 * Essais ouverts : il promet du gratuit, donc il retient l'intention et
 * l'essai s'ouvre au retour de la connexion, sans détour par les tarifs.
 *
 * Essais fermés : il ne promet plus rien de gratuit — il dit « S'inscrire
 * maintenant » — et il ne pose AUCUNE intention. Garder le drapeau
 * « viser l'essai » avec un libellé qui ne le promet plus serait le pire des
 * deux : soit le serveur refuse et l'appel reste sans effet, soit il accepte
 * et on distribue un essai qu'on avait décidé de fermer.
 *
 * Rend `{ essaisOuverts, commencer }`.
 */
export default function useCommencerEssai() {
  const dispatch = useDispatch();
  const essaisOuverts = useEssaisOuverts();

  const commencer = () => {
    if (essaisOuverts) viserEssai();

    // VERS L'INSCRIPTION, DANS LES DEUX CAS.
    //
    // « Commencer gratuitement » comme « S'inscrire maintenant » s'adressent à
    // quelqu'un qui n'a pas encore de compte : les déposer devant un champ de
    // mot de passe qu'il n'a jamais choisi lui demande de repérer un lien
    // discret pour arriver là où le bouton avait promis de le mener.
    //
    // Celui qui a déjà un compte n'est pas perdu pour autant : le formulaire
    // d'inscription porte « Vous avez déjà un compte ? Se connecter », et il
    // a « Connexion » dans la barre — c'est sa porte à lui.
    dispatch(login({ inscription: true }));
  };

  return { essaisOuverts, commencer };
}
