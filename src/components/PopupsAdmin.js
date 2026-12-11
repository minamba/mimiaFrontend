import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  creerModelePopup, envoyerPopup, getEnfantsPourPopup, getEnvoiPopup, getEnvoisPopup, getModelesPopup,
  modifierModelePopup, retirerEnvoiPopup, supprimerModelePopup,
} from '../lib/api/popupsApi';
import BarreOutilsTexte from './BarreOutilsTexte';
import LegendeVariables from './LegendeVariables';
import Onglets from './Onglets';
import { FenetrePopup, lienInterne } from './PopupConnexion';
import './popups.css';

/**
 * L'ONGLET ADMIN « POPUPS » — Min's, le 11/12/2026 (Telegram 6551) : comme les mails, des MODÈLES, puis un ENVOI qui
 * s'affiche en fenêtre à la prochaine connexion, à un parent et aux enfants choisis, ou à tous les parents et tous les
 * enfants. Chacun la voit une fois ; le suivi dit qui l'a vue. Aperçu avant envoi, date de fin facultative, « Retirer ».
 */

const VARIABLES = [
  { cle: 'prenom', description: 'prénom du parent' },
  { cle: 'prenomEnfant', description: 'prénom de l’enfant (côté parent : ceux des enfants qui la reçoivent aussi)' },
];

const VIDE = { id: null, nom: '', titre: '', texte: '', boutonLibelle: '', boutonLien: '' };

const message = (e, defaut) => e?.response?.data?.message ?? defaut;

const date = (iso) => (iso
  ? new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  : '—');

/** L'aperçu remplace les variables par des prénoms d'exemple, comme l'aperçu des mails. */
const exemple = (t) => String(t ?? '').replaceAll('{{prenomEnfant}}', 'Léa').replaceAll('{{prenom}}', 'Camille');

const STATUTS = { active: 'Active', terminee: 'Terminée', retiree: 'Retirée' };

// ------------------------------------------------------------------ modèles
function Modeles({ modeles, onRecharger, onApercu }) {
  const [edite, setEdite] = useState(VIDE);
  const [erreur, setErreur] = useState(null);
  const [info, setInfo] = useState(null);
  const [occupe, setOccupe] = useState(false);
  const zone = useRef(null);

  const choisir = (m) => {
    setErreur(null);
    setInfo(null);
    setEdite(m ? { ...VIDE, ...m, boutonLibelle: m.boutonLibelle ?? '', boutonLien: m.boutonLien ?? '' } : VIDE);
  };

  const champ = (cle) => (e) => setEdite((avant) => ({ ...avant, [cle]: e.target.value }));

  const inserer = (avant, apres = '') => {
    const el = zone.current;
    const debut = el?.selectionStart ?? edite.texte.length;
    const fin = el?.selectionEnd ?? edite.texte.length;
    const texte = edite.texte.slice(0, debut) + avant + edite.texte.slice(debut, fin) + apres + edite.texte.slice(fin);
    setEdite((e) => ({ ...e, texte }));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(debut + avant.length, fin + avant.length);
    });
  };

  const enregistrer = async (e) => {
    e.preventDefault();
    setErreur(null);
    setInfo(null);
    if (edite.boutonLien && !lienInterne(edite.boutonLien.trim())) {
      setErreur('Le lien du bouton doit être une page du site, qui commence par « / » (ex. /tarifs).');
      return;
    }
    setOccupe(true);
    const corps = {
      nom: edite.nom, titre: edite.titre, texte: edite.texte,
      boutonLibelle: edite.boutonLibelle || null, boutonLien: edite.boutonLien || null,
    };
    try {
      const { data } = edite.id ? await modifierModelePopup(edite.id, corps) : await creerModelePopup(corps);
      choisir(data);
      setInfo('Modèle enregistré.');
      onRecharger();
    } catch (err) {
      setErreur(message(err, 'Le modèle n’a pas pu être enregistré.'));
    } finally {
      setOccupe(false);
    }
  };

  const supprimer = async () => {
    // eslint-disable-next-line no-alert
    if (!edite.id || !window.confirm(`Supprimer le modèle « ${edite.nom} » ? Les popups déjà envoyées ne changent pas.`)) return;
    try {
      await supprimerModelePopup(edite.id);
      choisir(null);
      onRecharger();
    } catch (err) {
      setErreur(message(err, 'Le modèle n’a pas pu être supprimé.'));
    }
  };

  return (
    <div className="popups-admin__modeles">
      <aside className="popups-admin__liste" aria-label="Modèles de popup">
        <button type="button" className="btn btn--compact" onClick={() => choisir(null)}>+ Nouveau modèle</button>
        {modeles.length === 0 && <p className="champ__aide">Aucun modèle pour l’instant.</p>}
        <ul>
          {modeles.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                className={`popups-admin__modele${edite.id === m.id ? ' est-actif' : ''}`}
                onClick={() => choisir(m)}
              >
                <strong>{m.nom}</strong>
                <span>{m.titre}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <form className="popups-admin__editeur" onSubmit={enregistrer}>
        <h3>{edite.id ? `Modifier « ${edite.nom} »` : 'Nouveau modèle'}</h3>
        <label className="champ">
          <span>Nom du modèle (pour vous)</span>
          <input value={edite.nom} onChange={champ('nom')} maxLength={120} required />
        </label>
        <label className="champ">
          <span>Titre de la popup</span>
          <input value={edite.titre} onChange={champ('titre')} maxLength={120} required />
        </label>
        <div className="champ">
          <label htmlFor="popup-texte">Texte</label>
          <BarreOutilsTexte onGras={() => inserer('**', '**')} onEmoji={(emoji) => inserer(emoji)} />
          <textarea
            id="popup-texte"
            ref={zone}
            rows={8}
            value={edite.texte}
            onChange={champ('texte')}
            maxLength={4000}
            required
            placeholder={'Bonjour {{prenom}},\n\nUne ligne vide sépare deux paragraphes.'}
          />
          <LegendeVariables variables={VARIABLES} onInserer={(v) => inserer(v)} />
        </div>
        <div className="popups-admin__bouton">
          <label className="champ">
            <span>Bouton (facultatif) : libellé</span>
            <input value={edite.boutonLibelle} onChange={champ('boutonLibelle')} maxLength={60} placeholder="Voir les tarifs" />
          </label>
          <label className="champ">
            <span>Lien interne</span>
            <input value={edite.boutonLien} onChange={champ('boutonLien')} maxLength={300} placeholder="/tarifs" />
          </label>
        </div>
        {erreur && <div className="alert" role="alert">{erreur}</div>}
        {info && <p className="popups-admin__ok" role="status">{info}</p>}
        <div className="popups-admin__actions">
          <button type="submit" className="btn btn--compact" disabled={occupe}>Enregistrer</button>
          <button
            type="button"
            className="btn-ghost"
            disabled={!edite.titre.trim() || !edite.texte.trim()}
            onClick={() => onApercu(edite)}
          >
            Aperçu
          </button>
          {edite.id && <button type="button" className="btn-ghost btn-ghost--danger" onClick={supprimer}>Supprimer</button>}
        </div>
      </form>
    </div>
  );
}

