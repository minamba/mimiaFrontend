import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import PlanificationModele from '../components/PlanificationModele';
import * as api from '../lib/api/adminApi';
import { formaterProchainEnvoi, resumerPlanification } from '../lib/storage/planificationMail';

jest.mock('../lib/api/adminApi');

const FIN_ESSAI = {
  id: 4,
  nature: 'Automatique',
  code: 'FIN_ESSAI',
  actif: false,
  frequence: 'Jour',
  heure: '10:00',
  jourSemaine: null,
  jourMois: null,
  reglesADefinir: false,
};

test('la programmation se dit en une phrase', () => {
  expect(resumerPlanification({ frequence: 'Jour', heure: '08:00' })).toBe('Tous les jours à 08:00');
  expect(resumerPlanification({ frequence: 'Semaine', heure: '09:00', jourSemaine: 1 })).toBe('Chaque lundi à 09:00');
  expect(resumerPlanification({ frequence: 'Mois', heure: '13:00', jourMois: 5 })).toBe('Le 5 de chaque mois à 13:00');
  expect(resumerPlanification({ frequence: 'Mois', heure: '13:00', jourMois: 1 })).toBe('Le 1er de chaque mois à 13:00');
  expect(resumerPlanification({ frequence: 'Aucune', heure: '13:00' })).toBe('Non programmé');
});

test('le prochain envoi s’affiche à l’heure de Paris, été comme hiver', () => {
  expect(formaterProchainEnvoi('2026-09-21T07:00:00Z')).toBe('lundi 21 septembre à 09:00');
  expect(formaterProchainEnvoi('2026-12-07T08:00:00Z')).toBe('lundi 7 décembre à 09:00');
  // Une date sans fuseau, telle qu'Entity Framework la rend, est de l'UTC.
  expect(formaterProchainEnvoi('2026-12-07T08:00:00')).toBe('lundi 7 décembre à 09:00');
});

test('les champs suivent la fréquence', () => {
  render(<PlanificationModele modele={FIN_ESSAI} />);

  expect(screen.getByLabelText('Heure (Paris)')).toHaveValue('10:00');
  expect(screen.queryByLabelText('Jour')).not.toBeInTheDocument();

  fireEvent.change(screen.getByLabelText('Fréquence'), { target: { value: 'Semaine' } });
  expect(screen.getByLabelText('Jour')).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText('Fréquence'), { target: { value: 'Mois' } });
  expect(screen.getByLabelText('Jour du mois')).toBeInTheDocument();
  expect(screen.queryByLabelText('Jour')).not.toBeInTheDocument();
});

test('« Enregistrer la programmation » envoie la règle réglée', async () => {
  api.planifierModeleMail.mockResolvedValue({ data: { ...FIN_ESSAI, heure: '07:30' } });

  render(<PlanificationModele modele={FIN_ESSAI} />);

  fireEvent.change(screen.getByLabelText('Heure (Paris)'), { target: { value: '07:30' } });
  fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la programmation' }));

  await waitFor(() => expect(api.planifierModeleMail).toHaveBeenCalledWith(
    4, expect.objectContaining({ frequence: 'Jour', heure: '07:30', actif: false }),
  ));
  expect(await screen.findByText('Programmation enregistrée')).toBeInTheDocument();
});

test('les bilans ne proposent pas de fréquence : ils sont hebdomadaires', () => {
  render(<PlanificationModele modele={{ ...FIN_ESSAI, code: 'BILANS', frequence: 'Semaine', jourSemaine: 1 }} />);

  expect(screen.queryByLabelText('Fréquence')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Jour')).toBeInTheDocument();
});

/*
 * À QUI IL PART — Camara, le 17/10/2026 : Relance, Rappels et les courriels créés
 * depuis l'écran se programment en choisissant leurs destinataires.
 */
const CIBLES = [
  { code: 'tous', libelle: 'Tous les parents' },
  { code: 'essai', libelle: 'Les parents en période d’essai' },
];

test('un courriel par cible : on choisit ses destinataires avant de le programmer', async () => {
  const relance = { ...FIN_ESSAI, id: 9, code: null, reglesADefinir: true, parCible: true, cibles: CIBLES, cible: null };
  api.planifierModeleMail.mockResolvedValue({ data: { ...relance, cible: 'essai', reglesADefinir: false } });
  render(<PlanificationModele modele={relance} />);

  fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la programmation' }));
  expect(await screen.findByText('Choisissez d’abord à qui ce courriel part.')).toBeInTheDocument();
  expect(api.planifierModeleMail).not.toHaveBeenCalled();

  fireEvent.change(screen.getByLabelText('Destinataires'), { target: { value: 'essai' } });
  fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la programmation' }));

  await waitFor(() => expect(api.planifierModeleMail).toHaveBeenCalledWith(9, expect.objectContaining({ cible: 'essai', heure: '10:00' })));
});

test('un courriel relié à une règle codée n’a pas de liste de destinataires', () => {
  render(<PlanificationModele modele={FIN_ESSAI} />);
  expect(screen.queryByLabelText('Destinataires')).not.toBeInTheDocument();
});

// ---------------------------------- la case « Promotion » (Min's, 20/11/2026)

test('un courriel créé depuis l’écran a la case « Promotion », décochée par défaut, envoyée avec la programmation', async () => {
  const cree = { ...FIN_ESSAI, id: 12, code: null, reglesADefinir: false, parCible: true, cibles: CIBLES, cible: 'tous' };
  api.planifierModeleMail.mockResolvedValue({ data: { ...cree, promotion: true } });
  render(<PlanificationModele modele={cree} />);

  const promotion = screen.getByRole('checkbox', { name: 'Promotion' });
  expect(promotion).not.toBeChecked();
  expect(screen.getByText(/Offre, promotion ou nouveauté à faire découvrir : cochez Promotion\. Sans la case : uniquement une information sur le service \(prix, fonctionnement, incident, conditions\)\./))
    .toBeInTheDocument();

  fireEvent.click(promotion);
  fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la programmation' }));

  await waitFor(() => expect(api.planifierModeleMail).toHaveBeenCalledWith(
    12, expect.objectContaining({ cible: 'tous', promotion: true }),
  ));
  expect(screen.getByRole('checkbox', { name: 'Promotion' })).toBeChecked();
});

// Revue d'Omar du lot v4 (20/11/2026) : la phrase « à qui il part » suit la case, telle qu'elle est cochée à l'écran.
test('la note « à qui il part » suit la case : toute la cible sauf bannies, ou les seuls consentants', () => {
  const cree = { ...FIN_ESSAI, id: 13, code: null, parCible: true, cibles: CIBLES, cible: 'tous' };
  render(<PlanificationModele modele={cree} />);

  expect(screen.getByText(/à toute la cible choisie ci-dessous, sauf les adresses bannies : c’est une information sur le service, sans offre\./))
    .toBeInTheDocument();
  expect(screen.queryByText(/parents désabonnés/)).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('checkbox', { name: 'Promotion' }));
  expect(screen.getByText(/aux seuls parents de la cible qui ont accepté les offres, avec un lien pour se désinscrire/))
    .toBeInTheDocument();
  expect(screen.queryByText(/à toute la cible choisie/)).not.toBeInTheDocument();
});

