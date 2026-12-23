import * as Dialog from "@radix-ui/react-dialog";
import { ArrowUpRight, Pause, Play, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Typed } from "@/components/site/Typed";
import type { ProjectCard } from "@/lib/projects";

const visitClass =
  "inline-flex items-center gap-2 rounded-full bg-foreground px-5 py-2 text-xs font-medium text-background transition-opacity hover:opacity-80";

// Projects on a rail that can be swiped or scrolled by hand. It also moves on its own,
// and waits for a few seconds after the visitor touches it.
export function WorkRail({ projects }: { projects: ProjectCard[] }) {
  const wrapRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const holdRef = useRef(0);
  const hoverRef = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [open, setOpen] = useState<ProjectCard | null>(null);
  const canRoll = projects.length > 1;

  // Decided after mount: the server cannot read the visitor's motion setting.
  useEffect(() => {
    setPlaying(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  // The progress line and the 3D turn follow the scroll position, however it moved.
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const flat = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const draw = () => {
      const travel = track.scrollWidth - track.clientWidth;
      if (barRef.current) barRef.current.style.transform = `scaleX(${travel > 0 ? track.scrollLeft / travel : 0})`;
      if (flat) return;
      const half = window.innerWidth / 2;
      for (const card of track.querySelectorAll<HTMLElement>("[data-tile]")) {
        const box = card.getBoundingClientRect();
        const offset = Math.max(-1.2, Math.min(1.2, (box.left + box.width / 2 - half) / window.innerWidth));
        const inner = card.firstElementChild;
        if (inner instanceof HTMLElement) inner.style.transform = `perspective(1400px) rotateY(${offset * -24}deg)`;
      }
    };
    draw();
    track.addEventListener("scroll", draw, { passive: true });
    window.addEventListener("resize", draw);
    return () => {
      track.removeEventListener("scroll", draw);
      window.removeEventListener("resize", draw);
    };
  }, [projects.length]);

  useEffect(() => {
    const wrap = wrapRef.current;
    const track = trackRef.current;
    if (!wrap || !track || !playing || !canRoll || open) return;
    let visible = false;
    const visibility = new IntersectionObserver((entries) => {
      visible = entries[0]?.isIntersecting ?? false;
    });
    visibility.observe(wrap);

    let position = track.scrollLeft;
    let direction = 1;
    let last = performance.now();
    let raf = requestAnimationFrame(function tick(now: number) {
      raf = requestAnimationFrame(tick);
      const delta = Math.min(100, now - last);
      last = now;
      if (!visible || hoverRef.current || now < holdRef.current) {
        position = track.scrollLeft;
        return;
      }
      const travel = track.scrollWidth - track.clientWidth;
      position += direction * delta * 0.05;
      if (position >= travel) direction = -1;
      if (position <= 0) direction = 1;
      position = Math.max(0, Math.min(travel, position));
      track.scrollLeft = position;
    });
    return () => {
      cancelAnimationFrame(raf);
      visibility.disconnect();
    };
  }, [playing, canRoll, open, projects.length]);

  const hold = () => {
    holdRef.current = performance.now() + 4000;
  };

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
        <div
          ref={trackRef}
          onTouchStart={hold}
          onTouchMove={hold}
          onTouchEnd={hold}
          onPointerDown={hold}
          onWheel={hold}
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") hoverRef.current = true;
          }}
          onPointerLeave={() => {
            hoverRef.current = false;
          }}
          className="flex min-h-0 flex-1 items-center gap-[6vw] overflow-x-auto overscroll-x-contain px-[11vw] [scrollbar-width:none]"
        >
          {projects.map((project, index) => (
            <Tile key={project.id} project={project} index={index} onOpen={() => setOpen(project)} />
          ))}
        </div>
      )}

      <div className="mx-4 mb-6 h-px bg-border sm:mx-6">
        <div ref={barRef} className="h-px origin-left scale-x-0 bg-foreground" />
      </div>

      <Details project={open} onClose={() => setOpen(null)} />
    </section>
  );
}

function Visit({ url }: { url: string }) {
  if (!url.startsWith("https://")) return null;
  return (
    <a href={url} target="_blank" rel="noreferrer" className={visitClass}>
      Live Visit <ArrowUpRight className="size-4" />
    </a>
  );
}

function Tile({ project, index, onOpen }: { project: ProjectCard; index: number; onOpen: () => void }) {
  return (
    <article data-tile className="w-[78vw] shrink-0 sm:w-[min(52vw,44rem)]">
      <div className="group will-change-transform">
        <button type="button" onClick={onOpen} className="block w-full cursor-pointer text-left">
          <span className="relative block aspect-[4/3] overflow-hidden rounded-sm bg-card">
            {project.image_url !== "" && (
              <img
                src={project.image_url}
                alt={`${project.title} cover`}
                draggable={false}
                className="size-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
              />
            )}
            <span className="absolute top-3 left-3 text-[11px] text-foreground tabular-nums mix-blend-difference">
              {String(index + 1).padStart(2, "0")}
            </span>
          </span>
          <span className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4">
            <span className="font-display truncate text-3xl text-foreground sm:text-5xl">{project.title}</span>
            <span className="text-[11px] text-muted-foreground">
              {[project.category, project.year].filter((part) => part !== "").join(" · ")}
            </span>
          </span>
          {project.description !== "" && (
            <span className="mt-2 line-clamp-2 max-w-md text-xs leading-relaxed text-muted-foreground">
              {project.description}
            </span>
          )}
        </button>
        <div className="mt-4 flex items-center gap-4">
          <Visit url={project.link_url} />
          <button type="button" onClick={onOpen} className="text-xs text-foreground underline underline-offset-4">
            Details
          </button>
        </div>
      </div>
    </article>
  );
}

function Details({ project, onClose }: { project: ProjectCard | null; onClose: () => void }) {
  return (
    <Dialog.Root open={project !== null} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-background/80" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-x-3 top-1/2 z-50 mx-auto max-h-[88svh] max-w-2xl -translate-y-1/2 overflow-y-auto rounded-md border border-foreground/25 bg-background p-4 sm:p-6"
        >
          <Dialog.Close aria-label="Close" className="mb-3 ml-auto flex size-9 items-center justify-center text-foreground">
            <X className="size-6" />
          </Dialog.Close>
          {project && (
            <>
              {project.image_url !== "" && (
                <img src={project.image_url} alt={`${project.title} cover`} className="w-full rounded-sm" />
              )}
              <Dialog.Title className="font-display mt-4 text-4xl text-foreground">{project.title}</Dialog.Title>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {[project.category, project.year].filter((part) => part !== "").join(" · ")}
              </p>
              <p className="mt-4 text-sm leading-relaxed whitespace-pre-line text-foreground/85">{project.description}</p>
              <div className="mt-6">
                <Visit url={project.link_url} />
              </div>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
