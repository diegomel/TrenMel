window.esAppNativa = !!window.Capacitor || (window.location.hostname === 'localhost' && window.location.port === '') || window.location.protocol === 'caps:';
window.refreshIntervalId = null;
window.tiempoRestanteMs = 30000;
window.estacionActiva = null;
window.destinoActivo = null;
window.ramalesCache = [];

// Caché exclusivo para el filtro dinámico sin recargar la API
window.trenesCacheActual = [];
window.origenSeleccionadoCache = null;
window.filtroActivo = window.filtroActivo || 'todos';
window.filtroRamalActivo = 'todos'; // FILTRO DE RAMAL POR DEFECTO

// FUNCIÓN AUXILIAR DE CONVERSIÓN DE HUSO HORARIO (UTC -> LOCAL ARGENTINA UTC-3)
function formatearIsoALocal(isoString) {
    if (!isoString) return 'S/N';
    // Si ya viene formateado simple en HH:MM:SS sin marcas de UTC (T o Z)
    if (typeof isoString === 'string' && !isoString.includes('T') && isoString.includes(':')) {
        const partes = isoString.split(':');
        return `${partes[0]}:${partes[1]} hs`;
    }
    try {
        const dateObj = new Date(isoString);
        if (!isNaN(dateObj.getTime())) {
            const localHours = String(dateObj.getHours()).padStart(2, '0');
            const localMinutes = String(dateObj.getMinutes()).padStart(2, '0');
            return `${localHours}:${localMinutes} hs`;
        }
    } catch (e) {
        console.error("Error de conversión horaria:", e);
    }
    return 'S/N';
}

