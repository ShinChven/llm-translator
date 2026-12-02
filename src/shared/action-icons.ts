/**
 * Material icons offered for actions, in the order the picker shows them:
 * writing, language, reading, thinking, code, then everything else.
 *
 * The extension ships no icon font, so every name here needs a path in
 * `src/m3/components/iconPaths.ts`. `keywords` widen the picker's search
 * beyond the icon's own name.
 */
export const ACTION_ICONS: ReadonlyArray<{ name: string; keywords?: string }> = [
  { name: "auto_awesome", keywords: "sparkles magic" },
  { name: "auto_fix_high", keywords: "magic wand improve refine" },
  { name: "edit", keywords: "pencil write" },
  { name: "edit_note", keywords: "write memo" },
  { name: "spellcheck", keywords: "grammar proofread" },
  { name: "text_fields", keywords: "font typography" },
  { name: "title", keywords: "heading" },
  { name: "format_quote", keywords: "quotation cite" },
  { name: "short_text", keywords: "brief shorten" },
  { name: "notes", keywords: "lines paragraph" },
  { name: "subject", keywords: "paragraph text" },
  { name: "wrap_text", keywords: "line break" },
  { name: "format_list_bulleted", keywords: "bullets points" },
  { name: "format_list_numbered", keywords: "steps ordered" },
  { name: "checklist", keywords: "todo tasks" },
  { name: "compress", keywords: "condense shorten" },
  { name: "abc", keywords: "letters alphabet" },
  { name: "translate", keywords: "language" },
  { name: "language", keywords: "globe world" },
  { name: "record_voice_over", keywords: "speak voice tone" },
  { name: "chat", keywords: "message conversation" },
  { name: "forum", keywords: "discussion conversation faq answer" },
  { name: "comment", keywords: "feedback review" },
  { name: "mail", keywords: "email letter" },
  { name: "campaign", keywords: "announce marketing megaphone" },
  { name: "summarize", keywords: "summary digest" },
  { name: "article", keywords: "document news" },
  { name: "description", keywords: "document file" },
  { name: "sticky_note_2", keywords: "note memo" },
  { name: "menu_book", keywords: "read book" },
  { name: "library_books", keywords: "reference study" },
  { name: "school", keywords: "learn education teach" },
  { name: "lightbulb", keywords: "idea why" },
  { name: "psychology", keywords: "brain mind think" },
  { name: "help", keywords: "question what" },
  { name: "quiz", keywords: "question test" },
  { name: "insights", keywords: "analysis trends" },
  { name: "search", keywords: "find magnifier" },
  { name: "manage_search", keywords: "find look up" },
  { name: "travel_explore", keywords: "web research" },
  { name: "public", keywords: "globe world" },
  { name: "code", keywords: "programming developer" },
  { name: "terminal", keywords: "command shell console" },
  { name: "data_object", keywords: "json braces" },
  { name: "functions", keywords: "math formula sigma latex" },
  { name: "calculate", keywords: "math calculator" },
  { name: "bug_report", keywords: "debug error" },
  { name: "build", keywords: "tool wrench how fix" },
  { name: "task_alt", keywords: "done check" },
  { name: "star", keywords: "favorite" },
  { name: "favorite", keywords: "heart love" },
  { name: "bolt", keywords: "lightning fast" },
  { name: "rocket_launch", keywords: "launch start" },
  { name: "tune", keywords: "settings adjust" },
  { name: "palette", keywords: "color design style" },
  { name: "brush", keywords: "paint style" },
  { name: "science", keywords: "lab experiment" },
  { name: "work", keywords: "business briefcase job" },
  { name: "tag", keywords: "hashtag label" },
  { name: "link", keywords: "url" },
  { name: "schedule", keywords: "time clock" },
  { name: "mood", keywords: "smile happy emoji face" },
];

export const DEFAULT_ACTION_ICON = "auto_awesome";

