import httpClient from './httpClient';

/**
 * L'onglet « Réseaux sociaux » (lot 1 : Pubs Meta, 07/12/2026). `du` et `au` : 'AAAA-MM-JJ' ou vides (= tout).
 */
export const getPubsMeta = (du, au) =>
  httpClient.get('/admin/reseaux/pubs-meta', { params: { du: du || undefined, au: au || undefined } });

/** Lot 2 : le compte Instagram (abonnés jour par jour) et ses publications (totaux jour par jour). */
export const getInstagram = () => httpClient.get('/admin/reseaux/instagram');

/** Lot 3 : le calendrier des publications. `du`, `au` : 'AAAA-MM-JJ' (jours de Paris). */
export const getCalendrier = (du, au) =>
  httpClient.get('/admin/reseaux/calendrier', { params: { du: du || undefined, au: au || undefined } });
export const ajouterPublication = (publication) => httpClient.post('/admin/reseaux/calendrier', publication);
export const modifierPublication = (id, changements) => httpClient.put(`/admin/reseaux/calendrier/${id}`, changements);
export const importerCalendrier = (csv) => httpClient.post('/admin/reseaux/calendrier/import', { csv });

/** YouTube (08/12/2026) : la chaîne, ses vidéos (totaux cumulés) et, si autorisé, les statistiques détaillées (niveau 2). */
export const getYoutube = () => httpClient.get('/admin/reseaux/youtube');

/**
 * EN DIRECT (08/12/2026, Min's 5706) : demande au site de lire tout de suite la plateforme (instagram | youtube | meta_ads).
 * Réponse { etat: direct|cache|repli, raison, dernierReleve }. `forcer` = bouton « Actualiser » (passe le cache de 90 s).
 */
export const actualiserLive = (reseau, forcer = false) =>
  httpClient.post(`/admin/reseaux/${reseau}/live`, null, { params: { forcer: forcer || undefined }, timeout: 15000 });
