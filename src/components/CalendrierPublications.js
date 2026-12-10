import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ajouterPublication, getCalendrier, importerCalendrier, modifierPublication } from '../lib/api/reseauxApi';
import './calendrierManga.css';

/**
 * LE CALENDRIER DES PUBLICATIONS (Réseaux sociaux, lot 3, 07/12/2026, plan §2.3).
 * Vues Mois (défaut) / Semaine, précédent / suivant / Aujourd'hui. Une pastille par publication : réseau, format,
 * titre, couleur du statut (Idée gris, Prévu bleu, Prêt orange, Publié vert avec lien, Annulé barré). PAS de
 * glisser-déposer : on change la date dans la fiche.
 *
 * EN FENÊTRES (Camara, 07/12/2026) : un clic sur un JOUR ouvre la liste de ses publications, avec « + Ajouter une
 * publication ce jour » ; un clic sur une publication (dans la grille ou dans cette liste) ouvre sa fiche ET son
 * formulaire de modification dans une fenêtre. Fermer la fiche ramène à la liste du jour s'il y en avait une.
 * Les dates sont celles de Paris, telles qu'écrites par l'équipe (« AAAA-MM-JJTHH:mm »).
 */

export const STATUTS = [
  { cle: 'idee', libelle: 'Idée' },
  { cle: 'prevu', libelle: 'Prévu' },
  { cle: 'pret', libelle: 'Prêt' },
  { cle: 'publie', libelle: 'Publié' },
  { cle: 'annule', libelle: 'Annulé' },
];
const LIBELLE_STATUT = Object.fromEntries(STATUTS.map((s) => [s.cle, s.libelle]));
const RESEAUX = [
  { cle: 'instagram', libelle: 'Instagram', court: 'IG' },
  { cle: 'facebook', libelle: 'Facebook', court: 'FB' },
  { cle: 'x', libelle: 'X', court: 'X' },
  { cle: 'tiktok', libelle: 'TikTok', court: 'TT' },
  { cle: 'youtube', libelle: 'YouTube', court: 'YT' },
];
const COURT_RESEAU = Object.fromEntries(RESEAUX.map((r) => [r.cle, r.court]));
const LIBELLE_RESEAU = Object.fromEntries(RESEAUX.map((r) => [r.cle, r.libelle]));
const FORMATS = [
  { cle: 'post', libelle: 'Post' },
  { cle: 'reel', libelle: 'Reel' },
  { cle: 'carrousel', libelle: 'Carrousel' },
  { cle: 'story', libelle: 'Story' },
  { cle: 'video', libelle: 'Vidéo' },
  { cle: 'tweet', libelle: 'Tweet' },
  { cle: 'short', libelle: 'Short' },
];
/** Où se trouve l'identifiant et à quoi ressemble le lien, selon le réseau (YouTube : Shorts, 08/12/2026). */
// X (10/12/2026, Min's 6083) : l'id d'un post X est le nombre à la fin du lien …/status/<id>.
const LIBELLE_ID = { youtube: 'Id YouTube', tiktok: 'Id TikTok', x: 'Id X' };
const EXEMPLE_LIEN = { youtube: 'https://youtube.com/shorts/…', tiktok: 'https://www.tiktok.com/@mimia.fr/video/…', x: 'https://x.com/…/status/…' };
const LIBELLE_FORMAT = Object.fromEntries(FORMATS.map((f) => [f.cle, f.libelle]));
const JOURS_COURTS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

const deux = (n) => String(n).padStart(2, '0');
export const cleJour = (d) => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
const ajouterJours = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const lundi = (d) => ajouterJours(d, -((d.getDay() + 6) % 7));

/** Les jours affichés : 6 semaines complètes autour du mois, ou la semaine du lundi au dimanche. */
export function joursAffiches(vue, curseur) {
  if (vue === 'semaine') {
    const l = lundi(curseur);
    return Array.from({ length: 7 }, (_, i) => ajouterJours(l, i));
  }
  const debut = lundi(new Date(curseur.getFullYear(), curseur.getMonth(), 1));
  return Array.from({ length: 42 }, (_, i) => ajouterJours(debut, i));
}

