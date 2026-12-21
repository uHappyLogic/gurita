"""The read-only missions tool: a project's live missions, read from its working tree, and
its record of finished work, read from its git log.

Usage: python3 <plugin root>/tools/missions.py live [MISSION_PATH]
       python3 <plugin root>/tools/missions.py gate MISSION_PATH
       python3 <plugin root>/tools/missions.py tasks PATH [--with-body [--bodies N] [--with-trailers]]
       python3 <plugin root>/tools/missions.py missions (PATH | --mission MISSION_PATH) [--last N]
       python3 <plugin root>/tools/missions.py summary MISSION_PATH
       python3 <plugin root>/tools/missions.py record PATH
       python3 <plugin root>/tools/missions.py since MISSION_PATH [--missions]
       python3 <plugin root>/tools/missions.py show MISSION_PATH
       python3 <plugin root>/tools/missions.py answers PATH
       python3 <plugin root>/tools/missions.py untrained

Run from the workspace root. Every git read is a read-only git command (git log, git ls-files,
the gate and since queries' git rev-parse, the show query's git show, the answers query's
git cat-file, and the untrained query's git rev-list) run in the working
directory the tool is started from, so git reads PATH relative to that directory, literally
rather than as a pattern; the one file read is each live mission's requirements.md, read from
the working tree for its title and its goal and by the show query whole, and the one file
content read from a commit is a finished mission's requirements.md at its finish commit's
parent, read by the show query, beside the question documents the answers query reads at
each answer commit and its parent. The tool writes no file, commits nothing, and reads no file
of its own.

A live mission is a directory holding a tracked file that matches the discovery pattern
**/mission_*/requirements.md and is present in the working tree: "**/" stands for any run of
leading directories, none included, and "mission_*" for exactly one directory name opening
with mission_. The pattern is matched against the repository paths git ls-files lists, so a
mission_ directory may stand at the root or at any depth beneath it. The tasks query joins a
commit to its mission by the same pattern, read with TASKS_TODO.md in place of
requirements.md, the answers query by the same pattern read with open_questions.xml, and no
other pattern is read.

A finished mission is a mission path that is not live and that the subject of a commit
other than a merge names after the "Mission-finish:" marker, its surrounding spaces trimmed:
a mission path being a path with its trailing slash that the discovery pattern matches read
with requirements.md appended, with no empty, "." or ".." component. When several such
commits name one path, the first the log lists, the latest, is that mission's finish commit,
and its body is the mission's record: its title line, a blank line, and its summary bullets.
Presence wins over the log, so a mission whose finish was reverted, its directory present
again, is live. A mission's scope is the directory holding its own directory, the
repository root for mission_<slug>/ and pkg/ for pkg/mission_<slug>/.

Every commit body the tool prints (the task bars under tasks --with-body, the finish bodies
summary and record print, the answer bodies answers prints) has its outer blank lines trimmed and then drops a trailing
paragraph whose every line is a trailer, "Token: value" with a token of letters, digits, and
hyphens (Co-Authored-By: for instance), so a body that is only an attribution trailer prints
as no body. The one exception is tasks --with-body --with-trailers, which keeps that
paragraph.

Subcommands:
  live [MISSION_PATH]
      print one line for every live mission, ordered by path. Each line is three fields
      separated by single tab characters: the mission path, the directory holding the
      matched requirements.md with its trailing slash, as the definition tool prints it; its
      state, the fixed word "started" when a commit other than a merge modified the
      mission's TASKS_TODO.md after the commit that added it (the path-scoped
      "git log -1 --diff-filter=M" test, one log read per live mission) and the fixed word
      "defined" otherwise; and its title, the text of the first "# " heading of its
      requirements.md with whitespace runs folded to one space, or the fixed placeholder "-"
      when the file holds no such heading.
      When no mission is live the tool prints nothing and exits 0.
      With MISSION_PATH, read and refused as the gate query reads and refuses it, the query
      prints, in the same line and order, only every live mission other than the one
      MISSION_PATH names, started or defined, whose scope equals MISSION_PATH's scope,
      contains it, or lies under it; the mission it names need not be live. Without it the
      query prints every live mission.
  gate MISSION_PATH
      print the missions holding MISSION_PATH's scope, one bare path per line, the
      mission path as the live query prints it, ordered by path: every live mission other
      than the one MISSION_PATH names that is started, by the live query's started test, and
      whose scope equals MISSION_PATH's scope, contains it, or lies under it. MISSION_PATH
      is read lexically relative to the workspace root, as the missions query reads PATH
      ("." components and a trailing slash folded away), and must name a mission_ directory,
      its last component opening with mission_, the directory holding it being its scope; the
      mission it names need not be live. A defined mission holds nothing, and a finished
      one, its directory gone, is not live. The query prints nothing when no mission holds
      the scope and exits 0 whether or not it prints. It first runs
      "git rev-parse --is-shallow-repository" and refuses when that prints "true", since a
      shallow clone's truncated log can read a started mission as defined: the remedy is
      "git fetch --unshallow". A MISSION_PATH naming no mission_ directory (one whose last
      component does not open with mission_, an absolute one, or one leading out of the
      workspace) is refused.
  tasks PATH [--with-body [--bodies N] [--with-trailers]]
      print one line for every commit that changed PATH and whose subject opens with
      "Task-completion:", the completion of one task. Each line is four fields separated
      by single tab characters: the commit's abbreviated hash as git's %h prints it, its
      author date as YYYY-MM-DD, the mission the task belongs to, and the task title,
      which is the subject after the "Task-completion:" marker with its surrounding spaces
      trimmed. The mission is the directory, with its trailing slash, of the one file in
      the commit's whole file list that matches the discovery pattern read with TASKS_TODO.md
      as its last component, **/mission_*/TASKS_TODO.md (the task list the completion
      removed the task from), so a mission_ directory at any depth joins; when no file of
      the list matches, or more than one does, the field holds the fixed placeholder "-" and
      the line is printed all the same. A task commit made before the mission rename, its
      task list standing in no mission_ directory, is therefore listed with the placeholder,
      its bar beneath it under --with-body. The lines are ordered newest first by author
      timestamp, sorted after the log is read, commits sharing a timestamp keeping git's
      order. A commit changed PATH when PATH, a file or a directory, differs between it and
      its parent; merge commits are never listed. PATH may be a mission directory, which
      lists that mission's completed tasks.
      With --with-body each task line is followed by the commit's body, the verified bar
      the task was completed against, every body line printed beneath it indented by four
      spaces (a blank line inside the body included) with the body's outer blank lines
      trimmed and a trailing trailer paragraph dropped, nothing else changed; a commit with
      no body is its task line alone. Every task line stays at column 0, so the next column-0
      line is the next task.
      With --bodies N beside --with-body, N a whole number, every task line is printed and
      only the N newest tasks, the first N lines in the order they are printed in, have their
      bodies beneath them; every older task is its task line alone, the form a commit with no
      body takes, so one reader parses both. Without it every body is printed; --bodies
      without --with-body is refused.
      With --with-trailers beside --with-body each body printed keeps its trailing trailer
      paragraph rather than dropping it: every body line is printed beneath its task line,
      indented by four spaces, with only the body's outer blank lines trimmed, and the tool
      parses nothing of the paragraph, so a reader picks the trailers it needs out of the
      print itself. Without it every body drops the paragraph, as above; --with-trailers
      without --with-body is refused.
      When no task commit changed PATH the tool prints nothing and exits 0 if PATH is
      present in the working tree or was changed by any commit at all, and refuses
      otherwise, a path that is neither being most likely mistyped.
  missions (PATH | --mission MISSION_PATH) [--last N]
      print one line for every mission, live or finished, that changed PATH through a task
      commit (a commit the tasks query lists for PATH and joins to that mission) or whose
      scope overlaps PATH: the scope contains PATH or lies under it, read lexically from
      PATH taken relative to the workspace root, so every mission's scope overlaps "." and
      a PATH that is absolute or leads out of the workspace overlaps no scope. Each line is
      four fields separated by single tab characters: the state, the fixed word "live" or
      "finished"; the date, the finish commit's author date as YYYY-MM-DD for a finished
      mission and the fixed placeholder "-" for a live one; the mission path with its
      trailing slash; and the title, for a live mission as the live query reads it and for
      a finished one the first line of its finish commit's body with whitespace runs folded
      to one space, or "-" when the body is empty. Every live line stands above every
      finished one: the live lines ordered by path, then the finished lines newest first by
      the finish commit's author timestamp, those sharing a timestamp keeping git's order.
      A PATH neither present in the working tree nor changed by any commit is refused; one
      that is, with no mission to list, prints nothing and exits 0.
      With --mission MISSION_PATH in place of PATH, read and refused as the gate query
      reads and refuses it, the query prints the overview of that mission's scope: exactly
      what it prints with that scope as PATH ("." for the repository root), the named
      mission included when it is listed there; the mission it names need not be live.
      With --last N, N a whole number, every live line is printed and only the N newest
      finished lines, by the finish commit's author timestamp, the order they are printed in;
      without it every finished line is printed. Exactly one of PATH and --mission is given.
  summary MISSION_PATH
      print one mission's summary, MISSION_PATH being its path exactly as the missions
      query prints it, trailing slash included. The first line is a single field: the
      finish commit's author date as YYYY-MM-DD for a finished mission, the fixed word
      "live" for a live one. For a finished mission the finish commit's body follows (its
      title line, a blank line, and its bullets); for a live one its title as the live
      query reads it, then, when the section holds anything, a blank line and the body of
      the requirements.md "## Goal" section, read from the working tree, from the line after
      that heading to the next "# " or "## " heading or the end of the file, verbatim with
      its outer blank lines trimmed. A MISSION_PATH that names neither a live nor a
      finished mission is refused.
  record PATH
      print, for every mission the missions query lists for PATH and in its order, that
      query's line verbatim at column 0, then beneath it, every line indented by four spaces
      (a blank line included): first the summary's last part, the bullets of a finished
      mission and the goal body of a live one, the summary's first line, title line, and
      the blank line after the title dropped, since the column-0 line names them; then one
      line, verbatim as the tasks query prints it and in its order, for every task commit
      that changed PATH and joins that mission, with no bar. No blank line or separator
      stands between missions, so the next column-0 line is the next mission. A
      mission listed only because its scope overlaps PATH prints its line and its summary
      alone, and "record ." prints the whole record. PATH is refused as the missions
      query refuses it.
  since MISSION_PATH [--missions]
      print what changed around a mission since its starting state was written, one line
      per commit, each three fields separated by single tab characters: the commit's
      abbreviated hash as git's %h prints it, its author date as YYYY-MM-DD, and its subject.
      MISSION_PATH is read and refused as the gate query reads and refuses it. The first
      line is the anchor: the latest commit, the first the log lists, other than a merge,
      that changed MISSION_PATH's requirements.md and whose subject opens with
      "Starting-state:", whatever follows the marker. When no such commit exists the query
      prints nothing at all and exits 0. Beneath the anchor stands one line for every later
      commit, a commit other than a merge reachable from HEAD and not from the anchor, that
      changed a path inside the mission's scope but outside the mission's own directory,
      ordered newest first by author timestamp, commits sharing a timestamp keeping git's
      order; the mission's own task commits, those whose subject opens with
      "Task-completion:" and which the tasks query's join joins to the mission, are never
      listed. Without --missions such a commit is left out when every path it changed lies
      inside the directory of another live mission that reads "defined" now, by the live
      query's started test, unless it is another mission's task or finish commit, and the
      mission's own commits whose subject opens with "Goal-revision:" and which changed
      its requirements.md are listed too. With --missions only other missions' task and
      finish commits are listed: those whose subject opens with "Task-completion:" and which
      the join does not join to the mission, and those whose subject opens with
      "Mission-finish:". The broad form therefore lists every line --missions lists. The
      query first runs "git rev-parse --is-shallow-repository" and refuses when that prints
      "true", in both forms and before any log read: the remedy is "git fetch --unshallow".
  show MISSION_PATH
      print one mission's requirements.md whole, verbatim, MISSION_PATH being its path
      exactly as the missions query prints it, trailing slash included: for a live mission
      the file as it stands in the working tree, and for a finished one the file as it stood at
      its finish commit's parent, read with "git show". The query takes no FILE argument: the
      question document and the task list are served by no query. A MISSION_PATH that names
      neither a live nor a finished mission is refused, as the summary query refuses it.
  answers PATH
      print every recorded answer to an open question among the commits that changed PATH,
      in the order the answers were recorded: oldest first by author timestamp, commits
      sharing a timestamp keeping their commit order. An answer is a commit other than a
      merge whose subject opens with one of the markers "Manual-answer:",
      "Alternative-answer:", and "Recommendation-answer:", joined to its mission as the
      tasks query joins a task commit, by the one file of its whole file list that matches
      the discovery pattern read with open_questions.xml as its last component,
      **/mission_*/open_questions.xml, live and finished missions alike; an answer commit
      joining no mission, or more than one, is not printed, so one made under a directory
      the pattern does not match, before the mission rename for instance, is never read.
      PATH is read and refused as the missions query reads and refuses it, so "." lists
      every answer and a mission path that mission's answers, finished or live.
      Each answer is one line at column 0, five fields separated by single tab characters:
      the commit's abbreviated hash as git's %h prints it, its author date as YYYY-MM-DD,
      the mission path with its trailing slash, the marker without its colon
      (Manual-answer, Alternative-answer, or Recommendation-answer), and the Short Title,
      the subject after the marker with its surrounding spaces trimmed. Beneath it stands
      the commit's body, every line indented by four spaces (a blank line included), its
      outer blank lines trimmed and a trailing trailer paragraph dropped, nothing beneath
      for a commit with no body; then the question block the commit removed, every line
      prefixed by two spaces, a hyphen, and a space ("  - "), verbatim and unparsed: each
      <open-question> block of the mission's open_questions.xml at the commit's parent,
      from the line opening it to the line closing it, whose opening line no block of the
      file at the commit opens with, in the parent's order, and no line when none is; a
      block the commit only changed, a dependent's tags reconciled for instance, is not
      printed.
      Nothing else is printed, so the next column-0 line is the next answer. When no answer
      changed PATH the query prints nothing and exits 0.
  untrained
      print the finished missions new since the principle store was last trained, one line
      per mission, in the line form and order the missions query prints them for ".": the
      four tab-separated fields, newest first by the finish commit's author timestamp, so the
      count of new missions is the print's line count. The last training is the latest
      commit other than a merge, the first the log lists, whose whole subject is exactly
      "Principle-training: answer_decision_principles.md"; a commit under any other subject,
      a "Principle-capture:" commit or any other commit touching the store included, is not a
      training. A finished mission is new when its finish commit, the latest naming its path,
      is reachable from HEAD and not from that training commit; while no training commit
      exists every finished mission is new. A live mission is never printed, whatever answers
      it holds. The query takes no argument; when no mission is new it prints nothing and
      exits 0.

Limits:
  - the record is the git log: in a shallow clone the truncated history omits older task
    and finish commits without any sign, and no check is made for it, so a mission whose
    finish commit is cut off is neither listed by the missions and record queries nor
    summarized; live's started test reads the same log, so there a started mission whose
    task list was modified only in the omitted history reads "defined", with no check made
    for it either; two queries check, gate and since, each refusing a shallow repository
    rather than reading its truncated log
  - only subjects opening with "Task-completion:" are read as task commits, so the record
    starts at that marker's first use (2026-09-02); a task completed earlier, under the
    retired "Tasklist-completion:" marker that carried the task title in the commit body, is
    not listed
  - a task commit made before the mission rename, its task list standing in no mission_
    directory, joins no mission: the tasks query lists it with the placeholder "-" as
    its mission, its bar beneath it under --with-body, and the missions and record
    queries list it under no mission
  - only "Mission-finish:" subjects naming a mission path are read as finish commits, so
    the record of finished missions starts at that marker's first use: work finished under
    any other subject, or whose finish subject names no mission path, is not finished to the
    tool
  - the answers query reads only answer commits joined to a mission by the discovery
    pattern read with open_questions.xml, so an answer recorded before the mission rename,
    its question document standing in no mission_ directory, is not printed

Output and error contract:
  - a query prints its lines on stdout and exits 0, printing nothing for an empty result
  - every failure is exactly one line "Error: <reason>" on stderr with exit status 1 and
    nothing on stdout: a PATH or MISSION_PATH that is empty, a PATH neither present in the
    working tree nor changed by any commit and a summary or show MISSION_PATH naming neither
    a live nor a finished mission (the reason naming the value as given), a shallow
    repository, which the gate and since queries refuse naming "git fetch --unshallow", and a
    live, gate, or since MISSION_PATH or a missions --mission value naming no mission_
    directory (the reason naming the value as given), a git command that could not be run or failed (outside a git repository, for
    instance), the reason naming the command and its exit status and carrying git's own
    message folded to one line, and a live mission's requirements.md that could not be read;
    a malformed invocation gets
    argparse's own usage message and exit status 2; no traceback ever reaches the caller

Standard library only; runs on Python 3.9 and later.
"""

