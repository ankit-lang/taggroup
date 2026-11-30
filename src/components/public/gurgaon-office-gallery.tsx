"use client";
import React, { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ChevronLeft, ChevronRight, MapPin, Navigation, Play, Expand } from 'lucide-react';
import { useI18n } from '@/lib/i18n';

type Media = { type: 'image' | 'video'; src: string; span: string };
type Office = { key: 'emaar' | 'sector15'; mapQuery: string; media: Media[] };

// Bento layout (2 cols on mobile, 4 on desktop, 3 rows):
//   [ hero 2×2 ][ tall 1×2 ][ small ]
//   [         ][          ][ small ]
//   [ wide 2×1 ][ wide 2×1          ]
const HERO = 'col-span-2 row-span-2';
const TALL = 'col-span-1 row-span-2';
const SMALL = 'col-span-1 row-span-1';
const WIDE = 'col-span-2 md:col-span-2 row-span-1';

const OFFICES: Office[] = [
  {
    key: 'emaar',
    mapQuery: 'Tower B, Emaar Digital Greens, Golf Course Extension Road, Sector 61, Gurugram, Haryana 122098',
    media: [
      { type: 'image', src: '/assets/emaardigital/2.webp', span: HERO },
      { type: 'image', src: '/assets/emaardigital/1.webp', span: TALL },
      { type: 'video', src: '/assets/emaardigital/4.mp4', span: SMALL },
      { type: 'image', src: '/assets/emaardigital/3.webp', span: SMALL },
      { type: 'image', src: '/assets/emaardigital/5.webp', span: WIDE },
      { type: 'image', src: '/assets/emaardigital/6.webp', span: WIDE },
    ],
  },
  {
    key: 'sector15',
    mapQuery: '745-P, Sector 15, Gurugram, Haryana 122001',
    media: [
      { type: 'image', src: '/assets/sector15off/1.webp', span: HERO },
      { type: 'image', src: '/assets/sector15off/2.webp', span: TALL },
      { type: 'image', src: '/assets/sector15off/5.webp', span: SMALL },
      { type: 'image', src: '/assets/sector15off/3.webp', span: SMALL },
      { type: 'image', src: '/assets/sector15off/4.webp', span: WIDE },
      { type: 'image', src: '/assets/sector15off/6.webp', span: WIDE },
    ],
  },
];

