/**
 * Occasions a Wall can be opened for. Each sealed Wall keeps its occasion
 * (events.theme_slug), so History can group the walls people came back for:
 * every Christmas Wall, every New Year's Day Wall, and so on.
 */
export type Occasion = {
  slug: string;
  /** the category name in History */
  label: string;
  /** a suggested title for that day's Wall */
  wallTitle: string;
  /** a suggested question, shown to writers */
  question: string;
  /** a small mark for the category */
  mark: string;
};

export const EVERYDAY = "everyday";

export const OCCASIONS: readonly Occasion[] = [
  { slug: EVERYDAY, label: "Everyday", wallTitle: "THE WALL", question: "What would you leave here forever?", mark: "◆" },
  { slug: "new-year", label: "New Year's Day", wallTitle: "New Year's Day Wall", question: "What do you carry into the new year?", mark: "✦" },
  { slug: "valentines", label: "Valentine's Day", wallTitle: "Valentine's Wall", question: "Who deserves a line in stone?", mark: "♥" },
  { slug: "earth-day", label: "Earth Day", wallTitle: "Earth Day Wall", question: "What should the Earth hear from us?", mark: "❖" },
  { slug: "mothers-day", label: "Mother's Day", wallTitle: "Mother's Day Wall", question: "What did your mother teach you?", mark: "✿" },
  { slug: "fathers-day", label: "Father's Day", wallTitle: "Father's Day Wall", question: "What did your father leave you?", mark: "⚑" },
  { slug: "graduation", label: "Graduation", wallTitle: "Graduation Wall", question: "What do you know now that you did not then?", mark: "✎" },
  { slug: "halloween", label: "Halloween", wallTitle: "Halloween Wall", question: "What still frightens you?", mark: "☾" },
  { slug: "remembrance", label: "Remembrance", wallTitle: "Remembrance Wall", question: "Who should never be forgotten?", mark: "✝" },
  { slug: "thanksgiving", label: "Thanksgiving", wallTitle: "Thanksgiving Wall", question: "What are you thankful for?", mark: "❦" },
  { slug: "christmas", label: "Christmas", wallTitle: "Christmas Wall", question: "What would you give the world this Christmas?", mark: "✶" },
];

const BY_SLUG = new Map(OCCASIONS.map((o) => [o.slug, o]));

/** The occasion for a theme slug; unknown or empty slugs are Everyday. */
export function occasionOf(slug: string | null | undefined): Occasion {
  return (slug && BY_SLUG.get(slug)) || BY_SLUG.get(EVERYDAY)!;
}

/** True when a Wall was opened for a special occasion (not an ordinary day). */
export function isOccasion(slug: string | null | undefined): boolean {
  return Boolean(slug && slug !== EVERYDAY && BY_SLUG.has(slug));
}

type WallEvent = Pick<Occasion, "slug" | "label" | "mark">;

/** Custom titles get their own event, while older untitled Walls stay in Everyday. */
export function wallEventOf(theme: string | null | undefined, title?: string | null): WallEvent {
  const name = title?.trim();
  const preset = theme ? BY_SLUG.get(theme) : undefined;
  if (preset && preset.slug !== EVERYDAY) return preset;
  if (theme && theme !== EVERYDAY && !preset) {
    return { slug: theme, label: name || theme, mark: "◆" };
  }
  if (name && name.toUpperCase() !== "THE WALL") {
    return { slug: `event:${name.toLowerCase()}`, label: name, mark: "◆" };
  }
  return occasionOf(EVERYDAY);
}

export function groupWallsByEvent<T>(items: readonly T[], identify: (item: T) => WallEvent) {
  const groups = new Map<string, { event: WallEvent; walls: T[] }>();
  for (const item of items) {
    const event = identify(item);
    const group = groups.get(event.slug);
    if (group) group.walls.push(item);
    else groups.set(event.slug, { event, walls: [item] });
  }
  return [...groups.values()];
}

export function eventHistoryPath(slug: string) {
  return `/history?occasion=${encodeURIComponent(slug)}`;
}