import argparse
import os
import posixpath
import re
import subprocess
import sys
from dataclasses import dataclass

TASK_MARKER = "Task-completion:"
FINISH_MARKER = "Mission-finish:"
STARTING_STATE_MARKER = "Starting-state:"
GOAL_REVISION_MARKER = "Goal-revision:"
ANSWER_MARKERS = ("Manual-answer:", "Alternative-answer:", "Recommendation-answer:")
QUESTION_DOCUMENT_NAME = "open_questions.xml"
BLOCK_PREFIX = "  - "
# A line opening one question block and the line closing it, each at any indentation.
BLOCK_OPENING = re.compile(r"\s*<open-question[\s>/]")
BLOCK_CLOSING = re.compile(r"\s*</open-question>\s*")
NO_MISSION = "-"
BODY_INDENT = "    "
TASK_LIST_NAME = "TASKS_TODO.md"
# The one subject a training of the principle store commits under, matched whole.
TRAINING_MARKER = "Principle-training:"
TRAINING_SUBJECT = TRAINING_MARKER + " answer_decision_principles.md"

# The discovery pattern, defined here once: every tracked file matching it, present in the
# working tree, is one live mission, the directory holding the file, and the tasks join reads
# it with the task list's name in place of its last component. "**" stands for any run of whole
# leading path components, none included, a component holding one "*" for exactly one
# non-empty component opening with the text before the star and ending with the text after it,
# and every other component is matched literally.
DISCOVERY_PATTERN = "**/mission_*/requirements.md"
# The mission directory's component, read from the discovery pattern, and the text its name
# opens with.
MISSION_COMPONENT = DISCOVERY_PATTERN.split("/")[-2]
MISSION_PREFIX = MISSION_COMPONENT.split("*", 1)[0]

