"""
Interfaz de línea de comandos (CLI) de LineView. / Command-line interface (CLI) for LineView.
"""

import typer
from pathlib import Path
from lineview.io.reader import read_spectrum

app = typer.Typer(
    help="LineView — Visor científico ligero para inspeccionar y medir espectros astronómicos 1D. / Lightweight scientific viewer for inspecting and measuring 1D astronomical spectra."
)


@app.command()
def inspect(
    path: Path = typer.Argument(
        ...,
        help="Ruta al archivo de espectro (FITS, CSV, TSV, TXT). / Path to the spectrum file (FITS, CSV, TSV, TXT).",
    )
):
    """
    Abrir e imprimir los metadatos del espectro en la terminal. / Open and print spectrum metadata to the terminal.
    """
    s = read_spectrum(path)
    typer.echo(f"Archivo / File: {path}")
    typer.echo(f"Canales / Channels: {len(s.flux)}")
    typer.echo(f"Unidad del eje espectral / Spectral axis unit: {s.spectral_axis.unit}")
    typer.echo(f"Unidad de flujo / Flux unit: {s.flux.unit}")
    if s.metadata.rest_frequency is not None:
        typer.echo(f"Frecuencia de reposo / Rest frequency: {s.metadata.rest_frequency}")

    # print some basic metadata
    typer.echo("\n--- Metadatos / Metadata ---")
    if s.metadata.target:
        typer.echo(f"Objeto / Target: {s.metadata.target}")

    for k, v in list(s.metadata._data.items())[:10]:
        typer.echo(f"{k}: {v}")


@app.command()
def measure(
    path: Path = typer.Argument(
        ...,
        help="Ruta al archivo de espectro. / Path to the spectrum file.",
    ),
    min_val: float = typer.Argument(
        ...,
        help="Límite inferior del intervalo en la unidad del eje. / Lower bound of the interval in the axis unit.",
    ),
    max_val: float = typer.Argument(
        ...,
        help="Límite superior del intervalo en la unidad del eje. / Upper bound of the interval in the axis unit.",
    ),
):
    """
    Medir estadísticas básicas sobre una región especificada. / Measure basic statistics over a specified region.
    """
    from lineview.core.measure import measure_region

    s = read_spectrum(path)
    # assume same unit as axis for the input values
    unit = s.spectral_axis.unit
    res = measure_region(s, min_val * unit, max_val * unit)

    for k, v in res.items():
        typer.echo(f"{k}: {v}")


@app.command()
def fit(
    path: Path = typer.Argument(
        ...,
        help="Ruta al archivo de espectro. / Path to the spectrum file.",
    ),
    min_val: float = typer.Argument(
        ...,
        help="Límite inferior del intervalo en la unidad del eje. / Lower bound of the interval in the axis unit.",
    ),
    max_val: float = typer.Argument(
        ...,
        help="Límite superior del intervalo en la unidad del eje. / Upper bound of the interval in the axis unit.",
    ),
):
    """
    Ajustar un perfil gaussiano sobre la región especificada. / Fit a Gaussian profile to the specified region.
    """
    from lineview.core.fit import fit_gaussian

    s = read_spectrum(path)
    unit = s.spectral_axis.unit
    try:
        res = fit_gaussian(s, min_val * unit, max_val * unit)
        for k, v in res.items():
            if not k.endswith("flux") and k != "axis":
                typer.echo(f"{k}: {v}")
    except Exception as e:
        typer.echo(f"Error en el ajuste / Fit failed: {e}")


def main():
    app()