test('relance et rappels (sans case) : la note d’origine, les désabonnés n’en reçoivent pas', () => {
  const relance = { ...FIN_ESSAI, id: 2, code: 'RELANCE', parCible: true, cibles: CIBLES, cible: 'tous' };
  render(<PlanificationModele modele={relance} />);
  expect(screen.getByText(/Les adresses bannies et les parents désabonnés n’en reçoivent jamais\./)).toBeInTheDocument();
});

test('relances, rappels et courriels codés n’ont pas la case « Promotion »', () => {
  const relance = { ...FIN_ESSAI, id: 2, code: 'RELANCE', parCible: true, cibles: CIBLES, cible: 'tous' };
  const { unmount } = render(<PlanificationModele modele={relance} />);
  expect(screen.queryByRole('checkbox', { name: 'Promotion' })).not.toBeInTheDocument();
  unmount();

  render(<PlanificationModele modele={FIN_ESSAI} />);
  expect(screen.queryByRole('checkbox', { name: 'Promotion' })).not.toBeInTheDocument();
});

// ------------------------- à qui part un courriel relié à une règle (Camara, 04/12/2026)

test('un courriel relié à une règle montre sa règle et se restreint aux groupes cochés', async () => {
  api.getGroupesDiffusion.mockResolvedValue({ data: [
    { code: 'formule:SOLO', libelle: 'Formule Solo', nombre: 4 },
    { code: 'paiement_refuse', libelle: 'Paiement refusé', nombre: 1 },
  ] });
  const BILANS = {
    ...FIN_ESSAI, code: 'BILANS', frequence: 'Semaine', jourSemaine: 1, actif: true,
    restrictionParGroupes: true, groupesRestriction: [],
    destinatairesFixes: 'Les parents qui ont une formule payante en cours (ni essai, ni pause) : un bilan par enfant.',
  };
  api.planifierModeleMail.mockResolvedValue({ data: { ...BILANS, groupesRestriction: ['formule:SOLO'] } });

  render(<PlanificationModele modele={BILANS} />);

  expect(screen.getByText(/un bilan par enfant/)).toBeInTheDocument();
  fireEvent.click(await screen.findByRole('checkbox', { name: /Formule Solo/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la programmation' }));

  await waitFor(() => expect(api.planifierModeleMail).toHaveBeenCalledWith(
    4, expect.objectContaining({ cible: 'formule:SOLO' }),
  ));
});

test('le courriel « Paiement refusé » n’a qu’un interrupteur, sans heure ni fréquence', async () => {
  // Camara, le 04/12/2026 : il part sur un événement (le refus signalé par Stripe), pas à une heure.
  const REFUS = {
    ...FIN_ESSAI, id: 12, code: 'PRELEVEMENT_REFUSE', frequence: 'Aucune', actif: true, surEvenement: true,
    destinatairesFixes: 'Le parent abonné dont le prélèvement vient d’être refusé.',
  };
  api.planifierModeleMail.mockResolvedValue({ data: { ...REFUS, actif: false } });

  render(<PlanificationModele modele={REFUS} />);

  expect(screen.queryByLabelText('Heure (Paris)')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Enregistrer la programmation' })).not.toBeInTheDocument();
  expect(screen.getByText(/vient d’être refusé/)).toBeInTheDocument();

  fireEvent.click(screen.getByRole('switch'));
  await waitFor(() => expect(api.planifierModeleMail).toHaveBeenCalledWith(12, { actif: false }));
});