STARTED = "started"
DEFINED = "defined"
NO_TITLE = "-"
TITLE_HEADING = re.compile(r"# (.*)")

LIVE = "live"
FINISHED = "finished"
NO_DATE = "-"
GOAL_HEADING = "## Goal"
# A line ending the goal section: the next top-level or second-level heading.
SECTION_HEADING = re.compile(r"##? ")
# One trailer line: a token of letters, digits, and hyphens, a colon, a space, and a value.
TRAILER = re.compile(r"[A-Za-z0-9][A-Za-z0-9-]*: .*\S.*")

# The fields of one commit in the log read, each preceded by a NUL: the full hash, %h, the
# author timestamp, the author date, the subject, and the body. git makes no commit message
# and no path holding a NUL, so every NUL in the read is structure.
LOG_FORMAT = "%x00%H%x00%h%x00%at%x00%ad%x00%s%x00%b"
FIELD_COUNT = 6

# Settings a repository or user configuration could otherwise change in the reads: no
# rename-following, no signature output, the root commit's files listed, and every path in
# a file list given from the repository root.
GIT_SETTINGS = (
    "-c",
    "log.follow=false",
    "-c",
    "log.showSignature=false",
    "-c",
    "log.showRoot=true",
    "-c",
    "diff.relative=false",
)

DESCRIPTION = """\
Read the project's live missions from its working tree and its record of
finished work from its git log, writing nothing. Run from the workspace root:
git reads every PATH relative to the working directory."""

LIVE_DESCRIPTION = """\
Print one line per live mission, ordered by path: every tracked file matching
the discovery pattern **/mission_*/requirements.md that is present in the
working tree is one live mission, the directory holding it, its name opening
with mission_. Each line is three fields separated by tabs: the mission path
with its trailing slash; "started" when a commit other than a merge modified the
mission's TASKS_TODO.md after the one adding it (git log -1 --diff-filter=M on
that path), "defined" otherwise; and the title, the first "# " heading of its
requirements.md ("-" when it has none). Nothing is printed when no mission is
live.
With MISSION_PATH, read lexically relative to the workspace root and refused
when it names no mission_ directory, as for the gate query, only the other live
missions, started or defined, whose scope, the directory holding their own
directory, equals MISSION_PATH's scope, contains it, or lies under it are
printed, in the same line and order; the mission it names is left out and need
not be live."""

TASKS_DESCRIPTION = """\
Print one line per commit that changed PATH and whose subject opens with
Task-completion:, newest first by author timestamp. Each line is four fields
separated by tabs: the abbreviated hash, the author date as YYYY-MM-DD, the
mission directory, with its trailing slash, joined from the one task list in
the commit's file list matching the discovery pattern read with TASKS_TODO.md
as its last component, **/mission_*/TASKS_TODO.md ("-" when none or several
match), and the task title. A task commit made before the mission rename, its
task list standing in no mission_ directory, is listed with the placeholder "-",
its bar beneath it under --with-body.
A mission directory as PATH lists that mission's completed tasks. When no
task commit changed PATH, nothing is printed if PATH is present in the working
tree or was changed by any commit, and one Error line is printed otherwise.
With --with-body, each body has its outer blank lines trimmed and drops a
trailing paragraph whose every line is a trailer, Token: value (Co-Authored-By:,
for instance). With --bodies N beside --with-body every task line is printed
and only the N newest tasks, the first N lines, have their bodies beneath them,
every older task being its line alone, as a commit with no body is; without it,
every body is printed. --bodies without --with-body is refused.
With --with-trailers beside --with-body each body printed keeps its trailing
trailer paragraph, only its outer blank lines trimmed, the tool parsing nothing
of it. --with-trailers without --with-body is refused."""

TASKS_LIMITS = """\
Limits:
  - the record is the git log: in a shallow clone the truncated history omits
    older task commits without any sign, and no check is made for it
  - only subjects opening with Task-completion: are read, so the record starts at
    that marker's first use (2026-09-02); a task completed earlier, under the
    retired Tasklist-completion: marker that carried the task title in the commit
    body, is not listed
  - a task commit made before the mission rename, its task list standing in no
    mission_ directory, joins no mission and is listed with the placeholder "-"
    as its mission, its bar beneath it under --with-body"""

GATE_DESCRIPTION = """\
Print the missions holding MISSION_PATH's scope, one bare path per line, as
the live query prints it, ordered by path: every other live mission that is
started, by the live query's started test, and whose scope, the directory
holding its own directory, equals MISSION_PATH's scope, contains it, or lies
under it. MISSION_PATH is read lexically relative to the workspace root and
must name a mission_ directory, its last component opening with mission_; the
mission it names need not be live. A defined mission holds nothing. Nothing
is printed when no mission holds the scope, and the query exits 0 whether or
not it prints.
A shallow repository (git rev-parse --is-shallow-repository printing true) is
refused, since its truncated log can read a started mission as defined: run
git fetch --unshallow first. A MISSION_PATH naming no mission_ directory is
refused."""

LIVE_LIMITS = """\
Limits:
  - the started test reads the git log: in a shallow clone the truncated history
    may omit the commit that modified a mission's task list, which then reads
    "defined" without any sign, and no check is made for it"""

FINISHED_DEFINITION = """\
A finished mission is a mission path, with its trailing slash, that is not
live and that a Mission-finish: <path> subject names; the latest such commit
is its finish commit, whose body is its summary (title line, blank line,
bullets). A reverted finish, its directory present again, reads live."""

TRAILER_RULE = """\
Every body printed has its outer blank lines trimmed and drops a trailing
paragraph whose every line is a trailer, Token: value (Co-Authored-By:, for
instance)."""

MISSIONS_DESCRIPTION = (
    """\
Print one line per mission, live or finished, that changed PATH through a task
commit (one the tasks query lists for PATH and joins to it) or whose scope
overlaps PATH: the scope, the directory holding the mission's own directory
(the root for mission_<slug>/), contains PATH or lies under it, read
lexically, so every scope overlaps ".". Each line is four fields separated
by tabs: "live" or "finished"; the finish commit's author date as YYYY-MM-DD,
"-" for a live mission; the mission path with its trailing slash; and the
title, read as the live query reads it for a live mission and from the first
line of the finish commit's body for a finished one ("-" when empty). Every live
line stands above every finished one, the live lines by path, the finished ones
newest first by the finish commit's author timestamp. A PATH neither present in
the working tree nor changed by any commit is refused.
With --mission MISSION_PATH in place of PATH, read lexically relative to the
workspace root and refused when it names no mission_ directory, as for the gate
query, the query prints the overview of that mission's scope, exactly what it
prints with the scope as PATH ("." for the root); the mission it names need
not be live. With --last N every live line is printed and only the N newest
finished lines; without it, every one."""
    + "\n\n"
    + FINISHED_DEFINITION
)

