import { useEffect, useState } from 'react';
import { getCodesPromo } from './api/adminApi';

// LE CODE PROMO DANS LES MAILS ADMIN (Min's, 05/12/2026) : un template qui emploie une de ces variables ne part
// qu'avec un code promo choisi, que le serveur lit dans la table des codes de l'appli (Admin › Codes promo : actif,
// non expiré) avant l'envoi. Plus rien n'est lu chez Stripe (Min's 4479).
export const MOTIF_CODE_PROMO = /\{\{\s*(code_promo|remise|duree_remise|validite_code)\s*\}\}/;

/** Le message (objet, titre ou texte) emploie-t-il une variable du code promo ? */
export const emploieCodePromo = (...textes) => textes.some((t) => MOTIF_CODE_PROMO.test(t ?? ''));

export const AIDE_CODE_PROMO = 'Facultatif. Un code choisi ajoute de lui-même au mail un bloc mis en valeur (le code, '
  + 'sa réduction, sa durée, sa date de fin, puis un bouton vers les tarifs), juste avant la formule de fin ; voyez-le dans '
  + '« Voir l’aperçu ». Si le texte emploie déjà {{code_promo}}, pas de bloc : les variables {{code_promo}}, {{remise}}, '
  + '{{duree_remise}} et {{validite_code}} prennent les vraies valeurs du code. Seuls les codes actifs pour tous les '
  + 'parents ou pour les parents en essai sont proposés ; un parent qui l’a déjà utilisé, ou qui n’est pas en essai pour '
  + 'un code d’essai, ne le reçoit pas.';

/**
 * CODE CHOISI ⇒ CASE « PROMOTION » COCHÉE (OUI de Min's, 4622, 05/12/2026) : un code promo fait d'un mail de service un
 * mail commercial (règle du 19/11 : seulement aux parents qui ont accepté les offres). `true` = la case se coche d'elle-même
 * quand un code est choisi (l'admin peut encore la décocher) ; `false` = comportement d'avant.
 */
export const PROMOTION_AVEC_CODE = true;

/** `{ codePromo }` s'il est saisi, sinon rien : les appels sans code restent ceux d'avant. */
export const siCodePromo = (code) => (code && code.trim() ? { codePromo: code.trim() } : {});

const DUREES = {
  once: () => 'sur le premier mois',
  repeating: (c) => `pendant ${c.dureeMois} mois`,
  forever: () => 'tant que l’abonnement dure',
};

/** « ESSAI10 — 10 % de réduction sur le premier mois » : ce que l’admin voit dans la liste (Min’s 4631). */
export const libelleCodePromo = (c) => `${c.code} — ${c.pourcentage} % de réduction ${(DUREES[c.duree] ?? DUREES.once)(c)}`;

/** Un code envoyable : actif, avec une réduction, pas expiré ; `sansReserves` écarte ceux d'un parent précis (diffusion). */
export const estEnvoyable = (c, sansReserves = false, maintenant = new Date()) =>
  Boolean(c && c.actif && c.pourcentage > 0)
  && (!c.expireLe || new Date(c.expireLe) > maintenant)
  && !(sansReserves && c.portee === 'parent');

/**
 * Les codes ACTIFS de l'onglet « Codes promo », chargés seulement quand le message emploie une variable du code.
 * Une liste qui ne charge pas n'empêche rien : la saisie reste libre, et le serveur vérifie le code à l'envoi.
 */
/**
 * UN CODE POUR TOUS LES PARENTS — Camara, le 05/12/2026 : « un sélecteur de code promo, avec uniquement les codes qui
 * visent tous les parents, et actifs bien sûr ». Ni ceux d'un parent précis, ni ceux de certaines formules. Ceux des
 * parents en essai aussi (même jour) : le serveur ne les envoie qu'aux parents en essai.
 */
export const estPourTousLesParents = (c, maintenant = new Date()) =>
  estEnvoyable(c, true, maintenant) && ['tous', 'essai'].includes(c.portee ?? 'tous');

export const useCodesPromoActifs = (actif, sansReserves = false, pourTous = false) => {
  const [codes, setCodes] = useState([]);
  useEffect(() => {
    if (!actif || typeof getCodesPromo !== 'function') return undefined;
    let vivant = true;
    Promise.resolve()
      .then(() => getCodesPromo())
      .then((reponse) => {
        const liste = reponse?.data?.codes ?? [];
        if (vivant) setCodes(liste.filter((c) => (pourTous ? estPourTousLesParents(c) : estEnvoyable(c, sansReserves))));
      })
      .catch(() => { if (vivant) setCodes([]); });
    return () => { vivant = false; };
  }, [actif, sansReserves, pourTous]);
  return codes;
};
