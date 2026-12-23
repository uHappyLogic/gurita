#!/usr/bin/env python3
"""The stand-in for the `claude` CLI that `capture_demo.js` places first on `PATH` while it
records the listing's demo GIF, so every run it starts is deterministic and starts no model
session.

Stdlib only, Python 3.9 or later. It takes the command line a recipe line or the task run gives
`claude` (a prompt opening with `/gurita:<skill>`, with or without `-p`, and any further flags,
which it ignores), carries out a scripted version of that skill in the seeded sample project, from
the project root the run starts in, and ends its print on the skill's fixed console line, so the
runner's check reads the line a real run would end on. What each skill leaves in the tree and the
log is what the real one leaves, under the subject the real one uses.

The journey, one idea carried from **New idea** to **Finish mission**, runs these, in order:

- New idea: `discuss-new-mission-idea <text>` opens the idea `ideas/savings-goals/` and commits it
  under `Idea-opening: <idea path>`. The idea is the same whatever the text says; it is written for
  "Show how long a savings goal takes at a fixed amount a month, with one short command that
  stores nothing". Run without `-p`, the session then stays open, as a real interactive one does,
  until a line is entered in its terminal or its input ends: the extension opens the new idea's
  window only while the run's terminal still stands.
- Promote to mission: `promote-mission-idea-to-delivery --idea <path>` creates the mission from the
  idea's goal, marks the idea as handed over, and commits both under `Mission-definition: <path>`.
- Review requirements: `specify-mission-starting-state` adds one paragraph to the mission's
  `## Relevant starting state` and commits it under `Starting-state: <path>`, the commit the
  extension reads as the run's first line made; `review-mission-requirements` adds the mission's
  prepared questions and commits them under `Requirements-review: <path>`;
  `provide-alternatives-to-all-open-questions` embeds a prepared alternative set into every question
  lacking one, one `Alternatives-annotation: <Short Title>` commit per question; and
  `recommend-all-open-questions` embeds a prepared pick into every question lacking one, in one
  `Recommendation-annotation: <path>` commit.
- Answer with this alternative: `answer-open-question-with-alternative` records the named
  alternative as a decision and commits it under `Alternative-answer: <Short Title>`.
- Derive and complete tasks: `answer-all-open-questions-with-recommendation` records every standing
  pick, one `Recommendation-answer: <Short Title>` commit each; `derive-tasks` writes the prepared
  task list under `Task-derivation: <path>`; and `complete-task`, one session per task, writes the
  task's files as the recorded decisions have them, whichever alternatives were chosen, checks them,
  and commits them with its verified bar under `Task-completion: <Task Title>`.
- Finish mission: `finish-mission` removes the mission's directory, and its idea's with it, in one
  `Mission-finish: <path>` commit whose body summarizes the mission.

Beside the journey, for the still of the queue's window, it runs `review-mission-idea --idea <path>` on
the idea `ideas/recurring-expenses/`, which adds the idea's prepared question and commits it under
`Idea-review: <idea path>`. It takes several seconds, so the run still goes as the still is taken.

The four skills of Review requirements and the two that record answers also run on the seeded
sample mission, Pocket Ledger Foundations; the rest of the journey is prepared for the savings
goals mission alone. A step taken out of order ends as the real skill does, on its fixed stop line
with nothing changed.

A mission is created, and its questions, decisions, and tasks are written, through the checkout's
own tools under `core/tools/`, and every commit is made through its commit tool, which names its
paths and writes the task run's record into a task's commit.

It also answers the two listings the extension's harness check runs, so the side-bar view and the
Settings window show Claude Code with its Gurita copy installed and up to date:
`plugin list --json` prints one enabled user-scope `gurita@gurita` entry at the checkout's
`VERSION`, the version the package records, and `plugin marketplace list --json` one `gurita`
marketplace read from the distribution repository. Any other skill, a command line naming none, and
a mission or task no script is prepared for print one `Error:` line and exit 1.
"""