SUMMARY_DESCRIPTION = (
    """\
Print one mission's summary, MISSION_PATH being its path exactly as the
missions query prints it, trailing slash included. The first line is the
finish commit's author date as YYYY-MM-DD for a finished mission and the word
"live" for a live one. Then follows the finish commit's body for a finished
mission (title line, blank line, bullets), and for a live one its title from
the requirements.md heading, a blank line, and the body of its ## Goal section,
read from the working tree, verbatim with its outer blank lines trimmed. A
MISSION_PATH naming neither a live nor a finished mission is refused."""
    + "\n\n"
    + FINISHED_DEFINITION
    + "\n\n"
    + TRAILER_RULE
)

RECORD_DESCRIPTION = (
    """\
Print, for each mission the missions query lists for PATH and in its order,
that query's line at column 0, then beneath it, indented by four spaces: the
summary's bullets for a finished mission or its goal body for a live one (the
date or "live" line, the title line, and the blank line after it dropped, since
the column-0 line names them), then the tasks line of every task commit that
changed PATH and joins that mission, newest first, with no bar. No blank line
or separator stands between missions: the next column-0 line is the next
mission. A mission listed only because its scope overlaps PATH prints its
line and summary alone; record . prints the whole record. PATH is refused as the
missions query refuses it."""
    + "\n\n"
    + TRAILER_RULE
)

SINCE_DESCRIPTION = """\
Print what changed around a mission since its starting state was written, one
line per commit, three fields separated by tabs: the abbreviated hash, the
author date as YYYY-MM-DD, and the subject. MISSION_PATH is read lexically
relative to the workspace root and must name a mission_ directory, as for the
gate query.
The first line is the anchor: the latest commit other than a merge that changed
MISSION_PATH's requirements.md and whose subject opens with Starting-state:,
whatever follows the marker. With no anchor nothing is printed at all. Beneath
it, newest first by author timestamp, stands every later commit (reachable from
HEAD and not from the anchor, merges left out) that changed a path inside the
mission's scope, the directory holding its own directory, but outside its own
directory; the mission's own Task-completion: commits, joined to it as
the tasks query joins them, are never listed. Without --missions a commit is
left out when every path it changed lies inside the directory of another live
mission that reads "defined" now, unless it is another mission's task or
finish commit, and the mission's own Goal-revision: commits that changed its
requirements.md are listed too. With --missions only other missions' task
and finish commits are listed (Task-completion: subjects the join does not tie
to this mission, and Mission-finish: subjects), so the broad form lists
every line --missions lists.
A shallow repository (git rev-parse --is-shallow-repository printing true) is
refused in both forms before any log read, since its truncated log can omit the
anchor or the commits after it: run git fetch --unshallow first. A
MISSION_PATH naming no mission_ directory is refused."""

ANSWERS_DESCRIPTION = (
    """\
Print every recorded answer to an open question among the commits that changed
PATH, oldest first by author timestamp, the order the answers were recorded. An
answer is a commit other than a merge whose subject opens with Manual-answer:,
Alternative-answer:, or Recommendation-answer:, joined to its mission by the one
file of its file list matching the discovery pattern read with open_questions.xml
as its last component, **/mission_*/open_questions.xml, live and finished
missions alike; an answer joining none, or several, is not printed. PATH is read
and refused as the missions query refuses it: "." lists every answer, a mission
path that mission's.
Each answer is one line at column 0, five fields separated by tabs: the
abbreviated hash, the author date as YYYY-MM-DD, the mission path with its
trailing slash, the marker without its colon, and the Short Title. Beneath it
stand the commit's body, every line indented by four spaces, then the question
block the commit removed, every line prefixed by "  - ", verbatim and unparsed:
each <open-question> block of the document at the commit's parent, from its
opening line to its closing line, whose opening line no block of the document at
the commit opens with; a block the commit only changed is not printed."""
    + "\n\n"
    + TRAILER_RULE
)

ANSWERS_LIMITS = """\
Limits:
  - the record is the git log: in a shallow clone the truncated history omits
    older answer commits without any sign, and no check is made for it
  - only answer commits joined to a mission by **/mission_*/open_questions.xml
    are read, so an answer recorded before the mission rename, its question
    document standing in no mission_ directory, is not printed"""

UNTRAINED_DESCRIPTION = (
    """\
Print the finished missions new since the principle store was last trained,
one line per mission in the line form and order the missions query prints them
for ".": four tab-separated fields, newest first by the finish commit's author
timestamp, so the count of new missions is the line count. The last training
is the latest commit other than a merge whose whole subject is exactly
"Principle-training: answer_decision_principles.md"; no other commit, a
Principle-capture: one or any other commit touching the store included, is a
training. A finished mission is new when its finish commit is reachable from
HEAD and not from that training commit; with no training commit every finished
mission is new. A live mission is never printed. Nothing printed means no
mission is new."""
    + "\n\n"
    + FINISHED_DEFINITION
)

SHOW_DESCRIPTION = (
    """\
Print one mission's requirements.md whole, verbatim, MISSION_PATH being its
path exactly as the missions query prints it, trailing slash included: for a
live mission the file as it stands in the working tree, for a finished one the
file as it stood at its finish commit's parent, read with git show. The query
takes no FILE argument: the question document and the task list are served by no
query. A MISSION_PATH naming neither a live nor a finished mission is
refused, as the summary query refuses it."""
    + "\n\n"
    + FINISHED_DEFINITION
)

SINCE_LIMITS = """\
Limits:
  - two queries check for a shallow clone, gate and since, each refusing one;
    every other query reads whatever the truncated log yields"""

HISTORY_LIMITS = """\
Limits:
  - the record is the git log: in a shallow clone the truncated history omits
    older finish and task commits without any sign, and no check is made for it,
    so a mission whose finish commit is cut off is neither listed nor
    summarized
  - only Mission-finish: subjects naming a mission path are read, so the record
    of finished missions starts at that marker's first use: work finished under
    any other subject, or whose finish subject names no mission path, is not
    finished to the tool
  - only subjects opening with Task-completion: are read as task commits, so task
    lines start at that marker's first use (2026-09-02); a task completed under
    the retired Tasklist-completion: marker is not listed
  - a task commit made before the mission rename, its task list standing in no
    mission_ directory, joins no mission, so no mission lists it"""

LIMITS = """\
Limits:
  - the record is the git log: in a shallow clone the truncated history omits
    older task and finish commits without any sign, and no check is made for it;
    live's started test reads the same log, so there a started mission whose
    task list was modified only in the omitted history reads "defined"; two
    queries check, gate and since, each refusing a shallow repository
  - only subjects opening with Task-completion: are read, so the record starts at
    that marker's first use (2026-09-02); a task completed earlier, under the
    retired Tasklist-completion: marker that carried the task title in the commit
    body, is not listed
  - a task commit made before the mission rename, its task list standing in no
    mission_ directory, joins no mission: tasks lists it with the placeholder
    "-" as its mission, its bar beneath it under --with-body
  - only Mission-finish: subjects naming a mission path are read, so the record
    of finished missions starts at that marker's first use: work finished under
    any other subject, or whose finish subject names no mission path, is not
    finished to the tool
  - answers reads only answer commits joined to a mission by the discovery
    pattern read with open_questions.xml, so an answer recorded before the
    mission rename is not printed"""


class ToolError(Exception):
    """A failure the caller is told about as one `Error: <reason>` line with exit status 1."""


@dataclass
class TaskCommit:
    short_hash: str
    timestamp: int
    date: str
    mission: str
    title: str
    body: str


@dataclass
class FinishCommit:
    full_hash: str
    timestamp: int
    date: str
    body: str


@dataclass
class Mission:
    """One mission as the history queries print it: its state, date, path, and title, and
    its summary's lines, the first line and the title line included."""

    state: str
    date: str
    path: str
    title: str
    summary: list


# --- text -----------------------------------------------------------------------------


