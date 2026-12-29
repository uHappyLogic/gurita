# Workflow

How an idea becomes a mission and a mission moves through Gurita's skills: the ideation stage, the six phases of the pipeline, how the skills commit what they change, and how the project learns from every answered question. What each individual skill does is in the [skill reference](skill-reference.md), and how to chain the skills as headless command lines is in [ways of using Gurita](ways-of-using.md). Below, the *context file* is the project's `CLAUDE.md` on Claude Code and its `AGENTS.md` on Antigravity and Codex.

## Workflow pipeline

The workflow runs in two parts. The **ideation stage** comes first for every mission: it shapes an idea, what you want done, and hands it over as a mission's goal. The mission then runs as a stack of six phases, the first of them a setup made once per project. The stage and each phase have a diagram of their own below, and the amber parallelogram **state** nodes (`D0`–`D5`) are the seams: every phase ends on the state node that the next phase begins with, so the shared node repeats at each boundary and the whole sequence reads top-to-bottom. The stage ends on the promotion, the step that creates the mission, and so leads into `D1`. Node labels are bare skill names. Dashed nodes and edges are optional or repeated steps.

A mission lives in its own directory, `<scope>/mission_<slug>/`, holding three files: `requirements.md` (the goal, the relevant starting state, the recorded decisions, and what is out of scope), `open_questions.xml` (the questions still to decide; empty means converged), and `TASKS_TODO.md` (the tasks still to do). No mission is current: every skill working inside one takes its path as a required leading `--mission <path>`, exactly as it was printed when the mission was created, trailing slash included, so several missions can stand live at once. A call that names no mission, or a path that matches none, stops with the live missions listed beneath it.

### The ideation stage

Before a mission there is an idea. The stage stands ahead of the six phases and binds no work: it settles *what you want done* and leaves *how it is carried out* to the idea's mission. Its skills ask you for **inputs** only, the things nobody but you holds: what the thing is for and for whom, what it should be like and unlike, what already exists and must be used, which want gives way when two pull apart, and what must not happen or change. They never ask for a **decision**, a choice whose honest answers can be listed and one of them picked for a reason found in the project or in the idea. A decision that comes up is written into the idea's list of decisions to be made during delivery, merged with its like under one general entry that opens with a short name of its own in bold, and is settled later, in the mission; the list is never complete, and no skill sets out to make it. A decision you bring yourself is challenged briefly, once, and kept, with your reason, when you stand by it. No skill of the stage asks for an order among missions, for the point at which the mission stops, or for how its result will be judged.

An idea lives in its own directory, `ideas/<slug>/` at the project root, holding one document, `idea.md`: plain Markdown that always reads as the idea is now, with no record of how it came to read so. It opens with one `# ` heading holding the idea's title. Three of its sections stand under fixed headings: `## Goal`, the goal the mission takes word for word; `## Open questions`, what the idea still lacks, each question a `###` heading holding its Short Title of a few words alone, then its text, then, where it has samples, a line reading `Samples:` with one `- ` bullet per sample; and `## Decisions to be made during delivery`, a few sentences on what the idea holds and what is its mission's, with the list of those decisions beneath. Everything else is free prose under any other heading. The skills write no file but `idea.md`, which you may also edit by hand, keeping to those forms and indenting the further lines of a sample under its bullet. Before it commits, each skill that changes the document reads its open questions and its list of decisions again and puts right whatever has slipped out of form, your own edits included, changing no more than the form. Every skill given an existing idea takes its directory's path as a required leading `--idea <path>`, trailing slash included. A call that names no idea, or a path that matches none, stops on one line and lists nothing: an idea is found only by the path a skill is given.

**Opening.** `/discuss-new-mission-idea <idea_description>` opens an idea, once, from a description however rough. It first checks that the project is a git work tree and that `python3` is Python 3.9 or later, stopping with the remedy when either is missing. It then chooses the idea's title, writes `ideas/<slug>/idea.md` with the goal, and commits it under `Idea-opening: <idea path>` before it asks anything, printing the path every later skill takes as its `--idea <path>`. The conversation that follows asks for the two or three inputs the core of the idea most rests on, with samples to react to wherever any can be found or made, and what it settles is written into the document and committed under the same subject. It writes no open question: an idea is opened roughly, and what it still lacks is left to the review. It ends on the idea's path and never asks to promote the idea.

