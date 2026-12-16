// MomentsCarousel: moves by itself and loops; swipe, drag and arrow keys are optional.
import { createMomentCard } from './moment-card.js';

const AUTOPLAY_INTERVAL = 3500; // ms between automatic advances
const RESUME_DELAY = 2000;      // ms to wait after an interaction ends
const AUTO_DURATION = 1100;     // ms, automatic transition
const MANUAL_DURATION = 600;    // ms, keys and drag release
const DRAG_THRESHOLD = 5;       // px before a press counts as a drag
const SETTLE_DELAY = 140;       // ms without scroll events = settled

const easeInOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t) => 1 - (1 - t) ** 3;
const pad = (n) => String(n).padStart(2, '0');
const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const PAUSE_ICON = icon('M9 6v12M15 6v12');
const PLAY_ICON = icon('M8 5.5v13l10-6.5z');

export function createMomentsCarousel(moments, { labelledby, onOpen }) {
  const total = moments.length;
  const loops = total > 1;

  const root = document.createElement('div');
  root.className = 'moments__carousel';
  // Card text is English, so the carousel reads left to right on the Arabic page too.
  root.lang = 'en';
  root.dir = 'ltr';
  root.setAttribute('role', 'group');
  root.setAttribute('aria-roledescription', 'carousel');
  root.setAttribute('aria-labelledby', labelledby);
  root.innerHTML = `
    <div class="moments__track"></div>
    <div class="moments__status">
      <div class="moments__progress" aria-hidden="true"><span></span></div>
      <p class="moments__counter" aria-live="off"></p>
      <button type="button" class="moments__toggle"></button>
    </div>`;

  const track = root.querySelector('.moments__track');
  const bar = root.querySelector('.moments__progress span');
  const counter = root.querySelector('.moments__counter');
  const toggle = root.querySelector('.moments__toggle');
  root.querySelector('.moments__status').hidden = !loops;

  // The real cards followed by one full set of clones. Scrolling on from the last
  // card lands on a clone of the first; swapping to the real one is invisible.
  const cards = moments.map((m, index) => createMomentCard(m, { index, total }));
  const clones = loops
    ? moments.map((m, index) => createMomentCard(m, { index, total, clone: true }))
    : [];
  const slides = [...cards, ...clones];
  track.append(...slides);

  /* ---------- Position: cards differ in width, so always use offsetLeft ---------- */
  let positions = [0];
  let current = -1;
  let anim = null;       // { target, frame } while a scripted scroll runs
  let lastSet = 0;       // last scrollLeft written by script
  let nearViewport = false;

  const measure = () => slides.map((slide) => slide.offsetLeft - slides[0].offsetLeft);
  const loopSize = () => (loops ? positions[total] : 0);
  const setSnap = (on) => { track.style.scrollSnapType = on ? '' : 'none'; };

  function nearest(x = track.scrollLeft) {
    let best = 0;
    positions.forEach((p, i) => { if (Math.abs(p - x) < Math.abs(positions[best] - x)) best = i; });
    return best;
  }

  function setScroll(x) {
    track.scrollLeft = x;
    lastSet = track.scrollLeft;
  }

  // Load the next few photos early, so none slides in blank.
  function preload() {
    if (!nearViewport) return;
    for (const slide of slides) {
      const ahead = (Number(slide.dataset.index) - Math.max(current, 0) + total) % total;
      if (ahead <= 5 || ahead === total - 1) slide.querySelector('img').loading = 'eager';
    }
  }

  function render() {
    const index = nearest() % total;
    if (index === current) return;
    bar.style.transition = Math.abs(index - current) > 1 ? 'none' : '';
    bar.style.transform = `scaleX(${(index + 1) / total})`;
    counter.textContent = `${pad(index + 1)} / ${pad(total)}`;
    current = index;
    preload();
  }

  // Swap a clone for the real card it mirrors.
  function normalise() {
    if (loops && nearest() >= total) setScroll(track.scrollLeft - loopSize());
  }

  function cancelAnim() {
    if (!anim) return;
    cancelAnimationFrame(anim.frame);
    anim = null; // snapping stays off until settle() has aligned the track
  }

  function finish(target) {
    anim = null;
    setScroll(positions[target]);
    normalise();
    setSnap(true);
    render();
  }

  // Re-measure. If the layout changed, stay on the same card and return true.
  function relayout() {
    const next = measure();
    if (next.length === positions.length && next.every((p, i) => p === positions[i])) return false;
    cancelAnim();
    positions = next;
    finish(Math.max(current, 0));
    return true;
  }

  function animateTo(target, duration, ease) {
    cancelAnim();
    if (reduced.matches) return finish(target);
    const from = track.scrollLeft;
    const distance = positions[target] - from;
    if (Math.abs(distance) < 1) return finish(target);
    setSnap(false);
    const run = { target, frame: 0 };
    let start;
    const tick = (now) => {
      start ??= now;
      const t = Math.min((now - start) / duration, 1);
      if (t === 1) return finish(target);
      setScroll(from + distance * ease(t));
      render();
      run.frame = requestAnimationFrame(tick);
    };
    anim = run;
    run.frame = requestAnimationFrame(tick);
  }

  function move(dir, { auto = false } = {}) {
    if (!loops) return;
    let base = anim ? anim.target : nearest();
    cancelAnim();
    const shift = dir > 0 && base >= total && track.scrollLeft >= loopSize() ? -1
      : dir < 0 && base <= 0 ? 1 : 0;
    if (shift) {
      setSnap(false);
      setScroll(track.scrollLeft + shift * loopSize());
      base += shift * total;
    }
    counter.setAttribute('aria-live', auto ? 'off' : 'polite');
    animateTo(base + dir, auto ? AUTO_DURATION : MANUAL_DURATION, auto ? easeInOut : easeOut);
  }

  /* ---------- Autoplay: runs whenever nothing is holding it ---------- */
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const hold = {
    hover: false, focus: false, touch: false, drag: false,
    lightbox: false, offscreen: true, hidden: document.hidden, user: false,
  };
  let timer = 0;

  function schedule(delay) {
    clearTimeout(timer);
    if (!loops || reduced.matches || Object.values(hold).some(Boolean)) return;
    timer = setTimeout(() => {
      move(1, { auto: true });
      schedule(AUTOPLAY_INTERVAL);
    }, delay);
  }

  function setHold(reason, value) {
    if (hold[reason] === value) return;
    hold[reason] = value;
    schedule(RESUME_DELAY);
  }

  function renderToggle() {
    toggle.hidden = reduced.matches;
    toggle.innerHTML = hold.user ? PLAY_ICON : PAUSE_ICON;
    toggle.setAttribute('aria-label', hold.user ? 'Play slideshow' : 'Pause slideshow');
  }
  toggle.addEventListener('click', () => {
    setHold('user', !hold.user);
    renderToggle();
  });
  reduced.addEventListener('change', () => {
    if (reduced.matches && anim) {
      const { target } = anim;
      cancelAnim();
      finish(target);
    }
    renderToggle();
    schedule(RESUME_DELAY);
  });
  document.addEventListener('visibilitychange', () => setHold('hidden', document.hidden));

  /* ---------- Native scrolling (touch, trackpad, shift + wheel) ---------- */
  let settleTimer = 0;
  let frame = 0;

  function settle() {
    clearTimeout(settleTimer);
    if (hold.touch || hold.drag || anim) return;
    if (track.style.scrollSnapType === 'none') {
      animateTo(nearest(), MANUAL_DURATION, easeOut);
    } else {
      normalise();
      render();
    }
    schedule(RESUME_DELAY);
  }
  function queueSettle() {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(settle, SETTLE_DELAY);
  }

  track.addEventListener('scroll', () => {
    if (relayout()) return; // the browser re-snapped because of a resize
    if (anim || hold.drag || Math.abs(track.scrollLeft - lastSet) < 1) return;
    lastSet = -1; // the user is in control now
    clearTimeout(timer);
    counter.setAttribute('aria-live', 'polite');
    frame ||= requestAnimationFrame(() => { frame = 0; render(); });
    queueSettle();
  }, { passive: true });

  track.addEventListener('wheel', (event) => {
    if (anim && (event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY))) {
      cancelAnim();
      queueSettle();
    }
  }, { passive: true });

  track.addEventListener('touchstart', () => {
    cancelAnim();
    // On the first card, start from its clone so a backward swipe reaches the last one.
    if (loops && track.scrollLeft < 1) setScroll(loopSize());
    setHold('touch', true);
  }, { passive: true });
  for (const type of ['touchend', 'touchcancel']) {
    track.addEventListener(type, (event) => {
      if (event.touches.length) return;
      setHold('touch', false);
      queueSettle();
    }, { passive: true });
  }

  /* ---------- Mouse drag ---------- */
  let press = null;
  let suppressClick = false;

  track.addEventListener('pointerdown', (event) => {
    suppressClick = false;
    if (event.pointerType !== 'mouse' || event.button !== 0 || !loops) return;
    cancelAnim();
    press = { id: event.pointerId, x: event.clientX, left: track.scrollLeft, samples: [] };
  });

  window.addEventListener('pointermove', (event) => {
    if (!press || event.pointerId !== press.id) return;
    const dx = event.clientX - press.x;
    if (!hold.drag) {
      if (Math.abs(dx) <= DRAG_THRESHOLD) return;
      suppressClick = true;
      setHold('drag', true);
      setSnap(false);
      track.setPointerCapture(press.id);
      track.classList.add('is-dragging');
      counter.setAttribute('aria-live', 'polite');
    }
    // Wrap while dragging so the track never hits a hard edge.
    let x = press.left - dx;
    const wrap = x < 0 ? loopSize() : x >= loopSize() ? -loopSize() : 0;
    x += wrap;
    press.left += wrap;
    setScroll(x);
    render();
    press.samples.push({ x: event.clientX, t: event.timeStamp });
    press.samples = press.samples.filter((s) => event.timeStamp - s.t < 100);
  });

  function release(event) {
    if (!press || event.pointerId !== press.id) return;
    const { samples } = press;
    press = null;
    if (!hold.drag) return settle();

    track.classList.remove('is-dragging');
    const first = samples[0];
    const last = samples[samples.length - 1];
    const recent = first && event.timeStamp - last.t < 60 && last.t > first.t;
    const velocity = recent ? (last.x - first.x) / (last.t - first.t) : 0;
    const left = positions.filter((p) => p <= track.scrollLeft).length - 1;
    const target = Math.abs(velocity) < 0.3 ? nearest() : velocity < 0 ? left + 1 : left;
    animateTo(target, MANUAL_DURATION, easeOut);
    setHold('drag', false);
  }
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);

  // The click that follows a drag must not open the photo.
  track.addEventListener('click', (event) => {
    if (!suppressClick) return;
    suppressClick = false;
    event.preventDefault();
    event.stopPropagation();
  }, true);

  track.addEventListener('click', (event) => {
    const photo = event.target.closest('.moments__photo');
    if (!photo) return;
    const index = Number(photo.closest('.moments__card').dataset.index);
    setHold('lightbox', true);
    onOpen(index, {
      returnFocus: cards[index].querySelector('.moments__photo'),
      onClose: () => setHold('lightbox', false),
    });
  });

  /* ---------- Keyboard, hover, focus ---------- */
  root.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const dir = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!dir || !loops) return;
    event.preventDefault();
    move(dir);
    schedule(RESUME_DELAY + MANUAL_DURATION);
    // If a photo had focus, focus follows to the card now being shown.
    if (track.contains(document.activeElement)) {
      const index = (anim ? anim.target : nearest()) % total;
      cards[index].querySelector('.moments__photo').focus({ preventScroll: true });
    }
  });

  root.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && setHold('hover', true));
  root.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && setHold('hover', false));
  root.addEventListener('focusin', (e) => setHold('focus', e.target.matches(':focus-visible')));
  root.addEventListener('focusout', (e) => {
    if (!root.contains(e.relatedTarget)) setHold('focus', false);
  });

  /* ---------- Viewport and size ---------- */
  new IntersectionObserver(([entry]) => setHold('offscreen', !entry.isIntersecting), {
    threshold: 0.25,
  }).observe(track);

  const nearObserver = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    nearViewport = true;
    preload();
    nearObserver.disconnect();
  }, { rootMargin: '800px' });
  nearObserver.observe(track);

  new ResizeObserver(relayout).observe(track);

  renderToggle();
  return root;
}
