/**
 * L'HEURE OFFERTE POUR UN AVIS — Min's, le 07/12/2026 (5256) : formulaire sans note préremplie (envoi impossible sans
 * note), mention « 1 h de cours offerte » sous les seuls avis récompensés, bloc « Comment nous recueillons les avis ».
 */
import { fireEvent, render, screen } from '@testing-library/react';
import MonAvis from '../components/MonAvis';
import CarteAvis from '../components/CarteAvis';
import TousLesAvis from '../components/TousLesAvis';
import * as avisApi from '../lib/api/avisApi';

jest.mock('react-router-dom', () => ({
  Link: ({ to, children, ...reste }) => <a href={to} {...reste}>{children}</a>,
}));
jest.mock('react-redux', () => ({
  useDispatch: () => jest.fn(),
  useSelector: (choisir) => choisir({ auth: { authentifie: true } }),
}));
jest.mock('../lib/api/avisApi', () => ({
  getMonAvis: jest.fn(),
  deposerAvis: jest.fn(),
  retirerMonAvis: jest.fn(),
  getAvisPublics: jest.fn(),
}));

beforeEach(() => {
  jest.clearAllMocks();
  avisApi.getMonAvis.mockResolvedValue({ status: 204, data: '' });
  avisApi.deposerAvis.mockResolvedValue({ data: { note: 1, publie: false } });
});

test('aucune étoile cochée à l’ouverture, envoi impossible sans note', async () => {
  render(<MonAvis />);
  fireEvent.click(await screen.findByRole('button', { name: 'Donner mon avis' }));

  screen.getAllByRole('radio').forEach((r) => expect(r).not.toBeChecked());
  const envoyer = screen.getByRole('button', { name: /Envoyer mon avis/ });
  expect(envoyer).toBeDisabled();

  // Même en forçant l'envoi du formulaire (touche Entrée), rien ne part.
  fireEvent.submit(envoyer.closest('form'));
  expect(avisApi.deposerAvis).not.toHaveBeenCalled();
  expect(await screen.findByText('Choisissez une note de 1 à 5 étoiles.')).toBeInTheDocument();

  fireEvent.click(screen.getAllByRole('radio')[0]); // 1 étoile (son nom accessible englobe « Votre note »)
  expect(envoyer).not.toBeDisabled();
  fireEvent.click(envoyer);
  expect(avisApi.deposerAvis).toHaveBeenCalledWith(1, '', '');
});

test('la mention n’apparaît que sous un avis récompensé', () => {
  const base = { note: 4, commentaire: 'Bien', auteur: 'Camille (Parent)', date: '2026-12-07' };
  const { rerender } = render(<CarteAvis avis={{ ...base, recompense: true }} />);
  expect(screen.getByText('1 h de cours offerte en remerciement de cet avis')).toBeInTheDocument();

  rerender(<CarteAvis avis={{ ...base, recompense: false }} />);
  expect(screen.queryByText(/offerte en remerciement/)).not.toBeInTheDocument();
});

test('la page /avis explique comment les avis sont recueillis', async () => {
  avisApi.getAvisPublics.mockResolvedValue({
    data: {
      total: 2, moyenne: 3, repartition: [1, 0, 0, 0, 1],
      avis: [
        { id: 1, note: 5, auteur: 'A (Parent)', date: '2026-12-07', recompense: true },
        { id: 2, note: 1, auteur: 'B (Parent)', date: '2026-12-06', recompense: false },
      ],
    },
  });
  render(<TousLesAvis />);

  expect(await screen.findByRole('heading', { name: 'Comment nous recueillons les avis' })).toBeInTheDocument();
  expect(screen.getByText(/Les avis négatifs sont publiés/)).toBeInTheDocument();
  expect(screen.getByText(/1 h de cours est offerte pour tout avis, positif ou négatif/)).toBeInTheDocument();
  expect(await screen.findAllByText('1 h de cours offerte en remerciement de cet avis')).toHaveLength(1);
});
