// Lightbox: reusable, knows nothing about the carousel.
// createLightbox().open({ src, alt, title, meta }, { closeLabel, returnFocus, onClose });

export function createLightbox() {
  const dialog = document.createElement('dialog');
  dialog.className = 'lightbox';
  dialog.setAttribute('aria-labelledby', 'lightbox-title');
  dialog.innerHTML = `
    <button type="button" class="lightbox__close" aria-label="Close">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>
    </button>
    <figure class="lightbox__figure">
      <img class="lightbox__img" alt="">
      <figcaption class="lightbox__caption">
        <p class="lightbox__title" id="lightbox-title"></p>
        <p class="lightbox__meta"></p>
      </figcaption>
    </figure>`;
  document.body.append(dialog);

  const img = dialog.querySelector('img');
  const title = dialog.querySelector('.lightbox__title');
  const meta = dialog.querySelector('.lightbox__meta');
  const closeBtn = dialog.querySelector('button');
  let options = {};
  let savedBody = {};

  function open(item, newOptions = {}) {
    if (dialog.open) return;
    options = newOptions;
    img.removeAttribute('src'); // never show the previous photo under a new caption
    img.alt = item.alt;
    img.src = item.src;
    title.textContent = item.title || '';
    meta.textContent = item.meta || '';
    closeBtn.setAttribute('aria-label', options.closeLabel || 'Close');

    const { body, documentElement } = document;
    const scrollbar = window.innerWidth - documentElement.clientWidth;
    savedBody = { overflow: body.style.overflow, paddingRight: body.style.paddingRight };
    body.style.overflow = 'hidden';
    if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;

    dialog.showModal();
    closeBtn.focus();
  }

  // Runs for every way of closing, including the browser's own Esc handling.
  dialog.addEventListener('close', () => {
    Object.assign(document.body.style, savedBody);
    options.returnFocus?.focus({ preventScroll: true });
    options.onClose?.();
  });
  closeBtn.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (!event.target.closest('.lightbox__img, .lightbox__caption, button')) dialog.close();
  });
  // The close button is the only control, so keep Tab on it.
  dialog.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return;
    event.preventDefault();
    closeBtn.focus();
  });

  return { open };
}