import json
import os
import re
import subprocess
import sys
import time

CHECKOUT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.realpath(__file__))))
TOOLS = os.path.join(CHECKOUT, "core", "tools")
VERSION_FILE = os.path.join(CHECKOUT, "VERSION")

PROMPT = re.compile(r"/gurita:([a-z-]+)(?:\s+(.*))?", re.DOTALL)
FLAGGED = re.compile(r"(--mission|--idea)\s+(\S+)\s*(.*)", re.DOTALL)

PAUSE = 0.9

SAMPLE_MISSION = "mission_pocket-ledger-foundations/"

IDEA = "ideas/savings-goals/"
IDEA_DOCUMENT = f"""\
# Savings Goals

## Goal

Let a user of Pocket Ledger ask how long a savings goal takes, as described in `{IDEA}idea.md`: given the amount to reach and the fixed amount put aside each month, one short command says when the goal is reached.

## What it should be like

One short command answers, and nothing about a goal is stored.

## Decisions to be made during delivery

The idea holds what the command answers and that it stores nothing; how it words the answer and takes its amounts is its mission's.

- **Answer wording** How the time a goal takes is written
- **Amount handling** What happens when the amounts do not fit or one is missing
"""

MISSION = "mission_savings-goals/"

STARTING_STATES = {
    SAMPLE_MISSION: (
        "No Python interpreter older than 3.9 is in use on the machines the ledger targets, and no "
        "existing expense data has to be imported: the first entry starts an empty file."
    ),
    MISSION: (
        "The repository holds no source code yet, so the savings command starts as a file of its own, "
        "`savings.py`, one Python 3.9+ script using the standard library alone. It reads no expense and "
        "waits for nothing of the ledger's own mission."
    ),
}

REVIEW_QUESTIONS = {
    SAMPLE_MISSION: [
        ("Category naming", "Should an expense's category be typed freely or chosen from a fixed list?"),
    ],
    MISSION: [
        ("Answer form", "How should the command say how long a goal takes?"),
        ("Uneven goals", "What should the answer say when the last month needs less than the full amount?"),
        ("Missing monthly amount", "What should the command do when it is given a goal and no monthly amount?"),
    ],
}

# The question the review of an idea raises in it, by the idea.
IDEA_QUESTIONS = {
    "ideas/recurring-expenses/": """\
### Which expenses come back

Which expenses of yours come back every month, and on which day? How one is entered rests on it. One sentence naming a few answers it.

Samples:

- Rent on the 1st and a phone bill on the 15th
- Two subscriptions, on whatever day they were taken out
""",
}

