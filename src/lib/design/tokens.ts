/**
 * Sunstone: ancient materials, friendly manners.
 * Daylight is the wall in the sun: sandstone, umber ink, terracotta for 🔥 and the
 * $1 action, ochre gold for Victors. Moonlight is the same wall at night: cool
 * blue-grey stone, silver ink, pale moon gold, and 🔥 still burning warm.
 * By default the site follows the device (prefers-color-scheme).
 * Roles keep their names: `ink` is the page, `stone` a surface, `paper` the text.
 */
export const THEME_IDS = ["daylight", "moonlight"] as const;

export type ThemeId = (typeof THEME_IDS)[number];

export const DEFAULT_THEME: ThemeId = "daylight";

export type ThemeColors = {
  void: string;
  ink: string;
  stone: string;
  raised: string;
  ash: string;
  mist: string;
  paper: string;
  bronze: string;
  ember: string;
  flame: string;
  blood: string;
};

export type ThemeDefinition = {
  id: ThemeId;
  label: string;
  line: string;
  scheme: "dark" | "light";
  colors: ThemeColors;
};

export const themes: Record<ThemeId, ThemeDefinition> = {
  daylight: {
    id: "daylight",
    label: "Daylight",
    line: "Sunlit sandstone, umber ink",
    scheme: "light",
    colors: {
      void: "#eadfcc",
      ink: "#f5eee2",
      stone: "#fbf7f0",
      raised: "#efe5d4",
      ash: "#69594a",
      mist: "#4e4134",
      paper: "#2a2019",
      bronze: "#7e5518",
      ember: "#a2441e",
      flame: "#9f4a22",
      blood: "#9a3529",
    },
  },
  moonlight: {
    id: "moonlight",
    label: "Moonlight",
    line: "The wall at night, under the moon",
    scheme: "dark",
    colors: {
      void: "#05070b",
      ink: "#080b12",
      stone: "#0d111a",
      raised: "#161c29",
      ash: "#9aa5ba",
      mist: "#cbd2df",
      paper: "#eef1f7",
      bronze: "#c6d5f0",
      ember: "#ea845b",
      flame: "#f3a57c",
      blood: "#e8806f",
    },
  },
};

/** Default brand palette for OG images, certificates, and metadata. */
export const colors = themes[DEFAULT_THEME].colors;

export const fonts = {
  display: 'var(--font-fraunces), ui-serif, Georgia, "Times New Roman", serif',
  monument: 'var(--font-fraunces), ui-serif, Georgia, serif',
  hand: '"Segoe Script", "Bradley Hand", cursive',
  hands: [
    '"Segoe Script", cursive',
    '"Bradley Hand", cursive',
    '"Segoe Script", cursive',
    '"Bradley Hand", cursive',
    '"Segoe Script", cursive',
    '"Bradley Hand", cursive',
  ],
  sans: "var(--font-figtree), ui-sans-serif, system-ui, sans-serif",
  mono: "var(--font-geist-mono), ui-monospace, monospace",
} as const;

export const motion = {
  tickMs: 180,
  messageInMs: 420,
  emberMs: 280,
  monumentMs: 720,
} as const;
