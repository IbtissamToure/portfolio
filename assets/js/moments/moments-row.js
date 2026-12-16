// MomentsRow: the reduced-motion version. A plain row that only moves when scrolled.
import { createPhoto, createCaption, el } from './moment-card.js';

export function createMomentsRow(moments, { onOpen }) {
  const root = el('ul', 'moments-row');
  root.setAttribute('role', 'list');
  moments.forEach((moment, index) => {
    const item = el('li', 'moments-row__item');
    item.style.setProperty('--photo-w', moment.width);
    item.style.setProperty('--photo-h', moment.height);
    const photo = createPhoto(moment);
    photo.setAttribute('aria-haspopup', 'dialog');
    photo.addEventListener('click', () => onOpen(index, { returnFocus: photo }));
    const frame = el('div', 'moments-row__frame');
    frame.append(photo);
    item.append(frame, createCaption(moment, index, moments.length));
    root.append(item);
  });
  return { root, index: () => 0, destroy() {} };
}
