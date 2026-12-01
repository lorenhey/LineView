/**
 * LineView — SpectralCatalog
 * Laboratory transition reference table (radio / mm / optical) with explicit
 * provenance (NIST ASD, CDMS, JPL) and deterministic synthetic sample spectra
 * for interactive inspection in the browser.
 */

const SpectralCatalog = (() => {
  const C_M_S = SpectrumEngine.C_M_S;

  function makeRadioLine({ id, species, transition, name, restFreqMHz, type, source, notes }) {
    const restFreqHz = restFreqMHz * 1e6;
    const restWaveAngstrom = (C_M_S / restFreqHz) * 1e10;
    return {
      id,
      species,
      transition,
      name,
      band: 'radio',
      type,
      restFreqHz,
      restFreqMHz,
      restFreqGHz: restFreqMHz / 1e3,
      restWaveAngstrom,
      source,
      notes
    };
  }

  function makeOpticalLine({ id, species, transition, name, restWaveAngstrom, type, source, notes }) {
    const restFreqHz = C_M_S / (restWaveAngstrom * 1e-10);
    return {
      id,
      species,
      transition,
      name,
      band: 'optical',
      type,
      restFreqHz,
      restFreqMHz: restFreqHz / 1e6,
      restFreqGHz: restFreqHz / 1e9,
      restWaveAngstrom,
      source,
      notes
    };
  }

  // Verified reference laboratory transitions
  const TRANSITIONS = [
    // Radio, centimeter, and millimeter lines (matching src/lineview/core/lines.py)
    makeRadioLine({
      id: 'hi_21cm',
      species: 'H I',
      transition: '21 cm (F=1→0)',
      name: 'H I 21 cm',
      restFreqMHz: 1420.4057517667,
      type: 'Hiperfina',
      source: 'NIST ASD / Kramida et al.',
      notes: 'Hidrógeno atómico neutro; cinemática galáctica y medio interestelar frío.'
    }),
    makeRadioLine({
      id: 'oh_1612',
      species: 'OH',
      transition: '1612 MHz',
      name: 'OH 1612',
      restFreqMHz: 1612.23101,
      type: 'Satélite / Máser',
      source: 'CDMS',
      notes: 'Envolturas circunestelares OH/IR y remanentes de supernova.'
    }),
    makeRadioLine({
      id: 'oh_1665',
      species: 'OH',
      transition: '1665 MHz',
      name: 'OH 1665',
      restFreqMHz: 1665.40184,
      type: 'Principal / Máser',
      source: 'CDMS',
      notes: 'Regiones de formación estelar masiva y efecto Zeeman en campos magnéticos.'
    }),
    makeRadioLine({
      id: 'oh_1667',
      species: 'OH',
      transition: '1667 MHz',
      name: 'OH 1667',
      restFreqMHz: 1667.35903,
      type: 'Principal / Máser',
      source: 'CDMS',
      notes: 'Par principal de hidroxilo junto con 1665 MHz; trazador de gas molecular difuso.'
    }),
    makeRadioLine({
      id: 'oh_1720',
      species: 'OH',
      transition: '1720 MHz',
      name: 'OH 1720',
      restFreqMHz: 1720.52998,
      type: 'Satélite / Máser',
      source: 'CDMS',
      notes: 'Choques moleculares en interacciones entre remanentes de supernova y nubes.'
    }),
    makeRadioLine({
      id: 'h2o_22ghz',
      species: 'H2O',
      transition: '6(1,6)→5(2,3)',
      name: 'H2O 22 GHz',
      restFreqMHz: 22235.080,
      type: 'Rotacional / Máser',
      source: 'JPL / CDMS',
      notes: 'Máseres de vapor de agua en flujos protoestelares y discos de acreción AGN.'
    }),
    makeRadioLine({
      id: 'co13_10',
      species: '13CO',
      transition: 'J=1→0',
      name: '13CO (1-0)',
      restFreqMHz: 110201.3543,
      type: 'Rotacional',
      source: 'CDMS',
      notes: 'Isotopólogo ópticamente más delgado para densidad de columna molecular.'
    }),
    makeRadioLine({
      id: 'co_10',
      species: 'CO',
      transition: 'J=1→0',
      name: 'CO (1-0)',
      restFreqMHz: 115271.2018,
      type: 'Rotacional',
      source: 'CDMS',
      notes: 'Trazador estándar de nubes moleculares de H2 en banda de 2.6 mm.'
    }),
    makeRadioLine({
      id: 'co_21',
      species: 'CO',
      transition: 'J=2→1',
      name: 'CO (2-1)',
      restFreqMHz: 230538.0000,
      type: 'Rotacional',
      source: 'CDMS',
      notes: 'Gas molecular cálido y denso en banda submilimétrica de 1.3 mm.'
    }),

    // Optical / UV standard lines (air wavelengths, NIST ASD)
    makeOpticalLine({
      id: 'ca_k',
      species: 'Ca II',
      transition: 'K',
      name: 'Ca II K',
      restWaveAngstrom: 3933.66,
      type: 'Resonancia',
      source: 'NIST ASD',
      notes: 'Absorción fotosférica e interestelar; actividad cromosférica estelar.'
    }),
    makeOpticalLine({
      id: 'ca_h',
      species: 'Ca II',
      transition: 'H',
      name: 'Ca II H',
      restWaveAngstrom: 3968.47,
      type: 'Resonancia',
      source: 'NIST ASD',
      notes: 'Par de Fraunhofer junto a Ca II K en el violeta cercano.'
    }),
    makeOpticalLine({
      id: 'h_gamma',
      species: 'H I',
      transition: 'Balmer γ (5→2)',
      name: 'Hγ',
      restWaveAngstrom: 4340.47,
      type: 'Permitida',
      source: 'NIST ASD',
      notes: 'Serie de Balmer; diagnósticos de enrojecimiento y gravedad superficial.'
    }),
    makeOpticalLine({
      id: 'h_beta',
      species: 'H I',
      transition: 'Balmer β (4→2)',
      name: 'Hβ',
      restWaveAngstrom: 4861.33,
      type: 'Permitida',
      source: 'NIST ASD',
      notes: 'Referencia del decremento de Balmer Hα/Hβ para extinción interestelar.'
    }),
    makeOpticalLine({
      id: 'o_iii_4959',
      species: '[O III]',
      transition: '4959 Å',
      name: '[O III] 4959',
      restWaveAngstrom: 4958.91,
      type: 'Prohibida',
      source: 'NIST ASD',
      notes: 'Componente menor del doblete nebular de oxígeno doblemente ionizado.'
    }),
    makeOpticalLine({
      id: 'o_iii_5007',
      species: '[O III]',
      transition: '5007 Å',
      name: '[O III] 5007',
      restWaveAngstrom: 5006.84,
      type: 'Prohibida',
      source: 'NIST ASD',
      notes: 'Gas ionizado de alta excitación en regiones H II, nebulosas planetarias y AGN.'
    }),
    makeOpticalLine({
      id: 'mg_b1',
      species: 'Mg I',
      transition: 'b1',
      name: 'Mg I b1',
      restWaveAngstrom: 5183.60,
      type: 'Absorción',
      source: 'NIST ASD',
      notes: 'Triplete de magnesio en atmósferas estelares de tipo solar y tardío.'
    }),
    makeOpticalLine({
      id: 'he_i_5876',
      species: 'He I',
      transition: 'D3',
      name: 'He I 5876',
      restWaveAngstrom: 5875.62,
      type: 'Permitida',
      source: 'NIST ASD',
      notes: 'Recombinación de helio neutro en gas nebular y cromosferas.'
    }),
    makeOpticalLine({
      id: 'na_d2',
      species: 'Na I',
      transition: 'D2',
      name: 'Na I D2',
      restWaveAngstrom: 5889.95,
      type: 'Resonancia',
      source: 'NIST ASD',
      notes: 'Doblete de sodio de Fraunhofer; atmósferas estelares y absorción ISM fría.'
    }),
    makeOpticalLine({
      id: 'na_d1',
      species: 'Na I',
      transition: 'D1',
      name: 'Na I D1',
      restWaveAngstrom: 5895.92,
      type: 'Resonancia',
      source: 'NIST ASD',
      notes: 'Segunda componente del doblete resonante de sodio neutro.'
    }),
    makeOpticalLine({
      id: 'n_ii_6548',
      species: '[N II]',
      transition: '6548 Å',
      name: '[N II] 6548',
      restWaveAngstrom: 6548.05,
      type: 'Prohibida',
      source: 'NIST ASD',
      notes: 'Componente azul del doblete nebular de nitrógeno ionizado.'
    }),
    makeOpticalLine({
      id: 'h_alpha',
      species: 'H I',
      transition: 'Balmer α (3→2)',
      name: 'Hα',
      restWaveAngstrom: 6562.81,
      type: 'Permitida',
      source: 'NIST ASD',
      notes: 'Principal línea óptica de recombinación de hidrógeno ionizado.'
    }),
    makeOpticalLine({
      id: 'n_ii_6583',
      species: '[N II]',
      transition: '6583 Å',
      name: '[N II] 6583',
      restWaveAngstrom: 6583.45,
      type: 'Prohibida',
      source: 'NIST ASD',
      notes: 'Razón [N II]/Hα para diagnóstico BPT y metalicidad nebular.'
    }),
    makeOpticalLine({
      id: 's_ii_6716',
      species: '[S II]',
      transition: '6716 Å',
      name: '[S II] 6716',
      restWaveAngstrom: 6716.44,
      type: 'Prohibida',
      source: 'NIST ASD',
      notes: 'Junto con [S II] 6731 permite estimar densidad electrónica nebular.'
    }),
    makeOpticalLine({
      id: 's_ii_6731',
      species: '[S II]',
      transition: '6731 Å',
      name: '[S II] 6731',
      restWaveAngstrom: 6730.82,
      type: 'Prohibida',
      source: 'NIST ASD',
      notes: 'Segunda componente del doblete diagnóstico de azufre ionizado.'
    })
  ];

  /**
   * Deterministic Mulberry32 PRNG so synthetic examples are 100% reproducible.
   */
  function createRng(seed) {
    let a = seed >>> 0;
    return function next() {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296.0;
    };
  }

  function gaussianNoise(rng) {
    // Box-Muller transform
    const u1 = Math.max(1e-9, rng());
    const u2 = rng();
    return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  }

  function generateSampleSpectra() {
    const samples = [];

    // 1. H I 21 cm Galactic Plane (Default — radio astronomy primary focus)
    {
      const rng = createRng(1420405);
      const n = 700;
      const x = new Array(n);
      const y = new Array(n);
      for (let i = 0; i < n; i++) {
        const nu = 1419.65 + (i / (n - 1)) * 1.50; // MHz
        let tb = 2.4 + 0.18 * (nu - 1420.4) + 0.22 * gaussianNoise(rng);
        // Local arm (~0 km/s -> 1420.4058 MHz)
        tb += 34.5 * Math.exp(-0.5 * Math.pow((nu - 1420.4058) / 0.048, 2));
        // Sagittarius arm (~+35 km/s -> 1420.240 MHz)
        tb += 17.8 * Math.exp(-0.5 * Math.pow((nu - 1420.240) / 0.062, 2));
        // Perseus arm (~-48 km/s -> 1420.633 MHz)
        tb += 11.4 * Math.exp(-0.5 * Math.pow((nu - 1420.633) / 0.055, 2));
        x[i] = nu;
        y[i] = tb;
      }
      samples.push({
        id: 'hi_galactic_plane',
        name: '[Sintético] H I 21 cm — Plano Galáctico l=45° (1420.4 MHz)',
        isSynthetic: true,
        target: 'Plano Galáctico l=45° (sintético)',
        unit: 'mhz',
        fluxUnit: 'K',
        frame: 'LSRK (sintético)',
        defaultDoppler: 'radio',
        restTransitionId: 'hi_21cm',
        defaultRoi: [1420.29, 1420.52],
        description: 'Perfil sintético de emisión H I 21 cm con tres componentes cinemáticas (brazos Local, Sagitario y Perseo) sobre una línea base suavemente inclinada.',
        x,
        y
      });
    }

    // 2. OH 1665 / 1667 MHz Maser Pair
    {
      const rng = createRng(16651667);
      const n = 800;
      const x = new Array(n);
      const y = new Array(n);
      for (let i = 0; i < n; i++) {
        const nu = 1664.90 + (i / (n - 1)) * 3.00; // MHz
        let flux = 0.35 + 0.09 * gaussianNoise(rng);
        // OH 1665.4018 MHz + secondary velocity component
        flux += 12.6 * Math.exp(-0.5 * Math.pow((nu - 1665.402) / 0.022, 2));
        flux += 4.2 * Math.exp(-0.5 * Math.pow((nu - 1665.485) / 0.018, 2));
        // OH 1667.3590 MHz
        flux += 8.9 * Math.exp(-0.5 * Math.pow((nu - 1667.359) / 0.025, 2));
        x[i] = nu;
        y[i] = flux;
      }
      samples.push({
        id: 'oh_maser_pair',
        name: '[Sintético] OH 1665 / 1667 MHz — Región de máseres',
        isSynthetic: true,
        target: 'Región H II ultracompacta (sintético)',
        unit: 'mhz',
        fluxUnit: 'Jy',
        frame: 'TOPOCENT (sintético)',
        defaultDoppler: 'radio',
        restTransitionId: 'oh_1665',
        defaultRoi: [1665.30, 1665.54],
        description: 'Doble banda sintética centrada en las líneas principales de OH (1665.402 y 1667.359 MHz) con picos angostos característicos de emisión máser.',
        x,
        y
      });
    }

    // 3. CO (J=1->0) Molecular Cloud
    {
      const rng = createRng(115271);
      const n = 600;
      const x = new Array(n);
      const y = new Array(n);
      for (let i = 0; i < n; i++) {
        const nu = 115.220 + (i / (n - 1)) * 0.100; // GHz
        let ta = 0.15 + 0.08 * gaussianNoise(rng);
        // Slightly shifted cloud at v_radio ~ +12 km/s => nu ~ 115.2666 GHz
        ta += 9.8 * Math.exp(-0.5 * Math.pow((nu - 115.2666) / 0.0028, 2));
        // Wing component at v_radio ~ -8 km/s => nu ~ 115.2743 GHz
        ta += 3.1 * Math.exp(-0.5 * Math.pow((nu - 115.2743) / 0.0042, 2));
        x[i] = nu;
        y[i] = ta;
      }
      samples.push({
        id: 'co_10_cloud',
        name: '[Sintético] CO J=1→0 — Nube molecular (115.271 GHz)',
        isSynthetic: true,
        target: 'Nube molecular oscura (sintético)',
        unit: 'ghz',
        fluxUnit: 'K',
        frame: 'LSRK (sintético)',
        defaultDoppler: 'radio',
        restTransitionId: 'co_10',
        defaultRoi: [115.255, 115.285],
        description: 'Espectro milimétrico sintético de CO (J=1→0) con núcleo principal desplazado unos +12 km/s y ala secundaria.',
        x,
        y
      });
    }

    // 4. M42 Orion Nebula Optical Complex
    {
      const rng = createRng(656281);
      const n = 750;
      const x = new Array(n);
      const y = new Array(n);
      for (let i = 0; i < n; i++) {
        const w = 6525.0 + (i / (n - 1)) * 225.0; // Å
        let f = 1.0 + 0.04 * gaussianNoise(rng);
        f += 14.5 * Math.exp(-0.5 * Math.pow((w - 6562.81) / 1.15, 2));
        f += 4.8 * Math.exp(-0.5 * Math.pow((w - 6583.45) / 1.05, 2));
        f += 1.6 * Math.exp(-0.5 * Math.pow((w - 6548.05) / 1.05, 2));
        f += 2.2 * Math.exp(-0.5 * Math.pow((w - 6716.44) / 1.05, 2));
        f += 1.8 * Math.exp(-0.5 * Math.pow((w - 6730.82) / 1.05, 2));
        x[i] = w;
        y[i] = f;
      }
      samples.push({
        id: 'm42_emission',
        name: '[Sintético] M42 Nebulosa de Orión — Hα + [N II] + [S II]',
        isSynthetic: true,
        target: 'M42 (sintético)',
        unit: 'angstrom',
        fluxUnit: 'Flujo rel.',
        frame: 'UNKNOWN',
        defaultDoppler: 'optical',
        restTransitionId: 'h_alpha',
        defaultRoi: [6556.0, 6570.0],
        description: 'Complejo óptico sintético en la región roja (6525–6750 Å) con Hα y dobletes prohibidos [N II] y [S II].',
        x,
        y
      });
    }

    // 5. Solar Fraunhofer Na I D1 & D2 Absorption Doublet
    {
      const rng = createRng(588995);
      const n = 500;
      const x = new Array(n);
      const y = new Array(n);
      for (let i = 0; i < n; i++) {
        const w = 5885.0 + (i / (n - 1)) * 15.0; // Å
        let f = 100.0 + 0.5 * gaussianNoise(rng);
        f -= 72.0 * Math.exp(-0.5 * Math.pow((w - 5889.95) / 0.36, 2));
        f -= 54.0 * Math.exp(-0.5 * Math.pow((w - 5895.92) / 0.36, 2));
        x[i] = w;
        y[i] = f;
      }
      samples.push({
        id: 'solar_fraunhofer',
        name: '[Sintético] Sol — Doblete de absorción Na I D1 & D2',
        isSynthetic: true,
        target: 'Sol (sintético)',
        unit: 'angstrom',
        fluxUnit: '% cont.',
        frame: 'TOPOCENT (sintético)',
        defaultDoppler: 'optical',
        restTransitionId: 'na_d2',
        defaultRoi: [5888.2, 5891.8],
        description: 'Perfil sintético de absorción fotosférica de sodio neutro (5889.95 y 5895.92 Å) para probar ancho equivalente positivo y ajuste gaussiano en absorción.',
        x,
        y
      });
    }

    // 6. Quasar 3C 273 (z = 0.1583)
    {
      const rng = createRng(32731583);
      const n = 800;
      const x = new Array(n);
      const y = new Array(n);
      const zQ = 0.1583;
      for (let i = 0; i < n; i++) {
        const w = 5200.0 + (i / (n - 1)) * 3000.0; // Å
        let cont = 10.0 * Math.pow(w / 6000.0, -1.2) + 0.12 * gaussianNoise(rng);
        cont += 4.5 * Math.exp(-0.5 * Math.pow((w - 4861.33 * (1 + zQ)) / 42.0, 2));
        cont += 3.8 * Math.exp(-0.5 * Math.pow((w - 5006.84 * (1 + zQ)) / 6.5, 2));
        cont += 15.5 * Math.exp(-0.5 * Math.pow((w - 6562.81 * (1 + zQ)) / 62.0, 2));
        x[i] = w;
        y[i] = cont;
      }
      samples.push({
        id: 'quasar_3c273',
        name: '[Sintético] Cuásar 3C 273 (z = 0.1583)',
        isSynthetic: true,
        target: '3C 273 (sintético)',
        unit: 'angstrom',
        fluxUnit: '10⁻¹⁵ erg/s/cm²/Å',
        frame: 'UNKNOWN',
        defaultDoppler: 'relativistic',
        restTransitionId: 'h_alpha',
        defaultRoi: [7410.0, 7790.0],
        description: 'Espectro óptico sintético con corrimiento al rojo cosmológico z = 0.1583; ajustá el deslizador de redshift para alinear Hβ, [O III] y Hα.',
        x,
        y
      });
    }

    return samples;
  }

  function findById(id) {
    return TRANSITIONS.find(t => t.id === id) || null;
  }

  return {
    TRANSITIONS,
    SAMPLE_SPECTRA: generateSampleSpectra(),
    findById
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = SpectralCatalog;
}
