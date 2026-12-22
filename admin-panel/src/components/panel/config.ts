// Every settings control of the admin panel, described as data. The pages are
// rendered from this list, and the global search reads it too.
import { SITE } from "./profile";

export type Row = Record<string, string | boolean>;
export type Value = string | number | boolean | Row[];

export interface Col {
  key: string;
  label: string;
  kind: "text" | "toggle" | "select";
  o?: readonly string[];
}

export type PreviewId = "hero" | "palette" | "type" | "share" | "anim" | "card" | "device" | "button";

export type Field =
  | { t: "text" | "textarea" | "code"; k: string; l: string; d: string; ph?: string }
  | { t: "color"; k: string; l: string; d: string }
  | { t: "range"; k: string; l: string; d: number; min: number; max: number; step: number; unit: string }
  | { t: "select" | "seg"; k: string; l: string; d: string; o: readonly string[] }
  | { t: "toggle"; k: string; l: string; d: boolean; hint?: string }
  | { t: "image"; k: string; l: string; d: string }
  | { t: "rows"; k: string; l: string; d: Row[]; cols: Col[]; add: string }
  | { t: "gradient"; k: string; l: string; from: string; to: string; angle: number };

export interface Group {
  title: string;
  desc?: string;
  preview?: PreviewId;
  fields: Field[];
}

export interface Tab {
  label: string;
  groups: Group[];
}

const tx = (k: string, l: string, d = "", ph?: string): Field =>
  ph === undefined ? { t: "text", k, l, d } : { t: "text", k, l, d, ph };
const ta = (k: string, l: string, d = ""): Field => ({ t: "textarea", k, l, d });
const code = (k: string, l: string, d = "", ph?: string): Field =>
  ph === undefined ? { t: "code", k, l, d } : { t: "code", k, l, d, ph };
const c = (k: string, l: string, d: string): Field => ({ t: "color", k, l, d });
const r = (k: string, l: string, d: number, min: number, max: number, unit = "px", step = 1): Field => ({
  t: "range",
  k,
  l,
  d,
  min,
  max,
  step,
  unit,
});
const sel = (k: string, l: string, d: string, o: readonly string[]): Field => ({ t: "select", k, l, d, o });
const seg = (k: string, l: string, d: string, o: readonly string[]): Field => ({ t: "seg", k, l, d, o });
const tg = (k: string, l: string, d: boolean, hint?: string): Field =>
  hint === undefined ? { t: "toggle", k, l, d } : { t: "toggle", k, l, d, hint };
const img = (k: string, l: string): Field => ({ t: "image", k, l, d: "" });
const rows = (k: string, l: string, cols: Col[], d: Row[], add: string): Field => ({ t: "rows", k, l, d, cols, add });
const col = (key: string, label: string): Col => ({ key, label, kind: "text" });
const colT = (key: string, label: string): Col => ({ key, label, kind: "toggle" });
const colS = (key: string, label: string, o: readonly string[]): Col => ({ key, label, kind: "select", o });

export const FONTS = ["Inter", "DM Serif Display", "Great Vibes", "Georgia", "System UI", "JetBrains Mono"] as const;
const WEIGHTS = ["300", "400", "500", "600", "700"] as const;
const ALIGN = ["Left", "Center", "Right"] as const;
const EASING = ["Ease out", "Ease in-out", "Linear", "Spring", "Expo out"] as const;
const DEVICES = ["Desktop", "Tablet", "Mobile"] as const;

export const ADMIN_DARK = {
  "adminui.bg": "#0a0a0a",
  "adminui.sidebar": "#0f0f0f",
  "adminui.header": "#0a0a0a",
  "adminui.card": "#141414",
  "adminui.text": "#fafafa",
  "adminui.border": "#262626",
} as const;

export const ADMIN_LIGHT = {
  "adminui.bg": "#f5f5f2",
  "adminui.sidebar": "#ecece8",
  "adminui.header": "#f5f5f2",
  "adminui.card": "#ffffff",
  "adminui.text": "#141414",
  "adminui.border": "#dcdcd6",
} as const;

export type SettingsId =
  | "design"
  | "typography"
  | "home"
  | "about"
  | "navigation"
  | "contact"
  | "footer"
  | "animation"
  | "responsive"
  | "seo"
  | "settings"
  | "adminui";

