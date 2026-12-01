/*
 * ORDEN DE EJECUCIÓN
 * 1. Registro del Service Worker (/sw.js)
 * 2. activarAlmacenamientoPersistente()
 * 3. DOMContentLoaded -> init()
 * 4. init() -> getPosts() o showPostDetail() + getCommentsPerId()
 * 5. fetchJson() -> tarjetas o mensaje de contingencia
 * 6. clic en #btn-actualizar -> getPosts()
 */

/**
 * Registra el Service Worker si el navegador lo soporta.
 * 1. Comprueba si el navegador soporta Service Workers.
 * 2. Si lo soporta, registra /sw.js.
 * 3. Si no, solo avisa en consola y la app funciona sin caché.
 */
if ('serviceWorker' in navigator) {
    console.log('Service Worker soportado');
    navigator.serviceWorker.register('/sw.js');
} else {
    console.log('Service worker no soportado');
}

/**
 * Pide al navegador que no borre las copias guardadas si el disco se llena.
 * 1. Revisa que el navegador ofrezca esta función.
 * 2. Pregunta si el almacenamiento ya está protegido.
 * 3. Si no lo está, solicita la protección y muestra si la concedió.
 * 4. Si algo falla, muestra el error en consola.
 * Se llama una sola vez, justo debajo de la función.
 */
function activarAlmacenamientoPersistente() {
    if (navigator.storage && navigator.storage.persist) {
        navigator.storage.persisted()
            .then((esPersistente) => {
                if (esPersistente) {
                    console.log('Almacenamiento protegido contra purga automática.');
                    return;
                }
                return navigator.storage.persist()
                    .then((concedido) => {
                        console.log(`¿Almacenamiento persistente concedido?: ${concedido}`);
                    });
            })
            .catch((error) => {
                console.error('No se pudo consultar el almacenamiento persistente:', error);
            });
    }
}

activarAlmacenamientoPersistente();

/** Dirección base de la API. */
const API = 'https://jsonplaceholder.typicode.com';

/**
 * Pide una dirección y devuelve los datos ya convertidos. Si algo falla devuelve null.
 * 1. Hace la petición (pasa por el Service Worker).
 * 2. Convierte la respuesta a datos de JavaScript.
 * 3. Si hay error, lo muestra en consola y devuelve null.
 */
function fetchJson(url) {
    return fetch(url)
        .then(response => response.json())
        .catch(error => {
            console.error(error);
            return null;
        });
}

/**
 * Muestra un aviso en pantalla cuando no hay red y los datos guardados caducaron.
 * 1. Vacía el contenedor.
 * 2. Crea un párrafo con el mensaje como texto simple.
 * 3. Lo coloca dentro del contenedor.
 */
function mostrarMensajeContingencia(container, mensaje) {
    container.replaceChildren();
    const texto = document.createElement('p');
    texto.textContent = mensaje;
    container.appendChild(texto);
}

/**
 * Pide las publicaciones y pinta una tarjeta por cada una, con su botón "Comentarios".
 * 1. Busca el contenedor; si la página no lo tiene, no hace nada.
 * 2. Pide la lista de posts a la API.
 * 3. Si llega el aviso de contingencia, lo muestra y termina.
 * 4. Vacía el contenedor y crea una tarjeta por cada post.
 * 5. El botón guarda el post en sessionStorage y abre comments.html?id=...
 */
