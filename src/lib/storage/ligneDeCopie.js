/**
 * UNE PHRASE DE DISCUSSION N'EST PAS UNE LIGNE DE COPIE.
 *
 * POURQUOI CE FICHIER EXISTE
 * --------------------------
 * Relevé par Adam le 22/11/2026 (#58, commentaire 34) : pendant une dictée au
 * clavier, le panneau « Ta copie » était ouvert (« sac », « x », « y » déjà
 * validés). Il a tapé « Je voudrais écouter une petite histoire… » pour
 * parler au professeur. Entrée l'a AJOUTÉE À LA COPIE au lieu de l'envoyer, et
 * « Rendre ma copie » l'a fait partir avec le marqueur de copie rendue. La
 * phrase s'est retrouvée archivée comme copie de dictée — et le professeur l'a
 * lue comme une demande de l'élève au milieu de la correction.
 *
 * Tant que le panneau est ouvert, Entrée valide une ligne : c'est voulu, le
 * professeur doit se taire pendant qu'on écrit. Mais l'écran SAIT ce qui a été
 * dicté. Une ligne qui n'en reprend presque aucun mot, et qui fait une vraie
 * phrase, n'est pas une ligne de copie : c'est l'élève qui parle. Elle part au
 * professeur comme un message ordinaire, et la copie reste intacte.
 *
 * PRUDENT PAR CONSTRUCTION (v2, contrôle d'Omar du 22/11/2026). Une copie
 * très fautive reste une copie : il suffit qu'elle reprenne UN mot dicté
 * (à une ou deux lettres près, ou le début du mot : « jou » pour « jouent »),
 * les mots outils ne comptent pas, et une ligne de moins de trois mots (un mot
 * de dictée de mots, « x », « les chats ») est TOUJOURS une ligne de copie.
 * Une ligne qui interpelle le professeur (« je sais pas », « tu peux… »,
 * « comment on écrit chat ») est un message, sauf si la dictée elle-même
 * commence ainsi.
 */

/**
 * Les élisions COLLÉES par un enfant qui oublie l'apostrophe (v3, contrôle
 * d'Omar du 23/11/2026) : « jai » = « j ai », « nai » = « n ai », « cest » =
 * « c est ». Liste fermée : on ne découpe que ces formes.
 */
const ELISIONS_COLLEES = new Map([
  ['jai', ['j', 'ai']], ['nai', ['n', 'ai']], ['cest', ['c', 'est']],
  ['ny', ['n', 'y']], ['jy', ['j', 'y']], ['jen', ['j', 'en']],
  ['jarrive', ['j', 'arrive']], ['narrive', ['n', 'arrive']],
]);

/** Le texte réduit à ses mots nus : sans accents, sans ponctuation, en bas de casse. */
function mots(texte) {
  return motsBruts(texte).flatMap((m) => ELISIONS_COLLEES.get(m) ?? [m]);
}

function motsBruts(texte) {
  return (texte ?? '')
    // « sœur », « cœur », « ex æquo » : NFD ne décompose pas les ligatures,
    // qui seraient sinon effacées (« sœur » → « s ur »).
    .replace(/œ/g, 'oe').replace(/Œ/g, 'OE')
    .replace(/æ/g, 'ae').replace(/Æ/g, 'AE')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’']/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter(Boolean);
}

/**
 * Les mots qui ne disent rien du texte : ils sont dans toutes les phrases,
 * dictées ou non. Les compter ferait ressembler n'importe quelle phrase à
 * n'importe quelle dictée.
 */
const MOTS_OUTILS = new Set([
  'le', 'la', 'les', 'l', 'un', 'une', 'des', 'de', 'du', 'd', 'au', 'aux',
  'et', 'ou', 'a', 'en', 'dans', 'sur', 'sous', 'pour', 'par', 'avec', 'sans',
  'je', 'j', 'tu', 'il', 'elle', 'on', 'nous', 'vous', 'ils', 'elles',
  'me', 'm', 'te', 't', 'se', 's', 'ne', 'n', 'pas', 'plus', 'que', 'qu', 'qui',
  'ce', 'c', 'cette', 'ces', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'son', 'sa', 'ses',
  'est', 'es', 'suis', 'sont', 'y',
  // Les mêmes, écrits comme ils s'entendent par un enfant de CP : « o » pour
  // « au », « lo » pour « l'eau », « é » pour « et » / « est ».
  'o', 'lo', 'e',
]);