export const SETTINGS: Record<SettingsId, Tab[]> = {
  design: [
    {
      label: "Colors",
      groups: [
        {
          title: "Brand colors",
          desc: "Pick with the swatch or type a HEX, RGB or HSL value.",
          preview: "palette",
          fields: [
            c("design.primary", "Primary color", "#ffffff"),
            c("design.secondary", "Secondary color", "#383838"),
            c("design.accent", "Accent color", "#7c5cff"),
            c("design.button", "Button color", "#ffffff"),
            c("design.hover", "Hover color", "#d4d4d4"),
            c("design.border", "Border color", "#2a2a2a"),
          ],
        },
        {
          title: "Background & text",
          fields: [
            c("design.background", "Background color", "#000000"),
            c("design.text", "Text color", "#f2f2f2"),
            c("design.heading", "Heading color", "#ffffff"),
            { t: "gradient", k: "design.gradient", l: "Gradient", from: "#ff5a5f", to: "#5b6cff", angle: 90 },
            r("design.opacity", "Opacity", 100, 0, 100, "%"),
            r("design.transparency", "Panel transparency", 0, 0, 100, "%"),
          ],
        },
        {
          title: "Dark & light mode",
          fields: [
            seg("design.mode", "Default mode", "Dark", ["Dark", "Light", "Follow device"]),
            tg("design.modeSwitch", "Let visitors switch mode", false),
            c("design.dark.bg", "Dark mode background", "#000000"),
            c("design.dark.text", "Dark mode text", "#ffffff"),
            c("design.light.bg", "Light mode background", "#fafaf7"),
            c("design.light.text", "Light mode text", "#111111"),
          ],
        },
      ],
    },
    {
      label: "Fonts",
      groups: [
        {
          title: "Font families",
          preview: "type",
          fields: [
            sel("design.font", "Global font family", "Inter", FONTS),
            sel("design.fontPrimary", "Primary font (headings)", "DM Serif Display", FONTS),
            sel("design.fontSecondary", "Secondary font (accents)", "Great Vibes", FONTS),
            sel("design.weight", "Font weight", "400", WEIGHTS),
            r("design.textSize", "Global text size", 16, 12, 22),
          ],
        },
      ],
    },
    {
      label: "Layout",
      groups: [
        {
          title: "Spacing & shape",
          fields: [
            r("design.spacing", "Global spacing", 100, 60, 160, "%", 5),
            r("design.radius", "Border radius", 10, 0, 32),
            sel("design.shadow", "Shadow", "None", ["None", "Soft", "Medium", "Strong", "Glow"]),
            c("design.shadowColor", "Shadow color", "#000000"),
          ],
        },
        {
          title: "Width & layout",
          fields: [
            seg("design.width", "Website width", "Full width", ["Full width", "Boxed"]),
            r("design.maxWidth", "Maximum content width", 1280, 960, 1920, "px", 20),
            sel("design.layout", "Global layout", "Edge to edge", ["Edge to edge", "Centered", "Split", "Magazine"]),
          ],
        },
      ],
    },
    {
      label: "Motion",
      groups: [
        {
          title: "Animation & transitions",
          fields: [
            r("design.animSpeed", "Global animation speed", 1, 0.25, 2, "×", 0.05),
            r("design.transition", "Transition duration", 300, 0, 1200, "ms", 50),
            sel("design.transitionEase", "Transition easing", "Ease out", EASING),
          ],
        },
      ],
    },
    {
      label: "Custom CSS",
      groups: [
        {
          title: "Custom CSS editor",
          desc: "Added after the site's own styles.",
          fields: [code("design.css", "CSS", "", "/* .hero-title { letter-spacing: -0.02em; } */")],
        },
      ],
    },
  ],

  typography: [
    {
      label: "Sizes",
      groups: [
        {
          title: "Text sizes",
          preview: "type",
          fields: [
            r("type.global", "Global font size", 16, 12, 22),
            r("type.h1", "Heading H1", 72, 28, 160),
            r("type.h2", "Heading H2", 48, 24, 120),
            r("type.h3", "Heading H3", 36, 20, 96),
            r("type.h4", "Heading H4", 28, 16, 72),
            r("type.h5", "Heading H5", 22, 14, 48),
            r("type.h6", "Heading H6", 18, 12, 36),
            r("type.p", "Paragraph font size", 16, 12, 24),
            r("type.nav", "Navigation font size", 14, 10, 24),
            r("type.button", "Button font size", 14, 10, 22),
            r("type.footer", "Footer font size", 12, 10, 20),
          ],
        },
      ],
    },
    {
      label: "Devices",
      groups: [
        {
          title: "Responsive typography",
          fields: [
            tg("type.responsive", "Scale text smoothly between screen sizes", true),
            r("type.desktop", "Desktop font size", 16, 12, 22),
            r("type.tablet", "Tablet font size", 15, 12, 22),
            r("type.mobile", "Mobile font size", 14, 12, 22),
          ],
        },
      ],
    },
    {
      label: "Style",
      groups: [
        {
          title: "Text style",
          fields: [
            sel("type.weight", "Font weight", "400", WEIGHTS),
            r("type.lineHeight", "Line height", 1.5, 1, 2.4, "", 0.05),
            r("type.letterSpacing", "Letter spacing", 0, -4, 12, "px", 0.5),
            r("type.wordSpacing", "Word spacing", 0, -4, 16, "px", 0.5),
            seg("type.align", "Text alignment", "Left", ALIGN),
            seg("type.transform", "Text transform", "None", ["None", "Uppercase", "Lowercase", "Capitalize"]),
            seg("type.decoration", "Text decoration", "None", ["None", "Underline", "Line-through"]),
            c("type.color", "Text color", "#f2f2f2"),
            r("type.opacity", "Text opacity", 100, 0, 100, "%"),
            tg("type.shadow", "Text shadow", false),
            c("type.shadowColor", "Text shadow color", "#000000"),
            r("type.shadowBlur", "Text shadow blur", 8, 0, 40),
          ],
        },
      ],
    },
    {
      label: "Sections",
      groups: [
        {
          title: "Individual section typography",
          desc: "Override the global text style for one section.",
          fields: [
            rows(
              "type.sections",
              "Section overrides",
              [col("section", "Section"), colS("font", "Font", FONTS), col("size", "Size"), colS("weight", "Weight", WEIGHTS)],
              [
                { section: "Hero name", font: "Great Vibes", size: "120px", weight: "400" },
                { section: "Menu panel", font: "Inter", size: "40px", weight: "500" },
                { section: "Project titles", font: "DM Serif Display", size: "32px", weight: "400" },
              ],
              "Add section override",
            ),
          ],
        },
      ],
    },
  ],

  home: [
    {
      label: "Hero section",
      groups: [
        {
          title: "Hero content",
          preview: "hero",
          fields: [
            tx("home.hero.title", "Hero title", "Portfolio"),
            tx("home.hero.heading", "Main heading", "Designer & Developer"),
            tx("home.hero.subtitle", "Subtitle", SITE.company),
            tx("home.hero.name", "Name", SITE.name),
            tx("home.hero.profession", "Profession", SITE.role),
            tx("home.hero.location", "Location", SITE.city),
            ta("home.hero.description", "Description", SITE.intro),
          ],
        },
        {
          title: "Images & background",
          fields: [
            img("home.hero.profile", "Profile image"),
            img("home.hero.bgImage", "Hero background image"),
            c("home.hero.bg", "Hero background color", "#000000"),
          ],
        },
        {
          title: "Size & position",
          fields: [
            r("home.hero.height", "Hero height", 100, 50, 120, "vh"),
            r("home.hero.width", "Hero width", 100, 60, 100, "%"),
            r("home.hero.headingSize", "Heading size", 120, 40, 220),
            r("home.hero.textSize", "Text size", 14, 10, 24),
            seg("home.hero.align", "Text alignment", "Left", ALIGN),
            sel("home.hero.position", "Text position", "Bottom left", [
              "Top left",
              "Top right",
              "Center",
              "Bottom left",
              "Bottom right",
            ]),
          ],
        },
        {
          title: "Hero animation",
          fields: [
            tg("home.hero.anim", "Hero animation", true, "Tile portrait, squiggles and rising text"),
            tg("home.hero.typing", "Typing animation", true),
            r("home.hero.animSpeed", "Animation speed", 1, 0.25, 2, "×", 0.05),
            r("home.hero.animDelay", "Animation delay", 200, 0, 2000, "ms", 50),
            tg("home.hero.visible", "Show the hero section", true),
          ],
        },
      ],
    },
    {
      label: "Work section",
      groups: [
        {
          title: "Section content",
          fields: [
            tx("home.work.title", "Section title", "Selected work"),
            ta("home.work.description", "Section description", "A few recent projects, in no particular order."),
            c("home.work.bg", "Section background", "#000000"),
            r("home.work.height", "Section height", 90, 40, 120, "vh"),
            r("home.work.spacing", "Section spacing", 96, 0, 240),
          ],
        },
        {
          title: "Project cards",
          preview: "card",
          fields: [
            r("home.work.cardSize", "Project card size", 420, 220, 720),
            r("home.work.imageSize", "Project image size", 100, 50, 100, "%"),
            sel("home.work.ratio", "Project image ratio", "4 / 3", ["1 / 1", "4 / 3", "3 / 2", "16 / 9", "3 / 4"]),
            sel("home.work.layout", "Project card layout", "Image on top", ["Image on top", "Overlay text", "Side by side"]),
            tg("home.work.border", "Project card border", false),
            r("home.work.radius", "Project card radius", 4, 0, 40),
            sel("home.work.hover", "Card hover effect", "3D tilt", ["None", "Lift", "Zoom image", "3D tilt", "Glow"]),
          ],
        },
        {
          title: "Scrolling & order",
          fields: [
            tg("home.work.scrollAnim", "Project scroll animation", true),
            tg("home.work.horizontal", "Horizontal scroll", true),
            r("home.work.scrollSpeed", "Horizontal scroll speed", 1, 0.25, 3, "×", 0.05),
            tg("home.work.snap", "Snap to each card", false),
            sel("home.work.order", "Project order", "Manual order", ["Manual order", "Newest first", "Oldest first", "Featured first"]),
            r("home.work.featured", "Featured projects shown", 3, 0, 8, ""),
            tg("home.work.visible", "Show the work section", true),
          ],
        },
      ],
    },
  ],

  about: [
    {
      label: "Content",
      groups: [
        {
          title: "Text",
          fields: [
            tx("about.title", "About page title", "About"),
            tx("about.heading", "About heading", "A designer who also writes the code."),
            ta("about.intro", "Personal introduction", SITE.intro),
            ta(
              "about.description",
              "About description",
              "I work with founders and small teams on identities, websites and products, and stay involved from the first sketch to launch day.",
            ),
          ],
        },
        {
          title: "Services",
          desc: "Drag to reorder, or use the arrows.",
          fields: [
            rows(
              "about.services",
              "Services",
              [col("title", "Service"), col("text", "Short description")],
              [
                { title: "Brand identity", text: "Logos, type and colour systems" },
                { title: "Web design", text: "Marketing sites and portfolios" },
                { title: "Development", text: "Fast, accessible front ends" },
                { title: "Product design", text: "Interfaces for apps and tools" },
              ],
              "Add service",
            ),
          ],
        },
      ],
    },
    {
      label: "Image",
      groups: [
        {
          title: "Profile image",
          fields: [
            img("about.image", "Profile image"),
            seg("about.imagePosition", "Image position", "Right", ["Left", "Right", "Top"]),
            r("about.imageSize", "Image size", 40, 20, 60, "%"),
            sel("about.imageRatio", "Image ratio", "3 / 4", ["1 / 1", "3 / 4", "4 / 5", "2 / 3"]),
            r("about.imageRadius", "Image border radius", 4, 0, 200),
            tg("about.grayscale", "Grayscale effect", true),
            r("about.grayscaleAmount", "Grayscale amount", 100, 0, 100, "%"),
          ],
        },
      ],
    },
    {
      label: "Style",
      groups: [
        {
          title: "Colors & text",
          fields: [
            c("about.bg", "About section background", "#000000"),
            c("about.text", "About text color", "#e5e5e5"),
            r("about.headingSize", "Heading size", 56, 24, 120),
            r("about.pSize", "Paragraph size", 16, 12, 24),
            r("about.lineHeight", "Line height", 1.6, 1, 2.4, "", 0.05),
            tg("about.visible", "Show the About page", true),
          ],
        },
      ],
    },
  ],

  navigation: [
    {
      label: "Menu",
      groups: [
        {
          title: "Navigation menu editor",
          desc: "Add, rename, hide, delete and reorder menu items.",
          fields: [
            rows(
              "nav.items",
              "Menu items",
              [col("label", "Label"), col("link", "Link"), colT("visible", "Show")],
              [
                { label: "Home", link: "/", visible: true },
                { label: "About", link: "/about", visible: true },
                { label: "Projects", link: "/#work", visible: true },
                { label: "Blogs", link: "/blogs", visible: true },
                { label: "Contact", link: "/contact", visible: true },
              ],
              "Add navigation item",
            ),
          ],
        },
        {
          title: "Logo",
          fields: [
            img("nav.logo", "Logo upload"),
            r("nav.logoSize", "Logo size", 24, 12, 72),
            seg("nav.logoPosition", "Logo position", "Left", ALIGN),
          ],
        },
      ],
    },
    {
      label: "Style",
      groups: [
        {
          title: "Menu style",
          fields: [
            r("nav.fontSize", "Navigation font size", 40, 12, 80),
            c("nav.color", "Navigation font color", "#ffffff"),
            c("nav.hover", "Navigation hover color", "#a3a3a3"),
            r("nav.spacing", "Navigation spacing", 20, 0, 64),
            c("nav.bg", "Menu background color", "#000000"),
            r("nav.width", "Menu width", 420, 240, 720),
            r("nav.height", "Menu height", 100, 40, 100, "vh"),
            sel("nav.animation", "Menu animation", "Slide in", ["Slide in", "Fade", "Reveal", "None"]),
          ],
        },
        {
          title: "Side panel",
          fields: [
            seg("nav.side", "Panel side", "Right", ["Left", "Right"]),
            tg("nav.divider", "Divider line", true),
            tg("nav.glow", "Soft glow on menu text", true),
            r("nav.overlay", "Menu overlay opacity", 60, 0, 100, "%"),
          ],
        },
      ],
    },
    {
      label: "Behaviour",
      groups: [
        {
          title: "Mobile navigation",
          fields: [
            sel("nav.mobileStyle", "Mobile menu style", "Full screen panel", ["Full screen panel", "Bottom sheet", "Dropdown"]),
            tg("nav.mobileIcons", "Icons only in the mobile top bar", true),
            r("nav.mobileFont", "Mobile menu font size", 32, 14, 56),
          ],
        },
        {
          title: "Visibility",
          fields: [
            tg("nav.sticky", "Sticky navigation", true, "Keep the top bar in view while scrolling"),
            tg("nav.visible", "Show the navigation", true),
          ],
        },
      ],
    },
  ],

  contact: [
    {
      label: "Content",
      groups: [
        {
          title: "Heading & messages",
          fields: [
            tx("contact.heading", "Contact heading", "Let's work together"),
            ta("contact.description", "Contact description", "Tell me a little about the project and I'll reply within two working days."),
            ta("contact.success", "Success message", "Thanks — your message is on its way. I'll be in touch soon."),
            ta("contact.error", "Error message", "The message could not be sent. Please try again in a moment."),
          ],
        },
      ],
    },
    {
      label: "Form fields",
      groups: [
        {
          title: "Form field management",
          desc: "Add custom fields, rename them, and choose which are required.",
          fields: [
            rows(
              "contact.fields",
              "Fields",
              [
                col("label", "Label"),
                colS("type", "Type", ["Text", "Email", "Phone", "Long text", "Dropdown", "Checkbox"]),
                colT("required", "Required"),
                colT("enabled", "Show"),
              ],
              [
                { label: "Name", type: "Text", required: true, enabled: true },
                { label: "Email", type: "Email", required: true, enabled: true },
                { label: "Company", type: "Text", required: false, enabled: true },
                { label: "Budget", type: "Dropdown", required: false, enabled: true },
                { label: "Message", type: "Long text", required: true, enabled: true },
              ],
              "Add custom field",
            ),
            rows(
              "contact.budgets",
              "Budget options",
              [col("label", "Option")],
              [{ label: "Under $2k" }, { label: "$2k – $5k" }, { label: "$5k – $10k" }, { label: "$10k+" }],
              "Add budget option",
            ),
          ],
        },
      ],
    },
    {
      label: "Style",
      groups: [
        {
          title: "Inputs",
          fields: [
            c("contact.inputBg", "Input background color", "#0d0d0d"),
            c("contact.inputText", "Input text color", "#ffffff"),
            c("contact.inputBorder", "Input border color", "#333333"),
            r("contact.inputFont", "Input font size", 15, 12, 22),
            r("contact.inputHeight", "Input height", 44, 32, 72),
            r("contact.inputWidth", "Input width", 100, 40, 100, "%"),
            r("contact.textarea", "Textarea size", 6, 3, 14, " rows"),
          ],
        },
        {
          title: "Button",
          preview: "button",
          fields: [
            tx("contact.btnLabel", "Button label", "Send message"),
            c("contact.btnColor", "Button color", "#ffffff"),
            c("contact.btnText", "Button text color", "#000000"),
            r("contact.btnRadius", "Button radius", 999, 0, 999),
            seg("contact.btnSize", "Button size", "Medium", ["Small", "Medium", "Large"]),
            tg("contact.btnFull", "Full-width button", false),
          ],
        },
      ],
    },
    {
      label: "Protection",
      groups: [
        {
          title: "Validation & spam",
          fields: [
            tg("contact.enabled", "Contact form enabled", true),
            tg("contact.validate", "Form validation", true, "Check fields before a message is sent"),
            tg("contact.validateEmail", "Check that the email looks real", true),
            r("contact.minLength", "Minimum message length", 10, 0, 200, " chars"),
            r("contact.maxLength", "Maximum message length", 2000, 200, 5000, " chars", 100),
            sel("contact.spam", "Spam protection", "Hidden trap field", ["Off", "Hidden trap field", "Captcha", "Both"]),
          ],
        },
      ],
    },
  ],

  footer: [
    {
      label: "Content",
      groups: [
        {
          title: "Footer content",
          fields: [
            img("footer.logo", "Footer logo"),
            ta("footer.description", "Footer description", "Independent designer and developer."),
            tx("footer.copyright", "Copyright text", "© 2026 Nazmul Hasan. All rights reserved."),
            tx("footer.email", "Email address", "hello@example.com"),
            tx("footer.location", "Location", SITE.city),
          ],
        },
        {
          title: "Links",
          fields: [
            rows(
              "footer.social",
              "Social media links",
              [colS("platform", "Platform", ["Instagram", "LinkedIn", "GitHub", "Behance", "Dribbble", "X", "Facebook", "YouTube"]), col("url", "Link")],
              [
                { platform: "Instagram", url: "" },
                { platform: "LinkedIn", url: "" },
                { platform: "GitHub", url: "" },
              ],
              "Add social link",
            ),
            rows(
              "footer.links",
              "Footer custom links",
              [col("label", "Label"), col("url", "Link")],
              [
                { label: "Privacy", url: "/privacy" },
                { label: "Contact", url: "/contact" },
              ],
              "Add custom link",
            ),
          ],
        },
      ],
    },
    {
      label: "Style",
      groups: [
        {
          title: "Footer style",
          fields: [
            c("footer.bg", "Footer background color", "#000000"),
            c("footer.text", "Footer text color", "#9a9a9a"),
            r("footer.fontSize", "Footer font size", 12, 10, 20),
            r("footer.padding", "Footer padding", 32, 0, 120),
            r("footer.height", "Footer height", 120, 48, 400),
            seg("footer.align", "Footer alignment", "Left", ALIGN),
            tg("footer.visible", "Show the footer", true),
          ],
        },
      ],
    },
  ],

  animation: [
    {
      label: "Global",
      groups: [
        {
          title: "Motion settings",
          preview: "anim",
          fields: [
            tg("anim.enabled", "Animations enabled", true, "Turn every animation on the site on or off"),
            tg("anim.reduced", "Reduced motion support", true, "Calm the site for visitors who ask for less motion"),
            r("anim.duration", "Animation duration", 900, 100, 3000, "ms", 50),
            r("anim.delay", "Animation delay", 0, 0, 2000, "ms", 50),
            sel("anim.easing", "Animation easing", "Ease out", EASING),
            r("anim.intensity", "Animation intensity", 60, 0, 100, "%"),
          ],
        },
      ],
    },
    {
      label: "Effects",
      groups: [
        {
          title: "Page & content",
          fields: [
            tg("anim.hero", "Hero animation", true),
            tg("anim.textReveal", "Text reveal animation", true),
            tg("anim.typing", "Typing animation", true),
            tg("anim.scroll", "Scroll animation", true),
            tg("anim.card", "Project card animation", true),
            tg("anim.hover", "Hover animation", true),
            tg("anim.page", "Page transition", false),
            tg("anim.loading", "Loading animation", false),
          ],
        },
        {
          title: "Cursor & depth",
          fields: [
            tg("anim.cursor", "Cursor animation", false),
            tg("anim.magnetic", "Magnetic cursor effect", false),
            tg("anim.ripple", "Cursor ripple effect", false),
            tg("anim.tilt", "3D tilt effect", true),
          ],
        },
      ],
    },
  ],

  responsive: [
    {
      label: "Preview",
      groups: [
        {
          title: "Device preview",
          desc: "The live site at desktop, tablet and mobile widths.",
          preview: "device",
          fields: [],
        },
      ],
    },
    {
      label: "Breakpoints",
      groups: [
        {
          title: "Custom breakpoints",
          fields: [
            rows(
              "resp.breakpoints",
              "Breakpoints",
              [col("name", "Name"), col("min", "From width")],
              [
                { name: "Mobile", min: "0px" },
                { name: "Tablet", min: "640px" },
                { name: "Desktop", min: "1024px" },
                { name: "Wide", min: "1440px" },
              ],
              "Add breakpoint",
            ),
          ],
        },
        {
          title: "Font sizes per device",
          fields: [
            r("resp.fontDesktop", "Desktop font size", 16, 12, 22),
            r("resp.fontTablet", "Tablet font size", 15, 12, 22),
            r("resp.fontMobile", "Mobile font size", 14, 12, 22),
          ],
        },
      ],
    },
    {
      label: "Layout",
      groups: [
        {
          title: "Sections & spacing",
          fields: [
            seg("resp.device", "Editing for", "Desktop", DEVICES),
            r("resp.sectionWidth", "Section width", 100, 50, 100, "%"),
            r("resp.sectionHeight", "Section height", 100, 40, 120, "vh"),
            r("resp.padDesktop", "Container padding — desktop", 48, 0, 160),
            r("resp.padTablet", "Container padding — tablet", 32, 0, 120),
            r("resp.padMobile", "Container padding — mobile", 16, 0, 64),
            r("resp.gapDesktop", "Spacing between sections — desktop", 120, 0, 320),
            r("resp.gapTablet", "Spacing between sections — tablet", 88, 0, 240),
            r("resp.gapMobile", "Spacing between sections — mobile", 56, 0, 160),
          ],
        },
        {
          title: "Responsive layout editor",
          fields: [
            r("resp.colsDesktop", "Columns — desktop", 3, 1, 6, ""),
            r("resp.colsTablet", "Columns — tablet", 2, 1, 4, ""),
            r("resp.colsMobile", "Columns — mobile", 1, 1, 2, ""),
            sel("resp.position", "Element position on mobile", "Stacked", ["Stacked", "Side by side", "Overlapping"]),
          ],
        },
      ],
    },
    {
      label: "Elements",
      groups: [
        {
          title: "Element visibility",
          desc: "Choose where each part of the site is shown.",
          fields: [
            rows(
              "resp.elements",
              "Elements",
              [col("element", "Element"), colT("desktop", "Desktop"), colT("tablet", "Tablet"), colT("mobile", "Mobile")],
              [
                { element: "Hero squiggles", desktop: true, tablet: true, mobile: false },
                { element: "Local clock", desktop: true, tablet: true, mobile: false },
                { element: "Intro paragraph", desktop: true, tablet: true, mobile: true },
                { element: "Work section", desktop: true, tablet: true, mobile: true },
              ],
              "Add element",
            ),
          ],
        },
        {
          title: "Mobile navigation & images",
          fields: [
            sel("resp.mobileNav", "Mobile navigation", "Icon top bar", ["Icon top bar", "Bottom bar", "Hidden until scroll"]),
            tg("resp.images", "Serve smaller images on small screens", true),
            tg("resp.lazy", "Load images only when they come into view", true),
            r("resp.quality", "Mobile image quality", 75, 30, 100, "%"),
          ],
        },
      ],
    },
  ],

  seo: [
    {
      label: "General",
      groups: [
        {
          title: "Search & sharing",
          preview: "share",
          fields: [
            tx("seo.title", "Website title", "Nazmul Hasan — Designer & Developer"),
            ta("seo.description", "Meta description", "Portfolio of Nazmul Hasan: brand identities, websites and digital products."),
            tx("seo.keywords", "Meta keywords", "designer, developer, portfolio, Dhaka"),
            tx("seo.canonical", "Canonical URL", "", "https://yourdomain.com"),
            img("seo.favicon", "Favicon upload"),
            img("seo.og", "Open Graph image"),
          ],
        },
      ],
    },
    {
      label: "Pages",
      groups: [
        {
          title: "Page-specific SEO",
          fields: [
            rows(
              "seo.pages",
              "Pages",
              [col("page", "Page"), col("title", "Title"), col("description", "Description"), colT("index", "Index")],
              [
                { page: "/", title: "Nazmul Hasan — Designer & Developer", description: "Portfolio home", index: true },
                { page: "/about", title: "About — Nazmul Hasan", description: "Who I am and what I do", index: true },
                { page: "/blogs", title: "Blogs — Nazmul Hasan", description: "Notes on design and code", index: true },
                { page: "/contact", title: "Contact — Nazmul Hasan", description: "Start a project", index: true },
              ],
              "Add page",
            ),
          ],
        },
        {
          title: "Blog & project SEO",
          fields: [
            tx("seo.blogTemplate", "Blog title pattern", "{title} — Blog — Nazmul Hasan"),
            tx("seo.projectTemplate", "Project title pattern", "{title} — Work — Nazmul Hasan"),
            tg("seo.blogImage", "Use the blog cover as its share image", true),
            tg("seo.projectImage", "Use the project thumbnail as its share image", true),
          ],
        },
      ],
    },
    {
      label: "Crawling",
      groups: [
        {
          title: "Indexing settings",
          fields: [
            tg("seo.index", "Let search engines list this site", true),
            tg("seo.sitemap", "Sitemap", true, "Keep a list of pages for search engines"),
            code("seo.robots", "Robots.txt", "User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /panel"),
          ],
        },
        {
          title: "Google",
          fields: [
            tx("seo.gsc", "Google Search Console verification code", "", "google-site-verification=…"),
            tx("seo.ga", "Google Analytics measurement ID", "", "G-XXXXXXXXXX"),
          ],
        },
      ],
    },
  ],

  settings: [
    {
      label: "General",
      groups: [
        {
          title: "Website",
          fields: [
            tx("site.name", "Website name", SITE.name),
            tx("site.url", "Website URL", "", "https://yourdomain.com"),
            img("site.logo", "Website logo"),
            img("site.favicon", "Website favicon"),
            sel("site.language", "Default language", "English", ["English", "বাংলা"]),
            sel("site.timezone", "Timezone", SITE.timeZone, ["Asia/Dhaka", "UTC", "Europe/London", "America/New_York", "Asia/Dubai"]),
            sel("site.dateFormat", "Date format", "22 Dec 2026", ["22 Dec 2026", "Dec 22, 2026", "22/12/2026", "2026-12-22"]),
          ],
        },
        {
          title: "Email settings",
          fields: [
            tx("site.email", "Send notifications to", "", "you@example.com"),
            tx("site.sender", "Sender name", SITE.name),
            tx("site.replyTo", "Reply-to address", "", "hello@yourdomain.com"),
          ],
        },
        {
          title: "Social media links",
          fields: [
            rows(
              "site.social",
              "Social media links",
              [colS("platform", "Platform", ["Instagram", "LinkedIn", "GitHub", "Behance", "Dribbble", "X", "Facebook", "YouTube"]), col("url", "Link")],
              [
                { platform: "LinkedIn", url: "" },
                { platform: "GitHub", url: "" },
              ],
              "Add social link",
            ),
          ],
        },
      ],
    },
    {
      label: "Status",
      groups: [
        {
          title: "Website status",
          fields: [
            seg("site.status", "Website status", "Online", ["Online", "Offline"]),
            sel("site.visibility", "Website visibility", "Public", ["Public", "Password protected", "Private"]),
            tg("site.maintenance", "Maintenance mode", false, "Visitors see a short notice instead of the site"),
            ta("site.maintenanceText", "Maintenance message", "Back soon — a few things are being polished."),
            tg("site.comingSoon", "Coming soon mode", false),
            tx("site.launch", "Launch date", "", "2027-01-15"),
          ],
        },
      ],
    },
    {
      label: "Error pages",
      groups: [
        {
          title: "Custom 404 page",
          fields: [
            tx("site.404title", "404 title", "Page not found"),
            ta("site.404text", "404 message", "The page you're looking for doesn't exist or has been moved."),
            tx("site.404button", "404 button label", "Go home"),
          ],
        },
        {
          title: "Custom error messages",
          fields: [
            ta("site.errorText", "General error message", "Something went wrong on our end. Please try again."),
            ta("site.offlineText", "No connection message", "You appear to be offline."),
          ],
        },
      ],
    },
  ],

  adminui: [
    {
      label: "Theme",
      groups: [
        {
          title: "Admin colors",
          desc: "These change this panel right away.",
          fields: [
            seg("adminui.mode", "Admin mode", "Dark", ["Dark", "Light"]),
            c("adminui.accent", "Theme / accent color", "#c8f169"),
            c("adminui.bg", "Background color", ADMIN_DARK["adminui.bg"]),
            c("adminui.sidebar", "Sidebar color", ADMIN_DARK["adminui.sidebar"]),
            c("adminui.header", "Header color", ADMIN_DARK["adminui.header"]),
            c("adminui.card", "Dashboard card color", ADMIN_DARK["adminui.card"]),
            c("adminui.text", "Text color", ADMIN_DARK["adminui.text"]),
            c("adminui.border", "Border color", ADMIN_DARK["adminui.border"]),
            c("adminui.icon", "Icon color", "#8a8a8a"),
          ],
        },
      ],
    },
    {
      label: "Layout",
      groups: [
        {
          title: "Sidebar & header",
          fields: [
            r("adminui.sidebarWidth", "Sidebar width", 256, 200, 340, "px", 4),
            tg("adminui.collapsed", "Sidebar collapsed", false, "Show icons only"),
            r("adminui.headerHeight", "Header height", 60, 48, 84),
            seg("adminui.density", "Layout density", "Comfortable", ["Compact", "Comfortable", "Spacious"]),
            r("adminui.spacing", "Spacing", 100, 80, 125, "%", 5),
            sel("adminui.mobile", "Mobile layout", "Slide-out menu", ["Slide-out menu", "Bottom tabs"]),
          ],
        },
        {
          title: "Dashboard cards",
          fields: [
            seg("adminui.cardSize", "Card size", "Medium", ["Small", "Medium", "Large"]),
            r("adminui.radius", "Card radius", 12, 0, 28),
            seg("adminui.shadow", "Card shadow", "None", ["None", "Soft", "Strong"]),
          ],
        },
      ],
    },
    {
      label: "Text & controls",
      groups: [
        {
          title: "Text",
          fields: [
            sel("adminui.font", "Admin font family", "Inter", FONTS),
            r("adminui.fontSize", "Admin font size", 16, 13, 19),
            r("adminui.headingSize", "Admin heading size", 36, 22, 56),
            r("adminui.tableFont", "Table font size", 14, 11, 18),
          ],
        },
        {
          title: "Controls",
          fields: [
            seg("adminui.buttonSize", "Button size", "Medium", ["Small", "Medium", "Large"]),
            r("adminui.buttonRadius", "Button radius", 8, 0, 24),
            seg("adminui.inputSize", "Input size", "Medium", ["Small", "Medium", "Large"]),
            r("adminui.inputHeight", "Input height", 36, 28, 52),
            r("adminui.rowHeight", "Table row height", 52, 36, 80),
            r("adminui.iconSize", "Icon size", 16, 12, 24),
          ],
        },
        {
          title: "Behaviour",
          fields: [
            sel("adminui.toast", "Notification position", "Bottom center", [
              "Top right",
              "Top center",
              "Bottom right",
              "Bottom center",
            ]),
            tg("adminui.animations", "Admin animations", true),
          ],
        },
      ],
    },
  ],
};

export const DEFAULTS: Record<string, Value> = {};
for (const tabs of Object.values(SETTINGS)) {
  for (const tab of tabs) {
    for (const group of tab.groups) {
      for (const f of group.fields) {
        if (f.t === "gradient") {
          DEFAULTS[`${f.k}.from`] = f.from;
          DEFAULTS[`${f.k}.to`] = f.to;
          DEFAULTS[`${f.k}.angle`] = f.angle;
        } else {
          DEFAULTS[f.k] = f.d;
        }
      }
    }
  }
}

export function fieldKeys(fields: Field[]): string[] {
  return fields.flatMap((f) => (f.t === "gradient" ? [`${f.k}.from`, `${f.k}.to`, `${f.k}.angle`] : [f.k]));
}
