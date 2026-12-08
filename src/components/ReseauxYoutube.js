import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Graphique from './Graphique';
import { getYoutube } from '../lib/api/reseauxApi';
import { entier as entierReseaux, etatReleve, gainsDuJour, PERMISSION_YT_N2 } from '../lib/reseaux';
import { BandeauLive, useLive } from './ReseauxLive';
import {
  abonnesYoutube, analytiquePeriode, decimal, dureeVideo, jjmm, jourParis, libelleSource, resumeAnalytiqueVideo, serieAbonnes,
  gainsVideos, joursDeReleve, serieReleves, serieVuesChaine, vuesPeriode,
} from '../lib/youtube';

/**
 * L'ONGLET « YOUTUBE » d'Admin › Réseaux sociaux (08/12/2026, demande de Min's 5335-5336, niveaux 1 et 2 validés).
 * Même style que l'onglet Instagram. Les chiffres viennent du relevé automatique (VPS des agents) et, depuis le 08/12
 * (Min's 5706), d'une lecture EN DIRECT faite par le site à l'ouverture de l'onglet (useLive). Niveau 2 (YouTube Analytics) absent → « – » et un bandeau discret, jamais d'erreur.
 */

const FILTRES = [
  { cle: 'tout', libelle: 'Tout' },
  { cle: 'short', libelle: 'Shorts' },
  { cle: 'video', libelle: 'Vidéos' },
];

/** Nombre français ; absent → « – » (tiret court partout dans l'onglet, comme demandé). */
const entier = (v) => { const t = entierReseaux(v); return t === '—' ? '–' : t; };

const libelleTypeYt = (t) => ({ short: 'Short', video: 'Vidéo' }[t] ?? t ?? '–');
// un nombre négatif s'écrit lui aussi avec « – » (toLocaleString rend « -3 »)
const signe = (v) => (v === null || v === undefined ? '–' : `${v >= 0 ? '+' : '–'}${entier(Math.abs(v))}`);

const COLONNES = [
  { cle: 'publieLe', libelle: 'Date', valeur: (l) => l.publieLe ?? '', rendu: (l) => (l.publieLe ? new Date(l.publieLe).toLocaleDateString('fr-FR') : '–') },
  { cle: 'type', libelle: 'Type', valeur: (l) => l.type, rendu: (l) => libelleTypeYt(l.type) },
  { cle: 'dureeS', libelle: 'Durée', valeur: (l) => l.dureeS, rendu: (l) => dureeVideo(l.dureeS) },
  { cle: 'vues', libelle: 'Vues', valeur: (l) => l.dernier?.vues, rendu: (l) => entier(l.dernier?.vues) },
  { cle: 'jaime', libelle: 'J’aime', valeur: (l) => l.dernier?.jaime, rendu: (l) => entier(l.dernier?.jaime) },
  { cle: 'commentaires', libelle: 'Commentaires', valeur: (l) => l.dernier?.commentaires, rendu: (l) => entier(l.dernier?.commentaires) },
  { cle: 'gain', libelle: 'Gain du jour', valeur: (l) => l.gain, rendu: (l) => (l.gain === null ? '–' : `+${entier(l.gain)}`) },
  { cle: 'minutes', libelle: 'Minutes regardées', n2: true, valeur: (l) => l.n2.minutes, rendu: (l) => entier(l.n2.minutes === null ? null : Math.round(l.n2.minutes)) },
  { cle: 'dureeMoyenne', libelle: 'Durée moy. vue', n2: true, valeur: (l) => l.n2.dureeMoyenneS, rendu: (l) => dureeVideo(l.n2.dureeMoyenneS) },
  { cle: 'pourcentage', libelle: '% moyen vu', n2: true, valeur: (l) => l.n2.pourcentage, rendu: (l) => decimal(l.n2.pourcentage, ' %') },
  {
    cle: 'abonnes', libelle: 'Abonnés +/–', n2: true,
    valeur: (l) => (l.n2.gagnes === null && l.n2.perdus === null ? null : (l.n2.gagnes ?? 0) - (l.n2.perdus ?? 0)),
    rendu: (l) => (l.n2.gagnes === null && l.n2.perdus === null ? '–' : `+${entier(l.n2.gagnes ?? 0)} / –${entier(l.n2.perdus ?? 0)}`),
  },
  { cle: 'source', libelle: 'Source principale', n2: true, valeur: (l) => l.n2.principale, rendu: (l) => (l.n2.principale ? libelleSource(l.n2.principale) : '–') },
];