const ACTION_ICON_NAMES = new Set(ACTION_ICONS.map((icon) => icon.name));

/** "sticky_note_2" → "Sticky note 2". */
export function actionIconLabel(name: string): string {
  const words = name.replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Icons whose name or keywords contain every word of `query`. */
export function searchActionIcons(query: string): typeof ACTION_ICONS {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ACTION_ICONS;
  return ACTION_ICONS.filter(({ name, keywords = "" }) => {
    const haystack = `${name.replace(/_/g, " ")} ${keywords}`;
    return words.every((word) => haystack.includes(word));
  });
}

/**
 * Earlier versions stored an emoji as the action icon. Common emoji map to
 * their nearest icon; anything else becomes the default icon. Keys omit the
 * variation selector U+FE0F and skin-tone modifiers.
 */
const EMOJI_ICONS: Record<string, string> = {
  "✨": "auto_awesome",
  "🪄": "auto_fix_high",
  "📝": "edit_note",
  "✏": "edit",
  "✍": "edit",
  "🖊": "edit",
  "🖋": "edit",
  "🔤": "abc",
  "🔡": "abc",
  "🔠": "abc",
  "🗜": "compress",
  "✂": "compress",
  "📋": "checklist",
  "☑": "checklist",
  "✅": "task_alt",
  "✔": "task_alt",
  "🌐": "translate",
  "🈯": "translate",
  "🌍": "public",
  "🌎": "public",
  "🌏": "public",
  "🗣": "record_voice_over",
  "💬": "chat",
  "🗨": "comment",
  "💭": "comment",
  "✉": "mail",
  "📧": "mail",
  "📨": "mail",
  "📩": "mail",
  "📢": "campaign",
  "📣": "campaign",
  "📄": "description",
  "📃": "description",
  "📑": "description",
  "📰": "article",
  "🗒": "sticky_note_2",
  "📒": "sticky_note_2",
  "📖": "menu_book",
  "📓": "menu_book",
  "📔": "menu_book",
  "📕": "menu_book",
  "📗": "menu_book",
  "📘": "menu_book",
  "📙": "menu_book",
  "📚": "library_books",
  "🎓": "school",
  "💡": "lightbulb",
  "🧠": "psychology",
  "🤔": "psychology",
  "❓": "help",
  "❔": "help",
  "📊": "insights",
  "📈": "insights",
  "📉": "insights",
  "🔍": "search",
  "🔎": "search",
  "💻": "code",
  "⌨": "terminal",
  "🖥": "terminal",
  "🧮": "calculate",
  "🐛": "bug_report",
  "🐞": "bug_report",
  "🛠": "build",
  "🔧": "build",
  "🔨": "build",
  "⭐": "star",
  "🌟": "star",
  "❤": "favorite",
  "💖": "favorite",
  "⚡": "bolt",
  "🚀": "rocket_launch",
  "⚙": "tune",
  "🎨": "palette",
  "🖌": "brush",
  "🔬": "science",
  "🧪": "science",
  "💼": "work",
  "🏷": "tag",
  "#\u20E3": "tag",
  "🔗": "link",
  "⏰": "schedule",
  "⏱": "schedule",
  "⏳": "schedule",
  "⌛": "schedule",
  "🙂": "mood",
  "😀": "mood",
  "😃": "mood",
  "😄": "mood",
  "😊": "mood",
  "😎": "mood",
};

/** A stored action icon as one of `ACTION_ICONS`, converting a legacy emoji. */
export function normalizeActionIcon(value: unknown): string {
  if (typeof value !== "string") return DEFAULT_ACTION_ICON;
  const icon = value.trim();
  if (ACTION_ICON_NAMES.has(icon)) return icon;
  const emoji = icon.replace(/[\uFE0F\u{1F3FB}-\u{1F3FF}]/gu, "");
  return EMOJI_ICONS[emoji] ?? DEFAULT_ACTION_ICON;
}
