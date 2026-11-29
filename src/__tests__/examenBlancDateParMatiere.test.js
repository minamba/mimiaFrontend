/**
 * UNE DATE PAR MATIÈRE D'EXAMEN BLANC — Camara, le 28/11/2026 : « quand on ajoute plusieurs matières, pour chaque
 * matière du bloc une date différente ». Un brevet blanc tient souvent sur deux jours.
 */

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  dernierJour, estPasse, etendueCourte, etendueExamen, examenProche, heureDeLaMatiere, jourDeLaMatiere, matieresDuJour, premierJour,
  prochainJour, surPlusieursJours,
} from '../lib/datesExamenBlanc';
import ExamenBlancForm from '../components/ExamenBlancForm';
import BlocDate from '../components/BlocDate';
import ExamenBlancCarte from '../components/ExamenBlancCarte';
import { EpreuveCarte } from '../components/PreparationExamen';
import { ajouterMatiereExamenBlanc, getExamensBlancs } from '../lib/api/examensBlancsApi';

jest.mock('react-router-dom', () => ({
  Link: ({ to, children, ...reste }) => <a href={to} {...reste}>{children}</a>,
}));

jest.mock('../lib/api/examensBlancsApi', () => ({
  ajouterMatiereExamenBlanc: jest.fn(),
  ajouterDocumentExamenBlanc: jest.fn(),
  getExamensBlancs: jest.fn(),
  creerScanExamenBlanc: jest.fn(),
  etatScanExamenBlanc: jest.fn(),
  getFichierExamenBlanc: jest.fn(),
  getTexteExamenBlanc: jest.fn(),
  retirerDocumentExamenBlanc: jest.fn(),
}));

const AUJOURDHUI = new Date(2026, 11, 1); // mardi 1er décembre 2026

const brevetDeuxJours = {
  id: 6,
  libelle: 'Brevet blanc',
  dateExamen: '2026-12-07T00:00:00',
  heureExamen: '09:00',
  premierJour: '2026-12-07T00:00:00',
  dernierJour: '2026-12-08T00:00:00',
  matieres: [
    { id: 1, matiereLibelle: 'Mathématiques', dateEpreuve: '2026-12-07T00:00:00', heureEpreuve: '09:00', datePropre: false },
    { id: 2, matiereLibelle: 'Français', dateEpreuve: '2026-12-07T00:00:00', heureEpreuve: '14:00', datePropre: true },
    { id: 3, matiereLibelle: 'Histoire-Géographie', dateEpreuve: '2026-12-08T00:00:00', heureEpreuve: null, datePropre: true },
  ],
};

