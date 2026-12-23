# TASKS TODO

## Add A Series In One Step

Add to the queue's window one step, with no form for choosing steps and no saved flows, that takes one or several ideas and missions in an order the user gives and adds to each row, as separate actions, the fixed normal flow (Promote to mission, Review requirements, Derive and complete tasks, Finish mission) from that row's present step on, each row's first added action waiting for the one Finish mission of the row before it and the step refused where those waits would make a circle. A mission with tasks derived but not all completed begins with the step `nextStep` gives, Complete tasks then Finish mission with no Auto-assign, or, with remaining tasks beside open questions that all carry a pick, Derive and complete tasks then Finish mission; a reviewed mission holding an open question without a recommended pick gets Approve picks and review again, Derive and complete tasks, Finish mission; and a row already holding actions gets only what follows the furthest action of the flow it holds, waiting or running, behind everything it holds, so one holding Finish mission gets nothing. Verified by unit tests of each case and a window test of the step.

---

## Show The Queue In The Listing

Give the listing, `gurita-vscode/README.md`, a section on the queue with a fourth still, taken by `gurita-vscode/scripts/capture_demo.js` in its one session, of the queue's window holding several rows with actions lined up and a wait between two of them. The GIF keeps its six stops, started by hand, and its 45-second bound and is recorded again with the stills, as the script writes all its files together. Verified by a run of the capture script that writes all its files and by the listing showing the new section with its still.

---
