import {
  bornesPeriode, entier, etatReleve, euros, lienGestionnaire, libelleStatut, pointsCourbe, pourcent, ratios,
  totaliserPub, totaliserPubs,
} from './reseaux';

const jour = (j, depense, impressions, clicsLien, essaisMeta = 0, vues3s = 0) => ({
  jour: j, depense, impressions, clicsLien, essaisMeta, vues3s, abonnementsMeta: 0,
});

describe('Réseaux sociaux — cas figés du plan (§ 5)', () => {
  test('cas 6 : coût par essai = dépense ÷ essais ; 0 essai → « — » (jamais ∞ ni 0 €)', () => {
    const t = totaliserPub([jour('2026-12-01', 12.5, 1000, 10, 0)]);
    const r = ratios(t);
    expect(r.coutParEssai).toBeNull();
    expect(euros(r.coutParEssai)).toBe('—');
    expect(euros(r.coutParEssai)).not.toMatch(/∞|0,00/);
    const t2 = totaliserPub([jour('2026-12-01', 12.5, 1000, 10, 2)]);
    expect(euros(ratios(t2).coutParEssai)).toMatch(/^6,25\s€$/);
  });

  test('cas 7 : CTR lien = clics ÷ impressions, CPC lien = dépense ÷ clics, 2 décimales, € en fr-FR', () => {
    const r = ratios(totaliserPub([jour('2026-12-01', 10, 1234, 7)]));
    expect(pourcent(r.ctrLien)).toMatch(/^0,57\s%$/);
    expect(euros(r.cpcLien)).toMatch(/^1,43\s€$/);
    expect(euros(1234.5)).toMatch(/^1\s234,50\s€$/);
    // sans impression ni clic : « — »
    const vide = ratios(totaliserPub([jour('2026-12-01', 0, 0, 0)]));
    expect(pourcent(vide.ctrLien)).toBe('—');
    expect(euros(vide.cpcLien)).toBe('—');
  });

  test('cas 8 : les totaux du haut = la somme des lignes (ratios recalculés sur les sommes)', () => {
    const lignes = [
      { totaux: totaliserPub([jour('2026-12-01', 10.1, 1000, 10, 1), jour('2026-12-02', 5.2, 500, 5, 0)]) },
      { totaux: totaliserPub([jour('2026-12-01', 4.7, 2000, 5, 1)]) },
    ];
    const t = totaliserPubs(lignes, 3);
    expect(t.depense).toBe(20);
    expect(t.impressions).toBe(3500);
    expect(t.clicsLien).toBe(20);
    expect(t.essaisMeta).toBe(2);
    expect(t.ctrLien).toBeCloseTo((20 / 3500) * 100, 10);
    expect(t.cpcLien).toBeCloseTo(1, 10);
    // cas 9 : le coût par essai des tuiles utilise les essais EN BASE (3), pas ceux de Meta (2)
    expect(t.essaisBase).toBe(3);
    expect(t.coutParEssai).toBeCloseTo(20 / 3, 10);
    expect(euros(totaliserPubs(lignes, 0).coutParEssai)).toBe('—');
  });

  test('cas 4 : un jour comblé à 0 par le serveur reste un point à 0 sur la courbe', () => {
    const points = pointsCourbe([jour('2026-12-01', 5, 100, 2, 1), jour('2026-12-02', 0, 0, 0, 0), jour('2026-12-03', 3, 100, 1, 0)]);
    expect(points).toHaveLength(3);
    expect(points[1]).toMatchObject({ depense: 0, clicsLien: 0, ctrLien: 0, cpcLien: 0, coutParEssai: 0 });
    expect(points[0].coutParEssai).toBe(5);
  });

  test('cas 19 : relevé de plus de 13 h → bandeau rouge « aucune lecture récente »', () => {
    const maintenant = new Date('2026-12-07T22:00:00');
    const vieux = etatReleve(new Date('2026-12-07T08:30:00').toISOString(), maintenant);
    expect(vieux.rouge).toBe(true);
    expect(vieux.texte).toMatch(/^Dernier relevé : 07\/12 08h30 .*aucune lecture récente, « Actualiser » relit la plateforme\.$/);
    const frais = etatReleve(new Date('2026-12-07T19:00:00').toISOString(), maintenant);
    expect(frais.rouge).toBe(false);
    expect(frais.texte).toBe('Dernier relevé : 07/12 19h00 (il y a 3 h).');
    expect(etatReleve(new Date('2026-12-07T09:00:00').toISOString(), maintenant).rouge).toBe(false); // 13 h pile
    expect(etatReleve(null, maintenant).rouge).toBe(true);
  });

  test('période : 7 j et 30 j aujourd’hui inclus, tout = sans borne, dates libres', () => {
    const auj = new Date('2026-12-07T10:00:00');
    expect(bornesPeriode('7j', {}, auj)).toEqual({ du: '2026-12-01', au: '2026-12-07' });
    expect(bornesPeriode('30j', {}, auj)).toEqual({ du: '2026-11-08', au: '2026-12-07' });
    expect(bornesPeriode('tout', {}, auj)).toEqual({ du: '', au: '' });
    expect(bornesPeriode('libre', { du: '2026-12-02' }, auj)).toEqual({ du: '2026-12-02', au: '' });
  });

  test('statuts Meta en français, lien du Gestionnaire de pubs, nombres', () => {
    expect(libelleStatut('ACTIVE')).toBe('Active');
    expect(libelleStatut('PAUSED')).toBe('En pause');
    expect(libelleStatut('PENDING_REVIEW')).toBe('En examen');
    expect(libelleStatut('DISAPPROVED')).toBe('Refusée');
    expect(libelleStatut('ARCHIVED')).toBe('Terminée');
    expect(libelleStatut('INCONNU')).toBe('Supprimée ou inconnue');
    expect(lienGestionnaire('act_123', '456')).toBe('https://adsmanager.facebook.com/adsmanager/manage/ads?act=123&selected_ad_ids=456');
    expect(lienGestionnaire(null, '456')).toBeNull();
    expect(entier(null)).toBe('—');
    expect(entier(1500)).toMatch(/^1\s500$/);
  });
});

