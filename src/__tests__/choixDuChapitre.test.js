import { render, screen, fireEvent } from '@testing-library/react';
import { messageDuChapitre, chapitreDuMessage, chapitreDeLaDerniereFiche } from '../lib/choixDuChapitre';
import { demandeDeChangement } from '../lib/changementDExercice';
import ChoixChapitre from '../components/ChoixChapitre';

jest.mock('../lib/api/elevesApi', () => ({
  getChapitres: () => Promise.resolve({
    data: {
      chapitres: [
        { id: 1, libelle: 'Les fractions', domaine: 'Nombres et calculs', etat: 'acquise' },
        { id: 2, libelle: 'Les angles', domaine: 'Géométrie', etat: 'a-voir' },
      ],
    },
  }),
}));

// « CHOISIR MON CHAPITRE » (30/11/2026) — jumeau de ChoixDuChapitreTests.cs.
describe('le message du chapitre', () => {
  test('se relit', () => {
    expect(messageDuChapitre('  Les fractions ')).toBe('Je change de chapitre : je veux travailler sur « Les fractions ».');
    expect(chapitreDuMessage(messageDuChapitre('Le passé composé : accord avec être'))).toBe('Le passé composé : accord avec être');
    expect(chapitreDuMessage('On peut changer de chapitre ?')).toBeNull();
  });

  test('est reconnu comme un changement d’exercice', () => {
    expect(demandeDeChangement(messageDuChapitre('Les fractions'))).toBeTruthy();
  });
});

describe('le chapitre de la dernière fiche', () => {
  test('lit la notion de la fiche la plus récente', () => {
    const messages = [
      { role: 'assistant', contenu: '[FICHE] notion: La guerre froide domaine: Histoire etat: en cours contenu: … [/FICHE]' },
      { role: 'user', contenu: 'ok' },
      { role: 'assistant', contenu: ['[FICHE]', 'notion: La guerre du Vietnam', 'domaine: Histoire', '[/FICHE]'].join('\n') },
      { role: 'assistant', contenu: 'Salut ! On continue ?' },
    ];
    expect(chapitreDeLaDerniereFiche(messages)).toBe('La guerre du Vietnam');
    expect(chapitreDeLaDerniereFiche([{ role: 'assistant', contenu: 'Bonjour' }])).toBeNull();
  });
});

describe('<ChoixChapitre>', () => {
  const ouvrir = (props) => {
    const onChoisir = jest.fn();
    render(<ChoixChapitre eleveId={3} matiereId={7} professeur="Nora" onChoisir={onChoisir} {...props} />);
    fireEvent.click(screen.getByRole('button', { name: /Choisir mon chapitre/ }));
    return onChoisir;
  };

  test('séance pas commencée : le chapitre part tout de suite', async () => {
    const onChoisir = ouvrir({ seanceCommencee: false });
    await screen.findByText('Les angles');
    expect(screen.getByText('Géométrie')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Choisir' })[1]);
    expect(onChoisir).toHaveBeenCalledWith(messageDuChapitre('Les angles'), 'Les angles');
  });

  test('séance commencée : la fenêtre demande confirmation', async () => {
    const onChoisir = ouvrir({ seanceCommencee: true, sujetActuel: 'Les fractions' });
    await screen.findByText('Les angles');
    fireEvent.click(screen.getAllByRole('button', { name: 'Choisir' })[1]);
    expect(onChoisir).not.toHaveBeenCalled();
    expect(screen.getByText(/Tu travaillais sur/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Non, je continue' }));
    expect(onChoisir).not.toHaveBeenCalled();

    fireEvent.click(screen.getAllByRole('button', { name: 'Choisir' })[1]);
    fireEvent.click(screen.getByRole('button', { name: 'Oui, on change' }));
    expect(onChoisir).toHaveBeenCalledWith(messageDuChapitre('Les angles'), 'Les angles');
  });

  test('grisé pendant un contrôle ou une pause', () => {
    render(<ChoixChapitre eleveId={3} matiereId={7} professeur="Nora" desactive onChoisir={jest.fn()} />);
    expect(screen.getByRole('button', { name: /Choisir mon chapitre/ })).toBeDisabled();
  });
});
