# Resolve Idea (shared snippet)

This is the single source of truth for how a skill is given an existing idea, and for
resolving `<IDEA_DIR>`. It takes one input, the required `--idea <path>` at the start of the
skill's invocation text, naming the idea by the repo-relative path of its directory, trailing
slash included, e.g. `ideas/user-guide/`. Nothing stored and nothing computed picks an idea:
none is looked up, listed, or discovered, and there is no default.

## Recognizing the flag

The flag is present only when the first whitespace-separated token of the invocation text is
exactly `--idea`. Its value, `<path>`, is the token right after it. Strip those two tokens
and the whitespace following them; what remains is the skill's own text, read exactly as if
the flag had never been written. Any other first token, including an `--idea` that appears
later in the text, means the flag is absent, and the whole invocation text is the skill's
own. A leading `--idea` with no token after it names no idea.

No other spelling names an idea: a path written without the flag is the skill's own text,
never the idea, whatever it points at.

A skill that reads text of its own after the flag strips the flag by this rule at its own
parse point; the value found there is the input the resolution below uses.

## Resolving the path

1. Take `<path>` verbatim, with no normalization: no prefix is added or stripped, no bare
   directory name is looked up, and a missing trailing slash is not supplied.

2. `<path>` matches when it ends in `/` and `<path>/idea.md` exists in the working tree. A
   path to `idea.md` itself, or a directory path missing its trailing slash, matches no idea.
   On a match, `<IDEA_DIR>` is `<path>`.

3. Otherwise — no flag, a flag with no value, or a value that does not match — **stop without
   changing anything**. Report the fixed line
   `No idea resolved — pass --idea with the idea's directory path, trailing slash included.`
   and nothing beneath it. That line is the whole report: no idea is listed, and no tool is
   run and no pattern searched to find one.

## Using `<IDEA_DIR>`

The idea's document is `<IDEA_DIR>/idea.md`. Use `<IDEA_DIR>` as the prefix wherever the
skill names that file or the idea's directory.