def fold(text):
    """The text as one line: whitespace runs and newlines collapsed to a space, ends trimmed."""
    return " ".join((text or "").split())


def decoded(data):
    return data.decode("utf-8", "replace")


def trimmed(lines):
    """The lines with the leading and trailing ones holding only whitespace dropped."""
    start, end = 0, len(lines)
    while start < end and not lines[start].strip():
        start += 1
    while end > start and not lines[end - 1].strip():
        end -= 1
    return lines[start:end]


def body_lines(body, keep_trailers=False):
    """A commit body's lines as the tool prints them: its outer blank lines trimmed, then a
    trailing paragraph whose every line is a trailer dropped, and the rest trimmed again; with
    keep_trailers, the tasks query's --with-trailers, the trimmed lines alone, nothing dropped."""
    lines = trimmed(body.split("\n"))
    if keep_trailers:
        return lines
    start = len(lines)
    while start > 0 and lines[start - 1].strip():
        start -= 1
    if start < len(lines) and all(TRAILER.fullmatch(line) for line in lines[start:]):
        lines = trimmed(lines[:start])
    return lines


def text_lines(text):
    return re.split(r"\r?\n", text.lstrip("\ufeff"))


def goal_lines(text):
    """The body of a requirements.md text's "## Goal" section, from the line after its heading
    to the next "# " or "## " heading or the end of the text, its outer blank lines trimmed;
    no line when the text holds no such section."""
    lines = text_lines(text)
    for index, line in enumerate(lines):
        if line.rstrip() != GOAL_HEADING:
            continue
        body = []
        for following in lines[index + 1 :]:
            if SECTION_HEADING.match(following):
                break
            body.append(following)
        return trimmed(body)
    return []


def title_of(text):
    """A mission's title: the text of the first "# " heading of its requirements.md with
    whitespace folded, or the fixed placeholder when the text holds no such heading or the
    heading holds nothing else."""
    for line in text.lstrip("﻿").splitlines():
        heading = TITLE_HEADING.fullmatch(line)
        if heading is None:
            continue
        return fold(heading.group(1)) or NO_TITLE
    return NO_TITLE


# --- discovery ------------------------------------------------------------------------


def matches_component(pattern, component):
    """Whether one path component matches one pattern component: a pattern component holding one
    "*" matches any non-empty component opening with the text before the star and ending with
    the text after it, and any other matches itself alone."""
    if not component:
        return False
    if "*" not in pattern:
        return component == pattern
    prefix, suffix = pattern.split("*", 1)
    return (
        len(component) >= len(prefix) + len(suffix)
        and component.startswith(prefix)
        and component.endswith(suffix)
    )


def matches_components(pattern, components):
    """Whether a path's components match a pattern's, "**" taking any run of whole leading
    components (none included) and every other pattern component exactly one path component,
    as matches_component reads it."""
    if not pattern:
        return not components
    head, rest = pattern[0], pattern[1:]
    if head == "**":
        return any(matches_components(rest, components[start:]) for start in range(len(components) + 1))
    if not components or not matches_component(head, components[0]):
        return False
    return matches_components(rest, components[1:])


def mission_holding(name, file_name):
    """The mission directory, with its trailing slash, holding a repository path as its file
    named file_name, when the path matches the discovery pattern read with file_name as its last
    component, and None otherwise."""
    components = name.split("/")
    pattern = DISCOVERY_PATTERN.split("/")[:-1] + [file_name]
    if not matches_components(pattern, components):
        return None
    return "/".join(components[:-1]) + "/"


def discovered_mission(name):
    """The mission directory a repository path names, with its trailing slash, when the path
    matches the discovery pattern, and None otherwise."""
    return mission_holding(name, DISCOVERY_PATTERN.split("/")[-1])


def is_mission_path(text):
    """Whether a text is a mission path: a path with its trailing slash, no empty, "." or ".."
    component, that the discovery pattern matches read with requirements.md appended."""
    if not text.endswith("/"):
        return False
    if any(part in ("", ".", "..") for part in text[:-1].split("/")):
        return False
    return discovered_mission(text + DISCOVERY_PATTERN.split("/")[-1]) == text


def scope_of(directory):
    """A mission's scope as path components: the directory holding its own directory, no
    component for the repository root."""
    return directory[:-1].split("/")[:-1]


def path_scope(path):
    """PATH as components relative to the workspace root, read lexically ("." and a trailing
    slash folded away), or None when PATH is absolute or leads out of the workspace."""
    normal = posixpath.normpath(path)
    if normal == ".":
        return []
    if normal.startswith("/") or normal == ".." or normal.startswith("../"):
        return None
    return normal.split("/")


def named_mission(path):
    """A gate MISSION_PATH as components relative to the workspace root, read lexically as
    path_scope reads PATH, its last the mission's own directory, its name opening with the
    prefix the discovery pattern gives it, or None when it names no such directory."""
    components = path_scope(path)
    if not components or not matches_component(MISSION_COMPONENT, components[-1]):
        return None
    return components


def overlaps(scope, components):
    """Whether a scope contains PATH's components or lies under them."""
    if components is None:
        return False
    shorter = min(len(scope), len(components))
    return scope[:shorter] == components[:shorter]


# --- git ------------------------------------------------------------------------------


def git(arguments, data=None):
    """Run one read-only git command reading its pathspecs literally, with no standard input or
    with data as its standard input, and return its stdout; a command that cannot be run or
    exits non-zero is a ToolError."""
    command = arguments[0]
    feed = {"stdin": subprocess.DEVNULL} if data is None else {"input": data}
    try:
        result = subprocess.run(
            ["git", "--literal-pathspecs", *GIT_SETTINGS, *arguments],
            capture_output=True,
            check=False,
            **feed,
        )
    except OSError as error:
        raise ToolError(f"git {command} could not be run: {error.strerror or error}")
    if result.returncode != 0:
        message = decoded(result.stderr)
        if not message.strip():
            message = decoded(result.stdout)
        reason = f"git {command} exited {result.returncode}"
        if message.strip():
            reason += ": " + message
        raise ToolError(reason)
    return result.stdout


def parse_log(data):
    """The commits of a log read made with LOG_FORMAT, -z, and --name-only: a list of
    (fields, file names) pairs, the six fields and the names as bytes, in git's order.

    Each commit is a NUL, its six NUL-separated fields, the NUL ending the commit's message,
    then its file names, each ending in a NUL and the first preceded by the newline git puts
    between a message and its file list. A file name is never empty, so an empty token among
    the names is the NUL opening the next commit."""
    tokens = data.split(b"\0")
    commits = []
    index = 0
    while index < len(tokens) - 1:
        if tokens[index] != b"":
            raise ToolError("git log printed output this tool cannot read")
        fields = tokens[index + 1 : index + 1 + FIELD_COUNT]
        if len(fields) != FIELD_COUNT:
            raise ToolError("git log printed output this tool cannot read")
        index += 1 + FIELD_COUNT
        names = []
        while index < len(tokens) and tokens[index] != b"":
            name = tokens[index]
            if not names and name.startswith(b"\n"):
                name = name[1:]
            if name:
                names.append(name)
            index += 1
        commits.append((fields, names))
    return commits


def mission_of(names, file_name=TASK_LIST_NAME):
    """The mission directory, with its trailing slash, a commit's file list joins it to: the
    directory of the one file of the list that is a mission's task list by the discovery
    pattern (or its file_name, the question document for the answers query), or the fixed
    placeholder when no file of the list, or more than one, is one."""
    directories = (mission_holding(name, file_name) for name in names)
    matches = sorted({directory for directory in directories if directory is not None})
    if len(matches) != 1:
        return NO_MISSION
    return matches[0]


def task_commits(path):
    """Every commit that changed PATH and whose subject opens with the task marker, newest
    first by author timestamp."""
    data = git(
        [
            "log",
            "--full-history",
            "--no-merges",
            "--full-diff",
            "--name-only",
            "--no-renames",
            "-z",
            "--date=short",
            "--format=" + LOG_FORMAT,
            "--",
            path,
        ]
    )
    found = []
    for fields, names in parse_log(data):
        _, short_hash, timestamp, date, subject, body = (decoded(field) for field in fields)
        if not subject.startswith(TASK_MARKER):
            continue
        try:
            seconds = int(timestamp)
        except ValueError:
            raise ToolError(f"git log printed an author timestamp this tool cannot read: {timestamp}")
        found.append(
            TaskCommit(
                short_hash=short_hash,
                timestamp=seconds,
                date=date,
                mission=mission_of([decoded(name) for name in names]),
                title=subject[len(TASK_MARKER) :].strip(),
                body=body,
            )
        )
    return sorted(found, key=lambda commit: commit.timestamp, reverse=True)


