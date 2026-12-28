(() => {
  const slots = document.querySelectorAll('.slot[data-end]');
  if (!slots.length) return;
  function expire() {
    for (const slot of slots) slot.hidden = Date.parse(slot.dataset.end) <= Date.now();
    document.querySelector('.expired').hidden = Array.from(slots).some(slot => !slot.hidden);
  }
  expire();
  document.addEventListener('visibilitychange', expire);
  setInterval(expire,60000);
})();
