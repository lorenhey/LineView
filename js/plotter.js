/**
 * LineView - Plotter
 * High-precision interactive SVG spectrum visualizer:
 * - Dynamic autoscaling with zoom/pan capabilities
 * - Crosshair inspection with multi-unit readouts
 * - Astronomical transition line markers with Doppler redshift shifting
 * - Region of Interest (ROI) bounding overlay
 * - Fitted Gaussian curve and continuum baseline rendering
 */

const Plotter = (() => {
  let svgRoot = null;
  let viewBounds = null; // { xMin, xMax, yMin, yMax }
  let baseBounds = null;

  let currentX = [];
  let currentY = [];
  let currentFit = null;
  let currentContinuum = null;
  let currentROI = null; // [xMin, xMax]
  let currentTransitions = [];
  let currentRedshift = 0.0;
  let currentUnit = 'angstrom';
  let currentRestWave = 6562.81;

  let isSelectingROI = false;
  let roiStartX = 0;
  let onRoiSelectedCallback = null;

  function init(container, onRoiSelected) {
    onRoiSelectedCallback = onRoiSelected;
    container.innerHTML = `
      <div class="relative w-full select-none" id="plot-wrapper">
        <svg id="spectrum-svg" viewBox="0 0 900 420" class="w-full h-auto bg-slate-950 rounded-lg border border-slate-800 shadow-inner cursor-crosshair">
          <defs>
            <clipPath id="plot-clip">
              <rect x="65" y="25" width="805" height="345" />
            </clipPath>
            <linearGradient id="specGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.25"/>
              <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.0"/>
            </linearGradient>
          </defs>

          <!-- Background & Grid -->
          <g id="grid-group"></g>

          <!-- Clipped Data Group -->
          <g clip-path="url(#plot-clip)">
            <g id="roi-group"></g>
            <g id="continuum-group"></g>
            <g id="spectrum-fill-group"></g>
            <g id="spectrum-line-group"></g>
            <g id="fit-group"></g>
            <g id="markers-group"></g>
          </g>

          <!-- Axes & Scales -->
          <g id="axes-group"></g>

          <!-- Crosshair & Hover Tooltip -->
          <g id="crosshair-group" style="display: none;">
            <line id="ch-v" x1="0" y1="25" x2="0" y2="370" stroke="#06b6d4" stroke-dasharray="3 2" stroke-width="1"/>
            <line id="ch-h" x1="65" y1="0" x2="870" y2="0" stroke="#06b6d4" stroke-dasharray="3 2" stroke-width="1"/>
            <circle id="ch-pt" cx="0" cy="0" r="4" fill="#06b6d4" stroke="#ffffff" stroke-width="1.5"/>
            <rect id="ch-box" x="0" y="0" width="170" height="48" rx="4" fill="#0b1329" stroke="#06b6d4" stroke-width="1.2" opacity="0.95"/>
            <text id="ch-text-x" x="0" y="0" fill="#f8fafc" font-size="10" font-family="monospace"></text>
            <text id="ch-text-y" x="0" y="0" fill="#38bdf8" font-size="10" font-family="monospace"></text>
            <text id="ch-text-v" x="0" y="0" fill="#a855f7" font-size="9" font-family="monospace"></text>
          </g>
        </svg>

        <!-- ROI Drag Selection Overlay Indicator -->
        <div id="roi-drag-overlay" class="absolute pointer-events-none bg-cyan-500/20 border-x border-cyan-400" style="display: none; top: 0; bottom: 0;"></div>
      </div>
    `;

    svgRoot = document.getElementById('spectrum-svg');
    setupEventListeners();
  }

  function setData(x, y, unit = 'angstrom', restWave = 6562.81) {
    currentX = x;
    currentY = y;
    currentUnit = unit;
    currentRestWave = restWave;
    currentFit = null;
    currentContinuum = null;
    currentROI = null;

    let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
    for (let i = 0; i < x.length; i++) {
      if (x[i] < xMin) xMin = x[i];
      if (x[i] > xMax) xMax = x[i];
      if (y[i] < yMin) yMin = y[i];
      if (y[i] > yMax) yMax = y[i];
    }
    const yPad = (yMax - yMin) * 0.12 || 1.0;
    baseBounds = {
      xMin,
      xMax,
      yMin: Math.max(0, yMin - yPad),
      yMax: yMax + yPad
    };
    viewBounds = { ...baseBounds };

    render();
  }

  function setROI(roi) {
    currentROI = roi;
    render();
  }

  function setFit(fitData) {
    currentFit = fitData;
    render();
  }

  function setContinuum(contCurve) {
    currentContinuum = contCurve;
    render();
  }

  function setTransitions(transitions, redshift = 0.0) {
    currentTransitions = transitions;
    currentRedshift = redshift;
    render();
  }

  function resetZoom() {
    if (baseBounds) {
      viewBounds = { ...baseBounds };
      render();
    }
  }

  // Coordinate scaling helpers
  const PADDING = { top: 25, right: 30, bottom: 50, left: 65 };
  const WIDTH = 900;
  const HEIGHT = 420;
  const PLOT_W = WIDTH - PADDING.left - PADDING.right;
  const PLOT_H = HEIGHT - PADDING.top - PADDING.bottom;

  function toSvgX(valX) {
    return PADDING.left + ((valX - viewBounds.xMin) / (viewBounds.xMax - viewBounds.xMin)) * PLOT_W;
  }
  function toSvgY(valY) {
    return PADDING.top + PLOT_H * (1.0 - (valY - viewBounds.yMin) / (viewBounds.yMax - viewBounds.yMin));
  }
  function fromSvgX(svgX) {
    return viewBounds.xMin + ((svgX - PADDING.left) / PLOT_W) * (viewBounds.xMax - viewBounds.xMin);
  }

  function render() {
    if (!svgRoot || currentX.length === 0) return;

    const gridGroup = document.getElementById('grid-group');
    const axesGroup = document.getElementById('axes-group');
    const specLineGroup = document.getElementById('spectrum-line-group');
    const specFillGroup = document.getElementById('spectrum-fill-group');
    const roiGroup = document.getElementById('roi-group');
    const fitGroup = document.getElementById('fit-group');
    const contGroup = document.getElementById('continuum-group');
    const markersGroup = document.getElementById('markers-group');

    // 1. Grid & Ticks
    const numXTicks = 7;
    let gridLinesSvg = '';
    let xTicksSvg = '';

    for (let i = 0; i < numXTicks; i++) {
      const frac = i / (numXTicks - 1);
      const valX = viewBounds.xMin + frac * (viewBounds.xMax - viewBounds.xMin);
      const sx = toSvgX(valX);
      gridLinesSvg += `<line x1="${sx}" y1="${PADDING.top}" x2="${sx}" y2="${HEIGHT - PADDING.bottom}" stroke="#1e293b" stroke-dasharray="2 2" stroke-width="1"/>`;
      xTicksSvg += `<text x="${sx}" y="${HEIGHT - PADDING.bottom + 18}" fill="#94a3b8" font-size="10" text-anchor="middle" font-family="monospace">${valX.toFixed(currentUnit === 'angstrom' ? 1 : 3)}</text>`;
    }

    const numYTicks = 5;
    let yTicksSvg = '';
    for (let i = 0; i < numYTicks; i++) {
      const frac = i / (numYTicks - 1);
      const valY = viewBounds.yMin + frac * (viewBounds.yMax - viewBounds.yMin);
      const sy = toSvgY(valY);
      gridLinesSvg += `<line x1="${PADDING.left}" y1="${sy}" x2="${WIDTH - PADDING.right}" y2="${sy}" stroke="#1e293b" stroke-dasharray="2 2" stroke-width="1"/>`;
      yTicksSvg += `<text x="${PADDING.left - 8}" y="${sy + 4}" fill="#94a3b8" font-size="10" text-anchor="end" font-family="monospace">${valY.toFixed(valY < 10 ? 2 : 1)}</text>`;
    }

    gridGroup.innerHTML = gridLinesSvg;

    // 2. Axes Lines and Labels
    const unitLabel = currentUnit === 'angstrom' ? 'Longitud de Onda λ (Å)' :
                      currentUnit === 'nm' ? 'Longitud de Onda λ (nm)' :
                      currentUnit === 'mhz' ? 'Frecuencia ν (MHz)' :
                      currentUnit === 'ghz' ? 'Frecuencia ν (GHz)' : 'Velocidad Radial (km/s)';

    axesGroup.innerHTML = `
      <line x1="${PADDING.left}" y1="${HEIGHT - PADDING.bottom}" x2="${WIDTH - PADDING.right}" y2="${HEIGHT - PADDING.bottom}" stroke="#475569" stroke-width="1.2"/>
      <line x1="${PADDING.left}" y1="${PADDING.top}" x2="${PADDING.left}" y2="${HEIGHT - PADDING.bottom}" stroke="#475569" stroke-width="1.2"/>
      ${xTicksSvg}
      ${yTicksSvg}
      <!-- Axis Titles -->
      <text x="${WIDTH / 2}" y="${HEIGHT - 12}" fill="#cbd5e1" font-size="11" font-weight="bold" text-anchor="middle" font-family="sans-serif">${unitLabel}</text>
      <text x="18" y="${HEIGHT / 2}" fill="#cbd5e1" font-size="11" font-weight="bold" text-anchor="middle" transform="rotate(-90 18 ${HEIGHT / 2})" font-family="sans-serif">Flujo / Densidad Espectral</text>
    `;

    // 3. Spectrum Curve (with Area Fill)
    let lineD = '';
    let fillD = '';
    const baseY = toSvgY(viewBounds.yMin);

    for (let i = 0; i < currentX.length; i++) {
      const sx = toSvgX(currentX[i]);
      const sy = toSvgY(currentY[i]);
      if (i === 0) {
        lineD += `M ${sx.toFixed(1)} ${sy.toFixed(1)}`;
        fillD += `M ${sx.toFixed(1)} ${baseY.toFixed(1)} L ${sx.toFixed(1)} ${sy.toFixed(1)}`;
      } else {
        lineD += ` L ${sx.toFixed(1)} ${sy.toFixed(1)}`;
        fillD += ` L ${sx.toFixed(1)} ${sy.toFixed(1)}`;
      }
    }
    const lastX = toSvgX(currentX[currentX.length - 1]);
    fillD += ` L ${lastX.toFixed(1)} ${baseY.toFixed(1)} Z`;

    specFillGroup.innerHTML = `<path d="${fillD}" fill="url(#specGrad)" />`;
    specLineGroup.innerHTML = `<path d="${lineD}" fill="none" stroke="#38bdf8" stroke-width="1.8" />`;

    // 4. Region of Interest (ROI) Shading
    if (currentROI) {
      const rx1 = toSvgX(currentROI[0]);
      const rx2 = toSvgX(currentROI[1]);
      const rw = Math.max(2, Math.abs(rx2 - rx1));
      const minRx = Math.min(rx1, rx2);
      roiGroup.innerHTML = `
        <rect x="${minRx}" y="${PADDING.top}" width="${rw}" height="${PLOT_H}" fill="#06b6d4" fill-opacity="0.18" stroke="#06b6d4" stroke-dasharray="4 2" stroke-width="1.2" />
        <text x="${minRx + 4}" y="${PADDING.top + 14}" fill="#06b6d4" font-size="10" font-weight="bold" font-family="monospace">ROI [${currentROI[0].toFixed(1)} - ${currentROI[1].toFixed(1)}]</text>
      `;
    } else {
      roiGroup.innerHTML = '';
    }

    // 5. Fitted Continuum Baseline
    if (currentContinuum) {
      let contD = '';
      for (let i = 0; i < currentX.length; i++) {
        const sx = toSvgX(currentX[i]);
        const sy = toSvgY(currentContinuum[i]);
        if (i === 0) contD += `M ${sx.toFixed(1)} ${sy.toFixed(1)}`;
        else contD += ` L ${sx.toFixed(1)} ${sy.toFixed(1)}`;
      }
      contGroup.innerHTML = `<path d="${contD}" fill="none" stroke="#64748b" stroke-dasharray="4 3" stroke-width="1.5" />`;
    } else {
      contGroup.innerHTML = '';
    }

    // 6. Fitted Gaussian Profile
    if (currentFit && currentFit.fittedCurve) {
      let fitD = '';
      for (let i = 0; i < currentX.length; i++) {
        const sx = toSvgX(currentX[i]);
        const sy = toSvgY(currentFit.fittedCurve[i]);
        if (i === 0) fitD += `M ${sx.toFixed(1)} ${sy.toFixed(1)}`;
        else fitD += ` L ${sx.toFixed(1)} ${sy.toFixed(1)}`;
      }
      fitGroup.innerHTML = `
        <path d="${fitD}" fill="none" stroke="#f59e0b" stroke-width="2.2" stroke-dasharray="5 2"/>
        <circle cx="${toSvgX(currentFit.centroid)}" cy="${toSvgY(currentFit.amplitude + currentFit.continuum)}" r="4" fill="#f59e0b" stroke="#ffffff" stroke-width="1.5" />
      `;
    } else {
      fitGroup.innerHTML = '';
    }

    // 7. Transition Markers with Redshift Shift
    let markersSvg = '';
    currentTransitions.forEach(tr => {
      // Shift theoretical rest wavelength by (1 + z)
      let shiftedWave = tr.restWaveAngstrom * (1.0 + currentRedshift);
      let plotCoord = shiftedWave;

      if (currentUnit === 'nm') plotCoord = shiftedWave / 10.0;
      else if (currentUnit === 'mhz') plotCoord = (SpectrumEngine.SPEED_OF_LIGHT_M_S / (shiftedWave * 1e-10)) / 1e6;
      else if (currentUnit === 'ghz') plotCoord = (SpectrumEngine.SPEED_OF_LIGHT_M_S / (shiftedWave * 1e-10)) / 1e9;
      else if (currentUnit === 'km_s_opt') {
        plotCoord = SpectrumEngine.SPEED_OF_LIGHT_KM_S * (shiftedWave - currentRestWave) / currentRestWave;
      }

      if (plotCoord >= viewBounds.xMin && plotCoord <= viewBounds.xMax) {
        const sx = toSvgX(plotCoord);
        markersSvg += `
          <line x1="${sx}" y1="${PADDING.top}" x2="${sx}" y2="${HEIGHT - PADDING.bottom}" stroke="#a855f7" stroke-dasharray="3 3" stroke-width="1.2" opacity="0.85"/>
          <text x="${sx}" y="${PADDING.top + 12}" fill="#c084fc" font-size="9" font-family="sans-serif" font-weight="bold" text-anchor="middle">
            ${tr.name}
          </text>
        `;
      }
    });
    markersGroup.innerHTML = markersSvg;
  }

  function setupEventListeners() {
    const chGroup = document.getElementById('crosshair-group');
    const chV = document.getElementById('ch-v');
    const chH = document.getElementById('ch-h');
    const chPt = document.getElementById('ch-pt');
    const chBox = document.getElementById('ch-box');
    const chTextX = document.getElementById('ch-text-x');
    const chTextY = document.getElementById('ch-text-y');
    const chTextV = document.getElementById('ch-text-v');

    svgRoot.addEventListener('mousemove', (e) => {
      if (currentX.length === 0) return;
      const rect = svgRoot.getBoundingClientRect();
      const svgX = ((e.clientX - rect.left) / rect.width) * WIDTH;
      const svgY = ((e.clientY - rect.top) / rect.height) * HEIGHT;

      if (svgX < PADDING.left || svgX > WIDTH - PADDING.right || svgY < PADDING.top || svgY > HEIGHT - PADDING.bottom) {
        chGroup.style.display = 'none';
        return;
      }

      const valX = fromSvgX(svgX);
      // Nearest data point
      let nearestIdx = 0;
      let minDiff = Infinity;
      for (let i = 0; i < currentX.length; i++) {
        const diff = Math.abs(currentX[i] - valX);
        if (diff < minDiff) {
          minDiff = diff;
          nearestIdx = i;
        }
      }

      const ptX = toSvgX(currentX[nearestIdx]);
      const ptY = toSvgY(currentY[nearestIdx]);

      chGroup.style.display = 'block';
      chV.setAttribute('x1', ptX);
      chV.setAttribute('x2', ptX);
      chH.setAttribute('y1', ptY);
      chH.setAttribute('y2', ptY);
      chPt.setAttribute('cx', ptX);
      chPt.setAttribute('cy', ptY);

      let boxX = ptX + 10;
      if (boxX + 175 > WIDTH - PADDING.right) boxX = ptX - 180;
      let boxY = ptY - 25;
      if (boxY < PADDING.top) boxY = PADDING.top + 5;
      if (boxY + 50 > HEIGHT - PADDING.bottom) boxY = HEIGHT - PADDING.bottom - 52;

      chBox.setAttribute('x', boxX);
      chBox.setAttribute('y', boxY);

      chTextX.setAttribute('x', boxX + 8);
      chTextX.setAttribute('y', boxY + 14);
      chTextX.textContent = `Coord: ${currentX[nearestIdx].toFixed(2)} ${currentUnit}`;

      chTextY.setAttribute('x', boxX + 8);
      chTextY.setAttribute('y', boxY + 28);
      chTextY.textContent = `Flujo: ${currentY[nearestIdx].toFixed(3)}`;

      // Radial velocity relative to reference transition
      const vRad = SpectrumEngine.SPEED_OF_LIGHT_KM_S * (currentX[nearestIdx] - currentRestWave) / currentRestWave;
      chTextV.setAttribute('x', boxX + 8);
      chTextV.setAttribute('y', boxY + 42);
      chTextV.textContent = `v_rad: ${vRad > 0 ? '+' : ''}${vRad.toFixed(1)} km/s`;
    });

    svgRoot.addEventListener('mouseleave', () => {
      chGroup.style.display = 'none';
    });

    // ROI Drag selection
    svgRoot.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      const rect = svgRoot.getBoundingClientRect();
      const svgX = ((e.clientX - rect.left) / rect.width) * WIDTH;
      if (svgX >= PADDING.left && svgX <= WIDTH - PADDING.right) {
        isSelectingROI = true;
        roiStartX = fromSvgX(svgX);
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (!isSelectingROI) return;
      isSelectingROI = false;
      const rect = svgRoot.getBoundingClientRect();
      const svgX = ((e.clientX - rect.left) / rect.width) * WIDTH;
      const roiEndX = fromSvgX(svgX);

      if (Math.abs(roiEndX - roiStartX) > 0.05 * (viewBounds.xMax - viewBounds.xMin) / PLOT_W) {
        const minR = Math.min(roiStartX, roiEndX);
        const maxR = Math.max(roiStartX, roiEndX);
        currentROI = [minR, maxR];
        render();
        if (onRoiSelectedCallback) onRoiSelectedCallback(minR, maxR);
      }
    });
  }

  return {
    init,
    setData,
    setROI,
    setFit,
    setContinuum,
    setTransitions,
    resetZoom
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = Plotter;
}
