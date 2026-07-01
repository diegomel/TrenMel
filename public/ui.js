document.addEventListener('DOMContentLoaded', () => {
    inicializarControladores();
});

function inicializarControladores() {
    const btnToggleEstado = document.getElementById('btnToggleEstado');
    const contenedorLineas = document.getElementById('contenedorLineas');
    const arrowIcon = document.getElementById('arrowIcon');
    const btnAbout = document.getElementById('btnAbout');
    const aboutModal = document.getElementById('aboutModal');
    const btnCerrarAbout = document.getElementById('btnCerrarAbout');
    
    const estacionInput = document.getElementById('estacionInput');
    const destinoInput = document.getElementById('destinoInput');
    const sugerenciasOrigen = document.getElementById('sugerenciasOrigen');
    const sugerenciasDestino = document.getElementById('sugerenciasDestino');
    
    const btnBuscar = document.getElementById('btnBuscar');
    const btnInvertir = document.getElementById('btnInvertir');
    const btnGPS = document.getElementById('btnGPS');

    // Cerrar Recorrido Modal (Task 3)
    const btnCerrarRecorridoModal = document.getElementById('btnCerrarRecorridoModal');
    const recorridoModal = document.getElementById('recorridoModal');
    if (btnCerrarRecorridoModal && recorridoModal) {
        btnCerrarRecorridoModal.addEventListener('click', () => {
            recorridoModal.classList.add('hidden');
        });
    }

    // Desplegable del Panel de Estado de Red
    if (btnToggleEstado && contenedorLineas) {
        btnToggleEstado.addEventListener('click', () => {
            contenedorLineas.classList.toggle('hidden');
            if (arrowIcon) {
                arrowIcon.classList.toggle('rotate-180');
            }
        });
    }

    // Modales Informativos
    if (btnAbout && aboutModal) {
        btnAbout.addEventListener('click', () => aboutModal.classList.remove('hidden'));
    }
    if (btnCerrarAbout && aboutModal) {
        btnCerrarAbout.addEventListener('click', () => aboutModal.classList.add('hidden'));
    }

    // Autocompletado inteligente de Estaciones
    if (estacionInput) {
        estacionInput.addEventListener('input', () => manejarAutocompletado(estacionInput, sugerenciasOrigen));
        estacionInput.addEventListener('focus', () => manejarAutocompletado(estacionInput, sugerenciasOrigen));
    }
    if (destinoInput) {
        destinoInput.addEventListener('input', () => manejarAutocompletado(destinoInput, sugerenciasDestino));
        destinoInput.addEventListener('focus', () => manejarAutocompletado(destinoInput, sugerenciasDestino));
    }

    // Cerrar sugerencias al tocar fuera de los inputs
    document.addEventListener('click', (e) => {
        if (sugerenciasOrigen && !estacionInput.contains(e.target) && !sugerenciasOrigen.contains(e.target)) {
            sugerenciasOrigen.classList.add('hidden');
        }
        if (sugerenciasDestino && !destinoInput.contains(e.target) && !sugerenciasDestino.contains(e.target)) {
            sugerenciasDestino.classList.add('hidden');
        }
    });

    // Inversor de trayectos Origen-Destino
    if (btnInvertir && estacionInput && destinoInput) {
        btnInvertir.addEventListener('click', () => {
            const temp = estacionInput.value;
            estacionInput.value = destinoInput.value;
            destinoInput.value = temp;
            if (estacionInput.value) {
                dispararBusquedaManual();
            }
        });
    }

    // Disparador de Búsqueda
    if (btnBuscar) {
        btnBuscar.addEventListener('click', () => dispararBusquedaManual());
    }

    // Geolocalización y detección por proximidad física (GPS)
    if (btnGPS) {
        btnGPS.addEventListener('click', () => obtenerEstacionMasCercana());
    }

    // Inicialización del panel de Favoritos
    dibujarFavoritos();

    // GESTO TÁCTIL PULL-TO-RESET
    inicializarGestoReset();

    // Carga inicial del estado de la red (SOLO UNA VEZ)
    if (window.cargarEstadoLineas) {
        window.cargarEstadoLineas();
    }
}

