import { useEffect, useState } from 'react';
import { getGroupesDiffusion, planifierModeleMail } from '../lib/api/adminApi';
import {
  JOURS_SEMAINE,
  formaterProchainEnvoi,
  resumerPlanification,
} from '../lib/storage/planificationMail';
import { Interrupteur } from './Modes';
import { AIDE_CASE_PROMOTION } from '../lib/casePromotion';

const FREQUENCES = [
  { valeur: 'Jour', libelle: 'Tous les jours' },
  { valeur: 'Semaine', libelle: 'Chaque semaine' },
  { valeur: 'Mois', libelle: 'Chaque mois' },
];

const JOURS_MOIS = Array.from({ length: 31 }, (_, i) => i + 1);

/**
 * À QUI IL PART, SELON LA CASE (revue d'Omar du lot v4, 20/11/2026). Un courriel créé depuis l'écran : case décochée,
 * toute la cible sauf les adresses bannies (une information) ; cochée, les seuls parents de la cible qui ont accepté
 * les offres. Relances et rappels (avec un code, sans case) : les désabonnés de leur catégorie ne les reçoivent pas.
 * Suit la case telle qu'elle est cochée à l'écran, pour voir l'effet avant d'enregistrer.
 */
export function noteCible(parCible, avecCasePromotion, promotion) {
  if (!parCible) return undefined;
  if (!avecCasePromotion) {
    return 'Il part à chaque envoi à tous les parents choisis ci-dessous. Les adresses bannies et les parents désabonnés n’en reçoivent jamais.';
  }
  return promotion
    ? 'Promotion : il part à chaque envoi aux seuls parents de la cible qui ont accepté les offres, avec un lien pour se désinscrire. Les adresses bannies n’en reçoivent jamais.'
    : 'Il part à chaque envoi à toute la cible choisie ci-dessous, sauf les adresses bannies : c’est une information sur le service, sans offre.';
}

const regleDe = (modele) => ({
  actif: Boolean(modele.actif),
  frequence: !modele.frequence || modele.frequence === 'Aucune'
    ? (modele.code === 'BILANS' ? 'Semaine' : 'Jour')
    : modele.frequence,
  heure: modele.heure ?? '09:00',
  jourSemaine: modele.jourSemaine ?? 1,
  jourMois: modele.jourMois ?? 1,
  cible: modele.cible ?? '',
  promotion: Boolean(modele.promotion),
  // Les groupes qui restreignent un courriel relié à une règle (04/12/2026) ; aucun = toute la règle.
  groupes: Array.isArray(modele.groupesRestriction) ? modele.groupesRestriction : [],
});

/**
 * QUAND UN COURRIEL AUTOMATIQUE PART — Camara, le 15/09/2026.
 *
 * Tous les jours (l'heure), chaque semaine (le jour et l'heure), chaque mois
 * (la date et l'heure : « le 5 à 13 h »). L'heure est celle de Paris.
 *
 * L'INTERRUPTEUR AGIT TOUT DE SUITE, LES CHAMPS AVEC LEUR BOUTON. Allumer ou
 * éteindre est un geste net, comme dans « Modes » ; changer une heure se
 * règle en plusieurs retouches, et un envoi ne doit pas se reprogrammer à
 * chaque chiffre tapé.
 */
/**
 * À QUI IL PART — Camara, le 17/10/2026 : Relance, Rappels et les courriels
 * créés depuis l'écran se programment en choisissant leurs destinataires
 * (`modele.parCible`) ; ils partent à chaque envoi à toute la cible.
 *
 * LA CASE « PROMOTION » — Min's, le 20/11/2026 : pour un courriel créé depuis
 * l'écran (sans code), décochée par défaut. Cochée, il ne part qu'aux parents
 * de la cible qui ont accepté les offres, avec un lien pour se désinscrire.
 */