/** Distance d'édition, bornée : au-delà de `max`, la valeur exacte n'importe plus. */
function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;

  let precedente = Array.from({ length: b.length + 1 }, (_, j) => j);

  for (let i = 1; i <= a.length; i += 1) {
    const courante = [i];
    let minimum = i;

    for (let j = 1; j <= b.length; j += 1) {
      const cout = a[i - 1] === b[j - 1] ? 0 : 1;
      courante[j] = Math.min(precedente[j] + 1, courante[j - 1] + 1, precedente[j - 1] + cout);
      minimum = Math.min(minimum, courante[j]);
    }

    if (minimum > max) return max + 1;
    precedente = courante;
  }

  return precedente[b.length];
}

/**
 * Le mot de l'élève est-il un mot dicté, fautes comprises ?
 *
 * Une lettre d'écart jusqu'à cinq lettres (« cha » pour « chat », « dor »
 * pour « dort »), deux au-delà (« souvrirent » pour « s'ouvrirent ») : ce sont
 * les fautes d'une copie, pas un autre mot.
 */
function estUnMotDicte(mot, dictes) {
  if (dictes.has(mot)) return true;

  const tolerance = mot.length <= 5 ? 1 : 2;
  for (const dicte of dictes) {
    if (distance(mot, dicte, tolerance) <= tolerance) return true;
    // Le DÉBUT du mot dicté : « jou » pour « jouent », « dor » pour
    // « dorment », « flot » pour « flotte ». Un enfant de CP écrit ce qu'il
    // entend, et la fin muette d'un verbe ne s'entend pas.
    if (mot.length >= 3 && dicte.startsWith(mot)) return true;
  }
  return false;
}

/**
 * Ce qui ouvre, à coup sûr, une phrase adressée au professeur : une demande
 * (« tu peux… », « raconte… »), une question sur la dictée (« comment on
 * écrit… », « pourquoi… », « c'est quoi… ») ou ce que l'élève dit de lui
 * (« je sais pas », « je suis perdu », « c'est fini »).
 *
 * Une phrase DICTÉE peut commencer de la même façon (« Raconte-moi une
 * histoire, dit Léa. ») : voir `interpelleLeProfesseur`.
 */
const ADRESSE_AU_PROFESSEUR = new RegExp(
  '^\\s*(?:'
  + "je\\s+(?:voudrais|veux|voulais|peux|comprends|n['’]?ai\\s+pas|ne\\s+comprends|sais\\s+pas|ne\\s+sais|suis\\s+(?:perdue?|fatigu[eé]e?)|ai\\s+fini|ai\\s+pas\\s+compris|n['’]?\\s*y\\s+arrive|y\\s+arrive)"
  + "|j['’]?\\s*(?:ai\\s+fini|ai\\s+pas\\s+compris|ai\\s+une\\s+question|arrive\\s+pas|comprends\\s+pas|y\\s+arrive)"
  + '|tu\\s+(?:peux|pourrais|veux)|peux[- ]tu|pourrais[- ]tu|est[- ]ce\\s+qu'
  + "|on\\s+(?:peut|pourrait|fait|arr[eê]te)|c['’]\\s*est\\s+(?:quoi|fini|termin[eé])|qu['’]\\s*est[- ]ce"
  + '|comment\\b|pourquoi\\b'
  + '|(?:re)?dis[- ]moi|raconte|r[eé]p[eè]te|attends|arr[eê]te|stop|aide[- ]moi|explique'
  + ')',
  'i',
);

