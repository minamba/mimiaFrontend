import httpClient from './httpClient';
import { oublierVueParent, retenirVueParent, vueParent } from '../storage/vueParent';

/**
 * Entre dans l'espace du parent (« Voir comme le parent », 09/12/2026) : l'API remet un billet d'une heure, gardé
 * pour CET onglet, puis la page est RECHARGÉE sur l'espace parent — le magasin Redux, les écrans d'administration
 * déjà ouverts et un éventuel pixel déjà chargé repartent de zéro, pour le compte regardé.
 */
export async function entrerVueParent(parentId) {
  const { data } = await httpClient.post(`/admin/vue-parent/${parentId}`);
  retenirVueParent(data);
  window.location.assign('/eleves');
}

/**
 * Quitte le mode : le billet est oublié AVANT l'appel (la sortie se trace avec l'identité de l'admin, sans billet),
 * puis retour à la liste d'administration. Une trace qui échoue n'empêche pas de sortir.
 */
export async function quitterVueParent() {
  const visite = vueParent();
  oublierVueParent();
  try {
    await httpClient.post('/admin/vue-parent/sortie', { parentId: visite?.parentId ?? null });
  } catch {
    // la sortie compte plus que sa trace.
  }
  window.location.assign('/admin');
}
