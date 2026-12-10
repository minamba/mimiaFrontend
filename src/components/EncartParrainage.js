import { Link } from 'react-router-dom';
import './encartParrainage.css';

/** L'onglet du code de parrainage dans l'espace parent (la route réelle : `/compte` n'existe pas). */
export const LIEN_PARRAINAGE = '/profil?onglet=parrainage';

/**
 * Un visiteur : `/profil` le renverrait à l'accueil (`RouteProtegee`). La page de connexion sait, elle, ramener sur
 * une page du site après coup (`?suite=`, voir `ConnexionAuto`) — même lien que dans les courriels de parrainage.
 */
export const LIEN_PARRAINAGE_VISITEUR = `/connexion?suite=${encodeURIComponent(LIEN_PARRAINAGE)}`;

/**
 * Les chiffres de l'encart, ou `null` pour le masquer. X (parrain) et Y (filleul) viennent des réglages du parrainage
 * servis avec la grille ; N = le nombre de parents parrainés pour cumuler 100 %, soit un mois offert. Réglages absents
 * ou à 0 : on masque — jamais un chiffre inventé.
 */
export function chiffresParrainage(reglages) {
  const x = Number(reglages?.pourcentageParrain);
  const y = Number(reglages?.pourcentageFilleul);
  if (!Number.isFinite(x) || !Number.isFinite(y) || x <= 0 || y <= 0 || x > 100 || y > 100) return null;
  return { x, y, n: Math.ceil(100 / x) };
}

/**
 * L'ENCART PARRAINAGE DE /tarifs (validé par Min's, 06/12/2026) : sous les formules et l'essai, avant les recharges.
 * Discret : il parle aux parents déjà abonnés, pas au visiteur qui découvre les prix. Jamais le mot « gratuit ».
 */
export default function EncartParrainage({ reglages, authentifie, variante }) {
  const chiffres = chiffresParrainage(reglages);
  if (!chiffres) return null;
  const { x, y, n } = chiffres;

  return (
    <aside className="tarifs-parrainage" aria-labelledby="tarifs-parrainage-titre">
      <div className="tarifs-parrainage__icone" aria-hidden="true">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FFA51F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="8" width="18" height="4" rx="1" />
          <path d="M12 8v13" />
          <path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" />
          <path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5" />
        </svg>
      </div>
      <div className="tarifs-parrainage__corps">
        <h2 id="tarifs-parrainage-titre" className="tarifs-parrainage__titre">
          Déjà abonné&nbsp;? Parrainez et réduisez votre facture
        </h2>
        {variante === 'accueil' ? (
          // LE LIBELLÉ VALIDÉ PAR OTHMAN (accueil, oui de Min's 6391, 11/12/2026) : « l'équivalent d'un mois offert ».
          <p className="tarifs-parrainage__texte">
            Chaque parent parrainé&nbsp;: <b>−{x}&nbsp;% sur votre prochaine facture</b> (une fois par parent).
            Réductions cumulables&nbsp;:{' '}
            <span className="tarifs-parrainage__or">{n}&nbsp;parents parrainés = l'équivalent d'un mois offert</span>.
          </p>
        ) : (
          <p className="tarifs-parrainage__texte">
            Chaque parent qui s'abonne avec votre code vous donne <b>−{x}&nbsp;% sur votre prochain mois d'abonnement</b>, et lui{' '}
            <b>−{y}&nbsp;% sur son premier mois</b>. Les réductions s'additionnent&nbsp;:{' '}
            <span className="tarifs-parrainage__or">{n}&nbsp;parents parrainés =&nbsp;1&nbsp;mois&nbsp;offert</span>.
          </p>
        )}
        <Link className="tarifs-parrainage__lien" to={authentifie ? LIEN_PARRAINAGE : LIEN_PARRAINAGE_VISITEUR}>
          Mon code de parrainage <span aria-hidden="true">→</span>
        </Link>
        <span className="tarifs-parrainage__note">
          Réduction acquise quand le parent parrainé a payé son premier mois. Jusqu'à 100&nbsp;% par facture, le reste
          passe sur la suivante.
        </span>
      </div>
    </aside>
  );
}