async function cargarEstadoLineas() {
    const contenedor = document.getElementById('contenedorLineas');
    const textoRed = document.getElementById('textoEstadoRed');
    
    try {
        let datosCrudos = [];
        let origenDeDatos = 'live';

        if (window.esAppNativa) {
            const res = await fetch('https://ariedro.dev/api-trenes/infraestructura/ramales');
            datosCrudos = await res.json();
            origenDeDatos = 'android-live';
        } else {
            const res = await fetch('/api/estado');
            const wrapper = await res.json();
            origenDeDatos = wrapper.source;
            datosCrudos = wrapper.results || [];
        }

        if (textoRed) {
            if (origenDeDatos === 'fallback') {
                textoRed.innerHTML = `Estado de Red <span class="text-amber-600 font-bold ml-1.5 text-[10px]">(Local)</span>`;
            } else {
                textoRed.innerHTML = `Estado de Red <span class="inline-flex items-center ml-1.5 relative h-2 w-2"><span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span><span class="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span></span>`;
            }
        }
        
        window.ramalesCache = Array.isArray(datosCrudos) ? datosCrudos : [];
        if (window.ramalesCache.length === 0) {
            if (contenedor) contenedor.innerHTML = `<p class="text-slate-400 text-center py-1">Catálogo de servicios no disponible.</p>`;
            return;
        }

        const gruposFiltrados = {};
        window.ramalesCache.forEach(ramal => {
            const gerenciaId = ramal.id_gerencia || 99;
            if (!gruposFiltrados[gerenciaId]) gruposFiltrados[gerenciaId] = [];
            gruposFiltrados[gerenciaId].push(ramal);
        });

        if (contenedor) {
            contenedor.innerHTML = ''; 

            Object.keys(gruposFiltrados).forEach(gerenciaId => {
                const ramalesDelGrupo = gruposFiltrados[gerenciaId];
                const configuracionLinea = window.mapaGerencias[gerenciaId] || { nombre: "Otros Servicios", estilo: "bg-slate-600 text-white" };

                let totalAlertasLinea = 0;
                let estadoSemaforo = 'normal'; // normal, alerta, demoras, interrumpido

                ramalesDelGrupo.forEach(ramal => {
                    if (ramal.alerta && ramal.alerta.length > 0) {
                        totalAlertasLinea += ramal.alerta.length;
                        if (estadoSemaforo === 'normal') estadoSemaforo = 'alerta';
                        
                        ramal.alerta.forEach(a => {
                            const contenido = String(a.contenido || '').toLowerCase();
                            if (contenido.includes('interrumpido') || contenido.includes('cancelado') || contenido.includes('sin servicio')) {
                                estadoSemaforo = 'interrumpido';
                            } else if (contenido.includes('demora') || contenido.includes('atraso') || contenido.includes('demorado')) {
                                if (estadoSemaforo !== 'interrumpido') {
                                    estadoSemaforo = 'demoras';
                                }
                            }
                        });
                    }
                });

                // SEMÁFORO DE ALERTAS OPERATIVO POR LÍNEA
                let badgeEstadoLineaHtml = '';
                if (estadoSemaforo === 'interrumpido') {
                    badgeEstadoLineaHtml = `<span class="px-2 py-0.5 rounded-md text-[10px] font-black bg-red-600 text-white animate-pulse shrink-0">❌ INTERRUMPIDO</span>`;
                } else if (estadoSemaforo === 'demoras') {
                    badgeEstadoLineaHtml = `<span class="px-2 py-0.5 rounded-md text-[10px] font-black bg-amber-500 text-slate-900 animate-pulse shrink-0">⚠️ CON DEMORAS</span>`;
                } else if (estadoSemaforo === 'alerta') {
                    badgeEstadoLineaHtml = `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-400 text-white shrink-0">⚠️ ALERTA</span>`;
                } else {
                    badgeEstadoLineaHtml = `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-800 flex items-center gap-1 shrink-0">Normal</span>`;
                }

                let bloqueLineaHtml = `
                    <div class="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-3xs flex flex-col">
                        <button type="button" class="btn-toggle-gerencia w-full px-3 py-2.5 ${configuracionLinea.estilo} flex justify-between items-center font-bold tracking-tight cursor-pointer focus:outline-none" data-target="subpanel-${gerenciaId}">
                            <div class="flex items-center gap-2 text-xs uppercase tracking-tight">
                                <svg xmlns="http://www.w3.org/2000/svg" class="icon-chevron h-3.5 w-3.5 transform transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3">
                                    <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
                                </svg>
                                <span>${configuracionLinea.nombre}</span>
                            </div>
                            ${badgeEstadoLineaHtml}
                        </button>
                        <div id="subpanel-${gerenciaId}" class="hidden p-1.5 grid grid-cols-1 gap-1 bg-slate-50 border-t border-slate-200/60">
                `;

                ramalesDelGrupo.forEach(ramal => {
                    const tieneAlertaIndividual = ramal.alerta && ramal.alerta.length > 0;
                    bloqueLineaHtml += `
                        <div class="btn-ramal flex justify-between items-center bg-white px-2.5 py-2 rounded-lg border border-slate-100 hover:border-blue-400 hover:bg-blue-50/20 transition-all cursor-pointer shadow-3xs" data-id="${ramal.id}">
                            <div class="space-y-0.5">
                                <p class="text-xs font-bold text-slate-700 leading-tight tracking-tight">${ramal.nombre}</p>
                                <p class="text-[10px] text-slate-400 font-semibold">${ramal.estaciones || '0'} est. • Sg: ${ramal.siglas || 'RM'}</p>
                            </div>
                            ${tieneAlertaIndividual ? `<span class="w-1.5 h-1.5 bg-amber-500 rounded-full ring-4 ring-amber-100 shrink-0"></span>` : `<svg xmlns="http://www.w3.org/2000/svg" class="h-2.5 w-2.5 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" /></svg>`}
                        </div>
                    `;
                });
                bloqueLineaHtml += `</div></div>`;
                contenedor.innerHTML += bloqueLineaHtml;
            });

            contenedor.querySelectorAll('.btn-toggle-gerencia').forEach(headerBtn => {
                headerBtn.addEventListener('click', (e) => {
                    const subpanel = document.getElementById(headerBtn.getAttribute('data-target'));
                    const chevron = headerBtn.querySelector('.icon-chevron');
                    subpanel.classList.toggle('hidden');
                    chevron.classList.toggle('rotate-90');
                });
            });

            contenedor.querySelectorAll('.btn-ramal').forEach(element => {
                element.addEventListener('click', (e) => { e.stopPropagation(); if(window.abrirModalDetallado) window.abrirModalDetallado(element.dataset.id); });
            });
        }
    } catch (error) { 
        if (contenedor) contenedor.innerHTML = `<p class="text-red-500 text-center py-1 font-semibold">Error al compilar el panel de red.</p>`; 
    }
}

