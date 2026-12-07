import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  getApercuHistoriqueMail,
  getHistoriqueMails,
  supprimerHistoriqueMail,
  viderHistoriqueMails,
} from '../lib/api/adminApi';
import ApercuCourriel from './ApercuCourriel';

/**
 * L'ONGLET « HISTORIQUE DES MAILS » — Camara, le 06/12/2026 : « quel mail est parti pour quel parent, à quelle date ».
 *
 * Tout ce que l'API envoie (diffusions, envois à un parent, bilans, courriels automatiques, alertes) est noté au moment
 * où il part. Filtres : nom, prénom ou adresse, dates d'envoi (côté serveur) ; formule et état du compte, comme sur la
 * page des parents (côté écran, d'après la liste des parents). Aperçu, suppression d'une ligne ou de tout.
 */

/** Les mêmes états que la page des parents (`ETATS_COMPTE` d'Admin.js). */
export const ETATS = [
  { cle: 'actif', libelle: 'Actif' },
  { cle: 'offert', libelle: 'Offert' },
  { cle: 'essai', libelle: 'En essai' },
  { cle: 'inactif', libelle: 'Inactif' },
  { cle: 'refuse', libelle: 'Paiement refusé' },
  { cle: 'suspendu', libelle: 'Suspendu' },
  { cle: 'banni', libelle: 'Banni' },
];

/** Le gabarit dit la nature du courriel. */
const TYPES = {
  diffusion: 'Message / template',
  bilan: 'Bilan',
  'bilan-inactif': 'Bilan (inactif)',
  remboursement: 'Remboursement',
  'prelevement-echoue': 'Prélèvement échoué',
  'abonnement-offert': 'Abonnement offert',
  'ajustement-heures': 'Ajustement d’heures',
  'ajustement-credits-fiches': 'Ajustement de fiches',
  bienvenue: 'Bienvenue',
  'compte-supprime': 'Compte supprimé',
  quota: 'Quota',
  'reponse-support': 'Réponse du support',
  'signalement-recu': 'Signalement reçu',
  'signalement-en-cours': 'Signalement en cours',
  'signalement-traite': 'Signalement traité',
  contact: 'Contact',
};

export const libelleType = (gabarit) => TYPES[gabarit] ?? gabarit;

const PAR_PAGE = 50;

