/**
 * LineView - SpectralCatalog
 * Curated astrophysical transition catalogs (optical, UV, radio)
 * and realistic scientific benchmark spectra.
 */

const SpectralCatalog = (() => {
  const TRANSITIONS = [
    // Optical & UV transitions (vacuum / air wavelengths in Angstroms)
    { id: 'h_alpha', name: 'Hα (Balmer α)', restWaveAngstrom: 6562.81, restFreqGhz: 456.806, category: 'optical', type: 'emission/absorption' },
    { id: 'n_ii_6583', name: '[N II] 6583', restWaveAngstrom: 6583.45, restFreqGhz: 455.372, category: 'optical', type: 'emission' },
    { id: 'n_ii_6548', name: '[N II] 6548', restWaveAngstrom: 6548.05, restFreqGhz: 457.835, category: 'optical', type: 'emission' },
    { id: 's_ii_6716', name: '[S II] 6716', restWaveAngstrom: 6716.44, restFreqGhz: 446.345, category: 'optical', type: 'emission' },
    { id: 's_ii_6731', name: '[S II] 6731', restWaveAngstrom: 6730.82, restFreqGhz: 445.388, category: 'optical', type: 'emission' },
    { id: 'o_iii_5007', name: '[O III] 5007', restWaveAngstrom: 5006.84, restFreqGhz: 598.765, category: 'optical', type: 'emission' },
    { id: 'o_iii_4959', name: '[O III] 4959', restWaveAngstrom: 4958.91, restFreqGhz: 604.553, category: 'optical', type: 'emission' },
    { id: 'h_beta', name: 'Hβ (Balmer β)', restWaveAngstrom: 4861.33, restFreqGhz: 616.688, category: 'optical', type: 'emission/absorption' },
    { id: 'h_gamma', name: 'Hγ (Balmer γ)', restWaveAngstrom: 4340.47, restFreqGhz: 690.691, category: 'optical', type: 'emission/absorption' },
    { id: 'na_d1', name: 'Na I D1', restWaveAngstrom: 5895.92, restFreqGhz: 508.474, category: 'optical', type: 'absorption' },
    { id: 'na_d2', name: 'Na I D2', restWaveAngstrom: 5889.95, restFreqGhz: 508.989, category: 'optical', type: 'absorption' },
    { id: 'he_i_5876', name: 'He I 5876', restWaveAngstrom: 5875.62, restFreqGhz: 510.231, category: 'optical', type: 'emission' },
    { id: 'mg_b1', name: 'Mg I b1', restWaveAngstrom: 5183.60, restFreqGhz: 578.348, category: 'optical', type: 'absorption' },
    { id: 'ca_h', name: 'Ca II H', restWaveAngstrom: 3968.47, restFreqGhz: 755.436, category: 'optical', type: 'absorption' },
    { id: 'ca_k', name: 'Ca II K', restWaveAngstrom: 3933.66, restFreqGhz: 762.119, category: 'optical', type: 'absorption' },

    // Radio & Submillimeter transitions
    { id: 'hi_21cm', name: 'H I 21cm Spin-Flip', restWaveAngstrom: 211061140.0, restFreqGhz: 1.42040575, category: 'radio', type: 'emission/absorption' },
    { id: 'oh_1665', name: 'OH Maser 1665 MHz', restWaveAngstrom: 180012000.0, restFreqGhz: 1.665402, category: 'radio', type: 'maser' },
    { id: 'oh_1667', name: 'OH Maser 1667 MHz', restWaveAngstrom: 179800000.0, restFreqGhz: 1.667359, category: 'radio', type: 'maser' },
    { id: 'h2o_22ghz', name: 'H2O Maser 22 GHz', restWaveAngstrom: 13482400.0, restFreqGhz: 22.23508, category: 'radio', type: 'maser' },
    { id: 'co_10', name: 'CO (J=1→0)', restWaveAngstrom: 2600757.0, restFreqGhz: 115.27120, category: 'radio', type: 'molecular' },
    { id: 'co_21', name: 'CO (J=2→1)', restWaveAngstrom: 1300378.0, restFreqGhz: 230.53800, category: 'radio', type: 'molecular' }
  ];

  /**
   * Generate realistic synthetic astronomical spectra for benchmarking.
   */
  function generateBenchmarkSpectra() {
    // 1. M42 Orion Nebula H-alpha + [N II] + [S II] complex (6520 Å to 6750 Å)
    const m42Points = 800;
    const m42Wave = [];
    const m42Flux = [];
    for (let i = 0; i < m42Points; i++) {
      const w = 6520.0 + (i / (m42Points - 1)) * (6750.0 - 6520.0);
      m42Wave.push(w);
      // Flat continuum + noise
      let f = 1.0 + (Math.random() - 0.5) * 0.08;
      // H-alpha (6562.81 A)
      f += 14.5 * Math.exp(-0.5 * Math.pow((w - 6562.81) / 1.1, 2));
      // [N II] 6583.45 A
      f += 4.8 * Math.exp(-0.5 * Math.pow((w - 6583.45) / 1.0, 2));
      // [N II] 6548.05 A
      f += 1.6 * Math.exp(-0.5 * Math.pow((w - 6548.05) / 1.0, 2));
      // [S II] 6716.44 A
      f += 2.2 * Math.exp(-0.5 * Math.pow((w - 6716.44) / 1.0, 2));
      // [S II] 6730.82 A
      f += 1.8 * Math.exp(-0.5 * Math.pow((w - 6730.82) / 1.0, 2));
      m42Flux.push(f);
    }

    // 2. Galactic Neutral Hydrogen H I 21 cm (1419.0 to 1421.5 MHz)
    // Three Doppler peaks corresponding to Local Arm, Sagittarius Arm, Perseus Arm
    const hiPoints = 600;
    const hiFreq = [];
    const hiFlux = [];
    for (let i = 0; i < hiPoints; i++) {
      const nu = 1419.5 + (i / (hiPoints - 1)) * 1.8; // MHz
      hiFreq.push(nu);
      let tb = 2.5 + (Math.random() - 0.5) * 0.3; // Baseline brightness temperature (K)
      // Local Arm peak at 1420.406 MHz (v ~ 0 km/s)
      tb += 35.0 * Math.exp(-0.5 * Math.pow((nu - 1420.406) / 0.055, 2));
      // Sagittarius Arm peak at 1420.25 MHz (v ~ +33 km/s)
      tb += 18.5 * Math.exp(-0.5 * Math.pow((nu - 1420.250) / 0.070, 2));
      // Perseus Arm peak at 1420.62 MHz (v ~ -45 km/s)
      tb += 12.0 * Math.exp(-0.5 * Math.pow((nu - 1420.620) / 0.060, 2));
      hiFlux.push(tb);
    }

    // 3. Solar Fraunhofer Sodium D1 & D2 Doublet (5885 Å to 5900 Å)
    const sunPoints = 500;
    const sunWave = [];
    const sunFlux = [];
    for (let i = 0; i < sunPoints; i++) {
      const w = 5885.0 + (i / (sunPoints - 1)) * 15.0;
      sunWave.push(w);
      let f = 100.0 + (Math.random() - 0.5) * 1.2; // 100% continuum
      // Na D2 (5889.95 A) strong absorption
      f -= 75.0 * Math.exp(-0.5 * Math.pow((w - 5889.95) / 0.35, 2));
      // Na D1 (5895.92 A) absorption
      f -= 55.0 * Math.exp(-0.5 * Math.pow((w - 5895.92) / 0.35, 2));
      sunFlux.push(f);
    }

    // 4. Quasar 3C 273 (Redshifted z = 0.1583)
    const qPoints = 800;
    const qWave = [];
    const qFlux = [];
    const zQ = 0.1583;
    for (let i = 0; i < qPoints; i++) {
      const w = 5200.0 + (i / (qPoints - 1)) * (8200.0 - 5200.0);
      qWave.push(w);
      // Power-law synchrotron continuum F_lambda ~ lambda^(-1.2)
      let cont = 10.0 * Math.pow(w / 6000.0, -1.2) + (Math.random() - 0.5) * 0.2;
      // Redshifted broad H-beta (4861.3 * 1.1583 = 5630.9 A)
      cont += 4.5 * Math.exp(-0.5 * Math.pow((w - (4861.33 * (1 + zQ))) / 45.0, 2));
      // Redshifted narrow [O III] 5007 (5006.84 * 1.1583 = 5799.4 A)
      cont += 3.8 * Math.exp(-0.5 * Math.pow((w - (5006.84 * (1 + zQ))) / 6.0, 2));
      // Redshifted broad H-alpha (6562.81 * 1.1583 = 7601.7 A)
      cont += 16.0 * Math.exp(-0.5 * Math.pow((w - (6562.81 * (1 + zQ))) / 65.0, 2));
      qFlux.push(cont);
    }

    // 5. P Cygni Profile (Expanding Stellar Wind, 6540 Å to 6585 Å)
    const pPoints = 500;
    const pWave = [];
    const pFlux = [];
    for (let i = 0; i < pPoints; i++) {
      const w = 6540.0 + (i / (pPoints - 1)) * 45.0;
      pWave.push(w);
      let f = 10.0 + (Math.random() - 0.5) * 0.25;
      // Blueshifted absorption trough (-180 km/s => delta_lambda = -3.94 A => 6558.87 A)
      f -= 6.5 * Math.exp(-0.5 * Math.pow((w - 6558.87) / 2.2, 2));
      // Broad circumstellar emission peak at rest 6562.81 A
      f += 15.0 * Math.exp(-0.5 * Math.pow((w - 6562.81) / 3.0, 2));
      pFlux.push(f);
    }

    return [
      {
        id: 'm42_emission',
        name: 'M42 Nebulosa de Orión (Hα + [N II] + [S II])',
        unit: 'angstrom',
        fluxUnit: 'Unidades Arbitrarias (Flujo)',
        restTransition: 'h_alpha',
        description: 'Complejo de líneas de emisión nebular en la región roja. Permite medir razones de flujo diagnóstico [N II]/Hα y densidad electrónica vía el doblete [S II] 6716/6731.',
        x: m42Wave,
        y: m42Flux
      },
      {
        id: 'hi_galactic_plane',
        name: 'Hidrógeno Neutro H I 21cm (Plano Galáctico l=45°)',
        unit: 'mhz',
        fluxUnit: 'Temperatura de Brillo (K)',
        restTransition: 'hi_21cm',
        description: 'Espectro de emisión de H I 21cm capturado con radiotelescopio en dirección a la Vía Láctea. Revela la estructura cinemática de los brazos espiral Local, Sagitario y Perseo.',
        x: hiFreq,
        y: hiFlux
      },
      {
        id: 'solar_fraunhofer',
        name: 'Sol — Doblete de Sodio Na I D1 & D2',
        unit: 'angstrom',
        fluxUnit: '% Continuo Solar',
        restTransition: 'na_d1',
        description: 'Líneas de absorción de Fraunhofer en la atmósfera solar. Perfil profundo con ensanchamiento por presión y dispersión térmica en la fotosfera.',
        x: sunWave,
        y: sunFlux
      },
      {
        id: 'quasar_3c273',
        name: 'Cuásar 3C 273 (Redshift z = 0.1583)',
        unit: 'angstrom',
        fluxUnit: 'Flujo Relativo (10⁻¹⁵ erg/s/cm²/Å)',
        restTransition: 'h_alpha',
        description: 'Primer cuásar identificado en la historia (Maarten Schmidt, 1963). Líneas de emisión de Balmer notablemente ensanchadas por gas relativista girando en torno al agujero negro supermasivo.',
        x: qWave,
        y: qFlux
      },
      {
        id: 'p_cygni_wind',
        name: 'Perfil P Cygni (Viento Estelar Supergigante)',
        unit: 'angstrom',
        fluxUnit: 'Flujo Normalizado',
        restTransition: 'h_alpha',
        description: 'Perfil característico de pérdida de masa en supergigantes azules luminosas variables (LBV): absorción desplazada al azul por el viento que se acerca al observador más pico de emisión central.',
        x: pWave,
        y: pFlux
      }
    ];
  }

  return {
    TRANSITIONS,
    BENCHMARK_SPECTRA: generateBenchmarkSpectra()
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = SpectralCatalog;
}