ALTERNATIVES = {
    "Data file format": [
        ("CSV", "One CSV file, a header row and one row per expense.",
         "Readable and editable in any spreadsheet.", "Quoting rules must be handled for free-text fields."),
        ("JSON lines", "One JSON object per line, appended per expense.",
         "Appending never rewrites the file.", "Less convenient to open in a spreadsheet."),
        ("SQLite", "One SQLite database file holding an expenses table.",
         "Queries for the summary come for free.", "The file cannot be read or fixed by hand."),
    ],
    "Date input form": [
        ("ISO dates only", "The date is typed as YYYY-MM-DD and nothing else is accepted.",
         "One unambiguous form, trivially parsed.", "Typing today's date is tedious."),
        ("ISO dates and relative words", "YYYY-MM-DD, or the words today and yesterday.",
         "The common case is one short word.", "Two forms to document and test."),
    ],
    "Summary period selection": [
        ("Month flag", "The summary takes --month YYYY-MM, the current month by default.",
         "Matches the month-end reading habit.", "Arbitrary ranges are not possible."),
        ("From and to flags", "The summary takes --from and --to dates, both inclusive.",
         "Any period can be named.", "The usual month needs two dates."),
    ],
    "Category naming": [
        ("Free text", "Any category name the user types is accepted as written.",
         "Nothing to configure before the first expense.", "Typos split one category in two."),
        ("Free text, case-folded", "Any name is accepted, compared and stored case-folded.",
         "Keeps the freedom and merges Food with food.", "Other typos still split categories."),
        ("Fixed list", "Categories come from a fixed list shipped with the tool.",
         "Totals always group cleanly.", "The list never fits everyone."),
    ],
    "Answer form": [
        ("Month count", "The answer is the number of months, such as `12 months`.",
         "The shortest answer to the question asked.", "The date has to be counted out by hand."),
        ("Finishing month", "The answer is the month the goal is reached, such as `March 2027`.",
         "Says at once whether a goal is met in time.", "Two goals are harder to compare."),
        ("Count and month", "The answer gives both, such as `12 months, March 2027`.",
         "Answers how long and by when in one line.", "The longest of the three answers."),
    ],
    "Uneven goals": [
        ("Round up", "A last month that needs less than the full amount counts as a whole month.",
         "One plain number, never too early.", "The smaller last amount goes unsaid."),
        ("Name the last amount", "The answer also names the smaller amount the last month needs.",
         "The plan adds up to the goal exactly.", "A longer line for most goals."),
    ],
    "Missing monthly amount": [
        ("Refuse", "Without a monthly amount the command prints one error line and exits with status 1.",
         "Safe to call from a script.", "The whole command is typed again."),
        ("Ask for it", "Without a monthly amount the command asks for one and waits for it.",
         "Nothing has to be remembered.", "A script calling it would hang."),
    ],
}

PICKS = {
    "Data file format": ("CSV", "a few dozen rows a month stay readable and editable by hand."),
    "Date input form": ("ISO dates and relative words", "most expenses are entered the day they happen."),
    "Summary period selection": ("Month flag", "the summary is read at month end."),
    "Category naming": ("Free text, case-folded", "it keeps entry quick and merges the commonest split."),
    "Answer form": ("Count and month", "a goal is asked about both to compare it and to plan by it."),
    "Uneven goals": ("Round up", "the plan is a rough one, and a month too many never disappoints."),
    "Missing monthly amount": ("Refuse", "one short command that stores nothing should never wait."),
}

COMPUTE = "Compute The Months A Goal Takes"
PRINT = "Print The Answer On The Command Line"
DOCUMENT = "Document The Savings Command"

TASKS = [
    (COMPUTE,
     "Create `savings.py` with a function giving the whole months a savings goal takes at a fixed "
     "monthly amount, the calculation the mission's command rests on. Verified by calling it with a goal "
     "the amount divides evenly and one it does not."),
    (PRINT,
     "Make `savings.py` a command that takes the goal and the monthly amount and prints the answer as the "
     "mission's decisions word it, so a user can ask from a terminal. Verified by running it with both "
     "amounts and with the monthly one left out."),
    (DOCUMENT,
     "Write `docs/savings.md`, showing the command, a sample answer, and what it does with an uneven goal "
     "and a missing amount, so a user finds it without reading the source. Verified by the page's sample "
     "matching what the command prints."),
]

# The parts of `savings.py` that follow a decision, by the question's Short Title and the option recorded.
FINISHING_MONTH = '''

def finishing_month(months):
    """The month reached `months` months from now, such as `March 2027`."""
    today = datetime.date.today()
    year, month = divmod(today.year * 12 + today.month - 1 + months, 12)
    return f"{calendar.month_name[month + 1]} {year}"
'''
COUNT = """{months} month{'' if months == 1 else 's'}"""
CODE = {
    "Answer form": {
        "Month count": f'    answer = f"{COUNT}"\n',
        "Finishing month": "    answer = finishing_month(months)\n",
        "Count and month": f'    answer = f"{COUNT}, {{finishing_month(months)}}"\n',
    },
    "Uneven goals": {
        "Round up": "",
        "Name the last amount": (
            "    last = goal - monthly * (months - 1)\n"
            "    if last != monthly:\n"
            '        answer += f", the last one needing {last}"\n'
        ),
    },
    "Missing monthly amount": {
        "Refuse": (
            "    if len(argv) < 2:\n"
            '        print("Error: give the goal and the monthly amount", file=sys.stderr)\n'
            "        return 1\n"
            "    typed = argv[1]\n"
        ),
        "Ask for it": '    typed = argv[1] if len(argv) > 1 else input("Monthly amount: ")\n',
    },
}

