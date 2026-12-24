// For local fallback, switch to "http://100.86.226.31:3000".
const API_BASE = "https://http-make-jonas-butterfly.tailc90a4d.ts.net";

const postForm = document.querySelector('#post-form');
const postText = document.querySelector('#post-text');
const mediaFile = document.querySelector('#media-file');
const fileName = document.querySelector('#file-name');
const formMessage = document.querySelector('#form-message');
const submitButton = document.querySelector('#submit-button');
const feed = document.querySelector('#feed');
const connectionError = document.querySelector('#connection-error');
const mediaPreview = document.querySelector('#media-preview');
const previewImage = document.querySelector('#preview-image');
const previewVideo = document.querySelector('#preview-video');
const removeMediaButton = document.querySelector('#remove-media');
let previewUrl = null;

function showConnectionError() {
  connectionError.hidden = false;
}

function clearConnectionError() {
  connectionError.hidden = true;
}

async function apiFetch(path, options) {
  try {
    const response = await fetch(`${API_BASE}${path}`, options);
    clearConnectionError();
    return response;
  } catch (error) {
    showConnectionError();
    throw error;
  }
}

mediaFile.addEventListener('change', () => {
  const file = mediaFile.files[0];
  clearMediaPreview();
  if (!file) return;

  fileName.textContent = file.name;
  previewUrl = URL.createObjectURL(file);
  if (file.type.startsWith('video/')) {
    previewVideo.src = previewUrl;
    previewVideo.hidden = false;
  } else if (file.type.startsWith('image/')) {
    previewImage.src = previewUrl;
    previewImage.hidden = false;
  }
  mediaPreview.hidden = false;
});

function clearMediaPreview() {
  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
    previewUrl = null;
  }
  previewImage.removeAttribute('src');
  previewVideo.removeAttribute('src');
  previewVideo.load();
  previewImage.hidden = true;
  previewVideo.hidden = true;
  mediaPreview.hidden = true;
}

removeMediaButton.addEventListener('click', () => {
  mediaFile.value = '';
  fileName.textContent = '';
  clearMediaPreview();
  mediaFile.focus();
});

function makePostCard(post) {
  const card = document.createElement('article');
  card.className = 'post-card';

  const header = document.createElement('header');
  header.className = 'post-header';

  const authorDetails = document.createElement('div');
  const author = document.createElement('h3');
  author.className = 'post-author';
  author.textContent = 'Du';
  const date = document.createElement('time');
  date.className = 'post-date';
  date.dateTime = post.createdAt;
  const parsedDate = new Date(post.createdAt);
  date.textContent = Number.isNaN(parsedDate.getTime())
    ? ''
    : parsedDate.toLocaleString('de-DE');
  authorDetails.append(author, date);

  const deleteButton = document.createElement('button');
  deleteButton.className = 'delete-button';
  deleteButton.type = 'button';
  deleteButton.textContent = 'Löschen';
  deleteButton.setAttribute('aria-label', 'Diesen Beitrag löschen');
  deleteButton.addEventListener('click', () => deletePost(post.id, deleteButton));
  header.append(authorDetails, deleteButton);
  card.append(header);

  if (post.text) {
    const text = document.createElement('p');
    text.className = 'post-text';
    text.textContent = post.text;
    card.append(text);
  }

  if (post.mediaUrl) {
    const isVideo = typeof post.mediaType === 'string'
      && post.mediaType.startsWith('video/');
    const media = document.createElement(isVideo ? 'video' : 'img');
    media.className = 'post-media';
    media.src = `${API_BASE}${post.mediaUrl}`;
    if (isVideo) {
      media.controls = true;
      media.preload = 'metadata';
    } else {
      media.alt = 'Geteiltes Foto';
      media.loading = 'lazy';
    }
    card.append(media);
  }

  return card;
}

async function loadPosts() {
  feed.replaceChildren();
  try {
    const response = await apiFetch('/api/posts');
    if (!response.ok) {
      throw new Error('Beiträge konnten nicht geladen werden.');
    }
    const posts = await response.json();
    if (!posts.length) {
      const emptyState = document.createElement('p');
      emptyState.className = 'empty-state';
      emptyState.textContent = 'Hier ist noch nichts zu sehen. Teile deinen ersten Beitrag.';
      feed.append(emptyState);
      return;
    }
    posts.forEach((post) => feed.append(makePostCard(post)));
  } catch {
    const message = document.createElement('p');
    message.className = 'empty-state';
    message.textContent = connectionError.hidden
      ? 'Beiträge konnten nicht geladen werden. Bitte versuche es erneut.'
      : 'Beiträge sind erst wieder verfügbar, wenn die Verbindung steht.';
    feed.append(message);
  }
}

postForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  formMessage.textContent = '';
  submitButton.disabled = true;

  try {
    const response = await apiFetch('/api/posts', {
      method: 'POST',
      body: new FormData(postForm)
    });
    if (!response.ok) {
      throw new Error('Der Beitrag konnte nicht veröffentlicht werden.');
    }
    postForm.reset();
    fileName.textContent = '';
    clearMediaPreview();
    formMessage.textContent = 'Dein Beitrag wurde veröffentlicht.';
    await loadPosts();
  } catch {
    formMessage.textContent = connectionError.hidden
      ? 'Der Beitrag konnte nicht veröffentlicht werden. Bitte versuche es erneut.'
      : 'Der Beitrag konnte wegen der fehlenden Verbindung nicht gesendet werden.';
  } finally {
    submitButton.disabled = false;
  }
});

async function deletePost(id, button) {
  button.disabled = true;
  formMessage.textContent = '';
  try {
    const response = await apiFetch(`/api/posts/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
    if (!response.ok) throw new Error('Der Beitrag konnte nicht gelöscht werden.');
    await loadPosts();
  } catch {
    formMessage.textContent = connectionError.hidden
      ? 'Der Beitrag konnte nicht gelöscht werden. Bitte versuche es erneut.'
      : 'Der Beitrag konnte wegen der fehlenden Verbindung nicht gelöscht werden.';
    button.disabled = false;
  }
}

loadPosts();