export default function PlanificationModele({ modele, onPlanifie }) {
  const bilans = modele.code === 'BILANS';
  const parCible = Boolean(modele.parCible);
  const avecCasePromotion = parCible && !modele.code;
  const cibles = modele.cibles ?? [];
  const libelleCible = (code) => cibles.find((c) => c.code === code)?.libelle;

  // UN COURRIEL RELIÉ À UNE RÈGLE (bilans, avis…) — Camara, le 04/12/2026 : on voit à qui il part, et on peut le
  // restreindre aux mêmes groupes de parents que la diffusion de masse. Jamais au-delà de sa règle.
  const restriction = Boolean(modele.restrictionParGroupes);
  const [groupesProposes, setGroupesProposes] = useState(null);

  useEffect(() => {
    if (!restriction) return undefined;
    let vivant = true;
    getGroupesDiffusion()
      .then(({ data }) => { if (vivant) setGroupesProposes(Array.isArray(data) ? data : 'erreur'); })
      .catch(() => { if (vivant) setGroupesProposes('erreur'); });
    return () => { vivant = false; };
  }, [restriction]);

  const libelleGroupe = (code) => (Array.isArray(groupesProposes)
    ? groupesProposes.find((g) => g.code === code)?.libelle
    : null) ?? code;
  const groupesEnregistres = Array.isArray(modele.groupesRestriction) ? modele.groupesRestriction : [];

  const [regle, setRegle] = useState(() => regleDe(modele));
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState(null);
  const [enregistre, setEnregistre] = useState(false);

  // Un autre courriel choisi : ses propres réglages, pas ceux du précédent.
  useEffect(() => {
    setRegle(regleDe(modele));
    setErreur(null);
    setEnregistre(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modele.id]);

  // UN COURRIEL SUR ÉVÉNEMENT (« Paiement refusé », Camara, 04/12/2026) : il part tout seul quand l'événement arrive,
  // sans fréquence ni heure. L'interrupteur seul, et à qui il part.
  if (modele.surEvenement) {
    const basculer = async () => {
      setOccupe(true);
      setErreur(null);
      try {
        const { data } = await planifierModeleMail(modele.id, { actif: !modele.actif });
        onPlanifie?.(data);
      } catch (e) {
        setErreur(e?.response?.data?.message ?? 'Le réglage n’a pas pu être enregistré.');
      } finally {
        setOccupe(false);
      }
    };

    return (
      <div className="planification">
        <Interrupteur
          titre="Envoi automatique"
          actif={Boolean(modele.actif)}
          connu
          occupe={occupe}
          onBasculer={basculer}
          description={modele.actif
            ? 'Il part tout seul, dès que l’événement arrive : pas d’heure à programmer.'
            : 'Éteint : il ne part pas, même quand l’événement arrive.'}
          note="Vous êtes aussi prévenu dans le groupe Telegram des mails, à chaque prélèvement refusé, que ce courriel soit allumé ou non."
        />
        {modele.destinatairesFixes && (
          <div className="champ planification__destinataires">
            <span className="planification__destinataires-titre">Destinataires</span>
            <p className="planification__regle">{modele.destinatairesFixes}</p>
          </div>
        )}
        {erreur && <div className="alert">{erreur}</div>}
      </div>
    );
  }

  if (modele.reglesADefinir && !parCible) {
    return (
      <div className="planification planification--bloquee">
        <strong className="planification__titre">Programmation</strong>
        <p>
          Les règles de ce courriel ne sont pas encore définies : il ne peut pas être
          programmé, et rien n’est envoyé.
        </p>
      </div>
    );
  }

  const modifier = (champ, valeur) => {
    setRegle((r) => ({ ...r, [champ]: valeur }));
    setEnregistre(false);
  };

  const enregistrer = async (aEnregistrer) => {
    if (parCible && !aEnregistrer.cible) {
      setErreur('Choisissez d’abord à qui ce courriel part.');
      return;
    }

    setOccupe(true);
    setErreur(null);

    try {
      const { data } = await planifierModeleMail(modele.id, {
        actif: aEnregistrer.actif,
        frequence: aEnregistrer.frequence,
        heure: aEnregistrer.heure,
        jourSemaine: Number(aEnregistrer.jourSemaine),
        jourMois: Number(aEnregistrer.jourMois),
        ...(parCible ? { cible: aEnregistrer.cible } : {}),
        ...(restriction ? { cible: (aEnregistrer.groupes ?? []).join(',') } : {}),
        ...(avecCasePromotion ? { promotion: Boolean(aEnregistrer.promotion) } : {}),
      });

      setRegle(regleDe(data));
      setEnregistre(true);
      onPlanifie?.(data);
    } catch (e) {
      setErreur(e?.response?.data?.message ?? 'La programmation n’a pas pu être enregistrée.');
    } finally {
      setOccupe(false);
    }
  };

  return (
    <div className="planification">
      <Interrupteur
        titre="Envoi programmé"
        actif={Boolean(modele.actif)}
        connu
        occupe={occupe}
        onBasculer={() => enregistrer({ ...regle, actif: !modele.actif })}
        description={modele.actif
          ? `${resumerPlanification(modele)} (heure de Paris)${parCible && libelleCible(modele.cible) ? ` — ${libelleCible(modele.cible).toLowerCase()}` : ''}${avecCasePromotion && modele.promotion ? ', promotion : seulement ceux qui ont accepté les offres' : ''}${restriction && groupesEnregistres.length > 0 ? ` — seulement : ${groupesEnregistres.map(libelleGroupe).join(', ').toLowerCase()}` : ''}.`
          : 'Ce courriel ne part pas tant qu’il n’est pas programmé.'}
        note={bilans
          ? 'Les bilans sont écrits pour une semaine : ils se programment chaque semaine, le jour et l’heure de votre choix.'
          : noteCible(parCible, avecCasePromotion, regle.promotion)}
      />

      {parCible && (
        <div className="champ planification__cible">
          <label htmlFor="plan-cible">Destinataires</label>
          <select
            id="plan-cible"
            value={regle.cible}
            onChange={(e) => modifier('cible', e.target.value)}
          >
            <option value="" disabled>Choisir à qui il part…</option>
            {cibles.map((c) => <option key={c.code} value={c.code}>{c.libelle}</option>)}
          </select>
        </div>
      )}

      {/* À QUI PART UN COURRIEL RELIÉ À UNE RÈGLE (Camara, 04/12/2026) : la règle en clair, puis les groupes qui la
          restreignent. */}
      {restriction && (
        <div className="champ planification__destinataires">
          <span className="planification__destinataires-titre">Destinataires</span>
          {modele.destinatairesFixes && <p className="planification__regle">{modele.destinatairesFixes}</p>}

          <fieldset className="diffusion__groupes" disabled={occupe}>
            <legend>Restreindre à certains parents</legend>
            <span className="champ__aide">
              Rien de coché&nbsp;: toute la règle ci-dessus. Des groupes cochés&nbsp;: seulement les parents de la règle
              qui sont aussi dans au moins un de ces groupes. Enregistrez la programmation pour l’appliquer.
            </span>
            {groupesProposes === null && <p className="champ__aide">Chargement des groupes…</p>}
            {groupesProposes === 'erreur' && <p className="champ__aide" role="alert">Les groupes n’ont pas pu être lus.</p>}
            {Array.isArray(groupesProposes) && (
              <div className="diffusion__groupes-liste">
                {groupesProposes.map((g) => {
                  const coche = regle.groupes.includes(g.code);
                  return (
                    <label key={g.code} className={`diffusion__groupe${coche ? ' est-coche' : ''}`}>
                      <input
                        type="checkbox"
                        checked={coche}
                        onChange={() => modifier('groupes', coche
                          ? regle.groupes.filter((c) => c !== g.code)
                          : [...regle.groupes, g.code])}
                      />
                      <span className="diffusion__groupe-nom">{g.libelle}</span>
                      <span className="diffusion__groupe-nombre" aria-label={`${g.nombre} parent(s)`}>{g.nombre}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </fieldset>
        </div>
      )}

      {avecCasePromotion && (
        <div className="diffusion__promotion planification__promotion">
          <label className="diffusion__promotion-case">
            <input
              type="checkbox"
              checked={regle.promotion}
              onChange={(e) => modifier('promotion', e.target.checked)}
            />
            <span>Promotion</span>
          </label>
          <span className="champ__aide">
            {AIDE_CASE_PROMOTION} Enregistrez la programmation pour l’appliquer.
          </span>
        </div>
      )}

      <div className="planification__champs">
        {!bilans && (
          <div className="champ">
            <label htmlFor="plan-frequence">Fréquence</label>
            <select
              id="plan-frequence"
              value={regle.frequence}
              onChange={(e) => modifier('frequence', e.target.value)}
            >
              {FREQUENCES.map((f) => <option key={f.valeur} value={f.valeur}>{f.libelle}</option>)}
            </select>
          </div>
        )}

        {regle.frequence === 'Semaine' && (
          <div className="champ">
            <label htmlFor="plan-jour">Jour</label>
            <select
              id="plan-jour"
              value={regle.jourSemaine}
              onChange={(e) => modifier('jourSemaine', Number(e.target.value))}
            >
              {JOURS_SEMAINE.map((j) => <option key={j.valeur} value={j.valeur}>{j.libelle}</option>)}
            </select>
          </div>
        )}

        {regle.frequence === 'Mois' && (
          <div className="champ">
            <label htmlFor="plan-jour-mois">Jour du mois</label>
            <select
              id="plan-jour-mois"
              value={regle.jourMois}
              onChange={(e) => modifier('jourMois', Number(e.target.value))}
            >
              {JOURS_MOIS.map((j) => <option key={j} value={j}>{j === 1 ? '1er' : j}</option>)}
            </select>
            <span className="champ__aide">Un mois plus court prend son dernier jour.</span>
          </div>
        )}

        <div className="champ">
          <label htmlFor="plan-heure">Heure (Paris)</label>
          <input
            id="plan-heure"
            type="time"
            step="300"
            value={regle.heure}
            onChange={(e) => modifier('heure', e.target.value)}
          />
        </div>
      </div>

      <div className="planification__actions">
        <button
          type="button"
          className="btn btn--compact"
          disabled={occupe}
          onClick={() => enregistrer(regle)}
        >
          {occupe ? 'Enregistrement…' : 'Enregistrer la programmation'}
        </button>

        {enregistre && (
          <span className="etat-enregistrement etat-enregistrement--enregistre">
            Programmation enregistrée
          </span>
        )}
      </div>

      {erreur && <div className="alert">{erreur}</div>}

      <ul className="planification__infos">
        {modele.actif && modele.prochaineExecution && (
          <li>
            <strong>Prochain envoi :</strong> {formaterProchainEnvoi(modele.prochaineExecution)}
          </li>
        )}

        {modele.dernierEnvoiLe && (
          <li>
            <strong>Dernier envoi :</strong> {formaterProchainEnvoi(modele.dernierEnvoiLe)}
            {modele.dernierResultat ? ` — ${modele.dernierResultat}` : ''}
          </li>
        )}

        {!modele.dernierEnvoiLe && modele.dernierResultat && <li>{modele.dernierResultat}</li>}
      </ul>
    </div>
  );
}