export function GurgaonOfficeGallery() {
  const { t } = useI18n();
  const [active, setActive] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);

  const office = OFFICES[active];
  const media = office.media;
  const k = `workspace_gallery.offices.${office.key}`;
  const officeName = t(`${k}.name`);
  const photoCount = media.filter(m => m.type === 'image').length;
  const videoCount = media.length - photoCount;

  const close = useCallback(() => setSelected(null), []);
  const step = useCallback((d: number) => setSelected(s => (s === null ? s : (s + d + media.length) % media.length)), [media.length]);

  useEffect(() => {
    if (selected === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [selected, close, step]);

  const current = selected !== null ? media[selected] : null;

  return (
    <section className="section overflow-hidden relative">
      <div className="container mx-auto px-4">
        <div className="mb-10 text-center reveal">
          <span className="eyebrow" style={{ justifyContent: 'center' }}>{t('workspace_gallery.eyebrow')}</span>
          <h2>{t('workspace_gallery.title')}</h2>
          <p className="lead">{t('workspace_gallery.desc')}</p>
        </div>

        {/* Office switcher */}
        <div className="flex justify-center mb-8">
          <div
            role="tablist"
            aria-label={t('workspace_gallery.eyebrow')}
            className="inline-flex w-full max-w-xl rounded-full p-1.5 gap-1"
            style={{ background: '#f6f2ea', border: '1px solid var(--border, #ebe5d9)' }}
          >
            {OFFICES.map((o, i) => {
              const on = i === active;
              return (
                <button
                  key={o.key}
                  role="tab"
                  id={`office-tab-${o.key}`}
                  aria-selected={on}
                  aria-controls={`office-panel-${o.key}`}
                  onClick={() => { setActive(i); setSelected(null); }}
                  className="relative flex-1 rounded-full px-3 sm:px-5 py-2.5 text-left sm:text-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                  style={{ color: on ? '#fff' : 'var(--charcoal-700, #3a3328)' }}
                >
                  {on && (
                    <motion.span
                      layoutId="office-tab-pill"
                      className="absolute inset-0 rounded-full"
                      style={{ background: 'var(--charcoal-900, #1c1915)', boxShadow: '0 6px 18px rgba(28,25,21,.18)' }}
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    />
                  )}
                  <span className="relative block text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: on ? 'var(--gold, #c9a84c)' : 'var(--charcoal-500, #6e6452)' }}>
                    {t(`workspace_gallery.offices.${o.key}.tag`)}
                  </span>
                  <span className="relative block text-sm sm:text-[15px] font-semibold leading-tight mt-0.5">
                    {t(`workspace_gallery.offices.${o.key}.tab`)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={office.key}
            role="tabpanel"
            id={`office-panel-${office.key}`}
            aria-labelledby={`office-tab-${office.key}`}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            {/* Office info bar */}
            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-5 pb-5" style={{ borderBottom: '1px solid var(--border, #ebe5d9)' }}>
              <div className="min-w-0">
                <h3 className="text-xl md:text-2xl font-semibold m-0" style={{ color: 'var(--charcoal-900, #1c1915)' }}>{officeName}</h3>
                <p className="flex items-start gap-1.5 text-sm mt-1.5 mb-0" style={{ color: 'var(--charcoal-500, #6e6452)' }}>
                  <MapPin className="w-4 h-4 mt-0.5 shrink-0" style={{ color: 'var(--gold, #c9a84c)' }} />
                  <span>{t(`${k}.addr`)}</span>
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="text-xs uppercase tracking-[0.12em]" style={{ color: 'var(--charcoal-500, #6e6452)' }}>
                  {photoCount} {t('workspace_gallery.photos')}{videoCount ? ` · ${videoCount} ${t('workspace_gallery.video')}` : ''}
                </span>
                <a
                  className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition-colors hover:opacity-90"
                  style={{ border: '1px solid var(--charcoal-900, #1c1915)', color: 'var(--charcoal-900, #1c1915)' }}
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(office.mapQuery)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Navigation className="w-3.5 h-3.5" /> {t('workspace_gallery.directions')}
                </a>
              </div>
            </div>

            {/* Bento grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4 auto-rows-[150px] sm:auto-rows-[190px] md:auto-rows-[210px]">
              {media.map((m, i) => (
                <motion.button
                  type="button"
                  layoutId={`${office.key}-media-${i}`}
                  key={m.src}
                  className={`relative rounded-2xl overflow-hidden cursor-zoom-in group text-left ${m.span}`}
                  style={{ background: '#efe9de' }}
                  onClick={() => setSelected(i)}
                  aria-label={`${t('workspace_gallery.view')} ${officeName} ${i + 1}`}
                >
                  {m.type === 'video' ? (
                    <video src={m.src} className="w-full h-full object-cover" autoPlay muted loop playsInline preload="metadata" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={m.src}
                      alt={`${officeName} — ${t('workspace_gallery.alt')} ${i + 1}`}
                      loading={i < 2 ? 'eager' : 'lazy'}
                      decoding="async"
                      className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                    />
                  )}
                  <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-black/0 to-black/0 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                  <span className="pointer-events-none absolute right-3 bottom-3 w-9 h-9 rounded-full bg-white/90 text-neutral-900 flex items-center justify-center opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300 shadow-md">
                    <Expand className="w-4 h-4" />
                  </span>
                  {m.type === 'video' && (
                    <span className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/55 text-white text-[11px] font-medium px-2.5 py-1 backdrop-blur-sm">
                      <Play className="w-3 h-3 fill-current" /> {t('workspace_gallery.video')}
                    </span>
                  )}
                </motion.button>
              ))}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Lightbox */}
      <AnimatePresence>
        {current && selected !== null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex flex-col items-center justify-center p-4 md:p-10 bg-black/90 backdrop-blur-sm"
            onClick={close}
            role="dialog"
            aria-modal="true"
            aria-label={officeName}
            data-lenis-prevent
          >
            <div className="absolute top-0 inset-x-0 flex items-center justify-between px-4 md:px-8 py-4 text-white/85 text-sm" onClick={e => e.stopPropagation()}>
              <span className="font-medium">{officeName} <span className="text-white/50 ml-2">{selected + 1} / {media.length}</span></span>
              <button aria-label={t('workspace_gallery.close')} onClick={close} className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <motion.div
              layoutId={`${office.key}-media-${selected}`}
              className="relative w-full max-w-6xl h-[72vh] rounded-2xl overflow-hidden"
              onClick={e => e.stopPropagation()}
            >
              {current.type === 'video' ? (
                <video key={current.src} src={current.src} className="w-full h-full object-contain" autoPlay controls loop playsInline />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={current.src} src={current.src} alt={`${officeName} ${selected + 1}`} className="w-full h-full object-contain" />
              )}
            </motion.div>

            <button aria-label={t('workspace_gallery.prev')} onClick={e => { e.stopPropagation(); step(-1); }}
              className="absolute left-2 md:left-6 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors">
              <ChevronLeft className="w-6 h-6" />
            </button>
            <button aria-label={t('workspace_gallery.next')} onClick={e => { e.stopPropagation(); step(1); }}
              className="absolute right-2 md:right-6 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors">
              <ChevronRight className="w-6 h-6" />
            </button>

            {/* Thumbnails */}
            <div className="mt-4 flex gap-2 overflow-x-auto max-w-full px-1" onClick={e => e.stopPropagation()}>
              {media.map((m, i) => (
                <button key={m.src} onClick={() => setSelected(i)} aria-label={`${i + 1}`}
                  className={`relative shrink-0 w-16 h-11 md:w-20 md:h-14 rounded-md overflow-hidden transition-all ${i === selected ? 'ring-2 ring-[#c9a84c] opacity-100' : 'opacity-50 hover:opacity-80'}`}>
                  {m.type === 'video'
                    ? <span className="w-full h-full bg-neutral-800 flex items-center justify-center text-white"><Play className="w-4 h-4 fill-current" /></span>
                    // eslint-disable-next-line @next/next/no-img-element
                    : <img src={m.src} alt="" className="w-full h-full object-cover" />}
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
