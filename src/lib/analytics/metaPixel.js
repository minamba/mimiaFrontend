import { enVueParent } from '../storage/vueParent';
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
/** Le chemin du dernier PageView envoyé (voir `signalerPage`). */
let dernierCheminSignale = null;

/**
 * LE FBCLID DE L'ARRIVÉE, GARDÉ EN MÉMOIRE SEULEMENT (01/12/2026, défaut B du diagnostic pixel).
 * Le visiteur arrive d'une publicité avec `?fbclid=…`, puis navigue dans le site AVANT de répondre au bandeau :
 * l'adresse a changé, et le pixel chargé au « oui » ne voit plus le fbclid (`_fbc` jamais posé, clic publicitaire
 * perdu). On le lit donc au chargement du module (= arrivée sur le site), dans une variable : RIEN n'est écrit (ni
 * cookie ni stockage) avant le consentement « publicité ». Au « oui », `chargerPixel` pose `_fbc` avec lui.
 * Seuls les caractères d'un fbclid sont admis (pas de « ; » qui casserait le cookie).
 */
const FBCLID_VALIDE = /^[A-Za-z0-9_-]{1,500}$/;
const DUREE_FBC = 90 * 24 * 60 * 60; // 90 jours, en secondes (durée de `_fbc` chez Meta)

function lireFbclid(recherche) {
  try {
    const valeur = new URLSearchParams(recherche || '').get('fbclid');
    return valeur && FBCLID_VALIDE.test(valeur) ? valeur : null;
  } catch {
    return null;
  }
}

let fbclidArrivee = typeof window === 'undefined' ? null : lireFbclid(window.location.search);

/** Pour les tests : relit le fbclid comme à l'arrivée sur le site. */
export function retenirFbclid(recherche) {
  fbclidArrivee = lireFbclid(recherche);
}

/** Le domaine du cookie : « .mimia.fr » en ligne (comme `_fbp`), aucun en local (localhost, adresse IP). */
function domaineCookie(hote) {
  if (!hote || hote === 'localhost' || /^[\d.]+$/.test(hote) || hote.includes(':')) return '';
  const morceaux = hote.split('.');
  return morceaux.length >= 2 ? `.${morceaux.slice(-2).join('.')}` : '';
}

/**
 * Pose `_fbc=fb.1.<horodatage ms>.<fbclid>` si un fbclid a été retenu à l'arrivée et que `_fbc` n'existe pas encore.
 * Appelée seulement depuis `chargerPixel`, donc seulement après le « oui » à la publicité, et AVANT `fbq('init')`.
 */
function poserFbc() {
  if (!fbclidArrivee || /(?:^|;\s*)_fbc=/.test(document.cookie)) return false;
  const domaine = domaineCookie(window.location.hostname);
  document.cookie = `_fbc=fb.1.${Date.now()}.${fbclidArrivee}; max-age=${DUREE_FBC}; path=/`
    + `${domaine ? `; domain=${domaine}` : ''}; SameSite=Lax`;
  return true;
}

/** Le pixel peut-il être proposé ? Faux sans identifiant. */
export function pixelConfigure() {
  return Boolean(ID);
}

/** Pour les tests : oublie qu'on a déjà chargé. */
export function reinitialiserPixel() {
  charge = false;
  endormi = false;
  dernierCheminSignale = null;
}

/**
 * Injecte le script, une seule fois. Le corps est celui que Meta publie, réécrit lisiblement : la file `fbq` existe
 * avant l'arrivée du script, pour qu'un appel émis entre-temps ne soit pas perdu.
 */
export function chargerPixel() {
  // « Voir comme le parent » : un admin regarde ce compte, rien ne part chez Meta / Clarity.
  if (enVueParent()) return false;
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
    // …mais alors fbevents.js ignore tout PageView après le 1er (diagnostic du 01/12/2026, défaut A) : on autorise
    // explicitement nos PageView suivants, un par changement de page publique.
    fbq.allowDuplicatePageViews = true;
    window.fbq = fbq;
    if (!window._fbq) window._fbq = fbq;

    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(script);
  }

  // Le clic publicitaire de l'arrivée, même si le visiteur a navigué avant de répondre au bandeau.
  poserFbc();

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

