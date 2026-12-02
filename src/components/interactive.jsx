import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon.jsx';
import Img from './Img.jsx';
import { wa } from '../site.config.js';

const SITE_WA = wa('Hi, a testimonial video on your website is not playing');

/* ---------- Offer countdown (shared by every timer on the page) ----------
   Default: evergreen window per visitor (10 h), stored in their browser, restarts once it ends.
   The admin can change the window length per page, or set a fixed end date/time instead.
   Pages call configureCountdown() before rendering (same values on the server and in the browser). */
let cfg = { ms: 10 * 60 * 60 * 1000, endsAt: 0, key: 'yr_offer_deadline' };
let deadline = 0;
const listeners = new Set();
let timer;

export function configureCountdown({ hours, endsAt, key } = {}) {
  const next = {
    ms: (Number(hours) > 0 ? Number(hours) : 10) * 60 * 60 * 1000,
    endsAt: endsAt ? Date.parse(endsAt) || 0 : 0,
    key: key || 'yr_offer_deadline',
  };
  if (next.ms !== cfg.ms || next.endsAt !== cfg.endsAt || next.key !== cfg.key) { cfg = next; deadline = 0; }
}

function getDeadline() {
  if (deadline) return deadline;
  if (cfg.endsAt > Date.now()) return (deadline = cfg.endsAt);
  let d = 0;
  try { d = Number(localStorage.getItem(cfg.key)) || 0; } catch {}
  if (d < Date.now() || d > Date.now() + cfg.ms) {
    d = Date.now() + cfg.ms;
    try { localStorage.setItem(cfg.key, String(d)); } catch {}
  }
  return (deadline = d);
}
function subscribe(cb) {
  listeners.add(cb);
  if (!timer) timer = setInterval(() => {
    if (Date.now() > deadline) { deadline = 0; getDeadline(); }
    listeners.forEach((l) => l());
  }, 1000);
  return () => { listeners.delete(cb); if (!listeners.size) { clearInterval(timer); timer = null; } };
}
const snapshot = () => Math.max(0, Math.floor((getDeadline() - Date.now()) / 1000));
const serverSnapshot = () => cfg.ms / 1000;
const pad = (n) => String(n).padStart(2, '0');

export function useCountdown() {
  const s = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  return [pad(Math.floor(s / 3600)), pad(Math.floor((s % 3600) / 60)), pad(s % 60)];
}

export function Countdown({ variant = 'green', labels = true }) {
  const parts = useCountdown();
  const names = ['HRS', 'MINS', 'SEC'];
  return (
    <div className={`cd cd--${variant}`} role="timer" aria-label="Offer ends in">
      {parts.map((v, i) => (
        <div className="cd__box" key={names[i]}>
          <span className="cd__num">{v}</span>
          {labels && <span className="cd__lbl">{names[i]}</span>}
        </div>
      ))}
    </div>
  );
}

/* ---------- "Currently online" number that drifts a little, like the live site ---------- */
export function OnlineCount({ base = 250 }) {
  const [n, setN] = useState(base);
  useEffect(() => {
    const t = setInterval(() => setN((v) => Math.min(base + 15, Math.max(base - 5, v + Math.round(Math.random() * 4 - 1.5)))), 6000);
    return () => clearInterval(t);
  }, [base]);
  return n;
}

let homepageStart;

function getHomepageStart() {
  if (homepageStart !== undefined) return homepageStart;
  const now = Date.now();
  try {
    const key = 'yr_home_activity_start';
    const saved = Number(localStorage.getItem(key));
    if (saved > 0 && saved <= now) return (homepageStart = saved);
    localStorage.setItem(key, String(now));
  } catch {}
  return (homepageStart = now);
}

function activityInterval(start, step, salt, minimumSeconds, spreadSeconds) {
  // Generate the same irregular intervals from the saved start on every visit.
  const offset = (Math.imul((start >>> 0) ^ (step + salt), 2654435761) >>> 0) % spreadSeconds;
  return (minimumSeconds + offset) * 1000;
}

function getSlotActivity(start, now, initialSlots) {
  if (initialSlots === 0) return { slots: 0, nextAt: Infinity };

  const hour = 3600;
  let slots = initialSlots;
  let nextAt = start;
  // The first batch starts at the CMS value. Subsequent batches start at 20.
  for (let step = 0; ; step += 1) {
    nextAt += slots === 0
      ? activityInterval(start, step, 13, 6 * hour, 12 * hour + 1)
      : activityInterval(start, step, 13, 24 * hour, 48 * hour + 1);
    if (now < nextAt) return { slots, nextAt };
    slots = slots === 0 ? 20 : slots - 1;
  }
}

function getOnlineActivity(start, now, initialOnline) {
  const peakOffset = 15;
  const intervals = Array.from({ length: peakOffset * 2 }, (_, step) => activityInterval(start, step, 47, 25, 36));
  const cycleLength = intervals.reduce((total, interval) => total + interval, 0);
  const elapsed = Math.max(0, now - start);
  const cycleStart = start + elapsed - (elapsed % cycleLength);
  let nextAt = cycleStart + intervals[0];
  let step = 0;
  while (now >= nextAt) {
    step += 1;
    nextAt += intervals[step];
  }
  const offset = Math.min(step, intervals.length - step);
  return { online: initialOnline + offset, nextAt };
}