function titrePeriode(vue, curseur) {
  if (vue === 'semaine') {
    const j = joursAffiches('semaine', curseur);
    const f = (d, annee) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', ...(annee ? { year: 'numeric' } : {}) });
    return `Semaine du ${f(j[0], false)} au ${f(j[6], true)}`;
  }
  const t = curseur.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

const heure = (prevuLe) => (prevuLe ?? '').slice(11, 16);

/** Cas figé 16 : « Publié » exige le lien de la publication (même règle côté API). */
export const MESSAGE_PUBLIE_SANS_LIEN = 'Une publication « Publié » doit avoir son lien (https://…).';
const EXPLICATION_PUBLIE = 'Pour passer en « Publié », ajoutez d’abord le lien de la publication (Modifier).';
export const INTERVALLE_RELECTURE_MS = 60_000;
const ECART_MIN_RETOUR_MS = 5_000; // focus + visibilitychange arrivent ensemble au retour : une seule relecture

const estUrl = (t) => /^https?:\/\//i.test((t ?? '').trim());

const vide = (jour) => ({
  titre: '', jour: jour ?? cleJour(new Date()), heure: '18:00', reseau: 'instagram', format: 'post', statut: 'prevu',
  notes: '', lien: '', idExterne: '', code: '', legende: '', lienVisuel: '', responsable: '',
});

export default function CalendrierPublications() {
  const [vue, setVue] = useState('mois');
  const [curseur, setCurseur] = useState(() => new Date());
  const [publications, setPublications] = useState([]);
  const [erreur, setErreur] = useState('');
  const [info, setInfo] = useState('');
  const [chargement, setChargement] = useState(false);
  const [ouverte, setOuverte] = useState(null); // la publication dont la fiche est ouverte
  const [formulaire, setFormulaire] = useState(null); // { id?, ...champs } en ajout / modification
  const [envoi, setEnvoi] = useState(false);
  const [jourChoisi, setJourChoisi] = useState(null); // « AAAA-MM-JJ » dont la liste est ouverte
  const [filtreReseau, setFiltreReseau] = useState(''); // '' = tous les réseaux
  const fichier = useRef(null);

  const jours = useMemo(() => joursAffiches(vue, curseur), [vue, curseur]);
  const du = cleJour(jours[0]);
  const au = cleJour(jours[jours.length - 1]);

  // « generation » : toute action locale (chargement, enregistrement, changement de période) l'avance ; une relecture
  // automatique partie AVANT ne s'applique pas (elle écraserait une donnée plus récente ou une autre période).
  const generation = useRef(0);
  const enCours = useRef(false);
  const derniereLecture = useRef(0);
  const [misAJourA, setMisAJourA] = useState(null);

  const charger = useCallback(async () => {
    const g = ++generation.current;
    setChargement(true);
    setErreur('');
    try {
      const { data } = await getCalendrier(du, au);
      if (g !== generation.current) return;
      setPublications(data?.publications ?? []);
      derniereLecture.current = Date.now();
      setMisAJourA(new Date());
    } catch (e) {
      if (g === generation.current) setErreur(e?.response?.data?.message ?? 'Le calendrier n’a pas pu être chargé.');
    } finally {
      setChargement(false);
    }
  }, [du, au]);

  useEffect(() => { charger(); }, [charger]);

  // MISE À JOUR AUTOMATIQUE (demande de Min's 6369) : relit NOTRE base (même GET, aucun appel aux réseaux) toutes
  // les 60 s tant que l'onglet du navigateur est visible, et tout de suite au retour sur l'onglet. Silencieuse :
  // pas de « chargement », pas d'erreur affichée, et la fenêtre ouverte (fiche + saisie) n'est jamais touchée.
  const relireEnSilence = useCallback(async () => {
    if (enCours.current || document.visibilityState !== 'visible') return;
    enCours.current = true;
    const g = generation.current;
    try {
      const { data } = await getCalendrier(du, au);
      if (g !== generation.current) return;
      setPublications(data?.publications ?? []);
      derniereLecture.current = Date.now();
      setMisAJourA(new Date());
    } catch {
      // On garde l'affichage ; la prochaine relecture réessaiera.
    } finally {
      enCours.current = false;
    }
  }, [du, au]);

  useEffect(() => {
    const minuterie = setInterval(relireEnSilence, INTERVALLE_RELECTURE_MS);
    const auRetour = () => {
      if (document.visibilityState === 'visible' && Date.now() - derniereLecture.current >= ECART_MIN_RETOUR_MS) relireEnSilence();
    };
    document.addEventListener('visibilitychange', auRetour);
    window.addEventListener('focus', auRetour);
    return () => {
      clearInterval(minuterie);
      document.removeEventListener('visibilitychange', auRetour);
      window.removeEventListener('focus', auRetour);
    };
  }, [relireEnSilence]);

  const parJour = useMemo(() => {
    const m = new Map();
    for (const p of publications) {
      if (filtreReseau && p.reseau !== filtreReseau) continue;
      const k = (p.prevuLe ?? '').slice(0, 10);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(p);
    }
    for (const l of m.values()) l.sort((a, b) => (a.prevuLe < b.prevuLe ? -1 : a.prevuLe > b.prevuLe ? 1 : 0));
    return m;
  }, [publications, filtreReseau]);

  const deplacer = (sens) => {
    setCurseur((c) => (vue === 'semaine'
      ? ajouterJours(c, 7 * sens)
      : new Date(c.getFullYear(), c.getMonth() + sens, 1)));
  };

  const remplacer = (p) => {
    generation.current += 1; // une relecture automatique en vol ne doit pas défaire cet enregistrement
    setPublications((liste) => {
      const autres = liste.filter((x) => x.id !== p.id);
      const k = (p.prevuLe ?? '').slice(0, 10);
      return k >= du && k <= au ? [...autres, p] : autres;
    });
  };

  const changerStatut = async (p, statut) => {
    if (p.statut === statut) return;
    if (statut === 'publie' && !(p.lien ?? '').trim()) { setErreur(MESSAGE_PUBLIE_SANS_LIEN); return; }
    setErreur('');
    try {
      const { data } = await modifierPublication(p.id, { statut });
      remplacer(data);
      setOuverte(data);
      setFormulaire((f) => (f && f.id === data.id ? { ...f, statut: data.statut } : f));
    } catch (e) {
      setErreur(e?.response?.data?.message ?? 'Le statut n’a pas pu être changé.');
    }
  };

  // Une publication s'ouvre directement en modification : fiche (statut en un clic, lien) + formulaire.
  const ouvrirPublication = (p) => {
    setErreur('');
    setOuverte(p);
    ouvrirModification(p);
  };

  const fermerFenetre = () => {
    setFormulaire(null);
    setOuverte(null);
  };

  const ouvrirModification = (p) => {
    setFormulaire({
      id: p.id, titre: p.titre ?? '', jour: (p.prevuLe ?? '').slice(0, 10), heure: heure(p.prevuLe) || '18:00',
      reseau: p.reseau, format: p.format, statut: p.statut, notes: p.notes ?? '', lien: p.lien ?? '',
      idExterne: p.idExterne ?? '', code: p.code ?? '',
      legende: p.legende ?? '', lienVisuel: p.lienVisuel ?? '', responsable: p.responsable ?? '',
    });
  };

  const enregistrer = async (ev) => {
    ev.preventDefault();
    const f = formulaire;
    if (!f.titre.trim()) { setErreur('Le titre est obligatoire.'); return; }
    if (!f.jour) { setErreur('La date est obligatoire.'); return; }
    if (f.lien.trim() && !estUrl(f.lien)) { setErreur('Le lien doit commencer par https://'); return; }
    if (f.statut === 'publie' && !f.lien.trim()) { setErreur(MESSAGE_PUBLIE_SANS_LIEN); return; }
    setEnvoi(true);
    setErreur('');
    const corps = {
      titre: f.titre.trim(), prevuLe: `${f.jour}T${f.heure || '12:00'}`, reseau: f.reseau, format: f.format, statut: f.statut,
      notes: f.notes, lien: f.lien.trim(), idExterne: f.idExterne.trim(), code: f.code.trim(),
      legende: f.legende, lienVisuel: f.lienVisuel.trim(), responsable: f.responsable.trim(),
    };
    try {
      const { data } = f.id ? await modifierPublication(f.id, corps) : await ajouterPublication(corps);
      remplacer(data);
      // Enregistré : la fenêtre se ferme ; la liste du jour (s'il y en avait une) suit la date enregistrée.
      setFormulaire(null);
      setOuverte(null);
      if (jourChoisi) setJourChoisi(corps.prevuLe.slice(0, 10));
    } catch (e) {
      setErreur(e?.response?.data?.message ?? 'La publication n’a pas pu être enregistrée.');
    } finally {
      setEnvoi(false);
    }
  };

  const importer = async (ev) => {
    const f = ev.target.files?.[0];
    ev.target.value = '';
    if (!f) return;
    setErreur('');
    setInfo('');
    try {
      const csv = await f.text();
      const { data } = await importerCalendrier(csv);
      setInfo(`Import : ${data.ajoutees} ajoutée(s), ${data.misesAJour} mise(s) à jour, ${data.ignorees} écartée(s) (remplaçants compris).`);
      charger();
    } catch (e) {
      setErreur(e?.response?.data?.message ?? 'Le fichier n’a pas pu être importé.');
    }
  };

  const aujourdhui = cleJour(new Date());
  const moisCourant = curseur.getMonth();

  return (
    <div className="cal">
      <div className="cal__barre">
        <div className="cal__nav" role="group" aria-label="Navigation">
          <button type="button" className="btn-ghost" onClick={() => deplacer(-1)} aria-label="Précédent">‹</button>
          <button type="button" className="btn-ghost" onClick={() => setCurseur(new Date())}>Aujourd’hui</button>
          <button type="button" className="btn-ghost" onClick={() => deplacer(1)} aria-label="Suivant">›</button>
        </div>
        <h3 className="cal__titre">{titrePeriode(vue, curseur)}</h3>
        <div className="cal__nav" role="group" aria-label="Vue">
          <button type="button" className={`btn-ghost${vue === 'mois' ? ' est-actif' : ''}`} aria-pressed={vue === 'mois'} onClick={() => setVue('mois')}>Mois</button>
          <button type="button" className={`btn-ghost${vue === 'semaine' ? ' est-actif' : ''}`} aria-pressed={vue === 'semaine'} onClick={() => setVue('semaine')}>Semaine</button>
        </div>
        <div className="cal__nav">
          <button type="button" className="btn btn--principal" onClick={() => { setOuverte(null); setFormulaire(vide(cleJour(curseur))); }}>+ Ajouter</button>
          <button type="button" className="btn-ghost" onClick={() => fichier.current?.click()}>Importer un CSV</button>
          <input ref={fichier} type="file" accept=".csv,text/csv" hidden onChange={importer} data-testid="import-csv" />
        </div>
      </div>

      <div className="cal__nav cal__nav--reseaux" role="group" aria-label="Réseau">
        <button type="button" className={`btn-ghost${filtreReseau === '' ? ' est-actif' : ''}`} aria-pressed={filtreReseau === ''} onClick={() => setFiltreReseau('')}>Tous les réseaux</button>
        {RESEAUX.map((r) => (
          <button key={r.cle} type="button" className={`btn-ghost cal__filtre-reseau cal__filtre-reseau--${r.cle}${filtreReseau === r.cle ? ' est-actif' : ''}`}
            aria-pressed={filtreReseau === r.cle} onClick={() => setFiltreReseau(r.cle)}>
            <span className={`cal__reseau cal__reseau--${r.cle}`}>{r.court}</span>{r.court !== r.libelle && ` ${r.libelle}`}
          </button>
        ))}
      </div>

      <ul className="cal__legende" aria-label="Légende des statuts">
        {STATUTS.map((s) => <li key={s.cle} className={`cal__pastille cal__pastille--${s.cle}`}>{s.libelle}</li>)}
      </ul>
      {misAJourA && (
        <p className="cal__maj" title="Le planning se met à jour tout seul chaque minute quand cet onglet est affiché.">
          {`Mis à jour à ${misAJourA.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`}
        </p>
      )}

      {erreur && !formulaire && <div className="alert">{erreur}</div>}
      {info && <p className="reseaux__info">{info}</p>}

      {/* LA FENÊTRE D'UNE PUBLICATION : fiche (statut, lien) + formulaire, ou formulaire seul pour un ajout. */}
      {formulaire && (
        <div className="modale cal__modale" role="dialog" aria-modal="true"
          aria-label={formulaire.id ? 'Publication' : 'Nouvelle publication'}
          onMouseDown={(e) => { if (e.target === e.currentTarget) fermerFenetre(); }}>
          <div className="modale__boite modale__boite--large cal__fenetre">
            {erreur && <div className="alert">{erreur}</div>}
            {ouverte && formulaire.id === ouverte.id && (
              <section className="cal__fiche" aria-label="Fiche de la publication">
                <div className="cal__fiche-entete">
                  <h4 className="cal__fiche-titre">
                    <span className={`cal__pastille cal__pastille--${ouverte.statut}`}>{LIBELLE_STATUT[ouverte.statut] ?? ouverte.statut}</span>{' '}
                    {ouverte.titre}
                  </h4>
                  <button type="button" className="btn-ghost" onClick={fermerFenetre} aria-label="Fermer la fiche">✕</button>
                </div>
                <p className="reseaux__info">
                  {LIBELLE_RESEAU[ouverte.reseau] ?? ouverte.reseau} · {LIBELLE_FORMAT[ouverte.format] ?? ouverte.format} ·{' '}
                  {new Date(`${ouverte.prevuLe.slice(0, 10)}T12:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                  {' '}à {heure(ouverte.prevuLe).replace(':', 'h')}
                  {ouverte.code && <> · {ouverte.code}</>}
                </p>
                {ouverte.statut === 'publie' && ouverte.lien && (
                  <p><a href={ouverte.lien} target="_blank" rel="noopener noreferrer">Voir la publication ↗</a></p>
                )}
                {/* Le visuel s'ouvre d'un clic s'il est en ligne ; un chemin de fichier n'est jamais un lien. */}
                {estUrl(ouverte.lienVisuel) && (
                  <p><a href={ouverte.lienVisuel.trim()} target="_blank" rel="noopener noreferrer">Ouvrir le visuel ↗</a></p>
                )}
                <div className="cal__nav" role="group" aria-label="Changer le statut">
                  {STATUTS.map((s) => {
                    const bloque = s.cle === 'publie' && ouverte.statut !== 'publie' && !(ouverte.lien ?? '').trim();
                    return (
                      <button key={s.cle} type="button" className={`btn-ghost cal__statut-btn${ouverte.statut === s.cle ? ' est-actif' : ''}`}
                        aria-pressed={ouverte.statut === s.cle} disabled={bloque} title={bloque ? EXPLICATION_PUBLIE : undefined}
                        aria-describedby={bloque ? 'cal-publie-sans-lien' : undefined}
                        onClick={() => changerStatut(ouverte, s.cle)}>{s.libelle}</button>
                    );
                  })}
                </div>
                {ouverte.statut !== 'publie' && !(ouverte.lien ?? '').trim() && (
                  <p id="cal-publie-sans-lien" className="cal__aide">{EXPLICATION_PUBLIE}</p>
                )}
              </section>
            )}
            <form className="cal__fiche cal__fiche--formulaire" onSubmit={enregistrer} aria-label={formulaire.id ? 'Modifier la publication' : 'Ajouter une publication'}>
              {!formulaire.id && <h4 className="cal__fiche-titre">Nouvelle publication</h4>}
              <div className="cal__champs">
                <label className="champ cal__champ--large"><span>Titre</span>
                  <input value={formulaire.titre} maxLength={300} onChange={(e) => setFormulaire({ ...formulaire, titre: e.target.value })} required />
                </label>
                <label className="champ"><span>Date</span>
                  <input type="date" value={formulaire.jour} onChange={(e) => setFormulaire({ ...formulaire, jour: e.target.value })} required />
                </label>
                <label className="champ"><span>Heure</span>
                  <input type="time" value={formulaire.heure} onChange={(e) => setFormulaire({ ...formulaire, heure: e.target.value })} />
                </label>
                <label className="champ"><span>Réseau</span>
                  <select value={formulaire.reseau} onChange={(e) => setFormulaire({
                    ...formulaire, reseau: e.target.value,
                    // TikTok n'a que des vidéos : « Post » (valeur par défaut) devient « Vidéo » ; un autre format choisi reste.
                    format: e.target.value === 'tiktok' && formulaire.format === 'post' ? 'video' : formulaire.format,
                  })}>
                    {RESEAUX.map((r) => <option key={r.cle} value={r.cle}>{r.libelle}</option>)}
                  </select>
                </label>
                <label className="champ"><span>Format</span>
                  <select value={formulaire.format} onChange={(e) => setFormulaire({ ...formulaire, format: e.target.value })}>
                    {FORMATS.map((f) => <option key={f.cle} value={f.cle}>{f.libelle}</option>)}
                  </select>
                </label>
                <label className="champ"><span>Statut</span>
                  <select value={formulaire.statut} onChange={(e) => setFormulaire({ ...formulaire, statut: e.target.value })}>
                    {STATUTS.map((s) => <option key={s.cle} value={s.cle}>{s.libelle}</option>)}
                  </select>
                  {formulaire.statut === 'publie' && !formulaire.lien.trim() && (
                    <small className="cal__aide">« Publié » exige le lien de la publication ci-dessous.</small>
                  )}
                </label>
                <label className="champ"><span>Responsable</span>
                  <input value={formulaire.responsable} maxLength={100} placeholder="ex. Slimane" onChange={(e) => setFormulaire({ ...formulaire, responsable: e.target.value })} />
                </label>
                <label className="champ"><span>Repère (ex. IG-07)</span>
                  <input value={formulaire.code} maxLength={40} onChange={(e) => setFormulaire({ ...formulaire, code: e.target.value })} />
                </label>
                <label className="champ cal__champ--large"><span>Lien (une fois publié)</span>
                  <input type="url" value={formulaire.lien} placeholder={EXEMPLE_LIEN[formulaire.reseau] ?? 'https://www.instagram.com/p/…'} onChange={(e) => setFormulaire({ ...formulaire, lien: e.target.value })} />
                </label>
                <label className="champ cal__champ--large"><span>{LIBELLE_ID[formulaire.reseau] ?? 'Id Instagram'}</span>
                  <input value={formulaire.idExterne} maxLength={100} onChange={(e) => setFormulaire({ ...formulaire, idExterne: e.target.value })} />
                </label>
                <label className="champ cal__champ--large"><span>Lien du visuel</span>
                  <input value={formulaire.lienVisuel} maxLength={1000} placeholder="livraisons/… ou https://…" onChange={(e) => setFormulaire({ ...formulaire, lienVisuel: e.target.value })} />
                </label>
                <label className="champ cal__champ--large"><span>Légende</span>
                  <textarea rows={3} value={formulaire.legende} maxLength={4000} onChange={(e) => setFormulaire({ ...formulaire, legende: e.target.value })} />
                </label>
                <label className="champ cal__champ--large"><span>Notes</span>
                  <textarea rows={3} value={formulaire.notes} maxLength={4000} onChange={(e) => setFormulaire({ ...formulaire, notes: e.target.value })} />
                </label>
              </div>
              <div className="cal__actions">
                <button type="button" className="btn-ghost" onClick={fermerFenetre}>Annuler</button>
                <button type="submit" className="btn btn--principal" disabled={envoi}>{envoi ? 'Enregistrement…' : 'Enregistrer'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* LA FENÊTRE D'UN JOUR : ses publications dans l'ordre de l'heure, et l'ajout à cette date. */}
      {jourChoisi && !formulaire && (
        <div className="modale cal__modale" role="dialog" aria-modal="true" aria-label={`Publications du ${jourChoisi}`}
          onMouseDown={(e) => { if (e.target === e.currentTarget) setJourChoisi(null); }}>
          <div className="modale__boite cal__fenetre">
            <div className="cal__fiche-entete">
              <h4 className="cal__fiche-titre">
                {(() => {
                  const t = new Date(`${jourChoisi}T12:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
                  return t.charAt(0).toUpperCase() + t.slice(1);
                })()}
              </h4>
              <button type="button" className="btn-ghost" onClick={() => setJourChoisi(null)} aria-label="Fermer le jour">✕</button>
            </div>
            {(parJour.get(jourChoisi) ?? []).length === 0 ? (
              <p className="reseaux__info">Rien de prévu ce jour-là.</p>
            ) : (
              <ul className="cal__jour-liste">
                {(parJour.get(jourChoisi) ?? []).map((p) => (
                  <li key={p.id}>
                    <button type="button" className={`cal__jour-ligne cal__jour-ligne--${p.statut}`} onClick={() => ouvrirPublication(p)}>
                      <span className="cal__jour-ligne-heure">{heure(p.prevuLe).replace(':', 'h')}</span>
                      <span className={`cal__pastille cal__pastille--${p.statut}`}>{LIBELLE_STATUT[p.statut] ?? p.statut}</span>
                      <span className="cal__jour-ligne-type">{LIBELLE_RESEAU[p.reseau] ?? p.reseau} · {LIBELLE_FORMAT[p.format] ?? p.format}</span>
                      <span className="cal__jour-ligne-titre">{p.titre}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="cal__actions">
              <button type="button" className="btn btn--principal" onClick={() => { setOuverte(null); setFormulaire(vide(jourChoisi)); }}>
                + Ajouter une publication ce jour
              </button>
            </div>
          </div>
        </div>
      )}

      {chargement && publications.length === 0 && <p className="reseaux__info">Chargement…</p>}

      <div className={`cal__grille cal__grille--${vue}`}>
        {JOURS_COURTS.map((j) => <div key={j} className="cal__entete-jour" aria-hidden="true">{j}</div>)}
        {jours.map((d) => {
          const k = cleJour(d);
          const liste = parJour.get(k) ?? [];
          const horsMois = vue === 'mois' && d.getMonth() !== moisCourant;
          return (
            <div key={k} className={`cal__jour${horsMois ? ' est-hors-mois' : ''}${k === aujourdhui ? ' est-aujourdhui' : ''}${liste.length === 0 ? ' est-vide' : ''}`} data-jour={k}
              role="button" tabIndex={0} aria-label={`Voir le ${d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}`}
              onClick={() => setJourChoisi(k)}
              onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setJourChoisi(k); } }}>
              <div className="cal__date">
                <span className="cal__date-mobile">{d.toLocaleDateString('fr-FR', { weekday: 'short' })} </span>
                {d.getDate()}
                {d.getDate() === 1 && vue === 'mois' && <span> {d.toLocaleDateString('fr-FR', { month: 'short' })}</span>}
              </div>
              {liste.map((p) => (
                <button key={p.id} type="button" className={`cal__pastille cal__pastille--${p.statut}`}
                  title={`${LIBELLE_STATUT[p.statut] ?? p.statut} — ${p.titre}`}
                  onClick={(e) => { e.stopPropagation(); ouvrirPublication(p); }}>
                  <span className="cal__statut-court">{LIBELLE_STATUT[p.statut] ?? p.statut}</span>
                  <span className={`cal__reseau cal__reseau--${p.reseau}`}>{COURT_RESEAU[p.reseau] ?? p.reseau}</span>
                  <span className="cal__format">{LIBELLE_FORMAT[p.format] ?? p.format}</span>
                  {vue === 'semaine' && <span className="cal__heure">{heure(p.prevuLe)}</span>}
                  <span className="cal__titre-pub">{p.titre}</span>
                </button>
              ))}
            </div>
          );
        })}
      </div>
      {!chargement && publications.length === 0 && !erreur && (
        <p className="reseaux__info">Aucune publication prévue sur cette période.</p>
      )}
    </div>
  );
}
