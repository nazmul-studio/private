import { useEffect, useRef, useState } from "react";

import { typedLabel } from "@/lib/content";

// Text that is typed out, letter by letter, the first time it scrolls into view.
// The whole text stays in the page (the untyped part is see-through), so the layout
// never moves and screen readers and search engines read it as usual.
export function Typed({ text: original, delay = 0 }: { text: string; delay?: number }) {
  const text = typedLabel(original);
  const ref = useRef<HTMLSpanElement>(null);
  const [count, setCount] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setCount(text.length);
      return;
    }
    setCount(0);
    let timer = 0;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        // Short labels type at a readable pace; long paragraphs finish within two seconds.
        const step = Math.max(10, Math.min(55, 2000 / Math.max(1, text.length)));
        const startAt = performance.now() + delay;
        timer = window.setInterval(() => {
          const typed = Math.floor((performance.now() - startAt) / step);
          if (typed >= text.length) {
            setCount(text.length);
            window.clearInterval(timer);
          } else if (typed > 0) {
            setCount(typed);
          }
        }, step);
      },
      { threshold: 0.1 },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      window.clearInterval(timer);
    };
  }, [text, delay]);

  const typing = count > 0 && count < text.length;
  return (
    <span ref={ref} data-typed={count >= text.length ? "done" : "typing"}>
      {text.slice(0, count)}
      {typing && (
        <span aria-hidden="true" className="relative">
          <span className="absolute top-[0.12em] bottom-[0.12em] left-0 w-px bg-current" />
        </span>
      )}
      <span className="opacity-0">{text.slice(count)}</span>
    </span>
  );
}
