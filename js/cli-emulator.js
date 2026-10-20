/**
 * LineView - CliEmulator
 * In-browser interactive terminal emulating the 'lineview' spectroscopy tool.
 */

const CliEmulator = (() => {
  let outputElement = null;
  let inputElement = null;
  let appStateRef = null;
  let executeAction = null;

  const COMMAND_HISTORY = [];
  let historyIndex = -1;

  function init(outputEl, inputEl, appState, actionCallback) {
    outputElement = outputEl;
    inputElement = inputEl;
    appStateRef = appState;
    executeAction = actionCallback;

    printBanner();

    inputElement.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const cmd = inputElement.value.trim();
        if (cmd) {
          COMMAND_HISTORY.push(cmd);
          historyIndex = COMMAND_HISTORY.length;
          printLine(`$ ${cmd}`, 'text-emerald-400 font-bold');
          executeCommand(cmd);
          inputElement.value = '';
          scrollBottom();
        }
      } else if (e.key === 'ArrowUp') {
        if (historyIndex > 0) {
          historyIndex--;
          inputElement.value = COMMAND_HISTORY[historyIndex];
        }
      } else if (e.key === 'ArrowDown') {
        if (historyIndex < COMMAND_HISTORY.length - 1) {
          historyIndex++;
          inputElement.value = COMMAND_HISTORY[historyIndex];
        } else {
          historyIndex = COMMAND_HISTORY.length;
          inputElement.value = '';
        }
      }
    });
  }

  function printBanner() {
    printLine('LineView v2.0.0 — Astronomical Spectral Analysis & Doppler Kinematics', 'text-cyan-400 font-bold');
    printLine('Inspección espectroscópica, ajuste gaussiano, medidas de ancho equivalente y catálogo de transiciones.\nEscribí "help" para ver comandos o "demo" para iniciar.\n', 'text-gray-400');
  }

  function printLine(text, className = 'text-gray-200') {
    if (!outputElement) return;
    const div = document.createElement('div');
    div.className = className;
    div.textContent = text;
    outputElement.appendChild(div);
  }

  function scrollBottom() {
    if (outputElement) {
      outputElement.scrollTop = outputElement.scrollHeight;
    }
  }

  function executeCommand(rawInput) {
    const parts = rawInput.split(' ').filter(Boolean);
    let cmd = parts[0];
    let args = parts.slice(1);

    if (cmd === 'lineview' && parts.length > 1) {
      cmd = parts[1];
      args = parts.slice(2);
    }

    switch (cmd) {
      case 'help':
        printLine('Comandos soportados:', 'text-yellow-400 font-semibold');
        printLine('  lineview inspect [id]                 Muestra metadatos y rango del espectro.');
        printLine('  lineview measure <min> <max>          Mide flujo integrado, centroide y FWHM.');
        printLine('  lineview fit <min> <max>              Ajusta perfil gaussiano con Levenberg-Marquardt.');
        printLine('  lineview baseline [orden]             Ajusta continuo polinomial (orden 0, 1 o 2).');
        printLine('  lineview catalog [optical|radio]      Lista líneas espectrales del catálogo.');
        printLine('  lineview unit <angstrom|nm|mhz|ghz>   Cambia el eje de coordenadas espectrales.');
        printLine('  lineview redshift <z>                 Aplica corrimiento al rojo cosmológico.');
        printLine('  list                                  Lista espectros de referencia disponibles.');
        printLine('  demo                                  Ejecuta una secuencia guiada completa.');
        printLine('  clear                                 Limpia la terminal.');
        break;

      case 'clear':
        if (outputElement) outputElement.innerHTML = '';
        break;

      case 'list':
        printLine('--- ESPECTROS ASTRONÓMICOS PRECARGADOS ---', 'text-sky-400 font-bold');
        SpectralCatalog.BENCHMARK_SPECTRA.forEach(s => {
          printLine(`  [${s.id}] ${s.name} (${s.x.length} canales)`);
        });
        break;

      case 'inspect':
        const spec = appStateRef.currentSpectrum;
        printLine(`Espectro Activo: ${spec.name}`, 'text-cyan-400 font-bold');
        printLine(`  Rango espectral: ${spec.x[0].toFixed(2)} a ${spec.x[spec.x.length - 1].toFixed(2)} ${appStateRef.currentUnit}`);
        printLine(`  Canales totales: ${spec.x.length}`);
        printLine(`  Transición ref:  ${spec.restTransition.toUpperCase()}`);
        printLine(`  Descripción:     ${spec.description}`);
        break;

      case 'measure':
        if (args.length < 2) {
          printLine('Uso: lineview measure <x_min> <x_max>', 'text-red-400');
          return;
        }
        const x1 = parseFloat(args[0]);
        const x2 = parseFloat(args[1]);
        const res = SpectrumEngine.measureRegion(appStateRef.currentX, appStateRef.currentY, x1, x2, null, appStateRef.restWavelength);
        if (!res) {
          printLine('Error: Región sin suficientes puntos de muestreo.', 'text-red-400');
          return;
        }
        printLine(`Medición de Rasgo Espectral [${x1.toFixed(1)} - ${x2.toFixed(1)}]:`, 'text-cyan-400 font-bold');
        printLine(`  Centroide (λ_cen):     ${res.centroid.toFixed(3)} ${appStateRef.currentUnit}`);
        printLine(`  FWHM (Ancho mitad):    ${res.fwhm.toFixed(3)} ${appStateRef.currentUnit}`);
        printLine(`  Flujo Integrado:       ${res.integratedFlux.toFixed(3)}`);
        printLine(`  Ancho Equivalente:     ${res.equivalentWidth.toFixed(3)} ${appStateRef.currentUnit}`);
        if (res.radialVelocityKmS !== null) {
          printLine(`  Velocidad Radial:      ${res.radialVelocityKmS > 0 ? '+' : ''}${res.radialVelocityKmS.toFixed(1)} km/s`);
          printLine(`  Dispersión de Vel (σ): ${res.velocityDispersionKmS.toFixed(1)} km/s`);
        }
        if (executeAction) executeAction('set_roi', [x1, x2]);
        break;

      case 'fit':
        if (args.length < 2) {
          printLine('Uso: lineview fit <x_min> <x_max>', 'text-red-400');
          return;
        }
        const fx1 = parseFloat(args[0]);
        const fx2 = parseFloat(args[1]);
        const fitRes = SpectrumEngine.fitGaussianProfile(appStateRef.currentX, appStateRef.currentY, fx1, fx2, 1.0);
        if (!fitRes) {
          printLine('Error al converger ajuste gaussiano.', 'text-red-400');
          return;
        }
        printLine(`Ajuste Gaussiano Levenberg-Marquardt [${fx1.toFixed(1)} - ${fx2.toFixed(1)}]:`, 'text-emerald-400 font-bold');
        printLine(`  Amplitud (A):          ${fitRes.amplitude.toFixed(3)}`);
        printLine(`  Centroide (μ):         ${fitRes.centroid.toFixed(3)} ${appStateRef.currentUnit}`);
        printLine(`  Dispersión (σ):        ${fitRes.sigma.toFixed(3)} ${appStateRef.currentUnit}`);
        printLine(`  FWHM (2.355 σ):        ${fitRes.fwhm.toFixed(3)} ${appStateRef.currentUnit}`);
        printLine(`  Bondad de Ajuste (R²): ${(fitRes.rSquared * 100).toFixed(2)}%`);
        if (executeAction) executeAction('fit_gaussian', [fx1, fx2]);
        break;

      case 'catalog':
        const catFilter = args[0] ? args[0].toLowerCase() : null;
        printLine('--- CATÁLOGO DE LÍNEAS ESPECTRALES ---', 'text-yellow-400 font-bold');
        SpectralCatalog.TRANSITIONS.filter(t => !catFilter || t.category === catFilter).forEach(t => {
          printLine(`  ${t.name.padEnd(16)} | λ: ${t.restWaveAngstrom < 1e5 ? `${t.restWaveAngstrom.toFixed(2)} Å` : `${(t.restWaveAngstrom/1e7).toFixed(1)} cm`} | ν: ${t.restFreqGhz.toFixed(3)} GHz`);
        });
        break;

      case 'unit':
        if (!args[0]) {
          printLine('Uso: lineview unit <angstrom|nm|mhz|ghz|km_s_opt>', 'text-red-400');
          return;
        }
        if (executeAction) executeAction('switch_unit', args[0].toLowerCase());
        printLine(`Eje espectral conmutado a: ${args[0]}`, 'text-emerald-400');
        break;

      case 'redshift':
        if (!args[0]) {
          printLine('Uso: lineview redshift <z>', 'text-red-400');
          return;
        }
        const z = parseFloat(args[0]);
        if (executeAction) executeAction('set_redshift', z);
        printLine(`Redshift fijado a z = ${z.toFixed(4)}. Líneas teóricas desplazadas por (1 + z).`, 'text-cyan-400');
        break;

      case 'demo':
        runDemo();
        break;

      default:
        printLine(`Comando no reconocido: "${cmd}". Escribí "help" para ver opciones.`, 'text-red-400');
        break;
    }
  }

  function runDemo() {
    printLine('\n=== EJECUTANDO DEMOSTRACIÓN ESPECTROSCÓPICA AUTOMATIZADA ===', 'text-cyan-400 font-bold');
    setTimeout(() => {
      printLine('> lineview inspect', 'text-emerald-400 font-mono');
      executeCommand('inspect');
    }, 400);

    setTimeout(() => {
      printLine('\n> lineview measure 6555 6570', 'text-emerald-400 font-mono');
      executeCommand('measure 6555 6570');
    }, 1400);

    setTimeout(() => {
      printLine('\n> lineview fit 6555 6570', 'text-emerald-400 font-mono');
      executeCommand('fit 6555 6570');
    }, 2400);

    setTimeout(() => {
      printLine('\n> lineview redshift 0.005', 'text-emerald-400 font-mono');
      executeCommand('redshift 0.005');
      printLine('=== DEMO ESPECTROSCÓPICA FINALIZADA CON ÉXITO ===\n', 'text-cyan-400 font-bold');
      scrollBottom();
    }, 3200);
  }

  return {
    init,
    printLine
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = CliEmulator;
}
