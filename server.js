const express = require('express');
const axios = require('axios');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));

// Interceptor polimórfico: Envía un píxel transparente real de 1x1 para satisfacer el estricto motor de Firefox
app.get('/favicon.ico', (req, res) => {
    // Píxel transparente de 1x1 en formato PNG codificado en Base64
    const pixelTransparente = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 
        'base64'
    );
    
    res.writeHead(200, {
        'Content-Type': 'image/png',
        'Content-Length': pixelTransparente.length
    });
    res.end(pixelTransparente);
});

// 1. Proxy para el catálogo de ramales completo (15 segundos)
app.get('/api/estado', async (req, res) => {
    try {
        const url = 'https://ariedro.dev/api-trenes/infraestructura/ramales';
        const response = await axios.get(url, { timeout: 15000 });
        res.json({ source: 'live', results: response.data });
    } catch (error) {
        console.log('\n--- NOTA DE DIAGNÓSTICO EN SERVIDOR ---');
        console.error('API externa de ramales no disponible (Timeout/Caída):', error.message);
        console.log('----------------------------------------\n');
        
        const catalogoContingencia = [
            { id: 17, id_gerencia: 11, nombre: 'Constitución-Alejandro Korn', estaciones: 15, es_electrico: 1, siglas: 'AK', cabecera_inicial: { nombre: 'Constitución' }, cabecera_final: { nombre: 'Alejandro Korn' }, alerta: null },
            { id: 11, id_gerencia: 11, nombre: 'Constitución-La Plata', estaciones: 19, es_electrico: 1, siglas: 'LP', cabecera_inicial: { nombre: 'Constitución' }, cabecera_final: { nombre: 'La Plata' }, alerta: null },
            { id: 1, id_gerencia: 1, nombre: 'Once-Moreno', estaciones: 16, es_electrico: 1, siglas: 'OM', cabecera_inicial: { nombre: 'Once' }, cabecera_final: { nombre: 'Moreno' }, alerta: null },
            { id: 5, id_gerencia: 5, nombre: 'Retiro-Tigre', estaciones: 17, es_electrico: 1, siglas: 'AP', cabecera_inicial: { nombre: 'Retiro (LGM)' }, cabecera_final: { nombre: 'Tigre' }, alerta: null }
        ];
        res.json({ source: 'fallback', results: catalogoContingencia });
    }
});

// 2. Proxy para buscar estaciones por nombre (15 segundos)
app.get('/api/estaciones', async (req, res) => {
    try {
        const { nombre } = req.query;
        const url = `https://ariedro.dev/api-trenes/infraestructura/estaciones?nombre=${encodeURIComponent(nombre)}`;
        const response = await axios.get(url, { timeout: 15000 });
        res.json(response.data);
    } catch (error) {
        console.error('Error al buscar estaciones:', error.message);
        res.status(502).json({ error: 'La API de estaciones no responde dentro del tiempo límite.' });
    }
});

// 3. Proxy de Arribos Oficial (15 segundos)
app.get('/api/arribos/estacion/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const url = `https://ariedro.dev/api-trenes/arribos/estacion/${id}`;
        const response = await axios.get(url, { params: req.query, timeout: 15000 });
        res.json(response.data);
    } catch (error) {
        res.status(504).json({ error: 'Servidor SOFSE inestable' });
    }
});

// 4. Ruta espejo de compatibilidad (15 segundos)
app.get('/api/arribos/:id', async (req, res) => {
    try {
        const { id } = req.params;
        if (id === 'estacion') return res.status(400).json({ error: 'Ruta incompleta' });
        const url = `https://ariedro.dev/api-trenes/arribos/estacion/${id}`;
        const response = await axios.get(url, { params: req.query, timeout: 15000 });
        res.json(response.data);
    } catch (error) {
        res.status(504).json({ error: 'Servidor SOFSE inestable' });
    }
});

app.listen(PORT, () => {
    console.log(`Servidor de trenes corriendo en http://localhost:${PORT}`);
});