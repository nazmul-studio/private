import { useEffect, useLayoutEffect, useRef, useState } from "react";

const TYPE_DELAY = 500;
const TYPE_STEP = 130;

// The name on one line, scaled so it spans the full width of its parent, written out
// letter by letter when the page opens and lit by a moving RGB light. An unseen copy of
// the full name keeps the size; the lit layers reach past it so tall strokes keep their colour.
export function FitName({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [count, setCount] = useState(0);

  useLayoutEffect(() => {
    const el = ref.current;
    const parent = el?.parentElement;
    if (!el || !parent) return;
    const fit = () => {
      el.style.fontSize = "100px";
      const width = el.getBoundingClientRect().width;
      const style = getComputedStyle(parent);
      const available =
        parent.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      if (width > 0) el.style.fontSize = `${(available / width) * 100}px`;
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(parent);
    void document.fonts.ready.then(fit);
    return () => observer.disconnect();
  }, [text]);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setCount(text.length);
      return;
    }
    setCount(0);
    const startAt = performance.now() + TYPE_DELAY;
    const timer = window.setInterval(() => {
      const typed = Math.floor((performance.now() - startAt) / TYPE_STEP);
      if (typed >= text.length) {
        setCount(text.length);
        window.clearInterval(timer);
      } else if (typed > 0) {
        setCount(typed);
      }
    }, TYPE_STEP / 2);
    return () => window.clearInterval(timer);
  }, [text]);

  const typed = text.slice(0, count);
  return (
    <span
      ref={ref}
      data-name-typed={count >= text.length ? "done" : "typing"}
      className="relative inline-block whitespace-nowrap text-[18vw]"
      aria-hidden="true"
    >
      <span className="invisible">{text}</span>
      <span className="rgb-text rgb-glow pointer-events-none absolute -inset-[0.4em] block p-[0.4em] text-left">
        {typed}
      </span>
      <span className="rgb-text absolute -inset-[0.4em] block p-[0.4em] text-left">{typed}</span>
    </span>
  );
}
