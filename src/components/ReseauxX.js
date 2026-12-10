import { useEffect, useMemo, useState } from 'react';
import { getX } from '../lib/api/reseauxApi';
import { bornesPeriode, entier, etatReleve } from '../lib/reseaux';
import { PERIODES_TIKTOK, pointsAbonnes, taux } from './ReseauxTiktok';
import Graphique from './Graphique';

/**
 * L'ONGLET « X » d'Admin › Réseaux sociaux (10/12/2026, Min's Telegram 6083). X n'a pas d'API chez nous : les posts sont
 * publiés et relevés PAR LE NAVIGATEUR sur le VPS (`outils/x-publier.mjs stats`, 2×/jour), qui envoie ses relevés au
 * collecteur (`POST /admin/reseaux/releves`). Cet onglet lit donc SEULEMENT la base (`GET /admin/reseaux/x`), jamais X en
 * direct. Même écran que TikTok : périodes, tuiles, courbe des abonnés, tableau des posts.
 */

export const AUCUN_RELEVE_X = 'Aucun relevé X pour l’instant : le relevé automatique (2 fois par jour) n’a encore rien envoyé.';

/** Jour de Paris 'AAAA-MM-JJ' d'un instant ISO ; illisible → ''. */
export const jourParis = (iso) => {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
};

/** Nom affiché d'un post : son texte, sinon « Post du JJ/MM » (heure de Paris), jamais l'identifiant. */
export const nomPost = (p) => {
  const titre = typeof p?.titre === 'string' ? p.titre.trim() : '';
  if (titre) return titre;
  const date = p?.publieLe ? new Date(p.publieLe) : null;
  if (date && !Number.isNaN(date.getTime())) {
    return `Post du ${date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', timeZone: 'Europe/Paris' })}`;
  }
  return 'Post sans texte';
};

/** Engagement d'un post : (j'aime + réponses + reposts + citations) / vues ; pas de vues → null. */
export const engagementX = (p) => {
  const vues = Number(p?.vues);
  if (!Number.isFinite(vues) || vues <= 0) return null;
  return ((Number(p.jaime) || 0) + (Number(p.reponses) || 0) + (Number(p.reposts) || 0) + (Number(p.citations) || 0)) / vues;
};

/** Le post est-il publié dans la période (`du`/`au` 'AAAA-MM-JJ', vides = tout) ? Sans date : seulement « tout ». */
export const dansPeriodeX = (p, du, au) => {
  if (!du && !au) return true;
  const j = jourParis(p?.publieLe);
  return Boolean(j) && (!du || j >= du) && (!au || j <= au);
};

/** Sommes des posts de la période (dernier relevé de chacun, compteurs cumulés). */
export const sommesX = (posts) => {
  const s = { nbPosts: posts.length, vues: 0, jaime: 0, reponses: 0, reposts: 0, citations: 0, signets: 0 };
  for (const p of posts) for (const k of ['vues', 'jaime', 'reponses', 'reposts', 'citations', 'signets']) s[k] += Number(p[k]) || 0;
  s.engagement = engagementX(s);
  return s;
};