function getPosts() {
    const container = document.getElementById('posts-container');
    if (!container) return;

    fetchJson(`${API}/posts`).then(posts => {
        if (!posts) return;

        if (posts.error === true) {
            mostrarMensajeContingencia(container, posts.mensaje);
            return;
        }

        container.replaceChildren();

        posts.forEach(post => {
            const col = document.createElement('div');
            col.className = 'col-12 col-md-6 col-lg-4';

            const card = document.createElement('div');
            card.className = 'card h-100 shadow-sm';

            const cardBody = document.createElement('div');
            cardBody.className = 'card-body d-flex flex-column';

            const title = document.createElement('h5');
            title.className = 'card-title text-capitalize';
            title.textContent = post.title;

            const body = document.createElement('p');
            body.className = 'card-text flex-grow-1';
            body.textContent = post.body;

            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'btn btn-primary mt-3 ms-auto';
            button.textContent = 'Comentarios';
            button.addEventListener('click', () => {
                console.log(`Post ID: ${post.id}`, post);
                sessionStorage.setItem('currentPost', JSON.stringify(post));
                window.location.href = `comments.html?id=${post.id}`;
            });

            cardBody.appendChild(title);
            cardBody.appendChild(body);
            cardBody.appendChild(button);
            card.appendChild(cardBody);
            col.appendChild(card);
            container.appendChild(col);
        });
    });
}

/**
 * Muestra el título y el texto de un post en la página de comentarios.
 * 1. Busca el post que se guardó al hacer clic en la tarjeta.
 * 2. Si es el mismo post, lo usa sin pedir nada a internet.
 * 3. Si no, lo pide a la API y lo muestra.
 */
function showPostDetail(id) {
    const titleEl = document.getElementById('post-title');
    const bodyEl = document.getElementById('post-body');
    const stored = JSON.parse(sessionStorage.getItem('currentPost') || 'null');

    if (stored && String(stored.id) === String(id)) {
        titleEl.textContent = stored.title;
        bodyEl.textContent = stored.body;
        return;
    }

    fetchJson(`${API}/posts/${id}`).then(post => {
        if (!post) return;
        titleEl.textContent = post.title;
        bodyEl.textContent = post.body;
    });
}

/**
 * Pide los comentarios de un post y pinta una tarjeta por cada uno.
 * 1. Busca el contenedor; si la página no lo tiene, no hace nada.
 * 2. Pide los comentarios a la API.
 * 3. Si llega el aviso de contingencia, lo muestra y termina.
 * 4. Vacía el contenedor y crea una tarjeta con nombre, correo y texto.
 */
function getCommentsPerId(id) {
    const container = document.getElementById('comments-container');
    if (!container) return;

    fetchJson(`${API}/posts/${id}/comments`).then(comments => {
        if (!comments) return;

        if (comments.error === true) {
            mostrarMensajeContingencia(container, comments.mensaje);
            return;
        }

        container.replaceChildren();

        comments.forEach(comment => {
            const col = document.createElement('div');
            col.className = 'col-12 col-md-6';

            const card = document.createElement('div');
            card.className = 'card h-100 shadow-sm';

            const cardBody = document.createElement('div');
            cardBody.className = 'card-body';

            const name = document.createElement('h5');
            name.className = 'card-title text-capitalize';
            name.textContent = comment.name;

            const email = document.createElement('h6');
            email.className = 'card-subtitle mb-2 text-muted';
            email.textContent = comment.email;

            const body = document.createElement('p');
            body.className = 'card-text';
            body.textContent = comment.body;

            cardBody.appendChild(name);
            cardBody.appendChild(email);
            cardBody.appendChild(body);
            card.appendChild(cardBody);
            col.appendChild(card);
            container.appendChild(col);
        });
    });
}

/**
 * Decide qué mostrar según la página en la que estamos. Se ejecuta cuando el HTML terminó de cargar.
 * 1. Si es la lista de posts: pide los posts y conecta el botón "Actualizar", si existe.
 * 2. Si es la de comentarios: lee el id de la dirección.
 * 3. Muestra el post y sus comentarios.
 */
function init() {
    if (document.getElementById('posts-container')) {
        getPosts();

        const botonActualizar = document.getElementById('btn-actualizar');
        if (botonActualizar) {
            botonActualizar.addEventListener('click', getPosts);
        }
        return;
    }

    if (!document.getElementById('comments-container')) return;

    const postId = new URLSearchParams(location.search).get('id');
    if (!postId) return;

    showPostDetail(postId);
    getCommentsPerId(postId);
}

document.addEventListener('DOMContentLoaded', init);
