// The read of a task's session for its See thinking window (`thinkingWindow.ts`): where a remembered
// session's transcript stands on this machine, and what the window draws from it, in the window's
// one common form, a list of entries in the order the session made them (`SessionEntry`). A Claude
// Code session's transcript is `~/.claude/projects/<project>/<session-id>.jsonl`, `<project>` the
// directory the session was started in with every character that is not an ASCII letter or digit
// written as `-` (`claudeProjectName`); a transcript found under no such name is looked for in every
// project directory there, so a session started in a directory written another way is found too,
// and a session id that is not one plain file name finds none (`claudeTranscriptFile`). A transcript
// holds one JSON record per line, written as the session goes, and only its `user` and `assistant`
// records are drawn (`claudeEntries`): the prompt the session was started with, a slash command's
// `<command-name>` and `<command-args>` shown as the command line they were typed as; the context the
// harness adds on its own, its `isMeta` records, such as a skill's text, shortened; the model's
// thinking, a thinking block whose text the transcript does not keep in the clear drawn as one with
// none; its messages; its tool calls, each by its tool's name with its input shortened; and their
// results, shortened, a result the tool marked as an error marked so. Every other record, the
// session's own bookkeeping, is passed over, and so is a line that is not JSON. The file is read
// incrementally (`JsonLinesReader`): each read takes only the bytes written since the last one, a
// last line not yet ended by its newline read without being kept, and a file that shrank read
// afresh from its start, so a window following a live session reads each record once. This module
// imports nothing from `vscode`.

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

/** The most lines and characters of a tool call's input, a tool's result, or a context record a window draws. */
export const SHORTENED_LINES = 12;
export const SHORTENED_CHARACTERS = 1200;

/**
 * One entry of a session as its See thinking window draws it, in the window's one common form: a
 * prompt the session was given, context the harness added on its own, the model's thinking, a message
 * of the model's, a tool call by its tool's name, or a tool's result. The text of context, a tool
 * call, and a result is shortened, `omitted` counting the characters left out of it.
 */
export type SessionEntry =
  | { kind: 'prompt'; text: string }
  | { kind: 'context'; text: string; omitted: number }
  | { kind: 'thinking'; text: string }
  | { kind: 'message'; text: string }
  | { kind: 'toolCall'; name: string; text: string; omitted: number }
  | { kind: 'toolResult'; text: string; omitted: number; error: boolean };

