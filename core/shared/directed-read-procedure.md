# Directed-read procedure (shared core)

This is the single source of truth for the directed read: following what the project's
`{{CONTEXT_FILE}}` directs its reader to read before working in an area of the project. Every
runner that reads `{{CONTEXT_FILE}}` follows it right after that read of its own, for the area
and at the moments its own file states; this file describes only the step itself. It does not
read `{{CONTEXT_FILE}}`: the runner has already read the file, as its own file states, and holds
its text.

## Input

- **AREA** — the part of the project the runner names: a folder, a file, or a system it is
  about to plan, change, discuss, or answer about, or every part of the project a mission's
  goal and requirements reach.

## Procedure

### 1. Find the directions that apply to the area

Look through the `{{CONTEXT_FILE}}` text you hold for directions on what to read before working
in a part of the project. A direction is recognised from your own reading of the file's prose:
it counts wherever the file directs its reader to read a document, or a set of documents,
before working in some area, in any wording and under any heading. There is no marker and no
fixed heading to look for. A passage that only describes documents and directs nothing — a
directory list, a link to a documentation folder, a note of what a README holds — is not a
direction, and neither is a passage you cannot read as one: in doubt, it counts as none.

A direction applies to AREA when the part of the project it covers and AREA meet: AREA is that
part, lies inside it, or takes it in, so a direction covering every folder, or the whole
project, applies to any AREA.

When no direction applies, the step ends here with nothing read, and your runner carries on
exactly as its own file states.

### 2. Read the directed documents

For each direction that applies, read every document it directs for AREA, as its own wording
names them. When the direction says to go on from the documents it names to further ones —
following the references they carry, or the documents of each folder down the path to AREA —
those further documents are directed documents too, read as far as the direction reaches.

### 3. Hold what they say

Hold what the directed documents say for AREA beside what you hold from `{{CONTEXT_FILE}}`:
they are the project's own word on how that area is worked. What your runner does with it is
stated in its own file.
