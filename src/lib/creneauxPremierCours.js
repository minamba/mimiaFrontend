/**
 * LES CRÉNEAUX DU 1ER COURS (bandeau d'essai, point c, 12/12/2026).
 *
 * Correction d'Omar (R2) : ils dépendent de l'heure où le parent OUVRE la page, pas de son heure d'inscription.
 * - Avant 19 h 30 : les créneaux de ce soir encore à venir (17 h 30, 18 h 30, 19 h 30) + « demain ».
 * - À partir de 19 h 30 : 3 créneaux demain soir.
 * L'heure est celle du navigateur (parents en France : heure de Paris).
 */
const SOIR = [[17, 30], [18, 30], [19, 30]];
const DEMAIN_SEUL = [18, 30];

const a = (base, joursPlus, [h, m]) => {
  const d = new Date(base);
  d.setDate(d.getDate() + joursPlus);
  d.setHours(h, m, 0, 0);
  return d;
};

const heureTexte = (d) => `${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`;

export function creneauxPremierCours(maintenant = new Date()) {
  const limite = a(maintenant, 0, [19, 30]);

  if (maintenant < limite) {
    const ceSoir = SOIR
      .map((hm) => a(maintenant, 0, hm))
      .filter((d) => d > maintenant)
      .map((d) => ({ date: d, libelle: `Ce soir ${heureTexte(d)}` }));
    const demain = a(maintenant, 1, DEMAIN_SEUL);
    return [...ceSoir, { date: demain, libelle: `Demain ${heureTexte(demain)}` }];
  }

  return SOIR.map((hm) => {
    const d = a(maintenant, 1, hm);
    return { date: d, libelle: `Demain ${heureTexte(d)}` };
  });
}
