import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  chercherParentsPopup, creerModelePopup, envoyerPopup, getEnfantsPourPopup, getEnvoiPopup, getEnvoisPopup, getModelesPopup,
  modifierModelePopup, retirerEnvoiPopup, supprimerModelePopup,
} from '../lib/api/popupsApi';
import { lireBrouillonPopup, useModelePopup } from '../lib/hooks/useModelePopup';
import BandeauModele from './BandeauModele';
import BarreOutilsTexte from './BarreOutilsTexte';
import LegendeVariables from './LegendeVariables';
import ListeParTheme, { ChampTheme } from './ListeParTheme';
import { themesConnus } from '../lib/themesModeles';
import Onglets from './Onglets';
import SectionMail from './SectionMail';
import { FenetrePopup, lienInterne } from './PopupConnexion';
import './popups.css';

/**
 * L'ONGLET ADMIN « POPUPS » — Min's, le 11/12/2026 (Telegram 6551) : comme les mails, des MODÈLES, puis un ENVOI qui
 * s'affiche en fenêtre à la prochaine connexion, à un parent et aux enfants choisis, à tous les parents et tous les
 * enfants, ou à tous les parents SANS les enfants (popup commerciale, Min's 11/12, Telegram 6640). Chacun la voit une fois ; le suivi dit qui l'a vue. Aperçu avant envoi, date de fin facultative, « Retirer ».
 */

const VARIABLES = [
  { cle: 'prenom', description: 'prénom du parent' },
  { cle: 'prenomEnfant', description: 'prénom de l’enfant (côté parent : ceux des enfants qui la reçoivent aussi)' },
];

const VIDE = { id: null, nom: '', theme: '', titre: '', texte: '', boutonLibelle: '', boutonLien: '' };

const message = (e, defaut) => e?.response?.data?.message ?? defaut;

const date = (iso) => (iso
  ? new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  : '—');

/**
 * L'aperçu remplace les variables par des prénoms d'exemple, comme l'aperçu des mails. Cible « parents » (aucun enfant
 * ne la reçoit) : le serveur écrit « votre enfant » à la place du prénom, l'aperçu montre donc la même chose.
 * Cible « parent » avec un parent choisi (Min's 6769) : `vrais` porte SES prénoms (le sien, celui du 1er enfant coché) ;
 * un prénom absent garde l'exemple.
 */
export const exemple = (t, cible, vrais) => String(t ?? '')
  .replaceAll('{{prenomEnfant}}', cible === 'parents' ? 'votre enfant' : (vrais?.prenomEnfant || 'Léa'))
  .replaceAll('{{prenom}}', vrais?.prenom || 'Camille');

const STATUTS = { active: 'Active', terminee: 'Terminée', retiree: 'Retirée' };
/** Les cibles : `parent` (un parent + enfants cochés), `tous` (parents + enfants), `parents` (parents seuls, aucun élève). */
const CIBLES = ['parent', 'tous', 'parents'];
const LIBELLES_CIBLE = { tous: 'Tous (parents et enfants)', parents: 'Tous les parents (sans les enfants)' };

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
    setEdite(m ? { ...VIDE, ...m, theme: m.theme ?? '', boutonLibelle: m.boutonLibelle ?? '', boutonLien: m.boutonLien ?? '' } : VIDE);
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
      nom: edite.nom, theme: edite.theme.trim(), titre: edite.titre, texte: edite.texte,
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
        <ListeParTheme
          modeles={modeles}
          champs={['nom', 'titre']}
          classeListe="popups-admin__groupe-liste"
          etiquette="modèles de popup"
          rendre={(m) => (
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
          )}
        />
      </aside>

      <form className="popups-admin__editeur" onSubmit={enregistrer}>
        <h3>{edite.id ? `Modifier « ${edite.nom} »` : 'Nouveau modèle'}</h3>
        <label className="champ">
          <span>Nom du modèle (pour vous)</span>
          <input value={edite.nom} onChange={champ('nom')} maxLength={120} required />
        </label>
        <ChampTheme
          id="popup-modele-theme"
          valeur={edite.theme}
          onChange={(v) => setEdite((avant) => ({ ...avant, theme: v }))}
          themes={themesConnus(modeles)}
        />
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

