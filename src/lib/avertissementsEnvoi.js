/**
 * LES AVERTISSEMENTS DE L'ÉCRAN D'ENVOI — Min's, le 13/12/2026 (oui 7231, point 6) : avant un envoi manuel ou une
 * diffusion, chaque destinataire qui a « déjà reçu ce modèle » ou à qui « un mail est déjà parti aujourd'hui » est
 * signalé, et l'admin peut l'exclure en un clic. Aucun blocage : c'est l'admin qui décide.
 *
 * Les dates arrivent du serveur en UTC (sans fuseau) ; elles s'affichent à l'heure de Paris.
 */

const FUSEAU = 'Europe/Paris';

const enDate = (valeur) => {
  if (!valeur) return null;
  const texte = String(valeur);
  // Une date sans fuseau du serveur est de l'UTC.
  const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(texte) ? texte : `${texte}Z`);
  return Number.isNaN(d.getTime()) ? null : d;
};

const jourParis = (d) => d.toLocaleDateString('fr-FR', { timeZone: FUSEAU, day: '2-digit', month: '2-digit' });
const heureParis = (d) => d.toLocaleTimeString('fr-FR', { timeZone: FUSEAU, hour: '2-digit', minute: '2-digit' });
const cleJour = (d) => d.toLocaleDateString('fr-FR', { timeZone: FUSEAU, year: 'numeric', month: '2-digit', day: '2-digit' });

/** Les phrases d'avertissement d'un destinataire : « déjà reçu ce modèle le JJ/MM », « un mail lui est déjà parti… ». */
export function phrasesAvertissement(parent, maintenant = new Date()) {
  const phrases = [];
  const modele = enDate(parent?.modeleRecuLe);
  if (modele) phrases.push(`déjà reçu ce modèle le ${jourParis(modele)}`);

  const dernier = enDate(parent?.dernierMailLe);
  if (dernier) {
    phrases.push(cleJour(dernier) === cleJour(maintenant)
      ? `un mail lui est déjà parti aujourd’hui (${heureParis(dernier)})`
      : `un mail lui est déjà parti le ${jourParis(dernier)} à ${heureParis(dernier)}`);
  }

  return phrases;
}

/** Le nom affiché d'un destinataire averti. */
export const nomAverti = (parent) => (parent?.prenom ? `${parent.prenom} (${parent.mail})` : parent?.mail ?? '');
