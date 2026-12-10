// Plain text as Discord's Markdown shows it, importing nothing: a title, a path, a task's name, or a
// line a run ended on goes through `escapeMarkdown` before it stands in anything the bridge writes,
// so no character of it formats the text around it.

/**
 * `text`, one line, with every mark Discord's Markdown reads escaped by a backslash, a list's
 * opening dash or plus among them, so it shows as written.
 */
export function escapeMarkdown(text: string): string {
  return text.replace(/[\\*_~`|>#[\]<]/g, (mark) => `\\${mark}`).replace(/^(\s*)([-+])/, '$1\\$2');
}
