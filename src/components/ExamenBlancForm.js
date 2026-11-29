import { useEffect, useState } from 'react';
import { ajouterDocumentExamenBlanc, ajouterMatiereExamenBlanc, getExamensBlancs } from '../lib/api/examensBlancsApi';
import { etendueExamen, examenProche, surPlusieursJours } from '../lib/datesExamenBlanc';
import ChoixHeure from './ChoixHeure';
import DocumentsExamenBlanc from './DocumentsExamenBlanc';
import { IconeControle } from './ControleForm';
import './controleFormIllustre.css';
import './examensBlancs.css';

/** Date locale (pas UTC) → « AAAA-MM-JJ ». */
const versISODate = (date) => {
  const annee = date.getFullYear();
  const mois = String(date.getMonth() + 1).padStart(2, '0');
  const jour = String(date.getDate()).padStart(2, '0');
  return `${annee}-${mois}-${jour}`;
};

/**
 * LA FENÊTRE D'UN EXAMEN BLANC — Camara, le 23/11/2026 : « comme la popup pour ajouter un contrôle, sauf qu'on n'a
 * pas de description : l'enfant choisit sa matière et envoie tous ses documents ».
 *
 * UNE MATIÈRE À LA FOIS. La date range la matière dans l'examen blanc de ce jour-là : s'il existe, elle le rejoint ;
 * sinon il est créé. Ouverte depuis la page d'un examen blanc (« + Ajouter une matière », prop `examen`), la matière
 * rejoint CET examen blanc, et les matières déjà ajoutées ne sont plus proposées.
 *
 * UNE DATE PAR MATIÈRE — Camara, le 28/11/2026 : « pour chaque matière du bloc, une date différente ». Depuis la page
 * de l'examen blanc, sa date est proposée et se change (un brevet blanc tient souvent sur deux jours). Depuis le
 * bouton « Brevet blanc », une date à moins d'une semaine d'un brevet blanc déjà prévu propose de l'y rattacher,
 * plutôt que d'en créer un second.
 *
 * Les documents attendent ici et partent juste après l'ajout de la matière (il faut son numéro). Un document refusé
 * garde la fenêtre ouverte, avec le motif : la matière est bien ajoutée, l'enfant voit ce qui n'est pas passé.
 */