// Búsqueda Manual
function dispararBusquedaManual() {
    const ori = document.getElementById('estacionInput').value.trim();
    const dest = document.getElementById('destinoInput').value.trim();
    if (window.procesarBusqueda) {
        window.procesarBusqueda(ori, dest);
    }
}

// Autocompletado de Estaciones
async function manejarAutocompletado(input, contenedor) {
    const query = input.value.trim().toLowerCase();
    if (query.length < 1) {
        contenedor.classList.add('hidden');
        return;
    }

    try {
        const url = (window.esAppNativa ? 'https://ariedro.dev/api-trenes/infraestructura/estaciones?nombre=' : '/api/estaciones?nombre=') + encodeURIComponent(query);
        const res = await fetch(url);
        const estaciones = await res.json();

        if (Array.isArray(estaciones) && estaciones.length > 0) {
            contenedor.innerHTML = '';
            contenedor.classList.remove('hidden');
            
            estaciones.slice(0, 5).forEach(est => {
                const item = document.createElement('div');
                item.className = 'px-3 py-2 text-xs font-bold text-slate-700 hover:bg-blue-50 hover:text-blue-600 cursor-pointer transition-colors';
                item.innerText = est.nombre;
                item.addEventListener('click', () => {
                    input.value = est.nombre;
                    contenedor.classList.add('hidden');
                    if (input.id === 'estacionInput') {
                        dispararBusquedaManual();
                    }
                });
                contenedor.appendChild(item);
            });
        } else {
            contenedor.classList.add('hidden');
        }
    } catch (e) {
        contenedor.classList.add('hidden');
    }
}

// GPS: Geolocalización nativa por distancia física
function obtenerEstacionMasCercana() {
    const btnGPS = document.getElementById('btnGPS');
    if (!navigator.geolocation) return;

    if (btnGPS) btnGPS.classList.add('animate-spin', 'text-blue-600');

    navigator.geolocation.getCurrentPosition(async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;

        try {
            const url = window.esAppNativa ? 'https://ariedro.dev/api-trenes/infraestructura/estaciones' : '/api/estaciones';
            const res = await fetch(url);
            const estaciones = await res.json();

            let cercana = null;
            let minDist = Infinity;

            estaciones.forEach(est => {
                const d = Math.sqrt(Math.pow(est.latitud - lat, 2) + Math.pow(est.longitud - lon, 2));
                if (d < minDist) {
                    minDist = d;
                    cercana = est;
                }
            });

            if (cercana) {
                const inputOri = document.getElementById('estacionInput');
                if (inputOri) {
                    inputOri.value = cercana.nombre;
                    dispararBusquedaManual();
                }
            }
        } catch (e) {}

        if (btnGPS) btnGPS.classList.remove('animate-spin', 'text-blue-600');
    }, () => {
        if (btnGPS) btnGPS.classList.remove('animate-spin', 'text-blue-600');
    }, { enableHighAccuracy: true });
}

// FAVORITOS PERSISTENTES (Almacenados localmente)
function dibujarFavoritos() {
    const contenedor = document.getElementById('favoritosContainer');
    if (!contenedor) return;

    let favs = JSON.parse(localStorage.getItem('trenmel_favs') || '[]');
    
    // Si es la primera vez e ingresa de cero, sembramos Constitución y Retiro automáticamente
    if (favs.length === 0) {
        favs = [
            { origen: "Constitución", destino: "" },
            { origen: "Retiro", destino: "" }
        ];
        localStorage.setItem('trenmel_favs', JSON.stringify(favs));
    }

    contenedor.innerHTML = '';

    favs.forEach((fav, index) => {
        const badge = document.createElement('div');
        badge.className = 'flex items-center gap-1 bg-white text-[10px] font-black text-slate-600 border border-slate-200 hover:border-blue-400 hover:text-blue-600 px-2 py-1 rounded-full cursor-pointer transition-all shadow-3xs animate-card-entrance';
        badge.style.animationDelay = `${index * 40}ms`;
        
        const textoVisual = fav.destino ? `${fav.origen.split('(')[0].trim()} ➔ ${fav.destino.split('(')[0].trim()}` : fav.origen.split('(')[0].trim();
        
        badge.innerHTML = `
            <span>⭐ ${textoVisual}</span>
            <button class="text-slate-300 hover:text-red-500 font-bold ml-1 text-xs focus:outline-none focus:ring-0" title="Eliminar favorito">&times;</button>
        `;

        badge.addEventListener('click', (e) => {
            if (e.target.tagName === 'BUTTON') {
                e.stopPropagation();
                eliminarFavorito(fav.origen, fav.destino);
                return;
            }
            const inputOri = document.getElementById('estacionInput');
            const inputDest = document.getElementById('destinoInput');
            if (inputOri && inputDest) {
                inputOri.value = fav.origen;
                inputDest.value = fav.destino || '';
                if (window.procesarBusqueda) {
                    window.procesarBusqueda(fav.origen, fav.destino || '');
                }
            }
        });

        contenedor.appendChild(badge);
    });
}

