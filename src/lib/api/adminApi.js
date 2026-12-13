import httpClient from './httpClient';
import { supprimerIdentiteDe } from './profilApi';

export const getResume = () => httpClient.get('/admin/resume');

export const getSerieRequetes = (granularite, eleveId) =>
  httpClient.get('/admin/stats/requetes', { params: { granularite, eleveId: eleveId || undefined } });

/**
 * L'état du parc d'abonnements, par période.
 *
 * Le filtre élève est transmis comme pour les requêtes : le serveur le traduit
 * en filtre sur la FAMILLE de cet enfant, un contrat n'appartenant pas à un
 * élève mais à un parent.
 */
export const getSerieAbonnements = (granularite, eleveId) =>
  httpClient.get('/admin/stats/abonnements', {
    params: { granularite, eleveId: eleveId || undefined },
  });

/**
 * La fréquentation du site public, sur une fenêtre précise.
 *
 * LES DEUX BORNES SONT OBLIGATOIRES ICI, contrairement aux autres séries qui
 * se contentent d'une granularité. C'est ce qui permet de naviguer d'un jour à
 * l'autre, d'un mois à l'autre : la fenêtre est CHOISIE, pas déduite d'un
 * nombre de périodes en arrière.
 *
 * Rend { points, visiteurs } — et le second n'est pas la somme du premier :
 * quelqu'un venu lundi et jeudi compte une fois sur la semaine et deux fois
 * dans le détail par jour.
 */
export const getSerieVisites = (granularite, debut, fin) =>
  httpClient.get('/admin/stats/visites', { params: { granularite, debut, fin } });

/**
 * Le tunnel : combien sont venus, combien ont essayé, combien ont payé.
 *
 * LA CONVERSION N'EST PAS BORNÉE PAR LA FENÊTRE, et c'est voulu : un essai
 * lancé lundi peut se transformer en abonnement des semaines plus tard. Le
 * chiffre d'une période récente continue donc de monter — c'est la nature d'un
 * tunnel, pas un défaut de mesure.
 */
export const getTunnel = (granularite, debut, fin) =>
  httpClient.get('/admin/stats/tunnel', { params: { granularite, debut, fin } });

/** Les abonnements sur la MÊME fenêtre, pour l'onglet Fréquentation. */
export const getAbonnementsFenetre = (granularite, debut, fin) =>
  httpClient.get('/admin/stats/abonnements', { params: { granularite, debut, fin } });

/** Les parents derrière les barres « Entrées et sorties » (12/11/2026) : même fenêtre, mêmes règles. */
export const getMouvementsAbonnements = (granularite, debut, fin) =>
  httpClient.get('/admin/stats/abonnements/mouvements', { params: { granularite, debut, fin } });

export const getSerieParents = (granularite) =>
  httpClient.get('/admin/stats/parents', { params: { granularite } });

export const getSerieEleves = (granularite) =>
  httpClient.get('/admin/stats/eleves', { params: { granularite } });

/**
 * Le tableau des familles, sur une fenêtre de temps.
 *
 * La MÊME fenêtre que `getCout` : le bandeau annonce un total, les lignes en
 * dessous le détaillent. Deux fenêtres différentes donneraient un tableau dont
 * la somme ne tombe pas sur son propre titre.
 */
export const getParents = (recherche, periode = 'mois', decalage = 0) =>
  httpClient.get('/admin/parents', {
    params: { recherche: recherche || undefined, periode, decalage },
  });

/**
 * La répartition du fichier clients, à cet instant.
 *
 * SANS FENÊTRE, contrairement à `getParents` juste au-dessus. « Trois
 * familles en Solo mensuel » est un état, pas un événement daté : le
 * rapporter à une semaine ne voudrait rien dire.
 */
export const getRepartitionParents = () => httpClient.get('/admin/parents/repartition');

export const getEleves = (parentId, recherche) =>
  httpClient.get('/admin/eleves', {
    params: { parentId: parentId || undefined, recherche: recherche || undefined },
  });

export const getFicheEleve = (id) => httpClient.get(`/admin/eleves/${id}/fiche`);

/**
 * Le calendrier d'un élève, côté administration — même forme que
 * `elevesApi.getCalendrier(eleveId, annee, mois)`, pour alimenter le même
 * composant (`CalendrierContenu`) sans qu'il ait à savoir laquelle des deux
 * routes l'a appelé.
 */
export const getCalendrierEleve = (eleveId, annee, mois) =>
  httpClient.get(`/admin/eleves/${eleveId}/calendrier`, { params: { annee, mois } });

/**
 * Les tranches d'historique, côté administration.
 *
 * Mêmes tranches que côté parent, autres routes : la fiche est le même écran
 * des deux côtés, et sans ces deux appels son « voir plus » n'aurait rien à
 * demander depuis l'administration.
 */
export const getHistoriqueEvaluations = (eleveId, curseur, taille, tri) =>
  httpClient.get(`/admin/eleves/${eleveId}/evaluations/historique`, {
    params: { curseur, taille, ...tri },
  });

export const getHistoriqueRapports = (eleveId, curseur, taille, tri) =>
  httpClient.get(`/admin/eleves/${eleveId}/rapports/historique`, {
    params: { curseur, taille, ...tri },
  });

/**
 * Bilan rendu en HTML, sans envoi. Récupéré en blob : la route exige un jeton
 * porteur, qu'un simple lien dans un onglet ne pourrait pas transmettre.
 */
/**
 * Envoie le bilan hebdomadaire d'UN élève, tout de suite.
 *
 * Pour le parent qui n'a rien reçu — courriel tombé dans les indésirables,
 * adresse changée, panne du serveur d'envoi un lundi matin. Sans ce bouton, il
 * fallait attendre la semaine suivante, et le bilan manquant l'était pour
 * toujours.
 *
 * TOUJOURS AVEC UN ÉLÈVE. Sans `eleveId`, la route envoie à TOUS les parents :
 * c'est le déclenchement de masse du lundi. Un clic malheureux depuis une fiche
 * écrirait à toute la base, et un courriel parti ne se rattrape pas.
 */
export const envoyerBilan = (eleveId, finSemaine) =>
  httpClient.post('/admin/bilans/envoyer', null, {
    params: { eleveId, finSemaine: finSemaine || undefined },
  });

export const getApercuBilan = (eleveId) =>
  httpClient.get('/admin/bilans/apercu', {
    params: { eleveId },
    responseType: 'blob',
  });

/**
 * Pousse le catalogue de la base vers Stripe : un produit et deux tarifs par
 * formule, un tarif par recharge.
 *
 * À REJOUER À CHAQUE FOIS QUE LES PRIX CHANGENT, et une première fois au
 * passage en production : les identifiants de tarifs d'un compte de test
 * n'existent pas dans le compte réel. L'opération est idempotente — elle
 * réutilise un tarif déjà au bon montant et n'en crée un que s'il manque.
 */
export const synchroniserCatalogueStripe = () =>
  httpClient.post('/reglages/stripe/catalogue');