// ------------------------------------------------------------------ envoi
function Envoi({ modeles, parents, onApercu, onEnvoye }) {
  const [modeleId, setModeleId] = useState('');
  const [cible, setCible] = useState('parent');
  const [recherche, setRecherche] = useState('');
  const [parentId, setParentId] = useState('');
  const [enfants, setEnfants] = useState([]);
  const [coches, setCoches] = useState([]);
  const [finLe, setFinLe] = useState('');
  const [erreur, setErreur] = useState(null);
  const [info, setInfo] = useState(null);
  const [occupe, setOccupe] = useState(false);

  const modele = modeles.find((m) => String(m.id) === String(modeleId));

  const trouves = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    const liste = q
      ? parents.filter((p) => [p.prenom, p.nom, p.mail].filter(Boolean).join(' ').toLowerCase().includes(q))
      : parents;
    return liste.slice(0, 200);
  }, [parents, recherche]);

  useEffect(() => {
    setEnfants([]);
    setCoches([]);
    if (!parentId) return undefined;
    let vivant = true;
    getEnfantsPourPopup(parentId)
      .then(({ data }) => {
        if (!vivant) return;
        setEnfants(data ?? []);
        setCoches((data ?? []).map((e) => e.id));
      })
      .catch(() => { if (vivant) setErreur('Les enfants de ce parent n’ont pas pu être chargés.'); });
    return () => { vivant = false; };
  }, [parentId]);

  const basculer = (id) => setCoches((avant) => (avant.includes(id) ? avant.filter((x) => x !== id) : [...avant, id]));

  const nomParent = (p) => [p.prenom, p.nom].filter(Boolean).join(' ') || p.mail;

  const envoyer = async () => {
    setErreur(null);
    setInfo(null);
    if (!modele) { setErreur('Choisissez un modèle.'); return; }
    if (cible === 'parent' && !parentId) { setErreur('Choisissez un parent.'); return; }
    const confirmation = cible === 'tous'
      ? `Envoyer « ${modele.titre} » à TOUS les parents et TOUS les enfants ? Chacun la verra à sa prochaine connexion.`
      : `Envoyer « ${modele.titre} » à ce parent${coches.length ? ` et à ${coches.length} enfant(s)` : ''} ?`;
    // eslint-disable-next-line no-alert
    if (!window.confirm(confirmation)) return;

    setOccupe(true);
    try {
      const { data } = await envoyerPopup({
        modeleId: modele.id,
        cible,
        parentId: cible === 'parent' ? Number(parentId) : null,
        eleveIds: cible === 'parent' ? coches : [],
        finLe: finLe ? new Date(finLe).toISOString() : null,
      });
      setInfo(`Popup envoyée à ${data?.destinataires ?? 0} destinataire(s). Elle s’affichera à leur prochaine connexion.`);
      onEnvoye();
    } catch (err) {
      setErreur(message(err, 'La popup n’a pas pu être envoyée.'));
    } finally {
      setOccupe(false);
    }
  };

  return (
    <div className="popups-admin__envoi">
      <label className="champ">
        <span>Modèle</span>
        <select value={modeleId} onChange={(e) => setModeleId(e.target.value)}>
          <option value="">— Choisir un modèle —</option>
          {modeles.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
        </select>
      </label>

      <fieldset className="popups-admin__cible">
        <legend>Destinataires</legend>
        <label>
          <input type="radio" name="popup-cible" checked={cible === 'parent'} onChange={() => setCible('parent')} />
          {' '}Un parent et ses enfants choisis
        </label>
        <label>
          <input type="radio" name="popup-cible" checked={cible === 'tous'} onChange={() => setCible('tous')} />
          {' '}Tous les parents et tous les enfants
        </label>
      </fieldset>

      {cible === 'parent' && (
        <div className="popups-admin__parent">
          <label className="champ">
            <span>Chercher un parent</span>
            <input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Nom, prénom ou adresse…" />
          </label>
          <label className="champ">
            <span>Parent</span>
            <select value={parentId} onChange={(e) => setParentId(e.target.value)}>
              <option value="">— Choisir un parent —</option>
              {trouves.map((p) => <option key={p.id} value={p.id}>{`${nomParent(p)} — ${p.mail ?? ''}`}</option>)}
            </select>
          </label>
          {parentId && (
            <fieldset className="popups-admin__enfants">
              <legend>Ses enfants qui la reçoivent aussi</legend>
              {enfants.length === 0 && <p className="champ__aide">Aucun enfant : seul le parent la recevra.</p>}
              {enfants.map((e) => (
                <label key={e.id}>
                  <input type="checkbox" checked={coches.includes(e.id)} onChange={() => basculer(e.id)} />
                  {' '}{e.prenom || `Enfant n° ${e.id}`}
                </label>
              ))}
            </fieldset>
          )}
        </div>
      )}

      <label className="champ">
        <span>Date de fin (facultatif) : au-delà, elle ne s’affiche plus</span>
        <input type="datetime-local" value={finLe} onChange={(e) => setFinLe(e.target.value)} />
      </label>

      {erreur && <div className="alert" role="alert">{erreur}</div>}
      {info && <p className="popups-admin__ok" role="status">{info}</p>}
      <div className="popups-admin__actions">
        <button type="button" className="btn-ghost" disabled={!modele} onClick={() => onApercu(modele)}>Aperçu</button>
        <button type="button" className="btn btn--compact" disabled={occupe || !modele} onClick={envoyer}>Envoyer</button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ suivi
function Suivi({ envois, onRecharger }) {
  const [detail, setDetail] = useState(null);
  const [erreur, setErreur] = useState(null);

  const ouvrir = async (id) => {
    setErreur(null);
    try {
      const { data } = await getEnvoiPopup(id);
      setDetail(data);
    } catch (err) {
      setErreur(message(err, 'Le détail n’a pas pu être chargé.'));
    }
  };

  const retirer = async (envoi) => {
    // eslint-disable-next-line no-alert
    if (!window.confirm(`Retirer « ${envoi.titre} » ? Elle ne s’affichera plus à personne.`)) return;
    try {
      await retirerEnvoiPopup(envoi.id);
      onRecharger();
      if (detail?.id === envoi.id) ouvrir(envoi.id);
    } catch (err) {
      setErreur(message(err, 'La popup n’a pas pu être retirée.'));
    }
  };

  return (
    <div className="popups-admin__suivi">
      {erreur && <div className="alert" role="alert">{erreur}</div>}
      {envois.length === 0 && <p className="champ__aide">Aucune popup envoyée pour l’instant.</p>}
      {envois.length > 0 && (
        <div className="historique-mails__tableau">
          <table>
            <thead>
              <tr><th>Envoyée le</th><th>Titre</th><th>Destinataires</th><th>Vues</th><th>Statut</th><th aria-label="Actions" /></tr>
            </thead>
            <tbody>
              {envois.map((e) => (
                <tr key={e.id}>
                  <td className="historique-mails__date">{date(e.envoyeLe)}</td>
                  <td>{e.titre}</td>
                  <td>{e.cible === 'tous' ? 'Tous' : (e.parent || `Parent n° ${e.parentId}`)}</td>
                  <td>{`${e.vues} / ${e.total}`}</td>
                  <td>
                    <span className={`popups-admin__statut popups-admin__statut--${e.statut}`}>{STATUTS[e.statut] ?? e.statut}</span>
                    {e.finLe && e.statut === 'active' && <div className="champ__aide">{`jusqu’au ${date(e.finLe)}`}</div>}
                  </td>
                  <td className="historique-mails__actions">
                    <button type="button" className="btn-ghost btn-ghost--mini" onClick={() => ouvrir(e.id)}>Qui l’a vue</button>
                    {e.statut === 'active' && (
                      <button type="button" className="btn-ghost btn-ghost--mini btn-ghost--danger" onClick={() => retirer(e)}>Retirer</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {detail && (
        <section className="popups-admin__detail" aria-label="Qui l’a vue">
          <div className="historique-mails__entete">
            <h3>{`« ${detail.titre} » — qui l’a vue`}</h3>
            <button type="button" className="btn-ghost btn-ghost--mini" onClick={() => setDetail(null)}>Fermer</button>
          </div>
          <div className="historique-mails__tableau">
            <table>
              <thead><tr><th>Parent</th><th>Destinataire</th><th>Vue</th></tr></thead>
              <tbody>
                {detail.destinataires.map((d) => (
                  <tr key={d.id}>
                    <td>{d.parent || `Parent n° ${d.parentId}`}</td>
                    <td>{d.eleveId ? `Enfant : ${d.enfant || `n° ${d.eleveId}`}` : 'Parent'}</td>
                    <td>{d.vueLe ? `Vue le ${date(d.vueLe)}` : <span className="popups-admin__pas-vue">Pas encore vue</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

export default function PopupsAdmin({ parents = [] }) {
  const [sousOnglet, setSousOnglet] = useState('modeles');
  const [modeles, setModeles] = useState([]);
  const [envois, setEnvois] = useState([]);
  const [apercu, setApercu] = useState(null);
  const [erreur, setErreur] = useState(null);

  const chargerModeles = useCallback(() => {
    getModelesPopup().then(({ data }) => setModeles(data ?? [])).catch(() => setErreur('Les modèles n’ont pas pu être chargés.'));
  }, []);
  const chargerEnvois = useCallback(() => {
    getEnvoisPopup().then(({ data }) => setEnvois(data ?? [])).catch(() => setErreur('Les envois n’ont pas pu être chargés.'));
  }, []);

  useEffect(() => { chargerModeles(); chargerEnvois(); }, [chargerModeles, chargerEnvois]);

  const montrer = (m) => setApercu({
    titre: exemple(m.titre), texte: exemple(m.texte), boutonLibelle: m.boutonLibelle, boutonLien: m.boutonLien,
  });

  return (
    <section className="historique-mails popups-admin">
      <div className="historique-mails__entete">
        <div>
          <h2>Popups</h2>
          <p className="champ__aide">
            Une fenêtre qui s’ouvre à la prochaine connexion du parent ou de l’enfant, une seule fois chacun. Comme les
            mails : on écrit un modèle, puis on l’envoie à un parent (et ses enfants choisis) ou à tout le monde.
          </p>
        </div>
      </div>

      <Onglets
        mini
        etiquette="Popups"
        actif={sousOnglet}
        onChoisir={setSousOnglet}
        items={[
          { cle: 'modeles', libelle: `Modèles (${modeles.length})` },
          { cle: 'envoyer', libelle: 'Envoyer' },
          { cle: 'suivi', libelle: `Suivi (${envois.length})` },
        ]}
      />

      {erreur && <div className="alert" role="alert">{erreur}</div>}
      {sousOnglet === 'modeles' && <Modeles modeles={modeles} onRecharger={chargerModeles} onApercu={montrer} />}
      {sousOnglet === 'envoyer' && (
        <Envoi
          modeles={modeles}
          parents={parents}
          onApercu={montrer}
          onEnvoye={() => { chargerEnvois(); }}
        />
      )}
      {sousOnglet === 'suivi' && <Suivi envois={envois} onRecharger={chargerEnvois} />}

      {apercu && <FenetrePopup popup={apercu} apercu onFermer={() => setApercu(null)} />}
    </section>
  );
}