def finish_commits():
    """Every mission path a finish commit names, mapped to the latest such commit, the first
    the log lists: the commits other than merges whose subject opens with the finish marker
    and names a mission path."""
    data = git(
        [
            "log",
            "--no-merges",
            "-z",
            "--fixed-strings",
            "--grep=" + FINISH_MARKER,
            "--date=short",
            "--format=" + LOG_FORMAT,
        ]
    )
    found = {}
    for fields, _ in parse_log(data):
        full_hash, _, timestamp, date, subject, body = (decoded(field) for field in fields)
        if not subject.startswith(FINISH_MARKER):
            continue
        path = subject[len(FINISH_MARKER) :].strip()
        if not is_mission_path(path) or path in found:
            continue
        try:
            seconds = int(timestamp)
        except ValueError:
            raise ToolError(f"git log printed an author timestamp this tool cannot read: {timestamp}")
        found[path] = FinishCommit(full_hash=full_hash, timestamp=seconds, date=date, body=body)
    return found


def changed_by_any_commit(path):
    return bool(git(["log", "-1", "--full-history", "--format=%h", "--", path]).strip())


def present_in_working_tree(path):
    return bool(git(["ls-files", "--cached", "--others", "--directory", "-z", "--", path]).strip(b"\0"))


def live_missions():
    """Every live mission as (directory, requirements.md path), ordered by directory: each
    tracked file matching the discovery pattern that is present in the working tree."""
    found = {}
    for token in git(["ls-files", "--cached", "-z"]).split(b"\0"):
        name = decoded(token)
        if not name:
            continue
        directory = discovered_mission(name)
        if directory is not None and os.path.isfile(name):
            found[directory] = name
    return sorted(found.items())


def is_started(directory):
    """Whether a commit other than a merge modified the mission's task list after the commit
    adding it: the path-scoped git log -1 --diff-filter=M test."""
    log = git(
        [
            "log",
            "-1",
            "--full-history",
            "--no-merges",
            "--diff-filter=M",
            "--format=%h",
            "--",
            directory + TASK_LIST_NAME,
        ]
    )
    return bool(log.strip())


def is_shallow():
    """Whether the repository is a shallow clone, by git rev-parse --is-shallow-repository."""
    return git(["rev-parse", "--is-shallow-repository"]).strip() == b"true"


def read_bytes(requirements):
    with open(requirements, "rb") as handle:
        return handle.read()


def read_text(requirements):
    return decoded(read_bytes(requirements))


def read_title(requirements):
    return title_of(read_text(requirements))


def live_mission(directory, requirements):
    text = read_text(requirements)
    title = title_of(text)
    goal = goal_lines(text)
    return Mission(LIVE, NO_DATE, directory, title, [LIVE, title] + ([""] + goal if goal else []))


def finished_mission(path, finish):
    body = body_lines(finish.body)
    title = fold(body[0]) if body else ""
    return Mission(FINISHED, finish.date, path, title or NO_TITLE, [finish.date] + body)


def require_existing(path):
    if not changed_by_any_commit(path) and not present_in_working_tree(path):
        raise ToolError(f"the path {path} is neither present in the working tree nor changed by any commit")


def listed_missions(path):
    """The missions the missions query lists for PATH, in its order, with the task commits
    that changed PATH, newest first: every live mission, by path, then every finished one,
    newest first by the finish commit's author timestamp, that a task commit which changed PATH
    joins or whose scope overlaps PATH."""
    if not path:
        raise ToolError("the PATH given is empty")
    commits = task_commits(path)
    if not commits:
        require_existing(path)
    joined = {commit.mission for commit in commits}
    components = path_scope(path)

    def wanted(directory):
        return directory in joined or overlaps(scope_of(directory), components)

    live = live_missions()
    live_directories = {directory for directory, _ in live}
    listed = [live_mission(directory, requirements) for directory, requirements in live if wanted(directory)]
    finished = [
        (finish.timestamp, finished_mission(directory, finish))
        for directory, finish in finish_commits().items()
        if directory not in live_directories and wanted(directory)
    ]
    finished.sort(key=lambda pair: pair[0], reverse=True)
    listed.extend(mission for _, mission in finished)
    return listed, commits


def anchor_commit(own):
    """The mission's anchor: the latest commit other than a merge, the first the log lists,
    that changed its requirements.md and whose subject opens with the starting-state marker,
    as (full hash, its line), or None when there is none."""
    data = git(
        [
            "log",
            "--full-history",
            "--no-merges",
            "-z",
            "--fixed-strings",
            "--grep=" + STARTING_STATE_MARKER,
            "--date=short",
            "--format=" + LOG_FORMAT,
            "--",
            own + DISCOVERY_PATTERN.split("/")[-1],
        ]
    )
    for fields, _ in parse_log(data):
        full_hash, short_hash, _, date, subject, _ = (decoded(field) for field in fields)
        if subject.startswith(STARTING_STATE_MARKER):
            return full_hash, f"{short_hash}\t{date}\t{subject}\n"
    return None


def inside(name, directory):
    """Whether a repository path lies inside a directory given with its trailing slash."""
    return name.startswith(directory)


def under_scope(name, scope):
    """Whether a repository path lies inside a scope given as path components."""
    components = name.split("/")
    return len(components) > len(scope) and components[: len(scope)] == scope


def since_lines(own, scope, anchor, missions_only):
    """The lines beneath the anchor, newest first by author timestamp: every later commit other
    than a merge that changed a path inside the scope and outside the mission's own directory,
    filtered as the since query's form asks."""
    data = git(
        [
            "log",
            "--no-merges",
            "--name-only",
            "--no-renames",
            "-z",
            "--date=short",
            "--format=" + LOG_FORMAT,
            anchor + "..HEAD",
            "--",
        ]
    )
    own_requirements = own + DISCOVERY_PATTERN.split("/")[-1]
    defined = None
    found = []
    for fields, raw_names in parse_log(data):
        _, short_hash, timestamp, date, subject, _ = (decoded(field) for field in fields)
        names = [decoded(name) for name in raw_names]
        is_task = subject.startswith(TASK_MARKER)
        if is_task and mission_of(names) == own:
            continue
        other_mission = is_task or subject.startswith(FINISH_MARKER)
        touches_scope = any(under_scope(name, scope) and not inside(name, own) for name in names)
        if missions_only:
            wanted = other_mission and touches_scope
        elif subject.startswith(GOAL_REVISION_MARKER) and own_requirements in names:
            wanted = True
        elif not touches_scope:
            wanted = False
        elif other_mission:
            wanted = True
        else:
            if defined is None:
                defined = [
                    directory
                    for directory, _ in live_missions()
                    if directory != own and not is_started(directory)
                ]
            wanted = not all(any(inside(name, directory) for directory in defined) for name in names)
        if not wanted:
            continue
        try:
            seconds = int(timestamp)
        except ValueError:
            raise ToolError(f"git log printed an author timestamp this tool cannot read: {timestamp}")
        found.append((seconds, f"{short_hash}\t{date}\t{subject}\n"))
    found.sort(key=lambda pair: pair[0], reverse=True)
    return [line for _, line in found]


def mission_line(mission):
    return f"{mission.state}\t{mission.date}\t{mission.path}\t{mission.title}\n"


def task_line(commit):
    return f"{commit.short_hash}\t{commit.date}\t{commit.mission}\t{commit.title}\n"


# --- the queries ----------------------------------------------------------------------


def required_mission(path):
    """A live, gate, or since MISSION_PATH, or a missions --mission value, as components,
    as named_mission reads it, an empty one or one naming no mission directory refused."""
    if not path:
        raise ToolError("the MISSION_PATH given is empty")
    components = named_mission(path)
    if components is None:
        raise ToolError(
            f"the path {path} names no {MISSION_PREFIX} directory: a mission path, read relative "
            f"to the workspace root, ends in a directory whose name opens with {MISSION_PREFIX}"
        )
    return components


def cmd_live(args):
    listed = live_missions()
    if args.mission_path is not None:
        components = required_mission(args.mission_path)
        own = "/".join(components) + "/"
        scope = components[:-1]
        listed = [
            (directory, requirements)
            for directory, requirements in listed
            if directory != own and overlaps(scope_of(directory), scope)
        ]
    lines = []
    for directory, requirements in listed:
        state = STARTED if is_started(directory) else DEFINED
        lines.append(f"{directory}\t{state}\t{read_title(requirements)}\n")
    sys.stdout.write("".join(lines))
    return 0


