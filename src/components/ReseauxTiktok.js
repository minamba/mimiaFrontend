import { useMemo, useState } from 'react';
import { autoriserTiktok } from '../lib/api/reseauxApi';
import { bornesPeriode, entier as entierReseaux } from '../lib/reseaux';
import { BandeauLive, useLive } from './ReseauxLive';
import Graphique from './Graphique';

/**
 * L'ONGLET « TIKTOK » d'Admin › Réseaux sociaux (09/12/2026, Min's 5943-5954). Lecture EN DIRECT au clic par l'API
 * officielle TikTok (lecture seule) : le site renvoie les chiffres du compte, les vidéos et les sommes de la période.
 * Pas de clé, pas de jeton ou jeton retiré : un message et le bouton « Connecter TikTok ». TikTok injoignable : les
 * dernières valeurs lues, avec la mention. Un échec TikTok ne touche jamais les autres onglets.
 */

export const PERIODES_TIKTOK = [
  { cle: 'auj', libelle: 'Aujourd’hui' },
  { cle: '3j', libelle: '3 jours' },
  { cle: '7j', libelle: '7 jours' },
  { cle: '30j', libelle: '30 jours' },
  { cle: 'tout', libelle: 'Depuis le lancement' },
  { cle: 'libre', libelle: 'Dates libres' },
];

export const NON_FOURNI_TIKTOK = 'TikTok ne fournit pas : vues par jour, portée, vues du profil, enregistrements, audience.';

const entier = (v) => entierReseaux(v);
/** Taux 0,0933 → « 9,3 % » ; absent → « — ». */
export const taux = (v) => (v === null || v === undefined ? '—' : `${(Number(v) * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`);

/**
 * Nom affiché d'une vidéo : titre (le serveur y met déjà la description si TikTok n'a pas de titre),
 * sinon « Vidéo du JJ/MM » (date de publication, heure de Paris), jamais l'identifiant numérique.
 */
export const nomVideo = (v) => {
  const titre = typeof v?.titre === 'string' ? v.titre.trim() : '';
  if (titre) return titre;
  const date = v?.publieLe ? new Date(v.publieLe) : null;
  if (date && !Number.isNaN(date.getTime())) {
    return `Vidéo du ${date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', timeZone: 'Europe/Paris' })}`;
  }
  return 'Vidéo sans titre';
};

const minusculeJour = (j) => ({ jour: String(j?.jour ?? j?.Jour ?? '').slice(0, 10), abonnes: j?.abonnes ?? j?.Abonnes });
/**
 * Points de la courbe des abonnés (relevés quotidiens en base : clics + historique TikTok Studio), limités à la
 * période choisie (`du`/`au` 'AAAA-MM-JJ', vides = tout).
 */
export const pointsAbonnes = (jours, du, au) => (Array.isArray(jours) ? jours : [])
  .map(minusculeJour)
  .filter((j) => j.jour && j.abonnes !== null && j.abonnes !== undefined && (!du || j.jour >= du) && (!au || j.jour <= au))
  .map((j) => ({ periode: `${j.jour}T12:00:00`, abonnes: Number(j.abonnes) }));

const COLONNES = [
  { cle: 'publieLe', libelle: 'Date', valeur: (v) => v.publieLe ?? '', rendu: (v) => (v.publieLe ? new Date(v.publieLe).toLocaleDateString('fr-FR') : '—') },
  { cle: 'vues', libelle: 'Vues', valeur: (v) => v.vues, rendu: (v) => entier(v.vues) },
  { cle: 'jaime', libelle: 'J’aime', valeur: (v) => v.jaime, rendu: (v) => entier(v.jaime) },
  { cle: 'commentaires', libelle: 'Commentaires', valeur: (v) => v.commentaires, rendu: (v) => entier(v.commentaires) },
  { cle: 'partages', libelle: 'Partages', valeur: (v) => v.partages, rendu: (v) => entier(v.partages) },
  { cle: 'engagement', libelle: 'Engagement', valeur: (v) => v.engagement, rendu: (v) => taux(v.engagement) },
];

/** Les noms de propriétés du site (PascalCase pour certains objets) ramenés en camelCase. */
const minuscule = (o) => (o && typeof o === 'object' && !Array.isArray(o)
  ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k.charAt(0).toLowerCase() + k.slice(1), v]))
  : o);

function Tuile({ libelle, valeur, precision }) {
  return (
    <div className="stat">
      <span className="stat__valeur">{valeur}</span>
      <span className="stat__libelle">{libelle}</span>
      {precision && <span className="stat__precision">{precision}</span>}
    </div>
  );
}

export function ConnecterTiktok({ reconnecter = false, raison }) {
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState('');
  const connecter = async () => {
    setEnCours(true);
    setErreur('');
    try {
      const { data } = await autoriserTiktok();
      window.location.assign(data.url);
    } catch (e) {
      setErreur(e?.response?.data?.message ?? 'La connexion à TikTok n’a pas pu démarrer.');
      setEnCours(false);
    }
  };
  return (
    <div className="reseaux__tiktok-connexion" role="note">
      <p>{reconnecter ? 'La connexion TikTok doit être refaite.' : 'TikTok n’est pas encore connecté.'}</p>
      {raison && <p className="reseaux__info">{raison}</p>}
      <button type="button" className="btn" onClick={connecter} disabled={enCours}>
        {reconnecter ? 'Reconnecter TikTok' : 'Connecter TikTok'}
      </button>
      <p className="reseaux__info">Lecture seule : abonnés, vidéos et leurs compteurs. Aucun droit de publication.</p>
      {erreur && <div className="alert">{erreur}</div>}
    </div>
  );
}

