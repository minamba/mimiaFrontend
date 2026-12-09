import { enVueParent } from '../storage/vueParent';
import httpClient from '../api/httpClient';
import { consentement } from '../storage/consentement';
import { signalerEssai } from './metaPixel';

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
/** L'appel « sans repère local » (voir `envoyerRepereMeta`) n'est fait qu'une fois par appareil. */
const DEJA_COMPTE = 'mimia-repere-meta-compte';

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

/**
 * Une erreur qui vaut d'être retentée : pas de réponse (réseau) ou panne du serveur (5xx).
 * Un refus (4xx : session absente, requête refusée) ne passerait pas mieux une seconde fois.
 */
function retentable(erreur) {
  const statut = erreur?.response?.status;
  return !statut || statut >= 500;
}

const attendre = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/**
 * Envoie le repère s'il y a lieu. Ne lève jamais : la connexion du parent ne dépend pas de la publicité.
 *
 * DEUX TENTATIVES (04/12/2026, aucun repère enregistré pour les nouveaux parents) : juste après la première connexion,
 * plusieurs appels partent en même temps et le serveur pouvait répondre 500 à celui-ci (création de la fiche en
 * double, corrigée côté serveur). Le repère n'est envoyé qu'ici, au retour de connexion : un seul échec le perdait.
 */
export async function envoyerRepereMeta({ pause = 1500 } = {}) {
  // « Voir comme le parent » : pas de repère publicitaire (API Conversions) pendant la visite d'un admin.
  if (enVueParent()) return null;
  const choix = consentement();
  const local = repereAEnvoyer();

  // CONFIRMATION DANS UN AUTRE NAVIGATEUR (04/12/2026, aucun repère pour le parent venu de Facebook) : il s'inscrit dans
  // le navigateur de l'appli Facebook / Instagram, puis ouvre le lien de confirmation depuis sa messagerie, dans un
  // AUTRE navigateur. Ici, ni cookie `_fbp` ni réponse au bandeau. Le serveur d'identité a relevé le repère au moment
  // de l'inscription (seulement s'il avait dit oui à la publicité) : on demande au serveur de s'en servir, en
  // n'envoyant RIEN de ce navigateur. Pas si ce navigateur a dit NON à la publicité ; une seule fois par appareil.
  let repere = local;
  if (!repere) {
    if (choix !== null) return false;
    try {
      if (localStorage.getItem(DEJA_COMPTE)) return false;
    } catch { /* sans stockage, on demande : le serveur ne garde qu'un repère par parent */ }
    repere = { corps: {}, retenir: () => localStorage.setItem(DEJA_COMPTE, '1') };
  } else {
    repere = {
      corps: { fbp: local.fbp, fbc: local.fbc, navigateur: local.navigateur },
      retenir: () => localStorage.setItem(DEJA, local.empreinte),
    };
  }

  for (let tentative = 1; tentative <= 2; tentative += 1) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const reponse = await httpClient.post('/parents/moi/publicite', repere.corps);
      try { repere.retenir(); } catch { /* rien */ }

      // L'ESSAI VIENT DE S'OUVRIR : le serveur l'a signalé à Meta (API Conversions) et renvoie l'identifiant de
      // l'événement. Le pixel envoie le MÊME (même nom, même event_id) si CE navigateur a dit oui à la publicité :
      // Meta n'en garde qu'un, et on ne dépend plus d'un seul canal.
      const evenement = reponse?.data?.evenementEssai;
      if (choix?.publicite && typeof evenement === 'string') signalerEssai(evenement);
      return true;
    } catch (erreur) {
      if (tentative === 2 || !retentable(erreur)) return false;
      // eslint-disable-next-line no-await-in-loop
      await attendre(pause);
    }
  }
  return false;
}
