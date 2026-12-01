/*
 * ORDEN DE EJECUCIÓN
 * 1. install   -> precarga APP_SHELL en static-v2
 * 2. activate  -> purga las cachés que no están en la lista blanca
 * 3. fetch     -> por cada petición elige la estrategia:
 *    - mismo origen    -> cacheFirstEvolucionado
 *                         (esRespuestaFresca, crearRespuestaConTimestamp)
 *    - jsonplaceholder -> networkFirstEvolucionado
 *                         (crearRespuestaConTimestamp, limpiarCacheLimitado, esRespuestaFresca)
 */

// Definición de contenedores versionados y límites
/** Nombre de la caja donde se guardan los archivos de la app. Al subir la versión (v2 a v3) la anterior se borra sola. */
const CACHE_STATIC_NAME = 'static-v2';
/** Nombre de la caja donde se guardan las respuestas de la API. */
const CACHE_DYNAMIC_NAME = 'dynamic-v2';
/** Máximo de copias que se guardan de la API. */
const DYNAMIC_LIMIT = 5; // Límite máximo de elementos en caché dinámica
/** Segundos que una copia se considera buena antes de caducar. */
const TTL_MAX_SECONDS = 30; // Tiempo de vida máximo de 30 segundos para pruebas

/** Archivos básicos que se guardan al instalar para que la app abra sin conexión. */
const APP_SHELL = [
    '/',
    '/index.html',
    '/styles.css',
    '/app.js',
    '/pages/caches.html',
    '/pages/posts.html',
    '/pages/comments.html',
    '/bootstrap/bootstrap.min.css',
    '/bootstrap/bootstrap.min.js'
]

/**
 * Instalación: guarda los archivos básicos de la app y activa este Service Worker sin esperar.
 * 1. Abre la caja static-v2.
 * 2. Guarda todos los archivos de APP_SHELL.
 * 3. Pide activarse ya, sin esperar a que se cierren las pestañas.
 */
self.addEventListener('install', (event) => {
    console.log('Instalando servicio de trabajo :)');
    event.waitUntil(
        caches.open(CACHE_STATIC_NAME)
            .then((cache) => cache.addAll(APP_SHELL))
            .then(() => self.skipWaiting())
    );
});

/**
 * Activación: borra las cajas de versiones anteriores y toma el control de las pestañas abiertas.
 * 1. Define la lista de cajas permitidas.
 * 2. Pide los nombres de todas las cajas.
 * 3. Borra las que no están en la lista.
 * 4. Toma el control de las páginas ya abiertas.
 */
self.addEventListener('activate', (event) => {
    const listaBlanca = [CACHE_STATIC_NAME, CACHE_DYNAMIC_NAME];

    event.waitUntil(
        caches.keys()
            .then((nombresCaches) => {
                return Promise.all(
                    nombresCaches.map((nombreCache) => {
                        if (!listaBlanca.includes(nombreCache)) {
                            console.log('[SW] Purgando contenedor obsoleto:', nombreCache);
                            return caches.delete(nombreCache);
                        }
                    })
                );
            })
            .then(() => self.clients.claim())
    );
});

/**
 * Mantiene la caja dentro del límite: borra la copia más antigua hasta que no sobren (FIFO).
 * 1. Abre la caja y lista sus copias, de la más vieja a la más nueva.
 * 2. Si hay más que el máximo, borra la primera.
 * 3. Se vuelve a llamar para revisar otra vez.
 */
function limpiarCacheLimitado(nombreCache, maxElementos){
    return caches.open(nombreCache)
        .then((cache) => {
            return cache.keys()
                .then((keys) => {
                    if (keys.length > maxElementos) {
                        return cache.delete(keys[0])
                            .then(() => limpiarCacheLimitado(nombreCache, maxElementos));
                    }
                });
        });
}

/**
 * Copia una respuesta y le agrega la etiqueta x-sw-timestamp con la hora actual.
 * 1. Copia las cabeceras de la respuesta original.
 * 2. Añade x-sw-timestamp con la hora en milisegundos.
 * 3. Lee el contenido y crea una respuesta nueva con las cabeceras actualizadas.
 */
function crearRespuestaConTimestamp(respuestaOriginal){
    // 1. Copiar las cabeceras originales de la respuesta
    const nuevasCabeceras = new Headers(respuestaOriginal.headers);

    // 2. Inyectar nuestra cabecera personalizada con la fecha/hora actual
    nuevasCabeceras.append('x-sw-timestamp', Date.now().toString());

    // 3. Leer el cuerpo de la respuesta como Blob y reconstruir el objeto Response
    return respuestaOriginal.blob()
        .then((cuerpoBlob) => {
            return new Response(cuerpoBlob, {
                status: respuestaOriginal.status,
                statusText: respuestaOriginal.statusText,
                headers: nuevasCabeceras
            });
        });
}

