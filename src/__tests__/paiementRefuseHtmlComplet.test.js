import { trouverModele } from '../testUtils/deplierThemes';
import { act, fireEvent, render, screen } from '@testing-library/react';
import Diffusion from '../components/Diffusion';
import * as api from '../lib/api/adminApi';
import { MARQUEUR_HTML_COMPLET } from '../lib/htmlComplet';

jest.mock('../lib/api/adminApi');

/**
 * LE COURRIEL AUTOMATIQUE « PAIEMENT REFUSÉ » ACCEPTE LE HTML COMPLET (Min's, 04/12/2026 : maquette de Slimane).
 * Les autres courriels automatiques restent en mode texte.
 */

const HTML = '<!DOCTYPE html><html><body><a href="{{lienReglement}}">Régler maintenant</a></body></html>';

const AUTOMATIQUES = [
  { id: 13, nature: 'Automatique', code: 'PRELEVEMENT_REFUSE', nom: 'Paiement refusé', actif: true, supprimable: false },
  { id: 2, nature: 'Automatique', code: 'RELANCE', nom: 'Relance', actif: false, supprimable: true },
  { id: 40, nature: 'Automatique', code: 'ESSAI_NON_COMMENCE', nom: 'Essai non commencé A', actif: true, supprimable: false },
  { id: 41, nature: 'Automatique', code: 'ESSAI_NON_COMMENCE_SANS_ENFANT', nom: 'Essai non commencé B', actif: true, supprimable: false },
];

const detail = (resume) => ({
  ...resume, description: '', sujet: 'Votre prélèvement n’a pas pu être effectué', titre: 'Votre paiement n’est pas passé',
  texte: 'Bonjour {{prenom}},', images: [], documents: [], frequence: 'Aucune', dateModification: '2026-12-04T03:04:00Z',
});

beforeEach(() => {
  api.getEtatDiffusion.mockResolvedValue({ data: { enCours: false } });
  api.getModelesMail.mockImplementation((nature) => Promise.resolve({ data: nature === 'Automatique' ? AUTOMATIQUES : [] }));
  api.getModeleMail.mockImplementation((id) => Promise.resolve({ data: detail(AUTOMATIQUES.find((m) => m.id === id)) }));
  api.modifierModeleMail.mockResolvedValue({ data: { dateModification: '2026-12-04T03:05:00Z' } });
  api.getDestinatairesDiffusion.mockResolvedValue({ data: { nombre: 0 } });
  api.getGroupesDiffusion.mockResolvedValue({ data: [] });
});

afterEach(() => jest.useRealTimers());

const ouvrir = async (nom) => {
  render(<Diffusion nombreParents={3} />);
  fireEvent.click(await screen.findByRole('tab', { name: 'Automatique' }));
  fireEvent.click(await trouverModele(new RegExp(`^${nom}`)));
  await screen.findByLabelText('Objet du message');
};

test('« Paiement refusé » propose « HTML complet » et enregistre le HTML avec son marqueur', async () => {
  await ouvrir('Paiement refusé');

  const caseHtml = screen.getByRole('checkbox', { name: 'HTML complet' });
  fireEvent.click(caseHtml);
  expect(caseHtml).toBeChecked();

  jest.useFakeTimers();
  fireEvent.change(screen.getByLabelText('HTML du courriel'), { target: { value: HTML } });
  await act(async () => { jest.advanceTimersByTime(800); });

  expect(api.modifierModeleMail).toHaveBeenLastCalledWith(
    13, expect.objectContaining({ texte: `${HTML}\n${MARQUEUR_HTML_COMPLET}` }),
  );
});

test('les autres courriels automatiques restent sans « HTML complet »', async () => {
  await ouvrir('Relance');
  expect(screen.queryByRole('checkbox', { name: 'HTML complet' })).not.toBeInTheDocument();
});

test.each(['Essai non commencé A', 'Essai non commencé B'])('« %s » (07/12/2026) garde le HTML complet de son template', async (nom) => {
  api.getModeleMail.mockImplementation((i) => Promise.resolve({
    data: { ...detail(AUTOMATIQUES.find((m) => m.id === i)), texte: `${HTML}
${MARQUEUR_HTML_COMPLET}` },
  }));
  await ouvrir(nom);
  expect(screen.getByRole('checkbox', { name: 'HTML complet' })).toBeChecked();
  expect(screen.getByLabelText('HTML du courriel')).toHaveValue(HTML);
});
