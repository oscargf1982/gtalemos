'use strict';
/* ==========================================================
   GTA Lemos 27400 · app instalable (PWA) en Android
   - rexistra o service worker (só se a páxina se serve desde a súa propia web, p. ex. GitHub Pages)
   - botón «Instalar no móbil» no menú cando Chrome ofrece instalala
   - no navegador do móbil: ao premer Xogar pasa a pantalla completa e en horizontal
   ========================================================== */
const APP = { prompt: null, standalone: matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone === true || /[?&]app=1/.test(location.search) };
if (APP.standalone) document.documentElement.classList.add('app');
if ('serviceWorker' in navigator && location.protocol === 'https:' && !/claude|claudeusercontent/.test(location.hostname))
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
addEventListener('beforeinstallprompt', e => { e.preventDefault(); APP.prompt = e; appInstallBtn(); });
addEventListener('appinstalled', () => { APP.prompt = null; const b = document.getElementById('btnInstall'); if (b) b.hidden = true; });
function appInstallBtn() {
  if (APP.standalone) return;
  let b = document.getElementById('btnInstall');
  if (!b) {
    const play = document.getElementById('btnPlay'); if (!play) return;
    b = document.createElement('button'); b.className = 'btn ghost'; b.id = 'btnInstall';
    b.innerHTML = 'Instalar no móbil<br><small>como app, a pantalla completa</small>'; b.style.lineHeight = '0.95';
    play.parentNode.insertBefore(b, document.getElementById('menuStats'));
    b.onclick = async () => { if (!APP.prompt) return; APP.prompt.prompt(); try { await APP.prompt.userChoice; } catch (e) { } APP.prompt = null; b.hidden = true; };
  }
  b.hidden = !APP.prompt;
}
// pantalla completa e horizontal ao comezar a xogar nun móbil (se non está instalada)
function appFullscreen() {
  if (APP.standalone || !matchMedia('(pointer: coarse)').matches) return;
  const el = document.documentElement, rq = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!rq || document.fullscreenElement || document.webkitFullscreenElement) return;
  try {
    const pr = rq.call(el, { navigationUI: 'hide' });
    if (pr && pr.then) pr.then(() => { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => { }); }).catch(() => { });
  } catch (e) { }
}
document.addEventListener('click', e => { const t = e.target.closest && e.target.closest('#menu button.btn'); if (t && t.id !== 'btnInstall') appFullscreen(); }, true);
if (APP.standalone && screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => { });
