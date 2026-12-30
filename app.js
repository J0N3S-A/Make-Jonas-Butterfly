// For local fallback, switch to "http://100.86.226.31:3000".
const API_BASE = "https://jonas-butterfly.tailc90a4d.ts.net";

const postForm = document.querySelector('#post-form');
const postTitle = document.querySelector('#post-title');
const postText = document.querySelector('#post-text');
const composerTitle = document.querySelector('#composer-title');
const mediaFile = document.querySelector('#media-file');
const fileName = document.querySelector('#file-name');
const formMessage = document.querySelector('#form-message');
const submitButton = document.querySelector('#submit-button');
const feed = document.querySelector('#feed');
const connectionError = document.querySelector('#connection-error');
const mediaPreview = document.querySelector('#media-preview');
const mediaList = document.querySelector('#media-list');
const mediaCount = document.querySelector('#media-count');
const removeMediaButton = document.querySelector('#remove-media');
const orderMediaButton = document.querySelector('#order-media');
const orderDialog = document.querySelector('#order-dialog');
const orderList = document.querySelector('#order-list');
const orderError = document.querySelector('#order-error');
const orderCancelButton = document.querySelector('#order-cancel');
const orderApplyButton = document.querySelector('#order-apply');
const recordButton = document.querySelector('#record-button');
const stopRecordingButton = document.querySelector('#stop-recording');
const recordingStatus = document.querySelector('#recording-status');
const cancelEditButton = document.querySelector('#cancel-edit');
const confirmationDialog = document.querySelector('#confirmation-dialog');
const confirmationMessage = document.querySelector('#confirmation-message');
const confirmActionButton = document.querySelector('#confirm-action');
const photoViewer = document.querySelector('#photo-viewer');
const viewerContent = photoViewer.querySelector('.viewer-content');
const viewerCounter = photoViewer.querySelector('.viewer-counter');
const viewerPrevious = photoViewer.querySelector('.viewer-previous');
const viewerNext = photoViewer.querySelector('.viewer-next');
const viewerClose = photoViewer.querySelector('.viewer-close');
const themeToggle = document.querySelector('#theme-toggle');
const themeToggleLabel = document.querySelector('#theme-toggle-label');
const themeColor = document.querySelector('meta[name="theme-color"]');
const POST_CONTENT_PREFIX = '[[mjb-post-v1]]';
let selectedMedia = [];
let nextMediaId = 0;
let activeRecorder = null;
let editingPostId = null;
let existingAttachments = [];
let removedAttachments = [];
let visualOrder = [];
let viewerMedia = [];
let viewerIndex = 0;

function setTheme(theme, savePreference = false) {
  const isDark = theme === 'dark';
  document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
  themeToggle.setAttribute('aria-pressed', String(isDark));
  themeToggle.setAttribute(
    'aria-label',
    `Zu ${isDark ? 'hellem' : 'dunklem'} Design wechseln`
  );
  themeToggleLabel.textContent = isDark ? 'Hell' : 'Dunkel';
  themeToggle.querySelector('.theme-toggle-icon').textContent = isDark ? '☀' : '☾';
  themeColor.content = isDark ? '#171513' : '#f5f1ed';

  if (savePreference) {
    localStorage.setItem('mjb-theme', theme);
  }
}

setTheme(localStorage.getItem('mjb-theme') === 'dark' ? 'dark' : 'light');
themeToggle.addEventListener('click', () => {
  const nextTheme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  setTheme(nextTheme, true);
});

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

function askConfirmation(message, actionLabel) {
  confirmationMessage.textContent = message;
  confirmActionButton.textContent = actionLabel;
  confirmationDialog.returnValue = '';
  return new Promise((resolve) => {
    confirmationDialog.addEventListener('close', () => {
      resolve(confirmationDialog.returnValue === 'confirm');
    }, { once: true });
    confirmationDialog.showModal();
  });
}

