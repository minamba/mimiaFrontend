import httpClient from './httpClient';

/**
 * L'ONGLET « LES ANNALES » (29/11/2026) : les sujets officiels de l'année précédente, leurs fiches de structure, la
 * validation. Voir `AnnalesController`. Les recherches et les fiches tournent en arrière-plan : la page se relit
 * tant que `travail` n'est pas nul.
 */
const base = '/admin/annales';

/** `{ anneeCible, travail, campagnes, epreuves: [{ code, libelle }], sujets: [...] }`. */
export const getAnnales = () => httpClient.get(base);

/** Lance la recherche d'une année ; `lien` (facultatif) : la page des sujets collée à la main. */
export const chercherAnnales = (annee, lien) => httpClient.post(`${base}/chercher`, { annee, lien: lien || null });

/** Écrit la fiche d'un sujet (≈ 0,06 $). */
export const genererFicheAnnale = (id) => httpClient.post(`${base}/${id}/generer`);

/** Écrit toutes les fiches manquantes d'une année. */
export const genererToutesFiches = (annee) => httpClient.post(`${base}/generer-tout`, { annee });

export const modifierFicheAnnale = (id, fiche) => httpClient.put(`${base}/${id}/fiche`, { fiche });

export const validerAnnale = (id) => httpClient.post(`${base}/${id}/valider`);

export const rejeterAnnale = (id) => httpClient.post(`${base}/${id}/rejeter`);

export const supprimerAnnale = (id) => httpClient.delete(`${base}/${id}`);

/** Les actions groupées (29/11/2026). Valider tout : `{ validees }`. */
export const validerToutesAnnales = () => httpClient.post(`${base}/valider-tout`);

/** Réécrire toutes les fiches, validées comprises (arrière-plan, ≈ 0,06 $ pièce). */
export const regenererToutesAnnales = () => httpClient.post(`${base}/regenerer-tout`);

/** Supprimer tous les sujets, fiches et PDF : `{ supprimes }`. */
export const supprimerToutesAnnales = () => httpClient.delete(`${base}/tout`);

/** Le PDF d'un sujet, en blob (route réservée aux administrateurs). */
export const getPdfAnnale = (id, documentId) =>
  httpClient.get(`${base}/${id}/documents/${documentId}`, { responseType: 'blob' });

/** Le dépôt manuel : une épreuve, une année, un à quatre PDF. */
export const deposerAnnale = (epreuveCode, annee, fichiers) => {
  const donnees = new FormData();
  donnees.append('epreuveCode', epreuveCode);
  donnees.append('annee', String(annee));
  fichiers.forEach((f) => donnees.append('fichiers', f));
  return httpClient.post(`${base}/deposer`, donnees);
};