/**
 * Ce que le produit a coûté sur la période courante.
 * @param periode 'jour' | 'semaine' | 'mois' | 'annee'
 */
export const getCout = (periode, decalage = 0) =>
  httpClient.get('/admin/cout', { params: { periode, decalage } });

/**
 * Ce que le produit a rapporté sur la même fenêtre que getCout. Au mois et
 * à l'année seulement : au jour et à la semaine, disponible vaut false.
 */
export const getRevenu = (periode, decalage = 0) =>
  httpClient.get('/admin/revenu', { params: { periode, decalage } });

/**
 * L'historique du pot d'heures supplémentaires d'un compte : achats payés et
 * ajustements manuels, chacun daté et motivé.
 *
 * C'est ce qu'on ouvre quand un parent conteste. Sans lui, le motif saisi à
 * l'ajustement n'était lisible qu'en SQL.
 */
export const getHistoriqueHeures = (id) =>
  httpClient.get(`/admin/parents/${id}/heures`);

/**
 * Ajoute ou retire des heures à la main sur le compte d'un parent.
 *
 * Trois usages qu'aucun automatisme ne couvre : dédommager après un incident,
 * corriger une erreur, et solder un remboursement PARTIEL — que le webhook
 * laisse volontairement de côté, un montant partiel ne disant pas combien
 * d'heures retirer.
 *
 * `minutes` est négatif pour retirer. Le motif est obligatoire côté serveur.
 *
 * `prevenirLeParent` déclenche un courriel dont le MOTIF est le corps : un
 * solde qui bouge sans explication ne se lit pas comme une régularisation mais
 * comme une panne. On le laisse à faux pour les corrections internes, celles
 * que le parent n'a jamais vues.
 */
/**
 * OFFRIR UN ABONNEMENT (13/11/2026) : `{ codeOffre, mois (null : sans fin), motif, prevenirLeParent }`. Refusé (400)
 * si le parent a un abonnement payant en cours.
 */
export const offrirAbonnement = (id, offre) =>
  httpClient.post(`/admin/parents/${id}/abonnement-offert`, offre);

/** Les adresses en copie d'un parent (13/12/2026) : 0 à 2, la liste complète (une adresse absente est supprimée). */
export const modifierAdressesCopieParent = (id, adresses) =>
  httpClient.put(`/admin/parents/${id}/adresses-copie`, { adresses });

/** Arrête tout de suite l'abonnement offert d'un parent. */
export const arreterAbonnementOffert = (id) =>
  httpClient.delete(`/admin/parents/${id}/abonnement-offert`);

export const ajusterHeures = (id, minutes, motif, prevenirLeParent) =>
  httpClient.post(`/admin/parents/${id}/heures`, { minutes, motif, prevenirLeParent });

/**
 * Les crédits de fiches de révision d'une famille (16/10/2026) : `{ solde,
 * lignes }`, les mouvements du plus récent au plus ancien — achats, crédits
 * offerts, ajustements à la main.
 */
export const getHistoriqueCreditsFiches = (id) =>
  httpClient.get(`/admin/parents/${id}/credits-fiches`);

/**
 * Ajoute (positif) ou retire (négatif) des crédits de fiches, avec un motif.
 * Le parent est prévenu par courriel dans les deux sens quand la case est
 * cochée (Camara, le 16/10/2026).
 */
export const ajusterCreditsFiches = (id, credits, motif, prevenirLeParent) =>
  httpClient.post(`/admin/parents/${id}/credits-fiches`, { credits, motif, prevenirLeParent });

export const modifierParent = (id, data) => httpClient.put(`/admin/parents/${id}`, data);

/**
 * Accorde ou retire le droit d'administrer à un compte parent.
 *
 * Réservée au super-administrateur — l'API le revérifie. Le changement ne prend
 * effet qu'à la PROCHAINE CONNEXION du parent : le rôle voyage dans son jeton,
 * qui est signé et ne se réécrit pas à distance.
 */
export const definirAdministrateur = (id, actif) =>
  httpClient.put(`/admin/parents/${id}/administrateur`, { actif });

/**
 * Les sections du tableau de bord ouvertes à un administrateur, ET la liste
 * complète de celles qui existent.
 *
 * LES DEUX DANS LE MÊME APPEL, et c'est voulu : l'écran n'a pas à tenir sa
 * propre copie de la liste des sections. Une section ajoutée au produit
 * apparaît dans la fenêtre des droits sans quʼon y touche, décochée pour tout
 * le monde.
 *
 * Réservé au super-administrateur.
 */
export const getOngletsAdmin = (id) => httpClient.get(`/admin/parents/${id}/onglets`);

/** Remplace les sections ouvertes à un administrateur. Super-administrateur seul. */
export const definirOngletsAdmin = (id, onglets) =>
  httpClient.put(`/admin/parents/${id}/onglets`, { onglets });

/**
 * Les sections que LA PERSONNE CONNECTÉE a le droit de voir.
 *
 * POURQUOI UN APPEL ET NON UN CLAIM DU JETON. Un claim se fige à la connexion :
 * le super-administrateur cocherait une section, et l'intéressé ne la verrait
 * qu'après s'être déconnecté et reconnecté — sans savoir pourquoi.
 */
export const getMesOnglets = () => httpClient.get('/admin/mes-onglets');

/**
 * Autorise ou interdit à un parent d'enregistrer un enfant de plus.
 *
 * ACCESSIBLE À TOUT ADMINISTRATEUR, contrairement au droit d'administration
 * juste au-dessus qui est réservé au super-administrateur : celui-ci donne les
 * clés du site, celui-là règle un compte client.
 */
export const definirAjoutEnfant = (id, autorise) =>
  httpClient.put(`/admin/parents/${id}/ajout-enfant`, { autorise });

/** L'espace parent et ses fiches de révision (16/10/2026), pour ce parent. */
export const definirFichesParent = (id, autorise) =>
  httpClient.put(`/admin/parents/${id}/fiches-parent`, { autorise });

/**
 * La fiche d'un parent dont l'identité vient d'être créée — voir
 * `creerIdentite` dans profilApi.js, qui rend l'`identityUserId` attendu ici.
 */
export const creerParent = (data) => httpClient.post('/admin/parents', data);

export const modifierEleve = (id, data) => httpClient.put(`/admin/eleves/${id}`, data);

/**
 * Les périodes de vacances scolaires, toutes zones et années — pour
 * l'onglet « Périodes scolaires ». Tenues à jour chaque jour par un worker
 * côté serveur ; ces routes servent à corriger une date à la main.
 */
export const getPeriodesVacances = () => httpClient.get('/admin/periodes-vacances');

export const creerPeriodeVacances = (data) => httpClient.post('/admin/periodes-vacances', data);

export const modifierPeriodeVacances = (id, data) =>
  httpClient.put(`/admin/periodes-vacances/${id}`, data);

