import { fireEvent, render, screen } from '@testing-library/react';
import AvertissementsEnvoi from '../components/AvertissementsEnvoi';
import { phrasesAvertissement } from '../lib/avertissementsEnvoi';

/**
 * L'AVERTISSEMENT DE L'ÉCRAN D'ENVOI (Min's, 13/12/2026, oui 7231 point 6) : « déjà reçu ce modèle le JJ/MM » /
 * « un mail lui est déjà parti aujourd'hui », exclusion en un clic, aucun blocage.
 */
describe('avertissements de l’écran d’envoi', () => {
  const maintenant = new Date('2026-12-13T15:00:00Z'); // 16 h à Paris

  test('phrases : déjà reçu ce modèle, mail du jour (heure de Paris), mail de la veille', () => {
    expect(phrasesAvertissement({ modeleRecuLe: '2026-12-06T09:00:00' }, maintenant))
      .toEqual(['déjà reçu ce modèle le 06/12']);
    expect(phrasesAvertissement({ dernierMailLe: '2026-12-13T08:30:00' }, maintenant))
      .toEqual(['un mail lui est déjà parti aujourd’hui (09:30)']);
    expect(phrasesAvertissement({ dernierMailLe: '2026-12-12T17:05:00' }, maintenant))
      .toEqual(['un mail lui est déjà parti le 12/12 à 18:05']);
    expect(phrasesAvertissement({}, maintenant)).toEqual([]);
  });

  test('rien à signaler : rien n’est affiché', () => {
    const { container } = render(<AvertissementsEnvoi parents={[]} exclus={new Set()} />);
    expect(container).toBeEmptyDOMElement();
  });

  test('exclusion en un clic, et case par parent', () => {
    const parents = [
      { parentId: 4, mail: 'a@famille.fr', prenom: 'Alice', modeleRecuLe: '2026-12-06T09:00:00' },
      { parentId: 9, mail: 'b@famille.fr', prenom: null, dernierMailLe: '2026-12-13T08:30:00' },
    ];
    const tous = jest.fn();
    const un = jest.fn();
    render(<AvertissementsEnvoi parents={parents} exclus={new Set()} onBasculer={un} onExclureTous={tous} />);

    expect(screen.getByRole('alert')).toHaveTextContent('2 destinataire(s) ont déjà reçu ce modèle ou un mail aujourd’hui');
    expect(screen.getByText('Alice (a@famille.fr)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Exclure ces 2 parent(s)' }));
    expect(tous).toHaveBeenCalledWith([4, 9]);

    fireEvent.click(screen.getAllByRole('checkbox')[1]);
    expect(un).toHaveBeenCalledWith(9);
  });

  test('tous exclus : le bouton les réintègre', () => {
    const tous = jest.fn();
    render(
      <AvertissementsEnvoi
        parents={[{ parentId: 4, mail: 'a@famille.fr', modeleRecuLe: '2026-12-06T09:00:00' }]}
        exclus={new Set([4])}
        onBasculer={() => {}}
        onExclureTous={tous}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Les réintégrer' }));
    expect(tous).toHaveBeenCalledWith([]);
  });
});
