import httpClient from './httpClient';

/**
 * Les avis publiés : moyenne, répartition par étoile, et les derniers écrits.
 *
 * SANS AUTHENTIFICATION, à dessein. C'est une vitrine, et le visiteur qui n'a
 * pas de compte est exactement son public.
 */
export const getAvisPublics = (limite = 10, decalage = 0) =>
  httpClient.get('/avis', { params: { limite, decalage } });

/**
 * L'avis du parent connecté, ou 204 s'il n'en a jamais laissé.
 */
export const getMonAvis = () => httpClient.get('/avis/mien');

/**
 * Dépose ou remplace son avis.
 *
 * IL REPASSE EN ATTENTE DE RELECTURE À CHAQUE ENVOI, même s'il était déjà
 * publié — c'est l'API qui l'impose. Le dire à l'écran évite qu'un parent
 * croie son changement en ligne alors qu'il attend.
 */
export const deposerAvis = (note, titre, commentaire) =>
  httpClient.put('/avis', { note, titre, commentaire });

/** Retire son propre avis. */
export const retirerMonAvis = () => httpClient.delete('/avis');

// --------------------------------------------------------------- relecture

/** Tous les avis, ceux en attente en premier. Réservé à l'administration. */
export const getAvisARelire = () => httpClient.get('/avis/relecture');

/** Publie ou retire un avis de la vitrine. */
export const publierAvis = (id, publie) =>
  httpClient.put(`/avis/${id}/publication`, { publie });

/** Supprime définitivement un avis. */
export const supprimerAvis = (id) => httpClient.delete(`/avis/${id}`);

/** Admin › Avis : crédite l'heure offerte restée en attente (compte sans abonnement au moment de l'avis). */
export const crediterCadeauAvis = (id) => httpClient.post(`/avis/${id}/cadeau`);

// ------------------------------------------------- la fenêtre d'avis d'elle-même

/**
 * LA FENÊTRE D'AVIS MONTRÉE D'ELLE-MÊME AU PARENT (Camara, 06/12/2026) : `{ afficher, seances }`. Le serveur décide :
 * au moins 3 séances, 3 fois au plus, 10 jours d'écart, jamais après un avis ni après « Ne plus me demander ».
 */
export const getDemandeAvis = () => httpClient.get('/avis/demande');

/** La fenêtre vient de s'ouvrir : comptée. */
export const noterDemandeAvis = () => httpClient.post('/avis/demande/vue');

/** « Ne plus me demander ». */
export const arreterDemandeAvis = () => httpClient.post('/avis/demande/arret');
