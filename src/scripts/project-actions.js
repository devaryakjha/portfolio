// Only fixed, same-origin paths. Never send the source URL, query or visitor ID.
const preference = 'exclude-project-actions';
function excluded() {
  try {
    if (location.hash === '#exclude-me') localStorage.setItem(preference, '1');
    if (location.hash === '#include-me') localStorage.removeItem(preference);
    return localStorage.getItem(preference) === '1';
  } catch {
    return true;
  }
}

function count(action) {
  if (location.hostname !== 'aryak.dev' || excluded() || navigator.globalPrivacyControl ||
      navigator.doNotTrack === '1' || navigator.webdriver) return;
  const project = location.pathname.match(/^\/projects\/(matty|gpuicn)\/$/)?.[1];
  if (!project) return;
  fetch('/actions/' + project + '-' + action + '.txt', {
    keepalive: true, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
  }).catch(() => {});
}

addEventListener('hashchange', excluded);
addEventListener('pageshow', () => count('view'));
function onClick(event) {
  if (!event.isTrusted || event.defaultPrevented || event.button > 1) return;
  const link = event.target.closest?.('a[data-action]');
  if (link && ['visit', 'source', 'release'].includes(link.dataset.action)) count(link.dataset.action);
}
document.addEventListener('click', onClick);
document.addEventListener('auxclick', onClick);