function Tuile({ libelle, valeur, precision, classe, titre }) {
  return (
    <div className={`stat${classe ? ` ${classe}` : ''}`}>
      <span className="stat__valeur" title={titre}>{valeur}</span>
      <span className="stat__libelle">{libelle}</span>
      {precision && <span className="stat__precision">{precision}</span>}
    </div>
  );
}

// #2 : le niveau 2 s'arrête au dernier jour publié par YouTube (2-3 j de retard) et le dit.
const precisionVues = (r, n) => {
  if (r.analytique) return `${n} jours jusqu’au ${jjmm(r.jusquAu)} (YouTube publie avec 2-3 j de retard)`;
  if (r.depuis) return `depuis le ${jjmm(r.depuis)}`;
  return `${n} derniers jours`;
};

export default function ReseauxYoutube({ aujourdhui = jourParis() }) {
  const [donnees, setDonnees] = useState(null);
  const [erreur, setErreur] = useState('');
  const [filtre, setFiltre] = useState('tout');
  const [tri, setTri] = useState({ cle: 'publieLe', sens: -1 });
  const [ouverte, setOuverte] = useState(null);

  const charger = useCallback(() => getYoutube()
    .then(({ data }) => { setDonnees(data); setErreur(''); })
    .catch((e) => setErreur(e?.response?.data?.message ?? 'Les chiffres YouTube n’ont pas pu être chargés.')), []);
  useEffect(() => { charger(); }, [charger]);
  const live = useLive('youtube', charger);

  const niveau2 = Boolean(donnees?.niveau2);
  const lignes = useMemo(() => (donnees?.videos ?? []).map((v) => {
    const gains = gainsDuJour(v.jours, 'vues', v.jourPublication);
    const dernierGain = gains.length > 0 ? gains[gains.length - 1].gain : null;
    return { ...v, gain: dernierGain, n2: resumeAnalytiqueVideo(v.analytique) };
  }), [donnees]);

  const colonnes = COLONNES;
  const visibles = useMemo(() => {
    const col = colonnes.find((c) => c.cle === tri.cle) ?? colonnes[0];
    const comparer = (a, b) => {
      const va = col.valeur(a);
      const vb = col.valeur(b);
      if (va === vb) return 0;
      if (va === null || va === undefined) return 1;
      if (vb === null || vb === undefined) return -1;
      return (va < vb ? -1 : 1) * tri.sens;
    };
    return lignes.filter((l) => filtre === 'tout' || l.type === filtre).sort(comparer);
  }, [lignes, filtre, tri, colonnes]);
  const trier = (cle) => setTri((t) => (t.cle === cle ? { cle, sens: -t.sens } : { cle, sens: cle === 'type' || cle === 'source' ? 1 : -1 }));

  const compte = donnees?.comptes?.[0] ?? null;
  const abonnes = abonnesYoutube(compte?.jours, aujourdhui);
  const vues7 = vuesPeriode(donnees, 7, aujourdhui);
  const vues30 = vuesPeriode(donnees, 30, aujourdhui);
  const anal30 = analytiquePeriode(donnees, 30, aujourdhui);
  const precisionN2 = anal30.jusquAu ? `30 jours jusqu’au ${jjmm(anal30.jusquAu)}` : undefined;
  const releve = etatReleve(donnees?.dernierReleve);
  const video = lignes.find((l) => l.id === ouverte) ?? null;

  // #3 : courbe des vues de la chaîne. Niveau 2 = vues de chaque jour ; sinon une barre par relevé = vues gagnées depuis
  // le relevé précédent (règle du maximum chaîne / vidéos, v2 du 08/12), sur un axe d'un point par jour calendaire.
  const serieVues = useMemo(() => serieVuesChaine(donnees, aujourdhui), [donnees, aujourdhui]);
  const joursReleves = useMemo(() => joursDeReleve(donnees), [donnees]);
  const vuesParJour = serieVues.points.map((p) => ({ periode: `${p.jour}T12:00:00`, vues: p.vues }));
  const serieAbo = serieAbonnes(compte?.jours);
  const abonnesParJour = serieAbo.points.map((p) => ({ periode: `${p.jour}T12:00:00`, abonnes: p.abonnes }));

  // #5 : le tableau reste dans la colonne et défile ; on le dit quand il déborde.
  const cadreTableau = useRef(null);
  const [deborde, setDeborde] = useState(false);
  useEffect(() => {
    const el = cadreTableau.current;
    if (!el) return undefined;
    const mesurer = () => setDeborde(el.scrollWidth > el.clientWidth + 1);
    mesurer();
    window.addEventListener('resize', mesurer);
    return () => window.removeEventListener('resize', mesurer);
  }, [visibles, niveau2]);

  return (
    <div className="reseaux__pubs reseaux__youtube">
      <BandeauLive {...live} />
      {erreur && <div className="alert">{erreur}</div>}
      {donnees && !niveau2 && (
        <p className="reseaux__niveau2" role="note">Statistiques détaillées YouTube pas encore autorisées : minutes regardées, % moyen vu, abonnés par vidéo et sources de vues s’afficheront dès qu’elles le seront.</p>
      )}

      {/* Défauts connus Omar 08/12 : 6 tuiles (niveau 2) = grille 3 × 2 (plus de 6e tuile seule) ; nom de chaîne sur une ligne */}
      <div className={`stats reseaux__tuiles${niveau2 ? ' reseaux__tuiles--6' : ''}`}>
        <Tuile libelle="Chaîne" valeur={compte?.nom ?? '–'} classe="stat--chaine-yt" titre={compte?.nom} />
        <Tuile
          libelle="Abonnés"
          valeur={entier(abonnes.actuel)}
          precision={abonnes.gain === null ? 'au dernier relevé' : `${signe(abonnes.gain)} ${abonnes.depuis ? `depuis le ${jjmm(abonnes.depuis)}` : 'sur 7 jours'}`}
        />
        <Tuile libelle="Vues 7 j" valeur={entier(vues7.valeur)} precision={precisionVues(vues7, 7)} />
        <Tuile libelle="Vues 30 j" valeur={entier(vues30.valeur)} precision={precisionVues(vues30, 30)} />
        {niveau2 && <Tuile libelle="Minutes regardées 30 j" valeur={entier(anal30.minutes === null ? null : Math.round(anal30.minutes))} precision={precisionN2} />}
        {niveau2 && <Tuile libelle="% moyen regardé" valeur={decimal(anal30.pourcentage, ' %')} precision={precisionN2} />}
      </div>

      {/* 08/12 02h23 (« ça plante » au 1er vrai relevé) : avec UN seul point, la barre unique prenait toute la largeur et
          la courbe des abonnés restait vide (une ligne d'un point ne se dessine pas). Courbe dès 2 points ; avant, une phrase. */}
      {vuesParJour.length === 1 && (
        <p className="reseaux__info">Vues de la chaîne : pas encore assez de relevés pour tracer une courbe (elle apparaîtra dès 2 jours de relevés).</p>
      )}
      {abonnesParJour.length === 1 && (
        <p className="reseaux__info">Abonnés de la chaîne : pas encore assez de relevés pour tracer une courbe (elle apparaîtra dès 2 jours de relevés).</p>
      )}
      {vuesParJour.length > 1 && (serieVues.mode === 'jour' ? (
        <Graphique
          titre="Vues de la chaîne jour par jour"
          description={`YouTube Analytics, jusqu’au ${jjmm(serieVues.au)} (YouTube publie avec 2-3 j de retard).`}
          granularite="jour" type="barres" agregat="somme" series={[{ cle: 'vues', nom: 'Vues' }]} donnees={vuesParJour}
        />
      ) : (
        <Graphique
          titre="Vues de la chaîne entre deux relevés"
          description={`${serieVues.releves} relevé${serieVues.releves > 1 ? 's' : ''} du ${jjmm(serieVues.du)} au ${jjmm(serieVues.au)} : chaque barre = vues gagnées depuis le relevé précédent (au 1er relevé, seules les vidéos nouvelles comptent) ; 0 les jours sans relevé.`}
          granularite="jour" type="barres" agregat="somme" series={[{ cle: 'vues', nom: 'Vues' }]} donnees={vuesParJour}
        />
      ))}
      {abonnesParJour.length > 1 && (
        <Graphique
          titre="Abonnés de la chaîne"
          description={`${serieAbo.releves} relevé${serieAbo.releves > 1 ? 's' : ''} du ${jjmm(serieAbo.du)} au ${jjmm(serieAbo.au)} ; un jour sans relevé reprend le dernier nombre connu.`}
          granularite="jour" type="lignes" agregat="dernier" series={[{ cle: 'abonnes', nom: 'Abonnés' }]} donnees={abonnesParJour}
        />
      )}

      {!donnees && !erreur && <p className="reseaux__info">Chargement…</p>}
      {donnees && lignes.length === 0 && <p className="reseaux__info">Aucune vidéo YouTube relevée pour l’instant.</p>}

      {lignes.length > 0 && (
        <>
          <div className="reseaux__filtres-yt" role="group" aria-label="Type de vidéo">
            {FILTRES.map((f) => (
              <button key={f.cle} type="button" className={`reseaux__puce${filtre === f.cle ? ' est-active' : ''}`} aria-pressed={filtre === f.cle} onClick={() => setFiltre(f.cle)}>
                {f.libelle}
              </button>
            ))}
          </div>
          {deborde && <p className="reseaux__defiler" aria-hidden="true">Faites défiler le tableau vers la droite pour voir toutes les colonnes →</p>}
          <div className="reseaux__tableau reseaux__tableau--yt" ref={cadreTableau}>
            <table aria-label="Vidéos YouTube">
              <thead>
                <tr>
                  <th>Vidéo</th>
                  {colonnes.map((c) => (
                    <th key={c.cle} data-col={`yt-${c.cle}`} aria-sort={tri.cle === c.cle ? (tri.sens > 0 ? 'ascending' : 'descending') : 'none'}>
                      <button type="button" className="reseaux__tri" onClick={() => trier(c.cle)}>
                        {c.libelle}{tri.cle === c.cle ? (tri.sens > 0 ? ' ▲' : ' ▼') : ''}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibles.map((l) => (
                  <tr key={l.id} className={`reseaux__ligne${ouverte === l.id ? ' est-ouverte' : ''}`} onClick={() => setOuverte((o) => (o === l.id ? null : l.id))}>
                    <td className="reseaux__nom">
                      <span className="reseaux__publication">
                        {l.vignetteUrl && <img src={l.vignetteUrl} alt="" className="reseaux__vignette reseaux__vignette--mini" loading="lazy" referrerPolicy="no-referrer" />}
                        {l.lien
                          ? <a href={l.lien} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>{l.nom || l.idExterne}</a>
                          : <span>{l.nom || l.idExterne}</span>}
                      </span>
                      <button type="button" className="reseaux__lien-pub reseaux__detail-yt" aria-expanded={ouverte === l.id}>
                        {ouverte === l.id ? 'Masquer le détail' : 'Voir le détail'}
                      </button>
                    </td>
                    {colonnes.map((c) => (
                      <td key={c.cle} data-col={`yt-${c.cle}`} className="reseaux__nombre">
                        {c.cle === 'type'
                          ? <span className={`reseaux__type reseaux__type--yt-${l.type}`}>{c.rendu(l)}</span>
                          : c.n2 && !niveau2
                            ? <span className="reseaux__permission" title={PERMISSION_YT_N2} aria-label={`${c.rendu(l)} — ${PERMISSION_YT_N2}`}>{c.rendu(l)}</span>
                            : c.rendu(l)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {visibles.length === 0 && <p className="reseaux__info">Aucune vidéo de ce type.</p>}
        </>
      )}

      {video && <DetailVideo video={video} niveau2={niveau2} joursReleves={joursReleves} />}

      <p className={`reseaux__releve${releve.rouge ? ' reseaux__releve--rouge' : ''}`} role="status">{releve.texte}</p>
    </div>
  );
}

/** Clic sur une vidéo : ses vues jour par jour et la répartition de ses sources de vues (niveau 2). */
function DetailVideo({ video, niveau2, joursReleves }) {
  const avecN2 = (video.analytique ?? []).length > 0;
  // #3 : sans niveau 2, une barre par relevé (vues gagnées depuis le précédent) sur un axe d'un point par jour calendaire
  const serie = useMemo(() => {
    if (avecN2) return null;
    // du jour de son 1er relevé (point de départ) au dernier : 2 points dès le 2e relevé, même pour une vidéo ancienne
    const mesJours = (video.jours ?? []).map((j) => j.jour);
    return serieReleves(gainsVideos([video], joursReleves), mesJours);
  }, [video, avecN2, joursReleves]);
  const points = useMemo(() => {
    if (avecN2) {
      return video.analytique.filter((j) => j.vues !== null && j.vues !== undefined).map((j) => ({ periode: `${j.jour}T12:00:00`, vues: Number(j.vues) }));
    }
    return serie.points.map((p) => ({ periode: `${p.jour}T12:00:00`, vues: p.vues }));
  }, [video, avecN2, serie]);
  const sources = Object.entries(video.n2.sources).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const max = sources.length > 0 ? sources[0][1] : 0;
  const total = sources.reduce((s, [, v]) => s + v, 0);

  return (
    <div className="reseaux__courbe">
      <div className="reseaux__courbe-entete">
        {video.vignetteUrl && <img src={video.vignetteUrl} alt="" className="reseaux__vignette" loading="lazy" referrerPolicy="no-referrer" />}
        <div>
          <h3>{video.nom || video.idExterne}</h3>
          <p className="reseaux__info">
            {libelleTypeYt(video.type)}
            {video.publieLe ? ` · publiée le ${new Date(video.publieLe).toLocaleDateString('fr-FR')}` : ''}
            {video.dureeS !== null && video.dureeS !== undefined ? ` · ${dureeVideo(video.dureeS)}` : ''}
            {video.lien && (<>{' · '}<a href={video.lien} target="_blank" rel="noopener noreferrer">Voir sur YouTube</a></>)}
          </p>
        </div>
      </div>
      {points.length < 2 ? (
        <p className="reseaux__info">Pas encore assez de relevés pour tracer les vues jour par jour (la courbe apparaîtra dès 2 jours de relevés).</p>
      ) : (
        <Graphique
          titre={avecN2 ? 'Vues jour par jour (YouTube Analytics)' : 'Vues gagnées entre deux relevés'}
          description={avecN2 ? undefined : `${serie.releves} relevé${serie.releves > 1 ? 's' : ''} du ${jjmm(serie.du)} au ${jjmm(serie.au)} : chaque barre = vues gagnées depuis le relevé précédent (au 1er relevé, seules les vidéos nouvelles comptent) ; 0 les jours sans relevé.`}
          granularite="jour"
          type="barres"
          agregat="somme"
          series={[{ cle: 'vues', nom: 'Vues' }]}
          donnees={points}
        />
      )}
      <h4 className="reseaux__sous-titre">D’où viennent les vues</h4>
      {!niveau2 || sources.length === 0 ? (
        <p className="reseaux__info">–{niveau2 ? ' (aucune source relevée pour cette vidéo)' : ' (statistiques détaillées pas encore autorisées)'}</p>
      ) : (
        <ul className="reseaux__sources" aria-label="Sources de vues">
          {sources.map(([cle, vues]) => (
            <li key={cle}>
              <span className="reseaux__source-nom">{libelleSource(cle)}</span>
              <span className="reseaux__source-barre"><span style={{ width: `${Math.max(2, (vues / max) * 100)}%` }} /></span>
              <span className="reseaux__source-chiffre">{`${entier(vues)} vue${vues > 1 ? 's' : ''} (${decimal((vues / total) * 100, ' %')})`}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