const COLONNES = [
  { cle: 'publieLe', libelle: 'Date', valeur: (p) => p.publieLe ?? '', rendu: (p) => (p.publieLe ? new Date(p.publieLe).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' }) : '—') },
  { cle: 'vues', libelle: 'Vues', valeur: (p) => p.vues, rendu: (p) => entier(p.vues) },
  { cle: 'jaime', libelle: 'J’aime', valeur: (p) => p.jaime, rendu: (p) => entier(p.jaime) },
  { cle: 'reposts', libelle: 'Reposts', valeur: (p) => p.reposts, rendu: (p) => entier(p.reposts) },
  { cle: 'reponses', libelle: 'Réponses', valeur: (p) => p.reponses, rendu: (p) => entier(p.reponses) },
  { cle: 'citations', libelle: 'Citations', valeur: (p) => p.citations, rendu: (p) => entier(p.citations) },
  { cle: 'signets', libelle: 'Signets', valeur: (p) => p.signets, rendu: (p) => entier(p.signets) },
  { cle: 'engagement', libelle: 'Engagement', valeur: (p) => engagementX(p), rendu: (p) => taux(engagementX(p)) },
];

function Tuile({ libelle, valeur, precision }) {
  return (
    <div className="stat">
      <span className="stat__valeur">{valeur}</span>
      <span className="stat__libelle">{libelle}</span>
      {precision && <span className="stat__precision">{precision}</span>}
    </div>
  );
}

export default function ReseauxX() {
  const [donnees, setDonnees] = useState(null);
  const [erreur, setErreur] = useState('');
  const [periode, setPeriode] = useState('30j');
  const [libre, setLibre] = useState({ du: '', au: '' });
  const [tri, setTri] = useState({ cle: 'publieLe', sens: -1 });
  const { du, au } = useMemo(() => bornesPeriode(periode, libre), [periode, libre]);

  useEffect(() => {
    let actif = true;
    getX()
      .then(({ data }) => { if (actif) { setDonnees(data); setErreur(''); } })
      .catch((e) => { if (actif) setErreur(e?.response?.data?.message ?? 'Les chiffres X n’ont pas pu être chargés.'); });
    return () => { actif = false; };
  }, []);

  const compte = donnees?.compte ?? null;
  const posts = useMemo(() => (Array.isArray(donnees?.posts) ? donnees.posts : []), [donnees]);
  const lignes = useMemo(() => posts.filter((p) => dansPeriodeX(p, du, au)), [posts, du, au]);
  const somme = useMemo(() => sommesX(lignes), [lignes]);
  const courbe = useMemo(() => pointsAbonnes(donnees?.jours, du, au), [donnees, du, au]);
  const visibles = useMemo(() => {
    const col = COLONNES.find((c) => c.cle === tri.cle) ?? COLONNES[0];
    return [...lignes].sort((a, b) => {
      const va = col.valeur(a);
      const vb = col.valeur(b);
      if (va === vb) return 0;
      if (va === null || va === undefined) return 1;
      if (vb === null || vb === undefined) return -1;
      return (va < vb ? -1 : 1) * tri.sens;
    });
  }, [lignes, tri]);
  const trier = (cle) => setTri((t) => (t.cle === cle ? { cle, sens: -t.sens } : { cle, sens: -1 }));

  const vide = donnees && !compte && posts.length === 0;
  const releve = etatReleve(donnees?.dernierReleve);
  const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

  return (
    <div className="reseaux__pubs reseaux__x">
      {erreur && <div className="alert">{erreur}</div>}
      {!donnees && !erreur && <p className="reseaux__info">Chargement…</p>}
      {vide && <p className="reseaux__info reseaux__x-vide" role="status">{AUCUN_RELEVE_X}</p>}

      {donnees && !vide && (
        <>
          <p className={`reseaux__releve${releve.rouge ? ' reseaux__releve--rouge' : ''}`} role="status">{releve.texte}</p>
          <div className="reseaux__periode" role="group" aria-label="Période">
            {PERIODES_TIKTOK.map((p) => (
              <button key={p.cle} type="button" className={`btn-ghost btn-ghost--mini${periode === p.cle ? ' est-actif' : ''}`} aria-pressed={periode === p.cle} onClick={() => setPeriode(p.cle)}>
                {p.libelle}
              </button>
            ))}
            {periode === 'libre' && (
              <>
                <label className="champ"><span>Du</span><input type="date" value={libre.du} onChange={(e) => setLibre((l) => ({ ...l, du: e.target.value }))} /></label>
                <label className="champ"><span>Au</span><input type="date" value={libre.au} onChange={(e) => setLibre((l) => ({ ...l, au: e.target.value }))} /></label>
              </>
            )}
          </div>

          <div className="stats reseaux__tuiles reseaux__tuiles--tiktok">
            <Tuile libelle="Abonnés" valeur={entier(compte?.abonnes)} precision={compte?.nom ? `@${compte.nom}`.replace(/^@@/, '@') : 'au dernier relevé'} />
            <Tuile libelle="Vues" valeur={entier(somme.vues)} precision={`${pluriel(somme.nbPosts, 'post')} de la période`} />
            <Tuile libelle="J’aime" valeur={entier(somme.jaime)} precision="posts de la période" />
            <Tuile libelle="Reposts" valeur={entier(somme.reposts)} precision={somme.citations ? `+ ${entier(somme.citations)} citation${somme.citations > 1 ? 's' : ''}` : 'posts de la période'} />
            <Tuile libelle="Réponses" valeur={entier(somme.reponses)} precision="posts de la période" />
            <Tuile libelle="Taux d’engagement" valeur={taux(somme.engagement)} precision="(j’aime + réponses + reposts + citations) / vues" />
            <Tuile libelle="Posts" valeur={entier(somme.nbPosts)} precision={compte?.publications != null ? `${entier(compte.publications)} sur le compte` : 'publiés sur la période'} />
            <Tuile libelle="Signets" valeur={entier(somme.signets)} precision="posts de la période" />
          </div>

          {courbe.length > 0 && (
            <Graphique
              titre="Abonnés jour par jour"
              granularite="jour"
              type="lignes"
              agregat="dernier"
              series={[{ cle: 'abonnes', nom: 'Abonnés' }]}
              donnees={courbe}
            />
          )}
          <p className="reseaux__info reseaux__tiktok-limites">Chiffres relevés sur X par le navigateur 2 fois par jour (pas de lecture en direct). Les compteurs d’un post sont cumulés depuis sa publication.</p>

          {visibles.length === 0 ? (
            <p className="reseaux__info">Aucun post X publié sur cette période.</p>
          ) : (
            <div className="reseaux__tableau reseaux__tableau--yt">
              <table aria-label="Posts X">
                <thead>
                  <tr>
                    <th>Post</th>
                    {COLONNES.map((c) => (
                      <th key={c.cle} aria-sort={tri.cle === c.cle ? (tri.sens > 0 ? 'ascending' : 'descending') : 'none'}>
                        <button type="button" className="reseaux__tri" onClick={() => trier(c.cle)}>
                          {c.libelle}{tri.cle === c.cle ? (tri.sens > 0 ? ' ▲' : ' ▼') : ''}
                        </button>
                      </th>
                    ))}
                    <th>Lien</th>
                  </tr>
                </thead>
                <tbody>
                  {visibles.map((p) => (
                    <tr key={p.id}>
                      <td className="reseaux__nom"><span className="reseaux__publication"><span>{nomPost(p)}</span></span></td>
                      {COLONNES.map((c) => <td key={c.cle} className="reseaux__nombre">{c.rendu(p)}</td>)}
                      <td>{p.lien ? <a href={p.lien} target="_blank" rel="noopener noreferrer">Voir</a> : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
