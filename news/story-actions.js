(() => {
  const root = document.querySelector('.story-actions');
  if (!root || root.dataset.ready) return;
  root.dataset.ready = 'true';

  const link = new URL(document.querySelector('link[rel="canonical"]')?.href || location.href);
  link.search = '';
  link.hash = '';
  const url = link.href;
  const title = document.querySelector('main h1, article h1, h1')?.textContent.trim() || document.title;
  const text = document.querySelector('meta[name="description"]')?.content || '';
  const status = document.createElement('span');
  status.setAttribute('role', 'status');
  const email = root.querySelector('a') || document.createElement('a');
  email.href = 'mailto:?subject=' + encodeURIComponent(title) +
    '&body=' + encodeURIComponent([text, url].filter(Boolean).join('\r\n\r\n'));
  email.textContent = 'Email story';
  let field;
  function manualCopy() {
    if (!field) {
      field = document.createElement('input');
      field.type = 'url';
      field.readOnly = true;
      field.value = url;
      field.setAttribute('aria-label', 'Story link');
      field.addEventListener('click', () => field.select());
      root.append(field);
    }
    field.focus();
    field.select();
    status.textContent = 'Copy the selected link.';
  }
  function button(label, handler) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', handler);
    return button;
  }
  const copy = button('Copy link', async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch (_) {
      manualCopy();
      return;
    }
    field?.remove();
    field = undefined;
    status.textContent = 'Link copied';
    window.BN?.track?.('copy_click');
  });
  copy.dataset.copyLink = '';
  root.replaceChildren(copy, email, status);
  if (navigator.share) {
    const share = button('Share', async () => {
      status.textContent = '';
      try {
        await navigator.share({title, text, url});
      } catch (error) {
        if (error.name !== 'AbortError') manualCopy();
        return;
      }
      // A share-sheet handoff is not proof of delivery.
      window.BN?.track?.('share_click');
    });
    share.dataset.shareEnd = '';
    root.prepend(share);
  }
})();
