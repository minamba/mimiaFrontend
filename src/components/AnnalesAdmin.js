import { useCallback, useEffect, useState } from 'react';
import {
  chercherAnnales, deposerAnnale, genererFicheAnnale, genererToutesFiches, getAnnales, getPdfAnnale,
  modifierFicheAnnale, regenererToutesAnnales, rejeterAnnale, supprimerAnnale, supprimerToutesAnnales,
  validerAnnale, validerToutesAnnales,
} from '../lib/api/annalesApi';
import Loader from './Loader';
import './annales.css';

const STATUTS = {
  A_GENERER: 'Fiche à écrire',
  A_VALIDER: 'À valider',
  VALIDEE: 'Validée',
  REJETEE: 'Rejetée',
};

const ORDRE = ['A_VALIDER', 'A_GENERER', 'VALIDEE', 'REJETEE'];

const dateCourte = (valeur) =>
  valeur ? new Date(valeur).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : null;

const messageDe = (e, defaut) => e?.response?.data?.message ?? defaut;

/** Ouvre un PDF de sujet dans un nouvel onglet (la route demande d'être connecté : on passe par un blob). */
async function ouvrirPdf(sujetId, documentId) {
  const fenetre = window.open('', '_blank');
  try {
    const { data } = await getPdfAnnale(sujetId, documentId);
    const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
    if (fenetre) fenetre.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch {
    fenetre?.close();
  }
}

/** Un sujet : ses PDF, sa fiche (modifiable), ses boutons. */
function Sujet({ sujet, occupe, onAction }) {
  const [fiche, setFiche] = useState(sujet.fiche ?? '');
  const [confirmer, setConfirmer] = useState(false);
  const modifiee = fiche.trim() !== (sujet.fiche ?? '').trim();

  useEffect(() => { setFiche(sujet.fiche ?? ''); }, [sujet.fiche]);

  return (
    <li className={`annx-sujet annx-sujet--${sujet.statut.toLowerCase()}`}>
      <div className="annx-sujet__tete">
        <p className="annx-sujet__titre">
          <span className="annx-diplome">{sujet.diplome}</span> <strong>{sujet.epreuve}</strong> · sujet {sujet.annee}
        </p>
        <span className={`annx-statut annx-statut--${sujet.statut.toLowerCase()}`}>{STATUTS[sujet.statut] ?? sujet.statut}</span>
      </div>

      <p className="annx-docs">
        {sujet.documents.map((d) => (
          <button key={d.id} type="button" className="annx-lien" onClick={() => ouvrirPdf(sujet.id, d.id)}>
            {d.nom} ↗
          </button>
        ))}
        {sujet.source && <span className="annx-doux"> · {sujet.source === 'dépôt manuel' ? 'dépôt manuel' : 'page officielle'}</span>}
      </p>

      {sujet.erreur && <div className="alert">{sujet.erreur}</div>}
      {/* #92 : une fiche coupée (calculée par le serveur) ne se valide pas : la compléter ou la réécrire. */}
      {sujet.alerte && (
        <div className="alert" role="alert">
          Fiche coupée ({sujet.alerte}) : complétez-la à la main ou réécrivez-la avant de la valider.
        </div>
      )}

      {sujet.statut !== 'A_GENERER' || sujet.fiche ? (
        <details className="annx-fiche" open={sujet.statut === 'A_VALIDER'}>
          <summary>
            Fiche de structure{sujet.ficheLe && <span className="annx-doux"> · écrite le {dateCourte(sujet.ficheLe)}</span>}
            {sujet.valideLe && <span className="annx-doux"> · validée le {dateCourte(sujet.valideLe)}</span>}
          </summary>
          <textarea
            className="annx-fiche__texte"
            value={fiche}
            onChange={(e) => setFiche(e.target.value)}
            rows={18}
            aria-label={`Fiche de ${sujet.epreuve}`}
          />
          {modifiee && (
            <button type="button" className="btn btn--compact" disabled={occupe}
              onClick={() => onAction(() => modifierFicheAnnale(sujet.id, fiche))}>
              Enregistrer la fiche
            </button>
          )}
        </details>
      ) : null}

      <div className="annx-actions">
        {sujet.statut === 'A_VALIDER' && (
          <button type="button" className="btn btn--compact" disabled={occupe || modifiee || Boolean(sujet.alerte)}
            title={modifiee ? 'Enregistrez d’abord la fiche' : sujet.alerte ? 'Fiche coupée : à compléter ou réécrire' : undefined}
            onClick={() => onAction(() => validerAnnale(sujet.id))}>
            Valider
          </button>
        )}
        {/* SUR TOUTES LES FICHES, validées comprises (29/11/2026, Camara : « refaire la description »). Une fiche
            validée réécrite repasse « à valider ». */}
        <button type="button" className="btn-ghost" disabled={occupe}
          title={sujet.statut === 'VALIDEE' ? 'La fiche réécrite repassera « à valider »' : undefined}
          onClick={() => onAction(() => genererFicheAnnale(sujet.id), true)}>
          {sujet.fiche ? 'Réécrire la fiche' : 'Écrire la fiche'} (≈ 0,06 $)
        </button>
        {sujet.statut === 'A_VALIDER' && (
          <button type="button" className="btn-ghost" disabled={occupe}
            onClick={() => onAction(() => rejeterAnnale(sujet.id))}>
            Rejeter
          </button>
        )}
        {confirmer ? (
          <>
            <button type="button" className="btn btn--compact btn--danger" disabled={occupe}
              onClick={() => onAction(() => supprimerAnnale(sujet.id))}>
              Oui, supprimer
            </button>
            <button type="button" className="btn-ghost" onClick={() => setConfirmer(false)}>Annuler</button>
          </>
        ) : (
          <button type="button" className="btn-ghost annx-supprimer" disabled={occupe} onClick={() => setConfirmer(true)}>
            Supprimer
          </button>
        )}
      </div>
    </li>
  );
}

/** Le dépôt manuel, en secours : une épreuve, une année, un à quatre PDF. */
function Depot({ epreuves, anneeCible, occupe, onAction }) {
  const [code, setCode] = useState('');
  const [annee, setAnnee] = useState(anneeCible);
  const [fichiers, setFichiers] = useState([]);

  return (
    <form
      className="annx-depot"
      onSubmit={(e) => {
        e.preventDefault();
        if (!code || fichiers.length === 0) return;
        onAction(() => deposerAnnale(code, annee, fichiers)).then((ok) => { if (ok) setFichiers([]); });
      }}
    >
      <label>
        Épreuve
        <select value={code} onChange={(e) => setCode(e.target.value)}>
          <option value="">Choisir…</option>
          {epreuves.map((ep) => <option key={ep.code} value={ep.code}>{ep.libelle}</option>)}
        </select>
      </label>
      <label>
        Année du sujet
        <input type="number" min={2020} max={anneeCible} value={annee} onChange={(e) => setAnnee(Number(e.target.value))} />
      </label>
      <label>
        PDF (4 au plus)
        <input type="file" accept="application/pdf" multiple onChange={(e) => setFichiers([...e.target.files].slice(0, 4))} />
      </label>
      <button type="submit" className="btn btn--compact" disabled={occupe || !code || fichiers.length === 0}>
        Déposer
      </button>
    </form>
  );
}

/**
 * L'ONGLET « LES ANNALES » — Camara, le 29/11/2026. Une fois par an, le serveur cherche la page officielle des
 * sujets, télécharge celui de chaque épreuve et en écrit la fiche de structure ; ici, on la relit, on la corrige au
 * besoin et on la valide. Seule une fiche validée sert aux professeurs (exercices type, quand l'enfant est prêt) ; la
 * valider efface les sujets des années précédentes de cette épreuve. Si la recherche échoue, on colle le lien de la
 * page ; en dernier recours, on dépose le PDF.
 */
export default function AnnalesAdmin() {
  const [donnees, setDonnees] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [occupe, setOccupe] = useState(false);
  const [lien, setLien] = useState('');
  // LE FILTRE PAR DIPLÔME (29/11/2026, Camara) : 43 épreuves d'un coup, c'est illisible.
  const [diplome, setDiplome] = useState('');
  const [statut, setStatut] = useState('');
  // Les actions groupées qui coûtent ou détruisent se confirment d'un second clic.
  const [confirmation, setConfirmation] = useState(null);
  const [bilan, setBilan] = useState(null);

  const charger = useCallback(async () => {
    try {
      const { data } = await getAnnales();
      setDonnees(data);
      setErreur(null);
    } catch {
      setErreur('Les annales n’ont pas pu être chargées.');
    }
  }, []);

  useEffect(() => { charger(); }, [charger]);

  // UN TRAVAIL TOURNE EN ARRIÈRE-PLAN : on relit toutes les cinq secondes jusqu'à ce qu'il finisse.
  const travail = donnees?.travail;
  useEffect(() => {
    if (!travail) return undefined;
    const minuteur = setInterval(charger, 5000);
    return () => clearInterval(minuteur);
  }, [travail, charger]);

  /** Une action, puis la page relue. Rend vrai si l'action a réussi. */
  const agir = async (action) => {
    setOccupe(true);
    setErreur(null);
    try {
      await action();
      await charger();
      return true;
    } catch (e) {
      setErreur(messageDe(e, 'L’action n’a pas abouti.'));
      return false;
    } finally {
      setOccupe(false);
    }
  };

  if (erreur && !donnees) return <div className="alert">{erreur}</div>;
  if (!donnees) return <Loader texte="Chargement…" />;

  const annee = donnees.anneeCible;
  const campagne = donnees.campagnes.find((c) => c.annee === annee);
  const sujets = [...donnees.sujets].sort(
    (a, b) => ORDRE.indexOf(a.statut) - ORDRE.indexOf(b.statut) || b.annee - a.annee || a.epreuve.localeCompare(b.epreuve),
  );
  // Les fiches coupées (#92) ne comptent pas : « Valider toutes les fiches » les laisse de côté.
  const aValider = sujets.filter((s) => s.statut === 'A_VALIDER' && !s.alerte).length;
  const diplomes = [...new Set(sujets.map((s) => s.diplome))].sort((a, b) => a.localeCompare(b, 'fr'));
  const visibles = sujets.filter((s) => (!diplome || s.diplome === diplome) && (!statut || s.statut === statut));
  const aEcrire = sujets.filter((s) => s.statut === 'A_GENERER' && s.annee === annee).length;
  const bloque = occupe || Boolean(travail);

  return (
    <section className="annx">
      <header className="annx-tete">
        <h2>Les annales</h2>
        <p>
          Chaque année, le serveur cherche la page officielle des sujets (education.gouv.fr), télécharge le sujet de
          métropole de chaque épreuve et en écrit la <strong>fiche de structure</strong> : parties, types d’exercices,
          barème, gabarits, sans aucun énoncé recopié. Relisez-la, corrigez-la au besoin, puis validez : seule une fiche
          validée sert aux professeurs, pour les exercices type proposés à un enfant prêt. Valider efface les sujets des
          années précédentes de l’épreuve.
        </p>
      </header>

      {erreur && <div className="alert">{erreur}</div>}

      {travail && (
        <div className="annx-travail" role="status">
          <span className="annx-point" aria-hidden="true" /> En cours : {travail.tache}… (la page se met à jour toute seule)
        </div>
      )}

      <div className="annx-campagne">
        <h3>Sujets {annee}</h3>
        {campagne?.pageUrl ? (
          <p>
            Page {campagne.lienManuel ? 'collée' : 'trouvée'} :{' '}
            <a href={campagne.pageUrl} target="_blank" rel="noopener noreferrer">{campagne.pageUrl}</a>
          </p>
        ) : (
          <p className="annx-doux">Page pas encore trouvée.</p>
        )}
        <p className="annx-doux">
          {campagne?.traiteeLe
            ? `Sujets téléchargés le ${dateCourte(campagne.traiteeLe)} : ${campagne.sujets} épreuve(s).`
            : campagne?.derniereTentativeLe
              ? `Dernière recherche le ${dateCourte(campagne.derniereTentativeLe)}.`
              : 'Aucune recherche encore.'}
          {campagne?.alerteTrouveeLe && ` Alerte Telegram envoyée le ${dateCourte(campagne.alerteTrouveeLe)}.`}
          {campagne?.alerteIntrouvableLe && ` Alerte « introuvable » envoyée le ${dateCourte(campagne.alerteIntrouvableLe)}.`}
        </p>
        {campagne?.erreur && <div className="alert">{campagne.erreur}</div>}

        <form
          className="annx-recherche"
          onSubmit={(e) => { e.preventDefault(); agir(() => chercherAnnales(annee, lien.trim())); }}
        >
          <label htmlFor="annx-lien">Lien de la page des sujets (si la recherche automatique échoue)</label>
          <div className="annx-recherche__ligne">
            <input
              id="annx-lien"
              type="url"
              placeholder={`https://www.education.gouv.fr/brevet-bac-et-cap-les-sujets-des-examens-${annee}-…`}
              value={lien}
              onChange={(e) => setLien(e.target.value)}
            />
            <button type="submit" className="btn btn--compact" disabled={bloque}>
              {lien.trim() ? 'Télécharger depuis ce lien' : `Chercher les sujets ${annee}`}
            </button>
          </div>
          <span className="annx-doux">
            Téléchargement gratuit ; le rattachement des PDF aux épreuves coûte environ un centime. Aucune fiche n’est
            écrite à cette étape.
          </span>
        </form>

        {aEcrire > 0 && (
          <button type="button" className="btn-ghost" disabled={bloque} onClick={() => agir(() => genererToutesFiches(annee))}>
            Écrire les {aEcrire} fiche(s) manquante(s) (≈ {(aEcrire * 0.06).toFixed(2).replace('.', ',')} $)
          </button>
        )}
      </div>

      <h3 className="annx-titre">
        Sujets {aValider > 0 && <span className="annx-compte">{aValider} à valider</span>}
      </h3>

      {/* LES ACTIONS GROUPÉES (29/11/2026) — Camara : « valider toutes les fiches d'un coup, c'est trop long à la
          main », « tout refaire », « supprimer toutes les fiches d'un coup ». */}
      {sujets.length > 0 && (
        <div className="annx-groupe">
          <button type="button" className="btn btn--compact" disabled={bloque || aValider === 0}
            onClick={() => agir(async () => {
              const { data } = await validerToutesAnnales();
              setBilan(`${data?.validees ?? 0} fiche(s) validée(s).`);
            })}>
            Valider toutes les fiches ({aValider})
          </button>

          {confirmation === 'regenerer' ? (
            <>
              <span className="annx-doux">Réécrire les {sujets.length} fiches, validées comprises (≈ {(sujets.length * 0.06).toFixed(2).replace('.', ',')} $) ?</span>
              <button type="button" className="btn btn--compact" disabled={bloque}
                onClick={() => { setConfirmation(null); agir(regenererToutesAnnales); }}>
                Oui, tout réécrire
              </button>
              <button type="button" className="btn-ghost" onClick={() => setConfirmation(null)}>Annuler</button>
            </>
          ) : (
            <button type="button" className="btn-ghost" disabled={bloque} onClick={() => setConfirmation('regenerer')}>
              Réécrire toutes les fiches
            </button>
          )}

          {confirmation === 'supprimer' ? (
            <>
              <span className="annx-doux">Supprimer les {sujets.length} sujets, leurs fiches et leurs PDF ?</span>
              <button type="button" className="btn btn--compact btn--danger" disabled={bloque}
                onClick={() => {
                  setConfirmation(null);
                  agir(async () => {
                    const { data } = await supprimerToutesAnnales();
                    setBilan(`${data?.supprimes ?? 0} sujet(s) supprimé(s). « Chercher les sujets » les retélécharge.`);
                  });
                }}>
                Oui, tout supprimer
              </button>
              <button type="button" className="btn-ghost" onClick={() => setConfirmation(null)}>Annuler</button>
            </>
          ) : (
            <button type="button" className="btn-ghost annx-supprimer" disabled={bloque} onClick={() => setConfirmation('supprimer')}>
              Supprimer toutes les fiches
            </button>
          )}
        </div>
      )}
      {bilan && <p className="annx-doux" role="status">{bilan}</p>}
      {sujets.length > 0 && (
        <div className="annx-filtres">
          <label>
            Diplôme
            <select value={diplome} onChange={(e) => setDiplome(e.target.value)}>
              <option value="">Tous ({sujets.length})</option>
              {diplomes.map((d) => (
                <option key={d} value={d}>{d} ({sujets.filter((s) => s.diplome === d).length})</option>
              ))}
            </select>
          </label>
          <label>
            État
            <select value={statut} onChange={(e) => setStatut(e.target.value)}>
              <option value="">Tous</option>
              {ORDRE.map((st) => <option key={st} value={st}>{STATUTS[st]}</option>)}
            </select>
          </label>
          <span className="annx-doux">{visibles.length} sujet(s) affiché(s)</span>
        </div>
      )}
      {sujets.length === 0 ? (
        <p className="annx-doux">Aucun sujet pour l’instant.</p>
      ) : visibles.length === 0 ? (
        <p className="annx-doux">Aucun sujet pour ce filtre.</p>
      ) : (
        <ul className="annx-sujets">
          {visibles.map((s) => <Sujet key={s.id} sujet={s} occupe={bloque} onAction={agir} />)}
        </ul>
      )}

      <h3 className="annx-titre">Déposer un sujet à la main</h3>
      <p className="annx-doux">En dernier recours : une épreuve que la recherche n’a pas trouvée, ou mal rattachée.</p>
      <Depot epreuves={donnees.epreuves} anneeCible={annee} occupe={bloque} onAction={agir} />
    </section>
  );
}
