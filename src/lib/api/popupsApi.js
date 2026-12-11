import httpClient from './httpClient';

/**
 * LES POPUPS À LA CONNEXION — Min's, le 11/12/2026 (Telegram 6551).
 * Côté admin : modèles, envois, suivi. Côté parent / enfant : celles en attente, et « vue » à la fermeture.
 */

// ------------------------------------------------------------------ admin
export const getModelesPopup = () => httpClient.get('/admin/popups/modeles');
export const creerModelePopup = (modele) => httpClient.post('/admin/popups/modeles', modele);
export const modifierModelePopup = (id, modele) => httpClient.put(`/admin/popups/modeles/${id}`, modele);
export const supprimerModelePopup = (id) => httpClient.delete(`/admin/popups/modeles/${id}`);
/** « Chercher un parent » (Min's 12/12, 6763) : au plus 10 `{ id, prenom, nom, mail }`, dès 2 caractères, lecture seule. */
export const chercherParentsPopup = (q, signal) => httpClient.get('/admin/popups/parents', { params: { q }, signal });
export const getEnfantsPourPopup = (parentId) => httpClient.get(`/admin/popups/parents/${parentId}/enfants`);

/** `cible` : « parent » (parentId + eleveIds), « tous » ou « parents » (parents seuls, aucun élève). `finLe` : ISO ou null. */
export const envoyerPopup = (envoi) => httpClient.post('/admin/popups/envois', envoi);
export const getEnvoisPopup = () => httpClient.get('/admin/popups/envois');
export const getEnvoiPopup = (id) => httpClient.get(`/admin/popups/envois/${id}`);
export const retirerEnvoiPopup = (id) => httpClient.post(`/admin/popups/envois/${id}/retirer`);

// ------------------------------------------------------------------ parent / enfant
export const getPopupsAAfficher = () => httpClient.get('/popups/a-afficher');
export const marquerPopupVue = (id) => httpClient.post(`/popups/${id}/vue`);
