# LineView

[![Deploy LineView to GitHub Pages](https://github.com/lorenhey/LineView/actions/workflows/deploy.yml/badge.svg)](https://github.com/lorenhey/LineView/actions/workflows/deploy.yml)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-06b6d4?style=flat&logo=google-chrome&logoColor=white)](https://lorenhey.github.io/LineView/)
[![Python](https://img.shields.io/badge/Python-3.10%20%7C%203.11%20%7C%203.12-3776ab?logo=python&logoColor=white)](https://www.python.org/)
[![Version](https://img.shields.io/badge/Version-v2.0.0-10b981)](https://github.com/lorenhey/LineView/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

**LineView** is a lightweight, scientifically rigorous viewer and metrological workbench for astronomical spectra. It answers the fundamental observational question: *“What line am I looking at, what is its physical flux and Doppler velocity, and how does it fit theoretical kinematics?”*

Access the interactive zero-backend client-side web application directly at:  
👉 **[https://lorenhey.github.io/LineView/](https://lorenhey.github.io/LineView/)**

---

## ✨ Features

- **Zero-Backend Interactive Web Application**:
  - Pure client-side HTML5, CSS3, SVG spectral plotter, and KaTeX rendering.
  - Responsive crosshair inspection with dynamic coordinates readouts.
  - Interactive Region of Interest (ROI) selection via click-and-drag.
- **Astrophysical Coordinate Transformations**:
  - Wavelength: Ångströms ($\text{Å}$), Nanometers ($\text{nm}$), Microns ($\mu\text{m}$).
  - Frequency: Megahertz ($\text{MHz}$), Gigahertz ($\text{GHz}$).
  - Radial Velocity: Optical Doppler convention ($v = c \cdot \Delta\lambda/\lambda_0$) and Radio Doppler convention ($v = c \cdot \Delta\nu/\nu_0$).
- **Metrological Measurements**:
  - Line centroid ($\bar{\lambda}$), Full Width at Half Maximum ($\text{FWHM}$).
  - Integrated net line flux (trapezoidal integration).
  - Equivalent Width ($W_\lambda$) with continuum baseline normalization.
  - Doppler radial velocity ($v_{\text{rad}}$) and velocity dispersion ($\sigma_v$).
- **Nonlinear Gaussian Fitting**:
  - Levenberg-Marquardt optimization algorithm for spectral line decomposition.
  - Fits amplitude $A$, center $\mu$, dispersion $\sigma$, and computes goodness of fit $R^2$.
- **Continuum Baseline Subtraction**:
  - Polynomial background fitting (orders 0, 1, and 2) with automated ROI line masking.
- **Curated Astronomical Transition Catalog**:
  - Optical/UV permitidas: Balmer series ($\text{H}\alpha$, $\text{H}\beta$, $\text{H}\gamma$), $\text{He I}$, $\text{Ca II H\&K}$, $\text{Na I D}$ doublet.
  - Forbidden lines: $[\text{O III}]$, $[\text{N II}]$, $[\text{S II}]$.
  - Radio lines: $\text{H I } 21\text{ cm}$ hyperfine, $\text{CO } J=1\to0$, $\text{OH}$ and $\text{H}_2\text{O}$ masers.
  - Interactive cosmological redshift slider ($z$) synchronizing theoretical line markers.
- **Preloaded Benchmark Spectra**:
  1. *Nebulosa de Orión (M42)* — Emisión nebular óptica ($\text{H}\alpha$, $[\text{N II}]$, $[\text{O III}]$, $[\text{S II}]$).
  2. *H I 21 cm Vía Láctea* — Perfil multi-brazo espiral galáctico en $1420.405\text{ MHz}$.
  3. *Sol (Líneas de Fraunhofer)* — Doblete resonante de absorción $\text{Na I D}$.
  4. *Cuásar 3C 273 ($z = 0.1583$)* — Emisión con corrimiento al rojo cosmológico.
  5. *Estrella P Cygni* — Viento estelar masivo con perfil de absorción y emisión ensanchado.
- **In-Browser Terminal CLI**:
  - Emulates `lineview` commands (`inspect`, `measure`, `fit`, `baseline`, `catalog`, `unit`, `redshift`, `demo`).
- **Python CLI & Local Library**:
  - Local desktop tool supporting FITS, SDFITS, CSV, TSV, and TXT files.

---

## 🚀 Web Quickstart

Open **[https://lorenhey.github.io/LineView/](https://lorenhey.github.io/LineView/)** in any modern web browser:
1. Select a benchmark spectrum or drag and drop your own 2-column CSV/TXT spectrum file.
2. Drag horizontally across a spectral peak to select a Region of Interest (ROI).
3. Inspect centroid, FWHM, integrated area, equivalent width, and Doppler velocity in real time.
4. Click **"Ajustar Perfil Gaussiano"** to compute nonlinear parameters and $R^2$.
5. Toggle between Ångströms, GHz, and km/s to study kinematics.

---

## 💻 Python Installation & Local CLI

### Using `pip`

```bash
pip install lineview
```

### Using `pipx` (recommended for CLI)

```bash
pipx install lineview
```

### Running the Python GUI & CLI

```bash
# Launch interactive Qt GUI
lineview spectrum.fits

# Inspect spectrum headers from terminal
lineview inspect spectrum.fits

# Measure spectral line within a wavelength range
lineview measure spectrum.fits --range 6550 6575 --unit angstrom
```

---

## 📐 Scientific Formulation

### 1. Equivalent Width ($W_\lambda$)

$$W_\lambda = \int_{\lambda_1}^{\lambda_2} \left(1 - \frac{F(\lambda)}{F_c(\lambda)}\right) d\lambda$$

Where $F(\lambda)$ is the observed spectral flux and $F_c(\lambda)$ is the local continuum baseline.

### 2. Doppler Velocity Conventions

- **Optical Convention** (linear in wavelength):
  $$v_{\text{opt}} = c \cdot \frac{\lambda - \lambda_0}{\lambda_0} = c \cdot z$$

- **Radio Convention** (linear in frequency):
  $$v_{\text{rad}} = c \cdot \frac{\nu_0 - \nu}{\nu_0}$$

- **Relativistic Doppler**:
  $$1 + z = \sqrt{\frac{1 + \beta}{1 - \beta}}, \quad \beta = \frac{v}{c}$$

### 3. Gaussian Profile

$$F(\lambda) = y_0 + A \cdot \exp\left( - \frac{(\lambda - \mu)^2}{2\sigma^2} \right)$$

$$\text{FWHM} = 2\sqrt{2\ln 2}\,\sigma \approx 2.35482\,\sigma$$

---

## 🧪 Testing

Run the test suite using pytest:

```bash
pytest
```

---

## 📄 License

This project is licensed under the [MIT License](LICENSE).
