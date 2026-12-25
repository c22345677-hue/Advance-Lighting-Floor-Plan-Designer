import { useEffect, useRef, useState } from 'react';
import { usePhone } from './phone';

/** Fewer sections than this are quicker to scroll through. */
const WORTH_IT = 4;

/** Phones: the names of a long panel's sections in a row over it; a tap goes to one. `of` changes with the panel's content. */
export function SectionNav({ of }: { of: string }) {
  const phone = usePhone();
  const nav = useRef<HTMLElement>(null);
  const [names, setNames] = useState<string[]>([]);
  const [at, setAt] = useState(0);
  const body = () => nav.current?.nextElementSibling as HTMLElement | null;
  const titles = () => [...(body()?.querySelectorAll<HTMLElement>('.section > .section-title') ?? [])];
  useEffect(() => {
    const el = body();
    if (!phone || !el) return;
    const read = () => {
      const now = titles().map((t) => t.firstChild?.textContent?.trim() ?? '');
      setNames((was) => (was.join('\n') === now.join('\n') ? was : now));
    };
    const scrolled = () => {
      const top = el.getBoundingClientRect().top + 40;
      const end = el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
      const seen = titles().filter((t) => end || t.getBoundingClientRect().top <= top).length;
      setAt(Math.max(0, seen - 1));
    };
    read();
    scrolled();
    const changes = new MutationObserver(read);
    changes.observe(el, { childList: true, subtree: true });
    el.addEventListener('scroll', scrolled, { passive: true });
    return () => {
      changes.disconnect();
      el.removeEventListener('scroll', scrolled);
    };
  }, [phone, of]);
  useEffect(() => {
    const row = nav.current;
    const chip = row?.children[at] as HTMLElement | undefined;
    if (row && chip) row.scrollTo({ left: chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2, behavior: 'smooth' });
  }, [at, names]);
  const go = (i: number) => {
    const el = body();
    const title = titles()[i];
    if (el && title) el.scrollTo({ top: el.scrollTop + title.getBoundingClientRect().top - el.getBoundingClientRect().top - 12, behavior: 'smooth' });
  };
  return (
    <nav ref={nav} className="section-nav" aria-label="Sections" hidden={!phone || names.length < WORTH_IT}>
      {names.map((n, i) => (
        <button key={`${i}-${n}`} className={i === at ? 'on' : ''} aria-current={i === at || undefined} onClick={() => go(i)}>
          {n}
        </button>
      ))}
    </nav>
  );
}
