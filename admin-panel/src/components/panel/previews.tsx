// Live previews shown above some settings groups. They read the panel's
// current values, so they change as the controls are moved.
import { Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

import { Seg } from "./bits";
import type { PreviewId } from "./config";
import { PROJECTS } from "./mock";
import { asBool, asNumber, asText, usePanel } from "./store";

const FAMILY: Record<string, string> = {
  Inter: "Inter, system-ui, sans-serif",
  "DM Serif Display": '"DM Serif Display", serif',
  "Great Vibes": '"Great Vibes", cursive',
  Georgia: "Georgia, serif",
  "System UI": "system-ui, sans-serif",
  "JetBrains Mono": "ui-monospace, monospace",
};
export const family = (name: string): string => FAMILY[name] ?? FAMILY["Inter"] ?? "sans-serif";

const EASE: Record<string, string> = {
  "Ease out": "cubic-bezier(0, 0, 0.2, 1)",
  "Ease in-out": "cubic-bezier(0.4, 0, 0.2, 1)",
  Linear: "linear",
  Spring: "cubic-bezier(0.34, 1.56, 0.64, 1)",
  "Expo out": "cubic-bezier(0.16, 1, 0.3, 1)",
};

const frame = "overflow-hidden rounded-md border border-border";

export function Preview({ id }: { id: PreviewId }) {
  switch (id) {
    case "hero":
      return <HeroPreview />;
    case "palette":
      return <PalettePreview />;
    case "type":
      return <TypePreview />;
    case "share":
      return <SharePreview />;
    case "anim":
      return <AnimPreview />;
    case "card":
      return <CardPreview />;
    case "device":
      return <DevicePreview />;
    case "button":
      return <ButtonPreview />;
  }
}

function HeroPreview() {
  const { values } = usePanel();
  const text = (key: string) => asText(values[`home.hero.${key}`]);
  const align = { Left: "text-left", Center: "text-center", Right: "text-right" }[text("align")] ?? "text-left";
  return (
    <div className={`${frame} flex min-h-52 flex-col justify-between p-5 ${align}`} style={{ backgroundColor: text("bg"), color: "#fff" }}>
      <div className="flex items-center justify-between text-[10px] tracking-widest uppercase opacity-70">
        <span>{text("title")}</span>
        <span>{text("location")}</span>
      </div>
      <div>
        <p className="text-[11px] opacity-70">
          {text("profession")} · {text("subtitle")}
        </p>
        <p className="mt-1 text-sm">{text("heading")}</p>
        <p className="mt-1 max-w-sm text-[11px] leading-relaxed opacity-70">{text("description")}</p>
        <p className="mt-2 truncate leading-none" style={{ fontFamily: family("Great Vibes"), fontSize: `${asNumber(values["home.hero.headingSize"], 120) / 2.4}px` }}>
          {text("name")}
        </p>
      </div>
    </div>
  );
}

function PalettePreview() {
  const { values } = usePanel();
  const swatches = [
    ["Primary", "design.primary"],
    ["Secondary", "design.secondary"],
    ["Accent", "design.accent"],
    ["Button", "design.button"],
    ["Hover", "design.hover"],
    ["Border", "design.border"],
  ] as const;
  return (
    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
      {swatches.map(([name, key]) => (
        <li key={key}>
          <div className="h-12 rounded-md border border-border" style={{ backgroundColor: asText(values[key]) }} />
          <p className="mt-1 truncate text-[11px] text-muted-foreground">{name}</p>
        </li>
      ))}
    </ul>
  );
}

function TypePreview() {
  const { values } = usePanel();
  const heading = family(asText(values["design.fontPrimary"]));
  const body = family(asText(values["design.font"]));
  const scale = (key: string, fallback: number) => `${Math.min(asNumber(values[key], fallback), 64)}px`;
  return (
    <div className={`${frame} space-y-2 p-5`} style={{ backgroundColor: asText(values["design.background"]), color: asText(values["type.color"]) }}>
      <p className="truncate leading-none" style={{ fontFamily: heading, fontSize: scale("type.h1", 72), color: asText(values["design.heading"]) }}>
        Heading one
      </p>
      <p className="truncate leading-tight" style={{ fontFamily: heading, fontSize: scale("type.h3", 36), color: asText(values["design.heading"]) }}>
        Heading three
      </p>
      <p
        style={{
          fontFamily: body,
          fontSize: `${asNumber(values["type.p"], 16)}px`,
          fontWeight: Number(asText(values["type.weight"], "400")),
          lineHeight: asNumber(values["type.lineHeight"], 1.5),
          letterSpacing: `${asNumber(values["type.letterSpacing"])}px`,
          wordSpacing: `${asNumber(values["type.wordSpacing"])}px`,
          opacity: asNumber(values["type.opacity"], 100) / 100,
          textTransform: asText(values["type.transform"]).toLowerCase() as "none" | "uppercase" | "lowercase" | "capitalize",
          textAlign: asText(values["type.align"]).toLowerCase() as "left" | "center" | "right",
          textDecoration: asText(values["type.decoration"]).toLowerCase(),
          textShadow: asBool(values["type.shadow"]) ? `0 2px ${asNumber(values["type.shadowBlur"])}px ${asText(values["type.shadowColor"])}` : "none",
        }}
      >
        Brand identities, websites and digital products for founders and growing teams.
      </p>
    </div>
  );
}

function SharePreview() {
  const { values } = usePanel();
  const title = asText(values["seo.title"]);
  const description = asText(values["seo.description"]);
  const address = asText(values["seo.canonical"]) || "https://yourdomain.com";
  const image = asText(values["seo.og"]);
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className={`${frame} p-4`}>
        <p className="mb-2 text-[10px] tracking-widest text-muted-foreground uppercase">Search result</p>
        <p className="truncate text-xs text-muted-foreground">{address}</p>
        <p className="mt-0.5 truncate text-base text-primary">{title}</p>
        <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{description}</p>
      </div>
      <div className={frame}>
        <div className="grid aspect-[1.91/1] place-items-center bg-muted text-xs text-muted-foreground">
          {image === "" ? "Share image" : <img src={image} alt="" className="size-full object-cover" />}
        </div>
        <div className="p-3">
          <p className="truncate text-sm font-medium text-foreground">{title}</p>
          <p className="truncate text-xs text-muted-foreground">{description}</p>
        </div>
      </div>
    </div>
  );
}