function guardarEnFavoritos(origen, destino) {
    if (!origen) return;
    const favs = JSON.parse(localStorage.getItem('trenmel_favs') || '[]');
    
    const existe = favs.some(f => f.origen === origen && f.destino === destino);
    if (existe) return;

    favs.unshift({ origen, destino });
    localStorage.setItem('trenmel_favs', JSON.stringify(favs.slice(0, 5)));
    dibujarFavoritos();
}

function eliminarFavorito(origen, destino) {
    let favs = JSON.parse(localStorage.getItem('trenmel_favs') || '[]');
    favs = favs.filter(f => !(f.origen === origen && f.destino === destino));
    localStorage.setItem('trenmel_favs', JSON.stringify(favs));
    dibujarFavoritos();
}

// DETECCIÓN INTELIGENTE DEL GESTO TÁCTIL PULL-TO-RESET
function inicializarGestoReset() {
    let touchStartY = 0;
    let hasReset = false;
    const resultadosContainer = document.getElementById('resultadosContainer');

    document.addEventListener('touchstart', (e) => {
        touchStartY = e.touches[0].clientY;
        hasReset = false;
    }, { passive: true });

    document.addEventListener('touchmove', (e) => {
        const touchY = e.touches[0].clientY;
        const pullDistance = touchY - touchStartY;
        
        const scrollInterno = resultadosContainer ? resultadosContainer.scrollTop : 0;

        if (pullDistance > 140 && scrollInterno === 0 && !hasReset) {
            hasReset = true;
            reiniciarAppCompleta();
        }
    }, { passive: true });
}

function reiniciarAppCompleta() {
    const inputOri = document.getElementById('estacionInput');
    const inputDest = document.getElementById('destinoInput');
    const resultadosContainer = document.getElementById('resultadosContainer');

    if (inputOri) inputOri.value = '';
    if (inputDest) inputDest.value = '';
    if (resultadosContainer) resultadosContainer.innerHTML = '';

    window.filtroRamalActivo = 'todos'; // RESET FILTRO DINÁMICO DE RAMAL

    if (window.detenerAutoRefresco) {
        window.detenerAutoRefresco();
    }
    if (window.cargarEstadoLineas) {
        window.cargarEstadoLineas();
    }
}

function obtenerHoraLegibleEstacion(parada) {
    const isoStr = (parada.llegada && (parada.llegada.estimada || parada.llegada.programada)) || 
                   (parada.salida && (parada.salida.estimada || parada.salida.programada)) || 
                   parada.hora;
    return formatearIsoALocal(isoStr);
}