export default function ExamenBlancForm({
  eleveId, matieres: toutes, libelle = 'Examen blanc', examen = null, dejaLa = [],
  jour = null, onEnregistre, onAnnule,
}) {
  const matieres = (toutes ?? []).filter((m) => m.code !== 'ORIENTATION' && !dejaLa.includes(m.id));

  const [matiereId, setMatiereId] = useState('');
  const [date, setDate] = useState(examen ? examen.dateExamen.slice(0, 10) : jour ? versISODate(jour) : '');
  const [heure, setHeure] = useState(examen?.heureExamen?.slice(0, 5) ?? '');
  // SES EXAMENS BLANCS (bouton « Brevet blanc » seulement) : de quoi proposer le rattachement à un examen proche.
  const [existants, setExistants] = useState([]);
  const [rattacher, setRattacher] = useState(true);
  const [enAttente, setEnAttente] = useState([]);
  const [occupe, setOccupe] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState(null);
  const [manquants, setManquants] = useState({});
  const [ajoute, setAjoute] = useState(null);
  // AJOUTÉE AVANT LE SCAN (25/11/2026) : le QR code a besoin de la matière. La fenêtre reste ouverte, ses documents
  // partent désormais un par un, comme sur la page de l'examen blanc.
  const [cree, setCree] = useState(null);
  const [documentsCrees, setDocumentsCrees] = useState([]);
  const fige = Boolean(ajoute || cree);

  useEffect(() => {
    if (examen) return undefined;
    let vivant = true;
    getExamensBlancs(eleveId)
      .then(({ data }) => { if (vivant) setExistants(Array.isArray(data) ? data : []); })
      .catch(() => {});
    return () => { vivant = false; };
  }, [eleveId, examen]);

  const proche = examen ? null : examenProche(existants, date);
  const minuscule = libelle.toLowerCase();

  /** Ce qui part au serveur : l'examen blanc désigné (sa page, ou le rattachement accepté), sinon la date seule. */
  const donnees = () => {
    const cible = examen?.id ?? (proche && rattacher ? proche.id : null);
    return {
      matiereId: Number(matiereId),
      dateExamen: date,
      heureExamen: heure ? `${heure}:00` : null,
      ...(cible ? { examenBlancId: cible } : {}),
    };
  };

  const verifier = () => {
    const m = {};
    if (!matiereId) m.matiere = 'Choisis la matière.';
    if (!date) m.date = 'Choisis la date de ton examen blanc.';
    setManquants(m);
    return Object.keys(m).length === 0;
  };

  /**
   * « Scanner avec mon téléphone » AVANT d'avoir ajouté la matière, comme pour un contrôle : on l'ajoute maintenant,
   * avec les fichiers déjà choisis, sans fermer la fenêtre. Vrai si le QR code peut s'ouvrir.
   */
  const ajouterAvantScan = async () => {
    if (cree) return true;
    if (!verifier()) return false;

    setEnvoi(true);
    setErreur(null);

    try {
      const { data } = await ajouterMatiereExamenBlanc(eleveId, donnees());

      const envoyes = [];
      for (const fichier of enAttente) {
        try {
          // eslint-disable-next-line no-await-in-loop
          const { data: doc } = await ajouterDocumentExamenBlanc(eleveId, data.examenBlancId, data.matiereLigneId, fichier);
          envoyes.push(doc);
        } catch (e) {
          setErreur(`« ${fichier.name} » n’est pas passé : ${e?.response?.data?.message ?? 'tu peux le renvoyer.'}`);
        }
      }

      setEnAttente([]);
      setDocumentsCrees(envoyes);
      setCree(data);
      return true;
    } catch (e) {
      setErreur(e?.response?.data?.message ?? 'La matière n’a pas pu être ajoutée. Tu peux réessayer ?');
      return false;
    } finally {
      setEnvoi(false);
    }
  };

  const soumettre = async (evenement) => {
    evenement.preventDefault();
    if (ajoute) { onEnregistre(ajoute.examenBlancId); return; }
    if (cree) { onEnregistre(cree.examenBlancId); return; }
    if (!verifier()) return;

    setEnvoi(true);
    setErreur(null);

    try {
      const { data } = await ajouterMatiereExamenBlanc(eleveId, donnees());

      // LES DOCUMENTS PARTENT APRÈS LA MATIÈRE. Un refus garde la fenêtre ouverte : la matière est là.
      for (const fichier of enAttente) {
        try {
          // eslint-disable-next-line no-await-in-loop
          await ajouterDocumentExamenBlanc(eleveId, data.examenBlancId, data.matiereLigneId, fichier);
        } catch (e) {
          setAjoute(data);
          setErreur(`La matière est ajoutée, mais « ${fichier.name} » n’est pas passé : `
            + `${e?.response?.data?.message ?? 'réessaie depuis la page de ton examen blanc.'}`);
          setEnvoi(false);
          return;
        }
      }

      onEnregistre(data.examenBlancId);
    } catch (e) {
      setErreur(e?.response?.data?.message ?? 'La matière n’a pas pu être ajoutée. Tu peux réessayer ?');
      setEnvoi(false);
    }
  };

  return (
    <form className="controle-form" onSubmit={soumettre}>
      <header className="controle-form__entete">
        <span className="controle-form__pastille" aria-hidden="true">
          <IconeControle />
        </span>
        <span>
          <strong className="controle-form__titre">{examen ? 'Ajouter une matière' : libelle}</strong>
          <span className="controle-form__soustitre">
            Envoie tes cours : ton professeur en tirera un programme de révision.
          </span>
        </span>
        <button
          type="button"
          className="controle-form__fermer"
          aria-label="Fermer"
          onClick={fige ? () => onEnregistre((ajoute ?? cree).examenBlancId) : onAnnule}
        >
          ×
        </button>
      </header>

      {erreur && <div className="alert">{erreur}</div>}

      <div className={`champ${manquants.matiere ? ' champ--manquant' : ''}`}>
        <label htmlFor="eb-matiere">Matière</label>
        <select
          id="eb-matiere"
          value={matiereId}
          disabled={fige}
          onChange={(e) => { setMatiereId(e.target.value); setManquants((m) => ({ ...m, matiere: undefined })); }}
          aria-invalid={Boolean(manquants.matiere)}
        >
          {!matiereId && <option value="">Choisis une matière…</option>}
          {matieres.length === 0 && <option value="">Aucune autre matière disponible</option>}
          {matieres.map((m) => (
            <option key={m.id} value={m.id}>{m.libelle}</option>
          ))}
        </select>
        {manquants.matiere && <span className="champ__erreur" role="alert">{manquants.matiere}</span>}
      </div>

      {!jour && (
        <div className={`champ${manquants.date ? ' champ--manquant' : ''}`}>
          <label htmlFor="eb-date">{examen ? 'Date de cette matière' : 'Date de l’examen blanc'}</label>
          <input
            id="eb-date"
            type="date"
            value={date}
            min={versISODate(new Date())}
            disabled={fige}
            onChange={(e) => { setDate(e.target.value); setManquants((m) => ({ ...m, date: undefined })); }}
            aria-invalid={Boolean(manquants.date)}
          />
          {manquants.date && <span className="champ__erreur" role="alert">{manquants.date}</span>}
          {examen ? (
            <span className="champ__aide">
              Celle de ton {minuscule} : change-la si cette matière se passe un autre jour.
            </span>
          ) : !proche && (
            <span className="champ__aide">Une autre matière à la même date rejoindra le même {minuscule}.</span>
          )}
        </div>
      )}

      {/* UN EXAMEN BLANC TOUT PROCHE (28/11/2026) : la matière en fait-elle partie ? Oui par défaut — un brevet blanc
          sur deux jours ne doit pas donner deux cartes. */}
      {proche && !fige && (
        <fieldset className="champ eb-rattacher">
          <legend className="champ__libelle">
            Ton {minuscule} {surPlusieursJours(proche) ? etendueExamen(proche) : `du ${etendueExamen(proche)}`} est tout
            proche. Cette matière en fait partie ?
          </legend>
          <label className="eb-rattacher__choix">
            <input type="radio" name="eb-rattacher" checked={rattacher} onChange={() => setRattacher(true)} />
            Oui, l’ajouter à ce {minuscule}
          </label>
          <label className="eb-rattacher__choix">
            <input type="radio" name="eb-rattacher" checked={!rattacher} onChange={() => setRattacher(false)} />
            Non, c’est un autre {minuscule}
          </label>
        </fieldset>
      )}

      {/* Masquée une fois la matière ajoutée pour le scan : rien ne l'enregistrerait plus. */}
      {!fige && (
        <div className="champ">
          <span id="eb-heure-libelle" className="champ__libelle">
            Heure <span className="champ__option">(facultatif)</span>
          </span>
          <ChoixHeure id="eb-heure" valeur={heure} onChange={setHeure} labelledBy="eb-heure-libelle" />
        </div>
      )}

      {!ajoute && (
        <DocumentsExamenBlanc
          eleveId={eleveId}
          examenId={cree?.examenBlancId ?? null}
          ligneId={cree?.matiereLigneId ?? null}
          documents={documentsCrees}
          enAttente={enAttente}
          onEnAttente={setEnAttente}
          onBesoinDeLaMatiere={ajouterAvantScan}
          onOccupe={setOccupe}
          disabled={envoi}
        />
      )}

      <div className="modale__actions">
        <button type="button" className="btn-ghost" onClick={fige ? () => onEnregistre((ajoute ?? cree).examenBlancId) : onAnnule}>
          Annuler
        </button>
        <button type="submit" className="btn btn--compact" disabled={envoi || occupe || matieres.length === 0}>
          {envoi ? 'Envoi…' : fige ? 'Terminer' : 'Ajouter'}
        </button>
      </div>
    </form>
  );
}
