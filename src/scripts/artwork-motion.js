// Project artwork: one quiet halftone field per project, drawn with WebGPU.
// Every card is the same dot grid as the hero; only the shape the dots trace
// changes. Without WebGPU, or until it starts, the card shows a still poster.
// Fields animate only while on screen and while the tab is visible.

const visibleArtworks = new Set();
let wake = () => {};
function updateMotion() {
  for (const artwork of visibleArtworks) artwork.toggleAttribute('data-motion-running', !document.hidden);
  wake();
}
const observer = new IntersectionObserver(entries => {
  for (const { target, isIntersecting, intersectionRatio } of entries) {
    if (isIntersecting && intersectionRatio > .05) visibleArtworks.add(target);
    else {
      visibleArtworks.delete(target);
      target.removeAttribute('data-motion-running');
    }
  }
  updateMotion();
}, { threshold: [0, .05] });
const artworks = [...document.querySelectorAll('[data-artwork]')];
artworks.forEach(artwork => observer.observe(artwork));
document.addEventListener('visibilitychange', updateMotion);

if (typeof navigator !== 'undefined' && navigator.gpu && artworks.length) {
  import('./artwork-renderer.js')
    .then(({ start }) => start(artworks))
    .then(restart => { if (restart) wake = restart; })
    .catch(() => {});
}