async function abrirRecorridoTren(index) {
    const modal = document.getElementById('recorridoModal');
    const body = document.getElementById('recorridoModalBody');
    const title = document.getElementById('recorridoModalTitle');

    if (!modal || !body) return;

    // Recuperamos el tren directamente del caché local offline de la cartelera
    const tren = window.trenesCacheActual[index];
    if (!tren) return;

    modal.classList.remove('hidden');

    const nroTren = tren.servicio?.numero || tren.numero || 'S/N';
    if (title) title.innerText = `Recorrido - Tren #${nroTren}`;

    // Buscamos la lista de estaciones pre-cargada en el JSON
    const estaciones = tren.servicio?.estaciones || tren.estaciones || [];

    if (!Array.isArray(estaciones) || estaciones.length === 0) {
        body.innerHTML = `
            <div class="flex flex-col items-center justify-center py-6 text-center space-y-2 animate-card-entrance">
                <span class="text-3xl">ℹ️</span>
                <p class="text-xs font-black text-slate-600">Recorrido no disponible</p>
                <p class="text-[10px] text-slate-400 font-bold max-w-[200px]">Este servicio de tren no reporta el itinerario detallado de paradas intermedias.</p>
            </div>
        `;
        return;
    }

    /* 
       LÓGICA SECUENCIAL DE TRANSCURSO DE VIAJE:
       Identificamos en qué estación de la lista se encuentra el usuario actualmente (origen de su búsqueda).
       - Las estaciones previas a esta ya fueron visitadas (Historial / Pasado).
       - Esta estación es el punto de partida actual (Presente).
       - Las estaciones siguientes son los destinos por venir (Futuro).
    */
    const queryEstacionId = window.origenSeleccionadoCache ? (window.origenSeleccionadoCache.id_estacion || window.origenSeleccionadoCache.id) : null;
    let indexEstacionConsulta = -1;
    
    if (queryEstacionId) {
        indexEstacionConsulta = estaciones.findIndex(e => String(e.idElemento || e.id || '') === String(queryEstacionId));
    }

    let htmlRecorrido = `<div class="relative pl-6 border-l-2 border-blue-150 ml-3.5 space-y-3.5 py-1">`;

    estaciones.forEach((parada, idx) => {
        const nombreEst = parada.nombre || 'Estación';
        const horaEst = obtenerHoraLegibleEstacion(parada);

        let dotStyle = '';
        let cardStyle = '';
        let textStyle = '';
        let estadoBadge = 'Parada Intermedia';

        if (indexEstacionConsulta !== -1 && idx < indexEstacionConsulta) {
            // ESTACIÓN YA PASADA (Pasado - Grisado elegante con línea de tachado suave)
            dotStyle = 'bg-slate-300 ring-4 ring-slate-100';
            cardStyle = 'bg-slate-50 border-slate-200 opacity-55';
            textStyle = 'text-slate-400 line-through decoration-slate-300';
            estadoBadge = 'Ya pasó';
        } else if (indexEstacionConsulta !== -1 && idx === indexEstacionConsulta) {
            // ESTACIÓN ACTUAL DONDE ESTÁ EL PASAJERO (Presente - Resaltado en Emerald/Glow)
            dotStyle = 'bg-emerald-500 ring-4 ring-emerald-100 animate-pulse';
            cardStyle = 'bg-gradient-to-r from-emerald-50/50 to-white border-emerald-300 shadow-sm shadow-emerald-100';
            textStyle = 'text-slate-800 font-extrabold';
            estadoBadge = '📍 Estás acá';
        } else {
            // ESTACIONES SIGUIENTES (Futuro - Celeste/Azul corporativo TrenMel)
            cardStyle = 'bg-white border-blue-100 hover:border-blue-200 shadow-3xs';
            textStyle = 'text-slate-700 font-bold';
            
            const esUltima = idx === estaciones.length - 1;
            if (esUltima) {
                dotStyle = 'bg-indigo-600 ring-4 ring-indigo-100';
                estadoBadge = 'Terminal';
            } else {
                dotStyle = 'bg-blue-500 ring-4 ring-blue-100';
            }
        }

        htmlRecorrido += `
            <div class="relative animate-card-entrance" style="animation-delay: ${idx * 30}ms;">
                <!-- Nodo visual de la estación ferroviaria -->
                <span class="absolute -left-[31px] top-1.5 w-3.5 h-3.5 rounded-full ${dotStyle} flex items-center justify-center"></span>
                
                <div class="flex justify-between items-center p-2.5 rounded-xl border transition-all ${cardStyle}">
                    <div class="space-y-0.5 pr-2">
                        <p class="text-xs leading-tight ${textStyle}">${nombreEst.split('(')[0].trim()}</p>
                        <p class="text-[9px] text-slate-400 font-bold uppercase tracking-wide">
                            ${estadoBadge}
                        </p>
                    </div>
                    <span class="text-[10px] font-black font-mono px-2 py-0.5 rounded border shrink-0 ${
                        (indexEstacionConsulta !== -1 && idx <= indexEstacionConsulta) 
                        ? 'text-slate-400 bg-slate-100 border-slate-200' 
                        : 'text-blue-600 bg-blue-50/60 border-blue-100/40'
                    }">
                        ${horaEst}
                    </span>
                </div>
            </div>
        `;
    });

    htmlRecorrido += `</div>`;
    body.innerHTML = htmlRecorrido;
}