// ------------------------------------------------------------------ chercher un parent
export const ATTENTE_RECHERCHE = 250;
const nomDe = (x) => [x?.prenom, x?.nom].filter(Boolean).join(' ');

/**
 * « CHERCHER UN PARENT » = UNE VRAIE AUTOCOMPLÉTION — Min's, le 12/12/2026 (Telegram 6763). Dès 2 caractères et après
 * 250 ms sans frappe, le serveur propose au plus 10 parents (mail + nom ; ni majuscules ni accents ; mail, prénom ou
 * nom). Clic ou Entrée choisit ; flèches, Échap ; la croix vide le champ ET la sélection. C'est le SEUL endroit où l'on
 * choisit le parent (l'ancienne liste « Parent » n'existe plus). Taper à nouveau après un choix le défait : ce qui est
 * écrit et le parent choisi ne peuvent pas se contredire.
 */
function ChercherParent({ choisi, onChoisir }) {
  const [saisie, setSaisie] = useState(choisi?.mail ?? '');
  const [propositions, setPropositions] = useState([]);
  const [ouverte, setOuverte] = useState(false);
  const [chargee, setChargee] = useState(false);
  const [active, setActive] = useState(-1);
  const [erreur, setErreur] = useState(false);
  const champ = useRef(null);

  // Le parent du brouillon dont on apprend le mail après coup : le champ le montre.
  useEffect(() => {
    if (choisi?.mail && !saisie) setSaisie(choisi.mail);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seulement quand le parent choisi change
  }, [choisi?.id, choisi?.mail]);

  const terme = saisie.trim();
  const aChercher = !choisi && terme.length >= 2;

  useEffect(() => {
    setChargee(false);
    setActive(-1);
    if (!aChercher) { setPropositions([]); return undefined; }
    const controleur = new AbortController();
    const minuterie = setTimeout(() => {
      chercherParentsPopup(terme, controleur.signal)
        .then(({ data }) => {
          setPropositions(Array.isArray(data) ? data : []);
          setErreur(false);
          setChargee(true);
        })
        .catch((e) => {
          if (controleur.signal.aborted || e?.name === 'CanceledError') return;
          setPropositions([]);
          setErreur(true);
          setChargee(true);
        });
    }, ATTENTE_RECHERCHE);
    return () => { clearTimeout(minuterie); controleur.abort(); };
  }, [terme, aChercher]);

  const choisir = (x) => {
    setSaisie(x.mail ?? nomDe(x));
    setOuverte(false);
    setPropositions([]);
    onChoisir(x);
  };

  const vider = () => {
    setSaisie('');
    setPropositions([]);
    setOuverte(false);
    onChoisir(null);
    champ.current?.focus();
  };

  const montrer = ouverte && aChercher && chargee;

  const touche = (e) => {
    if (e.key === 'Escape') { if (montrer) { e.preventDefault(); setOuverte(false); } return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOuverte(true);
      if (!propositions.length) return;
      const pas = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (i + pas + propositions.length) % propositions.length);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (montrer && propositions.length) choisir(propositions[active >= 0 ? active : 0]);
    }
  };

  return (
    <div className="champ popups-admin__chercher">
      <label htmlFor="popup-recherche">Chercher un parent</label>
      <div className="popups-admin__combo">
        <div className="popups-admin__saisie">
          <input
            id="popup-recherche"
            ref={champ}
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={montrer}
            aria-controls="popup-propositions"
            aria-activedescendant={montrer && active >= 0 ? `popup-proposition-${propositions[active]?.id}` : undefined}
            autoComplete="off"
            value={saisie}
            onChange={(e) => {
              setSaisie(e.target.value);
              setOuverte(true);
              if (choisi) onChoisir(null);
            }}
            onFocus={() => setOuverte(true)}
            onBlur={() => setOuverte(false)}
            onKeyDown={touche}
            placeholder="Début de l’adresse mail, nom ou prénom…"
          />
          {saisie && (
            <button type="button" className="popups-admin__vider" aria-label="Vider la recherche" onMouseDown={(e) => e.preventDefault()} onClick={vider}>
              ✕
            </button>
          )}
        </div>
        {montrer && (
          <ul id="popup-propositions" role="listbox" aria-label="Parents trouvés" className="popups-admin__propositions">
            {propositions.length === 0 && (
              <li className="popups-admin__aucun" role="presentation">
                {erreur ? 'La recherche n’a pas abouti : réessayez.' : `Aucun parent trouvé pour « ${terme} »`}
              </li>
            )}
            {propositions.map((x, i) => (
              <li
                key={x.id}
                id={`popup-proposition-${x.id}`}
                role="option"
                aria-selected={i === active}
                className={`popups-admin__proposition${i === active ? ' popups-admin__proposition--active' : ''}`}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => choisir(x)}
              >
                <span className="popups-admin__proposition-mail">{x.mail || '(sans adresse)'}</span>
                {nomDe(x) && <span className="popups-admin__proposition-nom">{nomDe(x)}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
      {choisi ? (
        <p className="popups-admin__choisi" role="status" data-testid="popup-parent-choisi">
          Parent choisi : <strong>{nomDe(choisi) || choisi.mail || `Parent n° ${choisi.id}`}</strong>
          {choisi.mail && nomDe(choisi) ? ` — ${choisi.mail}` : ''}
        </p>
      ) : (
        <span className="champ__aide">Tapez au moins 2 caractères, puis choisissez dans la liste.</span>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ envoi
/**
 * L'ÉCRAN « ENVOYER » = LE MÊME SYSTÈME QUE LES MAILS — Min's, le 11/12/2026 (Telegram 6589) : « le même système de
 * template que pour les mails avec sauvegarde auto, et un champ de saisie du texte de la popup ».
 * Les champs sont sur l'écran : on écrit une popup de zéro, sans modèle. Les modèles, à droite comme les templates de
 * mails : en choisir un remplit les champs, que l'on modifie ; ses modifications s'enregistrent toutes seules
 * (`useModelePopup`). Tout l'écran est gardé sur cet appareil et retrouvé en revenant sur l'onglet.
 */
function Envoi({ modeles, modelesCharges, parents, onApercu, onEnvoye, onModeles }) {
  const [brouillon] = useState(lireBrouillonPopup);
  const [cible, setCible] = useState(CIBLES.includes(brouillon?.cible) ? brouillon.cible : 'parent');
  const [parentId, setParentId] = useState(brouillon?.parentId ? String(brouillon.parentId) : '');
  // Le parent choisi dans l'autocomplétion (id, prénom, nom, mail), pour l'afficher.
  const [parentChoisi, setParentChoisi] = useState(null);
  const [enfants, setEnfants] = useState([]);
  const [coches, setCoches] = useState(Array.isArray(brouillon?.coches) ? brouillon.coches : []);
  const [finLe, setFinLe] = useState(brouillon?.finLe ?? '');
  const [erreur, setErreur] = useState(null);
  const [info, setInfo] = useState(null);
  const [occupe, setOccupe] = useState(false);
  const [creation, setCreation] = useState(false);
  // CONTRE LE DOUBLE ENVOI (relevé d'Omar, 11/12) : la même popup aux mêmes destinataires ne repart pas d'un 2e clic.
  const [dernierEnvoi, setDernierEnvoi] = useState(null);
  // Les enfants cochés du brouillon, repris quand la liste des enfants du parent arrive.
  const cochesRestaurees = useRef(brouillon?.parentId && Array.isArray(brouillon?.coches) ? brouillon.coches : null);

  const p = useModelePopup({ autres: { cible, parentId, coches, finLe }, restaurer: brouillon });
  const {
    nom, setNom, theme, setTheme, titre, setTitre, texte, setTexte, boutonLibelle, setBoutonLibelle, boutonLien, setBoutonLien,
    zoneTexte, insererEmoji, insererGras, insererTexte,
    modele, etat, enregistreA, brouillonA, revision, manque,
    enregistrer, selectionner, deselectionner, oublierModele, creer,
  } = p;

  // Une écriture du modèle : la liste (ici et dans « Modèles ») se relit.
  const premiereRevision = useRef(revision);
  useEffect(() => {
    if (revision !== premiereRevision.current) onModeles();
  }, [revision, onModeles]);

  // Le modèle du brouillon retrouvé a été supprimé depuis : on garde ce qui est écrit, sans modèle. Vérifié UNE fois,
  // à la 1re lecture de la liste (ensuite, un modèle qui vient d'être créé n'y est pas encore pendant la relecture).
  const brouillonVerifie = useRef(false);
  useEffect(() => {
    if (!modelesCharges || brouillonVerifie.current) return;
    brouillonVerifie.current = true;
    if (modele && !modeles.some((m) => m.id === modele.id)) oublierModele();
  }, [modelesCharges, modeles, modele, oublierModele]);

  // Le parent à afficher : celui choisi dans la liste, sinon (brouillon retrouvé) celui de la liste de l'admin, sinon son n°.
  const choisi = useMemo(() => {
    if (!parentId) return null;
    if (parentChoisi && String(parentChoisi.id) === parentId) return parentChoisi;
    return parents.find((x) => String(x.id) === parentId) ?? { id: Number(parentId) };
  }, [parentId, parentChoisi, parents]);

  // L'aperçu avec les VRAIS prénoms (Min's 6769) : seulement « Un parent… » avec un parent choisi ; sinon l'exemple.
  const vraisPrenoms = useMemo(() => {
    if (cible !== 'parent' || !choisi) return null;
    const premier = enfants.find((e) => coches.includes(e.id));
    return { prenom: choisi.prenom?.trim() || null, prenomEnfant: premier?.prenom?.trim() || null };
  }, [cible, choisi, enfants, coches]);

  const choisirParent = useCallback((x) => {
    setParentChoisi(x);
    setParentId(x ? String(x.id) : '');
  }, []);

  useEffect(() => {
    setEnfants([]);
    if (!cochesRestaurees.current) setCoches([]);
    if (!parentId) return undefined;
    let vivant = true;
    getEnfantsPourPopup(parentId)
      .then(({ data }) => {
        if (!vivant) return;
        const liste = data ?? [];
        setEnfants(liste);
        const restaurees = cochesRestaurees.current;
        cochesRestaurees.current = null;
        setCoches(restaurees
          ? liste.map((e) => e.id).filter((id) => restaurees.includes(id))
          : liste.map((e) => e.id));
      })
      .catch(() => { if (vivant) setErreur('Les enfants de ce parent n’ont pas pu être chargés.'); });
    return () => { vivant = false; };
  }, [parentId]);

  const basculer = (id) => setCoches((avant) => (avant.includes(id) ? avant.filter((x) => x !== id) : [...avant, id]));

  const signature = JSON.stringify({
    titre, texte, boutonLibelle, boutonLien, cible, parentId, coches: cible === 'parent' ? coches : [], finLe,
  });
  const dejaEnvoyee = dernierEnvoi === signature;

  const choisir = (m) => {
    setErreur(null);
    setInfo(null);
    selectionner(m).catch(() => setErreur('Le modèle n’a pas pu être ouvert.'));
  };

  const nouvelle = () => {
    setErreur(null);
    setInfo(null);
    deselectionner().catch(() => {});
  };

  const enregistrerModele = async () => {
    setErreur(null);
    setInfo(null);
    setCreation(true);
    try {
      await creer();
      setInfo('Modèle enregistré : il est dans la liste de droite.');
    } catch (err) {
      setErreur(message(err, 'Le modèle n’a pas pu être enregistré.'));
    } finally {
      setCreation(false);
    }
  };

  const envoyer = async () => {
    setErreur(null);
    setInfo(null);
    if (manque) { setErreur(`Il manque ${manque}.`); return; }
    if (cible === 'parent' && !parentId) { setErreur('Choisissez un parent.'); return; }
    const confirmation = cible === 'tous'
      ? `Envoyer « ${titre} » à TOUS les parents et TOUS les enfants ? Chacun la verra à sa prochaine connexion.`
      : cible === 'parents'
        ? `Envoyer « ${titre} » à TOUS les parents, SANS les enfants ? Chaque parent la verra à sa prochaine connexion ; aucun élève ne la verra.`
        : `Envoyer « ${titre} » à ce parent${coches.length ? ` et à ${coches.length} enfant(s)` : ''} ?`;
    // eslint-disable-next-line no-alert
    if (!window.confirm(confirmation)) return;

    setOccupe(true);
    try {
      // UNE POPUP ENVOYÉE EST TOUJOURS UN MODÈLE, comme un mail : sans modèle choisi, elle en devient un ; avec, ce
      // qui vient d'être tapé est enregistré avant de partir (l'envoi garde une copie du modèle).
      let id = modele?.id;
      if (id) {
        if (!(await enregistrer())) {
          setErreur('La popup n’a pas pu être enregistrée : elle n’est pas partie.');
          return;
        }
      } else {
        id = (await creer()).id;
      }
      const { data } = await envoyerPopup({
        modeleId: id,
        cible,
        parentId: cible === 'parent' ? Number(parentId) : null,
        eleveIds: cible === 'parent' ? coches : [],
        finLe: finLe ? new Date(finLe).toISOString() : null,
      });
      setDernierEnvoi(signature);
      setInfo(`Popup envoyée à ${data?.destinataires ?? 0} destinataire(s). Elle s’affichera à leur prochaine connexion.`);
      onEnvoye();
    } catch (err) {
      setErreur(message(err, 'La popup n’a pas pu être envoyée.'));
    } finally {
      setOccupe(false);
    }
  };

  let etatBrouillon = null;
  if (!modele && brouillonA) {
    etatBrouillon = `Brouillon enregistré à ${new Date(brouillonA).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
  }

  return (
    <div className="atelier-mails popups-admin__atelier">
      <div className="diffusion popups-admin__envoi">
        <BandeauModele modele={modele} etat={etat === 'incomplet' ? 'modifie' : etat} enregistreA={enregistreA} />
        {modele && etat === 'incomplet' && (
          <p className="popups-admin__incomplet" role="status">
            {`Pas encore enregistré : il manque ${manque}.`}
          </p>
        )}
        {!modele && (
          <div className="bandeau-modele popups-admin__bandeau-brouillon" role="status">
            <span><strong>Nouvelle popup</strong> — sans modèle.</span>
            <span className="bandeau-modele__aide">
              Ce que vous écrivez est gardé automatiquement sur cet appareil, et retrouvé en revenant sur l’onglet.
            </span>
            <span className="etat-enregistrement etat-enregistrement--enregistre" data-testid="popup-etat-brouillon">
              {etatBrouillon ?? ''}
            </span>
          </div>
        )}

        <SectionMail
          numero="1"
          titre="Le modèle"
          aide={modele
            ? 'Son nom, tel qu’il apparaît dans la liste de droite.'
            : 'Pour le retrouver dans la liste de droite. Sans nom, c’est le titre qui le nomme.'}
          teinte="sarcelle"
        >
          <div className="champ">
            <label htmlFor="popup-nom">Nom du modèle (pour vous)</label>
            <input
              id="popup-nom"
              autoComplete="off"
              maxLength={120}
              value={nom}
              onChange={(e) => setNom(e.target.value)}
              placeholder={modele ? '' : '(le titre, si vous le laissez vide)'}
            />
          </div>
          <ChampTheme id="popup-theme" valeur={theme} onChange={setTheme} themes={themesConnus(modeles)} />
        </SectionMail>

        <SectionMail
          numero="2"
          titre="La popup"
          aide="Ce que voient le parent et ses enfants à leur prochaine connexion : un titre, un texte et un bouton facultatif."
          teinte="corail"
        >
          <div className="champ">
            <label htmlFor="popup-titre">Titre de la popup</label>
            <input
              id="popup-titre"
              autoComplete="off"
              maxLength={120}
              value={titre}
              onChange={(e) => setTitre(e.target.value)}
              placeholder="Nouveau : les fiches de révision"
            />
          </div>
          <div className="champ">
            <label htmlFor="popup-texte">Texte de la popup</label>
            <BarreOutilsTexte onGras={insererGras} onEmoji={insererEmoji} />
            <textarea
              id="popup-texte"
              autoComplete="off"
              ref={zoneTexte}
              rows={8}
              maxLength={4000}
              value={texte}
              onChange={(e) => setTexte(e.target.value)}
              placeholder={'Bonjour {{prenom}},\n\nUne ligne vide sépare deux paragraphes.'}
            />
            <span className="champ__aide">
              Une ligne vide crée un paragraphe. <strong>**Ainsi**</strong> devient du gras.
            </span>
          </div>
          <LegendeVariables variables={VARIABLES} onInserer={insererTexte} />
          <div className="popups-admin__bouton">
            <div className="champ">
              <label htmlFor="popup-bouton-libelle">Bouton (facultatif) : libellé</label>
              <input
                id="popup-bouton-libelle"
                autoComplete="off"
                maxLength={60}
                value={boutonLibelle}
                onChange={(e) => setBoutonLibelle(e.target.value)}
                placeholder="Voir les fiches"
              />
            </div>
            <div className="champ">
              <label htmlFor="popup-bouton-lien">Lien interne</label>
              <input
                id="popup-bouton-lien"
                autoComplete="off"
                maxLength={300}
                value={boutonLien}
                onChange={(e) => setBoutonLien(e.target.value)}
                placeholder="/tarifs"
              />
            </div>
          </div>
        </SectionMail>

        <SectionMail
          numero="3"
          titre="Les destinataires"
          aide="Un parent et les enfants que vous cochez, tous les parents seuls (aucun élève : pour une offre commerciale), ou tout le monde. Chacun la voit une fois."
          teinte="bleu"
        >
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
            <label>
              <input type="radio" name="popup-cible" checked={cible === 'parents'} onChange={() => setCible('parents')} />
              {' '}Tous les parents (sans les enfants)
            </label>
          </fieldset>

          {cible === 'parent' && (
            <div className="popups-admin__parent">
              <ChercherParent choisi={choisi} onChoisir={choisirParent} />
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

          <div className="champ">
            <label htmlFor="popup-fin">Date de fin (facultatif) : au-delà, elle ne s’affiche plus</label>
            <input id="popup-fin" type="datetime-local" value={finLe} onChange={(e) => setFinLe(e.target.value)} />
          </div>
        </SectionMail>

        {erreur && <div className="alert" role="alert">{erreur}</div>}
        {info && <p className="popups-admin__ok" role="status">{info}</p>}
        {dejaEnvoyee && !occupe && (
          <p className="champ__aide">Déjà envoyée à ces destinataires : modifiez la popup ou les destinataires pour l’envoyer encore.</p>
        )}

        <div className="diffusion__actions diffusion__actions--barre">
          <button
            type="button"
            className="btn btn--compact btn--fantome"
            disabled={!titre.trim() || !texte.trim()}
            onClick={() => onApercu({ titre, texte, boutonLibelle, boutonLien, cible, vrais: vraisPrenoms })}
          >
            Voir l’aperçu
          </button>
          {modele && (
            <button
              type="button"
              className="btn btn--compact btn--fantome"
              disabled={etat !== 'modifie' && etat !== 'erreur'}
              onClick={() => enregistrer()}
            >
              {etat === 'enregistrement' ? 'Enregistrement…' : 'Enregistrer les modifications'}
            </button>
          )}
          {!modele && (
            <button
              type="button"
              className="btn btn--compact btn--fantome"
              disabled={Boolean(manque) || creation}
              onClick={enregistrerModele}
            >
              {creation ? 'Enregistrement…' : 'Enregistrer comme modèle'}
            </button>
          )}
          <button
            type="button"
            className="btn btn--compact diffusion__envoi"
            disabled={occupe || Boolean(manque) || dejaEnvoyee || (cible === 'parent' && !parentId)}
            onClick={envoyer}
          >
            {occupe ? 'Envoi…' : 'Envoyer'}
          </button>
        </div>
      </div>

      <aside className="modeles" aria-label="Modèles de popup">
        <div className="modeles__entete">
          <h3 className="modeles__titre">Modèles</h3>
          <button type="button" className="btn btn--compact btn--fantome" onClick={nouvelle}>Nouvelle popup</button>
        </div>
        {!modelesCharges && <p className="modeles__vide">Chargement…</p>}
        {modelesCharges && modeles.length === 0 && (
          <p className="modeles__vide">Aucun modèle. « Enregistrer comme modèle » garde la popup écrite ici.</p>
        )}
        {modeles.length > 0 && (
          <ListeParTheme
            modeles={modeles}
            champs={['nom', 'titre']}
            etiquette="modèles de popup"
            rendre={(m) => (
              <li key={m.id} className={`modeles__item${m.id === modele?.id ? ' est-choisi' : ''}`}>
                <button type="button" className="modeles__choisir" onClick={() => choisir(m)}>
                  <span className="modeles__nom">{m.nom}</span>
                  <span className="modeles__description">{m.titre}</span>
                </button>
              </li>
            )}
          />
        )}
      </aside>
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
                  <td>{LIBELLES_CIBLE[e.cible] ?? (e.parent || `Parent n° ${e.parentId}`)}</td>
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
  const [sousOnglet, setSousOnglet] = useState('envoyer');
  const [modeles, setModeles] = useState([]);
  const [modelesCharges, setModelesCharges] = useState(false);
  const [envois, setEnvois] = useState([]);
  const [apercu, setApercu] = useState(null);
  const [erreur, setErreur] = useState(null);

  const chargerModeles = useCallback(() => {
    getModelesPopup().then(({ data }) => { setModeles(data ?? []); setModelesCharges(true); }).catch(() => setErreur('Les modèles n’ont pas pu être chargés.'));
  }, []);
  const chargerEnvois = useCallback(() => {
    getEnvoisPopup().then(({ data }) => setEnvois(data ?? [])).catch(() => setErreur('Les envois n’ont pas pu être chargés.'));
  }, []);

  useEffect(() => { chargerModeles(); chargerEnvois(); }, [chargerModeles, chargerEnvois]);

  const montrer = (m) => setApercu({
    titre: exemple(m.titre, m.cible, m.vrais), texte: exemple(m.texte, m.cible, m.vrais), boutonLibelle: m.boutonLibelle, boutonLien: m.boutonLien,
  });

  return (
    <section className="historique-mails popups-admin">
      <div className="historique-mails__entete">
        <div>
          <h2>Popups</h2>
          <p className="champ__aide">
            Une fenêtre qui s’ouvre à la prochaine connexion du parent ou de l’enfant, une seule fois chacun. Comme les
            mails : on l’écrit (ou on part d’un modèle), puis on l’envoie à un parent (et ses enfants choisis) ou à tout
            le monde.
          </p>
        </div>
      </div>

      <Onglets
        mini
        etiquette="Popups"
        actif={sousOnglet}
        onChoisir={setSousOnglet}
        items={[
          { cle: 'envoyer', libelle: 'Envoyer' },
          { cle: 'modeles', libelle: `Modèles (${modeles.length})` },
          { cle: 'suivi', libelle: `Suivi (${envois.length})` },
        ]}
      />

      {erreur && <div className="alert" role="alert">{erreur}</div>}
      {sousOnglet === 'modeles' && <Modeles modeles={modeles} onRecharger={chargerModeles} onApercu={montrer} />}
      {sousOnglet === 'envoyer' && (
        <Envoi
          modeles={modeles}
          modelesCharges={modelesCharges}
          onModeles={chargerModeles}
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
