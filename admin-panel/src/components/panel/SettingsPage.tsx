// Renders one settings section of the panel from its description in config.ts.
import { ArrowDown, ArrowUp, GripVertical, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

import { Card, ColorInput, ImagePick, PageHead, Seg } from "./bits";
import { SETTINGS, fieldKeys, type Col, type Field, type Row, type SettingsId } from "./config";
import { NAV_ITEMS } from "./nav";
import { Preview } from "./previews";
import { asBool, asNumber, asRows, asText, move, usePanel } from "./store";

export function SettingsPage({ id }: { id: SettingsId }) {
  const { tabs, setTab, reset } = usePanel();
  const pages = SETTINGS[id];
  const active = Math.min(tabs[id] ?? 0, pages.length - 1);
  const page = pages[active];
  const entry = NAV_ITEMS.find((item) => item.id === id);

  return (
    <div className="space-y-(--p-gap)">
      <PageHead title={entry?.label ?? "Settings"} {...(entry ? { desc: entry.hint } : {})} />

      {pages.length > 1 && (
        <div role="tablist" aria-label="Settings groups" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
          {pages.map((tab, index) => (
            <button
              key={tab.label}
              type="button"
              role="tab"
              aria-selected={index === active}
              onClick={() => setTab(id, index)}
              className={cn(
                "shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors",
                index === active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {page?.groups.map((group) => (
        <Card
          key={group.title}
          title={group.title}
          {...(group.desc !== undefined ? { desc: group.desc } : {})}
          action={
            group.fields.length > 0 ? (
              <Button variant="ghost" size="sm" onClick={() => reset(fieldKeys(group.fields))}>
                <RotateCcw /> Reset
              </Button>
            ) : undefined
          }
        >
          {group.preview !== undefined && (
            <div className={group.fields.length > 0 ? "mb-5" : ""}>
              <Preview id={group.preview} />
            </div>
          )}
          <div className="divide-y divide-border">
            {group.fields.map((field) => (
              <FieldRow key={field.k} field={field} />
            ))}
          </div>
        </Card>
      ))}
    </div>
  );
}

function FieldRow({ field }: { field: Field }) {
  const wide = field.t === "textarea" || field.t === "code" || field.t === "rows" || field.t === "gradient";
  return (
    <div
      className={cn(
        "grid gap-2 py-3 first:pt-0 last:pb-0",
        wide ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] sm:items-center sm:gap-6",
      )}
    >
      <div className="min-w-0">
        <p className="text-sm text-foreground">{field.l}</p>
        {field.t === "toggle" && field.hint !== undefined && <p className="text-xs text-muted-foreground">{field.hint}</p>}
      </div>
      <div className={cn("min-w-0", !wide && "sm:justify-self-end", (field.t === "text" || field.t === "range" || field.t === "select") && "sm:w-full")}>
        <Control field={field} />
      </div>
    </div>
  );
}

function Control({ field }: { field: Field }) {
  const { values, set } = usePanel();

  switch (field.t) {
    case "text":
      return (
        <Input
          aria-label={field.l}
          value={asText(values[field.k])}
          placeholder={field.ph ?? ""}
          onChange={(event) => set(field.k, event.target.value)}
        />
      );
    case "textarea":
      return <Textarea aria-label={field.l} rows={3} value={asText(values[field.k])} onChange={(event) => set(field.k, event.target.value)} />;
    case "code":
      return (
        <Textarea
          aria-label={field.l}
          rows={7}
          spellCheck={false}
          value={asText(values[field.k])}
          placeholder={field.ph ?? ""}
          onChange={(event) => set(field.k, event.target.value)}
          className="font-mono text-xs leading-relaxed"
        />
      );
    case "color":
      return <ColorInput label={field.l} value={asText(values[field.k])} onChange={(value) => set(field.k, value)} />;
    case "range": {
      const value = asNumber(values[field.k], field.d);
      return (
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <Slider
            aria-label={field.l}
            value={[value]}
            min={field.min}
            max={field.max}
            step={field.step}
            onValueChange={([next]) => next !== undefined && set(field.k, next)}
          />
          <span className="w-16 text-right text-xs text-muted-foreground tabular-nums">
            {Number.isInteger(value) ? value : value.toFixed(2)}
            {field.unit}
          </span>
        </div>
      );
    }
    case "select":
      return (
        <Select value={asText(values[field.k])} onValueChange={(value) => set(field.k, value)}>
          <SelectTrigger aria-label={field.l}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {field.o.map((option) => (
              <SelectItem key={option} value={option}>
                {option}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    case "seg":
      return <Seg label={field.l} value={asText(values[field.k])} options={field.o} onChange={(value) => set(field.k, value)} />;
    case "toggle":
      return <Switch aria-label={field.l} checked={asBool(values[field.k])} onCheckedChange={(value) => set(field.k, value)} />;
    case "image":
      return <ImagePick label={field.l} value={asText(values[field.k])} onChange={(value) => set(field.k, value)} />;
    case "gradient": {
      const from = asText(values[`${field.k}.from`]);
      const to = asText(values[`${field.k}.to`]);
      const angle = asNumber(values[`${field.k}.angle`], field.angle);
      return (
        <div className="space-y-3">
          <div className="h-12 rounded-md border border-border" style={{ backgroundImage: `linear-gradient(${angle}deg, ${from}, ${to})` }} />
          <div className="flex flex-wrap items-center gap-3">
            <ColorInput label="Gradient start" value={from} onChange={(value) => set(`${field.k}.from`, value)} />
            <ColorInput label="Gradient end" value={to} onChange={(value) => set(`${field.k}.to`, value)} />
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <Slider aria-label="Gradient angle" value={[angle]} min={0} max={360} step={5} onValueChange={([next]) => next !== undefined && set(`${field.k}.angle`, next)} />
            <span className="w-16 text-right text-xs text-muted-foreground tabular-nums">{angle}°</span>
          </div>
        </div>
      );
    }
    case "rows":
      return <RowsEditor label={field.l} cols={field.cols} add={field.add} rows={asRows(values[field.k])} onChange={(rows) => set(field.k, rows)} />;
  }
}

function RowsEditor({ label, cols, add, rows, onChange }: {
  label: string;
  cols: Col[];
  add: string;
  rows: Row[];
  onChange: (rows: Row[]) => void;
}) {
  const [dragging, setDragging] = useState<number | null>(null);
  const patch = (index: number, key: string, value: string | boolean) =>
    onChange(rows.map((row, at) => (at === index ? { ...row, [key]: value } : row)));
  const blank = (): Row =>
    Object.fromEntries(cols.map((col) => [col.key, col.kind === "toggle" ? true : col.kind === "select" ? (col.o?.[0] ?? "") : ""]));

  return (
    <div className="space-y-2">
      <ul aria-label={label} className="space-y-2">
        {rows.map((row, index) => (
          <li
            key={index}
            draggable
            onDragStart={() => setDragging(index)}
            onDragEnd={() => setDragging(null)}
            onDragOver={(event) => event.preventDefault()}
            onDrop={() => {
              if (dragging !== null) onChange(move(rows, dragging, index));
              setDragging(null);
            }}
            className={cn(
              "grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2 rounded-md border border-border bg-background/40 p-2",
              dragging === index && "opacity-50",
            )}
          >
            <GripVertical className="mt-2.5 hidden size-4 cursor-grab text-muted-foreground sm:block" aria-hidden />
            <div className="col-start-2 grid min-w-0 grid-cols-1 gap-2 sm:auto-cols-fr sm:grid-flow-col">
              {cols.map((col) => {
                const value = row[col.key];
                if (col.kind === "toggle") {
                  return (
                    <label key={col.key} className="flex h-9 items-center gap-2 text-xs text-muted-foreground">
                      <Switch checked={value === true} onCheckedChange={(next) => patch(index, col.key, next)} />
                      {col.label}
                    </label>
                  );
                }
                if (col.kind === "select") {
                  return (
                    <Select key={col.key} value={typeof value === "string" ? value : ""} onValueChange={(next) => patch(index, col.key, next)}>
                      <SelectTrigger aria-label={`${col.label}, row ${index + 1}`}>
                        <SelectValue placeholder={col.label} />
                      </SelectTrigger>
                      <SelectContent>
                        {(col.o ?? []).map((option) => (
                          <SelectItem key={option} value={option}>
                            {option}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  );
                }
                return (
                  <Input
                    key={col.key}
                    aria-label={`${col.label}, row ${index + 1}`}
                    placeholder={col.label}
                    value={typeof value === "string" ? value : ""}
                    onChange={(event) => patch(index, col.key, event.target.value)}
                  />
                );
              })}
            </div>
            <div className="flex shrink-0 gap-0.5">
              <Button variant="ghost" size="icon-sm" aria-label={`Move row ${index + 1} up`} disabled={index === 0} onClick={() => onChange(move(rows, index, index - 1))}>
                <ArrowUp />
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label={`Move row ${index + 1} down`} disabled={index === rows.length - 1} onClick={() => onChange(move(rows, index, index + 1))}>
                <ArrowDown />
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label={`Delete row ${index + 1}`} onClick={() => onChange(rows.filter((_, at) => at !== index))}>
                <Trash2 />
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <Button variant="outline" size="sm" onClick={() => onChange([...rows, blank()])}>
        <Plus /> {add}
      </Button>
    </div>
  );
}
