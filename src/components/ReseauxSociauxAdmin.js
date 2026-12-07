import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import Onglets from './Onglets';
import Graphique from './Graphique';
import { getPubsMeta } from '../lib/api/reseauxApi';
import {
  MESURES, bornesPeriode, entier, etatReleve, euros, libelleStatut, lienGestionnaire, pointsCourbe, pourcent,
  ratios, totaliserPub, totaliserPubs,
} from '../lib/reseaux';
import './reseauxSociaux.css';

/**
 * L'ONGLET « RÉSEAUX SOCIAUX » — demande de Min's (Telegram 5082), plan validé le 07/12/2026 (5087).
 * Lot 1 : Pubs Meta (5 tuiles, tableau par pub, courbe par pub). Instagram et Calendrier : lots suivants.
 * X : grisé « Bientôt ». Les chiffres viennent du relevé automatique (VPS des agents, toutes les 6 h) :
 * l'écran ne lit que la base, il n'appelle jamais Meta.
 */
export default function ReseauxSociauxAdmin() {
  const [sousOnglet, setSousOnglet] = useState('pubs_meta');

  return (
    <section className="reseaux">
      <Onglets
        mini
        etiquette="Réseaux sociaux"
        actif={sousOnglet}
        onChoisir={setSousOnglet}
        items={[
          { cle: 'pubs_meta', libelle: 'Pubs Meta' },
          { cle: 'instagram', libelle: 'Instagram' },
          { cle: 'calendrier', libelle: 'Calendrier' },
          { cle: 'x', libelle: 'X (bientôt)', titre: 'Bientôt : le suivi de X viendra dans un prochain lot.' },
        ]}
      />
      {sousOnglet === 'pubs_meta' && <PubsMeta />}
      {sousOnglet === 'instagram' && <Bientot texte="Le suivi des publications Instagram (vues, portée, j’aime, abonnés) arrive au lot suivant." />}
      {sousOnglet === 'calendrier' && <Bientot texte="Le calendrier des publications arrive dans un prochain lot." />}
      {sousOnglet === 'x' && <Bientot grise texte="Bientôt : le suivi de X viendra plus tard." />}
    </section>
  );
}

function Bientot({ texte, grise = false }) {
  return <p className={`reseaux__bientot${grise ? ' reseaux__bientot--grise' : ''}`}>{texte}</p>;
}

const PERIODES = [
  { cle: '7j', libelle: '7 jours' },
  { cle: '30j', libelle: '30 jours' },
  { cle: 'tout', libelle: 'Depuis le lancement' },
  { cle: 'libre', libelle: 'Dates libres' },
];

/** Les colonnes triables du tableau ; `valeur` lit la ligne (totaux + ratios). */
const COLONNES = [
  { cle: 'nom', libelle: 'Pub', valeur: (l) => l.nom?.toLocaleLowerCase('fr') ?? '' },
  { cle: 'statut', libelle: 'Statut', valeur: (l) => libelleStatut(l.statut) },
  { cle: 'depense', libelle: 'Dépense', valeur: (l) => l.totaux.depense, rendu: (l) => euros(l.totaux.depense) },
  { cle: 'impressions', libelle: 'Impressions', valeur: (l) => l.totaux.impressions, rendu: (l) => entier(l.totaux.impressions) },
  { cle: 'clicsLien', libelle: 'Clics lien', valeur: (l) => l.totaux.clicsLien, rendu: (l) => entier(l.totaux.clicsLien) },
  { cle: 'ctrLien', libelle: 'CTR lien', valeur: (l) => l.ratios.ctrLien, rendu: (l) => pourcent(l.ratios.ctrLien) },
  { cle: 'cpcLien', libelle: 'CPC lien', valeur: (l) => l.ratios.cpcLien, rendu: (l) => euros(l.ratios.cpcLien) },
  { cle: 'cpm', libelle: 'CPM', valeur: (l) => l.ratios.cpm, rendu: (l) => euros(l.ratios.cpm) },
  { cle: 'accroche', libelle: 'Accroche (vues 3 s / impr.)', valeur: (l) => l.ratios.accroche, rendu: (l) => pourcent(l.ratios.accroche) },
  { cle: 'essaisMeta', libelle: 'Essais (Meta)', valeur: (l) => l.totaux.essaisMeta, rendu: (l) => entier(l.totaux.essaisMeta) },
  // Lot 4 : les essais comptés en base PAR PUB (utm_content). D'ici là : « — » (cas 9, jamais mélangés).
  { cle: 'essaisBase', libelle: 'Essais (base)', valeur: () => null, rendu: () => '—' },
  { cle: 'coutParEssai', libelle: 'Coût par essai (Meta)', valeur: (l) => l.ratios.coutParEssai, rendu: (l) => euros(l.ratios.coutParEssai) },
  { cle: 'abonnementsMeta', libelle: 'Abonnements (Meta)', valeur: (l) => l.totaux.abonnementsMeta, rendu: (l) => entier(l.totaux.abonnementsMeta) },
];