// RESTABLECER INDICADOR DE CARGA DINÁMICA
window.setLoading = function(isLoading) {
    const resultadosContainer = document.getElementById('resultadosContainer');
    if (!resultadosContainer) return;

    if (isLoading) {
        resultadosContainer.innerHTML = `
            <div class="flex items-center justify-center py-12 gap-3 text-slate-500 animate-card-entrance">
                <svg class="animate-spin h-5 w-5 text-blue-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                <span class="text-xs font-bold tracking-tight">Actualizando cartelera digital...</span>
            </div>
        `;
    }
};

window.setBotonCarga = function(isLoading) {
    const btnBuscar = document.getElementById('btnBuscar');
    if (!btnBuscar) return;

    if (isLoading) {
        btnBuscar.disabled = true;
        btnBuscar.innerHTML = `
            <span class="flex items-center justify-center gap-2">
                <svg class="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Buscando...
            </span>
        `;
    } else {
        btnBuscar.disabled = false;
        btnBuscar.innerHTML = 'Buscar Servicios';
    }
};

// MODAL DE DETALLE DE ALERTA POR RAMAL
async function abrirModalDetallado(ramalId) {
    const modal = document.getElementById('ramalModal');
    const body = document.getElementById('modalBody');
    const title = document.getElementById('modalTitle');
    const badge = document.getElementById('modalBadgeSiglas');
    const btnCerrarModal = document.getElementById('btnCerrarModal');

    if (!modal || !body) return;

    body.innerHTML = `<p class="text-xs text-slate-500 text-center py-4 animate-pulse">Consultando alertas...</p>`;
    modal.classList.remove('hidden');

    const cerrar = () => modal.classList.add('hidden');
    if (btnCerrarModal) {
        btnCerrarModal.onclick = cerrar;
    }

    try {
        const ramal = window.ramalesCache.find(r => String(r.id) === String(ramalId));
        if (!ramal) {
            body.innerHTML = `<p class="text-xs text-red-500">No se encontraron los datos del ramal.</p>`;
            return;
        }

        if (title) title.innerText = ramal.nombre || 'Detalle del Ramal';
        if (badge) badge.innerText = ramal.siglas || 'RM';

        let htmlContenido = '';

        if (ramal.alerta && ramal.alerta.length > 0) {
            ramal.alerta.forEach(alerta => {
                const fechaLegible = new Date(alerta.fecha).toLocaleString([], { hour: '2-digit', minute: '2-digit', hour12: false }) + ' hs';
                htmlContenido += `
                    <div class="p-3 bg-amber-50 rounded-xl border border-amber-200 shadow-3xs space-y-1.5 animate-card-entrance">
                        <div class="flex justify-between items-center text-[10px] font-black text-amber-700 uppercase">
                            <span>🚨 ALERTA ACTIVA</span>
                            <span>${fechaLegible}</span>
                        </div>
                        <p class="text-xs font-bold text-slate-700 leading-normal">${alerta.contenido || 'Sin descripción.'}</p>
                    </div>
                `;
            });
        } else {
            htmlContenido = `
                <div class="flex flex-col items-center justify-center py-6 text-center space-y-2 animate-card-entrance">
                    <span class="text-3xl">✅</span>
                    <p class="text-xs font-black text-emerald-600">Servicio Normal</p>
                    <p class="text-[10px] text-slate-400 font-bold max-w-[200px]">No se registran alertas operativas vigentes para este ramal ferroviario.</p>
                </div>
            `;
        }

        body.innerHTML = htmlContenido;

    } catch (e) {
        body.innerHTML = `<p class="text-xs text-red-500">Error al compilar la información de contingencia.</p>`;
    }
}

window.guardarEnFavoritos = guardarEnFavoritos;
window.abrirModalDetallado = abrirModalDetallado;
window.abrirRecorridoTren = abrirRecorridoTren;