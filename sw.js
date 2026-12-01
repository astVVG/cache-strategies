const CACHE_NAME = 'app-cache-v6'
const CACHE_STATIC = 'app-static-v2'
const CACHE_DYNAMIC = 'app-dynamic-v1'

const APP_SHELL = [
    '/',
    '/index.html',
    '/style.css',
    '/app.js',
    '/pages/caches.html',
    '/pages/posts.html',
    '/pages/comments.html',
    '/bootstrap/bootstrap.min.css',
    '/bootstrap/bootstrap.min.js'
]

self.addEventListener('install', (event) => {
    console.log('Instalando servicio de trabajo :)');
    event.waitUntil(
        caches.open(CACHE_STATIC)
            .then((cache) => cache.addAll(APP_SHELL))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    console.log('Activando servicio de trabajo');
    const cachesValidos = [CACHE_STATIC, CACHE_DYNAMIC];

    event.waitUntil(
        caches.keys()
            .then((keys) =>
                Promise.all(
                    keys
                        .filter((key) => !cachesValidos.includes(key))
                        .map((key) => caches.delete(key))
                )
            )
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const url = event.request.url;

    if (url.includes('jsonplaceholder.typicode.com')) {
        event.respondWith(networkFirst(event.request));
        return;
    }

    event.respondWith(cacheFirst(event.request));
});

function cacheFirst(request) {
    return caches.match(request)
        .then((cached) => {
            if (cached) {
                return cached;
            }
            return fetch(request).then((networkResponse) => {
                return caches.open(CACHE_STATIC)
                    .then((cacheStatic) => {
                        cacheStatic.put(request, networkResponse.clone());
                        return networkResponse;
                    });
            });
        });
}

function networkFirst(request) {
    return fetch(request)
        .then((response) => {
            return caches.open(CACHE_DYNAMIC)
                .then((cacheDynamic) => {
                    cacheDynamic.put(request, response.clone());
                    return response;
                })
        })
        .catch(() => {
            return caches.match(request)
                .then((response) => {
                    if (response) {
                        return response;
                    }
                    return new Response(JSON.stringify({ error: 'No hay red ni cache disponible' }),
                        { headers: { 'content-type': 'application/json' } }
                    );
                })
        })
}


/* 
self.addEventListener('install', (event) => {
    console.log('Instalando servicio de trabajo :)');
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) =>
            cache.addAll(APP_SHELL)
        ).then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    console.log('Activando servicio de trabajo');
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(
                keys
                    .filter((key) => key !== CACHE_NAME)
                    .map((key) => caches.delete(key))
            )
        ).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    console.log('El SW ha interceptado la petición', event.request);
    event.respondWith(caches.match(event.request).then((response) => {
        return response || fetch(event.request);
    }));
})

function cacheFirst(request) {
    return caches.match(request)
        .then((response) => {
            if (response) {
                return response;
            }
            return fetch(request)
                .then((networkResponse) => {
                    return caches.open(CACHE_STATIC)
                        .then((cacheStatic) => {
                            cacheStatic.put(request, networkResponse.clone());
                            return networkResponse;
                        });
                });
        });
}

function networkFirst(request) {
    return fetch(request)
        .then((response) => {
            return caches.open(CACHE_DYNAMIC)
                .then((cacheDynamic) => {
                    cacheDynamic.put(request, response.clone());
                    return response;
                })
        })
        .catch(() => {
            return caches.match(request)
                .then((response) => {
                    if (response) {
                        return response;
                    }
                    return new Response(JSON.stringify({ error: 'No hay red ni cache disponible' }),
                        { headers: { 'content-type': 'application/json' } }
                    );
                })
        })
}
 */