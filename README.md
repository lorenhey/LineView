# LineView

[Español](#español) · [English](#english)

---

## Español

Visor de escritorio, CLI y biblioteca Python para inspeccionar y medir espectros astronómicos 1D (FITS y CSV/TSV/TXT).

### Alcance

- Carga espectros 1D desde archivos FITS (eje espectral WCS y tablas binarias simples) y archivos de texto delimitados (`.csv`, `.tsv`, `.txt`).
- Convierte ejes espectrales a velocidad radial mediante `SpectralCoord` de Astropy usando convenciones Doppler `radio`, `optical` o `relativistic`.
- Mide estadísticas sobre regiones seleccionadas: pico, mínimo, centroide ponderado, FWHM no paramétrico, área integrada y RMS.
- Ajusta líneas base polinomiales y perfiles gaussianos de una componente.
- Incluye frecuencias de reposo de referencia (H I 21 cm, OH, CO, 13CO) y permite cargar una tabla local de líneas en CSV.

### Instalación

```bash
pip install .
```

Con la interfaz gráfica de escritorio (PySide6 + pyqtgraph):

```bash
pip install ".[gui]"
```

### Uso

#### Interfaz gráfica (GUI)

```bash
lineview
lineview spectrum.fits
```

#### Línea de comandos (CLI)

```bash
lineview inspect spectrum.fits
lineview measure spectrum.fits 1420.1 1420.7
lineview fit spectrum.fits 1420.1 1420.7
```

#### Biblioteca Python

```python
from astropy import units as u
from lineview.io.reader import read_spectrum
from lineview.core.measure import measure_region
from lineview.core.fit import fit_gaussian

s = read_spectrum("spectrum.fits")
s_vel = s.with_velocity_axis(1420.4057517667 * u.MHz, convention="radio")
stats = measure_region(s_vel, -50 * u.km / u.s, 50 * u.km / u.s)
fit = fit_gaussian(s_vel, -50 * u.km / u.s, 50 * u.km / u.s)
```

### Tests

```bash
pytest
```

### Licencia

Dominio público bajo [CC0 1.0 Universal](LICENSE). Las dependencias externas de Python conservan sus propias licencias.

---

## English

Desktop viewer, CLI, and Python library for inspecting and measuring 1D astronomical spectra (FITS and CSV/TSV/TXT).

### Scope

- Load 1D spectra from FITS (WCS spectral axis and basic binary tables) and delimited text files (`.csv`, `.tsv`, `.txt`).
- Convert spectral axes to radial velocity with Astropy `SpectralCoord` using `radio`, `optical`, or `relativistic` Doppler conventions.
- Measure region statistics: peak, minimum, weighted centroid, non-parametric FWHM, integrated area, and RMS.
- Fit polynomial baselines and single-component Gaussian profiles.
- Reference built-in rest frequencies (H I 21 cm, OH, CO, 13CO) or load a local CSV line table.

### Installation

```bash
pip install .
```

With the desktop GUI (PySide6 + pyqtgraph):

```bash
pip install ".[gui]"
```

### Usage

#### GUI

```bash
lineview
lineview spectrum.fits
```

#### CLI

```bash
lineview inspect spectrum.fits
lineview measure spectrum.fits 1420.1 1420.7
lineview fit spectrum.fits 1420.1 1420.7
```

#### Python

```python
from astropy import units as u
from lineview.io.reader import read_spectrum
from lineview.core.measure import measure_region
from lineview.core.fit import fit_gaussian

s = read_spectrum("spectrum.fits")
s_vel = s.with_velocity_axis(1420.4057517667 * u.MHz, convention="radio")
stats = measure_region(s_vel, -50 * u.km / u.s, 50 * u.km / u.s)
fit = fit_gaussian(s_vel, -50 * u.km / u.s, 50 * u.km / u.s)
```

### Tests

```bash
pytest
```

### License

Public domain under [CC0 1.0 Universal](LICENSE). External Python dependencies retain their own licenses.