/**
 * Une page publique vue — une seule fois par chemin réellement nouveau.
 *
 * LE DERNIER CHEMIN SIGNALÉ (01/12/2026, 🟠 du contrôle) : l'effet du bandeau rappelle `signalerPage` dès que
 * [choix, espace privé, chemin] change — un 2e « Enregistrer mes choix » sur la même page, ou un passage par
 * l'espace connecté qui ramène sur la même page publique (/eleves sans session → /). Avec `allowDuplicatePageViews`,
 * fbevents.js enverrait chaque rappel : un PageView en double. On n'envoie donc que pour un chemin NOUVEAU par
 * rapport au dernier envoyé (`dernierCheminSignale`, plus haut). Mémoire seulement, rien d'écrit.
 */
export function signalerPage() {
  if (!charge || endormi || !window.fbq) return;
  const chemin = window.location.pathname;
  if (chemin === dernierCheminSignale) return;
  dernierCheminSignale = chemin;
  window.fbq('track', 'PageView');
}

/** Il part créer son compte parent depuis le site public (« Créer mon compte », « Essayer »). */
export function signalerProspect() {
  if (charge && !endormi && window.fbq) window.fbq('track', 'Lead');
}

/**
 * L'ESSAI GRATUIT VIENT DE S'OUVRIR (04/12/2026) — le seul événement que le navigateur envoie hors du site public.
 * Appelé par `repereMeta` au retour de connexion, seulement si ce navigateur a dit oui à la publicité, avec
 * l'identifiant que le serveur a donné à SON envoi (API Conversions) : Meta dédoublonne les deux (même nom, même
 * `eventID`). Un seul événement, sans page vue : le pixel est réveillé le temps de cet appel puis rendormi.
 */
export function signalerEssai(identifiant) {
  // « Voir comme le parent » : un admin regarde ce compte, rien ne part chez Meta / Clarity.
  if (enVueParent()) return false;
  if (!ID || typeof window === 'undefined' || !identifiant) return false;
  chargerPixel();
  if (!window.fbq) return false;
  window.fbq('consent', 'grant');
  window.fbq('track', 'StartTrial', {}, { eventID: identifiant });
  window.fbq('consent', 'revoke');
  endormi = true;
  return true;
}

/**
 * Tous les domaines où un cookie du pixel a pu être posé, vu depuis cet hôte : l'hôte lui-même et CHAQUE domaine
 * parent (avec et sans point), plus le cookie sans domaine. RETOUR ISMAIL (04/12/2026) : fbevents.js pose `_fbp`/`_fbc`
 * sur le domaine enregistrable (`.mimia.fr`), pas sur `www.mimia.fr` ; effacer seulement l'hôte laissait les cookies,
 * et auth.mimia.fr les lisait comme un « oui ». On s'arrête avant le suffixe public (`fr`), qu'aucun site ne peut viser.
 */
export function domainesAEffacer(hote) {
  if (!hote || hote === 'localhost' || /^[\d.]+$/.test(hote) || hote.includes(':')) return hote ? ['', hote] : [''];
  const morceaux = hote.split('.');
  const domaines = [''];
  for (let i = 0; i <= morceaux.length - 2; i += 1) {
    const d = morceaux.slice(i).join('.');
    domaines.push(d, `.${d}`);
  }
  return domaines;
}

/** Le visiteur refuse la publicité : le pixel se tait, et ses cookies sont effacés (sur tous les domaines parents). */
export function refuserPixel() {
  if (typeof document === 'undefined') return;

  fbclidArrivee = null;

  if (charge && window.fbq) {
    window.fbq('consent', 'revoke');
    endormi = true;
  }

  COOKIES_META.forEach((nom) => {
    domainesAEffacer(window.location.hostname).forEach((domaine) => {
      const cible = domaine ? `; domain=${domaine}` : '';
      document.cookie = `${nom}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${cible}`;
    });
  });
}