function AnimPreview() {
  const { values } = usePanel();
  const [run, setRun] = useState(0);
  const enabled = asBool(values["anim.enabled"]);
  const distance = 8 + asNumber(values["anim.intensity"], 60) * 0.5;
  return (
    <div className={`${frame} grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 p-5`}>
      <div className="overflow-hidden">
        <p
          key={run}
          className="font-display text-3xl text-foreground"
          style={
            enabled
              ? {
                  animation: `panel-rise ${asNumber(values["anim.duration"], 900)}ms ${EASE[asText(values["anim.easing"])] ?? "ease-out"} ${asNumber(values["anim.delay"])}ms both`,
                  ["--panel-rise" as string]: `${distance}px`,
                }
              : undefined
          }
        >
          Selected work
        </p>
        <p className="mt-1 text-xs text-muted-foreground">{enabled ? "Press play to see the timing." : "Animations are turned off."}</p>
      </div>
      <Button variant="outline" size="sm" disabled={!enabled} onClick={() => setRun((count) => count + 1)}>
        <Play /> Play
      </Button>
    </div>
  );
}

function CardPreview() {
  const { values } = usePanel();
  const sample = PROJECTS[0];
  if (!sample) return null;
  const layout = asText(values["home.work.layout"]);
  const radius = `${asNumber(values["home.work.radius"], 4)}px`;
  const image = (
    <img
      src={sample.image}
      alt=""
      className="w-full object-cover"
      style={{ aspectRatio: asText(values["home.work.ratio"], "4 / 3"), borderRadius: radius }}
    />
  );
  return (
    <div className={`${frame} grid place-items-center bg-black p-5`}>
      <div
        className={layout === "Side by side" ? "grid w-full max-w-md grid-cols-2 items-center gap-4" : "relative w-full max-w-64"}
        style={{ border: asBool(values["home.work.border"]) ? "1px solid #3a3a3a" : "none", borderRadius: radius }}
      >
        {image}
        <div className={layout === "Overlay text" ? "absolute inset-x-0 bottom-0 bg-linear-to-t from-black/80 to-transparent p-3" : "p-2"}>
          <p className="truncate text-sm text-white">{sample.title}</p>
          <p className="truncate text-[11px] text-white/60">
            {sample.category} · {sample.year}
          </p>
        </div>
      </div>
    </div>
  );
}

const WIDTHS: Record<string, number> = { Desktop: 1280, Tablet: 768, Mobile: 390 };

function DevicePreview() {
  const [device, setDevice] = useState("Desktop");
  const [space, setSpace] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const width = WIDTHS[device] ?? 1280;
  const height = device === "Desktop" ? 800 : device === "Tablet" ? 1024 : 780;

  useEffect(() => {
    const node = box.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => entry && setSpace(entry.contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const scale = space === 0 ? 0 : Math.min(space / width, 560 / height, 1);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Seg label="Device" value={device} options={["Desktop", "Tablet", "Mobile"]} onChange={setDevice} />
        <span className="text-xs text-muted-foreground tabular-nums">
          {width} × {height}px
        </span>
      </div>
      <div ref={box} className="grid place-items-center rounded-md bg-muted p-0 sm:p-3">
        {scale > 0 && (
          <div className={`${frame} bg-black`} style={{ width: width * scale, height: height * scale }}>
            <iframe
              title={`Site preview, ${device}`}
              srcDoc={`<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;background:#101010;color:#fafafa;font-family:system-ui;padding:40px"><p>INDEPENDENT SAMPLE PREVIEW</p><h1 style="font-size:64px">Design that feels different.</h1><p>A preview canvas only. No live website is connected.</p><div style="display:flex;flex-wrap:wrap;gap:20px;margin-top:60px"><div style="background:#c8f169;color:#101010;padding:60px">Selected work</div><div style="background:#282828;padding:60px">About the studio</div></div></body></html>`}
              sandbox=""
              loading="lazy"
              style={{ width, height, transform: `scale(${scale})`, transformOrigin: "0 0", border: 0 }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function ButtonPreview() {
  const { values } = usePanel();
  const size = { Small: "8px 16px", Medium: "11px 22px", Large: "15px 30px" }[asText(values["contact.btnSize"])] ?? "11px 22px";
  return (
    <div className={`${frame} grid place-items-center bg-black p-6`}>
      <span
        className="text-center text-sm font-medium"
        style={{
          backgroundColor: asText(values["contact.btnColor"]),
          color: asText(values["contact.btnText"]),
          borderRadius: `${asNumber(values["contact.btnRadius"], 999)}px`,
          padding: size,
          width: asBool(values["contact.btnFull"]) ? "100%" : "auto",
        }}
      >
        {asText(values["contact.btnLabel"])}
      </span>
    </div>
  );
}
