// MomentCard: one slide (whole photo, title, description, optional metadata).

export function momentMeta(moment) {
  return [moment.event, moment.location, moment.date]
    .map((value) => (value || '').trim())
    .filter(Boolean)
    .join(' · ');
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function createMomentCard(moment, { index, total, clone = false }) {
  const card = el('div', 'moments__card');
  card.dataset.index = index;
  // The card takes the photo's own shape, so nothing is ever cropped.
  card.style.setProperty('--photo-w', moment.width);
  card.style.setProperty('--photo-h', moment.height);

  // Loop clones are visual only: hidden from assistive tech, nothing focusable.
  const photo = el(clone ? 'div' : 'button', 'moments__photo');
  if (clone) {
    card.setAttribute('aria-hidden', 'true');
  } else {
    card.setAttribute('role', 'group');
    card.setAttribute('aria-roledescription', 'slide');
    card.setAttribute('aria-label', `${index + 1} of ${total}`);
    photo.type = 'button';
    photo.setAttribute('aria-haspopup', 'dialog');
  }

  const img = document.createElement('img');
  img.loading = index === 0 && !clone ? 'eager' : 'lazy';
  img.decoding = 'async';
  img.draggable = false;
  img.width = moment.width;
  img.height = moment.height;
  img.alt = moment.alt;
  img.src = moment.image;
  photo.append(img);

  const frame = el('div', 'moments__frame');
  frame.append(photo);
  card.append(
    frame,
    el('h3', 'moments__title', moment.title),
    el('p', 'moments__desc', moment.description)
  );

  const meta = momentMeta(moment);
  if (meta) card.append(el('p', 'moments__meta', meta));
  return card;
}