async function responseErrorMessage(response, fallback) {
  if ((response.headers.get('content-type') || '').includes('application/json')) {
    try {
      const body = await response.json();
      const detail = typeof body.error === 'string'
        ? body.error
        : typeof body.message === 'string'
          ? body.message
          : '';
      if (detail) return `${fallback} ${detail.slice(0, 300)}`;
    } catch {
      // Fall back to the HTTP status if the server's error body is invalid.
    }
  }

  if (response.status === 413) {
    return `${fallback} Die Upload-Grenze wurde überschritten (HTTP 413).`;
  }
  return `${fallback} (HTTP ${response.status}).`;
}

mediaFile.addEventListener('change', () => {
  Array.from(mediaFile.files).forEach((file) => addMedia(file, file.name));
  mediaFile.value = '';
});

function addMedia(file, name) {
  if (!['image/', 'video/', 'audio/'].some((type) => file.type.startsWith(type))) {
    formMessage.textContent = 'Diese Datei kann nicht als Foto, Video oder Audio hinzugefügt werden.';
    return;
  }

  selectedMedia.push({
    id: nextMediaId++,
    file,
    name,
    type: file.type,
    url: URL.createObjectURL(file)
  });
  formMessage.textContent = '';
  renderMediaPreview();
}

function isVisualMedia(item) {
  return item.type.startsWith('image/') || item.type.startsWith('video/');
}

function getComposerItems() {
  const items = [
    ...existingAttachments.map((attachment) => ({
      key: `existing-${attachment.key}`,
      isExisting: true,
      attachment,
      name: attachment.name,
      type: attachment.mediaType || '',
      url: `${API_BASE}${attachment.url}`
    })),
    ...selectedMedia.map((item) => ({
      key: `new-${item.id}`,
      isExisting: false,
      id: item.id,
      name: item.name,
      type: item.type,
      url: item.url
    }))
  ];
  const visualItems = items.filter(isVisualMedia);
  const visualKeys = new Set(visualItems.map((item) => item.key));
  visualOrder = [
    ...new Set(visualOrder.filter((key) => visualKeys.has(key))),
    ...visualItems.map((item) => item.key).filter((key) => !visualOrder.includes(key))
  ];
  const itemsByKey = new Map(visualItems.map((item) => [item.key, item]));
  const orderedVisualItems = visualOrder.map((key) => itemsByKey.get(key));
  let visualIndex = 0;

  return items.map((item) => (
    isVisualMedia(item) ? orderedVisualItems[visualIndex++] : item
  ));
}

function renderMediaPreview() {
  mediaList.replaceChildren();
  const items = getComposerItems();
  mediaPreview.hidden = items.length === 0;
  orderMediaButton.disabled = !items.some(isVisualMedia);
  mediaCount.textContent = items.length
    ? `- ${items.length} ${items.length === 1 ? 'Medium' : 'Medien'}`
    : '';
  fileName.textContent = items.length
    ? editingPostId
      ? `${items.length} ${items.length === 1 ? 'Medium' : 'Medien'} im Beitrag`
      : `${items.length} ${items.length === 1 ? 'Datei' : 'Dateien'} ausgewählt`
    : '';

  items.forEach((item) => {
    const listItem = document.createElement('li');
    listItem.className = 'media-preview-item';

    const heading = document.createElement('div');
    heading.className = 'media-preview-heading';
    const name = document.createElement('strong');
    name.className = 'media-name';
    name.textContent = item.name;

    const removeButton = document.createElement('button');
    removeButton.className = 'remove-item-button';
    removeButton.type = 'button';
    removeButton.textContent = 'Entfernen';
    removeButton.setAttribute('aria-label', `${item.name} entfernen`);
    removeButton.addEventListener('click', async () => {
      if (await askConfirmation('Möchtest du diese Datei wirklich entfernen?', 'Datei entfernen')) {
        if (item.isExisting) {
          existingAttachments = existingAttachments.filter(
            (attachment) => attachment.key !== item.attachment.key
          );
          removedAttachments.push(item.attachment.url);
          renderMediaPreview();
        } else {
          removeMedia(item.id);
        }
      }
    });
    heading.append(name, removeButton);
    listItem.append(heading);

    const media = document.createElement(
      item.type.startsWith('image/')
        ? 'img'
        : item.type.startsWith('video/')
          ? 'video'
          : 'audio'
    );
    media.className = 'preview-media';
    media.src = item.url;
    if (media.tagName === 'IMG') {
      media.alt = `Vorschau: ${item.name}`;
    } else {
      media.controls = true;
      media.preload = 'metadata';
      if (media.tagName === 'VIDEO') media.playsInline = true;
    }
    listItem.append(media);
    mediaList.append(listItem);
  });
}

