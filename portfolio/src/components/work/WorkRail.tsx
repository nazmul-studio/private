import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Pause, Play } from "lucide-react";

import { Typed } from "@/components/site/Typed";
import { rollPeriod, rollProgress } from "@/components/work/roll";
import type { ProjectCard } from "@/lib/projects";

// Projects on a rail that rolls sideways on its own: out to the last project, back to
// the first, and again. Each tile turns in 3D as it passes the middle of the screen.
// It runs only while the section is on screen, waits while the mouse rests on a project,
// and has a button that stops it.
export function WorkRail({ projects }: { projects: ProjectCard[] }) {
  const wrapRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const elapsedRef = useRef(0);
  const hoverRef = useRef(false);
  const [travel, setTravel] = useState(0);
  const [playing, setPlaying] = useState(false);
  const canRoll = projects.length > 1;

  // Decided after mount: the server cannot read the visitor's motion setting.
  useEffect(() => {
    setPlaying(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const measure = () => setTravel(Math.max(0, track.scrollWidth - window.innerWidth));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [projects.length]);

  useEffect(() => {
    const wrap = wrapRef.current;
    const track = trackRef.current;
    if (!wrap || !track) return;
    const flat = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const period = rollPeriod(projects.length);

    const draw = () => {
      const progress = rollProgress(elapsedRef.current, period);
      track.dataset["progress"] = progress.toFixed(3);
      track.style.transform = `translate3d(${-progress * travel}px,0,0)`;
      if (barRef.current) barRef.current.style.transform = `scaleX(${progress})`;
      if (flat) return;
      const half = window.innerWidth / 2;
      for (const card of track.querySelectorAll<HTMLElement>("[data-tile]")) {
        const box = card.getBoundingClientRect();
        const offset = Math.max(-1.2, Math.min(1.2, (box.left + box.width / 2 - half) / window.innerWidth));
        const inner = card.firstElementChild;
        if (inner instanceof HTMLElement) {
          inner.style.transform = `rotateY(${offset * -32}deg) translateZ(${-Math.abs(offset) * 180}px)`;
        }
      }
    };
    draw();
    if (!playing || travel === 0) return;

    let visible = false;
    const visibility = new IntersectionObserver((entries) => {
      visible = entries[0]?.isIntersecting ?? false;
    });
    visibility.observe(wrap);

    let last = performance.now();
    let raf = requestAnimationFrame(function tick(now: number) {
      raf = requestAnimationFrame(tick);
      // Long gaps (a hidden tab) do not make the rail jump.
      const delta = Math.min(100, now - last);
      last = now;
      if (!visible || hoverRef.current) return;
      elapsedRef.current += delta;
      draw();
    });
    return () => {
      cancelAnimationFrame(raf);
      visibility.disconnect();
    };
  }, [travel, playing, projects.length]);

  return (
    <section id="work" ref={wrapRef} className="relative z-20 flex h-svh flex-col overflow-hidden bg-background">
      <div className="flex items-end justify-between px-4 pt-6 text-[11px] sm:px-6">
        <div>
          <p className="eyebrow">
            <Typed text="Selected work" />
          </p>
          <h2 className="font-display mt-1 text-4xl text-foreground sm:text-6xl">
            <Typed text="The work" delay={200} />
          </h2>
        </div>
        <div className="flex items-center gap-4">
          <p className="text-muted-foreground tabular-nums">
            {String(projects.length).padStart(2, "0")} projects
          </p>
          {canRoll && (
            <button
              type="button"
              onClick={() => setPlaying((value) => !value)}
              aria-label={playing ? "Pause projects" : "Play projects"}
              className="flex size-8 items-center justify-center rounded-full border border-foreground/25 text-foreground transition-colors hover:border-foreground/60"
            >
              {playing ? <Pause className="size-3" /> : <Play className="size-3" />}
            </button>
          )}
        </div>
      </div>

      {projects.length === 0 ? (
        <p className="m-auto max-w-sm px-6 text-center text-sm text-muted-foreground">
          New projects are being prepared. Check back soon.
        </p>
      ) : (
        <div className="flex min-h-0 flex-1 items-center [perspective:1400px]">
          <div
            ref={trackRef}
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") hoverRef.current = true;
            }}
            onPointerLeave={() => {
              hoverRef.current = false;
            }}
            className="flex w-max items-center gap-[6vw] px-[14vw] will-change-transform [transform-style:preserve-3d]"
          >
            {projects.map((project, index) => (
              <Tile key={project.id} project={project} index={index} />
            ))}
          </div>
        </div>
      )}

      <div className="mx-4 mb-6 h-px bg-border sm:mx-6">
        <div ref={barRef} className="h-px origin-left scale-x-0 bg-foreground" />
      </div>
    </section>
  );
}

function Tile({ project, index }: { project: ProjectCard; index: number }) {
  const body = (
    <>
      <div className="relative aspect-[4/3] overflow-hidden rounded-sm bg-card">
        {project.image_url !== "" && (
          <img
            src={project.image_url}
            alt={`${project.title} cover`}
            loading="lazy"
            className="size-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
          />
        )}
        <span className="absolute top-3 left-3 text-[11px] text-foreground tabular-nums mix-blend-difference">
          {String(index + 1).padStart(2, "0")}
        </span>
        {project.link_url !== "" && (
          <span className="absolute top-3 right-3 flex size-8 items-center justify-center rounded-full bg-foreground text-background opacity-0 transition-opacity duration-300 group-hover:opacity-100">
            <ArrowUpRight className="size-4" />
          </span>
        )}
      </div>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4">
        <h3 className="font-display truncate text-3xl text-foreground sm:text-5xl">{project.title}</h3>
        <p className="text-[11px] text-muted-foreground">
          {[project.category, project.year].filter((part) => part !== "").join(" · ")}
        </p>
      </div>
      {project.description !== "" && (
        <p className="mt-2 max-w-md text-xs leading-relaxed text-muted-foreground">{project.description}</p>
      )}
    </>
  );

  return (
    <article data-tile className="w-[78vw] shrink-0 sm:w-[min(52vw,44rem)] [transform-style:preserve-3d]">
      <div className="group transition-transform duration-150 ease-out will-change-transform">
        {project.link_url !== "" ? (
          <a href={project.link_url} target="_blank" rel="noreferrer" className="block">
            {body}
          </a>
        ) : (
          body
        )}
      </div>
    </article>
  );
}