function PubsMeta() {
  const [periode, setPeriode] = useState('30j');
  const [libre, setLibre] = useState({ du: '', au: '' });
  const [donnees, setDonnees] = useState(null);
  const [erreur, setErreur] = useState('');
  const [chargement, setChargement] = useState(false);
  const [tri, setTri] = useState({ cle: 'depense', sens: -1 });
  const [pubOuverte, setPubOuverte] = useState(null);

  const { du, au } = useMemo(() => bornesPeriode(periode, libre), [periode, libre]);

  const charger = useCallback(async () => {
    setChargement(true);
    setErreur('');
    try {
      const { data } = await getPubsMeta(du, au);
      setDonnees(data);
    } catch (e) {
      setErreur(e?.response?.data?.message ?? 'Les chiffres des pubs n’ont pas pu être chargés.');
    } finally {
      setChargement(false);
    }
  }, [du, au]);

  useEffect(() => { charger(); }, [charger]);

  // Une ligne par pub ; une pub sans aucun jour sur la période reste listée (à 0) si elle est active,
  // pour qu'on la voie, mais n'entre dans les totaux qu'avec ses jours (cas 8 : totaux = somme des lignes).
  const lignes = useMemo(() => (donnees?.pubs ?? []).map((p) => {
    const totaux = totaliserPub(p.jours);
    return { ...p, totaux, ratios: ratios(totaux) };
  }), [donnees]);

  const totaux = useMemo(() => totaliserPubs(lignes, donnees?.essaisBase ?? 0), [lignes, donnees]);

  // Regroupé par campagne ; tri par colonne à l'intérieur de chaque campagne.
  const groupes = useMemo(() => {
    const col = COLONNES.find((c) => c.cle === tri.cle) ?? COLONNES[0];
    const comparer = (a, b) => {
      const va = col.valeur(a);
      const vb = col.valeur(b);
      if (va === vb) return 0;
      if (va === null || va === undefined) return 1;
      if (vb === null || vb === undefined) return -1;
      return (va < vb ? -1 : 1) * tri.sens;
    };
    const parCampagne = new Map();
    for (const l of lignes) {
      const cle = l.campagne?.id ?? 0;
      if (!parCampagne.has(cle)) parCampagne.set(cle, { campagne: l.campagne, lignes: [] });
      parCampagne.get(cle).lignes.push(l);
    }
    return [...parCampagne.values()].map((g) => ({ ...g, lignes: [...g.lignes].sort(comparer) }));
  }, [lignes, tri]);

  const releve = etatReleve(donnees?.dernierReleve);
  const pub = lignes.find((l) => l.id === pubOuverte) ?? null;

  const trier = (cle) => setTri((t) => (t.cle === cle ? { cle, sens: -t.sens } : { cle, sens: cle === 'nom' || cle === 'statut' ? 1 : -1 }));

  return (
    <div className="reseaux__pubs">
      <div className="reseaux__periode" role="group" aria-label="Période">
        {PERIODES.map((p) => (
          <button
            key={p.cle}
            type="button"
            className={`btn-ghost btn-ghost--mini${periode === p.cle ? ' est-actif' : ''}`}
            aria-pressed={periode === p.cle}
            onClick={() => setPeriode(p.cle)}
          >
            {p.libelle}
          </button>
        ))}
        {periode === 'libre' && (
          <>
            <label className="champ">
              <span>Du</span>
              <input type="date" value={libre.du} onChange={(e) => setLibre((l) => ({ ...l, du: e.target.value }))} />
            </label>
            <label className="champ">
              <span>Au</span>
              <input type="date" value={libre.au} onChange={(e) => setLibre((l) => ({ ...l, au: e.target.value }))} />
            </label>
          </>
        )}
      </div>

      {erreur && <div className="alert">{erreur}</div>}

      <div className="stats reseaux__tuiles">
        <TuileTexte libelle="Dépensé" valeur={euros(totaux.depense)} />
        <TuileTexte libelle="Essais (base)" valeur={entier(totaux.essaisBase)} precision="comptés en base" />
        <TuileTexte libelle="Coût par essai" valeur={euros(totaux.coutParEssai)} precision="dépense ÷ essais en base" />
        <TuileTexte libelle="CTR lien" valeur={pourcent(totaux.ctrLien)} />
        <TuileTexte libelle="CPC lien" valeur={euros(totaux.cpcLien)} />
      </div>

      {chargement && !donnees && <p className="reseaux__info">Chargement…</p>}
      {donnees && lignes.length === 0 && <p className="reseaux__info">Aucune pub relevée pour l’instant.</p>}

      {lignes.length > 0 && (
        <div className="reseaux__tableau">
          <table>
            <thead>
              <tr>
                {COLONNES.map((c) => (
                  <th key={c.cle} aria-sort={tri.cle === c.cle ? (tri.sens > 0 ? 'ascending' : 'descending') : 'none'}>
                    <button type="button" className="reseaux__tri" onClick={() => trier(c.cle)}>
                      {c.libelle}{tri.cle === c.cle ? (tri.sens > 0 ? ' ▲' : ' ▼') : ''}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groupes.map((g) => (
                <Fragment key={g.campagne?.id ?? 0}>
                  <tr className="reseaux__campagne">
                    <td colSpan={COLONNES.length}>
                      {g.campagne ? `Campagne : ${g.campagne.nom}` : 'Sans campagne'}
                      {g.campagne && <span className="reseaux__statut"> · {libelleStatut(g.campagne.statut)}</span>}
                    </td>
                  </tr>
                  {g.lignes.map((l) => (
                    <tr
                      key={l.id}
                      className={`reseaux__ligne${pubOuverte === l.id ? ' est-ouverte' : ''}`}
                      onClick={() => setPubOuverte((o) => (o === l.id ? null : l.id))}
                    >
                      {COLONNES.map((c, i) => (
                        <td key={c.cle} className={i === 0 ? 'reseaux__nom' : 'reseaux__nombre'}>
                          {i === 0 ? (
                            <button type="button" className="reseaux__lien-pub" aria-expanded={pubOuverte === l.id}>
                              {l.nom || l.idExterne}
                            </button>
                          ) : c.cle === 'statut' ? libelleStatut(l.statut) : c.rendu(l)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td className="reseaux__nom">Total</td>
                <td />
                <td className="reseaux__nombre">{euros(totaux.depense)}</td>
                <td className="reseaux__nombre">{entier(totaux.impressions)}</td>
                <td className="reseaux__nombre">{entier(totaux.clicsLien)}</td>
                <td className="reseaux__nombre">{pourcent(totaux.ctrLien)}</td>
                <td className="reseaux__nombre">{euros(totaux.cpcLien)}</td>
                <td className="reseaux__nombre">{euros(totaux.cpm)}</td>
                <td className="reseaux__nombre">{pourcent(totaux.accroche)}</td>
                <td className="reseaux__nombre">{entier(totaux.essaisMeta)}</td>
                <td className="reseaux__nombre">{entier(totaux.essaisBase)}</td>
                <td className="reseaux__nombre">{euros(ratios(totaux).coutParEssai)}</td>
                <td className="reseaux__nombre">{entier(totaux.abonnementsMeta)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {pub && <CourbePub pub={pub} />}

      <p className={`reseaux__releve${releve.rouge ? ' reseaux__releve--rouge' : ''}`} role="status">{releve.texte}</p>
    </div>
  );
}

function TuileTexte({ libelle, valeur, precision }) {
  return (
    <div className="stat">
      <span className="stat__valeur">{valeur}</span>
      <span className="stat__libelle">{libelle}</span>
      {precision && <span className="stat__precision">{precision}</span>}
    </div>
  );
}

function CourbePub({ pub }) {
  const [choix, setChoix] = useState(['depense', 'essaisMeta']);
  const donnees = useMemo(() => pointsCourbe(pub.jours), [pub]);
  const series = MESURES.filter((m) => choix.includes(m.cle));
  const lien = lienGestionnaire(pub.compte, pub.idExterne);

  // Deux mesures au plus : cocher une 3e remplace la plus ancienne.
  const basculer = (cle) => setChoix((c) => {
    if (c.includes(cle)) return c.length > 1 ? c.filter((x) => x !== cle) : c;
    return [...c, cle].slice(-2);
  });

  return (
    <div className="reseaux__courbe">
      <div className="reseaux__courbe-entete">
        {pub.vignetteUrl && <img src={pub.vignetteUrl} alt="" className="reseaux__vignette" loading="lazy" referrerPolicy="no-referrer" />}
        <div>
          <h3>{pub.nom || pub.idExterne}</h3>
          <p className="reseaux__info">
            {libelleStatut(pub.statut)}
            {pub.ensemble ? ` · ensemble : ${pub.ensemble.nom}` : ''}
            {lien && (
              <>
                {' · '}
                <a href={lien} target="_blank" rel="noopener noreferrer">Voir dans le Gestionnaire de pubs</a>
              </>
            )}
          </p>
        </div>
      </div>
      <div className="reseaux__mesures" role="group" aria-label="Mesures affichées (deux au plus)">
        {MESURES.map((m) => (
          <label key={m.cle} className="reseaux__mesure">
            <input type="checkbox" checked={choix.includes(m.cle)} onChange={() => basculer(m.cle)} />
            <span>{m.nom}</span>
          </label>
        ))}
      </div>
      {donnees.length === 0 ? (
        <p className="reseaux__info">Aucun jour de diffusion sur la période.</p>
      ) : (
        <Graphique
          titre="Jour par jour"
          granularite="jour"
          type="lignes"
          agregat="aucun"
          series={series}
          donnees={donnees}
        />
      )}
    </div>
  );
}