orderMediaButton.addEventListener('click', () => {
  const visualItems = getComposerItems().filter(isVisualMedia);
  orderError.hidden = true;
  orderError.textContent = '';
  orderList.replaceChildren();
  visualItems.forEach((item, index) => {
    const listItem = document.createElement('li');
    listItem.className = 'order-item';

    if (item.type.startsWith('image/')) {
      const thumbnail = document.createElement('img');
      thumbnail.className = 'order-thumbnail';
      thumbnail.src = item.url;
      thumbnail.alt = '';
      listItem.append(thumbnail);
    } else {
      const videoLabel = document.createElement('span');
      videoLabel.className = 'order-thumbnail order-video';
      videoLabel.textContent = 'Video';
      listItem.append(videoLabel);
    }

    const name = document.createElement('span');
    name.className = 'order-name';
    name.textContent = item.name;
    const label = document.createElement('label');
    label.htmlFor = `order-position-${index}`;
    label.textContent = 'Nr.';
    const position = document.createElement('input');
    position.id = `order-position-${index}`;
    position.className = 'order-position';
    position.type = 'number';
    position.min = '1';
    position.max = String(visualItems.length);
    position.step = '1';
    position.required = true;
    position.value = String(index + 1);
    position.dataset.mediaKey = item.key;
    position.setAttribute('aria-label', `Position für ${item.name}`);
    listItem.append(name, label, position);
    orderList.append(listItem);
  });
  orderDialog.showModal();
});

orderCancelButton.addEventListener('click', () => orderDialog.close());
orderApplyButton.addEventListener('click', () => {
  const positions = Array.from(orderList.querySelectorAll('.order-position'));
  const invalidPosition = positions.find((position) => !position.reportValidity());
  if (invalidPosition) return;

  const numbers = positions.map((position) => position.valueAsNumber);
  if (new Set(numbers).size !== numbers.length) {
    orderError.textContent = 'Bitte vergib für jedes Foto eine andere Nummer.';
    orderError.hidden = false;
    return;
  }

  visualOrder = positions
    .slice()
    .sort((first, second) => first.valueAsNumber - second.valueAsNumber)
    .map((position) => position.dataset.mediaKey);
  orderError.hidden = true;
  orderError.textContent = '';
  renderMediaPreview();
  orderDialog.close();
});

function removeMedia(id) {
  const item = selectedMedia.find((media) => media.id === id);
  if (item) URL.revokeObjectURL(item.url);
  selectedMedia = selectedMedia.filter((media) => media.id !== id);
  renderMediaPreview();
}

function clearMediaPreview() {
  selectedMedia.forEach((item) => URL.revokeObjectURL(item.url));
  selectedMedia = [];
  existingAttachments = [];
  removedAttachments = [];
  visualOrder = [];
  renderMediaPreview();
}

removeMediaButton.addEventListener('click', async () => {
  if (await askConfirmation('Möchtest du alle ausgewählten Medien wirklich entfernen?', 'Alle entfernen')) {
    selectedMedia.forEach((item) => URL.revokeObjectURL(item.url));
    selectedMedia = [];
    removedAttachments = [
      ...new Set([...removedAttachments, ...existingAttachments.map((attachment) => attachment.url)])
    ];
    existingAttachments = [];
    renderMediaPreview();
    mediaFile.focus();
  }
});

