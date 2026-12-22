// State of the admin panel design. Everything lives in memory: nothing is read
// from or written to the database.
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

import { ADMIN_DARK, ADMIN_LIGHT, DEFAULTS, type Row, type Value } from "./config";
import {
  BLOGS,
  MEDIA,
  MESSAGES,
  NOTICES,
  PROJECTS,
  SITE_SECTIONS,
  type Blog,
  type MediaItem,
  type Message,
  type Notice,
  type Project,
} from "./mock";
import type { SectionId } from "./nav";

type Setter<T> = (next: T | ((current: T) => T)) => void;

interface PanelState {
  section: SectionId;
  go: (section: SectionId, tab?: number) => void;
  tabs: Partial<Record<SectionId, number>>;
  setTab: (section: SectionId, tab: number) => void;
  values: Record<string, Value>;
  set: (key: string, value: Value) => void;
  reset: (keys: string[]) => void;
  changed: number;
  markSaved: () => void;
  projects: Project[];
  setProjects: Setter<Project[]>;
  blogs: Blog[];
  setBlogs: Setter<Blog[]>;
  messages: Message[];
  setMessages: Setter<Message[]>;
  media: MediaItem[];
  setMedia: Setter<MediaItem[]>;
  notices: Notice[];
  setNotices: Setter<Notice[]>;
  sections: { name: string; visible: boolean }[];
  setSections: Setter<{ name: string; visible: boolean }[]>;
}

const PanelContext = createContext<PanelState | null>(null);

export function PanelProvider({
  section,
  onSection,
  children,
}: {
  section: SectionId;
  onSection: (section: SectionId) => void;
  children: ReactNode;
}) {
  const [values, setValues] = useState<Record<string, Value>>(DEFAULTS);
  const [saved, setSaved] = useState<Record<string, Value>>(DEFAULTS);
  const [tabs, setTabs] = useState<Partial<Record<SectionId, number>>>({});
  const [projects, setProjects] = useState(PROJECTS);
  const [blogs, setBlogs] = useState(BLOGS);
  const [messages, setMessages] = useState(MESSAGES);
  const [media, setMedia] = useState(MEDIA);
  const [notices, setNotices] = useState(NOTICES);
  const [sections, setSections] = useState(SITE_SECTIONS);

  const set = useCallback((key: string, value: Value) => {
    setValues((current) => {
      // Switching the panel between dark and light swaps its six base colors.
      const preset = key === "adminui.mode" ? (value === "Light" ? ADMIN_LIGHT : ADMIN_DARK) : {};
      return { ...current, ...preset, [key]: value };
    });
  }, []);

  const reset = useCallback((keys: string[]) => {
    setValues((current) => {
      const next = { ...current };
      for (const key of keys) {
        const initial = DEFAULTS[key];
        if (initial !== undefined) next[key] = initial;
      }
      return next;
    });
  }, []);

  const setTab = useCallback((id: SectionId, tab: number) => setTabs((current) => ({ ...current, [id]: tab })), []);

  const go = useCallback(
    (id: SectionId, tab?: number) => {
      if (tab !== undefined) setTab(id, tab);
      onSection(id);
    },
    [onSection, setTab],
  );

  const changed = useMemo(
    () => Object.keys(values).filter((key) => JSON.stringify(values[key]) !== JSON.stringify(saved[key])).length,
    [values, saved],
  );

  const state: PanelState = {
    section,
    go,
    tabs,
    setTab,
    values,
    set,
    reset,
    changed,
    markSaved: () => setSaved(values),
    projects,
    setProjects,
    blogs,
    setBlogs,
    messages,
    setMessages,
    media,
    setMedia,
    notices,
    setNotices,
    sections,
    setSections,
  };

  return <PanelContext.Provider value={state}>{children}</PanelContext.Provider>;
}

export function usePanel(): PanelState {
  const state = useContext(PanelContext);
  if (!state) throw new Error("usePanel must be used inside PanelProvider");
  return state;
}

export const asText = (value: Value | undefined, fallback = ""): string =>
  typeof value === "string" ? value : typeof value === "number" ? String(value) : fallback;
export const asNumber = (value: Value | undefined, fallback = 0): number =>
  typeof value === "number" ? value : fallback;
export const asBool = (value: Value | undefined): boolean => value === true;
export const asRows = (value: Value | undefined): Row[] => (Array.isArray(value) ? value : []);

// Moves one entry of a list up or down, or to another index.
export function move<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return list;
  const next = [...list];
  const [entry] = next.splice(from, 1);
  if (entry === undefined) return list;
  next.splice(to, 0, entry);
  return next;
}