FINISH_BULLETS = [
    "`savings.py` answers how long a savings goal takes at a fixed monthly amount, with one short command.",
    "The answer's wording, the uneven last month, and a missing monthly amount follow the mission's recorded decisions.",
    "Nothing about a goal is stored, and the ledger's own files are untouched.",
    "`docs/savings.md` shows the command with a sample answer.",
]


def escape(text):
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


class Unprepared(Exception):
    """A mission, idea, or task no script is prepared for: one `Error:` line and exit 1."""


def tool(name, *args, body=None):
    """Runs one of the plugin's tools and returns its print; its own `Error:` line reaches the terminal."""
    result = subprocess.run(
        [sys.executable, os.path.join(TOOLS, f"{name}.py"), *args],
        input=body if body is not None else "",
        stdout=subprocess.PIPE,
        encoding="utf-8",
        check=True,
    )
    return result.stdout


def listed(mission, *flags):
    return tool("open_questions", "list", *flags, mission).splitlines()


def commit(subject, *paths, body=None, remove=()):
    removals = [word for path in remove for word in ("--remove", path)]
    tool("commit", "--subject", subject, *(["--body", body] if body else []), *removals, "--", *paths)


def read(*parts):
    with open(os.path.join(*parts), encoding="utf-8") as handle:
        return handle.read()


def write(path, text):
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with open(path, "w", encoding="utf-8") as handle:
        handle.write(text)


def section(document, heading):
    """The body of the document's section under `heading`, a whole heading line, or None without one."""
    level = heading.split(" ", 1)[0]
    found = re.search(rf"^{re.escape(heading)}\n(.*?)(?=^#{{2,{len(level)}}} |\Z)", document, re.DOTALL | re.MULTILINE)
    return found.group(1).strip() if found else None


def title_of(document):
    return document.split("\n", 1)[0].removeprefix("# ").strip()


def prepared(scripts, mission):
    if mission not in scripts:
        raise Unprepared(f"the demo stand-in has no script for the mission {mission}")
    return scripts[mission]


def handed_over_as(document):
    """The mission an idea's document says it was handed over as, or None."""
    found = re.match(r"Handed over as `([^`]+)`", section(document, "## Open questions") or "")
    return found.group(1) if found else None


def say(text, pause=PAUSE):
    print(text, flush=True)
    time.sleep(pause)


def open_idea(_, text):
    if not text:
        say("Idea not opened — no text was given to open it from.", 0)
        return
    if os.path.exists(IDEA):
        raise Unprepared(f"the demo stand-in opens one idea, and {IDEA} already stands")
    say("Reading the project and the missions record.")
    say("Writing the idea from what you described.")
    write(f"{IDEA}idea.md", IDEA_DOCUMENT)
    commit(f"Idea-opening: {IDEA}", f"{IDEA}idea.md")
    say(f"Idea opened.\nOpened at {IDEA}", 0)


