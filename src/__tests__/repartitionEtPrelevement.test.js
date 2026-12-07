/**
 * MON FORFAIT, 07/12/2026 (Camara) : le prochain prélèvement justifié (cas Graa) et la répartition des heures choisie
 * par le parent.
 */
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ProchainPrelevement, RepartitionHeures } from '../components/Quota';
import { repartirHeures } from '../lib/api/abonnementApi';

jest.mock('react-router-dom', () => ({
  Link: ({ children }) => children,
  useNavigate: () => jest.fn(),
  useLocation: () => ({ search: '' }),
}), { virtual: true });
jest.mock('../lib/api/abonnementApi', () => ({ repartirHeures: jest.fn() }));

test('prélèvement des Graa : 117,70 € et le détail du prorata', () => {
  render(
    <ProchainPrelevement
      facture={{
        montantCentimes: 11770,
        le: '2027-01-06T10:00:00Z',
        remiseCentimes: 0,
        avoirCentimes: 0,
        lignes: [
          { nature: 'complement', formule: 'Duo', montantCentimes: 6682, du: '2026-12-07', au: '2027-01-06' },
          { nature: 'deduction', formule: 'Starter', montantCentimes: -1902, du: '2026-12-07', au: '2027-01-06' },
          { nature: 'formule', formule: 'Duo', montantCentimes: 6990, du: '2027-01-06', au: '2027-02-06' },
        ],
      }}
    />,
  );
  expect(screen.getAllByText(/117,70/).length).toBeGreaterThan(0);
  expect(screen.getByText('Pourquoi ce montant ?')).toBeInTheDocument();
  expect(screen.getByText(/Complément Duo du 7 déc\. au 6 janv\./)).toBeInTheDocument();
  expect(screen.getByText(/Starter non utilisé .*déjà payé/)).toBeInTheDocument();
  expect(screen.getByText(/−19,02/)).toBeInTheDocument();
});

test('prix normal : le montant seul, sans justification', () => {
  render(
    <ProchainPrelevement
      facture={{
        montantCentimes: 6990, le: '2027-01-06', remiseCentimes: 0, avoirCentimes: 0,
        lignes: [{ nature: 'formule', formule: 'Duo', montantCentimes: 6990 }],
      }}
    />,
  );
  expect(screen.getByText(/69,90/)).toBeInTheDocument();
  expect(screen.queryByText('Pourquoi ce montant ?')).not.toBeInTheDocument();
});

const ETAT = {
  minutesAllouees: 1080,
  repartitionChoisie: false,
  enfants: [
    { eleveId: 1, prenom: 'Rayan', minutesPlafond: 540, minutesConsommees: 0 },
    { eleveId: 2, prenom: 'Lina', minutesPlafond: 540, minutesConsommees: 0 },
  ],
};

test('« Tout pour Rayan » met les 18 h sur lui et envoie la répartition', async () => {
  repartirHeures.mockResolvedValue({ data: { ...ETAT, repartitionChoisie: true } });
  const onEtat = jest.fn();
  render(<RepartitionHeures etat={ETAT} onEtat={onEtat} />);

  expect(screen.getByText(/parts égales/)).toBeInTheDocument();
  fireEvent.click(screen.getByText('Répartir les heures'));
  fireEvent.click(screen.getByText('Tout pour Rayan'));
  fireEvent.click(screen.getByText('Enregistrer'));

  await waitFor(() => expect(onEtat).toHaveBeenCalled());
  expect(repartirHeures).toHaveBeenCalledWith([
    { eleveId: 1, minutes: 1080 },
    { eleveId: 2, minutes: 0 },
  ]);
});

const NEUF = {
  minutesAllouees: 1680,
  repartitionChoisie: false,
  enfants: ['Adam', 'Ahmed', 'Arnaud', 'Bastien', 'Bilal', 'Issa', 'Kaba', 'Mins', 'Zakariya'].map((prenom, i) => ({
    eleveId: i + 1, prenom, minutesPlafond: 186, minutesConsommees: 0,
  })),
};

const valeurs = () => NEUF.enfants.map((e) => Number(screen.getByLabelText(`Heures de ${e.prenom}`).value));

test('neuf enfants, 28 h : « Enregistrer » actif dès l’ouverture (3 h 06 x 9 ne fait pas 28 h)', () => {
  render(<RepartitionHeures etat={NEUF} onEtat={jest.fn()} />);
  fireEvent.click(screen.getByText('Répartir les heures'));
  expect(screen.getByText('Enregistrer')).not.toBeDisabled();
  expect(screen.queryByText(/de trop|Reste à répartir/)).not.toBeInTheDocument();
});

test('neuf enfants : Adam à 10 h, les huit autres se partagent les 18 h restantes, total toujours 28 h', () => {
  render(<RepartitionHeures etat={NEUF} onEtat={jest.fn()} />);
  fireEvent.click(screen.getByText('Répartir les heures'));
  fireEvent.change(screen.getByLabelText('Heures de Adam'), { target: { value: '600' } });

  const [adam, ...autres] = valeurs();
  expect(adam).toBe(600);
  autres.forEach((m) => expect(Math.abs(m - 135)).toBeLessThanOrEqual(1));
  expect(adam + autres.reduce((a, b) => a + b, 0)).toBe(1680);
  expect(screen.getByText('Enregistrer')).not.toBeDisabled();
});

test('tout pour Adam puis on redescend : les autres repartent à parts égales', () => {
  render(<RepartitionHeures etat={NEUF} onEtat={jest.fn()} />);
  fireEvent.click(screen.getByText('Répartir les heures'));
  fireEvent.click(screen.getByText('Tout pour Adam'));
  fireEvent.change(screen.getByLabelText('Heures de Adam'), { target: { value: '1200' } });

  const [, ...autres] = valeurs();
  autres.forEach((m) => expect(m).toBe(60));
});

test('à deux enfants, bouger l’un règle l’autre', () => {
  render(<RepartitionHeures etat={ETAT} onEtat={jest.fn()} />);
  fireEvent.click(screen.getByText('Répartir les heures'));
  fireEvent.change(screen.getByLabelText('Heures de Rayan'), { target: { value: '780' } });

  expect(screen.getByLabelText('Heures de Lina')).toHaveValue('300');
  expect(screen.getByText('Enregistrer')).not.toBeDisabled();
});