**Review.** `/review-mission-idea --idea <path>` is the stage's engine, as the requirements review is a mission's. Each pass reads the idea and, afresh, as much of the project as the idea reaches, forecasts the decisions a mission defined from the idea as it stands would meet, and sorts them: a decision whose pick can be reasoned goes into the list of decisions to be made during delivery, and each unsaid thing a pick rests on, something only you hold, becomes one open question in `idea.md`, shaped so that one typed sentence answers it and written with the samples the pass found. It also takes out a standing question the document now answers and moves one that has turned out to be a decision to the list. It is the only skill that adds an open question to an idea, and it answers none. It asks nothing, commits under `Idea-review: <idea path>`, and reports the Short Titles still open, an empty list meaning no open question stands. Run it after the idea is opened and again after every input you give, since an input given can open another question.

**Giving an input.** `/discuss-mission-idea-open-question --idea <path> <Short Title>` takes one open question and does both halves of the work on it: an idea has no separate answer skill. It shows the question with its samples and waits for what you say. Nothing is recommended, because the samples only show what kind of answer is asked for: yours may be one of them, parts of several, or none. What you give is recorded with no approval asked, the question leaves its section, and every other open question is checked against your answer and, where it bears, answered, modified, removed, or moved to the list of decisions to be made during delivery, all in one `Idea-input: <idea path>` commit whose report names each question the run changed and why. Saying that a thing is not yours to hold, with a criterion or without one, is an answer too: the choices under it become decisions. Written as `<Short Title>. <input>`, the input is recorded at once, which is also the one way a headless run records one.

**Talking the idea over.** `/discuss-in-mission-idea-context --idea <path> <question>` is the idea's catch-all conversation. It answers a question about the idea from its document and from the project as far as the idea reaches, filling in nothing only you hold. A new fact about the idea that you state outright, as what you came to say, is written into `idea.md` at once, wherever it bears, the goal included, with no plan and no approval: a statement it goes against gives way to it, and every open question is checked against it in the same run, as after an input given to a question. A fact you only mention in passing inside a question is answered and not written. A decision you state is challenged first, briefly, and the conversation waits for your reply, which is then written as it leaves the decision. Input you give on an entry of the list of decisions to be made during delivery, naming the entry by its short name in whatever words you like, is such a fact too: it is written wherever it bears, and the entry leaves the list only when your input settles everything it names, staying word for word when it settles a part or only gives a criterion. When what you want is the work of another idea skill, it shows that skill with its arguments and on approval runs it in the same conversation. When you ask for a change to the document itself, to reword, move, merge, or remove what it holds, it shows a short plan and on approval carries it out. Every change, a fact written or a plan carried out, touches only that idea's `idea.md` and is committed under `Idea-change: <idea path>` by the run itself, which neither asks about the commit nor mentions it. It never adds an open question, and a headless run writes a fact stated outright but ends once a challenge, a proposal, or a plan is printed.

**Handing over.** The stage ends when you say so. `/promote-mission-idea-to-delivery --idea <path>` hands the idea over as a mission, one way, and holds nothing back for an open question still standing. It asks nothing: it works out itself where the mission is placed, the idea's `## Goal` section becomes the mission's goal word for word, and nothing else of the idea goes over, neither an open question nor the list of decisions to be made during delivery. It then marks the idea as handed over, in a line at the head of its open questions section that names the mission and leaves every question under it unanswered, and commits the new mission and the marked idea together; its report names where the mission was placed and the open questions that stood. An idea without a `## Goal` section is not promoted, and one idea yields one mission: an idea already handed over is not promoted again, and the review, the question skill, and the catch-all each stop on it, so a correction made after the handover goes through the mission's own skills. The idea stands untouched from then on, until its mission's finish removes it.

