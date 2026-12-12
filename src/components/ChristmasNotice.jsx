import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Gift, X } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { getChristmasNoticeText, isChristmasNoticeActive } from '@/lib/christmasNotice';

const DISMISS_KEY = 'hkd-christmas-notice-2026-dismissed';

function readDismissed() {
  try {
    return window.sessionStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

// Smal stripe øverst på siden. Høyden legges i CSS-variabelen --announcement-h,
// slik at den faste headeren og sideinnholdet flyttes ned tilsvarende.
export function ChristmasBanner() {
  const { language } = useLanguage();
  const [visible, setVisible] = useState(() => isChristmasNoticeActive() && !readDismissed());
  const ref = useRef(null);
  const text = getChristmasNoticeText(language);

  useLayoutEffect(() => {
    const root = document.documentElement;
    if (!visible || !ref.current) {
      root.style.setProperty('--announcement-h', '0px');
      return undefined;
    }
    const update = () => root.style.setProperty('--announcement-h', `${ref.current?.offsetHeight || 0}px`);
    update();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    observer?.observe(ref.current);
    window.addEventListener('resize', update);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [visible, language]);

  useEffect(() => () => document.documentElement.style.setProperty('--announcement-h', '0px'), []);

  if (!visible) return null;

  const dismiss = () => {
    try {
      window.sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignorer
    }
    setVisible(false);
  };

  return (
    <div
      ref={ref}
      role="region"
      aria-label="Julefrist"
      className="fixed top-0 left-0 right-0 z-[60] bg-primary text-white"
    >
      <div className="relative flex items-center justify-center gap-2 px-10 py-2 max-w-[1600px] mx-auto text-center text-xs sm:text-sm font-medium leading-snug">
        <Gift className="w-4 h-4 shrink-0 hidden sm:block" aria-hidden="true" />
        <p>{text.banner}</p>
        <button
          type="button"
          onClick={dismiss}
          aria-label={text.close}
          title={text.close}
          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

// Kort merknad i handlekurven (skuffen og /cart).
export function ChristmasCartNote({ className = '' }) {
  const { language } = useLanguage();
  if (!isChristmasNoticeActive()) return null;
  const text = getChristmasNoticeText(language);
  return (
    <div className={`flex items-start gap-2 rounded-xl bg-terracotta/10 border border-terracotta/20 p-3 text-xs text-onyx leading-snug ${className}`}>
      <Gift className="w-4 h-4 shrink-0 text-terracotta mt-0.5" aria-hidden="true" />
      <p>{text.cart}</p>
    </div>
  );
}
