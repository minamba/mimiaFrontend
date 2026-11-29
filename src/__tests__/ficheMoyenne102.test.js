import { noteMoyenne, videFragiles } from '../components/FicheEleve';

// SIGNALEMENT #102 : « Maîtrise moyenne 91 % sur 6 compétences » alors que la
// moyenne ne portait que sur la seule compétence vue deux fois.
describe('#102 fiche : la moyenne dit sur quoi elle porte', () => {
  test('1 assise sur 6 observées', () => {
    expect(noteMoyenne(1, 6)).toBe(
      'sur 1 compétence vue au moins deux fois (5 autres à confirmer)'
    );
  });

  test('toutes assises : pas de reste', () => {
    expect(noteMoyenne(3, 3)).toBe('sur 3 compétences vues au moins deux fois');
  });

  test('points fragiles vides mais notions faibles à confirmer', () => {
    const aConfirmer = [{ score: 0.4 }, { score: 0.4 }, { score: 0.65 }];
    expect(videFragiles(aConfirmer, null)).toBe(
      "Aucune lacune confirmée pour l'instant, mais 2 notions à surveiller : voir « À confirmer » plus bas."
    );
  });

  test('rien de faible : message d’origine', () => {
    expect(videFragiles([{ score: 0.7 }], null)).toBe("Aucune lacune identifiée pour l'instant.");
    expect(videFragiles([], 'Espagnol')).toBe('Aucune lacune identifiée en Espagnol.');
  });
});