The stage runs short or full. The short flow, for an easy target, is the opening skill and then the promotion, run by you on the path the opening printed. The full flow repeats the review and the question runs in between, until the idea holds what you want it to.

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui','lineColor':'#94a3b8','primaryBorderColor':'#475569'},'flowchart':{'wrappingWidth':9999,'curve':'basis'}}}%%
flowchart TD
    ID1["/discuss-new-mission-idea"]
    ID2["/review-mission-idea"]
    ID3["/discuss-mission-idea-open-question"]
    ID0["/discuss-in-mission-idea-context"]
    ID4["/promote-mission-idea-to-delivery"]
    D1[/"Mission goal defined<br/>requirements.md seeded, path printed"/]

    ID1 -->|short flow| ID4
    ID1 -.->|full flow: find what the idea lacks| ID2
    ID2 -.->|give an input| ID3
    ID3 -.->|review again| ID2
    ID2 -.->|hand over when you say| ID4
    ID1 -.->|ask about the idea or change it| ID0
    ID4 --> D1

    classDef idea fill:#ecfeff,stroke:#0891b2,color:#164e63;
    classDef init fill:#eff6ff,stroke:#2563eb,color:#1e3a8a;
    classDef optional stroke-dasharray:5 4;
    classDef state fill:#fffbeb,stroke:#d97706,color:#78350f,font-style:italic;
    class ID0,ID1,ID2,ID3 idea;
    class ID4 init;
    class ID0,ID2,ID3 optional;
    class D1 state;
```

### One-time setup

Run once per project, before any mission work. `/init` records the project's domain context, working conventions, available tools, and how work is verified as done in the context file, which the skills read whenever they need to know the project's environment. The context file may also state where the project's lasting knowledge is recorded and what to read before working in an area of the project, in its own words and under any heading; a line that only lists or describes documents directs nothing. The skills that read the environment then also read the documents it directs for the part of the project they work in, before they plan, change, discuss, or answer about it. Lasting knowledge goes where it says: a completed task writes the knowledge its own change makes true there when the file says such knowledge is written with the change, and `/finish-mission` writes the rest. A context file stating neither gives the skills nothing further to read, and finish records lasting changes in it. `/init-mission-base-workflow` then adds the `## Mission Workflow` section to that file, telling anyone working in the project where missions live and how each is named and finished, and commits it under `Workflow-bootstrap: missions`, together with any uncommitted changes `/init` just made to the file. It creates no mission and checks no prerequisites: `/discuss-new-mission-idea` checks them each time it opens an idea, and a mission is created only by promoting one.

To upgrade a project an earlier copy of the plugin (Cairn) set up, go in this order: finish every live milestone with the copy of the plugin it was started under, since Gurita neither finds a milestone directory nor reads a `Milestone-finish:` commit; remove that old copy, as the README's [installation section](../README.md#installation) describes for each host; install Gurita; then run `/init-mission-base-workflow` once more. That run replaces the older `## Milestone Workflow` section whole and moves the principle store from `milestones/answer_decision_principles.md` to the project root in the same commit. What the old copy left behind, its `milestones/README.md` and its numbered milestone directories, is read by nothing and may be removed by hand.

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui','lineColor':'#94a3b8','primaryBorderColor':'#475569'},'flowchart':{'wrappingWidth':9999,'curve':'basis'}}}%%
flowchart TD
    OT1(["/init"])
    OT2(["/init-mission-base-workflow"])
    D0[/"Workflow guidance ready<br/>CLAUDE.md documented"/]

    OT1 --> OT2 --> D0

    classDef setup fill:#f1f5f9,stroke:#475569,color:#0f172a;
    classDef state fill:#fffbeb,stroke:#d97706,color:#78350f,font-style:italic;
    class OT1,OT2 setup;
    class D0 state;