function audioFilename(type) {
  const extension = type.includes('mp4')
    ? 'm4a'
    : type.includes('ogg')
      ? 'ogg'
      : type.includes('wav')
        ? 'wav'
        : 'webm';
  return `Sprachnachricht-${selectedMedia.length + 1}.${extension}`;
}

recordButton.addEventListener('click', startVoiceRecording);

async function startVoiceRecording() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
    formMessage.textContent = 'Sprachaufnahmen werden von diesem Browser nicht unterstützt.';
    return;
  }

  recordButton.disabled = true;
  submitButton.disabled = true;
  formMessage.textContent = '';
  recordingStatus.textContent = 'Bitte erlaube den Zugriff auf dein Mikrofon.';
  let stream;

  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mimeType = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
      'audio/ogg;codecs=opus'
    ].find((type) => MediaRecorder.isTypeSupported(type));
    const recorder = mimeType
      ? new MediaRecorder(stream, { mimeType })
      : new MediaRecorder(stream);
    const chunks = [];
    activeRecorder = recorder;

    recorder.addEventListener('dataavailable', (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    });
    recorder.addEventListener('stop', () => {
      const type = recorder.mimeType || chunks[0]?.type || 'audio/webm';
      const recording = new Blob(chunks, { type });
      if (recording.size > 0) {
        addMedia(recording, audioFilename(type));
        recordingStatus.textContent = 'Aufnahme bereit. Du kannst sie vor dem Veröffentlichen anhören.';
      } else {
        recordingStatus.textContent = 'Es wurde keine Aufnahme erstellt. Bitte versuche es erneut.';
      }
      stream.getTracks().forEach((track) => track.stop());
      activeRecorder = null;
      stopRecordingButton.disabled = true;
      recordButton.disabled = false;
      submitButton.disabled = false;
    }, { once: true });

    recorder.start();
    stopRecordingButton.disabled = false;
    recordingStatus.textContent = 'Aufnahme läuft. Wähle „Aufnahme beenden“, wenn du fertig bist.';
  } catch {
    if (stream) stream.getTracks().forEach((track) => track.stop());
    activeRecorder = null;
    recordButton.disabled = false;
    stopRecordingButton.disabled = true;
    submitButton.disabled = false;
    recordingStatus.textContent = '';
    formMessage.textContent = 'Das Mikrofon konnte nicht gestartet werden. Prüfe die Berechtigung oder wähle eine Audiodatei aus.';
  }
}

stopRecordingButton.addEventListener('click', () => {
  if (activeRecorder && activeRecorder.state !== 'inactive') {
    stopRecordingButton.disabled = true;
    recordingStatus.textContent = 'Aufnahme wird verarbeitet …';
    activeRecorder.stop();
  }
});

function getPostAttachments(post) {
  const attachments = Array.isArray(post.attachments) && post.attachments.length
    ? post.attachments
    : post.mediaUrl
      ? [{ url: post.mediaUrl, mediaType: post.mediaType }]
      : [];

  return attachments.map((attachment, index) => {
    const mediaType = typeof attachment.mediaType === 'string' ? attachment.mediaType : '';
    const kind = mediaType.startsWith('video/')
      ? 'Video'
      : mediaType.startsWith('audio/')
        ? 'Audio'
        : 'Foto';
    return {
      ...attachment,
      key: `${post.id}-${index}`,
      name: `Vorhandenes ${kind} ${index + 1}`
    };
  });
}

function decodePostContent(value) {
  if (typeof value === 'string' && value.startsWith(POST_CONTENT_PREFIX)) {
    try {
      const content = JSON.parse(value.slice(POST_CONTENT_PREFIX.length));
      if (content && typeof content.title === 'string' && typeof content.body === 'string') {
        return content;
      }
    } catch {
      // Treat malformed or legacy content as ordinary post text.
    }
  }

  return { title: '', body: typeof value === 'string' ? value : '' };
}

function encodePostContent(title, body) {
  return title
    ? `${POST_CONTENT_PREFIX}${JSON.stringify({ title, body })}`
    : body;
}

