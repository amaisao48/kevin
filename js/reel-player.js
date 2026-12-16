// Load Instagram only on request. Without dialog support the link opens the original.
(() => {
  const link = document.getElementById('film');
  const player = document.getElementById('reel-player');
  if (!link || !player || typeof player.showModal !== 'function') return;
  link.setAttribute('aria-haspopup', 'dialog');
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (player.open) return;
    const frame = document.createElement('iframe');
    frame.title = 'Angus Sewell on researching video ideas';
    frame.referrerPolicy = 'no-referrer';
    frame.allow = 'fullscreen';
    frame.src = new URL('embed/', link.href).href;
    player.append(frame);
    player.showModal();
  });
  player.addEventListener('close', () => {
    player.querySelector('iframe')?.remove();
  });
  player.addEventListener('click', event => {
    if (event.target !== player) return;
    const rect = player.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) player.close();
  });
})();