export const supprimerPeriodeVacances = (id) =>
  httpClient.delete(`/admin/periodes-vacances/${id}`);

/**
 * Les échéances de révision du référentiel — pour l'onglet « Programme
 * scolaire ». Tenues à jour par `EcheanceReferentielWorker`, qui relève
 * seul la page officielle de chaque échéance et compare son empreinte à la
 * précédente ; ces routes servent à consulter ce qu'il a constaté, et à
 * marquer une échéance traitée une fois le référentiel revérifié à la main.
 */
export const getEcheancesReferentiel = () => httpClient.get('/admin/echeances-referentiel');

/**
 * Le programme scolaire entier, classe par classe : chaque matière avec ses
 * notions (à jour, ajoutée, modifiée, retirée — et quand) et les échéances
 * officielles rangées dessous. C'est ce que lit l'onglet « Programme
 * scolaire » ; `getEcheancesReferentiel` reste pour la liste plate.
 */
export const getProgrammeScolaire = () => httpClient.get('/admin/programme-scolaire');

/**
 * La vérification des cartes d'examen : pour chaque carte, les notions
 * retenues par matière, et tout ce qui la viderait en silence (faute de frappe
 * dans une partie retenue ou exclue, matière fermée…).
 */
export const getVerificationExamens = () => httpClient.get('/admin/examens/verification');

export const traiterEcheanceReferentiel = (id) =>
  httpClient.post(`/admin/echeances-referentiel/${id}/traiter`);

/**
 * Les signalements déposés depuis le bouton « Signaler » — pour l'onglet
 * « Signalements ».
 */
export const getSignalements = () => httpClient.get('/admin/signalements');

/**
 * LES SIGNALEMENTS DES ADMINISTRATEURS (05/11/2026) : le bouton à côté du bouclier les crée, reliés ou non à un
 * bloc d'un jeu de test ; l'onglet « Signalements Admin » les liste.
 */
export const getSignalementsAdmin = () => httpClient.get('/admin/signalements-admin');

export const creerSignalementAdmin = ({ categorie, description, competence, jeuId, testId }) =>
  httpClient.post('/admin/signalements-admin', {
    categorie, description, competence: competence || null, jeuId: jeuId || null, testId: testId || null,
  });

/**
 * RATTACHER APRÈS COUP (Min's, 22/11/2026) : un signalement admin créé sans jeu de test se relie à un bloc, comme à la
 * création. `competence` vide = celle déjà écrite dans le signalement. Voir `SignalementsAdminController.Rattacher`.
 */
export const rattacherSignalementAuJeu = (id, { jeuId, testId, competence }) =>
  httpClient.put(`/admin/signalements-admin/${id}/jeu`, { jeuId, testId, competence: competence || null });

export const creerSignalement = (data) => httpClient.post('/admin/signalements', data);

export const modifierSignalement = (id, data) =>
  httpClient.put(`/admin/signalements/${id}`, data);

export const supprimerSignalement = (id) =>
  httpClient.delete(`/admin/signalements/${id}`);

/** Les captures d'écran et documents d'un signalement. Les fichiers viennent en blob : la route exige le jeton. */
export const getPiecesSignalement = (id) =>
  httpClient.get(`/admin/signalements/${id}/pieces`);

export const getFichierPieceSignalement = (id, pieceId) =>
  httpClient.get(`/admin/signalements/${id}/pieces/${pieceId}/fichier`, { responseType: 'blob' });

export const ajouterPieceSignalement = (id, fichier) => {
  const corps = new FormData();
  corps.append('fichier', fichier);
  return httpClient.post(`/admin/signalements/${id}/pieces`, corps);
};

export const supprimerPieceSignalement = (id, pieceId) =>
  httpClient.delete(`/admin/signalements/${id}/pieces/${pieceId}`);

/** Les notes de l'administration sous un signalement : le parent ne les voit pas. */
export const getCommentairesSignalement = (id) =>
  httpClient.get(`/admin/signalements/${id}/commentaires`);

export const ajouterCommentaireSignalement = (id, texte) =>
  httpClient.post(`/admin/signalements/${id}/commentaires`, { texte });

export const modifierCommentaireSignalement = (id, commentaireId, texte) =>
  httpClient.put(`/admin/signalements/${id}/commentaires/${commentaireId}`, { texte });

export const supprimerCommentaireSignalement = (id, commentaireId) =>
  httpClient.delete(`/admin/signalements/${id}/commentaires/${commentaireId}`);

/**
 * Supprimer un parent, DES DEUX CÔTÉS.
 *
 * Un compte vit dans deux bases : les données de la famille dans l'API métier,
 * les identifiants dans le serveur d'identité. Cet appel n'en faisait que la
 * première moitié, et l'identité survivait — avec deux conséquences, dont la
 * seconde est la grave :
 *
 *   1. Une réinscription avec la même adresse était refusée. C'est le symptôme
 *      qu'on remarque.
 *   2. Le parent « supprimé » pouvait SE RECONNECTER, et l'API lui recréait un
 *      compte vierge à la volée. La suppression effaçait les données, pas
 *      l'accès.
 *
 * L'ORDRE EST LE MÊME QUE POUR UNE SUPPRESSION PAR LE PARENT LUI-MÊME : les
 * données d'abord, l'identité ensuite. Si le second appel échoue, il reste une
 * identité sans données — le compte se reconnecte sur du vide, et on recommence.
 * Dans l'autre sens, on aurait effacé la seule clé d'accès à des données
 * d'enfants que plus personne ne pourrait ni consulter ni réclamer.
 *
 * LE `sub` ET NON L'ADRESSE — changé le 23/09/2026. L'adresse semblait être le
 * seul lien entre les deux bases ; elle était surtout le seul qui pouvait
 * devenir faux. Sur un compte dont les deux bases avaient divergé, l'identité
 * ne se trouvait pas sous cette adresse : les données partaient, l'accès
 * restait, et le parent « supprimé » se reconnectait sur un compte vierge que
 * l'API lui recréait. Le `sub` vient du tableau d'administration, qui le reçoit
 * désormais de l'API métier.
 *
 * Sans `sub` on ne supprime que les données, comme avant : mieux vaut une
 * suppression incomplète qu'un écran d'erreur sur une opération à moitié faite.
 */
export const supprimerParent = async (id, sub) => {
  await httpClient.delete(`/admin/parents/${id}`);
  if (sub) await supprimerIdentiteDe(sub);
};

export const supprimerEleve = (id) => httpClient.delete(`/admin/eleves/${id}`);

// ------------------------------------------------------------ bannissement
//
// LA LISTE PORTE DES ADRESSES, PAS DES COMPTES : elle survit à la
// suppression, et c'est précisément à ce moment-là qu'elle sert. Le refus,
// lui, est appliqué par le SERVEUR D'IDENTITÉ, qui lit cette même table —
// ces routes ne font qu'administrer.

export const getBannis = () => httpClient.get('/admin/bannis');

