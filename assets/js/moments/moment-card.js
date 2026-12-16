// MomentCard: the photo and the caption, shared by the dial, the static row and the lightbox.

export const pad = (n) => String(n).padStart(2, '0');

export function momentMeta(moment) {
  return [moment.event, moment.location, moment.date].filter(Boolean).join(' · ');
}

export function el(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

// The whole photo, never cropped: the button takes the photo's own shape.
export function createPhoto(moment) {
  const button = el('button', 'moment-photo');
  button.type = 'button';
  const img = document.createElement('img');
  img.loading = 'lazy';
  img.decoding = 'async';
  img.draggable = false;
  img.width = moment.width;
  img.height = moment.height;
  img.alt = moment.alt;
  img.src = moment.image;
  button.append(img);
  return button;
}

export function createCaption(moment, index, total) {
  const caption = el('div', 'moment-caption');
  const count = el('p', 'moment-index', `${pad(index + 1)} / ${pad(total)}`);
  count.dir = 'ltr';
  caption.append(count, el('h3', 'moment-title', moment.title), el('p', 'moment-desc', moment.description));
  const meta = momentMeta(moment);
  if (meta) caption.append(el('p', 'moment-meta', meta));
  return caption;
}