/** A session's entries, in order, or the cause its transcript could not be read. */
export type SessionRead = { state: 'read'; entries: SessionEntry[] } | { state: 'failed'; cause: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * `text` shortened to its first `lines` lines and at most `characters` characters, with the number of
 * characters left out; a text within both is given back whole, with none left out.
 */
export function shorten(text: string, lines = SHORTENED_LINES, characters = SHORTENED_CHARACTERS): { text: string; omitted: number } {
  let kept = text;
  let at = -1;
  for (let line = 0; line < lines; line++) {
    at = kept.indexOf('\n', at + 1);
    if (at === -1) {
      break;
    }
  }
  if (at !== -1) {
    kept = kept.slice(0, at);
  }
  if (kept.length > characters) {
    kept = kept.slice(0, characters);
  }
  kept = kept.replace(/\s+$/, '');
  return { text: kept, omitted: text.replace(/\s+$/, '').length - kept.length };
}

/** The directory Claude Code keeps its projects' transcripts in, under the home directory `home`. */
export function claudeProjectsDirectory(home = os.homedir()): string {
  return path.join(home, '.claude', 'projects');
}

/** The name of the directory Claude Code keeps the transcripts of the sessions started in `directory` in. */
export function claudeProjectName(directory: string): string {
  return directory.replace(/[^A-Za-z0-9]/g, '-');
}

/** Whether `id` can name a transcript: one plain file name, no separator, no leading dot. */
function isPlainId(id: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(id);
}

function isFile(file: string): boolean {
  try {
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

/**
 * The transcript of the Claude Code session `sessionId` started in the project root `root`, as it
 * stands on this machine under the home directory `home`: `<project>/<session-id>.jsonl` under its
 * projects directory, `<project>` the root's name as `claudeProjectName` writes it, else the first
 * project directory there holding that file; undefined when none does or the id is not one plain
 * file name.
 */
export function claudeTranscriptFile(root: string, sessionId: string, home = os.homedir()): string | undefined {
  if (!isPlainId(sessionId)) {
    return undefined;
  }
  const projects = claudeProjectsDirectory(home);
  const name = `${sessionId}.jsonl`;
  const direct = path.join(projects, claudeProjectName(root), name);
  if (isFile(direct)) {
    return direct;
  }
  let directories: string[];
  try {
    directories = fs.readdirSync(projects).sort();
  } catch {
    return undefined;
  }
  for (const directory of directories) {
    const file = path.join(projects, directory, name);
    if (isFile(file)) {
      return file;
    }
  }
  return undefined;
}

/** The prompt `text` as drawn: a slash command's `<command-name>` and `<command-args>` as the line typed, any other text as it stands. */
function promptText(text: string): string {
  const name = /<command-name>([\s\S]*?)<\/command-name>/.exec(text);
  if (name === null) {
    return text;
  }
  const args = /<command-args>([\s\S]*?)<\/command-args>/.exec(text);
  return `${name[1].trim()} ${args === null ? '' : args[1].trim()}`.trim();
}

/** The text of a tool's result, `content` a string or a list of blocks, each block that is not text named in brackets. */
function resultText(content: unknown): string {
  if (typeof content === 'string') {
    return content;
  }
  if (!Array.isArray(content)) {
    return '';
  }
  return content
    .map((block) => {
      if (!isRecord(block)) {
        return '';
      }
      if (block.type === 'text' && typeof block.text === 'string') {
        return block.text;
      }
      if (block.type === 'tool_reference' && typeof block.tool_name === 'string') {
        return `[tool ${block.tool_name}]`;
      }
      return typeof block.type === 'string' ? `[${block.type}]` : '';
    })
    .filter((each) => each !== '')
    .join('\n');
}

/** A tool call's input as drawn: each field on a line of its own, `name: value`, a value that is no string written as JSON. */
function inputText(input: unknown): string {
  if (!isRecord(input)) {
    return input === undefined ? '' : JSON.stringify(input);
  }
  return Object.entries(input)
    .map(([key, value]) => `${key}: ${typeof value === 'string' ? value : JSON.stringify(value)}`)
    .join('\n');
}

/** The texts of a message's `content`, a string or a list of blocks, its text blocks alone. */
function contentTexts(content: unknown): string[] {
  if (typeof content === 'string') {
    return [content];
  }
  if (!Array.isArray(content)) {
    return [];
  }
  return content.filter((block) => isRecord(block) && block.type === 'text' && typeof block.text === 'string').map((block) => (block as { text: string }).text);
}

/** The entries one record of a Claude Code transcript gives, in order: none for a record that is not a `user` or `assistant` one. */
export function claudeEntries(record: unknown): SessionEntry[] {
  if (!isRecord(record) || !isRecord(record.message)) {
    return [];
  }
  const content = record.message.content;
  const entries: SessionEntry[] = [];
  if (record.type === 'user') {
    if (record.isMeta === true || record.isCompactSummary === true) {
      for (const text of contentTexts(content)) {
        if (text.trim() !== '') {
          entries.push({ kind: 'context', ...shorten(text) });
        }
      }
      return entries;
    }
    if (typeof content === 'string') {
      return content.trim() === '' ? [] : [{ kind: 'prompt', text: promptText(content) }];
    }
    if (!Array.isArray(content)) {
      return [];
    }
    for (const block of content) {
      if (!isRecord(block)) {
        continue;
      }
      if (block.type === 'tool_result') {
        entries.push({ kind: 'toolResult', ...shorten(resultText(block.content)), error: block.is_error === true });
      } else if (block.type === 'text' && typeof block.text === 'string' && block.text.trim() !== '') {
        entries.push({ kind: 'prompt', text: promptText(block.text) });
      }
    }
    return entries;
  }
  if (record.type !== 'assistant') {
    return [];
  }
  if (typeof content === 'string') {
    return content.trim() === '' ? [] : [{ kind: 'message', text: content }];
  }
  if (!Array.isArray(content)) {
    return [];
  }
  for (const block of content) {
    if (!isRecord(block)) {
      continue;
    }
    if (block.type === 'thinking') {
      entries.push({ kind: 'thinking', text: typeof block.thinking === 'string' ? block.thinking.trim() : '' });
    } else if (block.type === 'redacted_thinking') {
      entries.push({ kind: 'thinking', text: '' });
    } else if (block.type === 'text' && typeof block.text === 'string' && block.text.trim() !== '') {
      entries.push({ kind: 'message', text: block.text });
    } else if ((block.type === 'tool_use' || block.type === 'server_tool_use') && typeof block.name === 'string') {
      entries.push({ kind: 'toolCall', name: block.name, ...shorten(inputText(block.input)) });
    }
  }
  return entries;
}

/** The entries the lines of `text`, a whole transcript, give in order, through `map`, a line that is not JSON passed over. */
export function linesEntries(text: string, map: (record: unknown) => SessionEntry[] = claudeEntries): SessionEntry[] {
  return text.split('\n').flatMap((line) => lineEntries(line, map));
}

function lineEntries(line: string, map: (record: unknown) => SessionEntry[]): SessionEntry[] {
  if (line.trim() === '') {
    return [];
  }
  try {
    return map(JSON.parse(line));
  } catch {
    return [];
  }
}

/**
 * An incremental reader of a transcript of one JSON record per line, `file`, each record mapped to
 * its entries by `map`: every `read` gives the entries of the whole file as it stands, reading only
 * the bytes written since the last read, keeping the entries of every line ended by its newline and
 * giving those of a last line not yet ended without keeping them, and reading afresh from the start
 * a file shorter than what was read.
 */
export class JsonLinesReader {
  private offset = 0;
  private rest: Buffer = Buffer.alloc(0);
  private kept: SessionEntry[] = [];

  constructor(
    readonly file: string,
    private readonly map: (record: unknown) => SessionEntry[] = claudeEntries,
  ) {}

  read(): SessionRead {
    try {
      const size = fs.statSync(this.file).size;
      if (size < this.offset) {
        this.offset = 0;
        this.rest = Buffer.alloc(0);
        this.kept = [];
      }
      if (size > this.offset) {
        const chunk = Buffer.alloc(size - this.offset);
        const handle = fs.openSync(this.file, 'r');
        let read = 0;
        try {
          while (read < chunk.length) {
            const got = fs.readSync(handle, chunk, read, chunk.length - read, this.offset + read);
            if (got === 0) {
              break;
            }
            read += got;
          }
        } finally {
          fs.closeSync(handle);
        }
        this.offset += read;
        const joined = Buffer.concat([this.rest, chunk.subarray(0, read)]);
        let start = 0;
        for (let end = joined.indexOf(10, start); end !== -1; end = joined.indexOf(10, start)) {
          this.kept.push(...lineEntries(joined.subarray(start, end).toString('utf8'), this.map));
          start = end + 1;
        }
        this.rest = joined.subarray(start);
      }
      return { state: 'read', entries: [...this.kept, ...lineEntries(this.rest.toString('utf8'), this.map)] };
    } catch (error) {
      return { state: 'failed', cause: error instanceof Error ? error.message : String(error) };
    }
  }
}
