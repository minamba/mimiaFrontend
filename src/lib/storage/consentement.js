import { useCallback, useEffect, useState } from 'react';

/**
 * LE CHOIX DU VISITEUR SUR LES COOKIES.
 *
 * Camara, le 23/09/2026 : « mettre en place Microsoft Clarity […] du coup va
 * falloir mettre la petite fenêtre pour les cookies ».
 *
 * DEUX FINALITÉS, DEUX RÉPONSES — 01/12/2026, avec le pixel Meta. La mesure
 * d'audience (Clarity) et la publicité (Meta) sont deux usages différents : un
 * « oui » à l'une ne vaut pas pour l'autre, et le visiteur répond à chacune.
 * Le choix enregistré est donc `{ mesure, publicite }`.
 *
 * TROIS ÉTATS, ET LE TROISIÈME COMPTE AUTANT QUE LES DEUX AUTRES : un choix
 * enregistré, et PAS ENCORE RÉPONDU (`null`). Ne pas avoir répondu n'est pas
 * accepter : rien ne se charge par défaut.
 *
 * UNE NOUVELLE CLÉ, ET C'EST VOULU. L'ancienne (`mimia-consentement`, un seul
 * « accepte » / « refuse ») ne parlait que de mesure d'audience : un ancien
 * « oui » ne couvrait pas la publicité. Ces visiteurs sont redemandés une fois.
 *
 * DANS LE STOCKAGE LOCAL, PAS DANS UN COOKIE : le choix ne concerne que cet
 * appareil. Stockage indisponible : on retombe sur « pas encore répondu »,
 * jamais sur un accord supposé.
 */

const CLE = 'mimia-consentement-2';
const ANCIENNE_CLE = 'mimia-consentement';

export const TOUT_ACCEPTE = Object.freeze({ mesure: true, publicite: true });
export const TOUT_REFUSE = Object.freeze({ mesure: false, publicite: false });

/** Le choix enregistré (`{ mesure, publicite }`), ou `null` si le visiteur n'a pas encore répondu. */
export function consentement() {
  try {
    const brut = localStorage.getItem(CLE);
    if (!brut) return null;
    const valeur = JSON.parse(brut);
    // Une valeur qu'on ne comprend pas : on repose la question plutôt que de supposer un accord.
    if (typeof valeur?.mesure !== 'boolean' || typeof valeur?.publicite !== 'boolean') return null;
    return { mesure: valeur.mesure, publicite: valeur.publicite };
  } catch {
    return null;
  }
}

/**
 * LA COPIE DU CHOIX POUR auth.mimia.fr — Min's, 09/12/2026 (Clarity sur la page d'inscription, même consentement que
 * le site). Le stockage local de mimia.fr n'est pas lisible depuis auth.mimia.fr : le choix y est recopié dans un
 * cookie sur `.mimia.fr`, lu par le serveur d'identité (SchoolWebApp.IdentityServer, Views/Shared/_Clarity.cshtml).
 * Valeur « m1p0 » = mesure oui, publicité non. Le stockage local reste la référence ; ce cookie n'en est qu'un reflet
 * (un cookie qui retient un choix de cookies est exempté de consentement). Pas de choix : le cookie est effacé.
 * Ailleurs (localhost), pas d'attribut domain : le cookie suit l'hôte, ports confondus.
 */
export const COOKIE_CONSENTEMENT = 'mimia-consentement';
const DUREE_COOKIE_S = 180 * 24 * 3600; // 6 mois, la durée recommandée par la CNIL pour un choix de cookies

function attributsCookie() {
  const hote = typeof window !== 'undefined' ? window.location.hostname : '';
  const domaine = hote === 'mimia.fr' || hote.endsWith('.mimia.fr') ? '; domain=.mimia.fr' : '';
  const securise = typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : '';
  return `; path=/${domaine}; SameSite=Lax${securise}`;
}

export function refleterConsentementDansCookie(valeur = consentement()) {
  if (typeof document === 'undefined') return;
  try {
    if (!valeur) {
      document.cookie = `${COOKIE_CONSENTEMENT}=; max-age=0${attributsCookie()}`;
      return;
    }
    const brut = `m${valeur.mesure ? 1 : 0}p${valeur.publicite ? 1 : 0}`;
    document.cookie = `${COOKIE_CONSENTEMENT}=${brut}; max-age=${DUREE_COOKIE_S}${attributsCookie()}`;
  } catch { /* cookies bloqués : auth.mimia.fr retombera sur « pas de choix », donc rien ne s'y charge */ }
}

/** Enregistre le choix et prévient les autres onglets de la même page. */
export function definirConsentement({ mesure, publicite }) {
  const valeur = { mesure: Boolean(mesure), publicite: Boolean(publicite) };
  try {
    localStorage.setItem(CLE, JSON.stringify(valeur));
    localStorage.removeItem(ANCIENNE_CLE);
  } catch { /* sans stockage, le choix ne vaut que pour cette visite */ }
  refleterConsentementDansCookie(valeur);

  // `storage` ne se déclenche que dans les AUTRES onglets : sans cet
  // événement maison, le bandeau de l'onglet courant ne se refermerait pas.
  window.dispatchEvent(new CustomEvent('mimia-consentement', { detail: valeur }));
}

/** Rouvre la question — ce qui fait reparaître le bandeau. */
export function oublierConsentement() {
  try {
    localStorage.removeItem(CLE);
    localStorage.removeItem(ANCIENNE_CLE);
  } catch { /* rien à oublier */ }
  refleterConsentementDansCookie(null);

  window.dispatchEvent(new CustomEvent('mimia-consentement', { detail: null }));
}

/**
 * Le choix courant, et de quoi le changer.
 *
 * Il écoute les deux canaux : l'événement maison pour cet onglet, et
 * `storage` pour les autres. Un parent qui accepte dans un onglet ne doit pas
 * retrouver la question dans celui d'à côté.
 */
export function useConsentement() {
  const [choix, setChoix] = useState(consentement);

  useEffect(() => {
    // Les visiteurs qui ont répondu AVANT le 09/12/2026 n'ont que le stockage local : le cookie est recopié à
    // chaque visite, et suit aussi un changement fait dans un autre onglet.
    refleterConsentementDansCookie();
    const relire = () => {
      setChoix(consentement());
      refleterConsentementDansCookie();
    };

    window.addEventListener('mimia-consentement', relire);
    window.addEventListener('storage', relire);

    return () => {
      window.removeEventListener('mimia-consentement', relire);
      window.removeEventListener('storage', relire);
    };
  }, []);

  const accepterTout = useCallback(() => definirConsentement(TOUT_ACCEPTE), []);
  const refuserTout = useCallback(() => definirConsentement(TOUT_REFUSE), []);
  const enregistrer = useCallback((valeur) => definirConsentement(valeur), []);

  return { choix, accepterTout, refuserTout, enregistrer, rouvrir: oublierConsentement };
}
