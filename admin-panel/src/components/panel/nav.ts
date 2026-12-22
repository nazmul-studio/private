// The 23 sections of the admin panel, in sidebar order.
import {
  Activity,
  BarChart3,
  Bell,
  DatabaseBackup,
  FileText,
  FolderKanban,
  Home,
  Image,
  Inbox,
  LayoutDashboard,
  LayoutList,
  Mail,
  Menu,
  MonitorSmartphone,
  Palette,
  PanelBottom,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Type,
  User,
  type LucideIcon,
} from "lucide-react";

import type { SettingsId } from "./config";

export type PageId =
  | "dashboard"
  | "analytics"
  | "notifications"
  | "projects"
  | "blogs"
  | "messages"
  | "media"
  | "sections"
  | "security"
  | "backup"
  | "logs";

export type SectionId = PageId | SettingsId;

export interface NavItem {
  id: SectionId;
  label: string;
  hint: string;
  icon: LucideIcon;
}

const item = (id: SectionId, label: string, icon: LucideIcon, hint: string): NavItem => ({ id, label, icon, hint });

export const NAV: { title: string; items: NavItem[] }[] = [
  {
    title: "Overview",
    items: [
      item("dashboard", "Dashboard", LayoutDashboard, "Everything at a glance"),
      item("analytics", "Analytics", BarChart3, "Visitors, pages and devices"),
      item("notifications", "Notifications", Bell, "Alerts and what you are told about"),
    ],
  },
  {
    title: "Content",
    items: [
      item("projects", "Projects", FolderKanban, "Add, edit and order your work"),
      item("blogs", "Blogs", FileText, "Write and publish articles"),
      item("messages", "Messages", Inbox, "Messages from the contact form"),
      item("media", "Media library", Image, "Images, videos and documents"),
    ],
  },
  {
    title: "Pages",
    items: [
      item("home", "Home page", Home, "Hero and work sections"),
      item("about", "About page", User, "Introduction, services and photo"),
      item("contact", "Contact page", Mail, "Form fields, messages and protection"),
      item("navigation", "Navigation", Menu, "Menu items, logo and side panel"),
      item("footer", "Footer", PanelBottom, "Footer text, links and style"),
      item("sections", "Section order", LayoutList, "Show, hide and reorder sections"),
    ],
  },
  {
    title: "Appearance",
    items: [
      item("design", "Design", Palette, "Colors, fonts, layout and custom CSS"),
      item("typography", "Typography", Type, "Text sizes and styles"),
      item("animation", "Animation", Sparkles, "Motion across the site"),
      item("responsive", "Responsive", MonitorSmartphone, "Desktop, tablet and mobile"),
    ],
  },
  {
    title: "System",
    items: [
      item("seo", "SEO", Search, "Search results and sharing"),
      item("settings", "Site settings", Settings, "Name, email, status and error pages"),
      item("security", "Security", ShieldCheck, "Sign-ins, devices and history"),
      item("backup", "Backup & export", DatabaseBackup, "Copies of your content"),
      item("logs", "Logs & speed", Activity, "Errors and loading times"),
      item("adminui", "Admin appearance", SlidersHorizontal, "How this panel looks"),
    ],
  },
];

export const NAV_ITEMS: NavItem[] = NAV.flatMap((group) => group.items);

export function isSectionId(value: string | undefined): value is SectionId {
  return NAV_ITEMS.some((entry) => entry.id === value);
}