function openViewer(mediaItems, index) {
  viewerMedia = mediaItems;
  viewerIndex = index;
  renderViewerMedia();
  photoViewer.showModal();
}

function renderViewerMedia() {
  const attachment = viewerMedia[viewerIndex];
  const isVideo = (attachment.mediaType || '').startsWith('video/');
  const media = document.createElement(isVideo ? 'video' : 'img');
  media.className = 'viewer-media';
  media.src = `${API_BASE}${attachment.url}`;
  if (isVideo) {
    media.controls = true;
    media.autoplay = true;
    media.playsInline = true;
  } else {
    media.alt = `Foto ${viewerIndex + 1} von ${viewerMedia.length}`;
  }
  viewerContent.replaceChildren(media);
  viewerCounter.textContent = `${viewerIndex + 1} von ${viewerMedia.length}`;
}

function moveViewer(direction) {
  viewerIndex = (viewerIndex + direction + viewerMedia.length) % viewerMedia.length;
  renderViewerMedia();
}

viewerPrevious.addEventListener('click', () => moveViewer(-1));
viewerNext.addEventListener('click', () => moveViewer(1));
viewerClose.addEventListener('click', () => photoViewer.close());
photoViewer.addEventListener('click', (event) => {
  if (event.target === photoViewer) photoViewer.close();
});
photoViewer.addEventListener('close', () => {
  const video = viewerContent.querySelector('video');
  if (video) video.pause();
  viewerContent.replaceChildren();
  viewerMedia = [];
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

  const postActions = document.createElement('div');
  postActions.className = 'post-actions';
  const editButton = document.createElement('button');
  editButton.className = 'edit-button';
  editButton.type = 'button';
  editButton.textContent = 'Bearbeiten';
  editButton.setAttribute('aria-label', 'Diesen Beitrag bearbeiten');
  editButton.addEventListener('click', () => beginEdit(post));

  const deleteButton = document.createElement('button');
  deleteButton.className = 'delete-button';
  deleteButton.type = 'button';
  deleteButton.textContent = 'Löschen';
  deleteButton.setAttribute('aria-label', 'Diesen Beitrag löschen');
  deleteButton.addEventListener('click', async () => {
    if (await askConfirmation('Möchtest du diesen Beitrag wirklich löschen?', 'Beitrag löschen')) {
      deletePost(post.id, deleteButton);
    }
  });
  postActions.append(editButton, deleteButton);
  header.append(authorDetails, postActions);
  card.append(header);

  const content = decodePostContent(post.text);
  if (content.title) {
    const title = document.createElement('h2');
    title.className = 'post-title';
    title.textContent = content.title;
    card.append(title);
  }

  let text;
  let toggleText;
  if (content.body) {
    text = document.createElement('p');
    text.className = 'post-text';
    text.textContent = content.body;
    toggleText = document.createElement('button');
    toggleText.className = 'text-toggle';
    toggleText.type = 'button';
    toggleText.textContent = 'Mehr anzeigen';
    toggleText.setAttribute('aria-expanded', 'false');
    const updateTextToggle = () => {
      toggleText.hidden = text.scrollHeight <= text.clientHeight + 1;
    };
    requestAnimationFrame(updateTextToggle);
    toggleText.addEventListener('click', () => {
      const isExpanded = text.classList.toggle('is-expanded');
      toggleText.textContent = isExpanded ? 'Weniger anzeigen' : 'Mehr anzeigen';
      toggleText.setAttribute('aria-expanded', String(isExpanded));
    });
  }

  const attachments = getPostAttachments(post);
  const visualAttachments = attachments.filter((attachment) =>
    !((attachment.mediaType || '').startsWith('audio/'))
  );
  const audioAttachments = attachments.filter((attachment) =>
    (attachment.mediaType || '').startsWith('audio/')
  );

  if (visualAttachments.length) {
    const gallery = document.createElement('div');
    gallery.className = 'post-gallery';
    gallery.setAttribute('aria-label', 'Fotos und Videos im Beitrag');
    const visibleAttachments = visualAttachments.slice(0, 7);
    visibleAttachments.forEach((attachment, index) => {
      const isVideo = (attachment.mediaType || '').startsWith('video/');
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = index === 0 ? 'gallery-tile gallery-feature' : 'gallery-tile';
      tile.setAttribute('aria-label', `${isVideo ? 'Video' : 'Foto'} ${index + 1} von ${visualAttachments.length} öffnen`);

      const preview = document.createElement(isVideo ? 'video' : 'img');
      preview.className = 'gallery-preview';
      preview.src = `${API_BASE}${attachment.url}`;
      preview.alt = isVideo ? '' : `Geteiltes Foto ${index + 1}`;
      preview.loading = 'lazy';
      if (isVideo) {
        preview.muted = true;
        preview.preload = 'metadata';
        preview.playsInline = true;
      }
      tile.append(preview);

      if (isVideo) {
        const videoLabel = document.createElement('span');
        videoLabel.className = 'gallery-video-label';
        videoLabel.textContent = '▶ Video';
        tile.append(videoLabel);
      }

      if (index === visibleAttachments.length - 1 && visualAttachments.length > 7) {
        const remaining = document.createElement('span');
        remaining.className = 'gallery-more';
        remaining.textContent = `+${visualAttachments.length - 7}`;
        remaining.setAttribute('aria-hidden', 'true');
        tile.append(remaining);
        tile.setAttribute(
          'aria-label',
          `${visualAttachments.length - 7} weitere Medien anzeigen`
        );
      }

      tile.addEventListener('click', () => openViewer(visualAttachments, index));
      gallery.append(tile);
    });
    card.append(gallery);
  }

  audioAttachments.forEach((attachment) => {
    const audio = document.createElement('audio');
    audio.className = 'post-media';
    audio.src = `${API_BASE}${attachment.url}`;
    audio.controls = true;
    audio.preload = 'metadata';
    audio.setAttribute('aria-label', 'Geteilte Sprachnachricht');
    card.append(audio);
  });

  if (content.body) {
    card.append(text, toggleText);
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

function resetComposer() {
  editingPostId = null;
  postForm.reset();
  clearMediaPreview();
  composerTitle.textContent = 'Neuen Beitrag erstellen';
  submitButton.textContent = 'Veröffentlichen';
  cancelEditButton.hidden = true;
  recordingStatus.textContent = '';
}

async function beginEdit(post) {
  const samePost = editingPostId !== null && String(editingPostId) === String(post.id);
  if (samePost) {
    postText.focus();
    return;
  }

  const hasDraft = postTitle.value.length > 0 || postText.value.length > 0 || selectedMedia.length > 0;
  if (editingPostId !== null || hasDraft) {
    const message = editingPostId !== null
      ? 'Möchtest du die aktuelle Bearbeitung verwerfen?'
      : 'Möchtest du deinen aktuellen Entwurf verwerfen?';
    const label = editingPostId !== null ? 'Änderungen verwerfen' : 'Entwurf verwerfen';
    if (!await askConfirmation(message, label)) return;
    resetComposer();
  }

  editingPostId = String(post.id);
  const content = decodePostContent(post.text);
  postTitle.value = content.title;
  postText.value = content.body;
  existingAttachments = getPostAttachments(post);
  visualOrder = [];
  removedAttachments = [];
  composerTitle.textContent = 'Beitrag bearbeiten';
  submitButton.textContent = 'Änderungen speichern';
  cancelEditButton.hidden = false;
  formMessage.textContent = '';
  renderMediaPreview();
  postForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
  postText.focus();
}

cancelEditButton.addEventListener('click', async () => {
  if (await askConfirmation(
    'Möchtest du die Änderungen an diesem Beitrag verwerfen?',
    'Änderungen verwerfen'
  )) {
    resetComposer();
  }
});

function setComposerBusy(isBusy) {
  submitButton.disabled = isBusy;
  mediaFile.disabled = isBusy;
  recordButton.disabled = isBusy;
  removeMediaButton.disabled = isBusy;
  orderMediaButton.disabled = isBusy || !getComposerItems().some(isVisualMedia);
  orderCancelButton.disabled = isBusy;
  orderApplyButton.disabled = isBusy;
  cancelEditButton.disabled = isBusy;
  mediaList.querySelectorAll('button').forEach((button) => {
    button.disabled = isBusy;
  });
  feed.querySelectorAll('.post-actions button').forEach((button) => {
    button.disabled = isBusy;
  });
}

postForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (activeRecorder && activeRecorder.state !== 'inactive') return;

  const isEditing = editingPostId !== null;
  if (isEditing && !await askConfirmation(
    'Möchtest du die Änderungen an diesem Beitrag wirklich speichern?',
    'Änderungen speichern'
  )) return;

  formMessage.textContent = '';
  setComposerBusy(true);

  try {
    const formData = new FormData();
    formData.append('text', encodePostContent(postTitle.value, postText.value));
    const composerItems = getComposerItems();
    const uploadIndexes = new Map();
    let uploadIndex = 0;
    composerItems.filter((item) => !item.isExisting).forEach((item) => {
      const selectedItem = selectedMedia.find((media) => media.id === item.id);
      if (!selectedItem) return;
      formData.append('media', selectedItem.file, selectedItem.name);
      uploadIndexes.set(item.key, uploadIndex++);
    });
    const mediaOrder = composerItems.filter(isVisualMedia).map((item) => {
      if (item.isExisting) {
        if (item.attachment.id === undefined || item.attachment.id === null) {
          throw new Error('Die Foto-Reihenfolge konnte nicht gespeichert werden. Bitte lade den Beitrag neu.');
        }
        return { id: item.attachment.id };
      }

      const index = uploadIndexes.get(item.key);
      if (index === undefined) {
        throw new Error('Die Foto-Reihenfolge konnte nicht gespeichert werden. Bitte versuche es erneut.');
      }
      return { upload: index };
    });
    formData.append('mediaOrder', JSON.stringify(mediaOrder));
    if (isEditing) {
      removedAttachments.forEach((url) => formData.append('removeAttachments', url));
    }
    const postPath = isEditing
      ? `/api/posts/${encodeURIComponent(editingPostId)}`
      : '/api/posts';
    const response = await apiFetch(postPath, {
      method: isEditing ? 'PATCH' : 'POST',
      body: formData
    });
    if (!response.ok) {
      if (isEditing && response.status === 404) {
        throw new Error('Der Beitrag wurde nicht gefunden. Bitte lade die Seite neu.');
      }
      if (isEditing && response.status === 400) {
        throw new Error('Einige Anhänge konnten nicht geändert werden. Bitte lade den Beitrag neu.');
      }
      throw new Error(await responseErrorMessage(
        response,
        isEditing
          ? 'Die Änderungen konnten nicht gespeichert werden.'
          : 'Der Beitrag konnte nicht veröffentlicht werden.'
      ));
    }
    resetComposer();
    formMessage.textContent = isEditing
      ? 'Deine Änderungen wurden gespeichert.'
      : 'Dein Beitrag wurde veröffentlicht.';
    await loadPosts();
  } catch (error) {
    formMessage.textContent = connectionError.hidden
      ? error.message
      : isEditing
        ? 'Die Änderungen konnten wegen der fehlenden Verbindung nicht gespeichert werden.'
        : 'Der Beitrag konnte wegen der fehlenden Verbindung nicht gesendet werden.';
  } finally {
    setComposerBusy(false);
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
    if (editingPostId !== null && String(editingPostId) === String(id)) {
      resetComposer();
    }
    await loadPosts();
  } catch {
    formMessage.textContent = connectionError.hidden
      ? 'Der Beitrag konnte nicht gelöscht werden. Bitte versuche es erneut.'
      : 'Der Beitrag konnte wegen der fehlenden Verbindung nicht gelöscht werden.';
    button.disabled = false;
  }
}

loadPosts();
