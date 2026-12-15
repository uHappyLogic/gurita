# Gurita CLI usage snippets

`<path>` is the mission's repo-relative path exactly as `/gurita:promote-mission-idea-to-delivery --idea <idea path> --at <scope>` printed it, trailing slash included (e.g. `mission_user-guide/`, or `packages/api/mission_rate-limits/`).

`<idea path>` is the repo-relative path of an idea's directory, the one holding its `idea.md`, trailing slash included (e.g. `ideas/getting-started-guide/`): exactly as `/gurita:discuss-new-mission-idea <idea description>` printed it, or the directory of an idea written by hand, its `idea.md` holding the goal under `## Goal`. Every mission starts from an idea, so one of the two exists before the promotion line runs on it.

`<note>` is optional: with no note, leave it out together with the `. ` written before it.

A `Stage:` line beneath a chain's heading, once for the whole recipe, names the one step of the mission workflow the chain runs: first review round, additional review round, derive tasks, execute tasks, follow up tasks, or finish.

## Recipes

Each `###` heading is one recipe, its name the button's. A recipe of several variants holds one `####` sub-heading per variant, naming it above its own fenced block, and a recipe of one block and no `####` is a recipe of one variant.

On Antigravity:
Run every line from the project root: `agy` uses the working directory as its workspace, so no `--add-dir` is needed.
`--model` takes a base id from `agy models` (no `-low`/`-medium`/`-high` suffix) and `--effort` picks the level.
These models go up to `high` only, so a `claude` line's `xhigh` becomes `high` here (`xhigh` stops with `has no "xhigh" effort`).
Model mapping: `fable` → `gemini-4-argon`, `opus` → `claude-opus-5-5`.
`agy -i` is the interactive counterpart of a bare `claude "..."` (starts with the prompt, keeps the session open).

### First run
Stage: first review round
```
claude -p "/gurita:specify-mission-starting-state --mission <path>" --dangerously-skip-permissions --model "fable" --effort xhigh;
claude -p "/gurita:review-mission-requirements --mission <path>" --dangerously-skip-permissions --model "fable" --effort xhigh;
claude -p "/gurita:provide-alternatives-to-all-open-questions --mission <path>" --dangerously-skip-permissions --model "opus" --effort high;
claude -p "/gurita:recommend-all-open-questions --mission <path>" --dangerously-skip-permissions --model "fable" --effort xhigh;
```

### Approve all standing recommendations and review again
Stage: additional review round
```
claude -p "/gurita:answer-all-open-questions-with-recommendation --mission <path>" --dangerously-skip-permissions --model "fable" --effort high;
claude -p "/gurita:review-mission-requirements --mission <path>" --dangerously-skip-permissions --model "fable" --effort high;
claude -p "/gurita:provide-alternatives-to-all-open-questions --mission <path>" --dangerously-skip-permissions --model "opus" --effort high;
claude -p "/gurita:recommend-all-open-questions --mission <path>" --dangerously-skip-permissions --model "fable" --effort xhigh;
```

### Mixed-agent requirements review (Gemini reviews, Claude annotates)
Stage: additional review round
```
agy -p "/gurita:review-mission-requirements --mission <path>" --dangerously-skip-permissions --model "gemini-4-argon" --effort medium;
claude -p "/gurita:provide-alternatives-to-all-open-questions --mission <path>" --dangerously-skip-permissions --model "opus" --effort high;
claude -p "/gurita:recommend-all-open-questions --mission <path>" --dangerously-skip-permissions --model "fable" --effort xhigh;
claude -p "/gurita:answer-all-open-questions-with-recommendation --mission <path>" --dangerously-skip-permissions --model "fable" --effort high;
```

### Prepare tasks
Stage: derive tasks
```
claude -p "/gurita:answer-all-open-questions-with-recommendation --mission <path>" --dangerously-skip-permissions --model "fable" --effort high;
claude -p "/gurita:derive-tasks --mission <path>" --dangerously-skip-permissions --model "fable" --effort xhigh;
```

### Execute tasks
Stage: execute tasks

#### Normal difficulty
```
claude -p "/gurita:complete-all-tasks --mission <path>" --dangerously-skip-permissions --model "opus" --effort high;
```

#### Critical tasks
```
claude -p "/gurita:complete-all-tasks --mission <path>" --dangerously-skip-permissions --model "opus" --effort xhigh;
```

### Single task with Opus xHigh (Claude Code)

```
claude -p "/gurita:complete-task --mission <path> <Task Title>" --dangerously-skip-permissions --model "opus" --effort xhigh;
```

### Single task with Opus High (Claude Code)
```
claude -p "/gurita:complete-task --mission <path> <Task Title>" --dangerously-skip-permissions --model "opus" --effort high;
```

### Single task with Opus High (Antigravity)

```
agy -p "/gurita:complete-task --mission <path> <Task Title>" --dangerously-skip-permissions --model "claude-opus-5-5" --effort high;
```

### Finish mission
Stage: finish
```
claude -p "/gurita:finish-mission --mission <path>" --dangerously-skip-permissions --model "opus" --effort high;
```

### discuss-open-question
```
claude "/gurita:discuss-open-question --mission <path> <Short Title>. <note>" --dangerously-skip-permissions --model "fable" --effort xhigh; # interactive
```

### discuss-new-mission-idea
```
claude "/gurita:discuss-new-mission-idea <idea description>" --dangerously-skip-permissions --model "fable" --effort xhigh; # interactive
```

### discuss-new-task
```
claude "/gurita:discuss-new-task --mission <path> <issue description>" --dangerously-skip-permissions --model "fable" --effort xhigh; # interactive
```

### answer-open-question
```
claude -p "/gurita:answer-open-question --mission <path> <Short Title>. <answer text>" --dangerously-skip-permissions --model "fable" --effort high;
```

### answer-open-question-with-recommendation
```
claude -p "/gurita:answer-open-question-with-recommendation --mission <path> <Short Title>" --dangerously-skip-permissions --model "fable" --effort high;
```

### answer-open-question-with-alternative
```
claude -p "/gurita:answer-open-question-with-alternative --mission <path> <Short Title>. <Alternative Id>" --dangerously-skip-permissions --model "fable" --effort high;
```

### promote-mission-idea-to-delivery
```
claude -p "/gurita:promote-mission-idea-to-delivery --idea <idea path> --at <scope>" --dangerously-skip-permissions --model "sonnet" --effort medium;
```

## Manual use

### In Claude Code commands
```
/gurita:answer-open-question-with-alternative --mission <path>
/gurita:discuss-open-question --mission <path>
/gurita:discuss-new-task --mission <path>
/gurita:discuss-in-mission-context --mission <path>
/gurita:complete-task --mission <path>
```

### Install

```
agy plugin uninstall gurita
agy plugin install <path to your gurita clone>/hosts/antigravity
agy plugin list
```

### In Antigravity commands
```
/gurita:answer-open-question-with-alternative --mission <path>
/gurita:discuss-open-question --mission <path>
/gurita:discuss-new-task --mission <path>
```

### Check models and effort levels

```
agy models
```

### Print all missions in the project chronologically

```
git log --no-renames --format='%at' --name-status -- ':(glob)**/mission_*/requirements.md' | awk -F'\t' 'NF==1{t=$1;next} NF==2&&!seen[$2]++{sub(/requirements\.md$/,"",$2); print ($1=="D"?t:"9999999999") "\t" $2}' | sort -t$'\t' -k1,1nr -k2,2 | cut -f2
```
