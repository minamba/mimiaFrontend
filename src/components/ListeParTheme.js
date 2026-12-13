import { useState } from 'react';
import { filtrer, grouper } from '../lib/themesModeles';

/**
 * UNE LISTE DE MODÈLES FILTRABLE ET RANGÉE PAR THÈME — Min's, 12/12/2026 (7061) : Templates mails, mails
 * automatiques et Popups.
 *
 * Le champ « Filtrer… » agit à la frappe (Nom + Description, ou les `champs` donnés), sans tenir compte des
 * majuscules ni des accents ; la croix le vide. Les groupes sont repliables (titre + nombre) ; pendant un filtre,
 * les groupes vides disparaissent et ceux qui restent sont ouverts.
 *
 * Min's, 13/12/2026 (7200, 7202) : TOUS les thèmes sont PLIÉS par défaut (Mails diffusion, automatiques, Popups).
 * Un clic sur l'en-tête déplie / replie ce seul thème ; filtre vidé = retour à l'état d'avant le filtre (plié).
 * Rien n'est mémorisé d'une ouverture de page à l'autre (aucun stockage, comme avant).
 */
export default function ListeParTheme({
  modeles,
  champs = ['nom', 'description'],
  rendre,
  classeListe = 'modeles__liste',
  etiquette = 'modèles',
}) {
  const [saisie, setSaisie] = useState('');
  const [ouverts, setOuverts] = useState(() => new Set());

  const filtre = saisie.trim() !== '';
  const groupes = grouper(filtrer(modeles, saisie, champs));

  const basculer = (theme) => setOuverts((avant) => {
    const apres = new Set(avant);
    if (apres.has(theme)) apres.delete(theme); else apres.add(theme);
    return apres;
  });

  return (
    <>
      <div className="liste-themes__filtre">
        <input
          type="search"
          className="liste-themes__saisie"
          placeholder="Filtrer…"
          aria-label={`Filtrer les ${etiquette}`}
          autoComplete="off"
          value={saisie}
          onChange={(e) => setSaisie(e.target.value)}
        />
        {saisie && (
          <button
            type="button"
            className="liste-themes__vider"
            aria-label="Vider le filtre"
            onClick={() => setSaisie('')}
          >
            ×
          </button>
        )}
      </div>

      {filtre && groupes.length === 0 && <p className="modeles__vide">Aucun modèle ne correspond</p>}

      <div className="liste-themes__groupes">
        {groupes.map(({ theme, modeles: duGroupe }) => {
          const ouvert = filtre || ouverts.has(theme);
          return (
            <section key={theme} className="liste-themes__groupe" aria-label={`${theme} (${duGroupe.length})`}>
              <button
                type="button"
                className="liste-themes__entete"
                aria-expanded={ouvert}
                onClick={() => basculer(theme)}
              >
                <span className="liste-themes__chevron" aria-hidden="true">{ouvert ? '▾' : '▸'}</span>
                <span className="liste-themes__titre">{theme}</span>
                <span className="liste-themes__nombre">{duGroupe.length}</span>
              </button>
              {ouvert && <ul className={classeListe}>{duGroupe.map(rendre)}</ul>}
            </section>
          );
        })}
      </div>
    </>
  );
}

/** Le champ « Thème » des formulaires : liste des thèmes existants + saisie libre (vide = « Autres »). */
export function ChampTheme({ id, valeur, onChange, themes = [] }) {
  const liste = `${id}-themes`;
  return (
    <div className="champ">
      <label htmlFor={id}>Thème</label>
      <input
        id={id}
        list={liste}
        autoComplete="off"
        maxLength={60}
        value={valeur}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Choisir ou écrire un thème (vide : « Autres »)"
      />
      <datalist id={liste}>
        {themes.map((t) => <option key={t} value={t} />)}
      </datalist>
    </div>
  );
}