/**
 * La ligne s'adresse-t-elle au professeur ?
 *
 * Oui si elle commence comme une demande ou une question au professeur —
 * SAUF si le texte dicté contient ce même début (« Raconte-moi une histoire,
 * dit Léa. » : l'élève recopie, il ne demande rien).
 */
/**
 * Les mots qui APPELLENT le professeur (v3) : « madame comment on écrit
 * chat », « Nora je sais pas ». En tête de ligne, ils font de la ligne un
 * message à coup sûr — sauf si la dictée elle-même les contient.
 */
const APPELS = new Set(['madame', 'maitresse', 'monsieur', 'maitre', 'prof']);

/**
 * Les mots d'hésitation, en tête de ligne : « euh je sais pas », « mais je
 * comprends pas », « dis tu peux répéter ». Ils ne disent rien à eux seuls :
 * on les saute, et c'est la suite qui décide.
 */
const HESITATIONS = new Set(['euh', 'heu', 'bah', 'ben', 'mais', 'dis']);

/** « chat ça s'écrit comment », « on écrit chat comment » : la question en fin de ligne. */
const QUESTION_EN_FIN = /(?:^|[^\p{L}])(comment|pourquoi)[\s?!.]*$/iu;

/**
 * Retire les appels et les hésitations de tête. Rend le reste de la ligne
 * (texte brut) et le mot d'appel trouvé, s'il y en a un.
 */
