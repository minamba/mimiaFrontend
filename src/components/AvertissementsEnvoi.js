import { nomAverti, phrasesAvertissement } from '../lib/avertissementsEnvoi';

/**
 * LES DESTINATAIRES DÉJÀ SERVIS — Min's, le 13/12/2026 (oui 7231, point 6). Une liste d'avertissements, une case
 * « exclure » par parent et un bouton pour tous les exclure en un clic. Aucun blocage.
 *
 * `parents` : la réponse de GET /admin/diffusion/deja-servis ; `exclus` : Set des parentId exclus.
 */
export default function AvertissementsEnvoi({ parents, exclus, onBasculer, onExclureTous }) {
  if (!Array.isArray(parents) || parents.length === 0) return null;

  const avecId = parents.filter((p) => Number.isInteger(p.parentId));
  const tousExclus = avecId.length > 0 && avecId.every((p) => exclus.has(p.parentId));

  return (
    <div className="avertissements-envoi" role="alert">
      <p className="avertissements-envoi__titre">
        ⚠️ {parents.length} destinataire(s) ont déjà reçu ce modèle ou un mail aujourd’hui.
        {avecId.length > 0 && onExclureTous && (
          <>
            {' '}
            <button
              type="button"
              className="btn btn--compact btn--fantome"
              onClick={() => onExclureTous(tousExclus ? [] : avecId.map((p) => p.parentId))}
            >
              {tousExclus ? 'Les réintégrer' : `Exclure ces ${avecId.length} parent(s)`}
            </button>
          </>
        )}
      </p>
      <ul className="avertissements-envoi__liste">
        {parents.map((p) => (
          <li key={p.parentId ?? p.mail}>
            {Number.isInteger(p.parentId) && onBasculer && (
              <label className="avertissements-envoi__exclure">
                <input
                  type="checkbox"
                  checked={exclus.has(p.parentId)}
                  onChange={() => onBasculer(p.parentId)}
                />{' '}
                exclure
              </label>
            )}{' '}
            <strong>{nomAverti(p)}</strong> — {phrasesAvertissement(p).join(' · ')}
          </li>
        ))}
      </ul>
    </div>
  );
}
