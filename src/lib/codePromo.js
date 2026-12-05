// LE CODE PROMO DANS LES MAILS ADMIN (Min's, 05/12/2026) : un template qui emploie une de ces variables ne part
// qu'avec un code promo saisi, que le serveur vérifie chez Stripe (actif, non expiré) avant l'envoi.
export const MOTIF_CODE_PROMO = /\{\{\s*(code_promo|remise|duree_remise|validite_code)\s*\}\}/;

/** Le message (objet, titre ou texte) emploie-t-il une variable du code promo ? */
export const emploieCodePromo = (...textes) => textes.some((t) => MOTIF_CODE_PROMO.test(t ?? ''));

export const AIDE_CODE_PROMO = 'Facultatif. Pour un message qui emploie {{code_promo}}, {{remise}}, {{duree_remise}} '
  + 'ou {{validite_code}} : le code tel qu’il existe dans Stripe. Ses vraies valeurs (remise, durée, date de fin) '
  + 'sont lues chez Stripe pour l’aperçu et l’envoi ; un code inconnu, désactivé ou expiré bloque l’envoi.';

/** `{ codePromo }` s'il est saisi, sinon rien : les appels sans code restent ceux d'avant. */
export const siCodePromo = (code) => (code && code.trim() ? { codePromo: code.trim() } : {});