/** Bannit un parent depuis sa fiche. Son compte n'est PAS supprimé. */
export const bannirParent = (id, motif) =>
  httpClient.post(`/admin/parents/${id}/bannir`, { motif });

/** Le seul chemin quand le compte n'existe plus, ou n'a jamais existé. */
export const ajouterBanni = (mail, motif) =>
  httpClient.post('/admin/bannis', { mail, motif });

/**
 * Lève un bannissement.
 *
 * L'adresse passe en paramètre d'URL et non dans un corps : `DELETE` avec
 * un corps est mal pris en charge par une partie des relais et des
 * navigateurs. `URLSearchParams` encode le `@` et les points.
 */
export const leverBanni = (mail) =>
  httpClient.delete(`/admin/bannis?${new URLSearchParams({ mail })}`);

/**
 * Les interrupteurs du produit, vus par l'administration.
 * La lecture publique passe par `getReglagesPublics` — elle n'exige pas de
 * compte, la barre de navigation en a besoin avant toute connexion.
 */
export const getReglages = () => httpClient.get('/reglages');

export const definirReglage = (cle, actif) =>
  httpClient.put(`/reglages/${cle}`, { actif });

/**
 * Montre ou cache une langue (`ESPAGNOL`, `ALLEMAND`…) — Camara, le 04/10/2026.
 * Éteinte, elle ne figure plus nulle part : ni la grille, ni le professeur sur
 * la page d'accueil, ni la case des options de l'élève. Route à part de
 * `definirReglage` : la liste des langues vit côté serveur, pas dans les clés
 * connues des modes.
 */
export const definirLangue = (code, actif) =>
  httpClient.put(`/reglages/langues/${code}`, { actif });

/** Montre ou cache la conseillère d'orientation (11/10/2026). */
export const definirConseillere = (actif) =>
  httpClient.put('/reglages/conseillere', { actif });

/** Allume ou éteint les besoins particuliers (dyslexie, dyscalculie, TDAH) — 11/10/2026. */
export const definirBesoinsParticuliers = (actif) =>
  httpClient.put('/reglages/besoins-particuliers', { actif });

/** Allume ou éteint l'envoi de l'essai et de l'abonnement à Meta (API Conversions) — 01/12/2026. */
export const definirConversionsMeta = (actif) =>
  httpClient.put('/reglages/conversions-meta', { actif });

/** Allume ou éteint le bouton « Choisir mon chapitre » des cours classiques — 30/11/2026. */
export const definirChoixChapitre = (actif) =>
  httpClient.put('/reglages/choix-chapitre', { actif });

/** Allume ou éteint les fiches de révision que l'élève tire de son cours — 14/10/2026. */
export const definirFichesRevision = (actif) =>
  httpClient.put('/reglages/fiches-revision', { actif });

/** Les podcasts de l'élève (15/11/2026) : la carte de la grille, les routes et la tâche de fond. */
export const definirPodcasts = (actif) =>
  httpClient.put('/reglages/podcasts', { actif });

/** Le bouton « Télécharger en MP3 » des podcasts (15/11/2026). */
export const definirPodcastsTelechargement = (actif) =>
  httpClient.put('/reglages/podcasts-telechargement', { actif });

/** L'état de l'import de l'offre des lycées : en cours, nombre de lycées, derniers passages. */
export const getImportOrientation = () => httpClient.get('/orientation/import');

/** Lance l'import maintenant ; `forcer` retélécharge même si les sources n'ont pas bougé. */
export const lancerImportOrientation = (forcer = false) =>
  httpClient.post('/orientation/import', null, { params: { forcer } });

/**
 * Le nombre de places de la salle d'attente.
 *
 * PAS `definirReglage` : celui-ci n'écrit que des booléens, et il s'agit ici
 * d'un nombre. Route séparée aussi côté serveur, sous `affluence/`, pour que
 * le plafond vive avec la mécanique qu'il commande plutôt qu'avec les
 * interrupteurs.
 *
 * L'ÉTAT DE LA SALLE se lit par `getEtatAffluence` : combien sont entrés,
 * combien attendent. Lire le plafond ne dit rien de ce qui se passe ;
 * seul le second répond à « est-ce que ça tient ? ».
 */
export const definirPlacesAffluence = (places) =>
  httpClient.put('/affluence/places', { places });

export const getEtatAffluence = () => httpClient.get('/affluence/etat');

/**
 * Le bandeau d'information : son texte et son affichage, en un seul appel.
 *
 * PAS `definirReglage`, parce qu'il n'écrit qu'un booléen. Et les deux
 * ensemble parce que le geste est un : les séparer ouvrirait une fenêtre où
 * l'ancien message serait affiché comme si on venait de le confirmer.
 */
/**
 * La déclinaison de Blue Sky (`soldes-ete`, `soldes-hiver`, `french-days`,
 * `black-friday`), ou `null` pour le Blue Sky classique. En choisir une allume
 * Blue Sky : le serveur s'en charge.
 */
export const definirStyleSaison = (saison) =>
  httpClient.put('/reglages/style-saison', { saison: saison || null });

export const definirBandeau = (message, actif) =>
  httpClient.put('/reglages/bandeau', { message, actif });

/**
 * L'habillage de l'offre de lancement : son texte et son échéance.
 *
 * L'INTERRUPTEUR N'EST PAS ICI — il passe par `definirReglage`, comme les
 * autres modes. Régler une campagne et la lancer sont deux gestes, faits à
 * des moments différents.
 *
 * `fin` part en ISO 8601 AVEC son fuseau. Envoyer « 2026-09-30T23:59 » nu
 * laisserait le serveur deviner, et il devinerait UTC : la promotion
 * finirait deux heures trop tôt en été, un soir où personne ne regarde.
 */
/**
 * `minutes` ET NON DES HEURES : tout le reste du produit compte en
 * minutes — les forfaits, les consommations, les recharges. La conversion
 * se fait une seule fois, dans le champ de saisie, là où l'administrateur
 * pense en heures.
 */
export const definirOffreLancement = (texte, fin, minutes, formules) =>
  httpClient.put('/reglages/lancement', { texte, fin, minutes, formules });

// --------------------------------------------------------------- planches

/** Les planches DÉJÀ importées, sans leurs octets. */
export const getPlanches = () => httpClient.get('/planches');

/**
 * Importe une planche, ou remplace celle qui portait déjà cette clé.
 *
 * Le nom du fichier choisi sur le disque est ignoré : le serveur le
 * reconstruit à partir de la clé. « appareil_respiratoire_v2.svg » devient
 * « svt-respiratoire.svg », et on retrouve toujours une planche à son nom.
 */
