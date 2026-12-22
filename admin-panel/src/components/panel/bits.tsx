// Small building blocks shared by the admin panel pages.
import { ImagePlus, X } from "lucide-react";
import { useId, useState, type KeyboardEvent, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function PageHead({ title, desc, children }: { title: string; desc?: string; children?: ReactNode }) {
  return (
    <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <h1 className="font-display truncate leading-tight text-foreground" style={{ fontSize: "var(--p-heading)" }}>
          {title}
        </h1>
        {desc !== undefined && <p className="mt-1 text-sm text-muted-foreground">{desc}</p>}
      </div>
      {children !== undefined && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Card({ title, desc, action, children, className }: {
  title?: string;
  desc?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("panel-card min-w-0 p-(--p-card)", className)}>
      {(title !== undefined || action !== undefined) && (
        <div className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div className="min-w-0">
            {title !== undefined && <h2 className="truncate text-sm font-semibold text-foreground">{title}</h2>}
            {desc !== undefined && <p className="mt-0.5 text-xs text-muted-foreground">{desc}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Seg({ value, options, onChange, label }: {
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex max-w-full flex-wrap gap-1 rounded-lg bg-muted p-1">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={option === value}
          onClick={() => onChange(option)}
          className={cn(
            "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
            option === value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

const HEX = /^#[0-9a-f]{6}$/i;

export function ColorInput({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <label
        className="relative size-9 shrink-0 overflow-hidden rounded-md border border-border"
        style={{ backgroundColor: value }}
      >
        <span className="sr-only">{label} picker</span>
        <input
          type="color"
          value={HEX.test(value) ? value : "#000000"}
          onChange={(event) => onChange(event.target.value)}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
      </label>
      <Input
        aria-label={`${label} value`}
        value={value}
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
        className="w-36 font-mono text-xs"
      />
    </div>
  );
}

export function ImagePick({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  const id = useId();
  return (
    <div className="flex items-center gap-3">
      <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-md border border-dashed border-border bg-muted">
        {value === "" ? (
          <ImagePlus className="size-5 text-muted-foreground" aria-hidden />
        ) : (
          <img src={value} alt="" className="size-full object-cover" />
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline" size="sm">
          <label htmlFor={id} className="cursor-pointer">
            {value === "" ? "Choose image" : "Replace"}
          </label>
        </Button>
        <input
          id={id}
          type="file"
          accept="image/*"
          aria-label={label}
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onChange(URL.createObjectURL(file));
            event.target.value = "";
          }}
        />
        {value !== "" && (
          <Button variant="ghost" size="sm" onClick={() => onChange("")}>
            Remove
          </Button>
        )}
      </div>
    </div>
  );
}

export function TagInput({ value, onChange, label, placeholder }: {
  value: string[];
  onChange: (value: string[]) => void;
  label: string;
  placeholder: string;
}) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const tag = draft.trim();
    if (tag !== "" && !value.includes(tag)) onChange([...value, tag]);
    setDraft("");
  };
  const onKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      add();
    }
  };
  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {value.map((tag) => (
            <li key={tag} className="inline-flex items-center gap-1 rounded-full bg-muted py-1 pr-1 pl-2.5 text-xs text-foreground">
              {tag}
              <button
                type="button"
                aria-label={`Remove ${tag}`}
                onClick={() => onChange(value.filter((entry) => entry !== tag))}
                className="grid size-4 place-items-center rounded-full text-muted-foreground hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Input aria-label={label} value={draft} placeholder={placeholder} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} onBlur={add} />
    </div>
  );
}

// A plain bar chart: one bar per entry, tallest bar fills the height.
export function Bars({ data, unit = "", label }: { data: readonly (readonly [string, number])[]; unit?: string; label: string }) {
  const max = Math.max(...data.map(([, amount]) => amount), 1);
  return (
    <ul aria-label={label} className="flex h-44 items-end gap-1.5 sm:gap-3">
      {data.map(([name, amount]) => (
        <li key={name} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
          <span className="text-[10px] text-muted-foreground tabular-nums">
            {amount.toLocaleString("en")}
            {unit}
          </span>
          <span
            className="w-full max-w-10 rounded-t-sm bg-primary/80"
            style={{ height: `${Math.max((amount / max) * 100, 3)}%` }}
            aria-hidden
          />
          <span className="truncate text-[10px] text-muted-foreground">{name}</span>
        </li>
      ))}
    </ul>
  );
}

export function StatusDot({ tone }: { tone: "ok" | "warn" | "bad" | "idle" }) {
  const color = { ok: "bg-success", warn: "bg-warning", bad: "bg-destructive", idle: "bg-muted-foreground" }[tone];
  return <span className={cn("inline-block size-2 shrink-0 rounded-full", color)} aria-hidden />;
}

export function Pill({ children, tone = "idle" }: { children: ReactNode; tone?: "ok" | "warn" | "bad" | "idle" }) {
  const color = {
    ok: "bg-success/15 text-success",
    warn: "bg-warning/15 text-warning",
    bad: "bg-destructive/15 text-destructive",
    idle: "bg-muted text-muted-foreground",
  }[tone];
  return <span className={cn("inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium", color)}>{children}</span>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-md border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">{children}</p>;
}