def promote(idea, _):
    path = f"{idea}idea.md"
    document = read(path)
    goal = section(document, "## Goal")
    if handed_over_as(document):
        say("Mission not defined — the idea was already handed over.", 0)
        return
    if not goal:
        say("Mission not defined — the idea holds no goal.", 0)
        return
    say("Reading the idea and the project's layout.")
    subject, mission = tool("define_mission", "--at", ".", "--title", title_of(document), body=goal).splitlines()
    mark = (f"Handed over as `{mission}`. Every open question under this line stood open then and is left "
            f"unanswered; an answer may since stand in `{mission}requirements.md`, and none is promised.\n")
    heading = "## Open questions\n"
    standing = re.findall(r"^### (.+)$", section(document, heading.strip()) or "", re.MULTILINE)
    if f"\n{heading}" in document:
        document = document.replace(f"\n{heading}", f"\n{heading}\n{mark}", 1)
    else:
        document = f"{document.rstrip()}\n\n{heading}\n{mark}"
    write(path, document)
    commit(subject, mission, path)
    report = ["Mission defined.", f"Placed at {mission}"]
    if standing:
        report += ["Left unanswered in the idea:", *standing]
    say("\n".join(report), 0)


def review_idea(idea, _):
    path = f"{idea}idea.md"
    document = read(path)
    if handed_over_as(document):
        say("Idea not reviewed — the idea was handed over.", 0)
        return
    if idea not in IDEA_QUESTIONS:
        raise Unprepared(f"the demo stand-in has no script for the idea {idea}")
    question = IDEA_QUESTIONS[idea]
    title = question.split("\n", 1)[0].removeprefix("### ")
    say("Reading the idea and the missions record.", PAUSE * 4)
    say("Forecasting the decisions a mission of it would meet.", PAUSE * 4)
    if question in document:
        say(f"Idea unchanged — the review found nothing to raise or list.\n{title}", 0)
        return
    heading = "## Open questions\n"
    ahead = "" if f"\n{heading}" in document else f"\n{heading}"
    write(path, f"{document.rstrip()}\n{ahead}\n{question}")
    commit(f"Idea-review: {idea}", path)
    say(f"Idea reviewed.\n{title}", 0)


def starting_state(mission, _):
    paragraph = prepared(STARTING_STATES, mission)
    say("Reading the project and the missions record.")
    say("Exploring the scope for what the goal reaches.")
    requirements = f"{mission}requirements.md"
    text = read(requirements).replace("\n\n## Decisions\n", f"\n\n{paragraph}\n\n## Decisions\n", 1)
    write(requirements, text)
    commit(f"Starting-state: {mission}", requirements)
    say("Starting state recorded.", 0)


def review(mission, _):
    questions = prepared(REVIEW_QUESTIONS, mission)
    say("Reading the requirements against the open questions.")
    for title, question in questions:
        tool("open_questions", "add", mission, title, body=question + "\n")
        say(f"Added a question: {title}", PAUSE / 2)
    commit(f"Requirements-review: {mission}", f"{mission}open_questions.xml")
    say("Requirements reviewed.", 0)


def alternatives(mission, _):
    questions = listed(mission, "--without-alternatives")
    say(f"Dispatching {len(questions)} alternatives agents.")
    for title in questions:
        lines = []
        for option, what, advantage, drawback in ALTERNATIVES[title]:
            lines.append(f'<alternative id="{escape(option)}">{escape(what)}'
                         f"<advantage>{escape(advantage)}</advantage>"
                         f"<drawback>{escape(drawback)}</drawback></alternative>")
        tool("open_questions", "embed", "--alternatives", mission, title, body="\n".join(lines) + "\n")
        commit(f"Alternatives-annotation: {title}", f"{mission}open_questions.xml")
        say(f"  {title}: {len(lines)} alternatives")
    say("Alternatives embedded.", 0)


def recommendations(mission, _):
    questions = listed(mission, "--without-recommendation")
    say(f"Weighing {len(questions)} questions together.")
    lifted = []
    for title in questions:
        option, rationale = PICKS[title]
        tool("open_questions", "embed", "--recommendation", mission, title,
             body=f'<recommendation option="{escape(option)}">{escape(rationale)}</recommendation>\n')
        lifted.append(f"{option} — {rationale}")
        say(f"  {title}: {option}", PAUSE / 2)
    commit(f"Recommendation-annotation: {mission}", f"{mission}open_questions.xml",
           body="\n".join(lifted))
    say("Recommendations embedded.", 0)