export const importerPlanche = ({
  cle, matiereCode, niveau, fichier, auteur, source, licence, maison, variante, differer = false,
}) => {
  const corps = new FormData();
  corps.append('cle', cle);
  corps.append('matiereCode', matiereCode);

  // `muette` dépose la version sans légendes SOUS la planche, sans toucher à
  // celle-ci. Absent, c'est la légendée — le cas de tout ce qui existait
  // avant le 17/09/2026.
  if (variante) corps.append('variante', variante);

  // LE NIVEAU MONTE ENFIN JUSQU'AU SERVEUR. Le catalogue le porte depuis le
  // début, mais il ne servait qu'à l'affichage : le professeur ne savait donc
  // pas si « droite-graduee » était du CP ou de la 6e, et il a servi celle du
  // CP à un élève de 6e (Camara, le 17/09/2026).
  if (niveau) corps.append('niveau', niveau);
  corps.append('fichier', fichier, fichier.name);
  if (auteur) corps.append('auteur', auteur);
  if (source) corps.append('source', source);
  if (licence) corps.append('licence', licence);

  // TOUJOURS ENVOYÉ, MÊME À FAUX. Un remplacement doit pouvoir RETIRER le
  // drapeau autant que le poser : sans cette ligne, une planche maison
  // remplacée par une figure de Commons resterait marquée maison, et le
  // remplissage automatique des crédits continuerait de l'ignorer.
  corps.append('maison', maison ? 'true' : 'false');

  // L'IMPORT D'UN DOSSIER (20/10/2026) : la description se fait en tâche de
  // fond, l'envoi ne l'attend pas.
  if (differer) corps.append('differer', 'true');

  return httpClient.post('/planches', corps);
};

/** Retire une planche : le professeur redessine à la main. */
/**
 * Retire une planche.
 *
 * SANS VARIANTE, LA LÉGENDÉE PART AVEC SA MUETTE — le serveur en décide, et
 * il le faut : la muette n'a pas de carte de repères à elle, seule elle
 * deviendrait une image sur laquelle l'élève clique sans qu'on puisse dire ce
 * qu'il a montré.
 */
export const supprimerPlanche = (cle, variante) => httpClient.delete(
  variante ? `/planches/${cle}/${variante}` : `/planches/${cle}`,
);

/**
 * Ce qui reste à traiter, par file : à décrire, à cartographier, à créditer.
 *
 * LE JOURNAL DIT CE QU'ON A DÉPENSÉ, JAMAIS CE QU'IL RESTE À DÉPENSER.
 */
export const getFilesPlanches = () => httpClient.get('/planches/files');

/**
 * Vide les trois files SANS appeler le modèle.
 *
 * Chaque planche en attente est marquée comme traitée, avec un contenu qui dit
 * qu'elle ne l'a pas été. Rien n'est supprimé : réimporter la planche la remet
 * dans la file.
 */
export const viderFilesPlanches = () => httpClient.post('/planches/files/vider');

// ------------------------------------------------------------------ la base

/**
 * La place occupée par la base, et la part des documents.
 *
 * SUR SQL SERVER EXPRESS, UNE BASE PLEINE ARRÊTE TOUT — dix gigaoctets, et
 * plus une seule écriture n'est acceptée. Le chiffre ne s'obtenait qu'en
 * ouvrant un client SQL sur la production.
 */
export const getEtatBase = () => httpClient.get('/admin/base');

// ------------------------------------------------------- diffusion aux parents

/**
 * Construit le corps multipart d'une diffusion.
 *
 * Partagé par l'aperçu et l'envoi : deux constructions séparées finiraient par
 * diverger, et l'aperçu montrerait autre chose que ce qui part — ce qui lui
 * retirerait toute valeur, puisque c'est le seul garde-fou avant un envoi
 * irréversible.
 */
function corpsDiffusion({ sujet, titre, texte, images, documents }) {
  const corps = new FormData();
  corps.append('sujet', sujet ?? '');
  corps.append('titre', titre ?? '');
  corps.append('texte', texte ?? '');

  // L'ORDRE FAIT LA RÉFÉRENCE. `[image:1]` dans le texte désigne la première
  // image de cette liste : c'est le contrat avec le serveur, et il tient
  // uniquement à l'ordre d'ajout.
  //
  // SEULS LES VRAIS FICHIERS PARTENT. Une pièce déjà enregistrée dans un
  // template (`{ id, name, size }`) n'a pas d'octets ici : c'est le serveur
  // qui la relit.
  (images ?? []).filter(estFichier).forEach((f) => corps.append('images', f, f.name));
  (documents ?? []).filter(estFichier).forEach((f) => corps.append('documents', f, f.name));

  return corps;
}

/** Les copies et copies cachées d'un courriel personnel (19/10/2026). */
function ajouterCopies(corps, { cc, cci } = {}) {
  (cc ?? []).forEach((a) => corps.append('cc', a));
  (cci ?? []).forEach((a) => corps.append('cci', a));
  return corps;
}

const estFichier = (f) => typeof File !== 'undefined' && f instanceof File;

/** Le message rendu en HTML, sans destinataire. */
/** `signature` (17/10/2026) : l'aperçu d'« Écrire à un parent » porte la signature de l'expéditeur. */
/** `mode` (20/11/2026) : 'offres' (case « Promotion » cochée) montre le lien de désinscription et le pied d'une offre ; sans mode, un message de diffusion (information, sans lien). */
export const apercuDiffusion = (
  composition, { signature = false, boite = undefined, mode = undefined, codePromo = undefined } = {},
) => {
  // Avec la signature, `mode: 'offres'` : l'aperçu d'un message à un parent case « Promotion » cochée (20/11/2026).
  const params = signature ? { signature: true, ...(mode ? { mode } : {}), ...parBoite(boite) } : (mode ? { mode } : {});
  // LE CODE PROMO DANS L'APERÇU SANS TEMPLATE (05/12/2026) : le serveur remplit {{code_promo}}, {{remise}}…
  if (codePromo) params.codePromo = codePromo;
  return httpClient.post('/admin/diffusion/apercu', corpsDiffusion(composition), {
    responseType: 'text',
    params: Object.keys(params).length > 0 ? params : undefined,
  });
};

// `lancerDiffusion` (POST /admin/diffusion, envoi libre à tous) est supprimé avec sa route (revue d'Omar du lot v4,
// 20/11/2026) : la diffusion part par `diffuserModeleMail`, qui porte la case « Promotion ».

/** L'avancement de la diffusion en cours, ou de la dernière. */
export const getEtatDiffusion = () => httpClient.get('/admin/diffusion/etat');

/**
 * Combien de parents recevraient une diffusion maintenant, calculés par la même requête que l'envoi. Rend `{ nombre }`.
 * Sans mode : le « Message de diffusion », à tous les parents joignables ; 'offres' : seuls ceux qui ont accepté les
 * offres par e-mail (20/11/2026).
 */
export const getDestinatairesDiffusion = (mode = undefined, groupes = []) => {
  // LES GROUPES COCHÉS (04/12/2026) : « essai,formule:SOLO » ; aucun = tous les parents.
  const params = {};
  if (mode) params.mode = mode;
  if (groupes.length > 0) params.segments = groupes.join(',');
  return httpClient.get('/admin/diffusion/destinataires', { params });
};