```

### Initializing a mission

From a documented project, or looping back from a just-finished mission (the dashed **next mission** entry from `D5`), a mission is created from an idea, and only from one: this phase's one step is the promotion that ends the ideation stage, so no skill defines a mission from a goal's text. `/promote-mission-idea-to-delivery --idea <path>` places the mission at its **scope**: the one directory holding the core of the work, as deep in the tree as the core allows, and the root `.` only when the core is the project itself. Work the mission also needs elsewhere does not widen the scope, because a mission placed higher overlaps every mission beneath it, and overlapping missions execute one at a time. The promotion works the scope out itself on every run, from the whole idea, the context file with whatever that file directs it to read, and the project's layout, creating the directory when it does not exist yet. No scope can be given, and none is shown for approval: its report names where the mission was placed.

The promotion chooses the mission's title, creates `<scope>/mission_<slug>/` directly in the scope with its three files, the idea's goal filled in, and commits it, together with the idea it marked, under `Mission-definition: <path>`, printing the path every later skill takes as its `--mission <path>`. Nothing further readies the mission: work on it can start at once.

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui','lineColor':'#94a3b8','primaryBorderColor':'#475569'},'flowchart':{'wrappingWidth':9999,'curve':'basis'}}}%%
flowchart TD
    D0[/"Workflow guidance ready<br/>CLAUDE.md documented"/]
    IM1["/promote-mission-idea-to-delivery"]
    D5[/"Mission finished<br/>directory removed, summary in its finish commit"/]
    D1[/"Mission goal defined<br/>requirements.md seeded, path printed"/]

    D0 -->|an idea, shaped in the ideation stage| IM1 --> D1
    D5 -.->|next mission, from an idea of its own| IM1

    classDef init fill:#eff6ff,stroke:#2563eb,color:#1e3a8a;
    classDef state fill:#fffbeb,stroke:#d97706,color:#78350f,font-style:italic;
    class IM1 init;
    class D0,D5,D1 state;
```

### Iterating mission requirements

Drive the mission's requirements to convergence: every important question decided before any task is written.

**Starting state.** `/specify-mission-starting-state` fills the `## Relevant starting state` section of `requirements.md` with the facts the mission's decisions will rest on: what its scope holds now, the adjacent material the goal reaches, the earlier missions whose record bears on it, and what the other live missions in overlapping scopes are deciding or doing. Run later, it refreshes the section in place when the ground has moved since it was last recorded, changing only what no longer holds and adding what is new, and clears every standing recommendation the changed facts undermine; when nothing has moved, it explores nothing and says the starting state is current. You rarely need that re-run by hand, because `/derive-tasks` and `/submit-task` refresh the section themselves when other missions' work has made it stale.

**Review.** `/review-mission-requirements` is the loop's engine. Each pass reconciles the open questions with what is decided, surfaces new gaps as new open questions, each asking one choice, among them how the mission's whole is checked at its end where neither the requirements nor the context file say it, turns every contradiction between recorded decisions into a question naming both entries, and reports the questions still open, an empty list meaning the requirements have converged. Run it after the starting state and again after every answer or two, since answers open new questions. It never answers a question.

**Deciding by hand.** `/discuss-open-question` talks one question through with you, with alternatives, a recommendation, and what would change its mind. When you decide, it shows the answer and asks for your approval, and on approval runs `/answer-open-question` in the same conversation, which records what you decided, word for word, with your rationale in the commit body. When a discussion shows that the goal itself must change, it shows the revised goal it proposes and on approval runs `/modify-mission-goal`, ahead of the answer when both were approved, which revises `## Goal` and clears the recommendations the new goal undermines; loop back through review afterwards.

**Annotating in batch.** Two optional passes do for every question at once what a discussion does for one, split at the seam between listing options and picking one. `/provide-alternatives-to-all-open-questions` gives every question that has none yet a set of alternatives, distinct from one another and together covering the decision, not doing the thing included where that is viable, one subagent per question. A set, once written, is never changed by a later pass, so the options you read are the options that are picked from. `/recommend-all-open-questions` then picks one alternative per question, weighing the whole set at once so the picks agree with one another, with a one-line rationale, the principles that bore on it, and the sibling outcomes it assumed, marks the one-way doors among them, and puts the questions in the order the answer sweep will record them.

**One-way and two-way doors.** A question is a **one-way door** when recording its recommended answer would be hard to undo: many other decisions build on that answer, it takes relatively much time or resources, or it leaves the repository, as a released format, stored data, or a public name does. A pick that closes off another alternative for good counts too, and in doubt the question is marked; an alternative that was not picked never marks it. Every other question with a recommendation is a **two-way door**: its recorded answer can be gone back on. `/recommend-all-open-questions` makes the mark together with the pick, with one sentence naming what cannot be undone, and puts the one-way doors, with every question they depend on, at the front of `open_questions.xml`, so the questions that matter most are the first you read. The mark stands as long as its pick does and is cleared with it. There is no way to change a mark alone, so when you disagree with one, or with its absence, act on the question instead: answer an unmarked question by hand before its pick is recorded, record the pick of a marked one with `/answer-open-question-with-recommendation`, or clear the pick, as the [skill reference](skill-reference.md) describes under the recommendation pass, and run the pass again.

