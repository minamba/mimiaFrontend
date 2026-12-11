/**
 * LES POPUPS À LA CONNEXION — Min's, le 11/12/2026 (Telegram 6551). Cas figés F1 à F8 du compte rendu.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useSelector } from 'react-redux';
import PopupConnexion, { TextePopup, lienInterne } from '../components/PopupConnexion';
import PopupsAdmin from '../components/PopupsAdmin';
import {
  envoyerPopup, getEnfantsPourPopup, getEnvoisPopup, getModelesPopup, getPopupsAAfficher, marquerPopupVue,
} from '../lib/api/popupsApi';
import { sessionEleve } from '../lib/storage/sessionEleve';
import { CLE_VUE_PARENT } from '../lib/storage/vueParent';

jest.mock('react-redux', () => ({ useSelector: jest.fn() }));
let mockChemin = '/eleves';
jest.mock('react-router-dom', () => ({
  Link: ({ to, children, ...reste }) => <a href={to} {...reste}>{children}</a>,
  useLocation: () => ({ pathname: mockChemin }),
}));
jest.mock('../lib/storage/sessionEleve', () => ({ sessionEleve: jest.fn(() => null) }));
jest.mock('../lib/api/popupsApi', () => ({
  getPopupsAAfficher: jest.fn(),
  marquerPopupVue: jest.fn(() => Promise.resolve()),
  getModelesPopup: jest.fn(),
  creerModelePopup: jest.fn(),
  modifierModelePopup: jest.fn(),
  supprimerModelePopup: jest.fn(),
  getEnfantsPourPopup: jest.fn(),
  envoyerPopup: jest.fn(),
  getEnvoisPopup: jest.fn(),
  getEnvoiPopup: jest.fn(),
  retirerEnvoiPopup: jest.fn(),
}));

const connecte = (authentifie = true) =>
  useSelector.mockImplementation((choix) => choix({ auth: { authentifie, loading: false } }));

const DEUX = [
  { id: 7, titre: 'La plus ancienne', texte: 'Bonjour Alice', boutonLibelle: 'Voir les tarifs', boutonLien: '/tarifs' },
  { id: 9, titre: 'La suivante', texte: 'Deuxième', boutonLibelle: null, boutonLien: null },
];

beforeEach(() => {
  jest.clearAllMocks();
  sessionStorage.clear();
  mockChemin = '/eleves';
  sessionEleve.mockReturnValue(null);
  getPopupsAAfficher.mockResolvedValue({ data: DEUX });
});

describe('PopupConnexion', () => {
  test('F1 parent : une à la fois, la plus ancienne d’abord ; « vue » à la fermeture puis la suivante', async () => {
    connecte();
    render(<PopupConnexion />);
    expect(await screen.findByRole('heading', { name: 'La plus ancienne' })).toBeInTheDocument();
    expect(screen.queryByText('La suivante')).not.toBeInTheDocument();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    await waitFor(() => expect(marquerPopupVue).toHaveBeenCalledWith(7));
    expect(await screen.findByRole('heading', { name: 'La suivante' })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(marquerPopupVue).toHaveBeenCalledWith(9));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('F2 le bouton du message est un lien interne, et le suivre la marque vue', async () => {
    connecte();
    render(<PopupConnexion />);
    const lien = await screen.findByRole('link', { name: 'Voir les tarifs' });
    expect(lien).toHaveAttribute('href', '/tarifs');
    fireEvent.click(lien);
    await waitFor(() => expect(marquerPopupVue).toHaveBeenCalledWith(7));
  });

  test('F3 enfant connecté : l’appel part aussi (le serveur rend SES popups)', async () => {
    connecte(false);
    sessionEleve.mockReturnValue({ eleveId: 11 });
    render(<PopupConnexion />);
    expect(await screen.findByRole('heading', { name: 'La plus ancienne' })).toBeInTheDocument();
    expect(getPopupsAAfficher).toHaveBeenCalledTimes(1);
  });

  test('F4 vue parent admin : ni appel ni fenêtre', async () => {
    connecte();
    sessionStorage.setItem(CLE_VUE_PARENT, JSON.stringify({
      billet: 'b', parentId: 1, expire: new Date(Date.now() + 3600_000).toISOString(),
    }));
    render(<PopupConnexion />);
    await act(async () => { await Promise.resolve(); });
    expect(getPopupsAAfficher).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('F4b sur les pages /admin : ni appel ni fenêtre (l’admin y travaille)', async () => {
    connecte();
    mockChemin = '/admin';
    render(<PopupConnexion />);
    await act(async () => { await Promise.resolve(); });
    expect(getPopupsAAfficher).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('F5 personne de connecté, ou panne du serveur : rien', async () => {
    connecte(false);
    const { unmount } = render(<PopupConnexion />);
    expect(getPopupsAAfficher).not.toHaveBeenCalled();
    unmount();

    connecte();
    getPopupsAAfficher.mockRejectedValue(new Error('panne'));
    render(<PopupConnexion />);
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('Mise en forme et lien', () => {
  test('F6 gras, paragraphes, retours à la ligne ; aucun HTML interprété', () => {
    const { container } = render(<TextePopup texte={'Un **mot** fort\nligne 2\n\n<img src=x onerror=alert(1)>'} />);
    // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access -- balises de mise en forme, sans rôle
    expect(container.querySelectorAll('p')).toHaveLength(2);
    // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access
    expect(container.querySelector('strong')).toHaveTextContent('mot');
    // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access
    expect(container.querySelector('br')).not.toBeNull();
    // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access
    expect(container.querySelector('img')).toBeNull();
    expect(container).toHaveTextContent('<img src=x onerror=alert(1)>');
  });

  test('F7 lien interne seulement', () => {
    expect(lienInterne('/tarifs')).toBe(true);
    expect(lienInterne('https://ailleurs.example')).toBe(false);
    expect(lienInterne('//ailleurs.example')).toBe(false);
    // eslint-disable-next-line no-script-url -- c'est justement le lien qu'on refuse
    expect(lienInterne('javascript:alert(1)')).toBe(false);
    expect(lienInterne('tarifs')).toBe(false);
  });
});

describe('PopupsAdmin', () => {
  test('F8 envoi à un parent et aux enfants cochés (un décoché), avec date de fin', async () => {
    getModelesPopup.mockResolvedValue({ data: [{ id: 3, nom: 'Noël', titre: 'Joyeux Noël', texte: 'Bonjour {{prenom}}' }] });
    getEnvoisPopup.mockResolvedValue({ data: [] });
    getEnfantsPourPopup.mockResolvedValue({ data: [{ id: 11, prenom: 'Léa' }, { id: 12, prenom: 'Tom' }] });
    envoyerPopup.mockResolvedValue({ data: { id: 1, destinataires: 2 } });
    jest.spyOn(window, 'confirm').mockReturnValue(true);

    render(<PopupsAdmin parents={[{ id: 1, prenom: 'Alice', nom: 'Test', mail: 'alice@exemple.invalid' }]} />);
    await waitFor(() => expect(getModelesPopup).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('tab', { name: 'Envoyer' }));

    fireEvent.change(await screen.findByLabelText('Modèle'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Parent'), { target: { value: '1' } });
    fireEvent.click(await screen.findByLabelText('Tom'));
    fireEvent.change(screen.getByLabelText(/Date de fin/), { target: { value: '2027-01-15T18:00' } });

    // l'aperçu remplace les variables par des prénoms d'exemple
    fireEvent.click(screen.getByRole('button', { name: 'Aperçu' }));
    expect(screen.getByRole('heading', { name: 'Joyeux Noël' })).toBeInTheDocument();
    expect(screen.getByText('Bonjour Camille')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));

    fireEvent.click(screen.getByRole('button', { name: 'Envoyer' }));
    await waitFor(() => expect(envoyerPopup).toHaveBeenCalledWith({
      modeleId: 3,
      cible: 'parent',
      parentId: 1,
      eleveIds: [11],
      finLe: new Date('2027-01-15T18:00').toISOString(),
    }));
    expect(await screen.findByText(/Popup envoyée à 2 destinataire/)).toBeInTheDocument();
  });
});