/**
 * LES GROUPES DE PARENTS DE LA DIFFUSION (Camara, 04/12/2026) : formules payantes, essai, essai pas commencé, aucun
 * enfant, paiement refusé, enfant absent depuis 14 jours. Rend `[{ code, libelle, nombre }]`, compté pour le mode.
 */
export const getGroupesDiffusion = (mode = undefined) =>
  httpClient.get('/admin/diffusion/groupes', { params: mode ? { mode } : undefined });

/**
 * « DÉJÀ REÇU CE MODÈLE » / « UN MAIL LUI EST DÉJÀ PARTI AUJOURD'HUI » (Min's, 13/12/2026, oui 7231 point 6) : les
 * destinataires concernés avant l'envoi. Avec `destinataire` : cette seule adresse ; sinon ceux de la diffusion (mode et
 * groupes). Rend `{ parents: [{ parentId, mail, prenom, modeleRecuLe, dernierMailLe, dernierMailSujet }] }`.
 */
export const getDejaServis = ({ sujet, destinataire = undefined, mode = undefined, groupes = [] } = {}) => {
  const params = {};
  if (sujet) params.sujet = sujet;
  if (destinataire) params.destinataire = destinataire;
  if (mode) params.mode = mode;
  if (groupes.length > 0) params.segments = groupes.join(',');
  return httpClient.get('/admin/diffusion/deja-servis', { params });
};

/**
 * Envoie un message personnalisé à UN parent, dans la même mise en page que
 * la diffusion. Contrairement à `diffuserModeleMail`, l'envoi tient dans le
 * temps d'une requête : pas de suivi d'avancement à interroger après coup.
 */
/** `boite` (17/10/2026) : 'support' pour envoyer sous support@mimia.fr, signé « L'équipe Mimia ». */
export const envoyerMailParent = (composition, boite = undefined) => {
  const corps = ajouterCopies(corpsDiffusion(composition), composition);
  corps.append('destinataire', composition.destinataire ?? '');
  return httpClient.post('/admin/mails/parent', corps, { params: parBoite(boite) });
};

// ------------------------------------------------- templates de courriel

/** Les templates d'une nature (« Diffusion » ou « Automatique »), sans texte. */
export const getModelesMail = (nature) =>
  httpClient.get('/admin/modeles-mail', { params: { nature } });

/** Un template complet : texte et pièces (sans leurs octets). */
export const getModeleMail = (id) => httpClient.get(`/admin/modeles-mail/${id}`);

/**
 * Enregistre un message composé à la main comme nouveau template, fichiers
 * compris — même corps multipart que la diffusion.
 */
export const creerModeleMail = (composition) => {
  const corps = corpsDiffusion(composition);

  // « Diffusion » par défaut ; « Automatique » pour un courriel automatique
  // créé depuis l'écran, qui naît sans règle d'envoi.
  corps.append('nature', composition.nature ?? 'Diffusion');
  if (composition.nom) corps.append('nom', composition.nom);
  if (composition.description) corps.append('description', composition.description);
  // Le thème (12/12/2026) : regroupe les templates dans la liste ; vide = « Autres ».
  if (composition.theme) corps.append('theme', composition.theme);
  // Le code promo choisi (05/12/2026) : enregistré avec le template.
  if (composition.codePromo) corps.append('codePromo', composition.codePromo);

  return httpClient.post('/admin/modeles-mail', corps);
};

/** La sauvegarde automatique : objet, titre, message (et nom, description). */
export const modifierModeleMail = (id, champs) =>
  httpClient.put(`/admin/modeles-mail/${id}`, champs);

/** Ajoute UNE pièce à un template : `genre` vaut « Image » ou « Document ». */
export const ajouterPieceModele = (id, genre, fichier) => {
  const corps = new FormData();
  corps.append('genre', genre);
  corps.append('fichier', fichier, fichier.name);
  return httpClient.post(`/admin/modeles-mail/${id}/pieces`, corps);
};

/** Retire une pièce. Rend le template, texte renuméroté compris. */
export const retirerPieceModele = (id, pieceId) =>
  httpClient.delete(`/admin/modeles-mail/${id}/pieces/${pieceId}`);

export const supprimerModeleMail = (id) => httpClient.delete(`/admin/modeles-mail/${id}`);

/** Le template rendu en HTML, tel qu'il est enregistré. */
export const apercuModeleMail = (id, {
  signature = false, boite = undefined, mode = undefined, promotion = false, destinataire = undefined, codePromo = undefined,
} = {}) =>
  httpClient.post(`/admin/modeles-mail/${id}/apercu`, null, {
    responseType: 'text',
    // `promotion` (20/11/2026) : l'aperçu d'un template envoyé à un parent avec la case « Promotion » cochée.
    // `destinataire` (04/12/2026) : le parent choisi, pour les vraies valeurs du template « Paiement refusé ».
    // `codePromo` (05/12/2026) : le code promo Stripe saisi, pour les vraies valeurs de {{remise}}, {{code_promo}}…
    params: {
      ...(signature
        ? {
          signature: true,
          ...(promotion ? { promotion: true } : {}),
          ...(destinataire ? { destinataire } : {}),
          ...parBoite(boite),
        }
        : (mode ? { mode } : {})),
      ...(codePromo && codePromo.trim() ? { codePromo: codePromo.trim() } : {}),
    },
  });

/**
 * Lance la diffusion d'un template.
 *
 * Sans mode (20/11/2026) : le « Message de diffusion », une information à TOUS les parents joignables. `mode: 'offres'`
 * (case « Promotion » cochée) : seulement aux parents qui ont accepté les offres, avec un lien pour se désinscrire.
 */
export const diffuserModeleMail = (id, { mode = undefined, groupes = [], codePromo = undefined, exclus = [] } = {}) => {
  const params = {};
  if (mode) params.mode = mode;
  if (groupes.length > 0) params.segments = groupes.join(',');
  // LES PARENTS EXCLUS EN UN CLIC (13/12/2026, oui 7231 point 6) : « déjà reçu ce modèle » / « déjà un mail aujourd'hui ».
  if (exclus.length > 0) params.exclus = exclus.join(',');
  // Le code promo Stripe (05/12/2026) : vérifié par le serveur avant le départ, le même pour tous les parents.
  if (codePromo && codePromo.trim()) params.codePromo = codePromo.trim();
  return httpClient.post(`/admin/modeles-mail/${id}/diffusion`, null, { params });
};

/**
 * Envoie un template à UN parent. `promotion` (20/11/2026) : la case « Promotion » — seulement à un parent qui a
 * accepté les offres, sans copie, avec le lien pour se désinscrire. Sans elle, une correspondance.
 */
export const envoyerModeleParent = (id, destinataire, boite = undefined, {
  cc = [], cci = [], promotion = false, codePromo = undefined,
} = {}) =>
  httpClient.post(
    `/admin/modeles-mail/${id}/envoi-parent`,
    { destinataire, cc, cci, promotion, ...(codePromo && codePromo.trim() ? { codePromo: codePromo.trim() } : {}) },
    { params: parBoite(boite) },
  );

