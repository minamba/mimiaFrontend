/**
 * L'HISTORIQUE DES MAILS — Camara, le 06/12/2026 : quel mail est parti pour quel parent, et quand.
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import HistoriqueMails, { filtrerParCompte, libelleType } from '../components/HistoriqueMails';
import * as api from '../lib/api/adminApi';

jest.mock('../lib/api/adminApi', () => ({
  getHistoriqueMails: jest.fn(),
  getApercuHistoriqueMail: jest.fn(),
  supprimerHistoriqueMail: jest.fn(),
  viderHistoriqueMails: jest.fn(),
}));
jest.mock('../components/ApercuCourriel', () => ({ html }) => <div data-testid="apercu">{html}</div>);

const parents = [
  { id: 1, prenom: 'Djenny', nom: 'Libomi', mail: 'djenny@exemple.test', formule: 'Solo', etatCompte: 'refuse' },
  { id: 2, prenom: 'Camille', nom: 'Martin', mail: 'camille@exemple.test', formule: 'Duo', etatCompte: 'actif' },
];

const lignes = [
  { id: 11, dateEnvoi: '2026-12-05T09:00:00Z', destinataire: 'djenny@exemple.test', parentId: 1, sujet: 'Votre paiement', gabarit: 'diffusion', enCopie: false },
  { id: 12, dateEnvoi: '2026-12-04T09:00:00Z', destinataire: 'camille@exemple.test', parentId: 2, sujet: 'Le bilan de Léo', gabarit: 'bilan', enCopie: false },
];

beforeEach(() => {
  jest.clearAllMocks();
  api.getHistoriqueMails.mockResolvedValue({ data: { total: 2, lignes } });
  api.getApercuHistoriqueMail.mockResolvedValue({ data: '<html>Bonjour Djenny</html>' });
  api.supprimerHistoriqueMail.mockResolvedValue({});
  api.viderHistoriqueMails.mockResolvedValue({ data: { supprimees: 2 } });
});

test('le type se lit en clair, et le filtre par formule ou par état suit la page des parents', () => {
  expect(libelleType('bilan')).toBe('Bilan');
  expect(libelleType('inconnu')).toBe('inconnu');
  const parParent = new Map(parents.map((p) => [p.id, p]));
  expect(filtrerParCompte(lignes, parParent, 'Solo', '').map((l) => l.id)).toEqual([11]);
  expect(filtrerParCompte(lignes, parParent, '', 'actif').map((l) => l.id)).toEqual([12]);
  expect(filtrerParCompte(lignes, parParent, '', '').length).toBe(2);
});

test('les lignes montrent le parent, l’objet, la formule et l’état', async () => {
  render(<HistoriqueMails parents={parents} />);

  const ligne = (await screen.findByText('Votre paiement')).closest('tr');
  expect(within(ligne).getByText('Djenny Libomi')).toBeInTheDocument();
  expect(within(ligne).getByText('Solo')).toBeInTheDocument();
  expect(within(ligne).getByText('Paiement refusé')).toBeInTheDocument();
  expect(screen.getByText('Bilan')).toBeInTheDocument();
});

test('la recherche et les dates partent au serveur', async () => {
  render(<HistoriqueMails parents={parents} />);
  await screen.findByText('Votre paiement');

  fireEvent.change(screen.getByPlaceholderText(/Nom, prénom ou adresse/), { target: { value: 'libomi' } });
  fireEvent.change(screen.getByLabelText('Envoyé du'), { target: { value: '2026-12-01' } });

  await waitFor(() => expect(api.getHistoriqueMails).toHaveBeenLastCalledWith({ recherche: 'libomi', du: '2026-12-01', au: '' }));
});

test('aperçu, suppression d’une ligne, et tout supprimer', async () => {
  jest.spyOn(window, 'confirm').mockReturnValue(true);
  render(<HistoriqueMails parents={parents} />);
  const ligne = (await screen.findByText('Votre paiement')).closest('tr');

  fireEvent.click(within(ligne).getByRole('button', { name: 'Aperçu' }));
  expect(await screen.findByTestId('apercu')).toHaveTextContent('Bonjour Djenny');

  fireEvent.click(within(ligne).getByRole('button', { name: /Supprimer la ligne/ }));
  await waitFor(() => expect(screen.queryByText('Votre paiement')).not.toBeInTheDocument());
  expect(api.supprimerHistoriqueMail).toHaveBeenCalledWith(11);

  fireEvent.click(screen.getByRole('button', { name: 'Tout supprimer' }));
  await waitFor(() => expect(api.viderHistoriqueMails).toHaveBeenCalled());
  expect(await screen.findByText('Aucun courriel pour ces filtres.')).toBeInTheDocument();
});
