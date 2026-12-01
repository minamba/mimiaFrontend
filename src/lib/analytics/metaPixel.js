/**
 * LE PIXEL META — chargé seulement si on a dit oui à la PUBLICITÉ, et seulement dehors.
 *
 * Camara, le 01/12/2026 : un pixel pour mesurer les publicités Facebook / Instagram (ensemble de données « Mimia »).
 * Même frontière que Clarity (voir clarity.js), et pour la même raison : dans l'espace connecté, ce sont des enfants.
 *
 * LES VERROUS
 * -----------
 * 1. LE CONSENTEMENT « PUBLICITÉ », distinct de la mesure d'audience : le script n'entre dans la page qu'après ce
 *    « oui »-là. Pas de balise <noscript><img> non plus : elle envoie une visite sans rien demander.
 * 2. LE SITE PUBLIC SEULEMENT. Le site est une seule page technique : un pixel chargé sur l'accueil resterait en
 *    mémoire quand le parent passe dans son espace. Il est donc mis en SOMMEIL (`consent revoke`) dès qu'on entre dans
 *    l'espace connecté, et ne se réveille qu'en revenant dehors.
 * 3. RIEN D'AUTOMATIQUE : `autoConfig` coupé (pas de suivi des clics ni des textes de la page), `disablePushState`
 *    (pas de « PageView » envoyé tout seul à chaque changement d'adresse : c'est nous qui les envoyons, dehors
 *    seulement). Aucune donnée personnelle n'est passée (pas de correspondance avancée).
 *
 * L'IDENTIFIANT EST FIGÉ AU BUILD (`REACT_APP_META_PIXEL_ID`). Absent (développement), rien ne se charge.
 */

const ID = process.env.REACT_APP_META_PIXEL_ID;

/** Les cookies déposés par le pixel, à citer dans la page de confidentialité. */
export const COOKIES_META = ['_fbp', '_fbc'];

let charge = false;
let endormi = false;

/** Le pixel peut-il être proposé ? Faux sans identifiant. */
export function pixelConfigure() {
  return Boolean(ID);
}

/** Pour les tests : oublie qu'on a déjà chargé. */
export function reinitialiserPixel() {
  charge = false;
  endormi = false;
}

/**
 * Injecte le script, une seule fois. Le corps est celui que Meta publie, réécrit lisiblement : la file `fbq` existe
 * avant l'arrivée du script, pour qu'un appel émis entre-temps ne soit pas perdu.
 */
export function chargerPixel() {
  if (charge || !ID || typeof document === 'undefined') return false;
  charge = true;

  if (!window.fbq) {
    const fbq = function fbq(...args) {
      if (fbq.callMethod) fbq.callMethod.apply(fbq, args);
      else fbq.queue.push(args);
    };
    fbq.push = fbq;
    fbq.loaded = true;
    fbq.version = '2.0';
    fbq.queue = [];
    // Pas de PageView automatique à chaque pushState : on les envoie nous-mêmes, et jamais dans l'espace connecté.
    fbq.disablePushState = true;
    window.fbq = fbq;
    if (!window._fbq) window._fbq = fbq;

    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(script);
  }

  window.fbq('set', 'autoConfig', false, ID);
  window.fbq('init', ID);
  return true;
}

/** Endort le pixel (espace connecté) : plus rien ne part tant qu'on n'est pas revenu dehors. */
export function endormirPixel() {
  if (!charge || endormi || !window.fbq) return;
  endormi = true;
  window.fbq('consent', 'revoke');
}

/** Le réveille en revenant sur le site public (le consentement « publicité » est toujours là). */
export function reveillerPixel() {
  if (!charge || !endormi || !window.fbq) return;
  endormi = false;
  window.fbq('consent', 'grant');
}

/** Une page publique vue. */
export function signalerPage() {
  if (charge && !endormi && window.fbq) window.fbq('track', 'PageView');
}

/** Il part créer son compte parent depuis le site public (« Créer mon compte », « Essayer »). */
export function signalerProspect() {
  if (charge && !endormi && window.fbq) window.fbq('track', 'Lead');
}

/** Le visiteur refuse la publicité : le pixel se tait, et ses cookies sont effacés. */
export function refuserPixel() {
  if (typeof document === 'undefined') return;

  if (charge && window.fbq) {
    window.fbq('consent', 'revoke');
    endormi = true;
  }

  const hote = window.location.hostname;
  COOKIES_META.forEach((nom) => {
    [hote, `.${hote}`, ''].forEach((domaine) => {
      const cible = domaine ? `; domain=${domaine}` : '';
      document.cookie = `${nom}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${cible}`;
    });
  });
}