export default function ReseauxTiktok() {
  const [periode, setPeriode] = useState('30j');
  const [libre, setLibre] = useState({ du: '', au: '' });
  const [tri, setTri] = useState({ cle: 'publieLe', sens: -1 });
  const { du, au } = useMemo(() => bornesPeriode(periode, libre), [periode, libre]);
  const params = useMemo(() => ({ du: du || undefined, au: au || undefined }), [du, au]);
  const live = useLive('tiktok', null, params);
  const d = live.live;

  const compte = minuscule(d?.compte);
  const somme = minuscule(d?.periode);
  const courbe = useMemo(() => pointsAbonnes(d?.jours, du, au), [d, du, au]);
  const lignes = useMemo(() => (d?.videos ?? []).map(minuscule).filter((v) => v.dansPeriode), [d]);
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

  const etat = d?.etat;
  const aConnecter = etat === 'non_configure' || etat === 'a_reconnecter';
  const repli = etat === 'repli' || etat === 'erreur' || (aConnecter && Boolean(compte));
  const precision = somme?.nbVideos !== undefined ? `${somme.nbVideos} vidéo${somme.nbVideos > 1 ? 's' : ''} publiée${somme.nbVideos > 1 ? 's' : ''} sur la période` : undefined;
  // à connecter et rien à montrer : la carte « Connecter TikTok » seule (pas de bandeau qui répète, pas de périodes)
  const sansDonnees = aConnecter && !compte;

  return (
    <div className="reseaux__pubs reseaux__tiktok">
      {!sansDonnees && <BandeauLive {...live} />}
      {aConnecter && <ConnecterTiktok reconnecter={etat === 'a_reconnecter' && d?.raison !== 'TikTok n’est pas encore connecté.'} raison={etat === 'non_configure' ? d?.raison : undefined} />}
      {repli && compte && (
        <p className="reseaux__niveau2" role="note">
          TikTok injoignable pour l’instant : chiffres de la dernière lecture{d?.dernierReleve ? ` (${new Date(d.dernierReleve).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })})` : ''}.
        </p>
      )}
      {/* direct avec avertissement : la raison est déjà dans la bande « En direct · … · raison » (texteLive, lot Réseaux du 09/12) */}

      {!sansDonnees && <div className="reseaux__periode" role="group" aria-label="Période">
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
      </div>}

      {!d &&<p className="reseaux__info">Lecture de TikTok…</p>}
      {compte && (
        <>
          <div className="stats reseaux__tuiles reseaux__tuiles--tiktok">
            <Tuile libelle="Abonnés" valeur={entier(compte.abonnes)} precision={compte.nom ? `@${compte.nom}`.replace(/^@@/, '@') : undefined} />
            <Tuile libelle="Vues" valeur={entier(somme?.vues)} precision={precision} />
            <Tuile libelle="J’aime" valeur={entier(somme?.jaime)} precision="vidéos de la période" />
            <Tuile libelle="Partages" valeur={entier(somme?.partages)} precision="vidéos de la période" />
            <Tuile libelle="Commentaires" valeur={entier(somme?.commentaires)} precision="vidéos de la période" />
            <Tuile libelle="Taux d’engagement" valeur={taux(somme?.engagement)} precision="(j’aime + commentaires + partages) / vues" />
            <Tuile libelle="J’aime totaux du compte" valeur={entier(compte.jaimeTotal)} precision="depuis l’ouverture du compte" />
            <Tuile libelle="Vidéos" valeur={entier(compte.videos)} precision="publiées sur le compte" />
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
          <p className="reseaux__info reseaux__tiktok-limites">{NON_FOURNI_TIKTOK} Les compteurs d’une vidéo sont cumulés depuis sa publication.</p>
          {d?.complet === false && <p className="reseaux__info">Lecture limitée aux 200 vidéos les plus récentes.</p>}

          {visibles.length === 0 ? (
            <p className="reseaux__info">Aucune vidéo TikTok publiée sur cette période.</p>
          ) : (
            <div className="reseaux__tableau reseaux__tableau--yt">
              <table aria-label="Vidéos TikTok">
                <thead>
                  <tr>
                    <th>Vidéo</th>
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
                  {visibles.map((v) => (
                    <tr key={v.id}>
                      <td className="reseaux__nom">
                        <span className="reseaux__publication">
                          {v.vignetteUrl && <img src={v.vignetteUrl} alt="" className="reseaux__vignette reseaux__vignette--mini" loading="lazy" referrerPolicy="no-referrer" />}
                          <span>{nomVideo(v)}</span>
                        </span>
                      </td>
                      {COLONNES.map((c) => <td key={c.cle} className="reseaux__nombre">{c.rendu(v)}</td>)}
                      <td>{v.lien ? <a href={v.lien} target="_blank" rel="noopener noreferrer">Voir</a> : '—'}</td>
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
