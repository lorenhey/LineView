/**
 * LineView — SpectrumEngine
 * Coordinate transformations (frequency, wavelength, velocity),
 * radio / optical / relativistic Doppler conventions,
 * polynomial baseline estimation, non-parametric ROI measurements,
 * and damped Gauss-Newton (Levenberg-Marquardt) Gaussian fitting.
 */

const SpectrumEngine = (() => {
  const C_M_S = 299792458.0;
  const C_KM_S = 299792.458;
  const FWHM_FACTOR = 2.0 * Math.sqrt(2.0 * Math.LN2); // ~2.354820045

  const UNITS = {
    hz:       { id: 'hz',       label: 'Hz',   kind: 'frequency',  axisName: 'Frecuencia',       decimals: 1 },
    khz:      { id: 'khz',      label: 'kHz',  kind: 'frequency',  axisName: 'Frecuencia',       decimals: 3 },
    mhz:      { id: 'mhz',      label: 'MHz',  kind: 'frequency',  axisName: 'Frecuencia',       decimals: 4 },
    ghz:      { id: 'ghz',      label: 'GHz',  kind: 'frequency',  axisName: 'Frecuencia',       decimals: 5 },
    angstrom: { id: 'angstrom', label: 'Å',    kind: 'wavelength', axisName: 'Longitud de onda', decimals: 2 },
    nm:       { id: 'nm',       label: 'nm',   kind: 'wavelength', axisName: 'Longitud de onda', decimals: 3 },
    um:       { id: 'um',       label: 'µm',   kind: 'wavelength', axisName: 'Longitud de onda', decimals: 4 },
    mm:       { id: 'mm',       label: 'mm',   kind: 'wavelength', axisName: 'Longitud de onda', decimals: 4 },
    cm:       { id: 'cm',       label: 'cm',   kind: 'wavelength', axisName: 'Longitud de onda', decimals: 4 },
    kms:      { id: 'kms',      label: 'km/s', kind: 'velocity',   axisName: 'Velocidad radial', decimals: 2 },
    ms:       { id: 'ms',       label: 'm/s',  kind: 'velocity',   axisName: 'Velocidad radial', decimals: 1 },
    unknown:  { id: 'unknown',  label: 'UNKNOWN', kind: 'unknown', axisName: 'Coordenada espectral', decimals: 3 }
  };

  function isVelocityUnit(unit) {
    return unit === 'kms' || unit === 'ms';
  }

  function unitLabel(unit) {
    return (UNITS[unit] && UNITS[unit].label) || unit || 'UNKNOWN';
  }

  function unitMeta(unit) {
    return UNITS[unit] || UNITS.unknown;
  }

  /**
   * Convert a single spectral value from `unit` to frequency in Hz.
   */
  function valueToFreqHz(val, unit, restFreqHz = null, doppler = 'radio') {
    if (!Number.isFinite(val)) return NaN;
    switch (unit) {
      case 'hz':       return val;
      case 'khz':      return val * 1e3;
      case 'mhz':      return val * 1e6;
      case 'ghz':      return val * 1e9;
      case 'angstrom': return val > 0 ? C_M_S / (val * 1e-10) : NaN;
      case 'nm':       return val > 0 ? C_M_S / (val * 1e-9) : NaN;
      case 'um':       return val > 0 ? C_M_S / (val * 1e-6) : NaN;
      case 'mm':       return val > 0 ? C_M_S / (val * 1e-3) : NaN;
      case 'cm':       return val > 0 ? C_M_S / (val * 1e-2) : NaN;
      case 'kms':
      case 'ms': {
        if (!restFreqHz || restFreqHz <= 0) return NaN;
        const vMs = unit === 'kms' ? val * 1000.0 : val;
        const beta = vMs / C_M_S;
        if (doppler === 'radio') {
          return restFreqHz * (1.0 - beta);
        }
        if (doppler === 'optical') {
          if (1.0 + beta <= 0) return NaN;
          return restFreqHz / (1.0 + beta);
        }
        if (doppler === 'relativistic') {
          if (Math.abs(beta) >= 1.0) return NaN;
          return restFreqHz * Math.sqrt((1.0 - beta) / (1.0 + beta));
        }
        return NaN;
      }
      default:
        return NaN;
    }
  }

  /**
   * Convert a single frequency in Hz to target `unit`.
   */
  function freqHzToValue(freqHz, unit, restFreqHz = null, doppler = 'radio') {
    if (!Number.isFinite(freqHz)) return NaN;
    switch (unit) {
      case 'hz':       return freqHz;
      case 'khz':      return freqHz / 1e3;
      case 'mhz':      return freqHz / 1e6;
      case 'ghz':      return freqHz / 1e9;
      case 'angstrom': return freqHz > 0 ? (C_M_S / freqHz) * 1e10 : NaN;
      case 'nm':       return freqHz > 0 ? (C_M_S / freqHz) * 1e9 : NaN;
      case 'um':       return freqHz > 0 ? (C_M_S / freqHz) * 1e6 : NaN;
      case 'mm':       return freqHz > 0 ? (C_M_S / freqHz) * 1e3 : NaN;
      case 'cm':       return freqHz > 0 ? (C_M_S / freqHz) * 1e2 : NaN;
      case 'kms':
      case 'ms': {
        const vKmS = freqHzToVelocityKmS(freqHz, restFreqHz, doppler);
        if (!Number.isFinite(vKmS)) return NaN;
        return unit === 'kms' ? vKmS : vKmS * 1000.0;
      }
      default:
        return NaN;
    }
  }

  /**
   * Exact Doppler velocity in km/s from observed frequency and rest frequency.
   * Conventions are strictly separated and never mixed:
   * - radio:        v = c * (nu0 - nu) / nu0
   * - optical:      v = c * (lambda - lambda0) / lambda0 = c * (nu0 - nu) / nu
   * - relativistic: v = c * (nu0^2 - nu^2) / (nu0^2 + nu^2)
   */
  function freqHzToVelocityKmS(freqHz, restFreqHz, doppler = 'radio') {
    if (!Number.isFinite(freqHz) || !Number.isFinite(restFreqHz) || restFreqHz <= 0 || freqHz <= 0) {
      return NaN;
    }
    if (doppler === 'radio') {
      return C_KM_S * (restFreqHz - freqHz) / restFreqHz;
    }
    if (doppler === 'optical') {
      return C_KM_S * (restFreqHz - freqHz) / freqHz;
    }
    if (doppler === 'relativistic') {
      const r = freqHz / restFreqHz;
      const r2 = r * r;
      return C_KM_S * (1.0 - r2) / (1.0 + r2);
    }
    return NaN;
  }

  /**
   * Convert an array of spectral coordinates between units.
   * Throws an Error with a clear scientific message when conversion is undefined.
   */
  function convertAxis(values, fromUnit, toUnit, restFreqHz = null, doppler = 'radio') {
    if (fromUnit === toUnit) return values.slice();
    if (fromUnit === 'unknown' || toUnit === 'unknown') {
      throw new Error(typeof LineViewI18n !== 'undefined' ? LineViewI18n.t('err_unknown_unit') : 'Unidad espectral desconocida: asigná una unidad física al archivo antes de convertir el eje.');
    }
    if ((isVelocityUnit(fromUnit) || isVelocityUnit(toUnit)) && (!restFreqHz || restFreqHz <= 0)) {
      throw new Error(typeof LineViewI18n !== 'undefined' ? LineViewI18n.t('notice_vel_no_rest') : 'Velocity conversion unavailable: no rest frequency selected.');
    }
    const out = new Array(values.length);
    for (let i = 0; i < values.length; i++) {
      const fHz = valueToFreqHz(values[i], fromUnit, restFreqHz, doppler);
      out[i] = freqHzToValue(fHz, toUnit, restFreqHz, doppler);
    }
    return out;
  }

  function convertSingle(val, fromUnit, toUnit, restFreqHz = null, doppler = 'radio') {
    if (fromUnit === toUnit) return val;
    if (fromUnit === 'unknown' || toUnit === 'unknown') return NaN;
    const fHz = valueToFreqHz(val, fromUnit, restFreqHz, doppler);
    return freqHzToValue(fHz, toUnit, restFreqHz, doppler);
  }

  /**
   * Format a frequency in Hz into a readable radio/spectroscopic unit.
   */
  function formatFreqHz(freqHz) {
    if (!Number.isFinite(freqHz) || freqHz <= 0) return '—';
    if (freqHz >= 1e12) return `${(freqHz / 1e12).toFixed(5)} THz`;
    if (freqHz >= 1e10) return `${(freqHz / 1e9).toFixed(5)} GHz`;
    if (freqHz >= 1e6)  return `${(freqHz / 1e6).toFixed(4)} MHz`;
    if (freqHz >= 1e3)  return `${(freqHz / 1e3).toFixed(3)} kHz`;
    return `${freqHz.toFixed(1)} Hz`;
  }

  /**
   * Solve linear system A * x = b via Gaussian elimination with partial pivoting.
   */
  function solveLinearSystem(A, b) {
    const n = b.length;
    const M = A.map((row, i) => [...row, b[i]]);

    for (let i = 0; i < n; i++) {
      let maxEl = Math.abs(M[i][i]);
      let maxRow = i;
      for (let k = i + 1; k < n; k++) {
        if (Math.abs(M[k][i]) > maxEl) {
          maxEl = Math.abs(M[k][i]);
          maxRow = k;
        }
      }
      if (maxRow !== i) {
        const tmp = M[maxRow];
        M[maxRow] = M[i];
        M[i] = tmp;
      }
      if (Math.abs(M[i][i]) < 1e-14) continue;
      for (let k = i + 1; k < n; k++) {
        const factor = M[k][i] / M[i][i];
        M[k][i] = 0;
        for (let j = i + 1; j <= n; j++) {
          M[k][j] -= factor * M[i][j];
        }
      }
    }

    const x = new Float64Array(n);
    for (let i = n - 1; i >= 0; i--) {
      let sum = M[i][n];
      for (let j = i + 1; j < n; j++) {
        sum -= M[i][j] * x[j];
      }
      x[i] = Math.abs(M[i][i]) > 1e-14 ? sum / M[i][i] : 0;
    }
    return x;
  }

  /**
   * Polynomial baseline fit masking excluded spectral line intervals.
   */
  function fitContinuum(x, y, order = 1, maskIntervals = []) {
    const n = x.length;
    const fitX = [];
    const fitY = [];

    for (let i = 0; i < n; i++) {
      let masked = false;
      for (let j = 0; j < maskIntervals.length; j++) {
        const lo = Math.min(maskIntervals[j][0], maskIntervals[j][1]);
        const hi = Math.max(maskIntervals[j][0], maskIntervals[j][1]);
        if (x[i] >= lo && x[i] <= hi) {
          masked = true;
          break;
        }
      }
      if (!masked && Number.isFinite(x[i]) && Number.isFinite(y[i])) {
        fitX.push(x[i]);
        fitY.push(y[i]);
      }
    }

    if (fitX.length < order + 1) {
      return null;
    }

    const m = fitX.length;
    const p = order + 1;

    let meanX = 0;
    for (let i = 0; i < m; i++) meanX += fitX[i];
    meanX /= m;

    let scaleX = 0;
    for (let i = 0; i < m; i++) scaleX = Math.max(scaleX, Math.abs(fitX[i] - meanX));
    if (scaleX < 1e-12) scaleX = 1.0;

    const ATA = Array.from({ length: p }, () => new Float64Array(p));
    const ATb = new Float64Array(p);

    for (let i = 0; i < m; i++) {
      const xn = (fitX[i] - meanX) / scaleX;
      const powers = new Float64Array(p);
      let xPow = 1.0;
      for (let k = 0; k < p; k++) {
        powers[k] = xPow;
        xPow *= xn;
      }
      for (let r = 0; r < p; r++) {
        ATb[r] += powers[r] * fitY[i];
        for (let c = 0; c < p; c++) {
          ATA[r][c] += powers[r] * powers[c];
        }
      }
    }

    const coeffs = solveLinearSystem(ATA, ATb);
    const continuum = new Float64Array(n);
    const subtracted = new Float64Array(n);

    for (let i = 0; i < n; i++) {
      const xn = (x[i] - meanX) / scaleX;
      let val = 0;
      let xPow = 1.0;
      for (let k = 0; k < p; k++) {
        val += coeffs[k] * xPow;
        xPow *= xn;
      }
      continuum[i] = val;
      subtracted[i] = y[i] - val;
    }

    // Off-line RMS over unmasked points
    let rss = 0;
    for (let i = 0; i < m; i++) {
      const xn = (fitX[i] - meanX) / scaleX;
      let val = 0;
      let xPow = 1.0;
      for (let k = 0; k < p; k++) {
        val += coeffs[k] * xPow;
        xPow *= xn;
      }
      const d = fitY[i] - val;
      rss += d * d;
    }
    const baselineRms = Math.sqrt(rss / m);

    return {
      continuum: Array.from(continuum),
      subtracted: Array.from(subtracted),
      coeffs: Array.from(coeffs),
      order,
      unmaskedPoints: m,
      baselineRms
    };
  }

  /**
   * Collect sorted points inside [min(x1,x2), max(x1,x2)].
   */
  function extractSortedSlice(x, y, x1, x2, continuumY = null) {
    const lo = Math.min(x1, x2);
    const hi = Math.max(x1, x2);
    const pts = [];
    for (let i = 0; i < x.length; i++) {
      if (Number.isFinite(x[i]) && Number.isFinite(y[i]) && x[i] >= lo && x[i] <= hi) {
        pts.push({
          idx: i,
          x: x[i],
          y: y[i],
          c: continuumY ? continuumY[i] : null
        });
      }
    }
    pts.sort((a, b) => a.x - b.x);
    return pts;
  }

  /**
   * Measure spectral line properties over a Region of Interest [x1, x2].
   * Works cleanly for both emission and absorption features and arbitrary spectral units.
   */
  function measureRegion(x, y, x1, x2, options = {}) {
    const {
      continuumY = null,
      unit = 'unknown',
      restFreqHz = null,
      doppler = 'radio'
    } = options;

    const pts = extractSortedSlice(x, y, x1, x2, continuumY);
    if (pts.length < 3) return null;

    const n = pts.length;
    const xStart = pts[0].x;
    const xEnd = pts[n - 1].x;
    const xSpan = xEnd - xStart || 1.0;

    // Local linear baseline fallback if no global continuum was fitted
    const cStart = pts[0].c !== null ? pts[0].c : pts[0].y;
    const cEnd = pts[n - 1].c !== null ? pts[n - 1].c : pts[n - 1].y;

    let maxY = -Infinity;
    let minY = Infinity;
    let maxIdx = 0;
    let minIdx = 0;
    let maxAbsNet = -1;
    let extIdx = 0;
    let sumY = 0;

    const cVals = new Array(n);
    const netVals = new Array(n);

    for (let k = 0; k < n; k++) {
      const p = pts[k];
      const frac = (p.x - xStart) / xSpan;
      const cLevel = p.c !== null ? p.c : (cStart + frac * (cEnd - cStart));
      const net = p.y - cLevel;
      cVals[k] = cLevel;
      netVals[k] = net;
      sumY += p.y;

      if (p.y > maxY) { maxY = p.y; maxIdx = k; }
      if (p.y < minY) { minY = p.y; minIdx = k; }
      if (Math.abs(net) > maxAbsNet) {
        maxAbsNet = Math.abs(net);
        extIdx = k;
      }
    }

    const isAbsorption = netVals[extIdx] < 0;
    const sign = isAbsorption ? -1.0 : 1.0;

    let sumWX = 0;
    let sumW = 0;
    let integratedNet = 0;
    let integratedRaw = 0;
    let eqWidth = 0;
    let eqWidthValid = true;

    for (let k = 0; k < n; k++) {
      const signedNet = sign * netVals[k];
      if (signedNet > 0) {
        sumWX += pts[k].x * signedNet;
        sumW += signedNet;
      }
      if (k > 0) {
        const dx = pts[k].x - pts[k - 1].x;
        integratedNet += 0.5 * (netVals[k] + netVals[k - 1]) * dx;
        integratedRaw += 0.5 * (pts[k].y + pts[k - 1].y) * dx;

        const cMid = 0.5 * (cVals[k] + cVals[k - 1]);
        const yMid = 0.5 * (pts[k].y + pts[k - 1].y);
        if (cMid > 1e-9) {
          eqWidth += (1.0 - yMid / cMid) * dx;
        } else {
          eqWidthValid = false;
        }
      }
    }

    const centroid = sumW > 0 ? sumWX / sumW : pts[extIdx].x;

    // Local RMS around mean inside ROI
    const meanY = sumY / n;
    let varSum = 0;
    for (let k = 0; k < n; k++) {
      const d = pts[k].y - meanY;
      varSum += d * d;
    }
    const rms = Math.sqrt(varSum / n);

    // Non-parametric FWHM on continuum-subtracted signal (works for emission & absorption)
    const halfLevel = 0.5 * sign * netVals[extIdx];
    let leftX = pts[0].x;
    let rightX = pts[n - 1].x;

    for (let k = extIdx; k > 0; k--) {
      const vCur = sign * netVals[k];
      const vPrev = sign * netVals[k - 1];
      if (vCur >= halfLevel && vPrev <= halfLevel) {
        const denom = vCur - vPrev;
        leftX = denom !== 0
          ? pts[k - 1].x + (halfLevel - vPrev) * (pts[k].x - pts[k - 1].x) / denom
          : pts[k - 1].x;
        break;
      }
    }

    for (let k = extIdx; k < n - 1; k++) {
      const vCur = sign * netVals[k];
      const vNext = sign * netVals[k + 1];
      if (vCur >= halfLevel && vNext <= halfLevel) {
        const denom = vCur - vNext;
        rightX = denom !== 0
          ? pts[k].x + (vCur - halfLevel) * (pts[k + 1].x - pts[k].x) / denom
          : pts[k + 1].x;
        break;
      }
    }

    const fwhm = Math.abs(rightX - leftX);

    // Exact radial velocity and velocity width from physical frequency conversion
    let radialVelocityKmS = null;
    let fwhmKmS = null;
    let velocityDispersionKmS = null;

    if (unit !== 'unknown' && restFreqHz && restFreqHz > 0) {
      const cenFreqHz = valueToFreqHz(centroid, unit, restFreqHz, doppler);
      const vCen = freqHzToVelocityKmS(cenFreqHz, restFreqHz, doppler);
      if (Number.isFinite(vCen)) {
        radialVelocityKmS = vCen;
      }
      const leftFreqHz = valueToFreqHz(leftX, unit, restFreqHz, doppler);
      const rightFreqHz = valueToFreqHz(rightX, unit, restFreqHz, doppler);
      const vLeft = freqHzToVelocityKmS(leftFreqHz, restFreqHz, doppler);
      const vRight = freqHzToVelocityKmS(rightFreqHz, restFreqHz, doppler);
      if (Number.isFinite(vLeft) && Number.isFinite(vRight)) {
        fwhmKmS = Math.abs(vRight - vLeft);
        velocityDispersionKmS = fwhmKmS / FWHM_FACTOR;
      }
    }

    return {
      xMin: xStart,
      xMax: xEnd,
      numPoints: n,
      featureType: isAbsorption ? 'absorption' : 'emission',
      peakX: pts[maxIdx].x,
      peakFlux: maxY,
      minX: pts[minIdx].x,
      minFlux: minY,
      extremumX: pts[extIdx].x,
      centroid,
      fwhm,
      integratedFlux: integratedNet,
      integratedRaw,
      equivalentWidth: eqWidthValid ? eqWidth : null,
      rms,
      mean: meanY,
      radialVelocityKmS,
      fwhmKmS,
      velocityDispersionKmS
    };
  }

  /**
   * Fit a 1D Gaussian profile (emission or absorption) over [x1, x2]:
   *   y(x) = y0 + A * exp(-(x - mu)^2 / (2 * sigma^2))
   * Uses Levenberg-Marquardt damping on normalized coordinates for numerical stability
   * across MHz, GHz, Å, and km/s scales.
   */
  function fitGaussianProfile(x, y, x1, x2, continuumY = null) {
    const pts = extractSortedSlice(x, y, x1, x2, continuumY);
    if (pts.length < 5) return null;

    const n = pts.length;
    const xStart = pts[0].x;
    const xEnd = pts[n - 1].x;
    const span = xEnd - xStart;
    if (span <= 0) return null;

    // Normalize x into [-1, 1] so Jacobian conditioning is identical in Hz, GHz, Å, or km/s
    const xMid = 0.5 * (xStart + xEnd);
    const xHalf = 0.5 * span;

    // Baseline estimate: mean of fitted continuum in ROI or edge average
    let baseLevel = 0;
    if (continuumY) {
      for (let k = 0; k < n; k++) baseLevel += pts[k].c;
      baseLevel /= n;
    } else {
      baseLevel = 0.5 * (pts[0].y + pts[n - 1].y);
    }

    // Initial guess supporting both emission (A > 0) and absorption (A < 0)
    let extIdx = 0;
    let maxDev = -1;
    for (let k = 0; k < n; k++) {
      const dev = Math.abs(pts[k].y - baseLevel);
      if (dev > maxDev) {
        maxDev = dev;
        extIdx = k;
      }
    }
    const sign = (pts[extIdx].y - baseLevel) < 0 ? -1.0 : 1.0;

    let sumW = 0, sumWX = 0, sumWX2 = 0;
    for (let k = 0; k < n; k++) {
      const xn = (pts[k].x - xMid) / xHalf;
      const w = Math.max(0, sign * (pts[k].y - baseLevel));
      sumW += w;
      sumWX += w * xn;
      sumWX2 += w * xn * xn;
    }

    let y0 = baseLevel;
    let amp = pts[extIdx].y - baseLevel;
    if (Math.abs(amp) < 1e-9) return null;
    let muN = sumW > 0 ? sumWX / sumW : (pts[extIdx].x - xMid) / xHalf;
    let varN = sumW > 0 ? Math.max(0.0025, (sumWX2 / sumW) - muN * muN) : 0.09;
    let sigmaN = Math.min(1.5, Math.max(0.03, Math.sqrt(varN)));

    let lambda = 1e-2;
    const evalCost = (pY0, pA, pMu, pSig) => {
      let s = 0;
      for (let k = 0; k < n; k++) {
        const xn = (pts[k].x - xMid) / xHalf;
        const z = (xn - pMu) / pSig;
        const r = pts[k].y - (pY0 + pA * Math.exp(-0.5 * z * z));
        s += r * r;
      }
      return s;
    };

    let currentCost = evalCost(y0, amp, muN, sigmaN);

    for (let iter = 0; iter < 40; iter++) {
      const JtJ = Array.from({ length: 4 }, () => new Float64Array(4));
      const Jtr = new Float64Array(4);

      for (let k = 0; k < n; k++) {
        const xn = (pts[k].x - xMid) / xHalf;
        const z = (xn - muN) / sigmaN;
        const g = Math.exp(-0.5 * z * z);
        const r = pts[k].y - (y0 + amp * g);

        const J = [
          1.0,
          g,
          amp * g * (z / sigmaN),
          amp * g * (z * z / sigmaN)
        ];

        for (let rIdx = 0; rIdx < 4; rIdx++) {
          Jtr[rIdx] += J[rIdx] * r;
          for (let cIdx = 0; cIdx < 4; cIdx++) {
            JtJ[rIdx][cIdx] += J[rIdx] * J[cIdx];
          }
        }
      }

      const A = JtJ.map((row, idx) => {
        const copy = Array.from(row);
        copy[idx] = copy[idx] * (1.0 + lambda) + 1e-9;
        return copy;
      });

      const delta = solveLinearSystem(A, Jtr);
      const nextY0 = y0 + delta[0];
      const nextAmp = amp + delta[1];
      const nextMuN = muN + delta[2];
      const nextSigmaN = Math.max(0.005, Math.min(4.0, sigmaN + delta[3]));

      const nextCost = evalCost(nextY0, nextAmp, nextMuN, nextSigmaN);
      if (Number.isFinite(nextCost) && nextCost < currentCost) {
        const improvement = Math.abs(currentCost - nextCost) / (currentCost || 1);
        y0 = nextY0;
        amp = nextAmp;
        muN = nextMuN;
        sigmaN = nextSigmaN;
        currentCost = nextCost;
        lambda = Math.max(1e-6, lambda * 0.4);
        if (improvement < 1e-9) break;
      } else {
        lambda = Math.min(1e6, lambda * 4.0);
      }
    }

    const mu = xMid + muN * xHalf;
    const sigma = sigmaN * xHalf;
    const fwhm = FWHM_FACTOR * sigma;
    const area = amp * sigma * Math.sqrt(2.0 * Math.PI);

    // Evaluate fitted curve across full x range (only drawn cleanly around / over axis)
    const fittedCurve = x.map(xi => y0 + amp * Math.exp(-0.5 * Math.pow((xi - mu) / sigma, 2)));

    // Goodness of fit inside ROI
    let meanY = 0;
    for (let k = 0; k < n; k++) meanY += pts[k].y;
    meanY /= n;

    let ssTot = 0;
    let ssRes = 0;
    for (let k = 0; k < n; k++) {
      const yMod = y0 + amp * Math.exp(-0.5 * Math.pow((pts[k].x - mu) / sigma, 2));
      const r = pts[k].y - yMod;
      ssRes += r * r;
      const d = pts[k].y - meanY;
      ssTot += d * d;
    }

    const rSquared = ssTot > 0 ? Math.max(0, Math.min(1.0, 1.0 - ssRes / ssTot)) : 0;
    const residualRms = Math.sqrt(ssRes / n);

    return {
      baseline: y0,
      amplitude: amp,
      centroid: mu,
      sigma,
      fwhm,
      area,
      rSquared,
      residualRms,
      fittedCurve,
      roi: [xStart, xEnd]
    };
  }

  return {
    C_M_S,
    C_KM_S,
    FWHM_FACTOR,
    UNITS,
    isVelocityUnit,
    unitLabel,
    unitMeta,
    valueToFreqHz,
    freqHzToValue,
    freqHzToVelocityKmS,
    convertAxis,
    convertSingle,
    formatFreqHz,
    fitContinuum,
    measureRegion,
    fitGaussianProfile
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = SpectrumEngine;
}