/**
 * Programme un courriel automatique :
 * `{ actif, frequence: 'Jour'|'Semaine'|'Mois', heure: 'HH:mm', jourSemaine, jourMois, cible, promotion }`.
 * `promotion` (20/11/2026) : la case « Promotion » d'un courriel créé depuis l'écran.
 * Rend le template à jour, prochain envoi compris.
 */
export const planifierModeleMail = (id, regle) =>
  httpClient.put(`/admin/modeles-mail/${id}/planification`, regle);

// ------------------------------------------------ messagerie du support

/**
 * Les derniers messages reçus. `boite` (17/10/2026) : 'support' pour la boîte
 * commune, absent pour « Ma boîte », celle de la personne connectée.
 */
const parBoite = (boite) => (boite === 'support' ? { boite: 'support' } : {});

/**
 * Une page d'un dossier (17/10/2026) : 'reception', 'envoyes' ou 'brouillons',
 * dix messages par page, la page 1 portant les plus récents.
 */
export const getMessages = (boite, dossier = 'reception', page = 1) =>
  httpClient.get('/admin/messagerie', { params: { ...parBoite(boite), dossier, page } });

/** Les pastilles des onglets (17/10/2026) : reçus, non lus, envoyés, brouillons. */
export const getCompteursMessagerie = (boite) =>
  httpClient.get('/admin/messagerie/compteurs', { params: parBoite(boite) });

/** Supprime des messages du dossier (corbeille de la boîte) ou des brouillons. */
export const supprimerMessages = (identifiants, boite, dossier) =>
  httpClient.post('/admin/messagerie/supprimer', { identifiants }, { params: { ...parBoite(boite), dossier } });

/** Son brouillon de réponse à ce message : 404 s'il n'en a pas. */
export const getBrouillonPour = (messageOrigine, boite) =>
  httpClient.get(`/admin/messagerie/brouillons/${messageOrigine}`, { params: parBoite(boite) });

/**
 * LES PIÈCES D'UN BROUILLON (18/10/2026) : toutes remplacées d'un coup, dans
 * l'ordre — c'est l'ordre qui fait les marqueurs [image:N].
 */
export const remplacerPiecesBrouillon = (id, images, documents, boite) => {
  const corps = new FormData();
  (images ?? []).filter(estFichier).forEach((f) => corps.append('images', f, f.name));
  (documents ?? []).filter(estFichier).forEach((f) => corps.append('documents', f, f.name));
  return httpClient.put(`/admin/messagerie/brouillons/libre/${id}/pieces`, corps, { params: parBoite(boite) });
};

/** Une pièce d'un brouillon, pour la remettre dans le formulaire. */
export const getPieceBrouillon = (id, pieceId, boite) =>
  httpClient.get(`/admin/messagerie/brouillons/libre/${id}/pieces/${pieceId}`, {
    params: parBoite(boite),
    responseType: 'blob',
  });

/** Un brouillon par son identifiant : « Écrire à un parent » le rouvre (17/10/2026). */
export const getBrouillonLibre = (id, boite) =>
  httpClient.get(`/admin/messagerie/brouillons/libre/${id}`, { params: parBoite(boite) });

/**
 * Enregistre un brouillon ; un brouillon vide s'efface (204). Une réponse porte
 * `messageOrigine` ; un message libre (« Écrire à un parent ») porte son `id`
 * une fois créé, et son `titre`.
 */
export const enregistrerBrouillon = (brouillon, boite) =>
  httpClient.put('/admin/messagerie/brouillons', brouillon, { params: parBoite(boite) });

/**
 * Un message avec son corps.
 *
 * `images` reste à faux par défaut : les images distantes d'un courriel sont
 * surtout des traceurs, qui disent à l'expéditeur quand le message a été
 * ouvert et depuis quelle adresse. On ne les charge que si on le demande.
 */
export const getMessage = (id, images = false, boite = undefined, dossier = 'reception') =>
  httpClient.get(`/admin/messagerie/${id}`, { params: { images, ...parBoite(boite), dossier } });

/** Tous les non lus du dossier marqués lus d'un coup (01/12/2026). Rend `{ marques }`. */
export const toutMarquerLu = (boite = undefined, dossier = 'reception') =>
  httpClient.post('/admin/messagerie/tout-lu', null, { params: { ...parBoite(boite), dossier } });

export const marquerMessageLu = (id, lu, boite = undefined, dossier = 'reception') =>
  httpClient.post(`/admin/messagerie/${id}/lu`, null, { params: { lu, ...parBoite(boite), dossier } });

/** Répond dans le fil, avec la mise en page du site. */
/** Les adresses de l'équipe, proposées en copie (19/10/2026). */
export const getContactsEquipe = () => httpClient.get('/admin/messagerie/contacts');

/** `cc` et `cci` (19/10/2026) : « Répondre à tous », ou des copies ajoutées. */
export const repondreMessage = (id, texte, boite = undefined, { cc = [], cci = [] } = {}) =>
  httpClient.post(`/admin/messagerie/${id}/repondre`, { texte, cc, cci }, { params: parBoite(boite) });

/** Télécharge une pièce jointe d'un message, dans son dossier (18/10/2026). */
export const telechargerPieceJointe = (id, nom, boite, dossier = 'reception') =>
  httpClient.get(`/admin/messagerie/${id}/piece`, {
    params: { nom, ...parBoite(boite), dossier },
    responseType: 'blob',
  });

/** L'adresse d'une pièce jointe reçue — passée au navigateur pour téléchargement. */
export const urlPieceJointeMessage = (id, nom) =>
  `/admin/messagerie/${id}/piece?nom=${encodeURIComponent(nom)}`;

/**
 * Re-juge la langue des planches écartées, sans relire aucune image.
 *
 * La règle de langue a changé : elle condamnait des planches entièrement
 * françaises sur un « Erlenmeyer » ou un « Spoutnik », et écartait les
 * planches d'anglais alors que l'anglais y est attendu. Cette passe leur donne
 * une seconde chance à partir des légendes DÉJÀ relevées — quelques jetons de
 * texte par planche, aucune lecture d'image repayée.
 */
export const requalifierPlanches = () => httpClient.post('/planches/requalifier');

/** Réveille la tâche de fond des descriptions, sans fichier (20/10/2026). */
export const relancerDescriptionsPlanches = () => httpClient.post('/planches/relancer');

/**
 * Le détail d'un compte rendu, et la copie d'une évaluation, VUS PAR
 * L'ADMINISTRATION.
 *
 * Ils doublent les routes de l'espace parent, et c'est nécessaire : celles-là
 * vérifient d'abord que l'enfant appartient au parent du jeton. Un
 * administrateur consultant une autre famille échouait à cette garde — la
 * liste des séances s'affichait, le bouton « Voir le rapport » renvoyait 404.
 *
 * La garde n'est pas levée, elle est remplacée par la bonne : l'autorisation
 * d'administrateur sur le contrôleur, et le filtre sur l'élève dans la requête.
 */
