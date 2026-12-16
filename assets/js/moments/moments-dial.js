// MomentsDial: photos stand on the rim of a large wheel whose centre is far below.
// One number, `pos`, drives everything: the slot currently at the top of the wheel.
import { createPhoto, createCaption, momentMeta, pad, el } from './moment-card.js';

const AUTOPLAY_INTERVAL = 3500; // ms between automatic turns
const RESUME_DELAY = 2000;      // ms to wait after an interaction ends
const TURN_DURATION = 1300;     // ms, automatic turn
const SPRING = 7;               // manual turns: higher settles faster
const INERTIA = 190;            // ms of release speed carried into the spin
const DRAG_THRESHOLD = 6;       // px before a press counts as a drag
const MIN_SLOTS = 9;            // few photos repeat, so the wheel is never sparse
const HIDDEN_BEYOND = 88;       // degrees from the top

const RAD = Math.PI / 180;
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
const mod = (n, m) => ((n % m) + m) % m;
const easeInOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const PAUSE_ICON = icon('M9 6v12M15 6v12');
const PLAY_ICON = icon('M8 5.5v13l10-6.5z');

// How a card looks at a given angle from the top.
const recede = (deg) => Math.min(Math.abs(deg) / 65, 1);
const scaleAt = (deg) => 1 - 0.15 * recede(deg);
const opacityAt = (deg) => (1 - 0.35 * recede(deg)) * clamp((HIDDEN_BEYOND - Math.abs(deg)) / 20, 0, 1);

