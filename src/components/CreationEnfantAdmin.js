import { useCallback, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import FenetreEditionEnfant, { Section } from './FenetreEditionEnfant';
import ChoixSpecialites from './ChoixSpecialites';
import ChoixFilierePro from './ChoixFilierePro';
import ChoixAcademie from './ChoixAcademie';
import ChoixEtablissement, { classeAvecConseillere } from './ChoixEtablissement';
import ChoixBesoins from './ChoixBesoins';
import ChoixAvatar from './ChoixAvatar';
import { useBesoinsParticuliers } from '../lib/storage/modeTest';
import {
  creerEnfantPourParent, definirEtablissementEnfantAdmin, getProfilEleveAdmin, modifierProfilEleveAdmin,
} from '../lib/api/adminApi';
import {
  grouperClasses, specialitesDeLaClasse, specialitesAEnvoyer, filiereDeLaClasse, filiereAEnvoyer,
  languesDeLaClasse, languesAEnvoyer, basculerLangue, serieAPreciser,
} from '../lib/niveauxScolaires';

const SEXES = [
  { valeur: '1', libelle: 'Une fille' },
  { valeur: '2', libelle: 'Un garçon' },
];

/**
 * Ce que dit le refus : le message du serveur, ou ceux de la validation
 * (`errors`, un tableau par champ), ou à défaut une phrase générale.
 */
function messageDErreur(ex) {
  const corps = ex?.response?.data;
  if (corps?.message) return corps.message;
  const champs = corps?.errors ? Object.values(corps.errors).flat().filter(Boolean) : [];
  if (champs.length > 0) return champs.join(' ');
  if (!ex?.response) return 'Le serveur ne répond pas. Vérifiez votre connexion et réessayez.';
  return 'Le profil n’a pas pu être enregistré. Réessayez.';
}

const VIDE = {
  prenom: '',
  nom: '',
  age: '',
  sexe: '',
  // L'avatar (16/11/2026), facultatif : '' = celui par defaut.
  avatar: '',
  niveauScolaireId: '',
  academieId: '',
  // L'établissement, pour la conseillère d'orientation (20/10/2026).
  etablissement: null,
  // Les besoins particuliers (20/10/2026) : aucun, écran adapté d'office.
  besoins: { besoins: [], ecranAdapte: true },
  lv2Espagnol: false,
  langues: [],
  specialites: [],
  filiere: { familleMetiers: '', specialitePro: '', specialiteProLibre: '' },
};

/**
 * CRÉER UN ENFANT POUR UN PARENT — Camara, le 16/10/2026 : « un bouton qui va
 * permettre de créer un enfant pour le parent sélectionné ; on a la popup de
 * création de l'enfant, rattaché au parent ».
 *
 * La fenêtre de « Modifier » de l'espace parent (`FenetreEditionEnfant`), avec
 * les champs de « Ajouter un enfant » : on retrouve le même formulaire des
 * deux côtés. Le nom de famille du parent est proposé d'office.
 *
 * SANS LES BESOINS PARTICULIERS, VOLONTAIREMENT : la case cochée par le parent
 * vaut son accord (donnée de santé) — l'administration ne peut pas le donner à
 * sa place. Le parent les coche ensuite dans son espace.
 *
 * Le serveur vérifie le droit « Création d'enfant » ; ni la colonne « Peut
 * ajouter » du parent ni sa formule n'arrêtent qui l'a. Un refus s'affiche au pied.
 */
/**
 * LE PROFIL D'UN ENFANT, TEL QUE LE PARENT LE REMPLIT (05/12/2026) : la même forme que `LigneEnfant` (MonProfil).
 */
export const champsDuProfil = (eleve) => ({
  prenom: eleve.prenom ?? '',
  nom: eleve.nom ?? '',
  age: eleve.age ?? '',
  sexe: eleve.sexe ? String(eleve.sexe) : '',
  avatar: eleve.avatar ?? '',
  niveauScolaireId: eleve.niveauScolaireId ? String(eleve.niveauScolaireId) : '',
  academieId: eleve.academieId ?? '',
  etablissement: eleve.etablissementUai
    ? { uai: eleve.etablissementUai, nom: eleve.etablissementLibelle, commune: eleve.etablissementCommune }
    : null,
  besoins: { besoins: eleve.besoinsParticuliers ?? [], ecranAdapte: eleve.ecranAdapte !== false },
  lv2Espagnol: Boolean(eleve.lv2Espagnol),
  langues: eleve.langues ?? [],
  specialites: eleve.specialites ?? [],
  filiere: {
    familleMetiers: eleve.familleMetiers ?? '',
    specialitePro: eleve.specialitePro ?? '',
    specialiteProLibre: eleve.specialiteProLibre ?? '',
  },
});

/**
 * MODIFIER UN ENFANT DEPUIS L'ADMINISTRATION — Camara, le 05/12/2026 : « je voudrais que la modification d'un enfant
 * dans l'admin soit comme dans la vue parent, pour que je puisse tout modifier ». Avec `eleveId`, la fenêtre relit le
 * profil complet (`/admin/eleves/{id}/profil`) et l'enregistre par les mêmes règles que le parent ; l'établissement
 * part ensuite par sa route, seulement s'il a changé.
 */
export default function CreationEnfantAdmin({ parent, eleveId = null, onFermer, onCree, onModifie }) {
  const { niveaux, academies } = useSelector((state) => state.referentiel);
  const edition = eleveId != null;
  const [champs, setChamps] = useState(() => ({ ...VIDE, nom: parent?.nom ?? '' }));
  const [original, setOriginal] = useState(null);
  const [chargement, setChargement] = useState(edition);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState(null);

  useEffect(() => {
    if (!edition) return undefined;
    let vivant = true;
    setChargement(true);
    getProfilEleveAdmin(eleveId)
      .then(({ data }) => {
        if (!vivant) return;
        setOriginal(data);
        setChamps(champsDuProfil(data));
      })
      .catch((ex) => vivant && setErreur(messageDErreur(ex)))
      .finally(() => vivant && setChargement(false));
    return () => { vivant = false; };
  }, [edition, eleveId]);

  const set = (nom) => (e) => setChamps((p) => ({ ...p, [nom]: e.target.value }));

  const niveauChoisi = niveaux.find((n) => String(n.id) === String(champs.niveauScolaireId));
  const choisirAvatar = useCallback((avatar) => setChamps((p) => ({ ...p, avatar })), []);
  const lv2Possible = Boolean(niveauChoisi?.lv2Possible);
  const specialitesClasse = specialitesDeLaClasse(niveaux, champs.niveauScolaireId);
  const languesClasse = languesDeLaClasse(niveaux, champs.niveauScolaireId);
  const filiereClasse = filiereDeLaClasse(niveaux, champs.niveauScolaireId);
  const aPreciser = serieAPreciser(niveaux, champs.niveauScolaireId);
  // À PARTIR DE LA 3e, comme la conseillère (Camara, le 20/10/2026 : « quand je
  // crée un enfant via l'administration, le bloc de l'établissement n'apparaît
  // pas »). EN DEUX TEMPS, comme côté parent : le profil d'abord, pour obtenir
  // l'identifiant, puis l'établissement par la route d'administration.
  const avecEtablissement = classeAvecConseillere(niveaux, champs.niveauScolaireId);

  // LES BESOINS PARTICULIERS, AUSSI DEPUIS L'ADMINISTRATION — Camara, le
  // 20/10/2026 : « il manque le bloc pour savoir si l'enfant a des
  // particularités ». Même panneau que le parent, quand le module est allumé.
  // Cocher vaut accord sur des données sensibles : l'écran rappelle que c'est
  // au nom du parent, avec ce qu'il a dit.
  const besoinsActifs = useBesoinsParticuliers();

  const nomParent = parent
    ? [parent.prenom, parent.nom].filter(Boolean).join(' ') || parent.mail
    : '';

  const charge = () => ({
    prenom: champs.prenom.trim(),
    nom: champs.nom.trim(),
    age: Number(champs.age),
    sexe: Number(champs.sexe),
    // En modification, toujours envoyé : '' ramène à l'avatar par défaut (comme côté parent).
    avatar: edition ? (champs.avatar ?? '') : (champs.avatar || null),
    niveauScolaireId: Number(champs.niveauScolaireId),
    academieId: champs.academieId ? Number(champs.academieId) : null,
    lv2Espagnol: lv2Possible && champs.lv2Espagnol,
    specialites: specialitesAEnvoyer(champs.specialites, specialitesClasse),
    langues: languesAEnvoyer(champs.langues, languesClasse),
    ...filiereAEnvoyer(champs.filiere, filiereClasse),
    ...(besoinsActifs ? {
      besoinsParticuliers: champs.besoins.besoins,
      ecranAdapte: champs.besoins.ecranAdapte,
    } : {}),
  });

  const enregistrerModification = async () => {
    const { data } = await modifierProfilEleveAdmin(eleveId, { id: eleveId, ...charge() });

    // L'ÉTABLISSEMENT, PAR SA ROUTE, SEULEMENT S'IL A CHANGÉ (comme côté parent). Un échec ne défait pas le reste.
    const nouveau = avecEtablissement ? (champs.etablissement?.uai ?? null) : null;
    const ancien = original?.etablissementUai ?? null;
    if (avecEtablissement && nouveau !== ancien) {
      try {
        await definirEtablissementEnfantAdmin(eleveId, nouveau);
      } catch (ex) {
        setErreur(`Profil enregistré, mais pas le collège ou le lycée : ${messageDErreur(ex)}`);
        setEnvoi(false);
        onModifie?.(data);
        return;
      }
    }

    onModifie?.(data);
    onFermer();
  };

  const soumettre = async (e) => {
    e.preventDefault();
    setEnvoi(true);
    setErreur(null);
    if (edition) {
      try {
        await enregistrerModification();
      } catch (ex) {
        setErreur(messageDErreur(ex));
        setEnvoi(false);
      }
      return;
    }
    try {
      const { data } = await creerEnfantPourParent(parent.id, {
        prenom: champs.prenom.trim(),
        nom: champs.nom.trim(),
        age: Number(champs.age),
        sexe: Number(champs.sexe),
        avatar: champs.avatar || null,
        niveauScolaireId: Number(champs.niveauScolaireId),
        academieId: champs.academieId ? Number(champs.academieId) : null,
        lv2Espagnol: lv2Possible && champs.lv2Espagnol,
        specialites: specialitesAEnvoyer(champs.specialites, specialitesClasse),
        langues: languesAEnvoyer(champs.langues, languesClasse),
        ...filiereAEnvoyer(champs.filiere, filiereClasse),
        // Envoyés seulement si le module est allumé : sinon rien n'est changé.
        ...(besoinsActifs ? {
          besoinsParticuliers: champs.besoins.besoins,
          ecranAdapte: champs.besoins.ecranAdapte,
        } : {}),
      });

      // SECOND TEMPS : l'établissement, avec l'identifiant reçu. Un échec ici
      // (annuaire injoignable) ne défait pas la création : l'enfant existe,
      // l'établissement se posera dans sa fiche.
      const uai = avecEtablissement ? champs.etablissement?.uai : null;
      if (uai && data?.eleve?.id) {
        try {
          await definirEtablissementEnfantAdmin(data.eleve.id, uai);
        } catch {
          /* l'enfant est créé ; l'établissement reste à poser */
        }
      }

      onCree?.(data);
      onFermer();
    } catch (ex) {
      setErreur(messageDErreur(ex));
      setEnvoi(false);
    }
  };

  const prenomOriginal = original?.prenom ?? '';

  return (
    <FenetreEditionEnfant
      titre={edition ? `Modifier le profil de ${prenomOriginal || '…'}` : 'Créer un enfant'}
      sousTitre={edition
        ? (original ? `${original.niveauLibelle ?? ''} · ${original.age} ans` : 'Chargement…')
        : `Rattaché à ${nomParent}`}
      initiale={edition ? (prenomOriginal.charAt(0).toUpperCase() || '…') : '+'}
      onFermer={onFermer}
      onSoumettre={soumettre}
      saving={envoi || chargement}
      libelleBouton={edition ? 'Enregistrer' : 'Créer le profil'}
      libelleEnCours={chargement ? 'Chargement…' : edition ? 'Enregistrement…' : 'Création…'}
      erreur={erreur}
    >
      {edition && chargement ? <p className="champ__aide">Chargement du profil…</p> : (
      <>

      <Section couleur="identite" titre="Identité" aide="Ce que le professeur saura de lui pour s'adresser à lui.">
        <div className="duo">
          <div className="champ">
            <label htmlFor="ce-prenom">Prénom</label>
            <input
              id="ce-prenom"
              value={champs.prenom}
              onChange={set('prenom')}
              required
              minLength={2}
              maxLength={100}
              // eslint-disable-next-line jsx-a11y/no-autofocus
              autoFocus
            />
          </div>

          <div className="champ">
            <label htmlFor="ce-nom">Nom</label>
            <input id="ce-nom" value={champs.nom} onChange={set('nom')} required minLength={2} maxLength={100} />
          </div>
        </div>

        <div className="duo">
          <div className="champ">
            <label htmlFor="ce-age">Âge</label>
            <input id="ce-age" type="number" min={5} max={25} value={champs.age} onChange={set('age')} required />
          </div>

          <fieldset className="champ champ--choix">
            <legend>Fille ou garçon</legend>
            <div className="choix">
              {SEXES.map((option) => (
                <label
                  key={option.valeur}
                  className={`choix__option ${champs.sexe === option.valeur ? 'choix__option--actif' : ''}`}
                >
                  <input
                    type="radio"
                    name="ce-sexe"
                    value={option.valeur}
                    checked={champs.sexe === option.valeur}
                    onChange={set('sexe')}
                    required
                  />
                  {option.libelle}
                </label>
              ))}
            </div>
            <span className="champ__aide">Détermine les accords du professeur quand il lui parle.</span>
          </fieldset>
        </div>
      </Section>

      <Section couleur="scolarite" titre="Scolarité" aide="Sa classe décide de ses matières et de son programme.">
        <div className="champ">
          <label htmlFor="ce-niveau">Classe</label>
          <select id="ce-niveau" value={champs.niveauScolaireId} onChange={set('niveauScolaireId')} required>
            <option value="">Choisir une classe…</option>
            {/* En modification, la classe actuelle reste visible même si elle ne se choisit plus (comme côté parent). */}
            {grouperClasses(niveaux, original?.niveauScolaireId).map(([cycle, duCycle]) => (
              <optgroup key={cycle} label={cycle}>
                {duCycle.map((niveau) => (
                  <option key={niveau.id} value={niveau.id}>{niveau.libelle}</option>
                ))}
              </optgroup>
            ))}
          </select>
          {aPreciser && (
            <span className="champ__aide champ__aide--alerte" role="alert">
              Précisez la série : sans elle, ses spécialités n’apparaissent pas.
            </span>
          )}
        </div>

        {/* SON AVATAR, comme côté parent (16/11/2026) — facultatif, invisible tant qu'il n'y a pas d'avatars. */}
        <ChoixAvatar
          classe={niveauChoisi?.code}
          sexe={champs.sexe}
          valeur={champs.avatar}
          onChange={choisirAvatar}
          prenom={champs.prenom.trim() || null}
        />

        <div className="enfant-ligne__options">
          {lv2Possible && (
            <label className="case">
              <input
                type="checkbox"
                checked={champs.lv2Espagnol}
                onChange={(e) => setChamps((p) => ({ ...p, lv2Espagnol: e.target.checked }))}
              />
              Espagnol en LVB
            </label>
          )}

          {languesClasse.map((langue) => (
            <label className="case" key={langue.code}>
              <input
                type="checkbox"
                checked={champs.langues.includes(langue.code)}
                onChange={() => setChamps((p) => ({ ...p, langues: basculerLangue(p.langues, langue.code) }))}
              />
              {langue.libelle} en LVB
            </label>
          ))}

          <ChoixSpecialites
            id="ce-specialites"
            nombre={specialitesClasse.nombre}
            possibles={specialitesClasse.possibles}
            valeur={champs.specialites}
            onChange={(specialites) => setChamps((p) => ({ ...p, specialites }))}
          />

          <ChoixFilierePro
            id="ce-filiere"
            filiere={filiereClasse}
            valeur={champs.filiere}
            onChange={(filiere) => setChamps((p) => ({ ...p, filiere }))}
          />
        </div>
      </Section>

      <Section
        couleur="lieu"
        titre="Où il étudie"
        aide={avecEtablissement
          ? 'Son académie fixe ses vacances ; son établissement aide la conseillère d’orientation. Facultatifs.'
          : 'Son académie fixe ses vacances. Facultative.'}
      >
        <ChoixAcademie
          id="ce-academie"
          valeur={champs.academieId}
          onChange={(academieId) => setChamps((p) => ({ ...p, academieId }))}
          academies={academies}
        />

        {avecEtablissement && (
          <ChoixEtablissement
            id="ce-etablissement"
            valeur={champs.etablissement}
            onChange={(etablissement) => setChamps((p) => ({ ...p, etablissement }))}
          />
        )}
      </Section>

      {/* Les besoins particuliers ont leur panneau, titré et repliable. */}
      {besoinsActifs && (
        <div className="edition-enfant__besoins">
          <p className="champ__aide champ__aide--alerte creation-enfant__accord">
            À cocher seulement d’après ce que le parent vous a dit : c’est lui qui
            donne son accord pour ces informations.
          </p>
          <ChoixBesoins
            valeur={champs.besoins}
            onChange={(besoins) => setChamps((p) => ({ ...p, besoins }))}
          />
        </div>
      )}
      </>
      )}
    </FenetreEditionEnfant>
  );
}
