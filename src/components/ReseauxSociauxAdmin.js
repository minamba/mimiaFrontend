import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import Onglets from './Onglets';
import Graphique from './Graphique';
import CalendrierPublications from './CalendrierPublications';
import iconePlanning from '../assets/reseaux/planning-manga-64.webp';
import ReseauxYoutube from './ReseauxYoutube';
import ReseauxTiktok from './ReseauxTiktok';
import ReseauxX from './ReseauxX';
import { BandeauLive, useLive } from './ReseauxLive';
import { getInstagram, getPubsMeta } from '../lib/api/reseauxApi';
import {
  MESURES, MESURES_INSTA, RANG_PASTILLE, bornesPeriode, derniersTotaux, entier, etatReleve, euros, gainsDuJour,
  libelleStatut, libelleType, lienGestionnaire, PERMISSION_INSIGHTS_IG, pointsCourbe, pourcent, ratios, resumeAbonnes, secondes,
  textePastille, texteReleveDuJour, texteSuivi, totaliserPub, totaliserPubs,
} from '../lib/reseaux';
import { LIBELLES_NIVEAU, niveauMeta, texteSeuilsMeta } from '../lib/seuilsMeta';
import './reseauxSociaux.css';

/**
 * L'ONGLET « RÉSEAUX SOCIAUX » — demande de Min's (Telegram 5082), plan validé le 07/12/2026 (5087).
 * Lot 1 : Pubs Meta (5 tuiles, tableau par pub, courbe par pub). Lot 2 : pastilles d'Othman, filtre par campagne,
 * Instagram (publications, gain du jour, abonnés). Calendrier des publications (lot 3).
 * X (10/12/2026, Min's 6083) : relevés en base seulement (navigateur du VPS, pas d'API). Les chiffres viennent du relevé automatique (VPS des agents, toutes les 6 h) ET, depuis le
 * 08/12 (Min's 5706), d'une lecture EN DIRECT faite par le site à l'ouverture de l'onglet (useLive, ReseauxLive.js).
 */
/** Sous-onglet à ouvrir une fois (posé par la page de retour TikTok), puis oublié. */
export const CLE_SOUS_ONGLET_RESEAUX = 'mimia-reseaux-sous-onglet';
function sousOngletInitial() {
  try {
    const v = sessionStorage.getItem(CLE_SOUS_ONGLET_RESEAUX);
    sessionStorage.removeItem(CLE_SOUS_ONGLET_RESEAUX);
    return v || 'pubs_meta';
  } catch { return 'pubs_meta'; }
}

/**
 * LE SOUS-ONGLET DEMANDÉ PAR L'ADRESSE (`/admin?onglet=reseaux&sous=planning`, Min's 6344, 10/12/2026) : l'icône
 * « Planning des publications » de la bulle en bas à gauche. Admin passe `demande = { sous, cle }`, la clé changeant
 * à chaque clic : le calendrier est alors remonté (vue Mois, aujourd'hui), même s'il était déjà ouvert.
 */
export const SOUS_ONGLETS_ADRESSE = {
  planning: 'calendrier', calendrier: 'calendrier', pubs_meta: 'pubs_meta', instagram: 'instagram', x: 'x', youtube: 'youtube', tiktok: 'tiktok',
};