const dateHeure = (iso) => new Date(iso).toLocaleString('fr-FR', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

/** Filtre côté écran : formule et état, lus dans la liste des parents. */
export function filtrerParCompte(lignes, parParent, formule, etat) {
  return lignes.filter((l) => {
    const p = l.parentId != null ? parParent.get(l.parentId) : null;
    if (formule && (p?.formule ?? '') !== formule) return false;
    if (etat && (p?.etatCompte ?? '') !== etat) return false;
    return true;
  });
}

export default function HistoriqueMails({ parents = [] }) {
  const [saisie, setSaisie] = useState('');
  const [recherche, setRecherche] = useState('');
  const [du, setDu] = useState('');
  const [au, setAu] = useState('');
  const [formule, setFormule] = useState('');
  const [etat, setEtat] = useState('');
  const [donnees, setDonnees] = useState({ total: 0, lignes: [] });
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState(null);
  const [affichees, setAffichees] = useState(PAR_PAGE);
  const [apercu, setApercu] = useState(null);

  // La recherche part après une courte pause de frappe.
  useEffect(() => {
    const minuteur = setTimeout(() => setRecherche(saisie.trim()), 400);
    return () => clearTimeout(minuteur);
  }, [saisie]);

  const charger = useCallback(async () => {
    setChargement(true);
    try {
      const { data } = await getHistoriqueMails({ recherche, du, au });
      setDonnees({ total: data?.total ?? 0, lignes: data?.lignes ?? [] });
      setErreur(null);
    } catch (e) {
      setErreur(e?.response?.data?.message ?? 'L’historique n’a pas pu être chargé.');
    } finally {
      setChargement(false);
    }
  }, [recherche, du, au]);

  useEffect(() => { charger(); setAffichees(PAR_PAGE); }, [charger]);

  const parParent = useMemo(() => new Map(parents.map((p) => [p.id, p])), [parents]);
  const formules = useMemo(
    () => [...new Set(parents.map((p) => p.formule).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr')),
    [parents],
  );

  const filtrees = useMemo(
    () => filtrerParCompte(donnees.lignes, parParent, formule, etat),
    [donnees.lignes, parParent, formule, etat],
  );

  const voir = async (ligne) => {
    try {
      const { data } = await getApercuHistoriqueMail(ligne.id);
      setApercu(data);
    } catch (e) {
      setErreur(e?.response?.status === 404 ? 'Aperçu indisponible pour ce courriel.' : 'L’aperçu n’a pas pu être chargé.');
    }
  };

  const supprimer = async (ligne) => {
    try {
      await supprimerHistoriqueMail(ligne.id);
      setDonnees((d) => ({ total: Math.max(0, d.total - 1), lignes: d.lignes.filter((l) => l.id !== ligne.id) }));
    } catch {
      setErreur('La ligne n’a pas pu être supprimée.');
    }
  };

  const toutSupprimer = async () => {
    // eslint-disable-next-line no-alert
    if (!window.confirm('Supprimer TOUT l’historique des mails ? Cette action est définitive.')) return;
    try {
      await viderHistoriqueMails();
      setDonnees({ total: 0, lignes: [] });
    } catch {
      setErreur('L’historique n’a pas pu être vidé.');
    }
  };

  const nomDu = (ligne) => {
    const p = ligne.parentId != null ? parParent.get(ligne.parentId) : null;
    const prenom = p?.prenom ?? ligne.parentPrenom;
    const nom = p?.nom ?? ligne.parentNom;
    return [prenom, nom].filter(Boolean).join(' ') || '—';
  };

  return (
    <section className="historique-mails">
      <div className="historique-mails__entete">
        <div>
          <h2>Historique des mails</h2>
          <p className="champ__aide">
            Chaque courriel parti, destinataire par destinataire : diffusions, envois à un parent, bilans, courriels
            automatiques. Les courriels d’inscription et de mot de passe (serveur de connexion) n’y sont pas.
          </p>
        </div>
        <button
          type="button"
          className="btn-ghost btn-ghost--mini btn-ghost--danger"
          onClick={toutSupprimer}
          disabled={donnees.total === 0}
        >
          Tout supprimer
        </button>
      </div>

      <div className="historique-mails__filtres">
        <label className="champ">
          <span>Parent</span>
          <input
            type="search"
            autoComplete="off"
            value={saisie}
            onChange={(e) => setSaisie(e.target.value)}
            placeholder="Nom, prénom ou adresse…"
          />
        </label>
        <label className="champ">
          <span>Envoyé du</span>
          <input type="date" value={du} onChange={(e) => setDu(e.target.value)} />
        </label>
        <label className="champ">
          <span>au</span>
          <input type="date" value={au} onChange={(e) => setAu(e.target.value)} />
        </label>
        <label className="champ">
          <span>Formule</span>
          <select value={formule} onChange={(e) => setFormule(e.target.value)}>
            <option value="">Toutes</option>
            {formules.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </label>
        <label className="champ">
          <span>État</span>
          <select value={etat} onChange={(e) => setEtat(e.target.value)}>
            <option value="">Tous</option>
            {ETATS.map((e) => <option key={e.cle} value={e.cle}>{e.libelle}</option>)}
          </select>
        </label>
      </div>

      {erreur && <div className="alert">{erreur}</div>}

      <p className="historique-mails__compte" role="status">
        {chargement
          ? 'Chargement…'
          : `${filtrees.length} courriel${filtrees.length > 1 ? 's' : ''}`
            + (donnees.total > donnees.lignes.length ? ` (les ${donnees.lignes.length} plus récents sur ${donnees.total})` : '')}
      </p>

      {!chargement && filtrees.length === 0 ? (
        <p className="etat-vide">Aucun courriel pour ces filtres.</p>
      ) : (
        <div className="historique-mails__tableau">
          <table>
            <thead>
              <tr>
                <th scope="col">Envoyé le</th>
                <th scope="col">Parent</th>
                <th scope="col">Adresse</th>
                <th scope="col">Objet</th>
                <th scope="col">Type</th>
                <th scope="col">Formule</th>
                <th scope="col">État</th>
                <th scope="col" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {filtrees.slice(0, affichees).map((l) => {
                const p = l.parentId != null ? parParent.get(l.parentId) : null;
                const etatParent = ETATS.find((e) => e.cle === p?.etatCompte);
                return (
                  <tr key={l.id}>
                    <td className="historique-mails__date">{dateHeure(l.dateEnvoi)}</td>
                    <td>{nomDu(l)}</td>
                    <td>
                      {l.destinataire}
                      {l.enCopie && <span className="historique-mails__copie">copie</span>}
                    </td>
                    <td>{l.sujet}</td>
                    <td>{libelleType(l.gabarit)}</td>
                    <td>{p?.formule ?? '—'}</td>
                    <td>
                      {etatParent
                        ? <span className={`etat-compte etat-compte--${etatParent.cle}`}>{etatParent.libelle}</span>
                        : '—'}
                    </td>
                    <td className="historique-mails__actions">
                      <button type="button" className="btn-ghost btn-ghost--mini" onClick={() => voir(l)}>
                        Aperçu
                      </button>
                      <button
                        type="button"
                        className="btn-ghost btn-ghost--mini btn-ghost--danger"
                        onClick={() => supprimer(l)}
                        aria-label={`Supprimer la ligne du ${dateHeure(l.dateEnvoi)}`}
                      >
                        Supprimer
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {filtrees.length > affichees && (
        <button type="button" className="btn btn--compact historique-mails__plus" onClick={() => setAffichees((n) => n + PAR_PAGE)}>
          Afficher {Math.min(PAR_PAGE, filtrees.length - affichees)} de plus
        </button>
      )}

      {apercu !== null && <ApercuCourriel html={apercu} onFermer={() => setApercu(null)} />}
    </section>
  );
}
