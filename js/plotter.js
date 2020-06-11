/**
 * LineView — Plotter
 * High-precision scientific SVG spectrum chart:
 * - Observatory-style boxed axes with nice rounded ticks and inward tick marks
 * - Non-overlapping staggered catalog transition labels in top annotation band
 * - Interactive horizontal ROI selection with live drag feedback
 * - Mouse-wheel horizontal zoom, zoom-to-ROI, and reset view
 * - Crosshair snapping to nearest channel with external readout callback
 * - Standalone SVG export for publication or lab notes
 */

const Plotter = (() => {
  const WIDTH = 920;
  const HEIGHT = 430;
  const PADDING = { top: 58, right: 24, bottom: 52, left: 72 };
  const PLOT_W = WIDTH - PADDING.left - PADDING.right;
  const PLOT_H = HEIGHT - PADDING.top - PADDING.bottom;

  const THEMES = {
    light: {
      outerBg: '#ffffff',
      plotBg: '#ffffff',
      grid: '#e5e5e5',
      axis: '#000000',
      tickText: '#111111',
      axisTitle: '#000000',
      spectrum: '#000000',
      baseline: '#666666',
      fit: '#c00020',
      fitDotStroke: '#ffffff',
      markerLine: '#0047ab',
      markerText: '#003a8c',
      roiFill: '#000000',
      roiFillOpacity: '0.08',
      roiStroke: '#333333',
      roiText: '#000000',
      roiHalo: '#ffffff',
      crosshair: '#555555',
      crosshairDot: '#c00020',
      crosshairDotStroke: '#ffffff'
    },
    dark: {
      outerBg: '#000000',
      plotBg: '#000000',
      grid: '#242424',
      axis: '#cccccc',
      tickText: '#dcdcdc',
      axisTitle: '#f2f2f2',
      spectrum: '#ffffff',
      baseline: '#999999',
      fit: '#e55353',
      fitDotStroke: '#000000',
      markerLine: '#7aa8e8',
      markerText: '#9cc2ff',
      roiFill: '#ffffff',
      roiFillOpacity: '0.11',
      roiStroke: '#b3b3b3',
      roiText: '#f2f2f2',
      roiHalo: '#000000',
      crosshair: '#999999',
      crosshairDot: '#e55353',
      crosshairDotStroke: '#000000'
    }
  };

  let currentTheme = 'light';
  let svgRoot = null;
  let dragOverlay = null;
  let baseBounds = null;
  let viewBounds = null;

  let rawX = [];
  let rawY = [];
  let plotPoints = []; // sorted by x ascending for clean drawing & nearest lookup
  let currentUnit = 'mhz';
  let currentFluxUnit = 'K';
  let currentRestFreqHz = null;
  let currentDoppler = 'radio';
  let currentFrame = 'UNKNOWN';
  let currentContinuum = null;
  let currentFit = null;
  let currentROI = null; // [xMin, xMax]
  let currentTransitions = [];
  let currentRedshift = 0.0;
  let showMarkers = true;
  let currentTitle = '';

  let isSelectingROI = false;
  let roiStartSvgX = 0;
  let roiStartValX = 0;

  let onRoiSelectedCallback = null;
  let onHoverCallback = null;
  let onVisibleLinesCallback = null;

  function init(container, callbacks = {}) {
    onRoiSelectedCallback = callbacks.onRoiSelected || null;
    onHoverCallback = callbacks.onHover || null;
    onVisibleLinesCallback = callbacks.onVisibleLines || null;
    currentTheme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    const th = THEMES[currentTheme];

    container.innerHTML = `
      <div class="plot-wrapper" id="plot-wrapper">
        <svg id="spectrum-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="Gráfico del espectro astronómico">
          <defs>
            <clipPath id="plot-clip">
              <rect x="${PADDING.left}" y="${PADDING.top}" width="${PLOT_W}" height="${PLOT_H}" />
            </clipPath>
          </defs>

          <rect id="plot-outer-bg" x="0" y="0" width="${WIDTH}" height="${HEIGHT}" fill="${th.outerBg}" />
          <rect id="plot-inner-bg" x="${PADDING.left}" y="${PADDING.top}" width="${PLOT_W}" height="${PLOT_H}" fill="${th.plotBg}" />

          <g id="grid-group"></g>

          <g clip-path="url(#plot-clip)">
            <g id="roi-group"></g>
            <g id="marker-lines-group"></g>
            <g id="continuum-group"></g>
            <g id="spectrum-line-group"></g>
            <g id="fit-group"></g>
          </g>

          <g id="marker-labels-group"></g>
          <g id="axes-group"></g>

          <g id="crosshair-group" style="display: none;">
            <line id="ch-v" x1="0" y1="${PADDING.top}" x2="0" y2="${HEIGHT - PADDING.bottom}" stroke="${th.crosshair}" stroke-dasharray="3 2" stroke-width="0.9" />
            <line id="ch-h" x1="${PADDING.left}" y1="0" x2="${WIDTH - PADDING.right}" y2="0" stroke="${th.crosshair}" stroke-dasharray="3 2" stroke-width="0.9" />
            <circle id="ch-pt" cx="0" cy="0" r="3.2" fill="${th.crosshairDot}" stroke="${th.crosshairDotStroke}" stroke-width="1.2" />
          </g>
        </svg>
        <div id="roi-drag-overlay" class="roi-drag-overlay" style="display: none;"></div>
      </div>
    `;

    svgRoot = document.getElementById('spectrum-svg');
    dragOverlay = document.getElementById('roi-drag-overlay');
    setupEventListeners();
  }

  function setTheme(themeName) {
    currentTheme = themeName === 'dark' ? 'dark' : 'light';
    if (!svgRoot) return;
    const th = THEMES[currentTheme];
    const outerBg = document.getElementById('plot-outer-bg');
    const innerBg = document.getElementById('plot-inner-bg');
    const chV = document.getElementById('ch-v');
    const chH = document.getElementById('ch-h');
    const chPt = document.getElementById('ch-pt');
    if (outerBg) outerBg.setAttribute('fill', th.outerBg);
    if (innerBg) innerBg.setAttribute('fill', th.plotBg);
    if (chV) chV.setAttribute('stroke', th.crosshair);
    if (chH) chH.setAttribute('stroke', th.crosshair);
    if (chPt) {
      chPt.setAttribute('fill', th.crosshairDot);
      chPt.setAttribute('stroke', th.crosshairDotStroke);
    }
    render();
  }

  function setData(x, y, meta = {}) {
    rawX = x.slice();
    rawY = y.slice();
    currentUnit = meta.unit || 'unknown';
    currentFluxUnit = meta.fluxUnit || 'Flujo';
    currentRestFreqHz = meta.restFreqHz || null;
    currentDoppler = meta.doppler || 'radio';
    currentFrame = meta.frame || 'UNKNOWN';
    currentTitle = meta.title || '';

    plotPoints = [];
    for (let i = 0; i < rawX.length; i++) {
      if (Number.isFinite(rawX[i]) && Number.isFinite(rawY[i])) {
        plotPoints.push({ origIdx: i, x: rawX[i], y: rawY[i] });
      }
    }
    plotPoints.sort((a, b) => a.x - b.x);

    currentContinuum = null;
    currentFit = null;
    currentROI = null;

    if (plotPoints.length === 0) {
      baseBounds = { xMin: 0, xMax: 1, yMin: 0, yMax: 1 };
      viewBounds = { ...baseBounds };
      render();
      return;
    }

    const xMin = plotPoints[0].x;
    const xMax = plotPoints[plotPoints.length - 1].x;
    let yMin = Infinity;
    let yMax = -Infinity;
    for (let i = 0; i < plotPoints.length; i++) {
      if (plotPoints[i].y < yMin) yMin = plotPoints[i].y;
      if (plotPoints[i].y > yMax) yMax = plotPoints[i].y;
    }
    const ySpan = yMax - yMin || Math.abs(yMax) * 0.2 || 1.0;
    const yPadBottom = ySpan * 0.08;
    const yPadTop = ySpan * 0.14;

    baseBounds = {
      xMin,
      xMax: xMax > xMin ? xMax : xMin + 1,
      yMin: yMin - yPadBottom,
      yMax: yMax + yPadTop
    };
    viewBounds = { ...baseBounds };
    render();
  }

  function setROI(roi) {
    currentROI = roi ? [Math.min(roi[0], roi[1]), Math.max(roi[0], roi[1])] : null;
    render();
  }

  function setFit(fitData) {
    currentFit = fitData;
    render();
  }

  function setContinuum(contArray) {
    currentContinuum = contArray;
    render();
  }

  function setTransitions(transitions, redshift = 0.0, visible = true) {
    currentTransitions = transitions || [];
    currentRedshift = Number.isFinite(redshift) ? redshift : 0.0;
    showMarkers = visible;
    render();
  }

  function zoomToRange(x1, x2) {
    if (!baseBounds) return;
    const lo = Math.max(baseBounds.xMin, Math.min(x1, x2));
    const hi = Math.min(baseBounds.xMax, Math.max(x1, x2));
    if (hi - lo <= (baseBounds.xMax - baseBounds.xMin) * 1e-4) return;
    const margin = (hi - lo) * 0.25;
    viewBounds.xMin = Math.max(baseBounds.xMin, lo - margin);
    viewBounds.xMax = Math.min(baseBounds.xMax, hi + margin);
    rescaleYToVisible();
    render();
  }

  function resetZoom() {
    if (baseBounds) {
      viewBounds = { ...baseBounds };
      render();
    }
  }

  function rescaleYToVisible() {
    if (plotPoints.length === 0) return;
    let yMin = Infinity;
    let yMax = -Infinity;
    for (let i = 0; i < plotPoints.length; i++) {
      const p = plotPoints[i];
      if (p.x >= viewBounds.xMin && p.x <= viewBounds.xMax) {
        if (p.y < yMin) yMin = p.y;
        if (p.y > yMax) yMax = p.y;
      }
    }
    if (!Number.isFinite(yMin) || !Number.isFinite(yMax)) return;
    const span = yMax - yMin || 1.0;
    viewBounds.yMin = yMin - span * 0.08;
    viewBounds.yMax = yMax + span * 0.14;
  }

  function toSvgX(valX) {
    return PADDING.left + ((valX - viewBounds.xMin) / (viewBounds.xMax - viewBounds.xMin)) * PLOT_W;
  }

  function toSvgY(valY) {
    return PADDING.top + PLOT_H * (1.0 - (valY - viewBounds.yMin) / (viewBounds.yMax - viewBounds.yMin));
  }

  function fromSvgX(svgX) {
    return viewBounds.xMin + ((svgX - PADDING.left) / PLOT_W) * (viewBounds.xMax - viewBounds.xMin);
  }

  /**
   * Generate human-friendly rounded axis tick values.
   */
  function niceTicks(minVal, maxVal, targetCount) {
    const range = maxVal - minVal;
    if (!Number.isFinite(range) || range <= 0) return [minVal];
    const roughStep = range / Math.max(1, targetCount - 1);
    const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));
    const norm = roughStep / mag;
    let step;
    if (norm <= 1.2) step = 1 * mag;
    else if (norm <= 2.2) step = 2 * mag;
    else if (norm <= 3.0) step = 2.5 * mag;
    else if (norm <= 6.0) step = 5 * mag;
    else step = 10 * mag;

    const first = Math.ceil(minVal / step - 1e-9) * step;
    const ticks = [];
    for (let v = first; v <= maxVal + step * 1e-6; v += step) {
      if (v >= minVal - step * 1e-6 && v <= maxVal + step * 1e-6) {
        ticks.push(Math.abs(v) < step * 1e-9 ? 0 : v);
      }
      if (ticks.length > 20) break;
    }
    return ticks;
  }

  function formatTick(val, step) {
    if (!Number.isFinite(val)) return '';
    if (Math.abs(val) >= 1e7 || (Math.abs(val) > 0 && Math.abs(val) < 1e-4)) {
      return val.toExponential(2);
    }
    const decimals = step > 0 ? Math.max(0, Math.min(6, -Math.floor(Math.log10(step) - 1e-9))) : 2;
    return val.toFixed(decimals);
  }

  function escapeXml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function buildAxisLabel() {
    const meta = SpectrumEngine.unitMeta(currentUnit);
    if (currentUnit === 'unknown') {
      return 'Coordenada espectral [unidad UNKNOWN]';
    }
    if (SpectrumEngine.isVelocityUnit(currentUnit)) {
      const restTxt = currentRestFreqHz ? `reposo = ${SpectrumEngine.formatFreqHz(currentRestFreqHz)}` : 'sin reposo';
      return `Velocidad radial [${meta.label}] · convención ${currentDoppler} · ${restTxt} · frame: ${currentFrame}`;
    }
    return `${meta.axisName} [${meta.label}] · frame: ${currentFrame}`;
  }

  function render() {
    if (!svgRoot) return;

    const gridGroup = document.getElementById('grid-group');
    const axesGroup = document.getElementById('axes-group');
    const specLineGroup = document.getElementById('spectrum-line-group');
    const roiGroup = document.getElementById('roi-group');
    const fitGroup = document.getElementById('fit-group');
    const contGroup = document.getElementById('continuum-group');
    const markerLinesGroup = document.getElementById('marker-lines-group');
    const markerLabelsGroup = document.getElementById('marker-labels-group');

    if (plotPoints.length === 0 || !viewBounds) {
      gridGroup.innerHTML = '';
      axesGroup.innerHTML = '';
      specLineGroup.innerHTML = '';
      roiGroup.innerHTML = '';
      fitGroup.innerHTML = '';
      contGroup.innerHTML = '';
      markerLinesGroup.innerHTML = '';
      markerLabelsGroup.innerHTML = '';
      return;
    }

    const th = THEMES[currentTheme] || THEMES.light;

    // 1. Grid & Boxed Axes
    const xTicks = niceTicks(viewBounds.xMin, viewBounds.xMax, 7);
    const yTicks = niceTicks(viewBounds.yMin, viewBounds.yMax, 6);
    const xStep = xTicks.length > 1 ? Math.abs(xTicks[1] - xTicks[0]) : (viewBounds.xMax - viewBounds.xMin) / 6;
    const yStep = yTicks.length > 1 ? Math.abs(yTicks[1] - yTicks[0]) : (viewBounds.yMax - viewBounds.yMin) / 5;

    let gridSvg = '';
    let ticksSvg = '';

    for (let i = 0; i < xTicks.length; i++) {
      const val = xTicks[i];
      const sx = toSvgX(val);
      if (sx < PADDING.left - 0.5 || sx > WIDTH - PADDING.right + 0.5) continue;
      gridSvg += `<line x1="${sx.toFixed(1)}" y1="${PADDING.top}" x2="${sx.toFixed(1)}" y2="${HEIGHT - PADDING.bottom}" stroke="${th.grid}" stroke-width="0.9" />`;
      // Inward ticks top and bottom
      ticksSvg += `<line x1="${sx.toFixed(1)}" y1="${HEIGHT - PADDING.bottom}" x2="${sx.toFixed(1)}" y2="${HEIGHT - PADDING.bottom - 5}" stroke="${th.axis}" stroke-width="1" />`;
      ticksSvg += `<line x1="${sx.toFixed(1)}" y1="${PADDING.top}" x2="${sx.toFixed(1)}" y2="${PADDING.top + 5}" stroke="${th.axis}" stroke-width="1" />`;
      ticksSvg += `<text x="${sx.toFixed(1)}" y="${HEIGHT - PADDING.bottom + 16}" fill="${th.tickText}" font-size="11" text-anchor="middle" font-family="Liberation Mono, DejaVu Sans Mono, Consolas, Courier New, monospace">${formatTick(val, xStep)}</text>`;
    }

    for (let i = 0; i < yTicks.length; i++) {
      const val = yTicks[i];
      const sy = toSvgY(val);
      if (sy < PADDING.top - 0.5 || sy > HEIGHT - PADDING.bottom + 0.5) continue;
      gridSvg += `<line x1="${PADDING.left}" y1="${sy.toFixed(1)}" x2="${WIDTH - PADDING.right}" y2="${sy.toFixed(1)}" stroke="${th.grid}" stroke-width="0.9" />`;
      // Inward ticks left and right
      ticksSvg += `<line x1="${PADDING.left}" y1="${sy.toFixed(1)}" x2="${PADDING.left + 5}" y2="${sy.toFixed(1)}" stroke="${th.axis}" stroke-width="1" />`;
      ticksSvg += `<line x1="${WIDTH - PADDING.right}" y1="${sy.toFixed(1)}" x2="${WIDTH - PADDING.right - 5}" y2="${sy.toFixed(1)}" stroke="${th.axis}" stroke-width="1" />`;
      ticksSvg += `<text x="${PADDING.left - 8}" y="${(sy + 4).toFixed(1)}" fill="${th.tickText}" font-size="11" text-anchor="end" font-family="Liberation Mono, DejaVu Sans Mono, Consolas, Courier New, monospace">${formatTick(val, yStep)}</text>`;
    }

    gridGroup.innerHTML = gridSvg;

    const xAxisTitle = escapeXml(buildAxisLabel());
    const yAxisTitle = escapeXml(typeof LineViewI18n !== 'undefined' ? LineViewI18n.t('plot_y_axis', currentFluxUnit) : `Intensidad / Flujo [${currentFluxUnit}]`);

    axesGroup.innerHTML = `
      <rect x="${PADDING.left}" y="${PADDING.top}" width="${PLOT_W}" height="${PLOT_H}" fill="none" stroke="${th.axis}" stroke-width="1.2" />
      ${ticksSvg}
      <text x="${PADDING.left + PLOT_W / 2}" y="${HEIGHT - 12}" fill="${th.axisTitle}" font-size="12" font-weight="600" text-anchor="middle" font-family="Verdana, Tahoma, sans-serif">${xAxisTitle}</text>
      <text x="18" y="${PADDING.top + PLOT_H / 2}" fill="${th.axisTitle}" font-size="12" font-weight="600" text-anchor="middle" transform="rotate(-90 18 ${PADDING.top + PLOT_H / 2})" font-family="Verdana, Tahoma, sans-serif">${yAxisTitle}</text>
    `;

    // 2. ROI Band
    if (currentROI) {
      const rx1 = toSvgX(currentROI[0]);
      const rx2 = toSvgX(currentROI[1]);
      const minRx = Math.min(rx1, rx2);
      const rw = Math.max(2, Math.abs(rx2 - rx1));
      const dec = SpectrumEngine.unitMeta(currentUnit).decimals;
      const roiTxt = `ROI [${currentROI[0].toFixed(Math.min(dec, 3))}, ${currentROI[1].toFixed(Math.min(dec, 3))}]`;
      const labelX = Math.min(WIDTH - PADDING.right - 140, Math.max(PADDING.left + 6, minRx + 5));
      roiGroup.innerHTML = `
        <rect x="${minRx.toFixed(1)}" y="${PADDING.top}" width="${rw.toFixed(1)}" height="${PLOT_H}" fill="${th.roiFill}" fill-opacity="${th.roiFillOpacity}" />
        <line x1="${minRx.toFixed(1)}" y1="${PADDING.top}" x2="${minRx.toFixed(1)}" y2="${HEIGHT - PADDING.bottom}" stroke="${th.roiStroke}" stroke-width="1" stroke-dasharray="4 2" />
        <line x1="${(minRx + rw).toFixed(1)}" y1="${PADDING.top}" x2="${(minRx + rw).toFixed(1)}" y2="${HEIGHT - PADDING.bottom}" stroke="${th.roiStroke}" stroke-width="1" stroke-dasharray="4 2" />
        <text x="${labelX.toFixed(1)}" y="${HEIGHT - PADDING.bottom - 8}" fill="${th.roiText}" stroke="${th.roiHalo}" stroke-width="3" paint-order="stroke" font-size="10.5" font-weight="600" font-family="Liberation Mono, DejaVu Sans Mono, Consolas, Courier New, monospace">${escapeXml(roiTxt)}</text>
      `;
    } else {
      roiGroup.innerHTML = '';
    }

    // 3. Spectrum Curve (crisp polyline, no decorative area gradient)
    let lineD = '';
    for (let i = 0; i < plotPoints.length; i++) {
      const sx = toSvgX(plotPoints[i].x);
      const sy = toSvgY(plotPoints[i].y);
      lineD += (i === 0 ? 'M ' : ' L ') + sx.toFixed(1) + ' ' + sy.toFixed(1);
    }
    specLineGroup.innerHTML = `<path d="${lineD}" fill="none" stroke="${th.spectrum}" stroke-width="1.5" stroke-linejoin="round" />`;

    // 4. Continuum Baseline
    if (currentContinuum && currentContinuum.length === rawX.length) {
      let contD = '';
      for (let i = 0; i < plotPoints.length; i++) {
        const p = plotPoints[i];
        const sx = toSvgX(p.x);
        const sy = toSvgY(currentContinuum[p.origIdx]);
        contD += (i === 0 ? 'M ' : ' L ') + sx.toFixed(1) + ' ' + sy.toFixed(1);
      }
      contGroup.innerHTML = `<path d="${contD}" fill="none" stroke="${th.baseline}" stroke-dasharray="6 3" stroke-width="1.4" />`;
    } else {
      contGroup.innerHTML = '';
    }

    // 5. Fitted Gaussian Curve (drawn cleanly over ROI + small margin)
    if (currentFit && currentFit.fittedCurve && currentFit.fittedCurve.length === rawX.length) {
      let fitD = '';
      let started = false;
      const roiLo = currentFit.roi ? currentFit.roi[0] : -Infinity;
      const roiHi = currentFit.roi ? currentFit.roi[1] : Infinity;
      const pad = (roiHi - roiLo) * 0.35;

      for (let i = 0; i < plotPoints.length; i++) {
        const p = plotPoints[i];
        if (p.x < roiLo - pad || p.x > roiHi + pad) continue;
        const sx = toSvgX(p.x);
        const sy = toSvgY(currentFit.fittedCurve[p.origIdx]);
        fitD += (!started ? 'M ' : ' L ') + sx.toFixed(1) + ' ' + sy.toFixed(1);
        started = true;
      }
      const peakSvgX = toSvgX(currentFit.centroid);
      const peakSvgY = toSvgY(currentFit.baseline + currentFit.amplitude);
      fitGroup.innerHTML = `
        <path d="${fitD}" fill="none" stroke="${th.fit}" stroke-width="1.9" />
        <circle cx="${peakSvgX.toFixed(1)}" cy="${peakSvgY.toFixed(1)}" r="3.2" fill="${th.fit}" stroke="${th.fitDotStroke}" stroke-width="1.1" />
      `;
    } else {
      fitGroup.innerHTML = '';
    }

    // 6. Catalog Line Markers with Staggered Non-Overlapping Top Labels
    const visibleLines = [];
    if (showMarkers && currentUnit !== 'unknown') {
      for (let i = 0; i < currentTransitions.length; i++) {
        const tr = currentTransitions[i];
        // Observed frequency under redshift z: nu_obs = nu_rest / (1 + z)
        const obsFreqHz = tr.restFreqHz / (1.0 + currentRedshift);
        const coord = SpectrumEngine.freqHzToValue(obsFreqHz, currentUnit, currentRestFreqHz, currentDoppler);
        if (Number.isFinite(coord) && coord >= viewBounds.xMin && coord <= viewBounds.xMax) {
          visibleLines.push({
            tr,
            coord,
            sx: toSvgX(coord)
          });
        }
      }
      visibleLines.sort((a, b) => a.sx - b.sx);
    }

    let mLinesSvg = '';
    let mLabelsSvg = '';

    // 3 non-overlapping horizontal label rows in the dedicated top annotation band (y = 14, 29, 44)
    const rowY = [46, 30, 15];
    const rowLastRight = [-1e9, -1e9, -1e9];

    for (let i = 0; i < visibleLines.length; i++) {
      const item = visibleLines[i];
      const sx = item.sx;
      const label = item.tr.name;
      const estWidth = Math.max(44, label.length * 6.8 + 10);

      // Pick lowest-collision tier
      let chosenRow = 0;
      let placed = false;
      for (let r = 0; r < rowY.length; r++) {
        if (sx - estWidth / 2 > rowLastRight[r] + 6) {
          chosenRow = r;
          placed = true;
          break;
        }
      }
      if (!placed) {
        // Pick row with smallest rightmost occupancy
        chosenRow = 0;
        for (let r = 1; r < rowY.length; r++) {
          if (rowLastRight[r] < rowLastRight[chosenRow]) chosenRow = r;
        }
      }

      const clampedX = Math.max(PADDING.left + estWidth / 2, Math.min(WIDTH - PADDING.right - estWidth / 2, sx));
      rowLastRight[chosenRow] = clampedX + estWidth / 2;

      mLinesSvg += `<line x1="${sx.toFixed(1)}" y1="${PADDING.top}" x2="${sx.toFixed(1)}" y2="${HEIGHT - PADDING.bottom}" stroke="${th.markerLine}" stroke-dasharray="2 3" stroke-width="1" opacity="0.85" />`;
      // Leader tick from top box edge up to label row
      mLabelsSvg += `
        <line x1="${sx.toFixed(1)}" y1="${PADDING.top}" x2="${sx.toFixed(1)}" y2="${rowY[chosenRow] + 3}" stroke="${th.markerLine}" stroke-width="0.9" opacity="0.75" />
        <text x="${clampedX.toFixed(1)}" y="${rowY[chosenRow]}" fill="${th.markerText}" font-size="10.5" font-weight="600" text-anchor="middle" font-family="Verdana, Tahoma, sans-serif">${escapeXml(label)}</text>
      `;
    }

    markerLinesGroup.innerHTML = mLinesSvg;
    markerLabelsGroup.innerHTML = mLabelsSvg;

    if (onVisibleLinesCallback) {
      onVisibleLinesCallback(visibleLines);
    }
  }

  function findNearestPoint(valX) {
    if (plotPoints.length === 0) return null;
    // Binary search on sorted plotPoints
    let lo = 0;
    let hi = plotPoints.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (plotPoints[mid].x < valX) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0 && Math.abs(plotPoints[lo - 1].x - valX) < Math.abs(plotPoints[lo].x - valX)) {
      return plotPoints[lo - 1];
    }
    return plotPoints[lo];
  }

  function setupEventListeners() {
    const chGroup = document.getElementById('crosshair-group');
    const chV = document.getElementById('ch-v');
    const chH = document.getElementById('ch-h');
    const chPt = document.getElementById('ch-pt');

    svgRoot.addEventListener('mousemove', (e) => {
      if (plotPoints.length === 0 || !viewBounds) return;
      const rect = svgRoot.getBoundingClientRect();
      const svgX = ((e.clientX - rect.left) / rect.width) * WIDTH;
      const svgY = ((e.clientY - rect.top) / rect.height) * HEIGHT;

      if (isSelectingROI && dragOverlay) {
        const clampedSvgX = Math.max(PADDING.left, Math.min(WIDTH - PADDING.right, svgX));
        const leftPct = (Math.min(roiStartSvgX, clampedSvgX) / WIDTH) * 100;
        const widthPct = (Math.abs(clampedSvgX - roiStartSvgX) / WIDTH) * 100;
        const topPct = (PADDING.top / HEIGHT) * 100;
        const heightPct = (PLOT_H / HEIGHT) * 100;
        dragOverlay.style.display = 'block';
        dragOverlay.style.left = `${leftPct}%`;
        dragOverlay.style.width = `${widthPct}%`;
        dragOverlay.style.top = `${topPct}%`;
        dragOverlay.style.height = `${heightPct}%`;
      }

      if (svgX < PADDING.left || svgX > WIDTH - PADDING.right || svgY < PADDING.top || svgY > HEIGHT - PADDING.bottom) {
        chGroup.style.display = 'none';
        if (onHoverCallback) onHoverCallback(null);
        return;
      }

      const valX = fromSvgX(svgX);
      const nearest = findNearestPoint(valX);
      if (!nearest) return;

      const ptX = toSvgX(nearest.x);
      const ptY = toSvgY(nearest.y);

      chGroup.style.display = 'block';
      chV.setAttribute('x1', ptX.toFixed(1));
      chV.setAttribute('x2', ptX.toFixed(1));
      chH.setAttribute('y1', ptY.toFixed(1));
      chH.setAttribute('y2', ptY.toFixed(1));
      chPt.setAttribute('cx', ptX.toFixed(1));
      chPt.setAttribute('cy', ptY.toFixed(1));

      if (onHoverCallback) {
        onHoverCallback({
          channel: nearest.origIdx,
          x: nearest.x,
          y: nearest.y
        });
      }
    });

    svgRoot.addEventListener('mouseleave', () => {
      chGroup.style.display = 'none';
      if (onHoverCallback) onHoverCallback(null);
    });

    // Horizontal drag to select ROI
    svgRoot.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || plotPoints.length === 0 || !viewBounds) return;
      const rect = svgRoot.getBoundingClientRect();
      const svgX = ((e.clientX - rect.left) / rect.width) * WIDTH;
      const svgY = ((e.clientY - rect.top) / rect.height) * HEIGHT;
      if (svgX >= PADDING.left && svgX <= WIDTH - PADDING.right && svgY >= PADDING.top && svgY <= HEIGHT - PADDING.bottom) {
        isSelectingROI = true;
        roiStartSvgX = svgX;
        roiStartValX = fromSvgX(svgX);
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (!isSelectingROI) return;
      isSelectingROI = false;
      if (dragOverlay) dragOverlay.style.display = 'none';

      const rect = svgRoot.getBoundingClientRect();
      const rawSvgX = ((e.clientX - rect.left) / rect.width) * WIDTH;
      const clampedSvgX = Math.max(PADDING.left, Math.min(WIDTH - PADDING.right, rawSvgX));
      const roiEndValX = fromSvgX(clampedSvgX);

      if (Math.abs(clampedSvgX - roiStartSvgX) > 4) {
        const minR = Math.min(roiStartValX, roiEndValX);
        const maxR = Math.max(roiStartValX, roiEndValX);
        currentROI = [minR, maxR];
        render();
        if (onRoiSelectedCallback) onRoiSelectedCallback(minR, maxR);
      }
    });

    // Mouse wheel horizontal zoom around cursor
    svgRoot.addEventListener('wheel', (e) => {
      if (plotPoints.length === 0 || !viewBounds || !baseBounds) return;
      const rect = svgRoot.getBoundingClientRect();
      const svgX = ((e.clientX - rect.left) / rect.width) * WIDTH;
      if (svgX < PADDING.left || svgX > WIDTH - PADDING.right) return;

      e.preventDefault();
      const focusX = fromSvgX(svgX);
      const factor = e.deltaY > 0 ? 1.25 : 0.8;
      const curSpan = viewBounds.xMax - viewBounds.xMin;
      const fullSpan = baseBounds.xMax - baseBounds.xMin;
      const nextSpan = Math.min(fullSpan, Math.max(fullSpan * 0.01, curSpan * factor));
      const ratio = (focusX - viewBounds.xMin) / curSpan;

      let nextMin = focusX - ratio * nextSpan;
      let nextMax = nextMin + nextSpan;
      if (nextMin < baseBounds.xMin) {
        nextMin = baseBounds.xMin;
        nextMax = Math.min(baseBounds.xMax, nextMin + nextSpan);
      }
      if (nextMax > baseBounds.xMax) {
        nextMax = baseBounds.xMax;
        nextMin = Math.max(baseBounds.xMin, nextMax - nextSpan);
      }
      viewBounds.xMin = nextMin;
      viewBounds.xMax = nextMax;
      rescaleYToVisible();
      render();
    }, { passive: false });

    // Double-click resets zoom
    svgRoot.addEventListener('dblclick', () => {
      resetZoom();
    });
  }

  /**
   * Build a clean, self-contained SVG string for download.
   */
  function exportSvgString() {
    if (!svgRoot) return '';
    const clone = svgRoot.cloneNode(true);
    const ch = clone.querySelector('#crosshair-group');
    if (ch) ch.remove();
    clone.setAttribute('width', String(WIDTH));
    clone.setAttribute('height', String(HEIGHT));
    clone.removeAttribute('style');
    if (currentTitle) {
      const titleEl = document.createElementNS('http://www.w3.org/2000/svg', 'title');
      titleEl.textContent = currentTitle;
      clone.insertBefore(titleEl, clone.firstChild);
    }
    const serializer = new XMLSerializer();
    return '<?xml version="1.0" encoding="UTF-8"?>\n' + serializer.serializeToString(clone);
  }

  return {
    init,
    setTheme,
    setData,
    setROI,
    setFit,
    setContinuum,
    setTransitions,
    zoomToRange,
    resetZoom,
    exportSvgString
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = Plotter;
}