def record(mission, title, option, subject, body):
    """Folds the option's own text under a heading of the question's title, and removes the question."""
    lifted = tool("open_questions", "lift", mission, title, "--alternative", option).strip()
    option, what = lifted.split(" — ", 1)
    tool("requirements", "fold", mission, "--section", title, body=what + "\n")
    tool("open_questions", "remove", mission, title, "--option", option)
    commit(f"{subject}: {title}", f"{mission}open_questions.xml", f"{mission}requirements.md", body=body or lifted)


def answer(mission, text):
    title, option = (re.split(r"\.\s+", text, maxsplit=1) + [""])[:2]
    known = {name.casefold(): name for name in listed(mission)}
    if title.casefold() not in known or not option:
        say(f"Alternative not recorded — the lift was refused.\nNo open question and alternative match: {text}", 0)
        return
    say("Reading the question and the picks beside it.")
    record(mission, known[title.casefold()], option, "Alternative-answer", None)
    say("Answer recorded.", 0)


def answer_all(mission, _):
    walked = tool("open_questions", "walk", mission).splitlines()
    if not walked:
        say("No recommendations recorded — no question carries one.", 0)
        return
    say(f"Recording {len(walked)} recommendations.")
    for title in walked:
        pick = tool("open_questions", "lift", mission, title).strip()
        record(mission, title, pick.split(" — ", 1)[0], "Recommendation-answer", pick)
        say(f"  {title}: {pick.split(' — ', 1)[0]}", PAUSE / 2)
    say("Recommendations recorded.", 0)


def stands_open(mission, stop, closing):
    """Prints the stop a skill makes on standing open questions, and says whether any stands."""
    titles = listed(mission)
    if titles:
        bullets = "\n".join(f"- {title}" for title in titles)
        say(f"{stop}: the following open questions must be resolved first:\n{bullets}\n\n"
            f"Each listed question must be answered, since {closing}.", 0)
    return bool(titles)


def derive(mission, _):
    tasks = prepared({MISSION: TASKS}, mission)
    if stands_open(mission, "Cannot derive tasks", "tasks are derived only once no open question stands"):
        return
    say("Reading the requirements and the project.")
    for title, _ in tasks:
        say(f"  {title}", PAUSE / 2)
    tool("task_list", "initialize", mission, body="\n".join(f"## {title}\n\n{brief}\n\n---\n" for title, brief in tasks))
    commit(f"Task-derivation: {mission}", f"{mission}TASKS_TODO.md")
    say("Tasks derived.", 0)


def decisions(mission):
    """The option and its text recorded for each question of the mission, by the question's Short Title."""
    document = read(mission, "requirements.md")
    found = {}
    for title, _ in REVIEW_QUESTIONS[mission]:
        body = section(document, f"### {title}")
        chosen = [option for option, what, *_ in ALTERNATIVES[title] if what == body]
        if not chosen:
            raise Unprepared(f"the demo stand-in finds no prepared decision under {title}")
        found[title] = (chosen[0], body)
    return found


def savings_source(decided, command):
    """The text of `savings.py`, the calculation alone or with the command, as the decisions have it."""
    parts = {title: CODE[title][option] for title, (option, _) in decided.items()}
    dated = command and "finishing_month" in parts["Answer form"]
    imports = (["calendar", "datetime"] if dated else []) + ["math"] + (["sys"] if command else [])
    text = '"""How long a savings goal takes at a fixed amount a month."""\n\n'
    text += "".join(f"import {name}\n" for name in imports)
    text += "from decimal import Decimal, InvalidOperation\n" if command else ""
    text += '''

def months_to_goal(goal, monthly):
    """The whole months it takes to reach `goal` at `monthly` a month."""
    return math.ceil(goal / monthly)
'''
    if not command:
        return text
    text += FINISHING_MONTH if dated else ""
    text += '''

def main(argv):
    if not argv:
        print("Error: give the goal to reach", file=sys.stderr)
        return 1
''' + parts["Missing monthly amount"] + '''\
    try:
        goal, monthly = Decimal(argv[0]), Decimal(typed)
    except InvalidOperation:
        print("Error: an amount is not a number", file=sys.stderr)
        return 1
    if not (goal > 0 and monthly > 0):
        print("Error: both amounts must be above zero", file=sys.stderr)
        return 1
    months = months_to_goal(goal, monthly)
''' + parts["Answer form"] + parts["Uneven goals"] + '''\
    print(answer)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
'''
    return text