export function createMomentsDial(moments, { labelledby, strings, rtl, start = 0, onOpen }) {
  const total = moments.length;
  const turns = total > 1;
  const slots = turns ? total * Math.ceil(MIN_SLOTS / total) : 1;
  const step = 360 / slots;
  const dir = rtl ? -1 : 1; // the next photo waits on the reading-direction side
  const life = new AbortController();
  const { signal } = life;

  /* ---------- Markup ---------- */
  const root = el('div', 'dial');
  root.setAttribute('role', 'group');
  root.setAttribute('aria-roledescription', strings.carousel);
  root.setAttribute('aria-labelledby', labelledby);

  const stage = el('div', 'dial__stage');
  const rim = el('div', 'dial__rim'); // CSS sets its size: the shared card height and the widest card
  const arc = el('div', 'dial__arc');
  const scale = el('div', 'dial__scale');
  arc.setAttribute('aria-hidden', 'true');
  scale.setAttribute('aria-hidden', 'true');
  stage.append(rim, arc, scale);

  const cards = Array.from({ length: slots }, (_, slot) => {
    const moment = moments[slot % total];
    const card = createPhoto(moment);
    card.classList.add('dial__card');
    card.tabIndex = -1;
    if (slot >= total) card.setAttribute('aria-hidden', 'true'); // a repeat of an earlier photo
    stage.append(card);
    return card;
  });
  const ticks = cards.map(() => {
    const tick = el('i', 'dial__tick');
    scale.append(tick);
    return tick;
  });

  // All captions share one grid cell, so the tallest reserves the space and nothing jumps.
  const captions = el('div', 'dial__captions');
  const captionNodes = moments.map((m, i) => createCaption(m, i, total));
  captions.append(...captionNodes);

  const toggle = el('button', 'dial__toggle');
  toggle.type = 'button';
  toggle.hidden = !turns;
  const live = el('p', 'sr-only');
  live.setAttribute('aria-live', 'polite');
  root.append(stage, captions, toggle, live);

  /* ---------- Geometry: any number of photos, any mix of shapes ---------- */
  let radius = 1;
  let sizes = [];
  let pxPerSlot = 1;

  function layout() {
    const maxH = rim.offsetHeight;
    const maxW = rim.offsetWidth;
    const base = rim.offsetTop + maxH; // where photos stand when at the top
    if (!maxW) return;
    const gap = parseFloat(getComputedStyle(rim).getPropertyValue('--card-gap')) || 0;
    sizes = cards.map((_, slot) => {
      const { width, height } = moments[slot % total];
      const h = Math.min(maxH, (maxW * height) / width);
      return { w: (h * width) / height, h };
    });
    // Smallest wheel that keeps --card-gap between the top card and its neighbours.
    // A negative gap lets the widest neighbours tuck a corner behind the top card.
    const sin = Math.sin(step * RAD);
    const cos = Math.cos(step * RAD);
    radius = maxW;
    if (turns) {
      sizes.forEach((a, i) => {
        for (const b of [sizes[mod(i + 1, slots)], sizes[mod(i - 1, slots)]]) {
          radius = Math.max(radius, (a.w / 2 + gap + (scaleAt(step) * b.w * cos) / 2) / sin);
        }
      });
    }
    pxPerSlot = radius * sin;
    cards.forEach((card, slot) => {
      const { w, h } = sizes[slot];
      card.style.width = `${w}px`;
      card.style.height = `${h}px`;
      card.style.marginLeft = `${-w / 2}px`;
      card.style.top = `${base - h}px`;
    });
    const scaleRadius = radius - 22;
    arc.style.width = arc.style.height = `${2 * scaleRadius}px`;
    arc.style.marginLeft = `${-scaleRadius}px`;
    arc.style.top = `${base + 22}px`;
    scale.style.top = `${base + radius}px`;
    ticks.forEach((tick, slot) => {
      tick.style.transform = `rotate(${dir * slot * step}deg) translateY(${-scaleRadius}px)`;
    });
    render();
  }

  /* ---------- Render: transform, opacity and filter only ---------- */
  let pos = start;
  let shown = -1; // slot whose caption is visible
  let near = false;
  let byUser = false;

  function render() {
    scale.style.transform = `rotate(${-dir * pos * step}deg)`;
    cards.forEach((card, slot) => {
      const offset = mod(slot - pos + slots / 2, slots) - slots / 2;
      const deg = offset * step;
      // Hiding the focused card would drop keyboard focus; at this angle it is transparent anyway.
      const visible = Math.abs(deg) < HIDDEN_BEYOND || card === document.activeElement;
      if (card.visible !== visible) {
        card.visible = visible;
        card.style.visibility = visible ? '' : 'hidden';
      }
      if (!visible) return;
      const a = dir * deg * RAD;
      const x = radius * Math.sin(a);
      const y = radius * (1 - Math.cos(a));
      card.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) rotate(${(dir * deg).toFixed(3)}deg) scale(${scaleAt(deg).toFixed(4)})`;
      card.style.opacity = opacityAt(deg).toFixed(3);
      card.style.filter = Math.abs(deg) < 0.05 ? 'none' : `saturate(${(1 - 0.65 * recede(deg)).toFixed(3)})`;
    });
    const top = mod(Math.round(pos), slots);
    if (top !== shown) show(top);
  }

  // Runs once per card change, halfway through a turn, so the caption follows the wheel.
  function show(slot) {
    shown = slot;
    const index = slot % total;
    captionNodes.forEach((node, i) => node.classList.toggle('is-active', i === index));
    cards.forEach((card, i) => {
      const distance = Math.abs(mod(i - slot + slots / 2, slots) - slots / 2);
      card.style.zIndex = Math.round(slots - distance);
      card.tabIndex = i === slot ? 0 : -1;
      card.classList.toggle('is-active', i === slot);
      ticks[i].classList.toggle('is-active', i === slot);
      if (near && distance <= 3) card.firstChild.loading = 'eager';
    });
    if (byUser) {
      const m = moments[index];
      live.textContent = [`${pad(index + 1)} / ${pad(total)}`, m.title, m.description, momentMeta(m)]
        .filter(Boolean).join('. ');
    }
  }

  /* ---------- Motion ---------- */
  let goal = start;   // the slot being turned to
  let velocity = 0;   // slots per second
  let frame = 0;

  function run(stepFrame) {
    cancelAnimationFrame(frame);
    let begin;
    let before;
    const tick = (now) => {
      begin ??= now - 1000 / 60;
      const previous = pos;
      const done = stepFrame((now - begin) / 1000);
      if (before) velocity = (pos - previous) / Math.max((now - before) / 1000, 0.001);
      before = now;
      if (done) {
        goal = pos = mod(goal, slots);
        velocity = 0;
        frame = 0;
      } else {
        frame = requestAnimationFrame(tick);
      }
      render();
    };
    frame = requestAnimationFrame(tick);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
  }

  function autoTurn() {
    byUser = false;
    const from = pos;
    goal = Math.round(pos) + 1;
    run((t) => {
      const p = Math.min((t * 1000) / TURN_DURATION, 1);
      pos = from + (goal - from) * easeInOut(p);
      return p === 1;
    });
  }

  // Critically damped spring: keeps the current speed, then settles without overshoot.
  function springTo(target) {
    byUser = true;
    goal = target;
    const offset = pos - target;
    const push = velocity + SPRING * offset;
    run((t) => {
      const rest = (offset + push * t) * Math.exp(-SPRING * t);
      pos = target + rest;
      if (t < 0.1 || Math.abs(rest) > 0.0008) return false;
      pos = target;
      return true;
    });
  }

  /* ---------- Autoplay: runs whenever nothing is holding it ---------- */
  const hold = {
    hover: false, focus: false, press: false, lightbox: false,
    offscreen: true, hidden: document.hidden, user: false,
  };
  let timer = 0;

  function schedule(delay) {
    clearTimeout(timer);
    if (!turns || signal.aborted || Object.values(hold).some(Boolean)) return;
    timer = setTimeout(() => {
      autoTurn();
      schedule(AUTOPLAY_INTERVAL);
    }, delay);
  }
  function setHold(reason, value) {
    if (hold[reason] === value) return;
    hold[reason] = value;
    schedule(RESUME_DELAY);
  }
  function turnBy(amount) {
    springTo(Math.round(goal) + amount);
    schedule(RESUME_DELAY + 800);
  }

  const on = (target, type, fn, options) => target.addEventListener(type, fn, { signal, ...options });

  function renderToggle() {
    toggle.innerHTML = hold.user ? PLAY_ICON : PAUSE_ICON;
    toggle.setAttribute('aria-label', hold.user ? strings.play : strings.pause);
  }
  on(toggle, 'click', () => { setHold('user', !hold.user); renderToggle(); });
  on(document, 'visibilitychange', () => setHold('hidden', document.hidden));

  /* ---------- Drag and swipe. CSS touch-action: pan-y leaves vertical scrolling alone ---------- */
  let press = null;
  let dragged = false;

  on(stage, 'pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || !turns) return;
    dragged = false;
    press = { id: event.pointerId, x: event.clientX, y: event.clientY, pos: 0, samples: [] };
    stop();
    velocity = 0;
    setHold('press', true);
  });
  on(window, 'pointermove', (event) => {
    if (!press || event.pointerId !== press.id) return;
    const dx = event.clientX - press.x;
    const dy = event.clientY - press.y;
    if (!dragged) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < DRAG_THRESHOLD) return;
      if (event.pointerType !== 'mouse' && Math.abs(dx) < Math.abs(dy) * 1.2) return release(event);
      dragged = true;
      byUser = true;
      press.x = event.clientX; // start from here, so the wheel does not jump
      press.pos = pos;
      stage.setPointerCapture(press.id);
      root.classList.add('is-dragging');
      return;
    }
    pos = press.pos - (dir * dx) / pxPerSlot;
    press.samples.push({ pos, t: event.timeStamp });
    press.samples = press.samples.filter((s) => event.timeStamp - s.t < 100);
    render();
  });
  function release(event) {
    if (!press || event.pointerId !== press.id) return;
    const { samples } = press;
    press = null;
    root.classList.remove('is-dragging');
    if (dragged) {
      const a = samples[0];
      const b = samples[samples.length - 1];
      velocity = a && b.t > a.t && event.timeStamp - b.t < 60 ? ((b.pos - a.pos) / (b.t - a.t)) * 1000 : 0;
      velocity = clamp(velocity, -12, 12);
      springTo(Math.round(pos + clamp((velocity * INERTIA) / 1000, -3, 3)));
    } else if (pos !== goal) {
      springTo(Math.round(goal)); // a press stopped a turn: let it finish
    }
    setHold('press', false);
  }
  on(window, 'pointerup', release);
  on(window, 'pointercancel', release);

  /* ---------- Click: the top photo opens, a side photo turns to the top ---------- */
  on(stage, 'click', (event) => {
    if (dragged) { dragged = false; return; } // the click that ends a drag
    const slot = cards.indexOf(event.target.closest('.dial__card'));
    if (slot < 0) return;
    const offset = Math.round(mod(slot - goal + slots / 2, slots) - slots / 2);
    if (offset) return turnBy(offset);
    setHold('lightbox', true);
    onOpen(slot % total, {
      returnFocus: cards[slot],
      onClose: () => setHold('lightbox', false),
    });
  });

  /* ---------- Keyboard, focus, hover ---------- */
  on(root, 'keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !turns) return;
    const side = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!side) return;
    event.preventDefault();
    turnBy(side * dir);
    if (stage.contains(document.activeElement)) {
      const next = cards[mod(goal, slots)];
      next.style.visibility = ''; // a hidden card cannot take focus
      next.visible = true;
      next.focus({ preventScroll: true });
    }
  });
  on(root, 'focusin', (e) => setHold('focus', e.target.matches(':focus-visible')));
  on(root, 'focusout', (e) => { if (!root.contains(e.relatedTarget)) setHold('focus', false); });

  const active = '.dial__card, .dial__captions, .dial__toggle';
  on(root, 'pointerover', (e) => {
    if (e.pointerType === 'mouse') setHold('hover', Boolean(e.target.closest(active)));
  });
  on(root, 'pointerleave', () => setHold('hover', false));

  /* ---------- Viewport and size ---------- */
  const onScreen = new IntersectionObserver(([entry]) => setHold('offscreen', !entry.isIntersecting), { threshold: 0.3 });
  const approaching = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    near = true;
    show(shown); // load the photos around the top before they are seen
    approaching.disconnect();
  }, { rootMargin: '800px' });
  const resized = new ResizeObserver(layout);
  onScreen.observe(root);
  approaching.observe(root);
  resized.observe(rim);

  renderToggle();
  return {
    root,
    layout,
    index: () => Math.max(shown, 0) % total,
    destroy() {
      life.abort();
      clearTimeout(timer);
      stop();
      [onScreen, approaching, resized].forEach((o) => o.disconnect());
    },
  };
}
