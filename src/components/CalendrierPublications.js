import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ajouterPublication, getCalendrier, importerCalendrier, modifierPublication } from '../lib/api/reseauxApi';

/**
 * LE CALENDRIER DES PUBLICATIONS (Réseaux sociaux, lot 3, 07/12/2026, plan §2.3).
 * Vues Mois (défaut) / Semaine, précédent / suivant / Aujourd'hui. Une pastille par publication : réseau, format,
 * titre, couleur du statut (Idée gris, Prévu bleu, Prêt orange, Publié vert avec lien, Annulé barré). Fiche au clic,
 * « + Ajouter », modification et changement de statut. PAS de glisser-déposer : on change la date dans la fiche.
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
];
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
  const fichier = useRef(null);

  const jours = useMemo(() => joursAffiches(vue, curseur), [vue, curseur]);
  const du = cleJour(jours[0]);
  const au = cleJour(jours[jours.length - 1]);

  const charger = useCallback(async () => {
    setChargement(true);
    setErreur('');
    try {
      const { data } = await getCalendrier(du, au);
      setPublications(data?.publications ?? []);
    } catch (e) {
      setErreur(e?.response?.data?.message ?? 'Le calendrier n’a pas pu être chargé.');
    } finally {
      setChargement(false);
    }
  }, [du, au]);

  useEffect(() => { charger(); }, [charger]);

  const parJour = useMemo(() => {
    const m = new Map();
    for (const p of publications) {
      const k = (p.prevuLe ?? '').slice(0, 10);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(p);
    }
    for (const l of m.values()) l.sort((a, b) => (a.prevuLe < b.prevuLe ? -1 : a.prevuLe > b.prevuLe ? 1 : 0));
    return m;
  }, [publications]);

  const deplacer = (sens) => {
    setCurseur((c) => (vue === 'semaine'
      ? ajouterJours(c, 7 * sens)
      : new Date(c.getFullYear(), c.getMonth() + sens, 1)));
  };

  const remplacer = (p) => {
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
    } catch (e) {
      setErreur(e?.response?.data?.message ?? 'Le statut n’a pas pu être changé.');
    }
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
      setFormulaire(null);
      setOuverte(data);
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

      <ul className="cal__legende" aria-label="Légende des statuts">
        {STATUTS.map((s) => <li key={s.cle} className={`cal__pastille cal__pastille--${s.cle}`}>{s.libelle}</li>)}
      </ul>

      {erreur && <div className="alert">{erreur}</div>}
      {info && <p className="reseaux__info">{info}</p>}

      {formulaire && (
        <form className="cal__fiche" onSubmit={enregistrer} aria-label={formulaire.id ? 'Modifier la publication' : 'Ajouter une publication'}>
          <h4 className="cal__fiche-titre">{formulaire.id ? 'Modifier la publication' : 'Nouvelle publication'}</h4>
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
              <select value={formulaire.reseau} onChange={(e) => setFormulaire({ ...formulaire, reseau: e.target.value })}>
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
              <input type="url" value={formulaire.lien} placeholder="https://www.instagram.com/p/…" onChange={(e) => setFormulaire({ ...formulaire, lien: e.target.value })} />
            </label>
            <label className="champ"><span>Id Instagram</span>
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
            <button type="button" className="btn-ghost" onClick={() => setFormulaire(null)}>Annuler</button>
            <button type="submit" className="btn btn--principal" disabled={envoi}>{envoi ? 'Enregistrement…' : 'Enregistrer'}</button>
          </div>
        </form>
      )}

      {ouverte && !formulaire && (
        <section className="cal__fiche" aria-label="Fiche de la publication">
          <div className="cal__fiche-entete">
            <h4 className="cal__fiche-titre">
              <span className={`cal__pastille cal__pastille--${ouverte.statut}`}>{LIBELLE_STATUT[ouverte.statut] ?? ouverte.statut}</span>{' '}
              {ouverte.titre}
            </h4>
            <button type="button" className="btn-ghost" onClick={() => setOuverte(null)} aria-label="Fermer la fiche">✕</button>
          </div>
          <p className="reseaux__info">
            {LIBELLE_RESEAU[ouverte.reseau] ?? ouverte.reseau} · {LIBELLE_FORMAT[ouverte.format] ?? ouverte.format} ·{' '}
            {new Date(`${ouverte.prevuLe.slice(0, 10)}T12:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            {' '}à {heure(ouverte.prevuLe).replace(':', 'h')}
            {ouverte.code && <> · {ouverte.code}</>}
          </p>
          <dl className="cal__details">
            <dt>Responsable</dt><dd>{ouverte.responsable || '—'}</dd>
            <dt>Visuel</dt>
            <dd className="cal__visuel">
              {!ouverte.lienVisuel ? '—' : estUrl(ouverte.lienVisuel)
                ? <a href={ouverte.lienVisuel.trim()} target="_blank" rel="noopener noreferrer">{ouverte.lienVisuel}</a>
                : <code>{ouverte.lienVisuel}</code>}
            </dd>
            <dt>Légende</dt><dd className="cal__notes">{ouverte.legende || '—'}</dd>
            {ouverte.notes && <><dt>Notes</dt><dd className="cal__notes">{ouverte.notes}</dd></>}
          </dl>
          {ouverte.statut === 'publie' && ouverte.lien && (
            <p><a href={ouverte.lien} target="_blank" rel="noopener noreferrer">Voir la publication ↗</a></p>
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
            <button type="button" className="btn-ghost" onClick={() => ouvrirModification(ouverte)}>Modifier</button>
          </div>
          {ouverte.statut !== 'publie' && !(ouverte.lien ?? '').trim() && (
            <p id="cal-publie-sans-lien" className="cal__aide">{EXPLICATION_PUBLIE}</p>
          )}
        </section>
      )}

      {chargement && publications.length === 0 && <p className="reseaux__info">Chargement…</p>}

      <div className={`cal__grille cal__grille--${vue}`}>
        {JOURS_COURTS.map((j) => <div key={j} className="cal__entete-jour" aria-hidden="true">{j}</div>)}
        {jours.map((d) => {
          const k = cleJour(d);
          const liste = parJour.get(k) ?? [];
          const horsMois = vue === 'mois' && d.getMonth() !== moisCourant;
          return (
            <div key={k} className={`cal__jour${horsMois ? ' est-hors-mois' : ''}${k === aujourdhui ? ' est-aujourdhui' : ''}${liste.length === 0 ? ' est-vide' : ''}`} data-jour={k}>
              <div className="cal__date">
                <span className="cal__date-mobile">{d.toLocaleDateString('fr-FR', { weekday: 'short' })} </span>
                {d.getDate()}
                {d.getDate() === 1 && vue === 'mois' && <span> {d.toLocaleDateString('fr-FR', { month: 'short' })}</span>}
              </div>
              {liste.map((p) => (
                <button key={p.id} type="button" className={`cal__pastille cal__pastille--${p.statut}`}
                  title={`${LIBELLE_STATUT[p.statut] ?? p.statut} — ${p.titre}`}
                  onClick={() => { setFormulaire(null); setOuverte(p); }}>
                  <span className="cal__statut-court">{LIBELLE_STATUT[p.statut] ?? p.statut}</span>
                  <span className="cal__reseau">{COURT_RESEAU[p.reseau] ?? p.reseau}</span>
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
