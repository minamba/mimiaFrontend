import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import CalendrierPublications, { joursAffiches, cleJour } from './CalendrierPublications';
import { ajouterPublication, getCalendrier, importerCalendrier, modifierPublication } from '../lib/api/reseauxApi';

jest.mock('../lib/api/reseauxApi', () => ({
  getCalendrier: jest.fn(), ajouterPublication: jest.fn(), modifierPublication: jest.fn(), importerCalendrier: jest.fn(),
}));

const pub = (id, prevuLe, statut, titre, extra = {}) => ({
  id, code: `IG-0${id}`, reseau: 'instagram', format: 'reel', titre, prevuLe, statut, notes: null, lien: null, idExterne: null, publieLe: null, ...extra,
});

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 7, 10, 0), doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'nextTick', 'queueMicrotask'] });
  jest.clearAllMocks();
});
afterEach(() => jest.useRealTimers());

test('jours affichés : 6 semaines du lundi pour le mois, 7 jours du lundi au dimanche pour la semaine', () => {
  const mois = joursAffiches('mois', new Date(2026, 11, 7));
  expect(mois).toHaveLength(42);
  expect(cleJour(mois[0])).toBe('2026-11-30');
  const semaine = joursAffiches('semaine', new Date(2026, 11, 10));
  expect(cleJour(semaine[0])).toBe('2026-12-07');
  expect(cleJour(semaine[6])).toBe('2026-12-13');
});

test('mois : pastilles par statut, fiche au clic, lien du publié, changement de statut', async () => {
  getCalendrier.mockResolvedValue({ data: { publications: [
    pub(1, '2026-12-08T18:00', 'prevu', 'La dictée sans larmes'),
    pub(2, '2026-12-09T12:30', 'publie', 'Trois astuces maths', { lien: 'https://www.instagram.com/p/abc/' }),
    pub(3, '2026-12-10T18:00', 'annule', 'Coulisses'),
  ] } });
  modifierPublication.mockImplementation((id, c) => Promise.resolve({ data: { ...pub(1, '2026-12-08T18:00', c.statut, 'La dictée sans larmes') } }));

  render(<CalendrierPublications />);
  expect(await screen.findByText('La dictée sans larmes')).toBeInTheDocument();
  expect(getCalendrier).toHaveBeenCalledWith('2026-11-30', '2027-01-10');
  expect(screen.getByText('Décembre 2026')).toBeInTheDocument();

  expect(screen.getByText('La dictée sans larmes').closest('button').className).toMatch(/cal__pastille--prevu/);
  expect(screen.getByText('Coulisses').closest('button').className).toMatch(/cal__pastille--annule/);
  expect(screen.getByText('La dictée sans larmes').closest('[data-jour]').getAttribute('data-jour')).toBe('2026-12-08');

  fireEvent.click(screen.getByText('Trois astuces maths'));
  const fiche = screen.getByRole('region', { name: 'Fiche de la publication' });
  expect(within(fiche).getByText('Voir la publication ↗').getAttribute('href')).toBe('https://www.instagram.com/p/abc/');

  fireEvent.click(screen.getByText('La dictée sans larmes'));
  fireEvent.click(within(screen.getByRole('group', { name: 'Changer le statut' })).getByText('Prêt'));
  await waitFor(() => expect(modifierPublication).toHaveBeenCalledWith(1, { statut: 'pret' }));
  await waitFor(() => expect(screen.getByText('La dictée sans larmes', { selector: '.cal__titre-pub' }).closest('button').className).toMatch(/--pret/));
});

test('précédent / suivant / Aujourd’hui et vue Semaine rechargent la bonne période', async () => {
  getCalendrier.mockResolvedValue({ data: { publications: [] } });
  render(<CalendrierPublications />);
  await screen.findByText('Décembre 2026');
  fireEvent.click(screen.getByLabelText('Suivant'));
  expect(await screen.findByText('Janvier 2027')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Aujourd’hui'));
  expect(await screen.findByText('Décembre 2026')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Semaine'));
  expect(await screen.findByText('Semaine du 7 décembre au 13 décembre 2026')).toBeInTheDocument();
  await waitFor(() => expect(getCalendrier).toHaveBeenLastCalledWith('2026-12-07', '2026-12-13'));
  fireEvent.click(screen.getByLabelText('Précédent'));
  await waitFor(() => expect(getCalendrier).toHaveBeenLastCalledWith('2026-11-30', '2026-12-06'));
});

test('+ Ajouter : formulaire, lien non https refusé, puis envoi', async () => {
  getCalendrier.mockResolvedValue({ data: { publications: [] } });
  ajouterPublication.mockImplementation((c) => Promise.resolve({ data: pub(9, c.prevuLe, c.statut, c.titre) }));
  render(<CalendrierPublications />);
  await screen.findByText('Décembre 2026');
  fireEvent.click(screen.getByText('+ Ajouter'));
  const form = screen.getByRole('form', { name: 'Ajouter une publication' });
  fireEvent.change(within(form).getByLabelText('Titre'), { target: { value: 'Nouveau reel' } });
  fireEvent.change(within(form).getByLabelText('Date'), { target: { value: '2026-12-15' } });
  fireEvent.change(within(form).getByLabelText('Lien (une fois publié)'), { target: { value: 'javascript:alert(1)' } });
  fireEvent.click(within(form).getByText('Enregistrer'));
  expect(await screen.findByText('Le lien doit commencer par https://')).toBeInTheDocument();
  expect(ajouterPublication).not.toHaveBeenCalled();
  fireEvent.change(within(form).getByLabelText('Lien (une fois publié)'), { target: { value: '' } });
  fireEvent.click(within(form).getByText('Enregistrer'));
  await waitFor(() => expect(ajouterPublication).toHaveBeenCalledWith(expect.objectContaining({ titre: 'Nouveau reel', prevuLe: '2026-12-15T18:00', statut: 'prevu' })));
  expect(await screen.findByText('Nouveau reel', { selector: '.cal__titre-pub' })).toBeInTheDocument();
});

test('import CSV : envoie le texte et affiche le bilan', async () => {
  getCalendrier.mockResolvedValue({ data: { publications: [] } });
  importerCalendrier.mockResolvedValue({ data: { ajoutees: 3, misesAJour: 0, ignorees: 1, remarques: [] } });
  render(<CalendrierPublications />);
  await screen.findByText('Décembre 2026');
  const fichier = new File(['id;date;titre\nIG-01;2026-12-08;A'], 'calendrier.csv', { type: 'text/csv' });
  fichier.text = () => Promise.resolve('id;date;titre\nIG-01;2026-12-08;A');
  fireEvent.change(screen.getByTestId('import-csv'), { target: { files: [fichier] } });
  expect(await screen.findByText(/3 ajoutée\(s\), 0 mise\(s\) à jour, 1 écartée\(s\)/)).toBeInTheDocument();
  expect(importerCalendrier).toHaveBeenCalledWith('id;date;titre\nIG-01;2026-12-08;A');
});
