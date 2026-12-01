/*
 * ORDEN DE EJECUCIÓN
 * 1. Registro del Service Worker (/sw.js)
 * 2. activarAlmacenamientoPersistente()
 * 3. DOMContentLoaded -> init()
 * 4. init() -> getPosts() o showPostDetail() + getCommentsPerId()
 * 5. fetchJson() -> tarjetas o mensaje de contingencia
 * 6. clic en #btn-actualizar -> getPosts()
 */

if ('serviceWorker' in navigator) {
    console.log('Service Worker soportado');
    navigator.serviceWorker.register('/sw.js');
} else {
    console.log('Service worker no soportado');
}

// Solicitar protección contra purga automática del SO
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

const API = 'https://jsonplaceholder.typicode.com';

function fetchJson(url) {
    return fetch(url)
        .then(response => response.json())
        .catch(error => {
            console.error(error);
            return null;
        });
}

function mostrarMensajeContingencia(container, mensaje) {
    container.replaceChildren();
    const texto = document.createElement('p');
    texto.textContent = mensaje;
    container.appendChild(texto);
}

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