def cmd_gate(args):
    path = args.mission_path
    if is_shallow():
        raise ToolError(
            "the repository is a shallow clone, whose truncated log can read a started mission "
            "as defined; run git fetch --unshallow and query again"
        )
    components = required_mission(path)
    own = "/".join(components) + "/"
    scope = components[:-1]
    holders = [
        directory
        for directory, _ in live_missions()
        if directory != own and overlaps(scope_of(directory), scope) and is_started(directory)
    ]
    sys.stdout.write("".join(directory + "\n" for directory in holders))
    return 0


def cmd_tasks(args):
    if args.bodies is not None and not args.with_body:
        args.usage_error("argument --bodies: not allowed without --with-body")
    if args.with_trailers and not args.with_body:
        args.usage_error("argument --with-trailers: not allowed without --with-body")
    path = args.path
    if not path:
        raise ToolError("the PATH given is empty")
    commits = task_commits(path)
    if not commits:
        require_existing(path)
        return 0
    lines = []
    for index, commit in enumerate(commits):
        lines.append(task_line(commit))
        if args.with_body and (args.bodies is None or index < args.bodies):
            printed = body_lines(commit.body, keep_trailers=args.with_trailers)
            lines.extend(BODY_INDENT + line + "\n" for line in printed)
    sys.stdout.write("".join(lines))
    return 0


def bounded(listed, last):
    """The listed missions with every live one kept and, when a bound is given, only that many
    of the finished ones, which stand after the live ones newest first."""
    if last is None:
        return listed
    live = [mission for mission in listed if mission.state == LIVE]
    finished = [mission for mission in listed if mission.state != LIVE]
    return live + finished[:last]


def cmd_missions(args):
    path = args.path
    if args.mission is not None:
        scope = required_mission(args.mission)[:-1]
        path = "/".join(scope) or "."
    listed, _ = listed_missions(path)
    sys.stdout.write("".join(mission_line(mission) for mission in bounded(listed, args.last)))
    return 0


def whole_number(text):
    """A --last or --bodies value: a whole number, zero included; anything else is argparse's refusal."""
    if not re.fullmatch(r"[0-9]+", text):
        raise argparse.ArgumentTypeError(f"invalid whole number: {text!r}")
    return int(text)


def resolved_mission(path):
    """A summary or show MISSION_PATH as (live requirements.md path, None) for a live
    mission or (None, its finish commit) for a finished one; a path naming neither is refused."""
    if not path:
        raise ToolError("the MISSION_PATH given is empty")
    live = dict(live_missions())
    if path in live:
        return live[path], None
    finish = finish_commits().get(path)
    if finish is None:
        raise ToolError(
            f"the path {path} names neither a live mission nor a finished one "
            "(a mission path ends in /, as the missions query prints it)"
        )
    return None, finish


def cmd_summary(args):
    path = args.mission_path
    requirements, finish = resolved_mission(path)
    if finish is None:
        mission = live_mission(path, requirements)
    else:
        mission = finished_mission(path, finish)
    sys.stdout.write("".join(line + "\n" for line in mission.summary))
    return 0


def cmd_record(args):
    listed, commits = listed_missions(args.path)
    by_mission = {}
    for commit in commits:
        by_mission.setdefault(commit.mission, []).append(commit)
    lines = []
    for mission in listed:
        lines.append(mission_line(mission))
        lines.extend(BODY_INDENT + line + "\n" for line in trimmed(mission.summary[2:]))
        lines.extend(BODY_INDENT + task_line(commit) for commit in by_mission.get(mission.path, ()))
    sys.stdout.write("".join(lines))
    return 0


def cmd_since(args):
    path = args.mission_path
    if is_shallow():
        raise ToolError(
            "the repository is a shallow clone, whose truncated log can omit a mission's "
            "starting state or the commits after it; run git fetch --unshallow and query again"
        )
    components = required_mission(path)
    own = "/".join(components) + "/"
    anchor = anchor_commit(own)
    if anchor is None:
        return 0
    full_hash, anchor_line = anchor
    lines = [anchor_line] + since_lines(own, components[:-1], full_hash, args.missions)
    sys.stdout.write("".join(lines))
    return 0


@dataclass
class AnswerCommit:
    full_hash: str
    short_hash: str
    timestamp: int
    date: str
    mission: str
    marker: str
    title: str
    body: str


def answer_marker(subject):
    """The answer marker a subject opens with, or None when it opens with none."""
    for marker in ANSWER_MARKERS:
        if subject.startswith(marker):
            return marker
    return None


def answer_commits(path):
    """Every commit other than a merge that changed PATH, whose subject opens with an answer
    marker, and which joins exactly one mission by its question document, oldest first by
    author timestamp, commits sharing one keeping their commit order."""
    data = git(
        [
            "log",
            "--reverse",
            "--full-history",
            "--no-merges",
            "--full-diff",
            "--name-only",
            "--no-renames",
            "-z",
            "--date=short",
            "--format=" + LOG_FORMAT,
            "--",
            path,
        ]
    )
    found = []
    for fields, names in parse_log(data):
        full_hash, short_hash, timestamp, date, subject, body = (decoded(field) for field in fields)
        marker = answer_marker(subject)
        if marker is None:
            continue
        mission = mission_of([decoded(name) for name in names], QUESTION_DOCUMENT_NAME)
        if mission == NO_MISSION:
            continue
        try:
            seconds = int(timestamp)
        except ValueError:
            raise ToolError(f"git log printed an author timestamp this tool cannot read: {timestamp}")
        found.append(
            AnswerCommit(
                full_hash=full_hash,
                short_hash=short_hash,
                timestamp=seconds,
                date=date,
                mission=mission,
                marker=marker,
                title=subject[len(marker) :].strip(),
                body=body,
            )
        )
    return sorted(found, key=lambda commit: commit.timestamp)


def object_contents(specs):
    """The contents of each object a revision spec names, read in one git cat-file --batch
    run, as bytes, or None for a spec naming no object (a file absent at that commit)."""
    if not specs:
        return []
    data = git(["cat-file", "--batch"], ("".join(spec + "\n" for spec in specs)).encode("utf-8"))
    contents = []
    index = 0
    for _ in specs:
        end = data.find(b"\n", index)
        if end < 0:
            raise ToolError("git cat-file printed output this tool cannot read")
        header = data[index:end].split(b" ")
        index = end + 1
        if len(header) == 3 and header[2].isdigit():
            size = int(header[2])
            contents.append(data[index : index + size])
            index += size + 1
        else:
            contents.append(None)
    return contents


def question_blocks(text):
    """The question blocks of a question document's text, each as its lines, from the line
    opening it to the line closing it, in document order; a self-closing opening line is a
    block of its own."""
    blocks = []
    current = None
    for line in text_lines(text):
        if current is None:
            if BLOCK_OPENING.match(line):
                if line.rstrip().endswith("/>"):
                    blocks.append([line])
                else:
                    current = [line]
            continue
        current.append(line)
        if BLOCK_CLOSING.fullmatch(line):
            blocks.append(current)
            current = None
    return blocks


def removed_blocks(before, after):
    """The lines of each question block of the document before whose opening line the document
    after no longer opens a block with, in the before document's order, an opening line standing
    several times counted as often as it stands; a block still standing with its other lines
    changed (a dependent's tags reconciled, for instance) was not removed."""
    remaining = {}
    for block in question_blocks(after):
        key = block[0]
        remaining[key] = remaining.get(key, 0) + 1
    lines = []
    for block in question_blocks(before):
        key = block[0]
        if remaining.get(key):
            remaining[key] -= 1
            continue
        lines.extend(block)
    return lines


def cmd_answers(args):
    path = args.path
    if not path:
        raise ToolError("the PATH given is empty")
    commits = answer_commits(path)
    if not commits:
        require_existing(path)
        return 0
    specs = []
    for commit in commits:
        document = commit.mission + QUESTION_DOCUMENT_NAME
        specs.append(commit.full_hash + "^:" + document)
        specs.append(commit.full_hash + ":" + document)
    contents = object_contents(specs)
    lines = []
    for index, commit in enumerate(commits):
        before, after = contents[2 * index], contents[2 * index + 1]
        lines.append(
            f"{commit.short_hash}\t{commit.date}\t{commit.mission}\t{commit.marker[:-1]}\t{commit.title}\n"
        )
        lines.extend(BODY_INDENT + line + "\n" for line in body_lines(commit.body))
        block = removed_blocks(decoded(before or b""), decoded(after or b""))
        lines.extend(BLOCK_PREFIX + line + "\n" for line in block)
    sys.stdout.write("".join(lines))
    return 0