**Recording.** `/answer-open-question-with-recommendation` records one question's recommendation as its answer, `/answer-open-question-with-alternative` records the alternative you name by its id instead, and `/answer-all-open-questions-with-recommendation`, the answer sweep, records every standing recommendation unattended, marked or not, the one-way doors and what they depend on first, and each pick only after the sibling picks it assumed. However an answer is recorded, the decision is written into `## Decisions` first and the question is removed after, and every other question whose recommendation assumed a different outcome of this one has its pick cleared, keeping its alternatives, so an override costs only a re-run of the recommendation pass. When a single-question answer contradicts a recorded decision it plainly replaces, that entry is rewritten in place; when it only arguably does, the pair is noted under `## Noted contradictions`, a section that stands only while a note does, for the next review pass to ask about. A conflict question, one asking which of two decisions stands, is answered by rewriting the losing entry. The answer sweep judges nothing: it records every pick as given and leaves contradictions and moot entries to the next review pass.

The order this gives is: hand answers first, each its own run, then one re-run of `/recommend-all-open-questions`, which picks again for exactly the questions those answers cleared, then the answer sweep for the rest. The mark leaves this order as it is and adds only which questions to answer by hand: the one-way doors. You can still go through every question yourself. So reading the annotated set and recording your own answers is one sitting between the first recommendation pass and its re-run. A wrong recorded answer is corrected by reverting its commit, which reopens the question, and answering again. Repeat until no open question remains; a contradiction note still standing never blocks `/derive-tasks`.

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui','lineColor':'#94a3b8','primaryBorderColor':'#475569'},'flowchart':{'wrappingWidth':9999,'curve':'basis'}}}%%
flowchart TD
    D1[/"Mission goal defined<br/>requirements.md seeded, path printed"/]
    ITM0["/specify-mission-starting-state"]
    ITM1["/review-mission-requirements"]
    ITM2["/provide-alternatives-to-all-open-questions"]
    ITM3["/discuss-open-question"]
    ITM4["/answer-open-question"]
    ITM5["/recommend-all-open-questions"]
    ITM8["/answer-all-open-questions-with-recommendation"]
    D2[/"Requirements finalized<br/>all open questions resolved"/]

    D1 --> ITM0 --> ITM1

    ITM1 -.->|provide alternatives| ITM2
    ITM2 -.->|annotate recommendations| ITM5
    ITM5 -.->|discuss wrong recommendations| ITM3 --> ITM4
    ITM5 -.->|choose from alternatives| ITM4

    ITM4 -.->|re-pick the questions the answers cleared| ITM5
    ITM5 -.->|apply recommendation to remaining questions| ITM8

    ITM8 -.->|repeat until satisfied| ITM1

    ITM8 --> D2

    classDef req fill:#faf5ff,stroke:#9333ea,color:#581c87;
    classDef optional stroke-dasharray:5 4;
    classDef state fill:#fffbeb,stroke:#d97706,color:#78350f,font-style:italic;
    class ITM0,ITM1,ITM2,ITM3,ITM4,ITM5,ITM8 req;
    class ITM2,ITM3,ITM5,ITM8 optional;
    class D1,D2 state;
