import { useEffect, useRef } from "react";

/** Layered glass fins used as ambient background behind the application shell. */
export function GlassRibbon({ compact = false, ambient = false }: { compact?: boolean; ambient?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const count = compact ? 38 : ambient ? 48 : 66;
  useEffect(() => {
    const node = root.current;
    if (!node || typeof window.matchMedia !== "function") return;
    const fins = Array.from(node.children) as HTMLElement[];
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const start = performance.now();
    let frame = 0;
    let visible = true;
    let lastFrame = -Infinity;
    let scroll = window.scrollY;
    const draw = (time: number) => {
      const reduced = preference.matches;
      if (ambient && !reduced && time - lastFrame < 30) { frame = requestAnimationFrame(draw); return; }
      scroll += (window.scrollY - scroll) * (reduced ? 1 : 1 - Math.exp((lastFrame - time) / 80));
      lastFrame = time;
      const phase = reduced ? 0 : ambient ? (time - start) / 9000 : time / 3600;
      const turn = phase + (compact || ambient ? 0 : scroll / Math.max(1, window.innerHeight) * 1.7);
      fins.forEach((fin, index) => {
        const u = index / (count - 1);
        const angle = u * 415 - 28 + turn * 42;
        const y = Math.sin(u * Math.PI * 3.2 + turn) * 13;
        fin.style.transform = `translate(-50%, -50%) translateY(${y}%) rotateY(-31deg) rotateX(${angle}deg)`;
      });
      if (!reduced && visible) frame = requestAnimationFrame(draw);
    };
    const refresh = () => { cancelAnimationFrame(frame); if (visible) draw(performance.now()); };
    preference.addEventListener("change", refresh);
    const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([entry]) => { visible = entry?.isIntersecting ?? false; refresh(); });
    observer?.observe(node);
    draw(start);
    return () => { preference.removeEventListener("change", refresh); observer?.disconnect(); cancelAnimationFrame(frame); };
  }, [ambient, compact, count]);
  return <div className={`glass-ribbon${compact ? " compact" : ""}`} ref={root} aria-hidden="true">{Array.from({ length: count }, (_, index) => <i key={index} style={{ left: `${100 * index / (count - 1)}%` }} />)}</div>;
}