describe('lot 2 : Instagram et pastilles', () => {
  const { gainsDuJour, derniersTotaux, resumeAbonnes, textePastille, PASTILLES } = require('./reseaux');

  test('cas 12 : gain = total le jour de publication, différence ensuite, « 2 j » si un relevé manque, jamais négatif', () => {
    const g = gainsDuJour([
      { jour: '2026-12-01', vues: 100 },
      { jour: '2026-12-02', vues: 130 },
      { jour: '2026-12-04', vues: 200 },
      { jour: '2026-12-05', vues: 190 },
    ], 'vues', '2026-12-01');
    expect(g.map((x) => x.gain)).toEqual([100, 30, 70, 0]);
    expect(g[2].jours).toBe(2);
  });

  test('cas 12/13 : publication plus ancienne que le 1er relevé → gain inconnu ; mesure absente → null', () => {
    const g = gainsDuJour([{ jour: '2026-12-03', vues: 500 }, { jour: '2026-12-04', vues: 520 }], 'vues', '2026-11-20');
    expect(g.map((x) => x.gain)).toEqual([null, 20]);
    expect(gainsDuJour([{ jour: '2026-12-03', vues: 5 }], 'enregistrements', '2026-12-03')[0]).toMatchObject({ total: null, gain: null });
    expect(derniersTotaux([{ jour: '2026-12-03', vues: 5, tauxPassage: null }])).toMatchObject({ vues: 5, tauxPassage: null, enregistrements: null });
  });

  test('cas 14 : abonnés depuis le 1er relevé seulement', () => {
    expect(resumeAbonnes([])).toEqual({ actuel: null, gagnes: null });
    expect(resumeAbonnes([{ jour: '2026-12-07', abonnes: 50 }])).toEqual({ actuel: 50, gagnes: null });
    expect(resumeAbonnes([{ abonnes: 50 }, { abonnes: null }, { abonnes: 47 }])).toEqual({ actuel: 47, gagnes: -3 });
  });

  test('cas 11 : textes de pastille neutres (jamais « couper » ni « pause »)', () => {
    expect(textePastille({ code: 'vert' })).toBe('🟢 Dans les seuils');
    expect(textePastille({ code: 'rouge' })).toBe('🔴 Sous les seuils');
    expect(textePastille({ code: 'trop_tot', tendance: 'rouge' })).toBe('⚪ Trop tôt (tendance 🔴)');
    expect(textePastille(null)).toBe('—');
    Object.values(PASTILLES).forEach((p) => expect(p.libelle).not.toMatch(/coup|pause|garder/i));
  });
});

describe('jeu A/B et live incomplet (09/12/2026)', () => {
  const { texteSuivi, texteLive } = require('./reseaux');
  it('libellé honnête : Meta et base sur la même fenêtre', () => {
    expect(texteSuivi({ essaisMeta: 3, essaisBase: 4 }, { libelle: 'hier + aujourd’hui jusqu’au relevé (jours de Paris)' }))
      .toBe(' · Meta 3 essai(s) / base 4, hier + aujourd’hui jusqu’au relevé (jours de Paris)');
    expect(texteSuivi(undefined, null)).toBe('');
  });
  it('direct avec raison : reste « En direct » et dit la partie indisponible', () => {
    const maintenant = new Date('2026-12-09T10:00:30Z');
    const t = texteLive({ etat: 'direct', dernierReleve: '2026-12-09T10:00:00Z', raison: 'liste des pubs Meta indisponible : statuts et structure du dernier relevé (code 500)' }, maintenant);
    expect(t.etat).toBe('direct');
    expect(t.texte).toBe('En direct · il y a 30 s · liste des pubs Meta indisponible : statuts et structure du dernier relevé (code 500)');
  });
});