describe('les dates d’un examen blanc', () => {
  it('premier et dernier jour, étendue en lettres, plusieurs jours', () => {
    expect(premierJour(brevetDeuxJours)).toBe('2026-12-07');
    expect(dernierJour(brevetDeuxJours)).toBe('2026-12-08');
    expect(surPlusieursJours(brevetDeuxJours)).toBe(true);
    expect(etendueExamen(brevetDeuxJours)).toBe('du lundi 7 au mardi 8 décembre');
  });

  it('l’étendue courte de la carte : « Du 7 au 8 décembre », « Du 28 nov. au 5 déc. »', () => {
    expect(etendueCourte(brevetDeuxJours)).toBe('Du 7 au 8 décembre');
    const cheval = { dateExamen: '2026-11-28', matieres: [{ dateEpreuve: '2026-11-28' }, { dateEpreuve: '2026-12-05' }] };
    expect(etendueCourte(cheval)).toBe('Du 28 nov. au 5 déc.');
  });

  it('le calendrier à cheval sur deux mois dit les deux mois (« 28-05 » n’est pas le 5 novembre)', () => {
    render(<BlocDate date="2026-11-28" dateFin="2026-12-05" titre="Du 28 nov. au 5 déc." jours={0} />);
    expect(screen.getByText('28-05')).toBeInTheDocument();
    expect(screen.getByText('nov-déc')).toBeInTheDocument();
    expect(screen.getByText('Aujourd’hui')).toBeInTheDocument();
  });

  it('une étendue à cheval sur deux mois garde les deux mois', () => {
    const cheval = { dateExamen: '2026-11-30', matieres: [{ dateEpreuve: '2026-11-30' }, { dateEpreuve: '2026-12-01' }] };
    expect(etendueExamen(cheval)).toBe('du lundi 30 novembre au mardi 1er décembre');
  });

  it('chaque matière a son jour et son heure ; sans date (API plus ancienne), ceux de l’examen blanc', () => {
    expect(jourDeLaMatiere(brevetDeuxJours, brevetDeuxJours.matieres[2])).toBe('2026-12-08');
    expect(heureDeLaMatiere(brevetDeuxJours, brevetDeuxJours.matieres[1])).toBe('14:00');
    expect(heureDeLaMatiere(brevetDeuxJours, brevetDeuxJours.matieres[2])).toBeNull();

    const ancien = { dateExamen: '2026-12-07T00:00:00', heureExamen: '09:00:00', matieres: [{ id: 9 }] };
    expect(jourDeLaMatiere(ancien, ancien.matieres[0])).toBe('2026-12-07');
    expect(heureDeLaMatiere(ancien, ancien.matieres[0])).toBe('09:00');
    expect(surPlusieursJours(ancien)).toBe(false);
  });

  it('les matières d’un jour, la prochaine épreuve, et « passé » au lendemain du DERNIER jour', () => {
    expect(matieresDuJour(brevetDeuxJours, '2026-12-08').map((m) => m.id)).toEqual([3]);

    expect(prochainJour(brevetDeuxJours, AUJOURDHUI)).toBe('2026-12-07');
    expect(prochainJour(brevetDeuxJours, new Date(2026, 11, 8))).toBe('2026-12-08');

    expect(estPasse(brevetDeuxJours, new Date(2026, 11, 8))).toBe(false); // le second jour est encore à passer
    expect(estPasse(brevetDeuxJours, new Date(2026, 11, 9))).toBe(true);
  });

  it('propose le brevet blanc à moins d’une semaine, jamais celui du jour même ni un examen passé', () => {
    expect(examenProche([brevetDeuxJours], '2026-12-09', AUJOURDHUI)).toBe(brevetDeuxJours);
    expect(examenProche([brevetDeuxJours], '2026-12-15', AUJOURDHUI)).toBe(brevetDeuxJours); // 7 jours après le 8
    expect(examenProche([brevetDeuxJours], '2026-12-16', AUJOURDHUI)).toBeNull();
    // Un examen blanc CE jour-là : la matière le rejoint d'elle-même, rien à proposer.
    expect(examenProche([brevetDeuxJours], '2026-12-07', AUJOURDHUI)).toBeNull();
    expect(examenProche([brevetDeuxJours], '2026-12-09', new Date(2026, 11, 20))).toBeNull();
  });
});

const MATIERES = [
  { id: 10, libelle: 'Mathématiques', code: 'MATHS' },
  { id: 11, libelle: 'SVT', code: 'SVT' },
];

describe('la fenêtre d’ajout d’une matière', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    ajouterMatiereExamenBlanc.mockResolvedValue({ data: { examenBlancId: 6, matiereLigneId: 40 } });
  });

  it('depuis la page de l’examen blanc : sa date proposée, modifiable, et la matière part dans CET examen', async () => {
    const onEnregistre = jest.fn();
    render(
      <ExamenBlancForm
        eleveId={5}
        matieres={MATIERES}
        libelle="Brevet blanc"
        examen={brevetDeuxJours}
        dejaLa={[10]}
        onEnregistre={onEnregistre}
        onAnnule={jest.fn()}
      />,
    );

    const date = screen.getByLabelText('Date de cette matière');
    expect(date).toHaveValue('2026-12-07');
    await userEvent.clear(date);
    await userEvent.type(date, '2026-12-08');
    await userEvent.selectOptions(screen.getByLabelText('Matière'), '11');
    await userEvent.click(screen.getByRole('button', { name: 'Ajouter' }));

    await waitFor(() => expect(onEnregistre).toHaveBeenCalledWith(6));
    expect(ajouterMatiereExamenBlanc).toHaveBeenCalledWith(5, expect.objectContaining({
      matiereId: 11, dateExamen: '2026-12-08', examenBlancId: 6,
    }));
    expect(getExamensBlancs).not.toHaveBeenCalled();
  });

  it('depuis le bouton « Brevet blanc » : un brevet blanc tout proche est proposé, oui par défaut', async () => {
    jest.useFakeTimers({ doNotFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'nextTick', 'setImmediate', 'queueMicrotask'] });
    jest.setSystemTime(AUJOURDHUI);
    getExamensBlancs.mockResolvedValue({ data: [brevetDeuxJours] });

    render(
      <ExamenBlancForm eleveId={5} matieres={MATIERES} libelle="Brevet blanc" onEnregistre={jest.fn()} onAnnule={jest.fn()} />,
    );

    await waitFor(() => expect(getExamensBlancs).toHaveBeenCalledWith(5));
    await userEvent.selectOptions(screen.getByLabelText('Matière'), '11');
    await userEvent.type(screen.getByLabelText('Date de l’examen blanc'), '2026-12-09');

    expect(await screen.findByText(/Ton brevet blanc du lundi 7 au mardi 8 décembre est tout proche/)).toBeInTheDocument();
    expect(screen.getByLabelText('Oui, l’ajouter à ce brevet blanc')).toBeChecked();

    await userEvent.click(screen.getByRole('button', { name: 'Ajouter' }));
    await waitFor(() => expect(ajouterMatiereExamenBlanc).toHaveBeenCalledWith(5, expect.objectContaining({
      matiereId: 11, dateExamen: '2026-12-09', examenBlancId: 6,
    })));
    jest.useRealTimers();
  });

  it('« Non, c’est un autre brevet blanc » : la date seule part, un nouveau brevet blanc se crée', async () => {
    jest.useFakeTimers({ doNotFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'nextTick', 'setImmediate', 'queueMicrotask'] });
    jest.setSystemTime(AUJOURDHUI);
    getExamensBlancs.mockResolvedValue({ data: [brevetDeuxJours] });

    render(
      <ExamenBlancForm eleveId={5} matieres={MATIERES} libelle="Brevet blanc" onEnregistre={jest.fn()} onAnnule={jest.fn()} />,
    );

    await waitFor(() => expect(getExamensBlancs).toHaveBeenCalled());
    await userEvent.selectOptions(screen.getByLabelText('Matière'), '11');
    await userEvent.type(screen.getByLabelText('Date de l’examen blanc'), '2026-12-09');
    await userEvent.click(await screen.findByLabelText('Non, c’est un autre brevet blanc'));
    await userEvent.click(screen.getByRole('button', { name: 'Ajouter' }));

    await waitFor(() => expect(ajouterMatiereExamenBlanc).toHaveBeenCalled());
    expect(ajouterMatiereExamenBlanc.mock.calls[0][1]).not.toHaveProperty('examenBlancId');
    jest.useRealTimers();
  });
});

