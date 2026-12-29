# Quicker checks for tasks and missions

## Goal

Lose less time on checks while a mission's tasks are executed, as described in `ideas/quicker-mission-checks/idea.md`. In this repository, every check a task waits for that can be made quicker is made quicker, the pytest suite among them by running in parallel. A task checks only what its change could break, a relevant battery of tests runs at the end of the mission, and a test that came out green is not run again to see whether it stays green. Where a guideline that fits any kind of work can be drawn from this, such as scoping a task's check to the task and checking the whole at the end of the mission, it goes into the plugin's skills, `derive-tasks` for example, so that every project's missions work by it.

## Relevant starting state

## Decisions

## Out of Scope

