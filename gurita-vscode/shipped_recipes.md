# Gurita for VS Code shipped recipes

The recipes Gurita for VS Code ships: `scripts/bundle.js` copies this file into the package as `bundled/shipped_recipes.md`, and the extension's recipe reader reads only the `###` blocks under its `## Recipes` heading.

`<path>` is the mission's repo-relative path exactly as `/gurita:promote-mission-idea-to-delivery --idea <idea path>` printed it, trailing slash included (e.g. `mission_user-guide/`, or `packages/api/mission_rate-limits/`).

`<idea path>` is the repo-relative path of an idea's directory, the one holding its `idea.md`, trailing slash included (e.g. `ideas/getting-started-guide/`): exactly as `/gurita:discuss-new-mission-idea <idea description>` printed it, or the directory of an idea written by hand, its `idea.md` holding the goal under `## Goal`.

`<Short Title>` is an open question's Short Title: one of the mission's on a line that names a mission, and one of the idea's, the `###` heading it stands under in `idea.md`, on a line that names an idea.

`<Alternative Id>` is the id of one of the alternatives an open question of the mission carries, as its `<alternative id="...">` element in the mission's `open_questions.xml` gives it, and `<answer text>` is your own answer to such a question, recorded as the decision.

`<Decision Identifier>` is the identifier of an entry of an idea's list of decisions to be made during delivery, the bold phrase its bullet in `idea.md` opens with. `<idea input>` is what you give on an idea's open question or on such an entry, and `<idea question>` a question about an idea or something you hold about it, stated outright.

`<idea description>` is what you want done, described however roughly, on the line that opens a new idea. `<issue description>` is the issue to be clarified into tasks for the mission, and `<question>` a question about the mission or a request to change something in it.

`<note>` is your opening remark on the question a discussion is about, and is optional: with no note, leave it out together with the `. ` written before it.

A `Stage:` line beneath a chain's heading, once for the whole recipe, names the one step of the mission workflow the chain runs: first review round, additional review round, derive tasks, execute tasks, follow up tasks, or finish.

A `Description:` line beside it, once for the whole recipe, gives the one line of description a mission page shows to the right of the chain's button.

## Recipes

Each `###` heading is one recipe. A chain's name, like that of `Complete tasks`, is its button's, and a recipe named after the skill it runs is run by that fixed name from a button or a row with a label of its own. A recipe of several variants holds one `####` sub-heading per variant, naming it above its own fenced block, and a recipe of one block and no `####` is a recipe of one variant, named `default`. A variant of one line is named by its line's model, then its effort, and nothing else (`fable xhigh`), so a change to either on the line changes its `####` sub-heading with it, which a test checks. A variant of several lines is named by the steps its chain goes through, in order, with no model or effort (`answer, derive`). `Complete tasks` holds no block, its one variant `per-task assignment` naming where each task's setup comes from: its button starts the task run, which the extension composes itself from each remaining task's assignment. `Derive and complete tasks` holds its two headless lines alone: once they all finished, the extension runs Auto-assign, skipped while no `task_assignment_guideline.md` stands, and then the task run.

On Antigravity:
Run every line from the project root: `agy` uses the working directory as its workspace, so no `--add-dir` is needed.
`--model` takes a base id from `agy models` (no `-low`/`-medium`/`-high` suffix) and `--effort` picks the level.
These models go up to `high` only, so a `claude` line's `xhigh` becomes `high` here (`xhigh` stops with `has no "xhigh" effort`).
Model mapping: `fable` → `gemini-4-argon`, `opus` → `claude-opus-5-5`, `sonnet` → `claude-sonnet-5-5`.
`agy -i` is the interactive counterpart of a bare `claude "..."` (starts with the prompt, keeps the session open).

### Review requirements
Stage: first review round
Description: Explore the project's starting state and write it into the requirements, review the requirements for open questions, then give every open question its alternatives and a recommended pick.

#### starting state, review, alternatives, picks
```
claude -p "/gurita:specify-mission-starting-state --mission <path>" --dangerously-skip-permissions --model "fable" --effort xhigh;
claude -p "/gurita:review-mission-requirements --mission <path>" --dangerously-skip-permissions --model "fable" --effort xhigh;
claude -p "/gurita:provide-alternatives-to-all-open-questions --mission <path>" --dangerously-skip-permissions --model "opus" --effort high;
claude -p "/gurita:recommend-all-open-questions --mission <path>" --dangerously-skip-permissions --model "fable" --effort xhigh;
```

### Approve picks and review again
Stage: additional review round
Description: Record every standing recommendation, the pick each open question carries, as that question's answer, review the requirements again, then give the questions that review raises their alternatives and a recommended pick.

