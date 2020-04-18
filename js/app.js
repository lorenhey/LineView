/**
 * LineView - Main Application Controller
 * Coordinates reactive UI, spectral axis transformations, ROI measurements,
 * Gaussian fitting, continuum modeling, and custom file uploads.
 */

document.addEventListener('DOMContentLoaded', () => {
  const appState = {
    currentSpectrum: SpectralCatalog.BENCHMARK_SPECTRA[0],
    currentUnit: 'angstrom',
    restWavelength: 6562.81, // H-alpha by default
    redshift: 0.0,
    currentX: [],
    currentY: [],
    continuum: null,
    roi: null,
    fitResult: null,
    selectedTransitions: SpectralCatalog.TRANSITIONS.slice()
  };

  // DOM Elements
  const plotContainer = document.getElementById('plot-container');
  const spectrumSelect = document.getElementById('spectrum-preset-select');
  const unitSelect = document.getElementById('axis-unit-select');
  const redshiftSlider = document.getElementById('slider-redshift');
  const redshiftValLabel = document.getElementById('label-redshift-val');
  const resetZoomBtn = document.getElementById('btn-reset-zoom');

  const fitGaussianBtn = document.getElementById('btn-fit-gaussian');
  const subContinuumBtn = document.getElementById('btn-sub-continuum');
  const resetContinuumBtn = document.getElementById('btn-reset-continuum');
  const polyOrderSelect = document.getElementById('continuum-poly-order');

  const measurementsTable = document.getElementById('measurements-table-body');
  const fitParamsContainer = document.getElementById('fit-params-container');
  const spectrumDescEl = document.getElementById('spectrum-description');

  // Tab Navigation
  const tabButtons = document.querySelectorAll('.nav-tab-btn');
  const tabContents = document.querySelectorAll('.tab-content');

  tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const tabId = btn.getAttribute('data-tab');
      tabButtons.forEach(b => {
        if (b.getAttribute('data-tab') === tabId) {
          b.classList.add('active-tab');
          b.classList.remove('inactive-tab');
        } else {
          b.classList.remove('active-tab');
          b.classList.add('inactive-tab');
        }
      });
      tabContents.forEach(c => {
        if (c.id === `tab-${tabId}`) c.classList.remove('hidden');
        else c.classList.add('hidden');
      });
    });
  });

  // Initialize Plotter
  Plotter.init(plotContainer, (minX, maxX) => {
    appState.roi = [minX, maxX];
    updateMeasurements();
  });

  // Populate Presets
  SpectralCatalog.BENCHMARK_SPECTRA.forEach(s => {
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = s.name;
    spectrumSelect.appendChild(opt);
  });

  spectrumSelect.addEventListener('change', () => {
    const found = SpectralCatalog.BENCHMARK_SPECTRA.find(s => s.id === spectrumSelect.value);
    if (found) {
      loadSpectrum(found);
    }
  });

  unitSelect.addEventListener('change', () => {
    switchUnit(unitSelect.value);
  });

  redshiftSlider.addEventListener('input', () => {
    appState.redshift = parseFloat(redshiftSlider.value);
    redshiftValLabel.textContent = `z = ${appState.redshift.toFixed(4)}`;
    Plotter.setTransitions(appState.selectedTransitions, appState.redshift);
  });

  resetZoomBtn.addEventListener('click', () => {
    Plotter.resetZoom();
  });

  // Continuum Subtraction
  subContinuumBtn.addEventListener('click', () => {
    const order = parseInt(polyOrderSelect.value) || 1;
    const mask = appState.roi ? [appState.roi] : [];
    const contRes = SpectrumEngine.fitContinuum(appState.currentX, appState.currentY, order, mask);
    appState.continuum = contRes.continuum;
    Plotter.setContinuum(contRes.continuum);
  });

  resetContinuumBtn.addEventListener('click', () => {
    appState.continuum = null;
    Plotter.setContinuum(null);
  });

  // Gaussian Fitting
  fitGaussianBtn.addEventListener('click', () => {
    if (!appState.roi) {
      alert('Por favor seleccioná una región de interés (ROI) arrastrando el cursor sobre la línea espectral deseada.');
      return;
    }
    const fitRes = SpectrumEngine.fitGaussianProfile(
      appState.currentX,
      appState.currentY,
      appState.roi[0],
      appState.roi[1],
      appState.continuum ? appState.continuum[Math.floor(appState.currentX.length/2)] : 1.0
    );

    if (fitRes) {
      appState.fitResult = fitRes;
      Plotter.setFit(fitRes);
      renderFitDetails(fitRes);
    } else {
      alert('No se pudo converger el ajuste gaussiano en la región seleccionada.');
    }
  });

  function loadSpectrum(specObj) {
    appState.currentSpectrum = specObj;
    appState.currentUnit = specObj.unit;
    unitSelect.value = specObj.unit;

    // Find rest wavelength for reference
    const refTrans = SpectralCatalog.TRANSITIONS.find(t => t.id === specObj.restTransition);
    appState.restWavelength = refTrans ? refTrans.restWaveAngstrom : 6562.81;

    appState.currentX = specObj.x.slice();
    appState.currentY = specObj.y.slice();
    appState.continuum = null;
    appState.fitResult = null;
    appState.roi = null;

    if (spectrumDescEl) {
      spectrumDescEl.textContent = specObj.description;
    }

    Plotter.setData(appState.currentX, appState.currentY, appState.currentUnit, appState.restWavelength);
    Plotter.setTransitions(appState.selectedTransitions, appState.redshift);

    // Initial default ROI around the strongest peak
    let maxIdx = 0;
    for (let i = 0; i < appState.currentY.length; i++) {
      if (appState.currentY[i] > appState.currentY[maxIdx]) maxIdx = i;
    }
    const peakX = appState.currentX[maxIdx];
    const span = (appState.currentX[appState.currentX.length - 1] - appState.currentX[0]) * 0.08;
    appState.roi = [peakX - span, peakX + span];
    Plotter.setROI(appState.roi);
    updateMeasurements();
  }

  function switchUnit(newUnit) {
    if (newUnit === appState.currentUnit) return;
    const convertedX = SpectrumEngine.convertAxis(
      appState.currentX,
      appState.currentUnit,
      newUnit,
      appState.restWavelength
    );
    appState.currentUnit = newUnit;
    appState.currentX = convertedX;
    appState.continuum = null;
    appState.fitResult = null;
    appState.roi = null;

    Plotter.setData(appState.currentX, appState.currentY, appState.currentUnit, appState.restWavelength);
    Plotter.setTransitions(appState.selectedTransitions, appState.redshift);
    clearMeasurements();
  }

  function updateMeasurements() {
    if (!appState.roi) return;
    const m = SpectrumEngine.measureRegion(
      appState.currentX,
      appState.currentY,
      appState.roi[0],
      appState.roi[1],
      appState.continuum,
      appState.restWavelength
    );
    if (!m) return;

    measurementsTable.innerHTML = `
      <tr class="border-b border-slate-800/80">
        <td class="py-2 text-slate-400 font-medium">Centroide de Línea (λ_cen)</td>
        <td class="py-2 text-right font-mono font-bold text-cyan-400">${m.centroid.toFixed(3)} ${appState.currentUnit}</td>
      </tr>
      <tr class="border-b border-slate-800/80">
        <td class="py-2 text-slate-400 font-medium">Ancho a Mitad de Altura (FWHM)</td>
        <td class="py-2 text-right font-mono text-slate-100">${m.fwhm.toFixed(3)} ${appState.currentUnit}</td>
      </tr>
      <tr class="border-b border-slate-800/80">
        <td class="py-2 text-slate-400 font-medium">Flujo Integrado (Área Neta)</td>
        <td class="py-2 text-right font-mono text-emerald-400 font-semibold">${m.integratedFlux.toFixed(3)}</td>
      </tr>
      <tr class="border-b border-slate-800/80">
        <td class="py-2 text-slate-400 font-medium">Ancho Equivalente (W_λ)</td>
        <td class="py-2 text-right font-mono text-purple-400 font-semibold">${m.equivalentWidth.toFixed(3)} ${appState.currentUnit}</td>
      </tr>
      <tr class="border-b border-slate-800/80">
        <td class="py-2 text-slate-400 font-medium">Flujo Pico / Máximo</td>
        <td class="py-2 text-right font-mono text-slate-200">${m.peakFlux.toFixed(3)}</td>
      </tr>
      ${m.radialVelocityKmS !== null ? `
        <tr class="border-b border-slate-800/80">
          <td class="py-2 text-slate-400 font-medium">Velocidad Radial Doppler (v_rad)</td>
          <td class="py-2 text-right font-mono font-bold ${m.radialVelocityKmS > 0 ? 'text-rose-400' : 'text-blue-400'}">
            ${m.radialVelocityKmS > 0 ? '+' : ''}${m.radialVelocityKmS.toFixed(1)} km/s
          </td>
        </tr>
        <tr>
          <td class="py-2 text-slate-400 font-medium">Dispersión de Velocidad (σ_v)</td>
          <td class="py-2 text-right font-mono text-amber-400 font-semibold">${m.velocityDispersionKmS.toFixed(1)} km/s</td>
        </tr>
      ` : ''}
    `;
  }

  function clearMeasurements() {
    measurementsTable.innerHTML = `<tr><td colspan="2" class="text-center py-4 text-slate-500">Arrastrá sobre una línea para calcular medidas.</td></tr>`;
    if (fitParamsContainer) fitParamsContainer.innerHTML = '';
  }

  function renderFitDetails(fit) {
    if (!fitParamsContainer) return;
    fitParamsContainer.innerHTML = `
      <div class="p-3 bg-slate-900 rounded border border-slate-800 space-y-2 text-xs">
        <div class="flex justify-between items-center border-b border-slate-800 pb-1">
          <span class="font-bold text-amber-400">Ajuste Gaussiano Levenberg-Marquardt</span>
          <span class="text-emerald-400 font-mono font-bold">R² = ${(fit.rSquared * 100).toFixed(2)}%</span>
        </div>
        <div class="grid grid-cols-2 gap-2 font-mono text-[11px]">
          <div><span class="text-slate-500">Amplitud A:</span> ${fit.amplitude.toFixed(3)}</div>
          <div><span class="text-slate-500">Centro μ:</span> ${fit.centroid.toFixed(3)} ${appState.currentUnit}</div>
          <div><span class="text-slate-500">Dispersión σ:</span> ${fit.sigma.toFixed(3)}</div>
          <div><span class="text-slate-500">FWHM:</span> ${fit.fwhm.toFixed(3)} ${appState.currentUnit}</div>
        </div>
      </div>
    `;
  }

  // Drag and Drop Spectrum File (CSV / TXT / TSV)
  const dropZone = document.getElementById('spectrum-drop-zone');
  const fileInput = document.getElementById('spectrum-file-input');

  if (dropZone && fileInput) {
    dropZone.addEventListener('click', () => fileInput.click());
    dropZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropZone.classList.add('border-cyan-400', 'bg-cyan-950/20');
    });
    dropZone.addEventListener('dragleave', () => {
      dropZone.classList.remove('border-cyan-400', 'bg-cyan-950/20');
    });
    dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropZone.classList.remove('border-cyan-400', 'bg-cyan-950/20');
      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        parseCustomFile(e.dataTransfer.files[0]);
      }
    });

    fileInput.addEventListener('change', () => {
      if (fileInput.files && fileInput.files[0]) {
        parseCustomFile(fileInput.files[0]);
      }
    });
  }

  function parseCustomFile(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target.result;
      const lines = text.split(/\r?\n/);
      const parsedX = [];
      const parsedY = [];

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line || line.startsWith('#') || line.startsWith(';') || line.startsWith('//')) continue;
        const tokens = line.split(/[,\s\t]+/).map(parseFloat);
        if (tokens.length >= 2 && !isNaN(tokens[0]) && !isNaN(tokens[1])) {
          parsedX.push(tokens[0]);
          parsedY.push(tokens[1]);
        }
      }

      if (parsedX.length >= 5) {
        const customObj = {
          id: 'custom_upload',
          name: `Archivo: ${file.name}`,
          unit: 'angstrom',
          fluxUnit: 'Flujo',
          restTransition: 'h_alpha',
          description: `Espectro cargado por el usuario (${parsedX.length} puntos de datos importados desde ${file.name}).`,
          x: parsedX,
          y: parsedY
        };
        loadSpectrum(customObj);
      } else {
        alert('El archivo no contiene un formato tabular válido de al menos 2 columnas (longitud de onda / flujo).');
      }
    };
    reader.readAsText(file);
  }

  // Populate Transitions List in Tab 2
  const transitionsListContainer = document.getElementById('transitions-catalog-list');
  if (transitionsListContainer) {
    SpectralCatalog.TRANSITIONS.forEach(tr => {
      const row = document.createElement('div');
      row.className = 'flex items-center justify-between p-2.5 bg-slate-900 rounded border border-slate-800 text-xs';
      row.innerHTML = `
        <div class="flex items-center gap-2">
          <input type="checkbox" checked class="transition-toggle-cb rounded" data-trid="${tr.id}">
          <span class="font-bold text-slate-200">${tr.name}</span>
          <span class="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-slate-400 capitalize">${tr.category}</span>
        </div>
        <div class="font-mono text-slate-400 text-[11px]">
          ${tr.restWaveAngstrom < 1e5 ? `${tr.restWaveAngstrom.toFixed(2)} Å` : `${(tr.restWaveAngstrom / 1e7).toFixed(1)} cm`}
        </div>
      `;
      row.querySelector('.transition-toggle-cb').addEventListener('change', (e) => {
        if (e.target.checked) {
          if (!appState.selectedTransitions.some(t => t.id === tr.id)) {
            appState.selectedTransitions.push(tr);
          }
        } else {
          appState.selectedTransitions = appState.selectedTransitions.filter(t => t.id !== tr.id);
        }
        Plotter.setTransitions(appState.selectedTransitions, appState.redshift);
      });
      transitionsListContainer.appendChild(row);
    });
  }

  // Initialize CLI Emulator
  const cliOutput = document.getElementById('cli-terminal-output');
  const cliInput = document.getElementById('cli-terminal-input');
  if (cliOutput && cliInput) {
    CliEmulator.init(cliOutput, cliInput, appState, (action, payload) => {
      if (action === 'switch_unit') {
        switchUnit(payload);
        unitSelect.value = payload;
      } else if (action === 'set_redshift') {
        appState.redshift = payload;
        redshiftSlider.value = payload;
        redshiftValLabel.textContent = `z = ${payload.toFixed(4)}`;
        Plotter.setTransitions(appState.selectedTransitions, payload);
      } else if (action === 'set_roi') {
        appState.roi = payload;
        Plotter.setROI(payload);
        updateMeasurements();
      } else if (action === 'fit_gaussian') {
        appState.roi = payload;
        Plotter.setROI(payload);
        fitGaussianBtn.click();
      }
    });
  }

  // Initial load
  loadSpectrum(appState.currentSpectrum);
});
