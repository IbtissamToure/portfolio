// MomentsSection: loads the data file and mounts the carousel in #moments-gallery.
// The heading lives in index.html so it is translated like every other section.
import { createMomentsCarousel } from './moments-carousel.js';
import { momentMeta } from './moment-card.js';
import { createLightbox } from './lightbox.js';

const REQUIRED = ['image', 'alt', 'title', 'description'];
const OPTIONAL = ['event', 'location', 'date'];

// Entries with an empty required field, or any field still marked TODO, are left out.
function isComplete(moment) {
  return REQUIRED.every((key) => (moment[key] || '').trim())
    && ![...REQUIRED, ...OPTIONAL].some((key) => /\bTODO\b/.test(moment[key] || ''));
}

// The photo's real size sets the card's shape. Read it from the file if the entry omits it.
async function withSize(moment) {
  if (moment.width && moment.height) return moment;
  const img = new Image();
  img.src = moment.image;
  await img.decode();
  return { ...moment, width: img.naturalWidth, height: img.naturalHeight };
}

async function mount(host) {
  const response = await fetch(host.dataset.src);
  if (!response.ok) throw new Error(`${host.dataset.src}: HTTP ${response.status}`);
  const entries = (await response.json()).moments;

  const skipped = entries.filter((m) => !isComplete(m));
  if (skipped.length) {
    console.warn('[moments] Skipped incomplete entries:', skipped.map((m) => m.id || m.image));
  }
  const moments = await Promise.all(entries.filter(isComplete).map(withSize));
  if (!moments.length) return;

  const lightbox = createLightbox();
  host.append(createMomentsCarousel(moments, {
    labelledby: 'moments-h',
    onOpen: (index, options) => {
      const m = moments[index];
      lightbox.open({ src: m.image, alt: m.alt, title: m.title, meta: momentMeta(m) }, options);
    },
  }));
}

const host = document.getElementById('moments-gallery');
if (host) mount(host).catch((error) => console.error('[moments]', error));