```

### Automated one-shot task derivation and completion

Hands-off execution. `/derive-tasks` turns the converged `requirements.md` into an ordered `TASKS_TODO.md` of brief-level tasks, each a title and one to three sentences on what is to be achieved, why, and how it would be verified, and writes the whole list in one commit. The list ends on the check of the mission's whole that the requirements or the context file describe, unless a decision says the mission needs none, and that check is completed like any other task. Where two recorded decisions cannot both hold, the one recorded later governs. `/complete-all-tasks` then works through the list top to bottom, one fresh subagent per task: each derives the task's acceptance bar from its brief and the mission's decisions, does the work, verifies it against that bar, and removes the task from the list, and the run commits each task on its own. The run stops at the first task that fails or cannot be committed, keeping every earlier task committed and the failed task's partial work in the tree, for a later run to resume.

**The scope gate.** A mission is **started** once tasks were ever entered into its list, and a started mission holds its scope until `/finish-mission` removes its directory. While another started mission's scope is the same directory as this one's, one enclosing it, or one beneath it, task entry and task completion stop with that mission's path listed. Defining and preparing a mission never waits on the gate, so you can decide a second mission's questions while the first one runs; missions in disjoint scopes execute at the same time. The gate reads the git history, so it refuses to open in a shallow clone; fetch the full history first (`git fetch --unshallow`).

**A refreshed starting state.** A mission that waited at the gate meets ground the holder changed. When other missions' work has landed in the scope since the starting state was recorded, `/derive-tasks` and `/submit-task` refresh the section themselves before they write, as a `Starting-state:` commit of their own, and derive against the refreshed facts and the decisions as recorded. Every chain on the [ways of using Gurita](ways-of-using.md) page that derives and completes tasks also opens with the starting-state line and one review pass, so the decisions are weighed against the refreshed facts before tasks are written.

**Past work.** Before changing an existing file that the mission's `requirements.md` does not explain, a completing runner may read the completed tasks that changed it and the decisions behind them. Where an earlier mission chose something on purpose that the task as briefed would undo, the runner meets the brief in a way that keeps it wherever such a way exists. A completed task's whole record is its `Task-completion:` commit: the subject carries its title, the diff its brief as the section removed from `TASKS_TODO.md`, and the body the acceptance bar the work was verified against.

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui','lineColor':'#94a3b8','primaryBorderColor':'#475569'},'flowchart':{'wrappingWidth':9999,'curve':'basis'}}}%%
flowchart TD
    D2[/"Requirements finalized<br/>all open questions resolved"/]
    AI1["/derive-tasks"]
    AI2["/complete-all-tasks"]
    D3[/"Ordered task list completed and committed"/]

    D2 --> AI1 --> AI2 --> D3

    classDef auto fill:#ecfdf5,stroke:#059669,color:#064e3b;
    classDef state fill:#fffbeb,stroke:#d97706,color:#78350f,font-style:italic;
    class AI1,AI2 auto;
    class D2,D3 state;
```

### Semi-manual follow-up and adjustments

Inline, conversational adjustments after the automated pass. `/discuss-in-mission-context --mission <path> <question>` is the mission's catch-all conversation, at any time: it answers a question about the mission, finished work and earlier missions included, and such a run only reads. When what you want is the work of another skill that takes the mission, it shows that skill with its arguments and on approval runs it in the same conversation. When no skill matches and you want something changed, it shows a short plan naming every file it will change and on approval carries it out in one `Context-change: <path>` commit. A plan changes only the mission's `requirements.md`, `open_questions.xml`, and `TASKS_TODO.md`, each as the skills that write it do, and never a deliverable: a fix to a deliverable becomes a task, so it still lands as a completed task with its verified bar. A headless run ends once the proposal or the plan is printed. `/discuss-new-task` clarifies an issue found mid-flight into one or more task descriptions, shows them for your approval, and on approval runs `/submit-task` for each in the same conversation. `/submit-task` adds one clear task to the list, at the end or before or after a task you name, checking the scope gate and refreshing a stale starting state as `/derive-tasks` does. `/complete-task` completes a single task inline, exactly as a `/complete-all-tasks` subagent would, with the conversation kept for follow-up tweaks. Repeat until satisfied.

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui','lineColor':'#94a3b8','primaryBorderColor':'#475569'},'flowchart':{'wrappingWidth':9999,'curve':'basis'}}}%%
flowchart TD
    D3[/"Ordered task list completed and committed"/]
    SM0["/discuss-in-mission-context"]
    SM1["/discuss-new-task"]
    SM2["/submit-task"]
    SM3["/complete-task"]
    D4[/"Follow-up adjustments completed"/]

    D3 --> SM1
    D3 -.->|ask, hand over, or adjust the mission files| SM0
    SM1 --> SM2 --> SM3
    SM3 -.->|repeat until satisfied| SM1
    SM3 --> D4

    classDef manual fill:#fff7ed,stroke:#ea580c,color:#7c2d12;
    classDef optional stroke-dasharray:5 4;
    classDef state fill:#fffbeb,stroke:#d97706,color:#78350f,font-style:italic;
    class SM0,SM1,SM2,SM3 manual;
    class SM0,SM1,SM3 optional;
    class D3,D4 state;
