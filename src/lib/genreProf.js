/**
 * LE GENRE D'UN PROFESSEUR, pour accorder les textes fixes de l'écran
 * (signalement #103 : « il dira toujours oui » écrit pour Lucía).
 *
 * MÊME TABLE QUE LE SERVEUR : `PromptsPedagogiques.ProfesseuresFemmes`
 * (SchoolWebApp/Services/Prompts/PromptsPedagogiques.cs), clé = l'avatar.
 * Un professeur ajouté là-bas doit l'être ici. Un absent (ou pas de matière
 * chargée) retombe sur le masculin, comme « Ton professeur ».
 */
const PROFESSEURES = new Set([
  'nora', // maths
  'marine', // anglais
  'ines', // SVT
  'lucia', // espagnol
  'giulia', // italien
  'lin', // chinois
  'elodie', // sanitaire et social
  'jeanne', // arts
  'camille', // philosophie
  'maelle', // conseillère d'orientation
]);

export const estUneProfesseure = (avatar) =>
  typeof avatar === 'string' && PROFESSEURES.has(avatar.trim().toLowerCase());

/** « il » ou « elle », selon l'avatar du professeur. */
export const pronomProf = (avatar) => (estUneProfesseure(avatar) ? 'elle' : 'il');
