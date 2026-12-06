import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  getCodesPromo,
  enregistrerCodePromo,
  supprimerCodePromo,
  reglerParrainage,
} from '../lib/api/adminApi';

/**
 * L'ONGLET « CODES PROMO » — Camara, le 05/12/2026.
 *
 * DEUX BLOCS :
 *  — le parrainage : deux pourcentages (filleul sur son premier mois, parrain par filleul sur sa prochaine
 *    facture). Les deux à 0 : éteint, le bloc disparaît chez les parents ;
 *  — les codes promo : un titre (« BIENVENUE10 ») et un pourcentage, une durée, une date de fin facultative, et à
 *    qui il s'adresse (tous, des formules, un parent). Un parent ne peut utiliser un code qu'une fois.
 *
 * LE SERVEUR VÉRIFIE TOUT DE NOUVEAU : cet écran ne fait qu'aider à remplir juste.
 */

const DUREES = [
  { valeur: 'once', libelle: 'Une seule facture' },
  { valeur: 'repeating', libelle: 'Plusieurs mois' },
  { valeur: 'forever', libelle: 'Tant que l’abonnement dure' },
];

const PORTEES = [
  { valeur: 'tous', libelle: 'Tous les parents' },
  // LES PARENTS EN ESSAI (Camara, 05/12/2026) : essai ouvert, aucune formule payante en cours.
  { valeur: 'essai', libelle: 'Les parents en essai' },
  { valeur: 'formules', libelle: 'Certaines formules' },
  { valeur: 'parent', libelle: 'Un parent précis' },
];

const VIDE = {
  id: 0,
  code: '',
  pourcentage: 10,
  duree: 'once',
  dureeMois: 3,
  expireLe: '',
  portee: 'tous',
  formules: [],
  parentId: null,
  parentLibelle: '',
  actif: true,
};

const nomParent = (p) => [p.prenom, p.nom].filter(Boolean).join(' ') || 'Sans nom';

const sansAccents = (texte) => (texte ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** « 2026-12-31T22:59:59Z » → « 2026-12-31 » pour le champ date ; et retour en fin de journée, heure de Paris. */
const versChampDate = (iso) => {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' });
};

const depuisChampDate = (jour) => (jour ? new Date(`${jour}T23:59:59`).toISOString() : null);

const dateCourte = (iso) => (iso ? new Date(iso).toLocaleDateString('fr-FR') : '');

export const resumeDuree = (code) => {
  if (code.duree === 'forever') return 'sur chaque facture';
  if (code.duree === 'repeating') return `pendant ${code.dureeMois} mois`;
  return 'sur une facture';
};

export const resumePortee = (code, formules = []) => {
  if (code.portee === 'parent') return code.parentLibelle || 'Un parent précis';
  if (code.portee === 'essai') return 'Les parents en essai';
  if (code.portee === 'formules') {
    return (code.formules ?? [])
      .map((f) => formules.find((x) => x.code === f)?.libelle ?? f)
      .join(', ');
  }
  return 'Tous les parents';
};

function Parrainage({ reglages, onEnregistre }) {
  const [filleul, setFilleul] = useState(reglages?.pourcentageFilleul ?? 0);
  const [parrain, setParrain] = useState(reglages?.pourcentageParrain ?? 0);
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    setFilleul(reglages?.pourcentageFilleul ?? 0);
    setParrain(reglages?.pourcentageParrain ?? 0);
  }, [reglages]);

  const enregistrer = async (e) => {
    e.preventDefault();
    setEnCours(true);
    setMessage(null);
    try {
      const { data } = await reglerParrainage(Number(filleul) || 0, Number(parrain) || 0);
      onEnregistre(data);
      setMessage({ ok: true, texte: data.actif ? 'Enregistré : le parrainage est ouvert.' : 'Enregistré : le parrainage est éteint.' });
    } catch (erreur) {
      setMessage({ ok: false, texte: erreur?.response?.data?.message ?? 'L’enregistrement a échoué.' });
    } finally {
      setEnCours(false);
    }
  };

  const actif = Number(filleul) > 0 || Number(parrain) > 0;

  return (
    <form className="codes-promo__carte" onSubmit={enregistrer}>
      <h3>Parrainage</h3>
      <p className="champ__aide">
        Chaque parent a son code de parrainage dans « Mon compte › Parrainage et code promo ». Le filleul le tape en prenant son premier
        abonnement. Dès qu’il a payé son premier mois, le parrain gagne {Number(parrain) > 0 ? `−${Number(parrain)} % sur son prochain mois d’abonnement` : 'sa réduction'} et reçoit
        le courriel « Parrainage récompensé ». Les réductions du parrain s’additionnent, jusqu’à 100 % par facture : le
        reste passe sur la suivante. Les deux à 0 % : le parrainage est éteint.
      </p>

      <div className="codes-promo__ligne">
        <div className="champ">
          <label htmlFor="cp-filleul">Réduction du filleul, sur son premier mois (%)</label>
          <input
            id="cp-filleul"
            type="number"
            min="0"
            max="100"
            autoComplete="off"
            value={filleul}
            onChange={(e) => setFilleul(e.target.value)}
          />
        </div>
        <div className="champ">
          <label htmlFor="cp-parrain">Réduction du parrain, par filleul (%)</label>
          <input
            id="cp-parrain"
            type="number"
            min="0"
            max="100"
            autoComplete="off"
            value={parrain}
            onChange={(e) => setParrain(e.target.value)}
          />
        </div>
      </div>

      <div className="codes-promo__boutons">
        <span className={`codes-promo__pastille${actif ? ' est-actif' : ''}`}>{actif ? 'Ouvert' : 'Éteint'}</span>
        <button type="submit" className="btn btn--compact" disabled={enCours}>
          {enCours ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </div>
      {message && <div className={message.ok ? 'codes-promo__ok' : 'alert'}>{message.texte}</div>}
    </form>
  );
}