async function procesarBusqueda(origenQuery, destinoQuery = '', isBackground = false, flagFallback = false) {
    const resultadosContainer = document.getElementById('resultadosContainer');
    
    if (!origenQuery) {
        resultadosContainer.innerHTML = `
            <div class="flex flex-col items-center justify-center py-10 px-4 text-center animate-card-entrance">
                <p class="text-sm font-bold text-amber-600">Por favor, escribí la estación de origen.</p>
            </div>
        `;
        if (window.setBotonCarga) window.setBotonCarga(false);
        return;
    }
    
    if (!isBackground) { 
        if(window.setLoading) window.setLoading(true); 
        if(window.setBotonCarga) window.setBotonCarga(true); 
        window.estacionActiva = origenQuery; 
        window.destinoActivo = destinoQuery; 
        iniciarAutoRefresco();
    }

    try {
        const resOrigen = await fetch((window.esAppNativa ? 'https://ariedro.dev/api-trenes/infraestructura/estaciones?nombre=' : '/api/estaciones?nombre=') + encodeURIComponent(origenQuery));
        const estacionesOrigen = await resOrigen.json();
        if (!estacionesOrigen || estacionesOrigen.length === 0) { 
            resultadosContainer.innerHTML = `<p class="text-sm text-slate-400 text-center py-4 font-bold animate-card-entrance">No se encontró la estación.</p>`; 
            if(window.setBotonCarga) window.setBotonCarga(false); 
            return; 
        }

        const origenSeleccionado = estacionesOrigen[0];
        const idOrigenReal = origenSeleccionado.id_estacion || origenSeleccionado.id;
        const latOrigen = origenSeleccionado.latitud || -34.60;
        const lngOrigen = origenSeleccionado.longitud || -58.40;

        let urlFinal = window.esAppNativa ? `https://ariedro.dev/api-trenes/arribos/estacion/${idOrigenReal}` : `/api/arribos/estacion/${idOrigenReal}`;
        
        if (destinoQuery) {
            const resDestino = await fetch((window.esAppNativa ? 'https://ariedro.dev/api-trenes/infraestructura/estaciones?nombre=' : '/api/estaciones?nombre=') + encodeURIComponent(destinoQuery));
            if (resDestino.ok) {
                const estacionesDestino = await resDestino.json();
                if (Array.isArray(estacionesDestino) && estacionesDestino.length > 0) {
                    const destinoSeleccionado = estacionesDestino[0];
                    const idDestinoReal = destinoSeleccionado.id_estacion || destinoSeleccionado.id;
                    if (idDestinoReal) {
                        const ahora = new Date();
                        const yyyy = ahora.getFullYear();
                        const mm = String(ahora.getMonth() + 1).padStart(2, '0');
                        const dd = String(ahora.getDate()).padStart(2, '0');
                        const fechaStr = `${yyyy}-${mm}-${dd}`;
                        const hh = String(ahora.getHours()).padStart(2, '0');
                        const minStr = String(ahora.getMinutes()).padStart(2, '0');
                        const horaStr = `${hh}:${minStr}`;
                        urlFinal += `?hasta=${idDestinoReal}&fecha=${fechaStr}&hora=${horaStr}&cantidad=5`;
                    }
                }
            }
        }

        const resArribos = await fetch(urlFinal);
        const dataArribos = await resArribos.json();
        const trenes = dataArribos.results || dataArribos.horarios || [];
        
        const horaActual = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
        const nombreOrigenSeguro = origenSeleccionado.nombre || '';
        const cabeceraTexto = destinoQuery ? `${nombreOrigenSeguro.split('(')[0].trim()} ➔ ${destinoQuery}` : `${nombreOrigenSeguro}`;

        // Guardamos las consultas exitosas en favoritos de manera automática
        if (!isBackground && window.guardarEnFavoritos) {
            window.guardarEnFavoritos(origenSeleccionado.nombre, destinoQuery);
        }

        // Renderizado del esqueleto de cabecera y el panel de filtros de ramal únicamente
        let htmlAcumulado = `
            <div class="flex justify-between items-center bg-slate-200 px-3 py-2 rounded-xl border border-slate-300 shadow-3xs mb-2 font-bold animate-card-entrance">
                <div class="flex items-center gap-2">
                    <p class="text-xs font-black uppercase text-slate-800">${cabeceraTexto}</p>
                    <a href="https://www.google.com/maps/dir/?api=1&destination=${latOrigen},${lngOrigen}" target="_blank" class="text-[9px] text-slate-600 bg-white border border-slate-300 px-2 py-0.5 rounded font-black tracking-tight transition-all">📍 Cómo llegar</a>
                </div>
                <span class="text-[10px] text-slate-600 bg-white px-2 py-1 rounded-md font-mono flex items-center gap-1.5 shrink-0 border border-slate-300/60 font-black">
                    <span class="relative flex h-2 w-2 mr-0.5">
                        <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                        <span class="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                    </span>
                    ${horaActual}
                </span>
            </div>

            <!-- FILTRO DINÁMICO DE RAMALES GENERADOS EN CALIENTE (NO-SCROLLBAR) -->
            <div id="contenedorFiltrosRamal" class="flex gap-1.5 overflow-x-auto pb-2.5 mb-1 text-[10px] font-bold no-scrollbar animate-card-entrance hidden"></div>

            <!-- CONTENEDOR DINÁMICO DE TARJETAS DE ARRIBOS -->
            <div id="listaTarjetasTrenes"></div>
        `;

        resultadosContainer.innerHTML = htmlAcumulado;

        // Guardamos en memoria el resultado de trenes para el procesamiento del filtro offline
        window.trenesCacheActual = trenes;
        window.origenSeleccionadoCache = origenSeleccionado;

        // Renderizamos las tarjetas aplicando el filtro inicial activo
        dibujarTarjetasTrenes();

        // Construir los filtros dinámicos de ramales en caliente
        if (window.actualizarFiltrosRamalHTML) {
            window.actualizarFiltrosRamalHTML(trenes);
        }

        if (!isBackground && window.setBotonCarga) window.setBotonCarga(false);

    } catch (error) {
        if (!isBackground) {
            resultadosContainer.innerHTML = `
                <div class="p-4 bg-red-50 text-red-700 rounded-xl border border-red-200 text-sm text-center font-bold animate-card-entrance">
                    Hubo un problema al procesar la solicitud. Reintentá en unos momentos.
                </div>
            `;
            if(window.setBotonCarga) window.setBotonCarga(false);
        }
    }
}