export default function ReseauxSociauxAdmin({ demande = null }) {
  const [sousOnglet, setSousOnglet] = useState(() => SOUS_ONGLETS_ADRESSE[demande?.sous] ?? sousOngletInitial());
  const [cleCalendrier, setCleCalendrier] = useState(() => demande?.cle ?? 'initial');
  useEffect(() => {
    const cible = SOUS_ONGLETS_ADRESSE[demande?.sous];
    if (!cible) return;
    setSousOnglet(cible);
    setCleCalendrier(demande.cle);
  }, [demande]);

  return (
    <section className="reseaux">
      <Onglets
        mini
        etiquette="Réseaux sociaux"
        actif={sousOnglet}
        onChoisir={setSousOnglet}
        items={[
          // LES ICÔNES DES RÉSEAUX AU LIEU DES NOMS (Camara, 07/12/2026) ; le nom reste au survol.
          { cle: 'pubs_meta', libelle: 'Pubs Meta', icone: <IconeFacebook /> },
          { cle: 'instagram', libelle: 'Instagram', icone: <IconeInstagram /> },
          // X (10/12/2026, Min's 6083) : relevés faits par le navigateur du VPS, lus en base (pas d'API X).
          { cle: 'x', libelle: 'X', icone: <IconeX /> },
          // YOUTUBE (08/12/2026, Min's 5335-5336) : le vrai onglet (vues, abonnés, vidéos, statistiques détaillées).
          { cle: 'youtube', libelle: 'YouTube', icone: <IconeYoutube /> },
          // TIKTOK (09/12/2026, Min's 5943-5954) : stats en direct, API officielle, lecture seule.
          { cle: 'tiktok', libelle: 'TikTok', icone: <IconeTiktok /> },
          // Le calendrier vient après les réseaux (Camara, 08/12/2026).
          { cle: 'calendrier', libelle: 'Planning', icone: <IconeCalendrier /> },
        ]}
      />
      {sousOnglet === 'pubs_meta' && <PubsMeta />}
      {sousOnglet === 'instagram' && <Instagram />}
      {sousOnglet === 'calendrier' && <CalendrierPublications key={cleCalendrier} />}
      {sousOnglet === 'x' && <ReseauxX />}
      {sousOnglet === 'youtube' && <ReseauxYoutube />}
      {sousOnglet === 'tiktok' && <ReseauxTiktok />}
    </section>
  );
}

/* Les icônes des sous-onglets, dessinées ici (aucune image à charger). 24 x 24, nettes à toute taille. */
function IconeFacebook() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22">
      <circle cx="12" cy="12" r="11" fill="#1877F2" />
      <path fill="#fff" d="M13.4 23v-7.6h2.5l.4-3h-2.9v-1.9c0-.9.3-1.5 1.5-1.5h1.5V6.3c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.8v2.4H8v3h2.5V23z" />
    </svg>
  );
}

function IconeInstagram() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22">
      <defs>
        <radialGradient id="ig-degrade" cx="0.3" cy="1.07" r="1.2">
          <stop offset="0" stopColor="#fdd56b" />
          <stop offset="0.25" stopColor="#f9a43c" />
          <stop offset="0.5" stopColor="#e8356c" />
          <stop offset="0.8" stopColor="#b02fb5" />
          <stop offset="1" stopColor="#5b4fd8" />
        </radialGradient>
      </defs>
      <rect x="1" y="1" width="22" height="22" rx="6.5" fill="url(#ig-degrade)" />
      <rect x="5.5" y="5.5" width="13" height="13" rx="4" fill="none" stroke="#fff" strokeWidth="1.8" />
      <circle cx="12" cy="12" r="3.1" fill="none" stroke="#fff" strokeWidth="1.8" />
      <circle cx="16.1" cy="7.9" r="1" fill="#fff" />
    </svg>
  );
}

// PLANNING EN STYLE MANGA (10/12/2026, Min's 6103-6104) : l'icône « C shōnen orange » au lieu du trait.
// Dans un <svg> de 22 px comme les logos ronds : mêmes règles CSS (survol, menu replié du téléphone).
// Image de 64 px (nette en Retina jusqu'à 32 px affichés), WebP de 3,4 Ko.
function IconeCalendrier() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22">
      <image href={iconePlanning} width="24" height="24" />
    </svg>
  );
}

function IconeX() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22">
      <circle cx="12" cy="12" r="11" fill="#000" stroke="rgba(255,255,255,0.35)" />
      {/* La barre fine (bas-gauche vers haut-droite), puis la barre épaisse évidée. */}
      <path d="M17.3 6.5 6.8 17.5" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
      <path fill="#fff" d="M6.4 6.5h3.5l7.7 11H14.1z" />
      <path fill="#000" d="M8.1 7.4h1.3l6.5 9.2h-1.3z" />
    </svg>
  );
}