def ran(*args):
    """What a command run in the project prints, its bytecode kept out of the tree."""
    result = subprocess.run([sys.executable, "-B", *args], input="100\n", capture_output=True, encoding="utf-8")
    return (result.stdout + result.stderr).strip()


def compute_task(decided):
    write("savings.py", savings_source(decided, False))
    even, uneven = ran("-c", "import savings; print(savings.months_to_goal(1200, 100), savings.months_to_goal(1250, 100))").split()
    return ["savings.py"], [
        "`savings.py` stands at the root, imports the standard library alone, and holds `months_to_goal(goal, monthly)`.",
        f"`months_to_goal(1200, 100)` gives {even}, the goal the amount divides evenly, and `months_to_goal(1250, 100)` gives {uneven}.",
    ]


def print_task(decided):
    write("savings.py", savings_source(decided, True))
    asked = ", with 100 typed where it asks," if decided["Missing monthly amount"][0] == "Ask for it" else ""
    return ["savings.py"], [
        f"`python3 savings.py 1200 100` prints `{ran('savings.py', '1200', '100')}`, the form decided under Answer form.",
        f"`python3 savings.py 1250 100` prints `{ran('savings.py', '1250', '100')}`, as decided under Uneven goals.",
        f"`python3 savings.py 1200`{asked} prints `{ran('savings.py', '1200')}`, as decided under Missing monthly amount.",
    ]


def document_task(decided):
    sample = ran("savings.py", "1200", "100")
    write("docs/savings.md", (
        "# Savings goals\n\nAsk how long a savings goal takes at a fixed amount a month:\n\n"
        f"```\n$ python3 savings.py 1200 100\n{sample}\n```\n\n"
        "The first amount is the goal, the second what you put aside each month. Nothing is stored.\n\n"
        + "".join(f"- {decided[title][1]}\n" for title in ("Uneven goals", "Missing monthly amount"))
    ))
    return ["docs/savings.md"], [
        f"`docs/savings.md` shows `python3 savings.py 1200 100` with the answer the command prints, `{sample}`.",
        "The page says what the command does with an uneven goal and with a missing monthly amount, as decided.",
    ]


CARRIED_OUT = {COMPUTE: compute_task, PRINT: print_task, DOCUMENT: document_task}


def complete(mission, name):
    remaining = re.findall(r"^## (.+)$", read(mission, "TASKS_TODO.md"), re.MULTILINE)
    matching = [title for title in remaining if name and name.casefold() in title.casefold()]
    if not matching:
        say("\n".join(["No task matches the given name.", *remaining]), 0)
        return
    title = matching[0]
    if mission != MISSION or title not in CARRIED_OUT:
        raise Unprepared(f"the demo stand-in has no script for the task {title}")
    say("Reading the task and deriving its acceptance bar.")
    paths, bar = CARRIED_OUT[title](decisions(mission))
    say(f"Wrote {', '.join(paths)}.")
    say("Verified every criterion of the bar.")
    tool("task_list", "remove", mission, title)
    commit(f"Task-completion: {title}", *paths, f"{mission}TASKS_TODO.md",
           body="\n".join(f"- {criterion}" for criterion in bar))
    say("Task completed.", 0)