def last_training():
    """The full hash of the latest commit other than a merge, the first the log lists, whose
    whole subject is the training subject, or None when there is none."""
    data = git(
        [
            "log",
            "--no-merges",
            "-z",
            "--fixed-strings",
            "--grep=" + TRAINING_MARKER,
            "--format=%H%x00%s",
        ]
    )
    tokens = data.split(b"\0")
    for index in range(0, len(tokens) - 1, 2):
        if decoded(tokens[index + 1]) == TRAINING_SUBJECT:
            return decoded(tokens[index]).strip()
    return None


def cmd_untrained(args):
    live = {directory for directory, _ in live_missions()}
    finishes = [(path, finish) for path, finish in finish_commits().items() if path not in live]
    training = last_training()
    if training is not None and finishes:
        after = set(git(["rev-list", "--no-merges", training + "..HEAD"]).decode("ascii").split())
        finishes = [(path, finish) for path, finish in finishes if finish.full_hash in after]
    finishes.sort(key=lambda pair: pair[1].timestamp, reverse=True)
    sys.stdout.write("".join(mission_line(finished_mission(path, finish)) for path, finish in finishes))
    return 0


def cmd_show(args):
    path = args.mission_path
    requirements, finish = resolved_mission(path)
    if finish is None:
        data = read_bytes(requirements)
    else:
        name = path + DISCOVERY_PATTERN.split("/")[-1]
        data = git(["show", "--no-textconv", finish.full_hash + "^:" + name])
    sys.stdout.flush()
    sys.stdout.buffer.write(data)
    sys.stdout.buffer.flush()
    return 0


# --- command line ---------------------------------------------------------------------


def build_parser():
    parser = argparse.ArgumentParser(
        prog="missions.py",
        description=DESCRIPTION,
        epilog=LIMITS,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    subcommands = parser.add_subparsers(dest="subcommand", metavar="<subcommand>", required=True)

    live_parser = subcommands.add_parser(
        "live",
        help="list the live missions, each with its state and title",
        description=LIVE_DESCRIPTION,
        epilog=LIVE_LIMITS,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    live_parser.add_argument(
        "mission_path",
        metavar="MISSION_PATH",
        nargs="?",
        help=(
            "a mission directory, its name opening with mission_, read relative to the "
            "workspace root, whose overlapping scope's other live missions alone are listed"
        ),
    )
    live_parser.set_defaults(func=cmd_live)

    gate_parser = subcommands.add_parser(
        "gate",
        help="list the started missions holding a mission's scope",
        description=GATE_DESCRIPTION,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    gate_parser.add_argument(
        "mission_path",
        metavar="MISSION_PATH",
        help=(
            "a mission directory, its name opening with mission_, read relative to the "
            "workspace root"
        ),
    )
    gate_parser.set_defaults(func=cmd_gate)

    tasks_parser = subcommands.add_parser(
        "tasks",
        help="list the task commits that changed PATH",
        description=TASKS_DESCRIPTION,
        epilog=TASKS_LIMITS,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    tasks_parser.add_argument(
        "path",
        metavar="PATH",
        help="a file or directory, read by git relative to the working directory",
    )
    tasks_parser.add_argument(
        "--with-body",
        action="store_true",
        help=(
            "print each commit's body, the task's verified bar, beneath its line: every body line "
            "indented by four spaces, the body's outer blank lines trimmed, nothing beneath a "
            "commit with no body"
        ),
    )
    tasks_parser.add_argument(
        "--bodies",
        metavar="N",
        type=whole_number,
        help=(
            "with --with-body, print every task line and the bodies of only the N newest tasks, "
            "each older task its line alone"
        ),
    )
    tasks_parser.add_argument(
        "--with-trailers",
        action="store_true",
        help=(
            "with --with-body, keep each body's trailing trailer paragraph rather than dropping it, "
            "parsing nothing of it"
        ),
    )
    tasks_parser.set_defaults(func=cmd_tasks, usage_error=tasks_parser.error)

    missions_parser = subcommands.add_parser(
        "missions",
        help="list the missions, live and finished, that changed PATH or whose scope overlaps it",
        description=MISSIONS_DESCRIPTION,
        epilog=HISTORY_LIMITS,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    missions_target = missions_parser.add_mutually_exclusive_group(required=True)
    missions_target.add_argument(
        "path",
        metavar="PATH",
        nargs="?",
        help="a file or directory, read by git relative to the working directory",
    )
    missions_target.add_argument(
        "--mission",
        metavar="MISSION_PATH",
        help=(
            "in place of PATH, a mission directory, its name opening with mission_, read relative "
            "to the workspace root, whose scope's overview is printed"
        ),
    )
    missions_parser.add_argument(
        "--last",
        metavar="N",
        type=whole_number,
        help="print every live line and only the N newest finished lines",
    )
    missions_parser.set_defaults(func=cmd_missions)

    summary_parser = subcommands.add_parser(
        "summary",
        help="print one mission's summary, its finish date and body or its goal",
        description=SUMMARY_DESCRIPTION,
        epilog=HISTORY_LIMITS,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    summary_parser.add_argument(
        "mission_path",
        metavar="MISSION_PATH",
        help="a mission path, trailing slash included, as the missions query prints it",
    )
    summary_parser.set_defaults(func=cmd_summary)

    record_parser = subcommands.add_parser(
        "record",
        help="print the composed record of the work that changed PATH",
        description=RECORD_DESCRIPTION,
        epilog=HISTORY_LIMITS,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    record_parser.add_argument(
        "path",
        metavar="PATH",
        help="a file or directory, read by git relative to the working directory",
    )
    record_parser.set_defaults(func=cmd_record)

    since_parser = subcommands.add_parser(
        "since",
        help="print a mission's starting-state anchor and the commits around it since",
        description=SINCE_DESCRIPTION,
        epilog=SINCE_LIMITS,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    since_parser.add_argument(
        "mission_path",
        metavar="MISSION_PATH",
        help=(
            "a mission directory, its name opening with mission_, read relative to the "
            "workspace root"
        ),
    )
    since_parser.add_argument(
        "--missions",
        action="store_true",
        help="list only other missions' task and finish commits beneath the anchor",
    )
    since_parser.set_defaults(func=cmd_since)

    show_parser = subcommands.add_parser(
        "show",
        help="print one mission's requirements.md, live or as it stood at its finish",
        description=SHOW_DESCRIPTION,
        epilog=HISTORY_LIMITS,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    show_parser.add_argument(
        "mission_path",
        metavar="MISSION_PATH",
        help="a mission path, trailing slash included, as the missions query prints it",
    )
    show_parser.set_defaults(func=cmd_show)

    answers_parser = subcommands.add_parser(
        "answers",
        help="print every recorded answer among the commits that changed PATH, oldest first",
        description=ANSWERS_DESCRIPTION,
        epilog=ANSWERS_LIMITS,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    answers_parser.add_argument(
        "path",
        metavar="PATH",
        help="a file or directory, read by git relative to the working directory",
    )
    answers_parser.set_defaults(func=cmd_answers)

    untrained_parser = subcommands.add_parser(
        "untrained",
        help="list the finished missions new since the principle store was last trained",
        description=UNTRAINED_DESCRIPTION,
        epilog=HISTORY_LIMITS,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    untrained_parser.set_defaults(func=cmd_untrained)
    return parser


def describe(error):
    """The reason a failure reports, as the one Error line gives it."""
    if isinstance(error, ToolError):
        return str(error)
    if isinstance(error, OSError):
        if error.strerror and error.filename is not None:
            return f"{error.strerror}: {error.filename}"
        return str(error)
    return f"{type(error).__name__}: {error}"


def _fail(reason):
    print("Error: " + fold(reason), file=sys.stderr)
    return 1


def main(argv=None):
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")
    args = build_parser().parse_args(argv)
    try:
        return args.func(args)
    except Exception as error:  # the contract: no traceback ever reaches the caller
        return _fail(describe(error))


if __name__ == "__main__":
    sys.exit(main())