function IconeYoutube() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22">
      <rect x="1" y="4.5" width="22" height="15" rx="4.5" fill="#FF0000" />
      <path fill="#fff" d="M9.8 8.6v6.8l5.9-3.4z" />
    </svg>
  );
}

function IconeTiktok() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22">
      <circle cx="12" cy="12" r="11" fill="#000" stroke="rgba(255,255,255,0.35)" />
      {/* La note, trois fois : décalée en cyan et en rose, puis blanche par-dessus. */}
      <path fill="#25F4EE" d="M12.6 5.2h2.1c.2 1.5 1.2 2.6 2.7 2.8v2.1c-1-.1-1.9-.4-2.7-1v4.7a3.9 3.9 0 1 1-3.4-3.9v2.2a1.8 1.8 0 1 0 1.3 1.7z" transform="translate(-.6 -.4)" />
      <path fill="#FE2C55" d="M12.6 5.2h2.1c.2 1.5 1.2 2.6 2.7 2.8v2.1c-1-.1-1.9-.4-2.7-1v4.7a3.9 3.9 0 1 1-3.4-3.9v2.2a1.8 1.8 0 1 0 1.3 1.7z" transform="translate(.6 .4)" />
      <path fill="#fff" d="M12.6 5.2h2.1c.2 1.5 1.2 2.6 2.7 2.8v2.1c-1-.1-1.9-.4-2.7-1v4.7a3.9 3.9 0 1 1-3.4-3.9v2.2a1.8 1.8 0 1 0 1.3 1.7z" />
    </svg>
  );
}

const PERIODES = [
  { cle: 'auj', libelle: 'Aujourd’hui' },
  { cle: '3j', libelle: '3 jours' },
  { cle: '7j', libelle: '7 jours' },
  { cle: '30j', libelle: '30 jours' },
  { cle: 'tout', libelle: 'Depuis le lancement' },
  { cle: 'libre', libelle: 'Dates libres' },
];

/**
 * La valeur colorée selon les seuils de Min's (09/12/2026, `lib/seuilsMeta.js`) : 🟢 bon · 🟠 à surveiller · 🔴 à revoir.
 * Pas de couleur (texte brut) quand la valeur est absente, qu'il n'y a aucune impression ou pas de seuil.
 */
function ValeurSeuil({ cle, valeur, impressions, children }) {
  const niveau = niveauMeta(cle, valeur, impressions);
  if (!niveau) return children;
  return <span className={`reseaux__seuil reseaux__seuil--${niveau}`} title={LIBELLES_NIVEAU[niveau]}>{children}</span>;
}

/** Aucune vue de 3 s = pub image (pas de vidéo) : l'accroche n'a pas de sens → neutre, jamais rouge. */
const accrocheAJuger = (t, valeur) => (Number(t?.vues3s) > 0 ? valeur : null);