// DIBUJADO DE TARJETAS EN TIEMPO REAL CON FILTRADO OFFLINE E INMUNIDAD AL ERROR TO_LOWER_CASE
function dibujarTarjetasTrenes() {
    const contenedorTarjetas = document.getElementById('listaTarjetasTrenes');
    if (!contenedorTarjetas) return;

    const trenes = window.trenesCacheActual || [];
    if (trenes.length === 0) {
        contenedorTarjetas.innerHTML = `
            <div class="text-center py-5 bg-white rounded-xl border border-slate-200 shadow-3xs">
                <p class="text-xs text-slate-400">No hay servicios programados.</p>
            </div>
        `;
        return;
    }

    let htmlTarjetas = '';
    let indexFiltrado = 0;

    trenes.forEach((tren, indexTren) => {
        const segundos = tren.arribo?.segundos;
        const mins = Math.max(0, Math.round(segundos / 60));
        const tiempoVisual = mins <= 0 ? 'En andén' : `${mins} min`;
        const esInminente = mins <= 2;
        
        const ramalNombre = tren.servicio?.ramal?.nombre || tren.ramal || 'Línea';
        
        let nAnden = null;
        if (tren.arribo?.anden?.nombre) {
            nAnden = tren.arribo.anden.nombre; 
        } else if (tren.servicio?.desde?.estacion?.anden?.nombre) {
            nAnden = tren.servicio.desde.estacion.anden.nombre;
        } else if (tren.anden) {
            nAnden = typeof tren.anden === 'object' ? (tren.anden.nombre || tren.anden.id) : tren.anden;
        }
        const andenVisual = nAnden || 'S/N';
        
        const nroTren = tren.servicio?.numero || 'S/N';
        const formacionCoches = tren.servicio?.equipo?.nombre || tren.arribo?.equipo?.nombre || 'S/N';

        // DETECCIÓN BLINDADA DE SENTIDO CONTRA OBJETOS UNDEFINED
        let sentidoTexto = 'Hacia Prov.';
        const sentidoRaw = tren.sentido || tren.servicio?.sentido || '';
        if (sentidoRaw) {
            const sentidoStr = typeof sentidoRaw === 'object' ? (sentidoRaw.nombre || sentidoRaw.id || '') : String(sentidoRaw);
            const sLcase = sentidoStr.toLowerCase();
            if (sLcase.startsWith('d') || sLcase.includes('desc') || sLcase.includes('caba') || sLcase.includes('retiro') || sLcase.includes('constitucion')) {
                sentidoTexto = 'Hacia CABA';
            }
        }

        // APLICACIÓN DEL FILTRO LOCAL DE SENTIDO
        if (window.filtroActivo === 'caba' && sentidoTexto !== 'Hacia CABA') return;
        if (window.filtroActivo === 'prov' && sentidoTexto !== 'Hacia Prov.') return;

        // APLICACIÓN DEL FILTRO COMPILADO EN CALIENTE POR RAMAL/LÍNEA
        if (window.filtroRamalActivo && window.filtroRamalActivo !== 'todos' && ramalNombre !== window.filtroRamalActivo) return;

        // CORRECCIÓN: Convertir el horario de ISO UTC a hora local de forma robusta
        let horaEst = '';
        const arriboLlegadaStr = tren.arribo?.llegada?.estimada || tren.arribo?.llegada?.programada || tren.arribo?.salida?.estimada || tren.arribo?.salida?.programada;
        
        if (tren.arribo?.hora) {
            const partes = tren.arribo.hora.split(':');
            horaEst = partes.length >= 2 ? `${partes[0]}:${partes[1]} hs` : tren.arribo.hora;
        } else if (arriboLlegadaStr) {
            horaEst = formatearIsoALocal(arriboLlegadaStr);
        } else if (segundos !== undefined) {
            const d = new Date();
            d.setSeconds(d.getSeconds() + segundos);
            horaEst = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }) + ' hs';
        } else {
            horaEst = 'S/N';
        }

        const destinoNombre = tren.servicio?.hasta?.estacion?.nombre || 'Desconocido';
        const shareText = encodeURIComponent(`🚆 TrenMel Alerta: El próximo tren con destino a *${destinoNombre}* (Ramal: ${ramalNombre}) llega en *${tiempoVisual}* (Andén: ${andenVisual}). Horario estimado: ${horaEst}.`);
        const whatsappUrl = `https://api.whatsapp.com/send?text=${shareText}`;

        let tipoServicio = 'SERVICIO NORMAL';
        const rawTipoObj = tren.servicio?.tipo || {};
        const rawTipoStr = String(rawTipoObj.nombre || tren.servicio?.servicio_tipo?.nombre || tren.tipo || '').toUpperCase();
        
        if (rawTipoStr.includes('DIRECT')) {
            tipoServicio = 'SERVICIO DIRECTO';
        } else if (rawTipoStr.includes('ESPECIAL')) {
            tipoServicio = 'SERVICIO ESPECIAL';
        } else if (rawTipoStr.includes('EXPRE')) {
            tipoServicio = 'SERVICIO EXPRESO';
        } else if (rawTipoStr.includes('RÁPID') || rawTipoStr.includes('RAPID')) {
            tipoServicio = 'SERVICIO RÁPIDO';
        }

        const infoEstado = (() => {
            const estadoDesde = (tren.servicio?.desde?.estado?.nombre || '').toUpperCase();
            const esCancelado = (tren.cancelado || tren.arribo?.cancelado || (tren.servicio?.cancelacion !== null && tren.servicio?.cancelacion !== undefined)).toString() === 'true';
            const esReprogramado = (tren.reprogramado || tren.arribo?.reprogramado || tren.servicio?.reprogramado);
            const esRetrasado = tren.demorado || tren.retrasado || tren.arribo?.demorado || estadoDesde.includes('DEMO') || estadoDesde.includes('ATRA');

            let estadoTexto = 'CONFIRMADO';
            let colorDot = 'bg-emerald-500 ring-emerald-100 animate-pulse';
            
            if (tiempoVisual.toLowerCase().includes('and') || mins <= 0) {
                estadoTexto = 'EN ANDÉN';
                colorDot = 'bg-emerald-500 ring-emerald-100 animate-pulse';
            } else if (esCancelado) {
                estadoTexto = 'CANCELADO';
                colorDot = 'bg-red-500 ring-red-100';
            } else if (esReprogramado) {
                estadoTexto = 'REPROGRAMADO';
                colorDot = 'bg-amber-500 ring-amber-100 animate-pulse';
            } else if (esRetrasado) {
                estadoTexto = 'RETRASADO';
                colorDot = 'bg-amber-500 ring-amber-100 animate-pulse';
            } else if (estadoDesde.includes('PROG')) {
                estadoTexto = 'PROGRAMADO';
                colorDot = 'bg-blue-400 ring-blue-100';
            } else if (estadoDesde.includes('AND')) {
                estadoTexto = 'EN ANDÉN';
                colorDot = 'bg-emerald-500 ring-emerald-100 animate-pulse';
            } else if (estadoDesde.includes('VIAJ') || estadoDesde.includes('CAMIN') || estadoDesde.includes('DESPACH')) {
                estadoTexto = 'EN VIAJE';
                colorDot = 'bg-blue-600 ring-blue-100 animate-pulse';
            }
            
            let seEncuentraEn = '';
            const estaciones = tren.servicio?.estaciones || [];

            if (estaciones.length > 0) {
                // Buscamos la última estación en la que los segundos sean negativos o cero (pasado o presente inmediato)
                let ultimoPasoEst = null;
                for (let i = 0; i < estaciones.length; i++) {
                    const est = estaciones[i];
                    if (est.segundos !== undefined && est.segundos <= 0) {
                        ultimoPasoEst = est;
                    }
                }

                if (ultimoPasoEst) {
                    const nombreLimpio = ultimoPasoEst.nombre.split('(')[0].trim();
                    const origenQueryLimpio = (window.origenSeleccionadoCache?.nombre || '').split('(')[0].trim();

                    if (nombreLimpio.toLowerCase() === origenQueryLimpio.toLowerCase()) {
                        // Si la última estación coincide con la que estamos consultando:
                        if (ultimoPasoEst.segundos < 0) {
                            seEncuentraEn = 'YA PARTIÓ';
                        } else {
                            seEncuentraEn = ''; // Redundante mostrar "en Plaza C." si el tren está detenido allí en andén
                        }
                    } else {
                        if (ultimoPasoEst.segundos === 0) {
                            seEncuentraEn = `En ${nombreLimpio}`;
                        } else {
                            seEncuentraEn = `Partió de ${nombreLimpio}`;
                        }
                    }
                }
            }

            // Fallback a "desde" si no pudimos escanear estaciones del recorrido
            if (!seEncuentraEn) {
                const desdeEstName = (tren.servicio?.desde?.estacion?.nombre || '').split('(')[0].trim();
                const origenQueryLimpio = (window.origenSeleccionadoCache?.nombre || '').split('(')[0].trim();

                if (desdeEstName && desdeEstName.toLowerCase() !== origenQueryLimpio.toLowerCase()) {
                    if (estadoDesde.includes('AND')) {
                        seEncuentraEn = `En andén de ${desdeEstName}`;
                    } else if (estadoDesde.includes('VIAJ') || estadoDesde.includes('CAMIN')) {
                        seEncuentraEn = `En viaje desde ${desdeEstName}`;
                    } else if (!estadoDesde.includes('PROG')) {
                        seEncuentraEn = `Desde ${desdeEstName}`;
                    }
                }
            }

            // Si el tren está puramente programado a futuro en el origen, desactivamos el cartel flotante de GPS
            if (estadoDesde.includes('PROG')) {
                seEncuentraEn = '';
            }
            
            return { estadoTexto, colorDot, seEncuentraEn };
        })();

        // Tarjeta con clic que dispara window.abrirRecorridoTren con su índice correspondiente
        htmlTarjetas += `
            <div class="mb-3 bg-white rounded-2xl border border-slate-255 shadow-sm overflow-hidden relative transition-all hover:border-blue-400 cursor-pointer animate-card-entrance flex flex-col" style="animation-delay: ${indexFiltrado * 65}ms;" onclick="window.abrirRecorridoTren(${indexTren})">
                
                <!-- Encabezado técnico contrastado con efecto de vidrio soplado -->
                <div class="bg-slate-50 px-3.5 py-2 border-b border-slate-150 flex justify-between items-center text-[10px] font-black uppercase tracking-wider text-slate-500">
                    <div class="flex items-center gap-1.5">
                        <span class="text-slate-400 font-extrabold"># TREN <span class="text-slate-700 font-black">${nroTren}</span></span>
                    </div>
                    <div class="flex items-center gap-1.5">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5 text-blue-500 shrink-0" viewBox="0 0 20 20" fill="currentColor">
                            <path d="M4 4a2 2 0 00-2 2v7a2 2 0 002 2h1v2a1 1 0 001.6.8l2.4-1.8h2l2.4 1.8a1 1 0 001.6-.8v-2h1a2 2 0 002-2V6a2 2 0 00-2-2H4zm2 3a1 1 0 100 2h8a1 1 0 100-2H6z"/>
                        </svg>
                        <span class="text-slate-400 font-extrabold">FORMACION <span class="text-blue-600 font-black">${formacionCoches}</span></span>
                    </div>
                </div>

                <!-- Cuerpo operativo de la tarjeta -->
                <div class="p-3.5 flex justify-between items-start bg-white relative">
                    <div class="space-y-2 flex-1 min-w-0 pr-2">
                        <div class="flex flex-wrap gap-1 items-center">
                            <span class="px-1.5 py-0.5 bg-slate-100 border border-slate-200 text-slate-700 text-[9px] font-black rounded uppercase tracking-wider">${ramalNombre.split('(')[0].trim()}</span>
                            <span class="px-1.5 py-0.5 bg-slate-100 border border-slate-200 text-slate-500 text-[9px] font-bold rounded uppercase">ANDÉN ${andenVisual}</span>
                        </div>
                        <div class="space-y-0.5">
                            <p class="text-[9px] text-slate-400 font-extrabold uppercase tracking-wide leading-none">📍 Destino del tren</p>
                            <p class="text-slate-800 font-black text-sm uppercase tracking-tight">${destinoNombre}</p>
                        </div>
                        <div class="space-y-0.5">
                            <p class="text-[9px] text-slate-400 font-extrabold uppercase tracking-wide leading-none">ℹ️ Tipo de Servicio</p>
                            <p class="text-[11px] font-black text-slate-700 uppercase">${tipoServicio}</p>
                        </div>
                    </div>
                    
                    <!-- Boton de WhatsApp Compartir -->
                    <a href="${whatsappUrl}" target="_blank" onclick="event.stopPropagation()" class="p-2 text-slate-400 hover:text-emerald-600 transition-colors focus:outline-none flex items-center justify-center bg-slate-50 border border-slate-200 hover:border-emerald-300 rounded-xl shadow-3xs shrink-0 self-center" title="Compartir arribo por WhatsApp">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
                            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L0 24l6.335-1.662c1.746.953 3.71 1.455 5.714 1.457h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413"/>
                        </svg>
                    </a>
                </div>

                <!-- Footer operativo dinámico según las imágenes adjuntadas -->
                ${
                    infoEstado.seEncuentraEn
                    ? `
                        <!-- Pie de tarjeta con GPS: Se encuentra en (Imagen 2) -->
                        <div class="bg-blue-600 px-3.5 py-2 flex flex-col items-center justify-center text-center gap-0.5 border-t border-blue-500/20 text-white shrink-0 font-bold">
                            <p class="text-[9px] font-black uppercase tracking-widest text-blue-100 opacity-90">SE ENCUENTRA EN ${infoEstado.seEncuentraEn.split('(')[0].trim().toUpperCase()}</p>
                            <p class="text-[11px] font-black tracking-tight flex items-center gap-1.5 uppercase">
                                LLEGA EN ${tiempoVisual.toUpperCase()} — ${horaEst.replace(' hs','')}
                                <span class="inline-flex h-2.5 w-2.5 relative">
                                    <span class="animate-ping absolute inline-flex h-full w-full rounded-full ${infoEstado.colorDot} opacity-75"></span>
                                    <span class="relative inline-flex rounded-full h-2.5 w-2.5 ${infoEstado.colorDot.split(' ')[0]}"></span>
                                </span>
                            </p>
                        </div>
                    `
                    : `
                        <!-- Pie de tarjeta estándar: Confirmado o En andén o Reprogramado (Imagen 1) -->
                        <div class="bg-blue-600 px-3.5 py-2 flex items-center justify-center gap-1.5 border-t border-blue-500/20 text-white shrink-0 font-bold">
                            <p class="text-[11px] font-black uppercase tracking-wider">
                                ${infoEstado.estadoTexto} — ${horaEst.replace(' hs','')}
                            </p>
                            <span class="inline-flex h-2.5 w-2.5 relative">
                                <span class="animate-ping absolute inline-flex h-full w-full rounded-full ${infoEstado.colorDot} opacity-75"></span>
                                <span class="relative inline-flex rounded-full h-2.5 w-2.5 ${infoEstado.colorDot.split(' ')[0]}"></span>
                            </span>
                        </div>
                    `
                }

            </div>
        `;
        indexFiltrado++;
    });

    if (htmlTarjetas === '') {
        contenedorTarjetas.innerHTML = `
            <div class="text-center py-5 bg-white rounded-xl border border-slate-200 shadow-3xs animate-card-entrance">
                <p class="text-xs text-slate-400">No hay servicios programados para esta dirección.</p>
            </div>
        `;
    } else {
        contenedorTarjetas.innerHTML = htmlTarjetas;
    }
}