export const getRapportEleve = (eleveId, rapportId) =>
  httpClient.get(`/admin/eleves/${eleveId}/rapports/${rapportId}`);

export const getCopieEleve = (eleveId, evaluationId) =>
  httpClient.get(`/admin/eleves/${eleveId}/evaluations/${evaluationId}/copie`);

export const getDicteeEleve = (eleveId, dicteeId) =>
  httpClient.get(`/admin/eleves/${eleveId}/dictees/${dicteeId}`);

/**
 * L'état d'Anthropic et d'OpenAI : ce que la dernière vérification a constaté.
 *
 * Ce n'est PAS le solde — aucune des deux API ne le donne. On sait si un appel
 * payant passe, et sinon pourquoi (crédit épuisé, clé refusée, panne).
 */
export const getFournisseurs = () => httpClient.get('/admin/fournisseurs');

/** Vérifie tout de suite, sans attendre le passage automatique. */
export const verifierFournisseurs = () => httpClient.post('/admin/fournisseurs/verifier');

/** La grille tarifaire des fournisseurs d'IA : prix officiel, prix appliqué, statut. */
export const getTarifs = () => httpClient.get('/admin/tarifs');

/** Corrige un prix à la main, en secours de la veille : appliqué aussitôt à nos calculs. */
export const modifierTarif = (id, prix) => httpClient.put(`/admin/tarifs/${id}`, prix);

/**
 * Crée le profil d'un enfant pour ce parent (16/10/2026) : super-administrateur,
 * ou administrateur qui a le droit « Création d'enfant ».
 */
export const creerEnfantPourParent = (parentId, eleve) =>
  httpClient.post(`/admin/parents/${parentId}/enfants`, eleve);

/**
 * L'établissement d'un enfant, posé par l'administration (20/10/2026) : le
 * second temps de la création, quand l'identifiant existe. La route du parent
 * n'ouvre que ses propres enfants.
 */
export const definirEtablissementEnfantAdmin = (eleveId, uai) =>
  httpClient.put(`/admin/eleves/${eleveId}/etablissement`, { uai });

/**
 * LE PROFIL COMPLET D'UN ENFANT, COMME DANS L'ESPACE PARENT (05/12/2026) : lu puis enregistré par les mêmes règles que
 * le parent (langues, filière, besoins). L'établissement garde sa route juste au-dessus.
 */
export const getProfilEleveAdmin = (eleveId) => httpClient.get(`/admin/eleves/${eleveId}/profil`);

export const modifierProfilEleveAdmin = (eleveId, eleve) =>
  httpClient.put(`/admin/eleves/${eleveId}/profil`, eleve);

/* LES RÔLES DES COMPTES PARENTS (17/10/2026) — super-administrateur seul. */
export const getRoles = () => httpClient.get('/admin/roles');
/** `courriels` : les codes des courriels que reçoivent les comptes du rôle (06/11/2026). */
export const creerRole = (nom, onglets, courriels = []) => httpClient.post('/admin/roles', { nom, onglets, courriels });
export const modifierRole = (id, nom, onglets, courriels = []) =>
  httpClient.put(`/admin/roles/${id}`, { nom, onglets, courriels });
/** minamba.camara@mimia.fr reçoit-il les courriels de signalement ? */
export const definirCopieMinamba = (actif) => httpClient.put('/admin/roles/copie-minamba', { actif });
export const supprimerRole = (id) => httpClient.delete(`/admin/roles/${id}`);
/** `roleId` null : « Utilisateur ». */
export const definirRoleParent = (parentId, roleId) =>
  httpClient.put(`/admin/parents/${parentId}/role`, { roleId });

/* LA BOÎTE MAIL DE LA PERSONNE CONNECTÉE (17/10/2026). */
export const getEtatBoite = () => httpClient.get('/admin/messagerie/boite');
export const connecterBoite = (adresse, motDePasse) =>
  httpClient.put('/admin/messagerie/boite', { adresse, motDePasse });
export const deconnecterBoite = () => httpClient.delete('/admin/messagerie/boite');

/* LES SIGNATURES DE COURRIEL (17/10/2026) — super-administrateur seul. */
export const getSignatures = () => httpClient.get('/admin/signatures');
export const creerSignature = (saisie) => httpClient.post('/admin/signatures', saisie);
export const modifierSignature = (id, saisie) => httpClient.put(`/admin/signatures/${id}`, saisie);
export const supprimerSignature = (id) => httpClient.delete(`/admin/signatures/${id}`);
export const apercuSignature = (saisie) =>
  httpClient.post('/admin/signatures/apercu', saisie, { responseType: 'text' });
/** `signatureId` null : le modèle par défaut. */
export const attribuerSignature = (parentId, signatureId) =>
  httpClient.put(`/admin/parents/${parentId}/signature`, { signatureId });
/** La signature d'un compte, telle que ses destinataires la verront (17/10/2026). */
export const apercuSignatureCompte = (parentId) =>
  httpClient.get(`/admin/parents/${parentId}/signature/apercu`, { responseType: 'text' });

// ---------------------------------------------------------------------------
// CODES PROMO ET PARRAINAGE — Camara, le 05/12/2026 (onglet « Codes promo »).
// ---------------------------------------------------------------------------

/** Les codes, les formules payantes, les deux pourcentages du parrainage et les parrainages récompensés. */
export const getCodesPromo = () => httpClient.get('/admin/codes-promo');

/** Crée (id 0) ou modifie un code promo. */
export const enregistrerCodePromo = (code) => httpClient.post('/admin/codes-promo', code);

export const supprimerCodePromo = (id) => httpClient.delete(`/admin/codes-promo/${id}`);

/** Les deux pourcentages du parrainage ; les deux à 0, il est éteint. */
export const reglerParrainage = (pourcentageFilleul, pourcentageParrain) =>
  httpClient.put('/admin/codes-promo/parrainage', { pourcentageFilleul, pourcentageParrain });

// ---------------------------------------------------------------------------
// L'HISTORIQUE DES COURRIELS ENVOYÉS — Camara, le 06/12/2026 (onglet « Historique des mails »).
// ---------------------------------------------------------------------------

/** `{ total, lignes }`, les plus récents d'abord. `du` et `au` : des jours « AAAA-MM-JJ », inclus. */
export const getHistoriqueMails = ({ recherche, du, au } = {}) =>
  httpClient.get('/admin/historique-mails', {
    params: { recherche: recherche || undefined, du: du || undefined, au: au || undefined },
  });

/** Le courriel tel qu'il est parti (HTML). */
export const getApercuHistoriqueMail = (id) =>
  httpClient.get(`/admin/historique-mails/${id}/apercu`, { responseType: 'text' });

export const supprimerHistoriqueMail = (id) => httpClient.delete(`/admin/historique-mails/${id}`);

export const viderHistoriqueMails = () => httpClient.delete('/admin/historique-mails');