#### answer, review, alternatives, picks
```
claude -p "/gurita:answer-all-open-questions-with-recommendation --mission <path>" --dangerously-skip-permissions --model "fable" --effort high;
claude -p "/gurita:review-mission-requirements --mission <path>" --dangerously-skip-permissions --model "fable" --effort high;
claude -p "/gurita:provide-alternatives-to-all-open-questions --mission <path>" --dangerously-skip-permissions --model "opus" --effort high;
claude -p "/gurita:recommend-all-open-questions --mission <path>" --dangerously-skip-permissions --model "fable" --effort xhigh;
```

### Derive tasks
Stage: derive tasks
Description: Record every standing recommendation as its question's answer first, then derive the mission's task list from the requirements.

#### answer, derive
```
claude -p "/gurita:answer-all-open-questions-with-recommendation --mission <path>" --dangerously-skip-permissions --model "fable" --effort high;
claude -p "/gurita:derive-tasks --mission <path>" --dangerously-skip-permissions --model "fable" --effort xhigh;
```

### Derive and complete tasks
Stage: derive tasks
Description: Record every standing recommendation as its question's answer, derive the task list, auto-assign the tasks where the project has an assignment guideline, then complete every task one by one.

#### answer, derive, assign, complete
```
claude -p "/gurita:answer-all-open-questions-with-recommendation --mission <path>" --dangerously-skip-permissions --model "fable" --effort high;
claude -p "/gurita:derive-tasks --mission <path>" --dangerously-skip-permissions --model "fable" --effort xhigh;
```

### Complete tasks
Stage: execute tasks
Description: Complete every remaining task one by one, each in a session of its own under its assignment, committing each with its verified bar.

#### per-task assignment

### Finish mission
Stage: finish
Description: Remove the mission's directory in one commit whose body summarizes what it accomplished.

#### opus high
```
claude -p "/gurita:finish-mission --mission <path>" --dangerously-skip-permissions --model "opus" --effort high;
```

### discuss-open-question

#### fable xhigh
```
claude "/gurita:discuss-open-question --mission <path> <Short Title>. <note>" --dangerously-skip-permissions --model "fable" --effort xhigh; # interactive
```

### discuss-new-mission-idea

#### fable xhigh
```
claude "/gurita:discuss-new-mission-idea <idea description>" --dangerously-skip-permissions --model "fable" --effort xhigh; # interactive
```

### review-mission-idea

#### fable xhigh
```
claude -p "/gurita:review-mission-idea --idea <idea path>" --dangerously-skip-permissions --model "fable" --effort xhigh;
```

### discuss-mission-idea-open-question

#### fable xhigh
```
claude "/gurita:discuss-mission-idea-open-question --idea <idea path> <Short Title>" --dangerously-skip-permissions --model "fable" --effort xhigh; # interactive
```

### discuss-mission-idea-open-question-with-input

#### fable high
```
claude -p "/gurita:discuss-mission-idea-open-question --idea <idea path> <Short Title>. <idea input>" --dangerously-skip-permissions --model "fable" --effort high;
```

### discuss-in-mission-idea-context

#### fable high
```
claude "/gurita:discuss-in-mission-idea-context --idea <idea path> <idea question>" --dangerously-skip-permissions --model "fable" --effort high; # interactive
```

### discuss-in-mission-idea-context-on-decision

#### fable high
```
claude "/gurita:discuss-in-mission-idea-context --idea <idea path> On the decision <Decision Identifier>: <idea input>" --dangerously-skip-permissions --model "fable" --effort high; # interactive
```

### discuss-new-task

#### fable high
```
claude "/gurita:discuss-new-task --mission <path> <issue description>" --dangerously-skip-permissions --model "fable" --effort high; # interactive
```

### discuss-in-mission-context

#### fable high
```
claude "/gurita:discuss-in-mission-context --mission <path> <question>" --dangerously-skip-permissions --model "fable" --effort high; # interactive
```

### answer-open-question

#### fable high
```
claude -p "/gurita:answer-open-question --mission <path> <Short Title>. <answer text>" --dangerously-skip-permissions --model "fable" --effort high;
```

### answer-open-question-with-alternative

#### fable high
```
claude -p "/gurita:answer-open-question-with-alternative --mission <path> <Short Title>. <Alternative Id>" --dangerously-skip-permissions --model "fable" --effort high;
```

### promote-mission-idea-to-delivery

#### sonnet medium
```
claude -p "/gurita:promote-mission-idea-to-delivery --idea <idea path>" --dangerously-skip-permissions --model "sonnet" --effort medium;
```

### init-mission-base-workflow

#### sonnet medium
```
claude -p "/gurita:init-mission-base-workflow" --dangerously-skip-permissions --model "sonnet" --effort medium;
```

### capture-mission-principle-updates

#### fable high
```
claude "/gurita:capture-mission-principle-updates <path>" --dangerously-skip-permissions --model "fable" --effort high; # interactive
```
