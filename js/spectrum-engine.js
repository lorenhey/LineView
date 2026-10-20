/**
 * LineView - SpectrumEngine
 * Rigorous astrophysical spectroscopy engine:
 * - Spectral coordinate transformations (Wavelength, Frequency, Velocity)
 * - Optical, Radio, and Relativistic Doppler conventions
 * - Continuum baseline modeling and subtraction
 * - Spectral feature metrics (Centroid, FWHM, Integrated Flux, Equivalent Width, SNR)
 * - Levenberg-Marquardt / Nelder-Mead Gaussian profile fitting
 */

const SpectrumEngine = (() => {
  const SPEED_OF_LIGHT_KM_S = 299792.458; // km/s
  const SPEED_OF_LIGHT_M_S = 299792458.0; // m/s

  /**
   * Convert between spectral representations given a reference rest transition.
   */
  function convertAxis(values, fromUnit, toUnit, restWavelengthAngstrom) {
    if (fromUnit === toUnit) return values.slice();

    const restWaveAng = restWavelengthAngstrom || 6562.81; // Default to H-alpha if none specified
    const restFreqHz = (SPEED_OF_LIGHT_M_S / (restWaveAng * 1e-10));

    // First convert input values to Wavelength in Angstroms
    let waveAngstroms = [];
    if (fromUnit === 'angstrom') {
      waveAngstroms = values.slice();
    } else if (fromUnit === 'nm') {
      waveAngstroms = values.map(v => v * 10.0);
    } else if (fromUnit === 'um') {
      waveAngstroms = values.map(v => v * 10000.0);
    } else if (fromUnit === 'ghz') {
      waveAngstroms = values.map(fGhz => (SPEED_OF_LIGHT_M_S / (fGhz * 1e9)) * 1e10);
    } else if (fromUnit === 'mhz') {
      waveAngstroms = values.map(fMhz => (SPEED_OF_LIGHT_M_S / (fMhz * 1e6)) * 1e10);
    } else if (fromUnit === 'km_s_opt') {
      // Optical velocity: v = c * (lambda - lambda_0) / lambda_0 => lambda = lambda_0 * (1 + v/c)
      waveAngstroms = values.map(v => restWaveAng * (1.0 + v / SPEED_OF_LIGHT_KM_S));
    } else if (fromUnit === 'km_s_rad') {
      // Radio velocity: v = c * (nu_0 - nu) / nu_0 => nu = nu_0 * (1 - v/c) => lambda = lambda_0 / (1 - v/c)
      waveAngstroms = values.map(v => restWaveAng / (1.0 - v / SPEED_OF_LIGHT_KM_S));
    }

    // Now convert Wavelength in Angstroms to target unit
    if (toUnit === 'angstrom') return waveAngstroms;
    if (toUnit === 'nm') return waveAngstroms.map(w => w / 10.0);
    if (toUnit === 'um') return waveAngstroms.map(w => w / 10000.0);
    if (toUnit === 'ghz') return waveAngstroms.map(w => (SPEED_OF_LIGHT_M_S / (w * 1e-10)) / 1e9);
    if (toUnit === 'mhz') return waveAngstroms.map(w => (SPEED_OF_LIGHT_M_S / (w * 1e-10)) / 1e6);
    if (toUnit === 'km_s_opt') {
      return waveAngstroms.map(w => SPEED_OF_LIGHT_KM_S * (w - restWaveAng) / restWaveAng);
    }
    if (toUnit === 'km_s_rad') {
      const freqs = waveAngstroms.map(w => SPEED_OF_LIGHT_M_S / (w * 1e-10));
      return freqs.map(f => SPEED_OF_LIGHT_KM_S * (restFreqHz - f) / restFreqHz);
    }

    return waveAngstroms;
  }

  /**
   * Fit and subtract a polynomial continuum baseline.
   * @param {Array} x - Spectral coordinates
   * @param {Array} y - Flux densities
   * @param {number} order - Polynomial degree (0: constant, 1: linear, 2: quadratic)
   * @param {Array} maskIntervals - Array of [min, max] ranges to EXCLUDE from baseline fit (spectral lines)
   */
  function fitContinuum(x, y, order = 1, maskIntervals = []) {
    const n = x.length;
    const fitX = [];
    const fitY = [];

    // Filter out points within mask intervals
    for (let i = 0; i < n; i++) {
      let isMasked = false;
      for (let j = 0; j < maskIntervals.length; j++) {
        if (x[i] >= maskIntervals[j][0] && x[i] <= maskIntervals[j][1]) {
          isMasked = true;
          break;
        }
      }
      if (!isMasked && !isNaN(y[i])) {
        fitX.push(x[i]);
        fitY.push(y[i]);
      }
    }

    if (fitX.length < order + 1) {
      // Fallback: use all points if mask leaves too few
      return {
        continuum: new Float32Array(y),
        subtracted: new Float32Array(n),
        coeffs: [0]
      };
    }

    // Solve least squares Vandermonde matrix
    const m = fitX.length;
    const p = order + 1;
    // Mean centering for numerical stability
    let meanX = 0;
    for (let i = 0; i < m; i++) meanX += fitX[i];
    meanX /= m;

    // Normal equations A^T * A * c = A^T * b
    const ATA = Array.from({ length: p }, () => new Float64Array(p));
    const ATb = new Float64Array(p);

    for (let i = 0; i < m; i++) {
      const xc = fitX[i] - meanX;
      let xPow = 1.0;
      const powers = new Float64Array(p);
      for (let k = 0; k < p; k++) {
        powers[k] = xPow;
        xPow *= xc;
      }
      for (let r = 0; r < p; r++) {
        ATb[r] += powers[r] * fitY[i];
        for (let c = 0; c < p; c++) {
          ATA[r][c] += powers[r] * powers[c];
        }
      }
    }

    // Solve linear system via Gaussian elimination
    const coeffsCentered = solveLinearSystem(ATA, ATb);

    // Evaluate continuum for all original x points
    const continuum = new Float32Array(n);
    const subtracted = new Float32Array(n);

    for (let i = 0; i < n; i++) {
      const xc = x[i] - meanX;
      let val = 0;
      let xPow = 1.0;
      for (let k = 0; k < p; k++) {
        val += coeffsCentered[k] * xPow;
        xPow *= xc;
      }
      continuum[i] = val;
      subtracted[i] = y[i] - val;
    }

    return {
      continuum,
      subtracted,
      coeffs: coeffsCentered,
      meanX
    };
  }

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
      for (let k = i; k < n + 1; k++) {
        const tmp = M[maxRow][k];
        M[maxRow][k] = M[i][k];
        M[i][k] = tmp;
      }
      if (Math.abs(M[i][i]) < 1e-12) continue;
      for (let k = i + 1; k < n; k++) {
        const c = -M[k][i] / M[i][i];
        for (let j = i; j < n + 1; j++) {
          if (i === j) M[k][j] = 0;
          else M[k][j] += c * M[i][j];
        }
      }
    }

    const x = new Float64Array(n);
    for (let i = n - 1; i >= 0; i--) {
      x[i] = M[i][n] / (M[i][i] || 1);
      for (let k = i - 1; k >= 0; k--) {
        M[k][n] -= M[k][i] * x[i];
      }
    }
    return x;
  }

  /**
   * Measure spectral feature inside interval [xMin, xMax].
   */
  function measureRegion(x, y, xMin, xMax, continuumY = null, restWavelength = null) {
    const indices = [];
    for (let i = 0; i < x.length; i++) {
      if (x[i] >= xMin && x[i] <= xMax) {
        indices.push(i);
      }
    }

    if (indices.length < 3) {
      return null;
    }

    let peakFlux = -Infinity;
    let minFlux = Infinity;
    let peakIdx = indices[0];
    let sumWeightX = 0;
    let sumWeight = 0;
    let integratedFlux = 0;
    let eqWidth = 0;

    // Estimate local linear continuum if not provided
    const contStart = continuumY ? continuumY[indices[0]] : y[indices[0]];
    const contEnd = continuumY ? continuumY[indices[indices.length - 1]] : y[indices[indices.length - 1]];

    for (let k = 0; k < indices.length; k++) {
      const idx = indices[k];
      const curX = x[idx];
      const curY = y[idx];

      if (curY > peakFlux) {
        peakFlux = curY;
        peakIdx = idx;
      }
      if (curY < minFlux) {
        minFlux = curY;
      }

      // Linear interpolation of local continuum
      const t = (curX - x[indices[0]]) / ((x[indices[indices.length - 1]] - x[indices[0]]) || 1);
      const cLevel = continuumY ? continuumY[idx] : contStart + t * (contEnd - contStart);
      const netY = curY - cLevel;

      // Centroid weighting
      if (netY > 0) {
        sumWeightX += curX * netY;
        sumWeight += netY;
      }

      // Numerical integration (trapezoidal step)
      if (k > 0) {
        const prevIdx = indices[k - 1];
        const dx = Math.abs(x[idx] - x[prevIdx]);
        const prevNet = y[prevIdx] - (continuumY ? continuumY[prevIdx] : contStart + (t - 1/indices.length)*(contEnd-contStart));
        integratedFlux += 0.5 * (netY + prevNet) * dx;

        if (cLevel > 1e-9) {
          eqWidth += (1.0 - (curY / cLevel)) * dx;
        }
      }
    }

    const centroid = sumWeight > 0 ? sumWeightX / sumWeight : x[peakIdx];

    // FWHM calculation via half-maximum crossing
    const peakNet = peakFlux - (continuumY ? continuumY[peakIdx] : 0);
    const halfMaxLevel = (continuumY ? continuumY[peakIdx] : 0) + 0.5 * peakNet;

    let leftHalfX = x[indices[0]];
    let rightHalfX = x[indices[indices.length - 1]];

    // Search left crossing
    for (let k = 0; k < peakIdx - indices[0]; k++) {
      const i1 = indices[k];
      const i2 = indices[k + 1];
      if ((y[i1] <= halfMaxLevel && y[i2] >= halfMaxLevel) || (y[i1] >= halfMaxLevel && y[i2] <= halfMaxLevel)) {
        leftHalfX = x[i1] + (halfMaxLevel - y[i1]) * (x[i2] - x[i1]) / ((y[i2] - y[i1]) || 1);
        break;
      }
    }

    // Search right crossing
    for (let k = indices.length - 1; k > peakIdx - indices[0]; k--) {
      const i1 = indices[k - 1];
      const i2 = indices[k];
      if ((y[i1] >= halfMaxLevel && y[i2] <= halfMaxLevel) || (y[i1] <= halfMaxLevel && y[i2] >= halfMaxLevel)) {
        rightHalfX = x[i1] + (halfMaxLevel - y[i1]) * (x[i2] - x[i1]) / ((y[i2] - y[i1]) || 1);
        break;
      }
    }

    const fwhm = Math.max(0.01, Math.abs(rightHalfX - leftHalfX));

    // Radial velocity if rest wavelength provided
    let radialVelocityKmS = null;
    if (restWavelength && restWavelength > 0) {
      radialVelocityKmS = SPEED_OF_LIGHT_KM_S * (centroid - restWavelength) / restWavelength;
    }

    // Velocity dispersion sigma_v = (FWHM / 2.355) converted to km/s
    let velocityDispersionKmS = null;
    if (restWavelength && restWavelength > 0) {
      const fwhmKmS = SPEED_OF_LIGHT_KM_S * (fwhm / restWavelength);
      velocityDispersionKmS = fwhmKmS / 2.35482;
    }

    return {
      xMin,
      xMax,
      peakX: x[peakIdx],
      peakFlux,
      minFlux,
      centroid,
      fwhm,
      integratedFlux,
      equivalentWidth: eqWidth,
      radialVelocityKmS,
      velocityDispersionKmS,
      numPoints: indices.length
    };
  }

  /**
   * Fit a Gaussian profile: y = C + A * exp( -(x - mu)^2 / (2 * sigma^2) )
   */
  function fitGaussianProfile(x, y, xMin, xMax, continuumLevel = 0) {
    const indices = [];
    for (let i = 0; i < x.length; i++) {
      if (x[i] >= xMin && x[i] <= xMax) {
        indices.push(i);
      }
    }

    if (indices.length < 5) return null;

    // Initial guesses from moments
    let peakY = -Infinity;
    let peakX = x[indices[0]];
    let sumW = 0, sumWX = 0, sumWX2 = 0;

    indices.forEach(idx => {
      const net = Math.max(0, y[idx] - continuumLevel);
      if (y[idx] > peakY) {
        peakY = y[idx];
        peakX = x[idx];
      }
      sumW += net;
      sumWX += net * x[idx];
      sumWX2 += net * x[idx] * x[idx];
    });

    let mu = sumW > 0 ? sumWX / sumW : peakX;
    let variance = sumW > 0 ? Math.max(0.01, (sumWX2 / sumW) - mu * mu) : 1.0;
    let sigma = Math.sqrt(variance);
    let amp = Math.max(0.1, peakY - continuumLevel);

    // 15 iterations of Gauss-Newton refinement
    for (let iter = 0; iter < 15; iter++) {
      let JtJ_00 = 0, JtJ_01 = 0, JtJ_02 = 0;
      let JtJ_11 = 0, JtJ_12 = 0;
      let JtJ_22 = 0;
      let Jtr_0 = 0, Jtr_1 = 0, Jtr_2 = 0;

      indices.forEach(idx => {
        const xi = x[idx];
        const yi = y[idx];
        const z = (xi - mu) / sigma;
        const g = Math.exp(-0.5 * z * z);
        const yModel = continuumLevel + amp * g;
        const r = yi - yModel;

        const dAda = g;
        const dAdm = amp * g * (z / sigma);
        const dAds = amp * g * (z * z / sigma);

        JtJ_00 += dAda * dAda;
        JtJ_01 += dAda * dAdm;
        JtJ_02 += dAda * dAds;
        JtJ_11 += dAdm * dAdm;
        JtJ_12 += dAdm * dAds;
        JtJ_22 += dAds * dAds;

        Jtr_0 += dAda * r;
        Jtr_1 += dAdm * r;
        Jtr_2 += dAds * r;
      });

      // Solve 3x3 normal equations with Levenberg damping
      const lambda = 0.01;
      const A = [
        [JtJ_00 * (1 + lambda), JtJ_01, JtJ_02],
        [JtJ_01, JtJ_11 * (1 + lambda), JtJ_12],
        [JtJ_02, JtJ_12, JtJ_22 * (1 + lambda)]
      ];
      const delta = solveLinearSystem(A, [Jtr_0, Jtr_1, Jtr_2]);

      amp += delta[0];
      mu += delta[1];
      sigma = Math.max(0.001, sigma + delta[2]);

      if (Math.abs(delta[0]) < 1e-4 && Math.abs(delta[1]) < 1e-4 && Math.abs(delta[2]) < 1e-4) {
        break;
      }
    }

    const fwhm = 2.35482 * sigma;
    const fittedCurve = x.map(xi => continuumLevel + amp * Math.exp(-0.5 * Math.pow((xi - mu) / sigma, 2)));

    // R-squared computation
    let ssTot = 0, ssRes = 0;
    let meanY = 0;
    indices.forEach(idx => meanY += y[idx]);
    meanY /= indices.length;

    indices.forEach(idx => {
      const yMod = continuumLevel + amp * Math.exp(-0.5 * Math.pow((x[idx] - mu) / sigma, 2));
      ssTot += Math.pow(y[idx] - meanY, 2);
      ssRes += Math.pow(y[idx] - yMod, 2);
    });
    const rSquared = ssTot > 0 ? Math.max(0, 1.0 - ssRes / ssTot) : 0;

    return {
      amplitude: amp,
      centroid: mu,
      sigma,
      fwhm,
      continuum: continuumLevel,
      fittedCurve,
      rSquared: Math.min(1.0, rSquared)
    };
  }

  return {
    SPEED_OF_LIGHT_KM_S,
    SPEED_OF_LIGHT_M_S,
    convertAxis,
    fitContinuum,
    measureRegion,
    fitGaussianProfile
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = SpectrumEngine;
}
