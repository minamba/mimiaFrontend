/**
 * « VOIR COMME LE PARENT » (Min's, 09/12/2026) : un administrateur ouvre l'espace d'un parent pour déboguer son compte.
 *
 * L'admin garde SA session ; l'API lui a remis un BILLET signé (une heure) qui part avec chaque appel dans l'en-tête
 * `X-Vue-Parent`. Côté serveur, ce billet fait voir le compte du parent EN LECTURE SEULE : toute écriture est refusée
 * (code `VUE_ADMIN_LECTURE_SEULE`), et la venue du parent n'est pas notée.
 *
 * DANS LE sessionStorage, PAS LE localStorage : le mode ne vaut que pour CET onglet. Les autres onglets de l'admin
 * restent l'administration normale, et fermer l'onglet termine le mode.
 *
 * Ce module ne fait AUCUN appel réseau (il est importé par le client HTTP lui-même) : il garde le billet et le dit.
 */
export const CLE_VUE_PARENT = 'mimia-vue-parent';

export const EN_TETE_VUE_PARENT = 'X-Vue-Parent';

export const CODE_LECTURE_SEULE = 'VUE_ADMIN_LECTURE_SEULE';

export const CODE_BILLET_INVALIDE = 'VUE_ADMIN_INVALIDE';

/** Événement de fenêtre levé quand le serveur refuse une écriture : le bandeau affiche le message. */
export const EVT_ECRITURE_BLOQUEE = 'mimia:vue-parent-bloquee';

/** La visite en cours ({ billet, parentId, prenom, nom, mailMasque, expire }), ou null. */
export function vueParent() {
  try {
    const brut = sessionStorage.getItem(CLE_VUE_PARENT);
    if (!brut) return null;
    const v = JSON.parse(brut);
    if (!v?.billet) return null;
    // Périmé côté navigateur : on n'envoie plus rien, le serveur l'aurait refusé de toute façon.
    if (v.expire && Date.parse(v.expire) <= Date.now()) {
      sessionStorage.removeItem(CLE_VUE_PARENT);
      return null;
    }
    return v;
  } catch {
    return null;
  }
}

export const enVueParent = () => vueParent() !== null;

export function retenirVueParent(visite) {
  sessionStorage.setItem(CLE_VUE_PARENT, JSON.stringify(visite));
}

export function oublierVueParent() {
  try {
    sessionStorage.removeItem(CLE_VUE_PARENT);
  } catch {
    // rien : sans stockage, il n'y a pas de mode non plus.
  }
}

/** Ajoute l'en-tête du billet à un objet d'en-têtes (fetch) ; inchangé hors du mode. */
export function avecVueParent(entetes = {}) {
  const v = vueParent();
  return v ? { ...entetes, [EN_TETE_VUE_PARENT]: v.billet } : entetes;
}

/**
 * Lit une erreur axios : écriture refusée → message au bandeau ; billet refusé → fin du mode et retour à l'admin.
 * Rend vrai si l'erreur venait du mode.
 */
export function traiterRefusVueParent(reponse) {
  const code = reponse?.status === 403 ? reponse?.data?.code : null;
  if (code === CODE_LECTURE_SEULE) {
    window.dispatchEvent(new CustomEvent(EVT_ECRITURE_BLOQUEE, { detail: reponse.data?.message }));
    return true;
  }
  if (code === CODE_BILLET_INVALIDE) {
    oublierVueParent();
    window.location.assign('/admin');
    return true;
  }
  return false;
}