/**
 * Dice si una copia guardada sigue siendo válida (true) o ya caducó (false).
 * 1. Si no hay copia o no tiene la etiqueta de hora, devuelve false.
 * 2. Calcula cuántos segundos pasaron desde que se guardó.
 * 3. Devuelve true si pasaron menos segundos que el máximo.
 */
function esRespuestaFresca(respuesta, maxSegundos){
    if (!respuesta) return false;

    // Extraer nuestra cabecera personalizada
    const timestampGuardado = respuesta.headers.get('x-sw-timestamp');
    if (!timestampGuardado) return false; // Si no tiene el timestamp inyectado, se considera obsoleta

    const fechaGuardada = parseInt(timestampGuardado, 10);
    const fechaActual = Date.now();
    const diferenciaSegundos = (fechaActual - fechaGuardada) / 1000;

    console.log(`[SW] Edad del recurso inyectado: ${diferenciaSegundos.toFixed(1)}s (Máximo permitido: ${maxSegundos}s)`);

    return diferenciaSegundos < maxSegundos;
}

/**
 * Estrategia "primero la copia", para los archivos de la app.
 * 1. Busca una copia; si existe y está fresca, la entrega.
 * 2. Si no, la pide a internet.
 * 3. Le pone la etiqueta de hora y la guarda en static-v2.
 * 4. Entrega la respuesta a la página.
 */
function cacheFirstEvolucionado(request){
    return caches.match(request)
        .then((respuestaCache) => {
            // 1. Evaluar si existe en caché y si aún está fresca según el TTL inyectado
            if (respuestaCache && esRespuestaFresca(respuestaCache, TTL_MAX_SECONDS)) {
                return respuestaCache;
            }

            console.log('[SW] Recurso no disponible o expirado. Solicitando a la red:', request.url);

            // 2. Si falló la caché o expiró, salir a la red
            return fetch(request)
                .then((respuestaRed) => {
                    // Inyectar timestamp antes de almacenar en la Cache API
                    return crearRespuestaConTimestamp(respuestaRed)
                        .then((respuestaConTimestamp) => {
                            return caches.open(CACHE_STATIC_NAME)
                                .then((cache) => {
                                    cache.put(request, respuestaConTimestamp.clone());
                                    return respuestaConTimestamp;
                                });
                        });
                });
        });
}

/**
 * Estrategia "primero internet", para la API.
 * 1. Pide a internet; si responde 200, le pone la hora, la guarda en dynamic-v2 y recorta a 5 copias.
 * 2. Si no hay red, busca la copia guardada.
 * 3. Si la copia sigue fresca, la entrega.
 * 4. Si no, responde un JSON de aviso con error: true.
 */
function networkFirstEvolucionado(request){
    return fetch(request)
        .then((respuestaRed) => {
            if (respuestaRed.status === 200) {
                // Transformar la respuesta inyectando el timestamp
                return crearRespuestaConTimestamp(respuestaRed)
                    .then((respuestaConTimestamp) => {
                        return caches.open(CACHE_DYNAMIC_NAME)
                            .then((cache) => {
                                cache.put(request, respuestaConTimestamp.clone());
                                // Aplicar restricción de tamaño en la caché dinámica
                                limpiarCacheLimitado(CACHE_DYNAMIC_NAME, DYNAMIC_LIMIT);
                                return respuestaConTimestamp;
                            });
                    });
            }
            return respuestaRed;
        })
        .catch(() => {
            console.warn('[SW] Falla de red. Verificando respaldo en caché con TTL inyectado...');

            return caches.match(request)
                .then((respuestaCache) => {
                    // Validar existencia Y frescura del timestamp inyectado
                    if (respuestaCache && esRespuestaFresca(respuestaCache, TTL_MAX_SECONDS)) {
                        return respuestaCache;
                    }

                    // Fallback si no hay red y los datos cacheados expiraron
                    return new Response(
                        JSON.stringify({
                            error: true,
                            mensaje: "La conexión falló y los datos locales han expirado o no existen."
                        }),
                        { headers: { 'Content-Type': 'application/json' } }
                    );
                });
        });
}

/**
 * Petición de la página: elige qué estrategia usar según la dirección.
 * 1. Si es un archivo de la propia app, usa cacheFirstEvolucionado.
 * 2. Si es la API (jsonplaceholder), usa networkFirstEvolucionado.
 * 3. Cualquier otra petición se deja al navegador.
 */
self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);

    // Rutas estáticas locales
    if (url.origin === location.origin && !url.pathname.includes('/api/')) {
        event.respondWith(cacheFirstEvolucionado(event.request));
        return;
    }

    // Rutas a APIs dinámicas
    if (url.hostname.includes('jsonplaceholder.typicode.com')) {
        event.respondWith(networkFirstEvolucionado(event.request));
        return;
    }
});