function Formulaire({ initial, formules, parents, onEnregistre, onAnnule }) {
  const [code, setCode] = useState(() => ({
    ...VIDE,
    ...initial,
    expireLe: versChampDate(initial?.expireLe),
    dureeMois: initial?.dureeMois ?? VIDE.dureeMois,
  }));
  const [recherche, setRecherche] = useState(initial?.parentLibelle ?? '');
  const [listeOuverte, setListeOuverte] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState(null);

  const changer = (champ, valeur) => setCode((c) => ({ ...c, [champ]: valeur }));

  const resultats = useMemo(() => {
    const terme = sansAccents(recherche.trim());
    if (terme.length < 2) return [];
    return (parents ?? [])
      .filter((p) => sansAccents(`${p.prenom ?? ''} ${p.nom ?? ''} ${p.mail ?? ''}`).includes(terme))
      .slice(0, 8);
  }, [parents, recherche]);

  const basculerFormule = (cle) => setCode((c) => ({
    ...c,
    formules: c.formules.includes(cle) ? c.formules.filter((f) => f !== cle) : [...c.formules, cle],
  }));

  const enregistrer = async (e) => {
    e.preventDefault();
    setEnCours(true);
    setErreur(null);
    try {
      const { data } = await enregistrerCodePromo({
        id: code.id,
        code: code.code,
        pourcentage: Number(code.pourcentage) || 0,
        duree: code.duree,
        dureeMois: code.duree === 'repeating' ? Number(code.dureeMois) || null : null,
        expireLe: depuisChampDate(code.expireLe),
        portee: code.portee,
        formules: code.portee === 'formules' ? code.formules : [],
        parentId: code.portee === 'parent' ? code.parentId : null,
        actif: code.actif,
      });
      onEnregistre(data);
    } catch (echec) {
      setErreur(echec?.response?.data?.message ?? 'L’enregistrement a échoué.');
    } finally {
      setEnCours(false);
    }
  };

  return (
    <form className="codes-promo__carte codes-promo__formulaire" onSubmit={enregistrer}>
      <h3>{code.id ? `Modifier ${initial.code}` : 'Nouveau code promo'}</h3>

      <div className="codes-promo__ligne">
        <div className="champ">
          <label htmlFor="cp-code">Titre du code</label>
          <input
            id="cp-code"
            autoComplete="off"
            maxLength={40}
            value={code.code}
            onChange={(e) => changer('code', e.target.value.toUpperCase())}
            placeholder="BIENVENUE10"
          />
          <span className="champ__aide">Lettres sans accent, chiffres, tiret. Le parent peut le taper en minuscules.</span>
        </div>
        <div className="champ">
          <label htmlFor="cp-pourcentage">Réduction (%)</label>
          <input
            id="cp-pourcentage"
            type="number"
            min="1"
            max="100"
            autoComplete="off"
            value={code.pourcentage}
            onChange={(e) => changer('pourcentage', e.target.value)}
          />
        </div>
      </div>

      <div className="codes-promo__ligne">
        <div className="champ">
          <label htmlFor="cp-duree">Durée de la réduction</label>
          <select id="cp-duree" value={code.duree} onChange={(e) => changer('duree', e.target.value)}>
            {DUREES.map((d) => <option key={d.valeur} value={d.valeur}>{d.libelle}</option>)}
          </select>
        </div>
        {code.duree === 'repeating' && (
          <div className="champ">
            <label htmlFor="cp-mois">Nombre de mois</label>
            <input
              id="cp-mois"
              type="number"
              min="1"
              max="36"
              autoComplete="off"
              value={code.dureeMois}
              onChange={(e) => changer('dureeMois', e.target.value)}
            />
          </div>
        )}
        <div className="champ">
          <label htmlFor="cp-expire">Valable jusqu’au (facultatif)</label>
          <input
            id="cp-expire"
            type="date"
            value={code.expireLe}
            onChange={(e) => changer('expireLe', e.target.value)}
          />
        </div>
      </div>

      <fieldset className="codes-promo__portee">
        <legend>Pour qui</legend>
        {PORTEES.map((p) => (
          <label key={p.valeur}>
            <input
              type="radio"
              name="cp-portee"
              value={p.valeur}
              checked={code.portee === p.valeur}
              onChange={() => changer('portee', p.valeur)}
            />
            {p.libelle}
          </label>
        ))}
      </fieldset>

      {code.portee === 'formules' && (
        <fieldset className="codes-promo__formules">
          <legend>Formules</legend>
          {formules.map((f) => (
            <label key={f.code}>
              <input
                type="checkbox"
                checked={code.formules.includes(f.code)}
                onChange={() => basculerFormule(f.code)}
              />
              {f.libelle ?? f.code}
            </label>
          ))}
        </fieldset>
      )}

      {code.portee === 'parent' && (
        <div className="champ champ--recherche-parent">
          <label htmlFor="cp-parent">Le parent</label>
          <input
            id="cp-parent"
            autoComplete="off"
            value={recherche}
            onChange={(e) => { setRecherche(e.target.value); setListeOuverte(true); changer('parentId', null); }}
            onFocus={() => setListeOuverte(true)}
            onBlur={() => setTimeout(() => setListeOuverte(false), 150)}
            placeholder="Nom ou adresse du parent…"
          />
          {listeOuverte && resultats.length > 0 && (
            <ul className="recherche-parent__liste">
              {resultats.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onMouseDown={() => {
                      changer('parentId', p.id);
                      setRecherche(`${nomParent(p)} — ${p.mail ?? ''}`);
                      setListeOuverte(false);
                    }}
                  >
                    <span className="recherche-parent__nom">{nomParent(p)}</span>
                    <span className="recherche-parent__mail">{p.mail}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {!code.parentId && <span className="champ__aide">Choisissez le parent dans la liste.</span>}
        </div>
      )}

      <label className="codes-promo__actif">
        <input type="checkbox" checked={code.actif} onChange={(e) => changer('actif', e.target.checked)} />
        Code actif
      </label>

      {erreur && <div className="alert">{erreur}</div>}

      <div className="codes-promo__boutons">
        <button type="button" className="btn btn--compact btn--fantome" onClick={onAnnule}>Annuler</button>
        <button type="submit" className="btn btn--compact" disabled={enCours}>
          {enCours ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </div>
    </form>
  );
}

export default function CodesPromoAdmin({ parents = [] }) {
  const [donnees, setDonnees] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [edition, setEdition] = useState(null);

  const charger = useCallback(async () => {
    try {
      const { data } = await getCodesPromo();
      setDonnees(data);
      setErreur(null);
    } catch (echec) {
      setErreur(echec?.response?.data?.message ?? 'Les codes promo n’ont pas pu être chargés.');
    }
  }, []);

  useEffect(() => { charger(); }, [charger]);

  const supprimer = async (code) => {
    // eslint-disable-next-line no-alert
    if (!window.confirm(`Supprimer le code ${code.code} ? Les parents qui l’ont déjà utilisé gardent leur réduction.`)) return;
    try {
      await supprimerCodePromo(code.id);
      charger();
    } catch (echec) {
      setErreur(echec?.response?.data?.message ?? 'La suppression a échoué.');
    }
  };

  if (erreur && !donnees) return <div className="alert">{erreur}</div>;
  if (!donnees) return <p className="etat-vide">Chargement…</p>;

  const formules = donnees.formules ?? [];

  return (
    <div className="codes-promo">
      <Parrainage
        reglages={donnees.parrainage}
        onEnregistre={(parrainage) => setDonnees((d) => ({ ...d, parrainage }))}
      />

      <section className="codes-promo__carte">
        <div className="codes-promo__entete">
          <h3>Codes promo</h3>
          {!edition && (
            <button type="button" className="btn btn--compact" onClick={() => setEdition(VIDE)}>
              Nouveau code
            </button>
          )}
        </div>
        <p className="champ__aide">
          Le parent tape le code en choisissant sa formule (page des tarifs), ou dans « Mon compte › Parrainage et code promo » s’il est déjà
          abonné : la réduction porte alors sur sa prochaine facture. Un parent ne peut utiliser un code qu’une fois.
        </p>

        {erreur && <div className="alert">{erreur}</div>}

        {edition && (
          <Formulaire
            key={edition.id || 'nouveau'}
            initial={edition}
            formules={formules}
            parents={parents}
            onAnnule={() => setEdition(null)}
            onEnregistre={() => { setEdition(null); charger(); }}
          />
        )}

        {(donnees.codes ?? []).length === 0 ? (
          <p className="etat-vide">Aucun code promo pour l’instant.</p>
        ) : (
          <table className="codes-promo__table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Réduction</th>
                <th>Pour qui</th>
                <th>Jusqu’au</th>
                <th>Utilisé</th>
                <th>État</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {donnees.codes.map((c) => {
                const expire = c.expireLe && new Date(c.expireLe) < new Date();
                return (
                  <tr key={c.id}>
                    <td><strong>{c.code}</strong></td>
                    <td>-{c.pourcentage} % {resumeDuree(c)}</td>
                    <td>{resumePortee(c, formules)}</td>
                    <td>{c.expireLe ? dateCourte(c.expireLe) : '—'}</td>
                    <td>{c.utilisations} fois</td>
                    <td>
                      <span className={`codes-promo__pastille${c.actif && !expire ? ' est-actif' : ''}`}>
                        {!c.actif ? 'Éteint' : expire ? 'Expiré' : 'Actif'}
                      </span>
                    </td>
                    <td className="codes-promo__actions">
                      <button type="button" className="btn-ghost btn-ghost--mini" onClick={() => setEdition(c)}>
                        Modifier
                      </button>
                      <button
                        type="button"
                        className="btn-ghost btn-ghost--mini btn-ghost--danger"
                        onClick={() => supprimer(c)}
                      >
                        Supprimer
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <section className="codes-promo__carte">
        <h3>Parrainages récompensés</h3>
        {(donnees.parrainages ?? []).length === 0 ? (
          <p className="etat-vide">Aucun parrainage récompensé pour l’instant.</p>
        ) : (
          <table className="codes-promo__table">
            <thead>
              <tr>
                <th>Le</th>
                <th>Parrain</th>
                <th>Filleul</th>
                <th>Réduction filleul</th>
                <th>Réduction parrain</th>
                <th>Encore à poser</th>
              </tr>
            </thead>
            <tbody>
              {donnees.parrainages.map((p) => (
                <tr key={p.id}>
                  <td>{dateCourte(p.dateRecompense)}</td>
                  <td>{p.parrain}</td>
                  <td>{p.filleul}</td>
                  <td>-{p.pourcentageFilleul} %</td>
                  <td>-{p.pourcentageParrain} %</td>
                  <td>{p.reductionRestante > 0 ? `${p.reductionRestante} %` : 'Posée'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