/** Les colonnes triables du tableau ; `valeur` lit la ligne (totaux + ratios). */
const COLONNES = [
  { cle: 'nom', libelle: 'Pub', valeur: (l) => l.nom?.toLocaleLowerCase('fr') ?? '' },
  {
    cle: 'pastille', libelle: 'Seuils Othman', valeur: (l) => RANG_PASTILLE[l.pastille?.code] ?? 9,
    rendu: (l) => <span title={l.pastille?.raison ?? ''} className={`reseaux__pastille reseaux__pastille--${l.pastille?.code ?? 'aucune'}`}>{textePastille(l.pastille)}</span>,
  },
  { cle: 'statut', libelle: 'Statut', valeur: (l) => libelleStatut(l.statut) },
  { cle: 'depense', libelle: 'Dépense', valeur: (l) => l.totaux.depense, rendu: (l) => euros(l.totaux.depense) },
  { cle: 'impressions', libelle: 'Impressions', valeur: (l) => l.totaux.impressions, rendu: (l) => entier(l.totaux.impressions) },
  { cle: 'clicsLien', libelle: 'Clics lien', valeur: (l) => l.totaux.clicsLien, rendu: (l) => entier(l.totaux.clicsLien) },
  { cle: 'ctrLien', libelle: 'CTR lien', valeur: (l) => l.ratios.ctrLien, rendu: (l) => <ValeurSeuil cle="ctrLien" valeur={l.ratios.ctrLien} impressions={l.totaux.impressions}>{pourcent(l.ratios.ctrLien)}</ValeurSeuil> },
  { cle: 'cpcLien', libelle: 'CPC lien', valeur: (l) => l.ratios.cpcLien, rendu: (l) => <ValeurSeuil cle="cpcLien" valeur={l.ratios.cpcLien} impressions={l.totaux.impressions}>{euros(l.ratios.cpcLien)}</ValeurSeuil> },
  { cle: 'cpm', libelle: 'CPM', valeur: (l) => l.ratios.cpm, rendu: (l) => <ValeurSeuil cle="cpm" valeur={l.ratios.cpm} impressions={l.totaux.impressions}>{euros(l.ratios.cpm)}</ValeurSeuil> },
  { cle: 'accroche', libelle: 'Accroche (vues 3 s / impr.)', valeur: (l) => l.ratios.accroche, rendu: (l) => <ValeurSeuil cle="accroche" valeur={accrocheAJuger(l.totaux, l.ratios.accroche)} impressions={l.totaux.impressions}>{pourcent(l.ratios.accroche)}</ValeurSeuil> },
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
  const [campagne, setCampagne] = useState('toutes');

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
  // 10/12 (plus de relevé programmé) : la période part avec la lecture, le site relit les jours jamais fermés
  const live = useLive('meta_ads', charger, du ? { du } : undefined);

  // Une ligne par pub ; une pub sans aucun jour sur la période reste listée (à 0) si elle est active,
  // pour qu'on la voie, mais n'entre dans les totaux qu'avec ses jours (cas 8 : totaux = somme des lignes).
  const toutes = useMemo(() => (donnees?.pubs ?? []).map((p) => {
    const totaux = totaliserPub(p.jours);
    return { ...p, totaux, ratios: ratios(totaux) };
  }), [donnees]);

  // Filtre par campagne (CBO principale, « Interaction Q1 devoirs »…) : tableau, tuiles et totaux suivent le filtre.
  const campagnes = useMemo(() => {
    const m = new Map();
    for (const l of toutes) if (l.campagne) m.set(String(l.campagne.id), l.campagne.nom);
    return [...m.entries()];
  }, [toutes]);
  const lignes = useMemo(
    () => (campagne === 'toutes' ? toutes : toutes.filter((l) => String(l.campagne?.id ?? 0) === campagne)),
    [toutes, campagne],
  );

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
      <BandeauLive {...live} />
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
        {periode === 'auj' && texteReleveDuJour(donnees?.dernierReleve) && <p className="reseaux__releve reseaux__releve--jour">{texteReleveDuJour(donnees?.dernierReleve)}</p>}
      </div>

      {campagnes.length > 1 && (
        <label className="champ reseaux__filtre">
          <span>Campagne</span>
          <select value={campagne} onChange={(e) => setCampagne(e.target.value)}>
            <option value="toutes">Toutes les campagnes</option>
            {campagnes.map(([id, nom]) => <option key={id} value={id}>{nom}</option>)}
          </select>
        </label>
      )}

      {erreur && <div className="alert">{erreur}</div>}

      <div className="stats reseaux__tuiles">
        <TuileTexte libelle="Dépensé" valeur={euros(totaux.depense)} />
        <TuileTexte libelle="Essais (base)" valeur={entier(totaux.essaisBase)} precision={campagne === 'toutes' ? 'comptés en base' : 'comptés en base, toutes campagnes'} />
        {campagne === 'toutes'
          ? <TuileTexte libelle="Coût par essai" valeur={euros(totaux.coutParEssai)} precision="dépense ÷ essais en base" />
          : <TuileTexte libelle="Coût par essai" valeur="—" precision="essais en base par campagne : lot 4" />}
        <TuileTexte libelle="CTR lien" valeur={pourcent(totaux.ctrLien)} />
        <TuileTexte libelle="CPC lien" valeur={euros(totaux.cpcLien)} />
      </div>

      {chargement && !donnees && <p className="reseaux__info">Chargement…</p>}
      {donnees && lignes.length === 0 && <p className="reseaux__info">Aucune pub relevée pour l’instant.</p>}

      {lignes.length > 0 && (
        <div className="reseaux__tableau reseaux__tableau--large">
          <table>
            <thead>
              <tr>
                {COLONNES.map((c) => (
                  <th key={c.cle} data-col={c.cle} aria-sort={tri.cle === c.cle ? (tri.sens > 0 ? 'ascending' : 'descending') : 'none'}>
                    <button type="button" className="reseaux__tri" onClick={() => trier(c.cle)} title={texteSeuilsMeta(c.cle) || undefined}>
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
                      {g.campagne && donnees?.suivi?.[String(g.campagne.id)] && (
                        <span className="reseaux__statut">
                          {donnees.suivi[String(g.campagne.id)] === 'A'
                            ? ' · seuils : jeu A (suivi fiable, coût par essai)'
                            : ' · seuils : jeu B (suivi pas fiable : repli CTR / CPC lien)'}
                          {texteSuivi(donnees.suiviDetail?.[String(g.campagne.id)], donnees.suiviFenetre)}
                        </span>
                      )}
                    </td>
                  </tr>
                  {g.lignes.map((l) => (
                    <tr
                      key={l.id}
                      className={`reseaux__ligne${pubOuverte === l.id ? ' est-ouverte' : ''}`}
                      onClick={() => setPubOuverte((o) => (o === l.id ? null : l.id))}
                    >
                      {COLONNES.map((c, i) => (
                        <td key={c.cle} data-col={i === 0 ? undefined : c.cle} className={i === 0 ? 'reseaux__nom' : 'reseaux__nombre'}>
                          {i === 0 ? (
                            <button type="button" className="reseaux__lien-pub" aria-expanded={pubOuverte === l.id}>
                              {l.nom || l.idExterne}
                            </button>
                          ) : c.cle === 'statut' ? (
                            // PLUS COLORÉ (07/12/2026) : le statut de la pub en pastille (vert actif, gris en pause…).
                            <span className={`reseaux__etat reseaux__etat--${String(l.statut ?? '').toLowerCase()}`}>{libelleStatut(l.statut)}</span>
                          ) : c.rendu(l)}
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
                <td />
                <td className="reseaux__nombre">{euros(totaux.depense)}</td>
                <td className="reseaux__nombre">{entier(totaux.impressions)}</td>
                <td className="reseaux__nombre">{entier(totaux.clicsLien)}</td>
                <td className="reseaux__nombre"><ValeurSeuil cle="ctrLien" valeur={totaux.ctrLien} impressions={totaux.impressions}>{pourcent(totaux.ctrLien)}</ValeurSeuil></td>
                <td className="reseaux__nombre"><ValeurSeuil cle="cpcLien" valeur={totaux.cpcLien} impressions={totaux.impressions}>{euros(totaux.cpcLien)}</ValeurSeuil></td>
                <td className="reseaux__nombre"><ValeurSeuil cle="cpm" valeur={totaux.cpm} impressions={totaux.impressions}>{euros(totaux.cpm)}</ValeurSeuil></td>
                <td className="reseaux__nombre"><ValeurSeuil cle="accroche" valeur={accrocheAJuger(totaux, totaux.accroche)} impressions={totaux.impressions}>{pourcent(totaux.accroche)}</ValeurSeuil></td>
                <td className="reseaux__nombre">{entier(totaux.essaisMeta)}</td>
                <td className="reseaux__nombre">{entier(totaux.essaisBase)}</td>
                <td className="reseaux__nombre">{euros(ratios(totaux).coutParEssai)}</td>
                <td className="reseaux__nombre">{entier(totaux.abonnementsMeta)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {lignes.length > 0 && (
        <p className="reseaux__info reseaux__legende reseaux__legende-seuils">
          <span className="reseaux__seuil reseaux__seuil--bon">🟢 bon</span>
          {' · '}<span className="reseaux__seuil reseaux__seuil--surveiller">🟠 à surveiller</span>
          {' · '}<span className="reseaux__seuil reseaux__seuil--revoir">🔴 à revoir</span>
          {' '}— CTR, CPC, CPM et accroche ; survolez l’en-tête d’une colonne pour ses seuils.
        </p>
      )}

      {lignes.length > 0 && (
        <p className="reseaux__info reseaux__legende">
          Pastilles = seuils d’Othman sur tout l’historique de la pub (comparés à la dépense affichée par Meta), simple indicateur,
          aucune action sur les pubs. Survolez une pastille pour la raison.
        </p>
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

/* ------------------------------------------------------------------ LOT 2 : INSTAGRAM */

/** Colonnes du tableau des publications (valeurs = derniers totaux connus ; « — » quand Instagram ne donne rien). */
const COLONNES_INSTA = [
  { cle: 'publieLe', libelle: 'Date', valeur: (l) => l.publieLe ?? '', rendu: (l) => (l.publieLe ? new Date(l.publieLe).toLocaleDateString('fr-FR') : '—') },
  { cle: 'type', libelle: 'Type', valeur: (l) => libelleType(l.type), rendu: (l) => libelleType(l.type) },
  ...MESURES_INSTA.map((m) => ({ cle: m.cle, libelle: m.nom, valeur: (l) => l.totaux[m.cle], rendu: (l) => entier(l.totaux[m.cle]) })),
  { cle: 'dureeMoyenneVueMs', libelle: 'Durée moy. vue', valeur: (l) => l.totaux.dureeMoyenneVueMs, rendu: (l) => secondes(l.totaux.dureeMoyenneVueMs) },
  { cle: 'tauxPassage', libelle: 'Taux de passage', valeur: (l) => l.totaux.tauxPassage, rendu: (l) => pourcent(l.totaux.tauxPassage) },
];

/** Mesures qu'Instagram ne donne qu'avec le droit insights (j'aime et commentaires sont publics). */
const MESURES_INSIGHTS_IG = ['vues', 'portee', 'enregistrements', 'partages', 'dureeMoyenneVueMs', 'tauxPassage'];

/** « – » dû au droit instagram_manage_insights manquant (et non à une mesure vide) → survol explicatif. */
export const permissionManquanteIg = (l, cle) => l.insights === 'droit_manquant'
  && MESURES_INSIGHTS_IG.includes(cle) && (l.totaux?.[cle] === null || l.totaux?.[cle] === undefined);

function Instagram() {
  const [donnees, setDonnees] = useState(null);
  const [erreur, setErreur] = useState('');
  const [tri, setTri] = useState({ cle: 'publieLe', sens: -1 });
  const [ouverte, setOuverte] = useState(null);

  const charger = useCallback(() => getInstagram()
    .then(({ data }) => { setDonnees(data); setErreur(''); })
    .catch((e) => setErreur(e?.response?.data?.message ?? 'Les chiffres Instagram n’ont pas pu être chargés.')), []);
  useEffect(() => { charger(); }, [charger]);
  const live = useLive('instagram', charger);

  const lignes = useMemo(() => (donnees?.publications ?? []).map((p) => ({ ...p, totaux: derniersTotaux(p.jours) })), [donnees]);
  const trier = (cle) => setTri((t) => (t.cle === cle ? { cle, sens: -t.sens } : { cle, sens: cle === 'type' ? 1 : -1 }));
  const [publications, stories] = useMemo(() => {
    const col = COLONNES_INSTA.find((c) => c.cle === tri.cle) ?? COLONNES_INSTA[0];
    const comparer = (a, b) => {
      const va = col.valeur(a);
      const vb = col.valeur(b);
      if (va === vb) return 0;
      if (va === null || va === undefined) return 1;
      if (vb === null || vb === undefined) return -1;
      return (va < vb ? -1 : 1) * tri.sens;
    };
    const triees = [...lignes].sort(comparer);
    return [triees.filter((l) => l.type !== 'story'), triees.filter((l) => l.type === 'story')];
  }, [lignes, tri]);

  const compte = donnees?.comptes?.[0] ?? null;
  const abonnes = resumeAbonnes(compte?.jours);
  const releve = etatReleve(donnees?.dernierReleve);
  const pub = lignes.find((l) => l.id === ouverte) ?? null;

  const tableau = (liste, titre) => (
    <div className="reseaux__tableau reseaux__tableau--large">
      <table aria-label={titre}>
        <thead>
          <tr>
            <th>Publication</th>
            {COLONNES_INSTA.map((c) => (
              <th key={c.cle} data-col={c.cle} aria-sort={tri.cle === c.cle ? (tri.sens > 0 ? 'ascending' : 'descending') : 'none'}>
                <button type="button" className="reseaux__tri" onClick={() => trier(c.cle)}>
                  {c.libelle}{tri.cle === c.cle ? (tri.sens > 0 ? ' ▲' : ' ▼') : ''}
                </button>
              </th>
            ))}
            <th>Lien</th>
          </tr>
        </thead>
        <tbody>
          {liste.map((l) => (
            <tr key={l.id} className={`reseaux__ligne${ouverte === l.id ? ' est-ouverte' : ''}`} onClick={() => setOuverte((o) => (o === l.id ? null : l.id))}>
              <td className="reseaux__nom">
                <button type="button" className="reseaux__lien-pub reseaux__publication" aria-expanded={ouverte === l.id}>
                  {l.vignetteUrl && <img src={l.vignetteUrl} alt="" className="reseaux__vignette reseaux__vignette--mini" loading="lazy" referrerPolicy="no-referrer" />}
                  <span>{l.nom || l.idExterne}</span>
                </button>
              </td>
              {/* PLUS COLORÉ (07/12/2026) : le type en pastille de couleur, chaque mesure dans sa teinte (data-col). */}
              {COLONNES_INSTA.map((c) => (
                <td key={c.cle} data-col={c.cle} className="reseaux__nombre">
                  {c.cle === 'type'
                    ? <span className={`reseaux__type reseaux__type--${l.type}`}>{c.rendu(l)}</span>
                    : permissionManquanteIg(l, c.cle)
                      ? <span className="reseaux__permission" title={PERMISSION_INSIGHTS_IG} aria-label={`${c.rendu(l)} — ${PERMISSION_INSIGHTS_IG}`}>{c.rendu(l)}</span>
                      : c.rendu(l)}
                </td>
              ))}
              <td>
                {l.lien ? <a className="reseaux__ouvrir" href={l.lien} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>Ouvrir ↗</a> : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="reseaux__pubs">
      <BandeauLive {...live} />
      {erreur && <div className="alert">{erreur}</div>}
      <div className="stats reseaux__tuiles">
        <TuileTexte libelle="Compte" valeur={compte?.nom ?? '—'} />
        <TuileTexte libelle="Abonnés" valeur={entier(abonnes.actuel)} precision="au dernier relevé" />
        <TuileTexte libelle="Gagnés" valeur={abonnes.gagnes === null ? '—' : `${abonnes.gagnes >= 0 ? '+' : ''}${entier(abonnes.gagnes)}`} precision="depuis le 1er relevé" />
        <TuileTexte libelle="Publications suivies" valeur={entier(lignes.length)} />
      </div>

      {(compte?.jours?.length ?? 0) > 0 && (
        <Graphique
          titre="Abonnés jour par jour"
          granularite="jour"
          type="lignes"
          agregat="aucun"
          series={[{ cle: 'abonnes', nom: 'Abonnés' }]}
          donnees={compte.jours.filter((j) => j.abonnes !== null && j.abonnes !== undefined).map((j) => ({ periode: `${j.jour}T12:00:00`, abonnes: j.abonnes }))}
        />
      )}

      {!donnees && !erreur && <p className="reseaux__info">Chargement…</p>}
      {donnees && lignes.length === 0 && <p className="reseaux__info">Aucune publication Instagram relevée pour l’instant.</p>}
      {publications.length > 0 && tableau(publications, 'Publications Instagram')}
      {stories.length > 0 && (
        <>
          <h3 className="reseaux__sous-titre">Stories (Instagram ne les garde que 24 h)</h3>
          {tableau(stories, 'Stories Instagram')}
        </>
      )}

      {pub && <CourbePublication pub={pub} />}

      <p className={`reseaux__releve${releve.rouge ? ' reseaux__releve--rouge' : ''}`} role="status">{releve.texte}</p>
    </div>
  );
}

/** Clic sur une publication : courbe « total » + « gain du jour » d'une mesure, et le détail jour par jour (cas 12). */
function CourbePublication({ pub }) {
  const [mesure, setMesure] = useState('vues');
  const gains = useMemo(() => gainsDuJour(pub.jours, mesure, pub.jourPublication), [pub, mesure]);
  const nom = MESURES_INSTA.find((m) => m.cle === mesure)?.nom ?? mesure;
  const points = gains.filter((g) => g.total !== null).map((g) => ({ periode: `${g.jour}T12:00:00`, total: g.total, gain: g.gain ?? 0 }));

  return (
    <div className="reseaux__courbe">
      <div className="reseaux__courbe-entete">
        {pub.vignetteUrl && <img src={pub.vignetteUrl} alt="" className="reseaux__vignette" loading="lazy" referrerPolicy="no-referrer" />}
        <div>
          <h3>{pub.nom || pub.idExterne}</h3>
          <p className="reseaux__info">
            {libelleType(pub.type)}
            {pub.publieLe ? ` · publié le ${new Date(pub.publieLe).toLocaleDateString('fr-FR')}` : ''}
            {pub.lien && (<>{' · '}<a href={pub.lien} target="_blank" rel="noopener noreferrer">Voir sur Instagram</a></>)}
          </p>
        </div>
      </div>
      <label className="champ reseaux__filtre">
        <span>Mesure</span>
        <select value={mesure} onChange={(e) => setMesure(e.target.value)}>
          {MESURES_INSTA.map((m) => <option key={m.cle} value={m.cle}>{m.nom}</option>)}
        </select>
      </label>
      {points.length === 0 ? (
        <p className="reseaux__info">Instagram ne donne pas cette mesure pour cette publication.</p>
      ) : (
        <Graphique
          titre={`${nom} jour par jour`}
          granularite="jour"
          type="lignes"
          agregat="aucun"
          series={[{ cle: 'total', nom: `${nom} (total)` }, { cle: 'gain', nom: 'Gain du jour' }]}
          donnees={points}
        />
      )}
      <div className="reseaux__tableau">
        <table aria-label="Jour par jour">
          <thead><tr><th>Jour</th><th>Total</th><th>Gain du jour</th></tr></thead>
          <tbody>
            {gains.map((g) => (
              <tr key={g.jour}>
                <td className="reseaux__nom">{new Date(`${g.jour}T12:00:00`).toLocaleDateString('fr-FR')}</td>
                <td className="reseaux__nombre">{entier(g.total)}</td>
                <td className="reseaux__nombre">
                  {g.gain === null ? '—' : `+${entier(g.gain)}`}{g.gain !== null && g.jours > 1 ? ` (${g.jours} j)` : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
