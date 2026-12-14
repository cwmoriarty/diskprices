import { DEFAULT_AFFILIATE_CONFIG, tagAmazonInputUrl } from '../affiliate.mjs';

const form = document.getElementById('linker-form');
const dropZone = document.getElementById('drop-zone');
const input = document.getElementById('amazon-url');
const errorBox = document.getElementById('url-error');
const errorText = document.getElementById('url-error-text');
const resultBox = document.getElementById('result-box');
const output = document.getElementById('tagged-url');
const copyBtn = document.getElementById('copy-btn');
const openBtn = document.getElementById('open-btn');
const clearBtn = document.getElementById('clear-btn');
const srStatus = document.getElementById('sr-status');

function linkError(shown) {
  const errorId = input.dataset.error;
  const ids = (input.getAttribute('aria-describedby') || '').split(/\s+/).filter((id) => id && id !== errorId);
  if (shown && errorId) ids.push(errorId);
  if (ids.length) input.setAttribute('aria-describedby', ids.join(' '));
  else input.removeAttribute('aria-describedby');
}

function setError(message, { show = true } = {}) {
  input.setCustomValidity(message || '');
  if (message && show) {
    errorText.textContent = message;
    errorBox.hidden = false;
    input.setAttribute('aria-invalid', 'true');
    linkError(true);
  } else {
    errorBox.hidden = true;
    input.setAttribute('aria-invalid', 'false');
    linkError(false);
  }
}

function processUrl(raw, { showError = false } = {}) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    resultBox.hidden = true;
    output.value = '';
    setError('', { show: false });
    return;
  }

  const res = tagAmazonInputUrl(trimmed, DEFAULT_AFFILIATE_CONFIG);
  if (!res.ok) {
    resultBox.hidden = true;
    output.value = '';
    setError(res.error, { show: showError });
    return;
  }

  setError('', { show: false });
  output.value = res.url;
  openBtn.href = res.url;
  resultBox.hidden = false;
}

input.addEventListener('input', () => {
  processUrl(input.value, { showError: false });
});

input.addEventListener('blur', () => {
  if (input.value.trim()) {
    processUrl(input.value, { showError: true });
  }
});

input.addEventListener('paste', () => {
  setTimeout(() => processUrl(input.value, { showError: true }), 0);
});

form.addEventListener('submit', (e) => {
  e.preventDefault();
  processUrl(input.value, { showError: true });
  if (input.getAttribute('aria-invalid') === 'true') {
    input.focus();
  }
});

dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('is-dragover');
});

dropZone.addEventListener('dragleave', (e) => {
  if (!dropZone.contains(e.relatedTarget)) {
    dropZone.classList.remove('is-dragover');
  }
});

dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('is-dragover');
  const dropped = (e.dataTransfer?.getData('text/uri-list') || e.dataTransfer?.getData('text/plain') || '')
    .split(/\r?\n/)
    .find((line) => line && !line.startsWith('#')) || '';
  if (dropped) {
    input.value = dropped.trim();
    processUrl(input.value, { showError: true });
  }
});

copyBtn.addEventListener('click', async () => {
  if (!output.value) return;
  try {
    await navigator.clipboard.writeText(output.value);
    copyBtn.textContent = 'Copied!';
    srStatus.textContent = 'Copied tagged Amazon link.';
    setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1500);
  } catch {
    output.select();
    srStatus.textContent = 'Selected tagged link to copy.';
  }
});

clearBtn.addEventListener('click', () => {
  input.value = '';
  processUrl('', { showError: false });
  input.focus();
});

// Support ?u=<amazon-url> deep link
const initialUrl = new URLSearchParams(window.location.search).get('u');
if (initialUrl) {
  input.value = initialUrl;
  processUrl(initialUrl, { showError: true });
}
