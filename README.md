# LineView

[![Deploy LineView to GitHub Pages](https://github.com/lorenhey/LineView/actions/workflows/deploy.yml/badge.svg)](https://github.com/lorenhey/LineView/actions/workflows/deploy.yml)
[![License: CC0-1.0](https://img.shields.io/badge/License-CC0_1.0-lightgrey.svg)](https://creativecommons.org/publicdomain/zero/1.0/)

**LineView** is a lightweight scientific viewer for astronomical spectra (radio astronomy first, general across frequency, wavelength, and radial velocity). Open a spectrum, inspect its spectral axis, units, Doppler convention, and reference frame, overlay known laboratory transitions, measure a region of interest, and export the results.

Web interface (GitHub Pages): [https://lorenhey.github.io/LineView/](https://lorenhey.github.io/LineView/)

---

## Web Viewer

The browser application (`index.html`, `css/style.css`, `js/*.js`) runs entirely client-side using plain HTML5, CSS3, SVG, and vanilla JavaScript with no external CDNs or runtime frameworks.

Capabilities:

- **Open-first tabular loading**: drag and drop or open local 2-column `.csv`, `.tsv`, `.txt`, or `.dat` spectra. Header unit names (e.g., `frequency_mhz`, `flux_jy`) and optional `# SPECSYS:` / `# RESTFRQ:` metadata comments are detected automatically. If no spectral unit can be inferred, the axis is explicitly reported as `UNKNOWN` and can be overridden without silently guessing.
- **Reproducible synthetic samples**: six explicitly labeled synthetic spectra (`H I 21 cm`, `OH 1665/1667 MHz`, `CO J=1→0`, `M42 Hα/[N II]/[S II]`, `Solar Na I D1/D2`, and `Quasar 3C 273 z=0.1583`) for immediate inspection.
- **Coordinate conversions and Doppler conventions**: switch between frequency (`Hz`, `kHz`, `MHz`, `GHz`), wavelength (`Å`, `nm`, `µm`, `mm`, `cm`), and radial velocity (`km/s`, `m/s`) under strictly separated `radio`, `optical`, and `relativistic` Doppler conventions. Velocity conversion is refused with an explicit message if no rest frequency is selected.
- **Reference frame transparency**: displays the declared reference frame or `UNKNOWN` without silently assuming `LSRK`.
- **Interactive chart and cursor readout**: horizontal drag to select an ROI, mouse-wheel zoom, zoom-to-ROI, reset view, staggered non-overlapping catalog labels, and a dedicated instrument readout strip showing channel index, active coordinate, equivalent frequency, Doppler velocity, intensity, and nearest catalog line.
- **Measurements and fitting**: non-parametric ROI statistics (peak, minimum, centroid, FWHM, trapezoidal net area, equivalent width, local RMS, radial velocity, velocity dispersion), polynomial baseline estimation (order 0, 1, or 2 masking the ROI), and damped Gauss-Newton (Levenberg-Marquardt) Gaussian fitting for both emission and absorption features.
- **Export**: download standalone SVG plots and ROI measurement tables in CSV or JSON format.

---

## Python Package (FITS, Desktop GUI, and CLI)

For FITS 1D spectra with WCS headers, simple binary tables / SDFITS, Astropy `SpectralCoord` velocity conversions, and desktop plotting via PySide6 and pyqtgraph, install the local Python package:

```bash
# Core library and CLI
pip install .

# With desktop Qt GUI (PySide6 + pyqtgraph)
pip install ".[gui]"
```

### Usage

```bash
# Open a FITS or CSV spectrum directly in the desktop GUI
lineview spectrum.fits

# Inspect file metadata and spectral axis summary
lineview inspect spectrum.fits

# Measure statistics over a spectral interval (in the spectrum's axis units)
lineview measure spectrum.fits 1420.1 1420.7

# Fit a single Gaussian profile over an interval
lineview fit spectrum.fits 1420.1 1420.7
```

---

## Doppler Conventions

With exact speed of light $c = 299\,792.458\text{ km/s}$ and rest frequency $\nu_0$ (wavelength $\lambda_0 = c/\nu_0$):

- **Radio** (linear in frequency):
  $$v_{\text{radio}} = c \cdot \frac{\nu_0 - \nu}{\nu_0}$$
- **Optical** (linear in wavelength):
  $$v_{\text{opt}} = c \cdot \frac{\lambda - \lambda_0}{\lambda_0} = c \cdot \frac{\nu_0 - \nu}{\nu}$$
- **Relativistic**:
  $$v_{\text{rel}} = c \cdot \frac{\nu_0^2 - \nu^2}{\nu_0^2 + \nu^2}$$

---

## Testing

```bash
pytest
```

---

## License — Public Domain (CC0 1.0 Universal)

All original work in this repository (Python source code, tests, documentation, and the standalone client-side web interface) is dedicated to the public domain under the **CC0 1.0 Universal** Public Domain Dedication. See [LICENSE](LICENSE) for the full legal text and [https://creativecommons.org/publicdomain/zero/1.0/](https://creativecommons.org/publicdomain/zero/1.0/) for the summary.

### Third-Party Dependencies and Reference Data

- **External Python dependencies** (`astropy`, `numpy`, `pandas`, `scipy`, `typer`, and optional `PySide6`, `pyqtgraph`, `pytest`, `pytest-qt`) are installed separately via package managers and remain subject to their respective original licenses.
- **Web assets**: the web interface uses no third-party CDNs or vendored libraries.
- **Transition rest frequencies and wavelengths** in the built-in catalog are standard laboratory physical reference values compiled from public spectroscopic databases (NIST ASD, CDMS, JPL), cited by source for metrological traceability.
