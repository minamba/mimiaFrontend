/**
 * « CHOISIR MON CHAPITRE » (30/11/2026) — le message que la fenêtre envoie au professeur. JUMEAU de
 * `SchoolWebApp.Domain.Models.ChoixDuChapitre.Message` côté serveur : les deux se modifient ENSEMBLE. « change de
 * chapitre » est reconnu par le détecteur de changement d'exercice (lib/changementDExercice.js et son jumeau C#).
 */
export const DEBUT_CHOIX_CHAPITRE = 'Je change de chapitre : je veux travailler sur « ';

export const messageDuChapitre = (chapitre) => `${DEBUT_CHOIX_CHAPITRE}${String(chapitre ?? '').trim()} ».`;

/** Le chapitre d'un message envoyé par la fenêtre, ou null. */
export function chapitreDuMessage(message) {
  const m = /^\s*Je change de chapitre\s*:\s*je veux travailler sur\s*«\s*([^»]{2,200}?)\s*»/i.exec(message ?? '');
  return m ? m[1].trim() : null;
}

/**
 * La notion de la dernière fiche écrite par le professeur (« [FICHE] notion: La guerre du Vietnam … »), ou null : c'est
 * le chapitre travaillé la dernière fois, affiché dans la pastille tant que l'enfant n'en a pas choisi un autre.
 */
export function chapitreDeLaDerniereFiche(messages) {
  for (let i = (messages?.length ?? 0) - 1; i >= 0; i -= 1) {
    const m = messages[i];
    if (m?.role !== 'assistant' || !m.contenu?.includes('[FICHE]')) continue;
    const notion = /\[FICHE\][\s\S]*?notion\s*:\s*([^\n[]+?)\s*(?:domaine\s*:|etat\s*:|contenu\s*:|\n|\[)/i.exec(m.contenu);
    if (notion) return notion[1].trim();
  }
  return null;
}
