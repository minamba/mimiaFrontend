import httpClient from '../api/httpClient';
import { consentement } from '../storage/consentement';

/**
 * LE REPÈRE PUBLICITAIRE DU PARENT — Camara, le 01/12/2026 (« l'identifiant seul pour commencer »).
 *
 * Après la connexion, le front transmet à NOTRE serveur l'identifiant que le pixel Meta a posé dans ce navigateur
 * (`_fbp`, et `_fbc` s'il est arrivé par une publicité) avec le type de navigateur. Le serveur s'en sert pour signaler à
 * Meta l'ouverture de l'essai et de l'abonnement (API Conversions). Le navigateur, lui, ne parle JAMAIS à Meta dans
 * l'espace connecté : on lit un cookie, rien d'autre.
 *
 * SEULEMENT SI LE PARENT A ACCEPTÉ LA PUBLICITÉ dans le bandeau. Sans ce « oui », ou sans cookie `_fbp`, rien ne part.
 * Une fois par identifiant et par appareil.
 */

const DEJA = 'mimia-repere-meta';

/** La valeur d'un cookie, ou null. */
export function lireCookie(nom) {
  const prefixe = `${nom}=`;
  const trouve = (typeof document === 'undefined' ? '' : document.cookie)
    .split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(prefixe));
  return trouve ? decodeURIComponent(trouve.slice(prefixe.length)) : null;
}

/**
 * Le repère à envoyer, ou null (pas d'accord pour la publicité, pas d'identifiant, ou déjà envoyé tel quel).
 */
export function repereAEnvoyer() {
  if (!consentement()?.publicite) return null;

  const fbp = lireCookie('_fbp');
  if (!fbp) return null;

  const fbc = lireCookie('_fbc');
  const empreinte = `${fbp}|${fbc ?? ''}`;
  try {
    if (localStorage.getItem(DEJA) === empreinte) return null;
  } catch { /* sans stockage, on envoie : le serveur remplace simplement le repère */ }

  return { fbp, fbc, navigateur: navigator.userAgent ?? '', empreinte };
}

/** Envoie le repère s'il y a lieu. Ne lève jamais : la connexion du parent ne dépend pas de la publicité. */
export async function envoyerRepereMeta() {
  const repere = repereAEnvoyer();
  if (!repere) return false;

  try {
    await httpClient.post('/parents/moi/publicite', {
      fbp: repere.fbp,
      fbc: repere.fbc,
      navigateur: repere.navigateur,
    });
    try { localStorage.setItem(DEJA, repere.empreinte); } catch { /* rien */ }
    return true;
  } catch {
    return false;
  }
}
