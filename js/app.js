/**
 * LineView — Main Web Application Controller
 * Open-first spectral viewer: drag & drop CSV/TSV/TXT files or load synthetic
 * reference spectra, inspect axis units, Doppler conventions, reference frame,
 * catalog overlays, ROI measurements, polynomial baseline, Gaussian fit, and export.
 */

document.addEventListener('DOMContentLoaded', () => {
  // --- Theme Controller: System (default) / Dark / Light ---
  const THEME_STORAGE_KEY = 'lineview-theme';
  const themeButtons = document.querySelectorAll('.theme-btn[data-theme-choice]');
  const darkMediaQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function readThemePreference() {
    let saved = null;
    try { saved = localStorage.getItem(THEME_STORAGE_KEY); } catch (e) {}
    return (saved === 'dark' || saved === 'light' || saved === 'system') ? saved : 'system';
  }

  function resolveTheme(pref) {
    if (pref === 'dark' || pref === 'light') return pref;
    return (darkMediaQuery && darkMediaQuery.matches) ? 'dark' : 'light';
  }

  function applyThemePreference(pref, persist = true) {
    const normalized = (pref === 'dark' || pref === 'light' || pref === 'system') ? pref : 'system';
    const resolved = resolveTheme(normalized);
    document.documentElement.setAttribute('data-theme', resolved);
    document.documentElement.setAttribute('data-theme-pref', normalized);
    themeButtons.forEach(btn => {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-theme-choice') === normalized ? 'true' : 'false');
    });
    if (persist) {
      try { localStorage.setItem(THEME_STORAGE_KEY, normalized); } catch (e) {}
    }
    if (typeof Plotter !== 'undefined' && typeof Plotter.setTheme === 'function') {
      Plotter.setTheme(resolved);
    }
  }

  themeButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      applyThemePreference(btn.getAttribute('data-theme-choice'), true);
    });
  });

  if (darkMediaQuery) {
    const onSystemThemeChange = () => {
      if (readThemePreference() === 'system') {
        applyThemePreference('system', false);
      }
    };
    if (typeof darkMediaQuery.addEventListener === 'function') {
      darkMediaQuery.addEventListener('change', onSystemThemeChange);
    } else if (typeof darkMediaQuery.addListener === 'function') {
      darkMediaQuery.addListener(onSystemThemeChange);
    }
  }

  const state = {
    sourceName: '',
    isSynthetic: true,
    target: 'UNKNOWN',
    frame: 'UNKNOWN',
    description: '',
    rawX: [],
    rawY: [],
    originalUnit: 'mhz',
    unitOverride: null, // null when using detected/sample unit
    fluxUnit: 'K',
    displayUnit: 'mhz',
    doppler: 'radio',
    restMode: 'catalog', // 'none' | 'catalog' | 'manual' | 'file'
    restLineId: 'hi_21cm',
    restFreqHz: null,
    restSourceLabel: 'Ninguna',
    redshift: 0.0,
    showMarkers: true,
    catalogBandFilter: 'all',
    enabledTransitionIds: new Set(SpectralCatalog.TRANSITIONS.map(t => t.id)),

    currentX: [],
    currentY: [],
    continuum: null,
    continuumInfo: null,
    roi: null,
    lastMeasurement: null,
    fitResult: null,
    visibleLines: []
  };

  // DOM References
  const el = {
    dropTarget: document.getElementById('workspace-drop-area'),
    fileInput: document.getElementById('spectrum-file-input'),
    btnOpenFile: document.getElementById('btn-open-file'),
    sampleSelect: document.getElementById('spectrum-preset-select'),

    metaSource: document.getElementById('meta-source'),
    metaChannels: document.getElementById('meta-channels'),
    metaUnitStatus: document.getElementById('meta-unit-status'),
    metaFrame: document.getElementById('meta-frame'),
    metaDesc: document.getElementById('spectrum-description'),

    unitOverrideWrap: document.getElementById('unit-override-wrap'),
    unitOverrideSelect: document.getElementById('unit-override-select'),
    unitOverrideNotice: document.getElementById('unit-override-notice'),

    displayUnitSelect: document.getElementById('axis-unit-select'),
    dopplerRadios: document.querySelectorAll('input[name="doppler-convention"]'),
    restSelect: document.getElementById('rest-line-select'),
    manualRestWrap: document.getElementById('manual-rest-wrap'),
    manualRestInput: document.getElementById('manual-rest-mhz'),
    restSourceDisplay: document.getElementById('rest-source-display'),
    axisNotice: document.getElementById('axis-notice'),

    axisDeclaration: document.getElementById('axis-declaration'),
    plotContainer: document.getElementById('plot-container'),
    btnZoomRoi: document.getElementById('btn-zoom-roi'),
    btnResetZoom: document.getElementById('btn-reset-zoom'),
    btnExportSvg: document.getElementById('btn-export-svg'),

    readoutChannel: document.getElementById('ro-channel'),
    readoutX: document.getElementById('ro-x'),
    readoutFreq: document.getElementById('ro-freq'),
    readoutVel: document.getElementById('ro-vel'),
    readoutY: document.getElementById('ro-y'),
    readoutNearest: document.getElementById('ro-nearest'),

    polyOrderSelect: document.getElementById('continuum-poly-order'),
    btnSubContinuum: document.getElementById('btn-sub-continuum'),
    btnResetContinuum: document.getElementById('btn-reset-continuum'),
    baselineStatus: document.getElementById('baseline-status'),

    btnFitGaussian: document.getElementById('btn-fit-gaussian'),
    btnClearFit: document.getElementById('btn-clear-fit'),
    fitNotice: document.getElementById('fit-notice'),

    toggleMarkers: document.getElementById('toggle-markers'),
    bandFilterSelect: document.getElementById('catalog-band-filter'),
    redshiftSlider: document.getElementById('slider-redshift'),
    redshiftInput: document.getElementById('input-redshift'),
    btnResetRedshift: document.getElementById('btn-reset-redshift'),
    visibleLinesCount: document.getElementById('visible-lines-count'),

    measurementsBody: document.getElementById('measurements-table-body'),
    btnExportCsv: document.getElementById('btn-export-csv'),
    btnExportJson: document.getElementById('btn-export-json'),
    fitResultsSection: document.getElementById('fit-results-section'),
    fitResultsBody: document.getElementById('fit-results-body'),

    catalogTableBody: document.getElementById('catalog-table-body'),
    btnCatAll: document.getElementById('btn-cat-all'),
    btnCatNone: document.getElementById('btn-cat-none')
  };

  function effectiveRawUnit() {
    return state.unitOverride || state.originalUnit || 'unknown';
  }

  function showNotice(node, message) {
    if (!node) return;
    if (!message) {
      node.textContent = '';
      node.hidden = true;
    } else {
      node.textContent = message;
      node.hidden = false;
    }
  }

  function formatNum(val, decimals = 4) {
    if (!Number.isFinite(val)) return '—';
    if (Math.abs(val) >= 1e7 || (Math.abs(val) > 0 && Math.abs(val) < 1e-4)) {
      return val.toExponential(3);
    }
    return val.toFixed(decimals);
  }

  // --- Initialize Selects & Catalog Table ---

  function populateSampleSelect() {
    el.sampleSelect.innerHTML = '';
    SpectralCatalog.SAMPLE_SPECTRA.forEach(s => {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = s.name;
      el.sampleSelect.appendChild(opt);
    });
  }

  function populateRestSelect() {
    el.restSelect.innerHTML = '';

    const optNone = document.createElement('option');
    optNone.value = '__none__';
    optNone.textContent = 'Ninguna (sin frecuencia de reposo)';
    el.restSelect.appendChild(optNone);

    const optManual = document.createElement('option');
    optManual.value = '__manual__';
    optManual.textContent = 'Valor manual en MHz...';
    el.restSelect.appendChild(optManual);

    const grpRadio = document.createElement('optgroup');
    grpRadio.label = 'Radio / milimétricas';
    const grpOptical = document.createElement('optgroup');
    grpOptical.label = 'Óptico / UV';

    SpectralCatalog.TRANSITIONS.forEach(tr => {
      const opt = document.createElement('option');
      opt.value = tr.id;
      if (tr.band === 'radio') {
        opt.textContent = `${tr.name} — ${tr.restFreqMHz >= 10000 ? `${tr.restFreqGHz.toFixed(4)} GHz` : `${tr.restFreqMHz.toFixed(4)} MHz`}`;
        grpRadio.appendChild(opt);
      } else {
        opt.textContent = `${tr.name} — ${tr.restWaveAngstrom.toFixed(2)} Å`;
        grpOptical.appendChild(opt);
      }
    });

    el.restSelect.appendChild(grpRadio);
    el.restSelect.appendChild(grpOptical);
  }

  function buildCatalogTable() {
    el.catalogTableBody.innerHTML = '';
    SpectralCatalog.TRANSITIONS.forEach(tr => {
      const row = document.createElement('tr');
      row.dataset.band = tr.band;
      const checked = state.enabledTransitionIds.has(tr.id) ? 'checked' : '';
      const freqStr = tr.band === 'radio'
        ? (tr.restFreqMHz >= 10000 ? `${tr.restFreqGHz.toFixed(5)} GHz` : `${tr.restFreqMHz.toFixed(5)} MHz`)
        : `${(tr.restFreqGHz / 1e3).toFixed(3)} THz`;
      const waveStr = tr.band === 'radio'
        ? (tr.restWaveAngstrom >= 1e8 ? `${(tr.restWaveAngstrom / 1e8).toFixed(3)} cm` : `${(tr.restWaveAngstrom / 1e7).toFixed(3)} mm`)
        : `${tr.restWaveAngstrom.toFixed(2)} Å`;

      row.innerHTML = `
        <td class="col-check">
          <input type="checkbox" class="cat-toggle" data-id="${tr.id}" aria-label="Mostrar ${tr.name}" ${checked}>
        </td>
        <td><strong>${tr.species}</strong> ${tr.transition}</td>
        <td class="num">${freqStr}</td>
        <td class="num">${waveStr}</td>
        <td>${tr.band === 'radio' ? 'Radio/mm' : 'Óptico'} · ${tr.type}</td>
        <td>${tr.source}</td>
        <td class="col-notes">${tr.notes}</td>
        <td class="col-action">
          <button type="button" class="btn-small btn-use-rest" data-id="${tr.id}">Usar reposo</button>
        </td>
      `;

      row.querySelector('.cat-toggle').addEventListener('change', (e) => {
        if (e.target.checked) state.enabledTransitionIds.add(tr.id);
        else state.enabledTransitionIds.delete(tr.id);
        updateMarkersOnPlot();
      });

      row.querySelector('.btn-use-rest').addEventListener('click', () => {
        setRestFromCatalog(tr.id);
        document.getElementById('espectro').scrollIntoView({ behavior: 'smooth', block: 'start' });
      });

      el.catalogTableBody.appendChild(row);
    });
  }

  function activeTransitions() {
    return SpectralCatalog.TRANSITIONS.filter(tr => {
      if (!state.enabledTransitionIds.has(tr.id)) return false;
      if (state.catalogBandFilter !== 'all' && tr.band !== state.catalogBandFilter) return false;
      return true;
    });
  }

  // --- Rest Frequency Handling ---

  function setRestNone() {
    state.restMode = 'none';
    state.restLineId = null;
    state.restFreqHz = null;
    state.restSourceLabel = 'Ninguna';
    el.restSelect.value = '__none__';
    el.manualRestWrap.hidden = true;
    refreshAfterAxisChange();
  }

  function setRestFromCatalog(lineId) {
    const tr = SpectralCatalog.findById(lineId);
    if (!tr) {
      setRestNone();
      return;
    }
    state.restMode = 'catalog';
    state.restLineId = tr.id;
    state.restFreqHz = tr.restFreqHz;
    state.restSourceLabel = `catálogo: ${tr.name} (${tr.source})`;
    el.restSelect.value = tr.id;
    el.manualRestWrap.hidden = true;
    refreshAfterAxisChange();
  }

  function setRestFromFile(freqHz, label = 'file metadata') {
    state.restMode = 'file';
    state.restLineId = null;
    state.restFreqHz = freqHz;
    state.restSourceLabel = label;
    el.restSelect.value = '__manual__';
    el.manualRestWrap.hidden = false;
    el.manualRestInput.value = (freqHz / 1e6).toFixed(6);
    refreshAfterAxisChange();
  }

  function setRestManual(freqMHz) {
    if (!Number.isFinite(freqMHz) || freqMHz <= 0) {
      state.restMode = 'none';
      state.restFreqHz = null;
      state.restSourceLabel = 'valor manual inválido';
    } else {
      state.restMode = 'manual';
      state.restLineId = null;
      state.restFreqHz = freqMHz * 1e6;
      state.restSourceLabel = 'ingresado por el usuario';
    }
    refreshAfterAxisChange();
  }

  function updateRestDisplay() {
    if (state.restFreqHz && state.restFreqHz > 0) {
      const fStr = SpectrumEngine.formatFreqHz(state.restFreqHz);
      const waveA = (SpectrumEngine.C_M_S / state.restFreqHz) * 1e10;
      const wStr = waveA < 1e5 ? `${waveA.toFixed(2)} Å` : `${(waveA / 1e8).toFixed(3)} cm`;
      el.restSourceDisplay.textContent = `Reposo: ${fStr} (${wStr}) · Origen: ${state.restSourceLabel}`;
    } else {
      el.restSourceDisplay.textContent = 'Reposo: NO DEFINIDA · Origen: ninguno';
    }
  }

  // --- Spectrum Loading & Axis Transformation ---

  function loadSpectrumRecord(rec) {
    state.sourceName = rec.sourceName;
    state.isSynthetic = Boolean(rec.isSynthetic);
    state.target = rec.target || 'UNKNOWN';
    state.frame = rec.frame || 'UNKNOWN';
    state.description = rec.description || '';
    state.rawX = rec.x.slice();
    state.rawY = rec.y.slice();
    state.originalUnit = rec.unit || 'unknown';
    state.unitOverride = null;
    state.fluxUnit = rec.fluxUnit || 'sin unidad';
    state.displayUnit = state.originalUnit;
    state.doppler = rec.defaultDoppler || 'radio';
    state.continuum = null;
    state.continuumInfo = null;
    state.fitResult = null;
    state.roi = null;
    state.redshift = 0.0;

    // Sync Doppler radio UI
    el.dopplerRadios.forEach(r => { r.checked = (r.value === state.doppler); });
    el.redshiftSlider.value = '0';
    el.redshiftInput.value = '0.0000';

    // Sync rest frequency
    if (rec.fileRestFreqHz && rec.fileRestFreqHz > 0) {
      state.restMode = 'file';
      state.restLineId = null;
      state.restFreqHz = rec.fileRestFreqHz;
      state.restSourceLabel = 'metadatos del archivo';
      el.restSelect.value = '__manual__';
      el.manualRestWrap.hidden = false;
      el.manualRestInput.value = (rec.fileRestFreqHz / 1e6).toFixed(6);
    } else if (rec.restTransitionId) {
      const tr = SpectralCatalog.findById(rec.restTransitionId);
      if (tr) {
        state.restMode = 'catalog';
        state.restLineId = tr.id;
        state.restFreqHz = tr.restFreqHz;
        state.restSourceLabel = `catálogo: ${tr.name} (${tr.source})`;
        el.restSelect.value = tr.id;
        el.manualRestWrap.hidden = true;
      }
    } else {
      state.restMode = 'none';
      state.restLineId = null;
      state.restFreqHz = null;
      state.restSourceLabel = 'Ninguna';
      el.restSelect.value = '__none__';
      el.manualRestWrap.hidden = true;
    }

    // Unit override section: visible whenever raw unit is UNKNOWN or user wants to override uploaded file
    el.unitOverrideSelect.value = state.originalUnit;
    el.unitOverrideWrap.hidden = state.isSynthetic;
    showNotice(
      el.unitOverrideNotice,
      state.originalUnit === 'unknown'
        ? 'Unidad espectral UNKNOWN: asigná la unidad del archivo arriba para habilitar conversiones físicas.'
        : ''
    );

    recomputeDisplayAxis(rec.defaultRoi || null);
  }

  function recomputeDisplayAxis(preferredRoiInCurrentUnit = null) {
    const rawUnit = effectiveRawUnit();
    showNotice(el.axisNotice, '');
    showNotice(el.fitNotice, '');

    if (rawUnit === 'unknown') {
      state.displayUnit = 'unknown';
      state.currentX = state.rawX.slice();
      state.currentY = state.rawY.slice();
      el.displayUnitSelect.value = 'unknown';
    } else {
      if (state.displayUnit === 'unknown') {
        state.displayUnit = rawUnit;
      }
      if (SpectrumEngine.isVelocityUnit(state.displayUnit) && (!state.restFreqHz || state.restFreqHz <= 0)) {
        showNotice(el.axisNotice, 'Velocity conversion unavailable: no rest frequency selected.');
        // Keep displaying in rawUnit rather than inventing a rest frequency
        state.displayUnit = rawUnit;
        el.displayUnitSelect.value = rawUnit;
      }
      try {
        state.currentX = SpectrumEngine.convertAxis(
          state.rawX,
          rawUnit,
          state.displayUnit,
          state.restFreqHz,
          state.doppler
        );
        state.currentY = state.rawY.slice();
      } catch (err) {
        showNotice(el.axisNotice, err.message);
        state.displayUnit = rawUnit;
        el.displayUnitSelect.value = rawUnit;
        state.currentX = state.rawX.slice();
        state.currentY = state.rawY.slice();
      }
    }

    el.displayUnitSelect.value = state.displayUnit;

    state.continuum = null;
    state.continuumInfo = null;
    state.fitResult = null;
    if (el.baselineStatus) el.baselineStatus.textContent = 'Sin continuo ajustado.';
    if (el.fitResultsSection) el.fitResultsSection.hidden = true;

    updateMetadataBar();
    updateRestDisplay();
    updateAxisDeclaration();

    Plotter.setData(state.currentX, state.currentY, {
      unit: state.displayUnit,
      fluxUnit: state.fluxUnit,
      restFreqHz: state.restFreqHz,
      doppler: state.doppler,
      frame: state.frame,
      title: state.sourceName
    });

    updateMarkersOnPlot();

    // Set ROI (preferred or centered around strongest deviation)
    if (preferredRoiInCurrentUnit) {
      state.roi = preferredRoiInCurrentUnit;
      Plotter.setROI(state.roi);
      updateMeasurements();
    } else if (state.currentX.length >= 5) {
      const autoRoi = guessInitialRoi(state.currentX, state.currentY);
      state.roi = autoRoi;
      Plotter.setROI(state.roi);
      updateMeasurements();
    } else {
      state.roi = null;
      clearMeasurements();
    }
  }

  function guessInitialRoi(x, y) {
    let minX = Infinity, maxX = -Infinity;
    let sumY = 0;
    for (let i = 0; i < x.length; i++) {
      if (x[i] < minX) minX = x[i];
      if (x[i] > maxX) maxX = x[i];
      sumY += y[i];
    }
    const meanY = sumY / x.length;
    let extIdx = 0;
    let maxDev = -1;
    for (let i = 0; i < y.length; i++) {
      const dev = Math.abs(y[i] - meanY);
      if (dev > maxDev) {
        maxDev = dev;
        extIdx = i;
      }
    }
    const halfW = (maxX - minX) * 0.08;
    const cx = x[extIdx];
    return [Math.max(minX, cx - halfW), Math.min(maxX, cx + halfW)];
  }

  function refreshAfterAxisChange() {
    // Try to map current ROI to the new axis so user doesn't lose selection
    const prevRoi = state.roi;
    const prevUnit = state.displayUnit;
    recomputeDisplayAxis(null);
    if (prevRoi && prevUnit !== 'unknown' && state.displayUnit !== 'unknown') {
      // If unit didn't change (e.g., only rest frequency changed while in MHz), restore ROI
      if (prevUnit === state.displayUnit) {
        state.roi = prevRoi;
        Plotter.setROI(state.roi);
        updateMeasurements();
      }
    }
  }

  function updateMetadataBar() {
    el.metaSource.textContent = state.isSynthetic
      ? state.sourceName
      : `${state.sourceName} (archivo local)`;
    el.metaChannels.textContent = `${state.rawX.length} canales`;
    if (state.unitOverride && state.unitOverride !== state.originalUnit) {
      el.metaUnitStatus.textContent = `${SpectrumEngine.unitLabel(state.unitOverride)} (override usuario; original: ${SpectrumEngine.unitLabel(state.originalUnit)})`;
    } else {
      el.metaUnitStatus.textContent = state.originalUnit === 'unknown'
        ? 'UNKNOWN (asignar en panel)'
        : `${SpectrumEngine.unitLabel(state.originalUnit)} (origen)`;
    }
    el.metaFrame.textContent = state.frame;
    el.metaDesc.textContent = state.description;
  }

  function updateAxisDeclaration() {
    const meta = SpectrumEngine.unitMeta(state.displayUnit);
    const parts = [];
    if (state.displayUnit === 'unknown') {
      parts.push('Eje: Coordenada sin unidad [UNKNOWN]');
    } else if (SpectrumEngine.isVelocityUnit(state.displayUnit)) {
      parts.push(`Eje: Velocidad radial [${meta.label}]`);
      parts.push(`Convención: ${state.doppler}`);
      parts.push(`Reposo: ${state.restFreqHz ? SpectrumEngine.formatFreqHz(state.restFreqHz) : 'NONE'}`);
    } else {
      parts.push(`Eje: ${meta.axisName} [${meta.label}]`);
      if (state.restFreqHz) {
        parts.push(`Reposo: ${SpectrumEngine.formatFreqHz(state.restFreqHz)} (${state.doppler})`);
      } else {
        parts.push('Reposo: NONE');
      }
    }
    parts.push(`Frame: ${state.frame}`);
    el.axisDeclaration.textContent = parts.join('  |  ');
  }

  function updateMarkersOnPlot() {
    Plotter.setTransitions(activeTransitions(), state.redshift, state.showMarkers);
  }

  // --- Cursor Instrument Readout ---

  function updateCursorReadout(pt) {
    if (!pt) {
      el.readoutChannel.textContent = '—';
      el.readoutX.textContent = '—';
      el.readoutFreq.textContent = '—';
      el.readoutVel.textContent = '—';
      el.readoutY.textContent = '—';
      el.readoutNearest.textContent = '—';
      return;
    }

    const uMeta = SpectrumEngine.unitMeta(state.displayUnit);
    el.readoutChannel.textContent = `#${pt.channel}`;
    el.readoutX.textContent = `${formatNum(pt.x, uMeta.decimals)} ${uMeta.label}`;
    el.readoutY.textContent = `${formatNum(pt.y, 4)} ${state.fluxUnit}`;

    if (state.displayUnit === 'unknown') {
      el.readoutFreq.textContent = 'UNKNOWN';
      el.readoutVel.textContent = 'UNKNOWN';
      el.readoutNearest.textContent = '—';
      return;
    }

    const freqHz = SpectrumEngine.valueToFreqHz(pt.x, state.displayUnit, state.restFreqHz, state.doppler);
    el.readoutFreq.textContent = SpectrumEngine.formatFreqHz(freqHz);

    if (state.restFreqHz && state.restFreqHz > 0) {
      const vKmS = SpectrumEngine.freqHzToVelocityKmS(freqHz, state.restFreqHz, state.doppler);
      if (Number.isFinite(vKmS)) {
        const sign = vKmS > 0 ? '+' : '';
        el.readoutVel.textContent = `${sign}${vKmS.toFixed(2)} km/s (${state.doppler})`;
      } else {
        el.readoutVel.textContent = '—';
      }
    } else {
      el.readoutVel.textContent = 'sin reposo';
    }

    // Nearest visible catalog line
    if (state.visibleLines.length > 0) {
      let best = null;
      let bestDist = Infinity;
      for (let i = 0; i < state.visibleLines.length; i++) {
        const d = Math.abs(state.visibleLines[i].coord - pt.x);
        if (d < bestDist) {
          bestDist = d;
          best = state.visibleLines[i];
        }
      }
      if (best) {
        const delta = pt.x - best.coord;
        const sign = delta >= 0 ? '+' : '';
        el.readoutNearest.textContent = `${best.tr.name} (Δ ${sign}${formatNum(delta, Math.min(uMeta.decimals, 3))} ${uMeta.label})`;
      } else {
        el.readoutNearest.textContent = '—';
      }
    } else {
      el.readoutNearest.textContent = 'ninguna en banda';
    }
  }

  // --- ROI Measurements & Gaussian Fit ---

  function updateMeasurements() {
    if (!state.roi) {
      clearMeasurements();
      return;
    }

    const m = SpectrumEngine.measureRegion(state.currentX, state.currentY, state.roi[0], state.roi[1], {
      continuumY: state.continuum,
      unit: state.displayUnit,
      restFreqHz: state.restFreqHz,
      doppler: state.doppler
    });

    if (!m) {
      clearMeasurements('La región seleccionada contiene menos de 3 canales.');
      return;
    }

    state.lastMeasurement = m;
    const uMeta = SpectrumEngine.unitMeta(state.displayUnit);
    const dec = uMeta.decimals;
    const uLbl = uMeta.label;
    const fLbl = state.fluxUnit;
    const areaUnit = state.displayUnit === 'unknown' ? fLbl : `${fLbl}·${uLbl}`;

    const velRow = m.radialVelocityKmS !== null
      ? `<tr>
          <td>Velocidad radial Doppler (convención ${state.doppler})</td>
          <td class="num">${m.radialVelocityKmS >= 0 ? '+' : ''}${m.radialVelocityKmS.toFixed(2)} km/s</td>
        </tr>
        <tr>
          <td>Ancho en velocidad (FWHM<sub>v</sub> / σ<sub>v</sub>)</td>
          <td class="num">${m.fwhmKmS.toFixed(2)} / ${m.velocityDispersionKmS.toFixed(2)} km/s</td>
        </tr>`
      : `<tr>
          <td>Velocidad radial Doppler</td>
          <td class="num muted">${state.displayUnit === 'unknown' ? 'No disponible (unidad UNKNOWN)' : 'No disponible (sin línea de reposo)'}</td>
        </tr>`;

    const ewText = m.equivalentWidth !== null
      ? `${formatNum(m.equivalentWidth, dec)} ${uLbl}`
      : 'No aplicable (continuo ≤ 0)';

    el.measurementsBody.innerHTML = `
      <tr>
        <td>Intervalo ROI y muestras</td>
        <td class="num">[${formatNum(m.xMin, dec)}, ${formatNum(m.xMax, dec)}] ${uLbl} (${m.numPoints} ch)</td>
      </tr>
      <tr>
        <td>Tipo de rasgo detectado</td>
        <td class="num">${m.featureType === 'absorption' ? 'Absorción (mínimo respecto del continuo)' : 'Emisión (pico respecto del continuo)'}</td>
      </tr>
      <tr>
        <td>Pico máximo (valor @ posición)</td>
        <td class="num">${formatNum(m.peakFlux, 4)} ${fLbl} @ ${formatNum(m.peakX, dec)} ${uLbl}</td>
      </tr>
      <tr>
        <td>Mínimo (valor @ posición)</td>
        <td class="num">${formatNum(m.minFlux, 4)} ${fLbl} @ ${formatNum(m.minX, dec)} ${uLbl}</td>
      </tr>
      <tr>
        <td>Centroide ponderado</td>
        <td class="num"><strong>${formatNum(m.centroid, dec)} ${uLbl}</strong></td>
      </tr>
      <tr>
        <td>FWHM (no paramétrico)</td>
        <td class="num">${formatNum(m.fwhm, dec)} ${uLbl}</td>
      </tr>
      <tr>
        <td>Área integrada neta (trapecio)</td>
        <td class="num">${formatNum(m.integratedFlux, 4)} ${areaUnit}</td>
      </tr>
      <tr>
        <td>Ancho equivalente (W)</td>
        <td class="num">${ewText}</td>
      </tr>
      <tr>
        <td>RMS local en ROI</td>
        <td class="num">${formatNum(m.rms, 4)} ${fLbl}</td>
      </tr>
      ${velRow}
    `;
  }

  function clearMeasurements(msg = 'Arrastrá horizontalmente sobre el espectro para definir una región de medición (ROI).') {
    state.lastMeasurement = null;
    el.measurementsBody.innerHTML = `<tr><td colspan="2" class="muted">${msg}</td></tr>`;
  }

  function renderFitResults(fit) {
    const uMeta = SpectrumEngine.unitMeta(state.displayUnit);
    const dec = uMeta.decimals;
    const uLbl = uMeta.label;
    const fLbl = state.fluxUnit;
    const areaUnit = state.displayUnit === 'unknown' ? fLbl : `${fLbl}·${uLbl}`;

    let fitVelRow = '';
    if (state.displayUnit !== 'unknown' && state.restFreqHz && state.restFreqHz > 0) {
      const fCen = SpectrumEngine.valueToFreqHz(fit.centroid, state.displayUnit, state.restFreqHz, state.doppler);
      const vCen = SpectrumEngine.freqHzToVelocityKmS(fCen, state.restFreqHz, state.doppler);
      if (Number.isFinite(vCen)) {
        fitVelRow = `
          <tr>
            <td>Velocidad del centroide ajustado (${state.doppler})</td>
            <td class="num">${vCen >= 0 ? '+' : ''}${vCen.toFixed(2)} km/s</td>
          </tr>
        `;
      }
    }

    el.fitResultsBody.innerHTML = `
      <tr>
        <td>Base local (y<sub>0</sub>)</td>
        <td class="num">${formatNum(fit.baseline, 4)} ${fLbl}</td>
      </tr>
      <tr>
        <td>Amplitud (A)</td>
        <td class="num">${formatNum(fit.amplitude, 4)} ${fLbl}</td>
      </tr>
      <tr>
        <td>Centroide (μ)</td>
        <td class="num"><strong>${formatNum(fit.centroid, dec)} ${uLbl}</strong></td>
      </tr>
      <tr>
        <td>Dispersión (σ)</td>
        <td class="num">${formatNum(fit.sigma, dec)} ${uLbl}</td>
      </tr>
      <tr>
        <td>FWHM (2.35482 · σ)</td>
        <td class="num">${formatNum(fit.fwhm, dec)} ${uLbl}</td>
      </tr>
      <tr>
        <td>Área analítica (A · σ · √2π)</td>
        <td class="num">${formatNum(fit.area, 4)} ${areaUnit}</td>
      </tr>
      <tr>
        <td>Bondad de ajuste (R²) / RMS residual</td>
        <td class="num">${(fit.rSquared * 100).toFixed(2)}% / ${formatNum(fit.residualRms, 4)} ${fLbl}</td>
      </tr>
      ${fitVelRow}
    `;
    el.fitResultsSection.hidden = false;
  }

  // --- CSV / TSV / TXT File Parser ---

  function detectSpectralUnitFromHeader(colName) {
    const s = colName.toLowerCase();
    // Order matters: check longer/specific tokens before shorter ones (ghz/mhz/khz before hz; km/s before m/s; mm/cm/nm/um before m)
    const rules = [
      { re: /\bghz\b|_ghz|\[ghz\]|\(ghz\)/, unit: 'ghz' },
      { re: /\bmhz\b|_mhz|\[mhz\]|\(mhz\)/, unit: 'mhz' },
      { re: /\bkhz\b|_khz|\[khz\]|\(khz\)/, unit: 'khz' },
      { re: /\bhz\b|_hz|\[hz\]|\(hz\)/, unit: 'hz' },
      { re: /km\/s|kms|km_s/, unit: 'kms' },
      { re: /m\/s|m_s/, unit: 'ms' },
      { re: /angstrom|ang|\[a\]|\(a\)|å/, unit: 'angstrom' },
      { re: /\bnm\b|_nm|\[nm\]|\(nm\)/, unit: 'nm' },
      { re: /\bum\b|\bµm\b|micron|_um/, unit: 'um' },
      { re: /\bmm\b|_mm|\[mm\]|\(mm\)/, unit: 'mm' },
      { re: /\bcm\b|_cm|\[cm\]|\(cm\)/, unit: 'cm' }
    ];
    for (let i = 0; i < rules.length; i++) {
      if (rules[i].re.test(s)) return rules[i].unit;
    }
    return 'unknown';
  }

  function detectFluxUnitFromHeader(colName) {
    const s = colName.toLowerCase();
    if (/\bmjy\b|_mjy/.test(s)) return 'mJy';
    if (/\bjy\b|_jy/.test(s)) return 'Jy';
    if (/\bmk\b|_mk/.test(s)) return 'mK';
    if (/\bk\b|_k$|\[k\]|\(k\)|ta\*|tmb|tb/.test(s)) return 'K';
    if (/dbm/.test(s)) return 'dBm';
    if (/adu|counts/.test(s)) return 'counts';
    return 'sin unidad';
  }

  function parseUploadedFile(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target.result || '';
      const lines = text.split(/\r?\n/);

      let headerTokens = null;
      let fileFrame = 'UNKNOWN';
      let fileRestFreqHz = null;
      let fileTarget = file.name;
      const parsedX = [];
      const parsedY = [];

      for (let i = 0; i < lines.length; i++) {
        const raw = lines[i].trim();
        if (!raw) continue;

        // Parse optional metadata comments like "# SPECSYS: LSRK" or "# RESTFRQ: 1420405751.77"
        if (raw.startsWith('#') || raw.startsWith(';')) {
          const cleanComment = raw.replace(/^[#;]+\s*/, '');
          const specsysMatch = cleanComment.match(/^SPECSYS\s*[:=]\s*([A-Za-z0-9_\-]+)/i);
          if (specsysMatch) fileFrame = specsysMatch[1].toUpperCase();
          const restMatch = cleanComment.match(/^RESTFRQ\s*[:=]\s*([0-9.eE+-]+)/i);
          if (restMatch) {
            const val = parseFloat(restMatch[1]);
            if (Number.isFinite(val) && val > 0) fileRestFreqHz = val;
          }
          const targetMatch = cleanComment.match(/^(?:OBJECT|TARGET)\s*[:=]\s*(.+)$/i);
          if (targetMatch) fileTarget = targetMatch[1].trim();

          // Could also be commented header row "# frequency_mhz, flux_jy"
          if (!headerTokens && parsedX.length === 0 && !specsysMatch && !restMatch && !targetMatch) {
            const candidate = cleanComment.split(/[,\t;]+/).map(s => s.trim()).filter(Boolean);
            if (candidate.length >= 2 && isNaN(parseFloat(candidate[0]))) {
              headerTokens = candidate;
            }
          }
          continue;
        }

        const rawCols = raw.includes(',')
          ? raw.split(',').map(s => s.trim())
          : raw.includes('\t')
            ? raw.split('\t').map(s => s.trim())
            : raw.includes(';')
              ? raw.split(';').map(s => s.trim())
              : raw.split(/\s+/);

        const xNum = parseFloat(rawCols[0]);
        const yNum = parseFloat(rawCols[1]);

        if (rawCols.length >= 2 && Number.isFinite(xNum) && Number.isFinite(yNum)) {
          parsedX.push(xNum);
          parsedY.push(yNum);
        } else if (!headerTokens && parsedX.length === 0 && rawCols.length >= 2) {
          headerTokens = rawCols;
        }
      }

      if (parsedX.length < 5) {
        showNotice(el.axisNotice, `No se pudieron leer al menos 5 filas numéricas (X, Y) en "${file.name}".`);
        return;
      }

      const xColName = headerTokens ? headerTokens[0] : 'col_0';
      const yColName = headerTokens ? headerTokens[1] : 'col_1';
      const detectedUnit = headerTokens ? detectSpectralUnitFromHeader(xColName) : 'unknown';
      const detectedFlux = headerTokens ? detectFluxUnitFromHeader(yColName) : 'sin unidad';

      loadSpectrumRecord({
        sourceName: file.name,
        isSynthetic: false,
        target: fileTarget,
        unit: detectedUnit,
        fluxUnit: detectedFlux,
        frame: fileFrame,
        defaultDoppler: (detectedUnit === 'hz' || detectedUnit === 'khz' || detectedUnit === 'mhz' || detectedUnit === 'ghz') ? 'radio' : 'optical',
        fileRestFreqHz,
        restTransitionId: null, // Never silently invent a rest frequency for a user file
        description: `Archivo local "${file.name}" (${parsedX.length} canales). Columnas detectadas: X="${xColName}", Y="${yColName}".`
          + (detectedUnit === 'unknown' ? ' Sin unidad espectral reconocible en encabezado.' : ''),
        x: parsedX,
        y: parsedY
      });
    };
    reader.readAsText(file);
  }

  // --- Downloads / Export ---

  function triggerDownload(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function buildExportPayload() {
    return {
      tool: 'LineView v2.0.0',
      source: state.sourceName,
      synthetic: state.isSynthetic,
      axis: {
        display_unit: state.displayUnit,
        original_unit: state.originalUnit,
        unit_override: state.unitOverride,
        doppler_convention: state.doppler,
        rest_frequency_hz: state.restFreqHz,
        rest_source: state.restSourceLabel,
        reference_frame: state.frame
      },
      flux_unit: state.fluxUnit,
      roi_measurement: state.lastMeasurement,
      gaussian_fit: state.fitResult ? {
        baseline: state.fitResult.baseline,
        amplitude: state.fitResult.amplitude,
        centroid: state.fitResult.centroid,
        sigma: state.fitResult.sigma,
        fwhm: state.fitResult.fwhm,
        area: state.fitResult.area,
        r_squared: state.fitResult.rSquared,
        residual_rms: state.fitResult.residualRms
      } : null
    };
  }

  // --- Wire Events ---

  Plotter.init(el.plotContainer, {
    onRoiSelected: (minX, maxX) => {
      state.roi = [minX, maxX];
      updateMeasurements();
    },
    onHover: (pt) => {
      updateCursorReadout(pt);
    },
    onVisibleLines: (lines) => {
      state.visibleLines = lines;
      if (el.visibleLinesCount) {
        el.visibleLinesCount.textContent = state.displayUnit === 'unknown'
          ? 'Marcadores desactivados (unidad UNKNOWN).'
          : `${lines.length} línea(s) del catálogo dentro de la ventana actual.`;
      }
    }
  });

  applyThemePreference(readThemePreference(), false);

  populateSampleSelect();
  populateRestSelect();
  buildCatalogTable();

  el.btnOpenFile.addEventListener('click', () => el.fileInput.click());
  el.fileInput.addEventListener('change', () => {
    if (el.fileInput.files && el.fileInput.files[0]) {
      parseUploadedFile(el.fileInput.files[0]);
      el.fileInput.value = '';
    }
  });

  // Whole-workspace drag & drop ("Open First")
  ['dragenter', 'dragover'].forEach(ev => {
    el.dropTarget.addEventListener(ev, (e) => {
      e.preventDefault();
      el.dropTarget.classList.add('is-dragover');
    });
  });
  ['dragleave', 'drop'].forEach(ev => {
    el.dropTarget.addEventListener(ev, (e) => {
      e.preventDefault();
      el.dropTarget.classList.remove('is-dragover');
    });
  });
  el.dropTarget.addEventListener('drop', (e) => {
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
      parseUploadedFile(e.dataTransfer.files[0]);
    }
  });

  el.sampleSelect.addEventListener('change', () => {
    const sample = SpectralCatalog.SAMPLE_SPECTRA.find(s => s.id === el.sampleSelect.value);
    if (!sample) return;
    loadSpectrumRecord({
      sourceName: sample.name,
      isSynthetic: true,
      target: sample.target,
      unit: sample.unit,
      fluxUnit: sample.fluxUnit,
      frame: sample.frame,
      defaultDoppler: sample.defaultDoppler,
      restTransitionId: sample.restTransitionId,
      defaultRoi: sample.defaultRoi,
      description: sample.description,
      x: sample.x,
      y: sample.y
    });
  });

  el.unitOverrideSelect.addEventListener('change', () => {
    const val = el.unitOverrideSelect.value;
    state.unitOverride = (val === state.originalUnit) ? null : val;
    if (val !== 'unknown') {
      state.displayUnit = val;
      showNotice(el.unitOverrideNotice, '');
    }
    recomputeDisplayAxis(null);
  });

  el.displayUnitSelect.addEventListener('change', () => {
    const targetUnit = el.displayUnitSelect.value;
    if (targetUnit === 'unknown') {
      el.displayUnitSelect.value = state.displayUnit;
      return;
    }
    if (effectiveRawUnit() === 'unknown') {
      showNotice(el.axisNotice, 'Unidad espectral UNKNOWN: asigná primero la unidad de origen del archivo.');
      el.displayUnitSelect.value = 'unknown';
      return;
    }
    if (SpectrumEngine.isVelocityUnit(targetUnit) && (!state.restFreqHz || state.restFreqHz <= 0)) {
      showNotice(el.axisNotice, 'Velocity conversion unavailable: no rest frequency selected.');
      el.displayUnitSelect.value = state.displayUnit;
      return;
    }

    // Transform current ROI to target unit when possible
    let mappedRoi = null;
    if (state.roi) {
      const a = SpectrumEngine.convertSingle(state.roi[0], state.displayUnit, targetUnit, state.restFreqHz, state.doppler);
      const b = SpectrumEngine.convertSingle(state.roi[1], state.displayUnit, targetUnit, state.restFreqHz, state.doppler);
      if (Number.isFinite(a) && Number.isFinite(b)) {
        mappedRoi = [Math.min(a, b), Math.max(a, b)];
      }
    }

    state.displayUnit = targetUnit;
    recomputeDisplayAxis(mappedRoi);
  });

  el.dopplerRadios.forEach(radio => {
    radio.addEventListener('change', () => {
      if (!radio.checked) return;
      state.doppler = radio.value;
      if (SpectrumEngine.isVelocityUnit(state.displayUnit)) {
        recomputeDisplayAxis(null);
      } else {
        updateAxisDeclaration();
        updateMeasurements();
        if (state.fitResult) renderFitResults(state.fitResult);
      }
    });
  });

  el.restSelect.addEventListener('change', () => {
    const val = el.restSelect.value;
    if (val === '__none__') {
      setRestNone();
    } else if (val === '__manual__') {
      el.manualRestWrap.hidden = false;
      const num = parseFloat(el.manualRestInput.value);
      setRestManual(num);
    } else {
      setRestFromCatalog(val);
    }
  });

  el.manualRestInput.addEventListener('input', () => {
    if (el.restSelect.value === '__manual__') {
      setRestManual(parseFloat(el.manualRestInput.value));
    }
  });

  el.btnZoomRoi.addEventListener('click', () => {
    if (state.roi) Plotter.zoomToRange(state.roi[0], state.roi[1]);
  });

  el.btnResetZoom.addEventListener('click', () => {
    Plotter.resetZoom();
  });

  el.btnExportSvg.addEventListener('click', () => {
    const svgText = Plotter.exportSvgString();
    if (!svgText) return;
    const safeName = (state.sourceName || 'spectrum').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 48);
    triggerDownload(`${safeName}_lineview.svg`, svgText, 'image/svg+xml;charset=utf-8');
  });

  el.btnSubContinuum.addEventListener('click', () => {
    const order = parseInt(el.polyOrderSelect.value, 10);
    const mask = state.roi ? [state.roi] : [];
    const res = SpectrumEngine.fitContinuum(state.currentX, state.currentY, order, mask);
    if (!res) {
      el.baselineStatus.textContent = 'Insuficientes puntos fuera del ROI para ajustar ese grado polinomial.';
      return;
    }
    state.continuum = res.continuum;
    state.continuumInfo = res;
    Plotter.setContinuum(res.continuum);
    el.baselineStatus.textContent = `Polinomio grado ${order} (${res.unmaskedPoints} ch fuera de ROI) · RMS fondo: ${formatNum(res.baselineRms, 4)} ${state.fluxUnit}`;
    updateMeasurements();
  });

  el.btnResetContinuum.addEventListener('click', () => {
    state.continuum = null;
    state.continuumInfo = null;
    Plotter.setContinuum(null);
    el.baselineStatus.textContent = 'Sin continuo ajustado.';
    updateMeasurements();
  });

  el.btnFitGaussian.addEventListener('click', () => {
    showNotice(el.fitNotice, '');
    if (!state.roi) {
      showNotice(el.fitNotice, 'Seleccioná primero un intervalo (ROI) arrastrando sobre el gráfico.');
      return;
    }
    const fitRes = SpectrumEngine.fitGaussianProfile(
      state.currentX,
      state.currentY,
      state.roi[0],
      state.roi[1],
      state.continuum
    );
    if (!fitRes) {
      showNotice(el.fitNotice, 'El ajuste gaussiano requiere al menos 5 canales con señal definida dentro del ROI.');
      return;
    }
    state.fitResult = fitRes;
    Plotter.setFit(fitRes);
    renderFitResults(fitRes);
  });

  el.btnClearFit.addEventListener('click', () => {
    state.fitResult = null;
    Plotter.setFit(null);
    el.fitResultsSection.hidden = true;
    showNotice(el.fitNotice, '');
  });

  el.toggleMarkers.addEventListener('change', () => {
    state.showMarkers = el.toggleMarkers.checked;
    updateMarkersOnPlot();
  });

  el.bandFilterSelect.addEventListener('change', () => {
    state.catalogBandFilter = el.bandFilterSelect.value;
    updateMarkersOnPlot();
  });

  function applyRedshift(zVal) {
    if (!Number.isFinite(zVal)) return;
    state.redshift = Math.max(-0.05, Math.min(2.0, zVal));
    el.redshiftSlider.value = String(Math.max(-0.02, Math.min(0.40, state.redshift)));
    el.redshiftInput.value = state.redshift.toFixed(4);
    updateMarkersOnPlot();
  }

  el.redshiftSlider.addEventListener('input', () => {
    applyRedshift(parseFloat(el.redshiftSlider.value));
  });

  el.redshiftInput.addEventListener('change', () => {
    applyRedshift(parseFloat(el.redshiftInput.value));
  });

  el.btnResetRedshift.addEventListener('click', () => {
    applyRedshift(0.0);
  });

  el.btnCatAll.addEventListener('click', () => {
    SpectralCatalog.TRANSITIONS.forEach(tr => state.enabledTransitionIds.add(tr.id));
    document.querySelectorAll('.cat-toggle').forEach(cb => { cb.checked = true; });
    updateMarkersOnPlot();
  });

  el.btnCatNone.addEventListener('click', () => {
    state.enabledTransitionIds.clear();
    document.querySelectorAll('.cat-toggle').forEach(cb => { cb.checked = false; });
    updateMarkersOnPlot();
  });

  el.btnExportJson.addEventListener('click', () => {
    if (!state.lastMeasurement) return;
    const payload = buildExportPayload();
    triggerDownload('lineview_measurement.json', JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
  });

  el.btnExportCsv.addEventListener('click', () => {
    if (!state.lastMeasurement) return;
    const m = state.lastMeasurement;
    const rows = [
      ['parameter', 'value', 'unit'],
      ['source', state.sourceName, ''],
      ['display_unit', state.displayUnit, ''],
      ['doppler_convention', state.doppler, ''],
      ['reference_frame', state.frame, ''],
      ['rest_frequency_hz', state.restFreqHz !== null ? state.restFreqHz : '', 'Hz'],
      ['roi_min', m.xMin, state.displayUnit],
      ['roi_max', m.xMax, state.displayUnit],
      ['channels', m.numPoints, 'count'],
      ['peak_flux', m.peakFlux, state.fluxUnit],
      ['peak_position', m.peakX, state.displayUnit],
      ['centroid', m.centroid, state.displayUnit],
      ['fwhm', m.fwhm, state.displayUnit],
      ['integrated_flux', m.integratedFlux, `${state.fluxUnit}*${state.displayUnit}`],
      ['equivalent_width', m.equivalentWidth !== null ? m.equivalentWidth : '', state.displayUnit],
      ['rms', m.rms, state.fluxUnit],
      ['radial_velocity_kms', m.radialVelocityKmS !== null ? m.radialVelocityKmS : '', 'km/s'],
      ['velocity_dispersion_kms', m.velocityDispersionKmS !== null ? m.velocityDispersionKmS : '', 'km/s']
    ];
    const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    triggerDownload('lineview_measurement.csv', csv, 'text/csv;charset=utf-8');
  });

  // --- Initial Load: Radio Astronomy H I 21 cm Default Sample ---
  const initialSample = SpectralCatalog.SAMPLE_SPECTRA[0];
  el.sampleSelect.value = initialSample.id;
  loadSpectrumRecord({
    sourceName: initialSample.name,
    isSynthetic: true,
    target: initialSample.target,
    unit: initialSample.unit,
    fluxUnit: initialSample.fluxUnit,
    frame: initialSample.frame,
    defaultDoppler: initialSample.defaultDoppler,
    restTransitionId: initialSample.restTransitionId,
    defaultRoi: initialSample.defaultRoi,
    description: initialSample.description,
    x: initialSample.x,
    y: initialSample.y
  });
});
