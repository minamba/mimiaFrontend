/**
 * LE LIEN DE PARRAINAGE PARTAGEABLE — Min's (Telegram 6391), le 11/12/2026, sur la proposition de Slimane.
 *
 * Le parent partage `https://mimia.fr/?parrain=CODE`. Le visiteur qui arrive avec ce lien, sur N'IMPORTE QUELLE page,
 * garde le code 30 jours (localStorage) : la pastille de l'accueil le salue, et la case du code de /tarifs est
 * pré-remplie. Un code mal formé est ignoré sans rien dire ; l'existence du code, elle, n'est vérifiée que par le
 * serveur (à /tarifs, connecté).
 */

export const CLE_PARRAIN = 'mimia-parrain';
export const DUREE_PARRAIN_MS = 30 * 24 * 60 * 60 * 1000;
export const ORIGINE_LIEN = 'https://mimia.fr';

/**
 * Les codes de parrainage du serveur (CodesPromoRepository.CodeDeParrainageAsync) : 2 à 8 lettres tirées du prénom, un
 * tiret, 4 signes de l'alphabet sans 0/O/1/I/L (« ELODIE-7KQ2 »). On accepte large (A-Z0-9 pour le suffixe), mais rien
 * d'autre : un lien abîmé ou trafiqué ne doit rien écrire.
 */
const FORME_CODE = /^[A-Z]{2,8}-[A-Z0-9]{4}$/;

/** Le code nettoyé (espaces retirés, majuscules), ou '' s'il n'a pas la forme d'un code de parrainage. */
export function normaliserCodeParrain(brut) {
  const code = String(brut ?? '').replace(/\s+/g, '').toUpperCase();
  return FORME_CODE.test(code) ? code : '';
}

/** Le lien à partager pour ce code, ou '' sans code valable. */
export function lienDeParrainage(code) {
  const propre = normaliserCodeParrain(code);
  return propre ? `${ORIGINE_LIEN}/?parrain=${encodeURIComponent(propre)}` : '';
}

/** Le texte du partage (validé par Min's) ; le pourcentage vient des réglages du parrainage. */
export function texteDePartage(pourcentageFilleul) {
  const y = Number(pourcentageFilleul) > 0 ? Number(pourcentageFilleul) : 10;
  return `Je te recommande mimia, un prof particulier pour nos enfants. Avec mon lien : −${y} % sur ton 1er mois après l'essai gratuit.`;
}

function stockage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Retient le code 30 jours à partir de maintenant. Un code mal formé n'écrit rien. */
export function memoriserParrain(brut, maintenant = Date.now()) {
  const code = normaliserCodeParrain(brut);
  const s = stockage();
  if (!code || !s) return '';
  try {
    s.setItem(CLE_PARRAIN, JSON.stringify({ code, jusqua: maintenant + DUREE_PARRAIN_MS }));
  } catch {
    return '';
  }
  return code;
}

/** Le code retenu, ou '' (absent, expiré, illisible : l'entrée abîmée ou périmée est effacée). */
export function parrainMemorise(maintenant = Date.now()) {
  const s = stockage();
  if (!s) return '';
  try {
    const brut = s.getItem(CLE_PARRAIN);
    if (!brut) return '';
    const { code, jusqua } = JSON.parse(brut) ?? {};
    const propre = normaliserCodeParrain(code);
    if (propre && Number(jusqua) > maintenant) return propre;
    s.removeItem(CLE_PARRAIN);
  } catch {
    try { s.removeItem(CLE_PARRAIN); } catch { /* rien */ }
  }
  return '';
}

export function oublierParrain() {
  try { stockage()?.removeItem(CLE_PARRAIN); } catch { /* rien */ }
}

/** Au chargement du site : `?parrain=CODE` dans l'adresse → retenu. Absent ou mal formé → rien ne change. */
export function capterParrainDeLAdresse(recherche, maintenant = Date.now()) {
  try {
    const brut = new URLSearchParams(recherche ?? '').get('parrain');
    return brut ? memoriserParrain(brut, maintenant) : '';
  } catch {
    return '';
  }
}

/**
 * PARTAGER LE LIEN. Téléphone ou tablette : le menu de partage NATIF (SMS, WhatsApp, Messenger, mail… tout ce que le
 * parent a installé). Sans `navigator.share` (la plupart des ordinateurs), ou s'il échoue : copie DU LIEN dans le
 * presse-papiers (« Copier le lien »). Le parent qui ferme le menu de partage n'a aucun message.
 *
 * Rend 'partage' | 'copie' | 'annule' | 'echec'.
 */
export async function partagerLienParrain({ code, pourcentageFilleul, nav = window.navigator } = {}) {
  const url = lienDeParrainage(code);
  if (!url) return 'echec';
  const text = texteDePartage(pourcentageFilleul);

  if (nav && typeof nav.share === 'function') {
    try {
      await nav.share({ title: 'mimia', text, url });
      return 'partage';
    } catch (e) {
      if (e?.name === 'AbortError') return 'annule';
      // Partage refusé par le navigateur (NotAllowedError, données refusées…) : on retombe sur la copie.
    }
  }

  try {
    await nav.clipboard.writeText(url);
    return 'copie';
  } catch {
    return 'echec';
  }
}
