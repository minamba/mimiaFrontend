import httpClient from './httpClient';

/**
 * L'onglet « Réseaux sociaux » (lot 1 : Pubs Meta, 07/12/2026). `du` et `au` : 'AAAA-MM-JJ' ou vides (= tout).
 */
export const getPubsMeta = (du, au) =>
  httpClient.get('/admin/reseaux/pubs-meta', { params: { du: du || undefined, au: au || undefined } });