// CONTROLADOR DIRECTO DEL FILTRO OFFLINE (SIMPLIFICADO AL SUPRIMIR EL FILTRO DE DIRECCIÓN)
function filtrarResultados(filtro) {
    window.filtroActivo = filtro;
    dibujarTarjetasTrenes();
}

/* */
// POBLADO DINÁMICO DE FILTROS POR LÍNEA/RAMAL EN BASE A LOS DATOS VIVOS
window.actualizarFiltrosRamalHTML = function(trenes) {
    const container = document.getElementById('contenedorFiltrosRamal');
    if (!container) return;

    const ramalesUnicos = [];
    trenes.forEach(t => {
        const ramalName = t.servicio?.ramal?.nombre || t.ramal || '';
        if (ramalName && !ramalesUnicos.includes(ramalName)) {
            ramalesUnicos.push(ramalName);
        }
    });

    // Si hay un solo ramal disponible, no hace falta mostrar el filtro adicional
    if (ramalesUnicos.length <= 1) {
        container.classList.add('hidden');
        return;
    }

    container.classList.remove('hidden');

    if (!window.filtroRamalActivo || (window.filtroRamalActivo !== 'todos' && !ramalesUnicos.includes(window.filtroRamalActivo))) {
        window.filtroRamalActivo = 'todos';
    }

    let html = `
        <button class="px-3 py-1.5 rounded-xl border shrink-0 transition-all ${window.filtroRamalActivo === 'todos' ? 'bg-indigo-600 text-white border-indigo-600 shadow-3xs' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}" onclick="window.filtrarRamal('todos')">
            Todos los Ramales
        </button>
    `;

    ramalesUnicos.forEach(ramal => {
        const esteticaBoton = window.filtroRamalActivo === ramal ? 'bg-indigo-600 text-white border-indigo-600 shadow-3xs' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50';
        // Quitamos la palabra "Ramal" para que quede más compacto en pantallas móviles
        const nombreLimpio = ramal.split('(')[0].replace('Ramal','').replace('ramal','').trim();
        html += `
            <button class="px-3 py-1.5 rounded-xl border shrink-0 transition-all ${esteticaBoton}" onclick="window.filtrarRamal('${ramal}')">
                ${nombreLimpio}
            </button>
        `;
    });

    container.innerHTML = html;
};

window.filtrarRamal = function(ramal) {
    window.filtroRamalActivo = ramal;
    dibujarTarjetasTrenes();
    if (window.trenesCacheActual) {
        window.actualizarFiltrosRamalHTML(window.trenesCacheActual);
    }
};

// Sincronización automática silenciosa cada 30 segundos
function iniciarAutoRefresco() {
    detenerAutoRefresco();
    window.refreshIntervalId = setInterval(() => {
        if (window.estacionActiva) {
            procesarBusqueda(window.estacionActiva, window.destinoActivo, true);
        }
    }, 30000);
}

function detenerAutoRefresco() {
    if (window.refreshIntervalId) {
        clearInterval(window.refreshIntervalId);
        window.refreshIntervalId = null;
    }
}

window.cargarEstadoLineas = cargarEstadoLineas;
window.procesarBusqueda = procesarBusqueda;
window.iniciarAutoRefresco = iniciarAutoRefresco;
window.detenerAutoRefresco = detenerAutoRefresco;
window.filtrarResultados = filtrarResultados;