def finish(mission, _):
    bullets = prepared({MISSION: FINISH_BULLETS}, mission)
    if stands_open(mission, "Cannot finish the mission", "a mission is finished only once no open question stands"):
        return
    if re.search(r"^## ", read(mission, "TASKS_TODO.md"), re.MULTILINE):
        say("Cannot finish the mission: tasks remain to be completed.\n"
            "The remaining tasks must be completed or moved to another mission.", 0)
        return
    say("Reading the requirements and the completed tasks.")
    requirements = read(mission, "requirements.md")
    named = re.findall(r"ideas/[^/\s`]+/", section(requirements, "## Goal") or "")
    ideas = [idea for idea in dict.fromkeys(named)
             if os.path.exists(f"{idea}idea.md") and handed_over_as(read(idea, "idea.md")) == mission]
    say("Composing the mission's summary.")
    commit(f"Mission-finish: {mission}", remove=[mission, *ideas],
           body="\n".join([title_of(requirements), "", *(f"- {bullet}" for bullet in bullets)]))
    say("Mission finished.", 0)


# Each skill by the flag its prompt names its mission or idea with, or None for the one that takes none.
SKILLS = {
    "discuss-new-mission-idea": (None, open_idea),
    "promote-mission-idea-to-delivery": ("--idea", promote),
    "review-mission-idea": ("--idea", review_idea),
    "specify-mission-starting-state": ("--mission", starting_state),
    "review-mission-requirements": ("--mission", review),
    "provide-alternatives-to-all-open-questions": ("--mission", alternatives),
    "recommend-all-open-questions": ("--mission", recommendations),
    "answer-open-question-with-alternative": ("--mission", answer),
    "answer-all-open-questions-with-recommendation": ("--mission", answer_all),
    "derive-tasks": ("--mission", derive),
    "complete-task": ("--mission", complete),
    "finish-mission": ("--mission", finish),
}

# The document that must stand at the path a flag names, as the shared resolutions ask, and the stop without it.
RESOLVED = {
    "--mission": ("requirements.md", "No mission resolved — pass --mission with a live mission's path."),
    "--idea": ("idea.md", "No idea resolved — pass --idea with the idea's directory path, trailing slash included."),
}


def run_skill(name, text):
    flag, script = SKILLS[name]
    path = None
    if flag:
        found = FLAGGED.match(text)
        document, stop = RESOLVED[flag]
        path = found.group(2) if found and found.group(1) == flag else ""
        if not path.endswith("/") or not os.path.exists(path + document):
            say(stop, 0)
            return
        text = found.group(3).strip()
    script(path, text)


def hold_open():
    """Keeps an interactive session standing at its prompt until a line is entered or its input ends."""
    try:
        input("\n> ")
    except EOFError:
        pass


def plugin_listing():
    with open(VERSION_FILE, encoding="utf-8") as handle:
        version = handle.read().strip()
    return [{"id": "gurita@gurita", "scope": "user", "enabled": True, "version": version}]


MARKETPLACE_LISTING = [{"name": "gurita", "source": "github", "repo": "uHappyLogic/gurita-claude"}]


def main(argv):
    if argv == ["plugin", "list", "--json"]:
        print(json.dumps(plugin_listing()))
        return 0
    if argv == ["plugin", "marketplace", "list", "--json"]:
        print(json.dumps(MARKETPLACE_LISTING))
        return 0
    prompts = [arg for arg in argv if arg.startswith("/gurita:")]
    found = PROMPT.fullmatch(prompts[0]) if prompts else None
    if found is None or found.group(1) not in SKILLS:
        print(f"Error: the demo stand-in runs none of: {' '.join(argv)}", file=sys.stderr)
        return 1
    try:
        run_skill(found.group(1), (found.group(2) or "").strip())
    except Unprepared as error:
        print(f"Error: {error}", file=sys.stderr)
        return 1
    except subprocess.CalledProcessError:
        return 1
    if "-p" not in argv and "--print" not in argv:
        hold_open()
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