```

### Ending a mission

Close out. `/finish-mission` checks that no open question and no task remains, composes a short summary of the mission from its goal, decisions, and completed tasks, records the mission's lasting changes to how the project is worked on, and removes the mission's directory in one `Mission-finish: <path>` commit whose body is the mission's title and that summary, every lasting-change edit riding in the same commit. Where the mission's goal names the idea the mission was handed over from and that idea's directory still stands, the same commit removes the idea's directory beside the mission's: a carried-out idea leaves with its mission, and no other skill removes an idea. Where the context file states where lasting knowledge is recorded, finish writes each change in the place it states for that kind of knowledge, leaving out what the documents there already hold, and keeps the rules the project states for those documents; when the project states a check for them, the check must pass before the commit, and if it still fails after one repair, finish stops with its edits left uncommitted. A change none of the stated places fits is written nowhere and listed in finish's report for you to place by hand, the mission finishing all the same. Where the context file states no such place, the lasting changes go into the context file itself. A mission is finished exactly when its directory is gone: its files stand in the commit before the finish, later skills read its summary back from the finish commit, and reverting that commit makes the mission live again, its idea standing again with it. A finished mission's answer set is closed, and the next `/train-principle-store`, described [below](#the-answer-principle-learning-loop), reads it together with every other mission finished since the store was last trained; finish never runs a training. From `D5` the loop returns to the ideation stage for the next idea, and through its promotion to **Initializing a mission**.

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui','lineColor':'#94a3b8','primaryBorderColor':'#475569'},'flowchart':{'wrappingWidth':9999,'curve':'basis'}}}%%
flowchart TD
    D4[/"Follow-up adjustments completed"/]
    EM1["/finish-mission"]
    D5[/"Mission finished<br/>directory removed, summary in its finish commit"/]
    EM2["/train-principle-store"]

    D4 --> EM1 --> D5
    D5 -.->|optional: train principles| EM2

    classDef finish fill:#fef2f2,stroke:#e11d48,color:#881337;
    classDef optional stroke-dasharray:5 4;
    classDef state fill:#fffbeb,stroke:#d97706,color:#78350f,font-style:italic;
    class EM1,EM2 finish;
    class EM2 optional;
    class D4,D5 state;
```

## How skills commit

You never stage anything by hand. **Every skill that changes files ends by committing exactly those files**, and only them: whatever else your working tree or index holds, your own uncommitted edits or another run's work included, stays out of the commit. Each commit's subject opens with a marker naming what the skill did:

| Subject | Made by |
|---|---|
| `Workflow-bootstrap: missions` | `/init-mission-base-workflow` |
| `Idea-opening: <idea path>` | `/discuss-new-mission-idea`, when it writes the idea and again for what its conversation settles |
| `Idea-review: <idea path>` | `/review-mission-idea` |
| `Idea-input: <idea path>` | `/discuss-mission-idea-open-question` |
| `Idea-change: <idea path>` | `/discuss-in-mission-idea-context`, one per fact it wrote or plan you confirmed |
| `Mission-definition: <path>` | `/promote-mission-idea-to-delivery`, the new mission and the marked idea together |
| `Starting-state: <path>` | `/specify-mission-starting-state`, and `/derive-tasks` or `/submit-task` when they refresh a stale starting state |
| `Requirements-review: <path>` | `/review-mission-requirements` |
| `Alternatives-annotation: <Short Title>` | `/provide-alternatives-to-all-open-questions`, one per question |
| `Recommendation-annotation: <path>` | `/recommend-all-open-questions`, the picks of a run together |
| `Question-ordering: <path>` | `/recommend-all-open-questions`, only when the new order moved a question |
| `Manual-answer: <Short Title>` | `/answer-open-question` |
| `Alternative-answer: <Short Title>` | `/answer-open-question-with-alternative` |
| `Recommendation-answer: <Short Title>` | `/answer-open-question-with-recommendation`, and the answer sweep, one per answer |
| `Goal-revision: <path>` | `/modify-mission-goal` |
| `Task-derivation: <path>` | `/derive-tasks` |
| `Task-submission: <task title>` | `/submit-task` |
| `Task-completion: <task heading>` | `/complete-all-tasks`, one per task, and `/complete-task` |
| `Context-change: <path>` | `/discuss-in-mission-context`, one per confirmed plan |
| `Mission-finish: <path>` | `/finish-mission` |
| `Principle-training: answer_decision_principles.md` | `/train-principle-store` |