describe('la matière du jour, sur la carte', () => {
  // Le jour même, en heure locale, quelle que soit la date où le test tourne.
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const aujourdhui = iso(new Date());
  const demain = iso(new Date(Date.now() + 86400000));

  const examen = {
    id: 7,
    libelle: 'Brevet blanc',
    dateExamen: `${aujourdhui}T00:00:00`,
    premierJour: `${aujourdhui}T00:00:00`,
    dernierJour: `${demain}T00:00:00`,
    pourcent: 0,
    matieres: [
      { id: 1, matiereLibelle: 'Français', dateEpreuve: `${aujourdhui}T00:00:00`, preparation: { pretStatut: 'pas-commence' } },
      { id: 2, matiereLibelle: 'Anglais', dateEpreuve: `${demain}T00:00:00`, datePropre: true, preparation: { pretStatut: 'pas-commence' } },
    ],
  };

  it('sur un examen blanc à plusieurs matières, seule celle d’aujourd’hui change de couleur', () => {
    render(<ExamenBlancCarte examen={examen} eleveId={5} />);

    const titre = screen.getByRole('link', { name: /Français \(aujourd’hui\) · Anglais/ });
    expect(within(titre).getByText('Français')).toHaveClass('matiere-du-jour');
    expect(titre).not.toContainHTML('Anglais<span class="lecteur-seul">');
    expect(screen.getAllByText('Français').some((n) => n.classList.contains('eb-carte__etat-matiere') && n.classList.contains('matiere-du-jour'))).toBe(true);
    expect(screen.getAllByText('Anglais').every((n) => !n.classList.contains('matiere-du-jour'))).toBe(true);
  });

  it('une seule matière : rien de plus, le bloc de date dit déjà « Aujourd’hui »', () => {
    render(<ExamenBlancCarte examen={{ ...examen, matieres: [examen.matieres[0]] }} eleveId={5} />);
    expect(screen.getByRole('link', { name: 'Français' })).not.toContainHTML('matiere-du-jour');
  });

  it('sur une épreuve officielle à plusieurs matières, le jour même : toutes ses matières', () => {
    const epreuve = {
      code: 'DNB_SCIENCES',
      libelle: 'Sciences',
      pourcent: 0,
      dateOfficielle: { dateEpreuve: `${aujourdhui}T00:00:00`, nature: 'JOUR', heureDebut: '13:30:00' },
      matieres: [{ matiereId: 3, libelle: 'SVT' }, { matiereId: 4, libelle: 'Physique-Chimie' }],
    };
    render(<EpreuveCarte epreuve={epreuve} eleveId={5} />);

    expect(screen.getByText('SVT · Physique-Chimie')).toHaveClass('matiere-du-jour');
    expect(screen.getByText('SVT', { selector: '.epreuve-carte__libelle' })).toHaveClass('matiere-du-jour');
  });
});
