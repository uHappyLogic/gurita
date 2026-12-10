import { test } from 'node:test';
import * as assert from 'node:assert';
import { escapeMarkdown } from '../discordMarkdown';

test("a text is escaped so Discord's Markdown shows it as written, a list's opening mark among the marks escaped", () => {
  assert.strictEqual(escapeMarkdown('a_b*c~d`e|f>g#h[i]<@1>'), 'a\\_b\\*c\\~d\\`e\\|f\\>g\\#h\\[i\\]\\<@1\\>');
  assert.strictEqual(escapeMarkdown('- a list-like title'), '\\- a list-like title');
  assert.strictEqual(escapeMarkdown('a plain title - with a dash'), 'a plain title - with a dash');
});