A subject that names a mission names it by its path, trailing slash included, so two missions that share a slug in different scopes never share a subject, and a subject that names an idea names it by its directory's path in the same way. One unit of work is one commit: each answer, each annotated question, and each completed task lands on its own, so reverting one commit undoes exactly that unit, and reverting an answer reopens its question. A completed task's commit carries its verified acceptance bar as the body, a finish commit the mission's summary, an answer commit the rationale behind the answer, or the chosen alternative's text, and a catch-all's commit a few lines on what changed and why. A run that changes nothing commits nothing rather than making an empty commit. `/discuss-open-question` and `/discuss-new-task` change no files and never commit: what they settle is recorded by the skill they run on approval. Of the two catch-alls, `/discuss-in-mission-context` commits only a plan you confirmed, and `/discuss-in-mission-idea-context` a plan you confirmed or a new fact you stated.

The git log is the project's record of finished work: completed tasks and finished missions are read back from their commits, not from files. Read it in a full clone when the whole of it matters, since a shallow clone holds only part of the history.

The three answer subjects also tell answers apart by where they came from. `/train-principle-store` reads `Manual-answer:` and `Alternative-answer:` as answers you chose over the recommendation, the strongest signal it learns from, and `Recommendation-answer:` as an accepted recommendation, weighed by how early in its mission you accepted it.

## The answer-principle-learning loop

Open questions get resolved through deliberation, and the project *learns* from the answers you record. Confirmed answering principles accumulate in `answer_decision_principles.md`, a single project-wide store at the project **root**, above any one mission, so principles carry across missions. Each is a short keep-or-eliminate rule that the recommendations read as advice.

- **Teaching flow.** Deliberate a question with `/discuss-open-question` and record your answer with `/answer-open-question`, or pick a different embedded option with `/answer-open-question-with-alternative`. The rule behind your answer is not generalized on the spot: `/train-principle-store` distils it later, over several missions at once. A training reads the recorded answers of every mission finished since the store was last trained, and only finished ones, so each mission is read once, with its answer set closed; the first training reads every finished mission. Each mission's answers are first condensed by a subagent of its own, and the training then treats the store and those condensed answers as one body of principles, so any entry may be added, revised, generalized, merged, or pruned, one no new answer touched included. Answers weigh by how they were given: an override, or an answer of your own, carrying your reason teaches a principle by itself; a recommendation you accepted in the first quarter of its mission's answers counts as a conscious acceptance, a new principle drawn from such acceptances only where the same reasoning recurs across several of them; a later acceptance is weaker evidence that only reinforces or flags the entries already stored, and only when several line up. An override that records no reason is never asked about: it counts through the option you chose over the recommendation, and overrides recurring in one direction across missions can surface or flag a principle where one alone cannot. The training asks you something only where the answers pull apart on a direction, one question per split, asking which of the two leanings the store should hold; everything else reaches you as the rewritten store, written in place for you to review with `git diff -- answer_decision_principles.md` or your editor's diff. You may ask for changes in conversation; one confirmation commits the store under `Principle-training: answer_decision_principles.md`, whose place in the log marks which missions have been trained from, and declining restores the store as it was and leaves those missions new for the next training. Gurita for VS Code's Settings window counts the missions finished since the last training and starts one on a click.
- **Recommendation advice.** A confirmed principle that bears on a question is a strong default in favour of the option it supports, in `/discuss-open-question` and `/recommend-all-open-questions` alike: merit may override it only for a reason stated in the recommendation, and it never rules an option out. Whenever a principle steered a pick, the recommendation cites it beside the pick, never inside the text an answer records, so the decision written into `requirements.md` carries no citation. Principles advise recommendations; they never answer a question themselves.
- **Correction loop.** There is no dedicated correction skill. To correct a wrong recorded answer, revert its commit, which reopens the question, and record it again. A principle that steered a recommendation wrong is reconciled by the next training after the mission finishes: your corrective answer is an override of a recommendation that cited the principle, so the training narrows, generalizes, replaces, or prunes it in the rewrite you review. For a principle that is plainly wrong now, edit the plain-Markdown store by hand; the next training builds its rewrite over your uncommitted edits, and its commit carries them.
