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
  fileName.textContent = mediaFile.files[0] ? mediaFile.files[0].name : '';
});

function makePostCard(post) {
  const card = document.createElement('article');
  card.className = 'post-card';

  const header = document.createElement('header');
  header.className = 'post-header';

  const authorDetails = document.createElement('div');
  const author = document.createElement('h3');
  author.className = 'post-author';
  author.textContent = 'Jonas';
  const date = document.createElement('time');
  date.className = 'post-date';
  date.dateTime = post.createdAt;
  const parsedDate = new Date(post.createdAt);
  date.textContent = Number.isNaN(parsedDate.getTime())
    ? ''
    : parsedDate.toLocaleString();
  authorDetails.append(author, date);

  const deleteButton = document.createElement('button');
  deleteButton.className = 'delete-button';
  deleteButton.type = 'button';
  deleteButton.textContent = 'Delete';
  deleteButton.setAttribute('aria-label', 'Delete this post');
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
      media.alt = 'Photo shared by Jonas';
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
      throw new Error('Could not load posts from the PC database.');
    }
    const posts = await response.json();
    if (!posts.length) {
      const emptyState = document.createElement('p');
      emptyState.className = 'empty-state';
      emptyState.textContent = 'No posts yet. Share your first update above.';
      feed.append(emptyState);
      return;
    }
    posts.forEach((post) => feed.append(makePostCard(post)));
  } catch (error) {
    const message = document.createElement('p');
    message.className = 'empty-state';
    message.textContent = connectionError.hidden
      ? error.message
      : 'Posts are unavailable until the PC database is reachable.';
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
    const result = response.status === 204 ? null : await response.json();
    if (!response.ok) {
      throw new Error(result && result.error ? result.error : 'Could not create the post.');
    }
    postForm.reset();
    fileName.textContent = '';
    await loadPosts();
  } catch (error) {
    formMessage.textContent = connectionError.hidden
      ? error.message
      : 'Your post could not be sent while the PC database is offline.';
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
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      throw new Error(result.error || 'Could not delete the post.');
    }
    await loadPosts();
  } catch (error) {
    formMessage.textContent = connectionError.hidden
      ? error.message
      : 'The post could not be deleted while the PC database is offline.';
    button.disabled = false;
  }
}

loadPosts();
