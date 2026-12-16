// MomentsSection: loads the data file and fills #moments-gallery with the dial, or with a
// static row when reduced motion is on. Rebuilds when the language or that setting changes.
// The heading lives in index.html so it is translated like every other section.
import { createMomentsDial } from './moments-dial.js';
import { createMomentsRow } from './moments-row.js';
import { momentMeta } from './moment-card.js';
import { createLightbox } from './lightbox.js';

const REQUIRED = ['image', 'alt', 'title', 'description'];
const TEXT = ['alt', 'title', 'description', 'event', 'location', 'date'];
const STRINGS = {
  en: { carousel: 'carousel', pause: 'Pause rotation', play: 'Resume rotation', close: 'Close' },
  ar: { carousel: 'عرض دوّار', pause: 'إيقاف الدوران مؤقتًا', play: 'استئناف الدوران', close: 'إغلاق' },
};

// Entries with an empty required field, or any text still marked TODO, are left out.
function isComplete(moment) {
  return REQUIRED.every((key) => (moment[key] || '').trim())
    && !TEXT.some((key) => /\bTODO\b/.test(moment[key] || ''));
}

// The photo's real size sets the card's shape. Read it from the file if the entry omits it.
async function withSize(moment) {
  if (moment.width && moment.height) return moment;
  const img = new Image();
  img.src = moment.image;
  await img.decode();
  return { ...moment, width: img.naturalWidth, height: img.naturalHeight };
}

// Arabic text where the entry has it, English otherwise.
function localise(moment, lang) {
  const text = (lang === 'ar' && moment.ar) || {};
  return { ...moment, ...Object.fromEntries(TEXT.map((key) => [key, (text[key] ?? moment[key] ?? '').trim()])) };
}

async function mount(host) {
  const response = await fetch(host.dataset.src);
  if (!response.ok) throw new Error(`${host.dataset.src}: HTTP ${response.status}`);
  const entries = (await response.json()).moments;
  const skipped = entries.filter((m) => !isComplete(m));
  if (skipped.length) {
    console.warn('[moments] Skipped incomplete entries:', skipped.map((m) => m.id || m.image));
  }
  const complete = await Promise.all(entries.filter(isComplete).map(withSize));
  if (!complete.length) return;

  const page = document.documentElement;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const lightbox = createLightbox();
  let view = null;
  let builtFor = '';

  function build() {
    const lang = page.lang === 'ar' ? 'ar' : 'en';
    const key = `${lang} ${reduced.matches}`;
    if (key === builtFor) return;
    builtFor = key;

    const moments = complete.map((m) => localise(m, lang));
    const create = reduced.matches ? createMomentsRow : createMomentsDial;
    const start = view ? view.index() : 0;
    view?.destroy();
    view = create(moments, {
      labelledby: 'moments-h',
      strings: STRINGS[lang],
      rtl: lang === 'ar',
      start,
      onOpen: (index, options) => {
        const m = moments[index];
        lightbox.open(
          { src: m.image, alt: m.alt, title: m.title, meta: momentMeta(m) },
          { closeLabel: STRINGS[lang].close, ...options }
        );
      },
    });
    host.replaceChildren(view.root);
    view.layout?.();
  }

  build();
  reduced.addEventListener('change', build);
  new MutationObserver(build).observe(page, { attributeFilter: ['lang'] });
}

const host = document.getElementById('moments-gallery');
if (host) mount(host).catch((error) => console.error('[moments]', error));
