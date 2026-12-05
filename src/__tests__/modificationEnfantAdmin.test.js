import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import CreationEnfantAdmin, { champsDuProfil } from '../components/CreationEnfantAdmin';
import {
  getProfilEleveAdmin, modifierProfilEleveAdmin, definirEtablissementEnfantAdmin,
} from '../lib/api/adminApi';

/*
 * MODIFIER UN ENFANT DEPUIS L'ADMINISTRATION — Camara, le 05/12/2026 : « que la modification d'un enfant dans l'admin
 * soit comme dans la vue parent, pour que je puisse tout modifier ».
 */
jest.mock('react-redux', () => ({
  useDispatch: () => jest.fn(),
  useSelector: (choisir) => choisir({
    referentiel: {
      niveaux: [
        { id: 3, code: 'CM1', libelle: 'CM1', cycle: 'Primaire', lv2Possible: false, ordre: 4 },
        { id: 9, code: 'TROISIEME', libelle: '3e', cycle: 'Collège', lv2Possible: true, ordre: 9 },
      ],
      academies: [{ id: 1, nom: 'Paris', zone: 'C' }],
    },
  }),
}));
jest.mock('../lib/api/adminApi', () => ({
  creerEnfantPourParent: jest.fn(),
  definirEtablissementEnfantAdmin: jest.fn(),
  getProfilEleveAdmin: jest.fn(),
  modifierProfilEleveAdmin: jest.fn(),
}));
jest.mock('../lib/api/elevesApi', () => ({ chercherEtablissements: jest.fn() }));
jest.mock('../lib/storage/modeTest', () => ({
  ...jest.requireActual('../lib/storage/modeTest'),
  useBesoinsParticuliers: () => true,
}));

const bilal = {
  id: 40, prenom: 'Bilal', nom: 'Camara', age: 14, sexe: 2, avatar: '', niveauScolaireId: 9, niveauLibelle: '3e',
  academieId: 1, lv2Espagnol: true, langues: [], specialites: [],
  etablissementUai: '0911234A', etablissementLibelle: 'Collège des Pyramides', etablissementCommune: 'Evry-Courcouronnes',
  besoinsParticuliers: ['DYSLEXIE'], ecranAdapte: true,
};

beforeEach(() => jest.clearAllMocks());

test('le profil se relit comme le parent le remplit', () => {
  const champs = champsDuProfil(bilal);
  expect(champs.sexe).toBe('2');
  expect(champs.niveauScolaireId).toBe('9');
  expect(champs.etablissement).toEqual({ uai: '0911234A', nom: 'Collège des Pyramides', commune: 'Evry-Courcouronnes' });
  expect(champs.besoins).toEqual({ besoins: ['DYSLEXIE'], ecranAdapte: true });
});

test('la fenêtre s’ouvre sur le profil complet, et enregistre tout par la route du profil', async () => {
  getProfilEleveAdmin.mockResolvedValue({ data: bilal });
  modifierProfilEleveAdmin.mockResolvedValue({ data: { ...bilal, prenom: 'Bilel' } });
  const onModifie = jest.fn();
  const onFermer = jest.fn();
  render(<CreationEnfantAdmin eleveId={40} onModifie={onModifie} onFermer={onFermer} />);

  expect(await screen.findByRole('dialog', { name: 'Modifier le profil de Bilal' })).toBeInTheDocument();
  expect(screen.getByLabelText('Prénom')).toHaveValue('Bilal');
  expect(screen.getByLabelText('Classe')).toHaveValue('9');
  expect(screen.getByText('Collège des Pyramides')).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText('Prénom'), { target: { value: 'Bilel' } });
  fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

  await waitFor(() => expect(onModifie).toHaveBeenCalled());
  expect(modifierProfilEleveAdmin).toHaveBeenCalledWith(40, expect.objectContaining({
    id: 40, prenom: 'Bilel', nom: 'Camara', age: 14, sexe: 2, niveauScolaireId: 9, academieId: 1,
    lv2Espagnol: true, besoinsParticuliers: ['DYSLEXIE'], ecranAdapte: true,
  }));
  // L'établissement n'a pas changé : sa route n'est pas appelée.
  expect(definirEtablissementEnfantAdmin).not.toHaveBeenCalled();
  expect(onFermer).toHaveBeenCalled();
});

test('un refus du serveur s’affiche, la fenêtre reste ouverte', async () => {
  getProfilEleveAdmin.mockResolvedValue({ data: bilal });
  modifierProfilEleveAdmin.mockRejectedValue({ response: { data: { message: 'Cette classe ne peut pas être choisie.' } } });
  const onFermer = jest.fn();
  render(<CreationEnfantAdmin eleveId={40} onFermer={onFermer} />);

  fireEvent.click(await screen.findByRole('button', { name: 'Enregistrer' }));

  expect(await screen.findByText('Cette classe ne peut pas être choisie.')).toBeInTheDocument();
  expect(onFermer).not.toHaveBeenCalled();
});