export function useHomepageActivity(initialSlots, initialOnline) {
  const [activity, setActivity] = useState(null);
  useEffect(() => {
    if (initialSlots === undefined) return;
    const start = getHomepageStart();
    let timer;
    const update = () => {
      const now = Date.now();
      const slots = getSlotActivity(start, now, initialSlots);
      const online = getOnlineActivity(start, now, initialOnline);
      setActivity({ slots: slots.slots, online: online.online });
      const nextAt = Math.min(slots.nextAt, online.nextAt);
      if (Number.isFinite(nextAt)) {
        timer = setTimeout(update, Math.min(nextAt - now, 2147483647));
      }
    };
    update();
    return () => clearTimeout(timer);
  }, [initialSlots, initialOnline]);
  return activity;
}

/* ---------- In-view helper ---------- */
function useInView(ref, margin = '200px') {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (setSeen(true), io.disconnect()), { rootMargin: margin });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);
  return seen;
}

/* ---------- Animated number counter (SSR renders final value for SEO / no-JS) ---------- */
export function Counter({ to, suffix = '' }) {
  const ref = useRef(null);
  const [val, setVal] = useState(to);
  useEffect(() => {
    const el = ref.current;
    if (el.getBoundingClientRect().top < innerHeight) return; // already visible: keep final value
    setVal(0);
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const dur = 1800;
      const step = (t) => {
        const p = Math.min(1, (t - start) / dur);
        setVal(Math.round(to * (1 - Math.pow(1 - p, 3))));
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }, { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, [to]);
  return <span ref={ref}>{val.toLocaleString('en-IN')}{suffix}</span>;
}

/* ---------- Reel: silent looping video, no controls. Loads when near the screen,
   plays only while visible (saves battery/data), poster shows until the first frame. ---------- */
export function LazyVideo({ src, poster, label }) {
  const ref = useRef(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setNear(true); v.play?.().catch(() => {}); }
      else v.pause?.();
    }, { rootMargin: '200px' });
    io.observe(v);
    return () => io.disconnect();
  }, []);
  useEffect(() => { if (near) ref.current?.play?.().catch(() => {}); }, [near]);
  return (
    <div className="vid">
      <video
        ref={ref}
        src={near ? src : undefined}
        poster={near ? poster : undefined}
        muted
        loop
        playsInline
        autoPlay
        preload={near ? 'auto' : 'none'}
        disablePictureInPicture
        controlsList="nodownload nofullscreen noremoteplayback"
        aria-label={label}
      />
    </div>
  );
}

/* ---------- Testimonial card → opens the video in a full-screen player ---------- */
export function StoryCard({ poster, alt, video }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.body.classList.add('lb-open');
    addEventListener('keydown', onKey);
    return () => { document.body.classList.remove('lb-open'); removeEventListener('keydown', onKey); };
  }, [open]);
  return (
    <>
      <button type="button" className="story" onClick={() => video && setOpen(true)} aria-label={`Play video: ${alt}`}>
        <Img src={poster} alt={alt} width="540" height="660" sizes="(max-width: 680px) 46vw, 31vw" />
        <span className="vid__play vid__play--glass" aria-hidden="true"><Icon name="play" size={34} /></span>
      </button>
      {open && createPortal(
        <div className="lb" role="dialog" aria-modal="true" aria-label={alt} onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <button className="lb__close" onClick={() => setOpen(false)} aria-label="Close video"><Icon name="close" size={30} strokeWidth={2} /></button>
          <LightboxVideo src={video} poster={poster} />
        </div>,
        document.body
      )}
    </>
  );
}

/* Video inside the lightbox: shows a spinner until it can play, and a clear message if the file can't be loaded
   (instead of a frozen player at 0:00). Starts playing as soon as enough has buffered. */
function LightboxVideo({ src, poster }) {
  const ref = useRef(null);
  const [state, setState] = useState('loading'); // loading | ready | error
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const ready = () => { setState('ready'); v.play?.().catch(() => {}); };
    const fail = () => setState('error');
    v.addEventListener('canplay', ready, { once: true });
    v.addEventListener('error', fail);
    v.querySelector('source')?.addEventListener('error', fail);
    if (v.readyState >= 3) ready();
    return () => { v.removeEventListener('canplay', ready); v.removeEventListener('error', fail); };
  }, [src]);
  if (state === 'error') {
    return (
      <div className="lb__msg" role="alert">
        <p>Sorry, this video can’t be played right now.</p>
        <a className="btn btn--white" href={SITE_WA}>Ask us on WhatsApp</a>
      </div>
    );
  }
  return (
    <div className="lb__vid">
      <video ref={ref} poster={poster} controls autoPlay playsInline preload="auto">
        <source src={src} type="video/mp4" />
      </video>
      {state === 'loading' && <span className="lb__spin" aria-label="Loading video" />}
    </div>
  );
}

/* ---------- FAQ accordion (native <details> so it works before JS loads) ---------- */
export function Faq({ items }) {
  const [open, setOpen] = useState(0);
  return (
    <div className="faq">
      {items.map((it, i) => (
        <details
          key={it.q}
          className="faq__item"
          open={open === i}
          onToggle={(e) => { if (e.currentTarget.open) setOpen(i); else if (open === i) setOpen(-1); }}
        >
          <summary onClick={(e) => { e.preventDefault(); setOpen(open === i ? -1 : i); }}>
            <span>{it.q}</span>
            <Icon name="chevron" size={20} className="faq__chev" strokeWidth={2.5} />
          </summary>
          <p>{it.a}</p>
        </details>
      ))}
    </div>
  );
}