function sansLaTete(ligne, prenomProfesseur) {
  const prenom = mots(prenomProfesseur)[0];
  let reste = ligne ?? '';
  let appel = null;

  for (;;) {
    // « dis-moi… » est déjà une demande : on ne saute pas son « dis ».
    if (ADRESSE_AU_PROFESSEUR.test(reste)) break;
    const tete = /^[\s,;:!.…-]*([\p{L}'’]+)[\s,;:!.…-]*/u.exec(reste);
    if (!tete) break;
    const mot = motsBruts(tete[1])[0];
    if (APPELS.has(mot) || (prenom && mot === prenom)) appel = appel ?? mot;
    else if (!HESITATIONS.has(mot)) break;
    reste = reste.slice(tete[0].length);
  }

  return { reste, appel };
}

/**
 * Chaque mot PLEIN de l'ouverture est-il un mot dicté (fautes comprises) ?
 * « je sais pas nagé » sous « Je ne sais pas nager » : « sais » est dicté,
 * l'enfant recopie. « ne » est ignoré (l'enfant l'oublie, ou le dicté l'omet).
 *
 * Une ouverture SANS mot plein (« est-ce qu ») garde la règle exacte : la
 * suite de mots doit se trouver telle quelle dans la dictée.
 */
function ouvertureDictee(ouverture, texteDicte) {
  const siens = mots(ouverture).filter((m) => m !== 'ne' && m !== 'n');
  const dicte = mots(texteDicte).filter((m) => m !== 'ne' && m !== 'n');
  const pleins = siens.filter((m) => !MOTS_OUTILS.has(m));

  if (pleins.length === 0) {
    return ` ${dicte.join(' ')} `.includes(` ${siens.join(' ')} `);
  }

  const dictes = new Set(dicte.filter((m) => !MOTS_OUTILS.has(m)));
  return pleins.every((m) => estUnMotDicte(m, dictes));
}

function interpelleLeProfesseur(ligne, texteDicte, prenomProfesseur) {
  const { reste, appel } = sansLaTete(ligne, prenomProfesseur);
  const dictes = new Set(mots(texteDicte));

  // UN APPEL EXPLICITE EN TÊTE (« madame… », « Nora… ») : c'est un message,
  // même si la suite reprend la dictée — sauf si la dictée contient ce mot
  // (« Madame Durand est gentille. »).
  if (appel && !dictes.has(appel)) return mots(reste).length > 0;

  // UNE QUESTION EN FIN DE LIGNE (« chat ça s'écrit comment ») — sauf si la
  // dictée contient ce mot.
  const fin = QUESTION_EN_FIN.exec(reste);
  if (fin && !dictes.has(fin[1].toLowerCase())) return true;

  const debut = ADRESSE_AU_PROFESSEUR.exec(reste);
  if (!debut) return false;

  // Jusqu'à la fin du dernier mot touché : « est-ce qu » → « est-ce que ».
  let finOuverture = debut.index + debut[0].length;
  while (finOuverture < reste.length && /\p{L}/u.test(reste[finOuverture])) finOuverture += 1;

  // DANS LE DOUTE, C'EST DE LA COPIE (v3) : si la dictée commence ainsi,
  // même avec les fautes d'un enfant, il recopie.
  return !ouvertureDictee(reste.slice(0, finOuverture), texteDicte);
}

/**
 * La ligne tapée pendant une dictée au clavier est-elle une phrase de
 * DISCUSSION, et non une ligne de copie ?
 *
 * @param {string} ligne      ce que l'élève vient de taper
 * @param {string} texteDicte ce qui a été dicté depuis le début de la dictée
 *                            (vide ou absent s'il est inconnu)
 * @param {string} [prenomProfesseur] le prénom du professeur (« Nora… »)
 */
export function estUnMessagePourLeProfesseur(ligne, texteDicte, prenomProfesseur) {
  const siens = mots(ligne);

  // Trois mots au moins : un mot isolé, deux mots, c'est de la copie — même
  // « x » ou « y ». Rien de ce que l'élève tape pour sa copie ne doit partir.
  if (siens.length < 3) return false;

  // ELLE INTERPELLE LE PROFESSEUR (« je sais pas », « tu peux répéter le mot
  // chat », « c'est quoi un kangourou ») : c'est un message, même si elle
  // cite un mot dicté et même sans texte dicté connu.
  if (interpelleLeProfesseur(ligne, texteDicte, prenomProfesseur)) return true;

  const dictes = new Set(mots(texteDicte).filter((m) => !MOTS_OUTILS.has(m)));

  // SANS TEXTE DICTÉ CONNU, ON NE DEVINE PAS : seule une phrase qui
  // interpelle le professeur quitte la copie.
  if (dictes.size === 0) return false;

  // DANS LE DOUTE, C'EST DE LA COPIE (v3, contrôle d'Omar du 23/11/2026) :
  // une copie envoyée au professeur est le bug d'origine. Sans interpellation,
  // une ligne ne part que si elle a AU MOINS QUATRE mots pleins — « il fé
  // bo », « un bo kado », « nou alon a lecol » restent de la copie, même si
  // aucun de leurs mots ne ressemble à un mot dicté.
  const pleins = siens.filter((m) => !MOTS_OUTILS.has(m));
  if (pleins.length < 4) return false;

  // UN SEUL MOT DICTÉ SUFFIT POUR QUE CE SOIT DE LA COPIE. Un enfant de CP
  // écrit ce qu'il entend (« lé zanfan jou o balon ») : la plupart de ses
  // mots ne ressemblent à rien, mais il en reste toujours un (« balon »).
  // Une phrase qui n'en reprend AUCUN n'est pas la dictée.
  return !pleins.some((m) => estUnMotDicte(m, dictes));
}

/**
 * « RENDRE MA COPIE » : ce qui part comme copie, et ce qui n'en est pas.
 *
 * Les lignes déjà validées sont la copie (Entrée a déjà fait le tri). Ce qui
 * reste dans le champ n'y est ajouté que s'il RESSEMBLE à la copie — sinon
 * c'est un message pour le professeur, qui ne doit jamais partir avec le
 * marqueur de copie rendue.
 *
 * @returns {{ copie: string[], message: string }} `message` vide s'il n'y en a pas
 */
export function partagerLeRendu(lignes, reste, texteDicte, prenomProfesseur) {
  const copie = (lignes ?? []).map((l) => (l ?? '').trim()).filter(Boolean);
  const derniere = (reste ?? '').trim();

  if (!derniere) return { copie, message: '' };

  if (estUnMessagePourLeProfesseur(derniere, texteDicte, prenomProfesseur)) return { copie, message: derniere };

  return { copie: [...copie, derniere], message: '' };
}
