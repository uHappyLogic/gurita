Dispatch one subagent per mission, **all of them together in one `invoke_subagent` call** — one
entry in its `Subagents` array per mission, with no cap beyond one dispatch per mission. The
call returns at once, before any agent has ended, and each agent's final message reaches you as
a message from it, which wakes you once it ends. No foreground shell loop, background shell
loop, scheduled timer, event monitor, or polling of the running subagents serves as the wait:
the wake-ups the agents' messages bring are the whole wait. No order precedes the dispatches:
each agent condenses its own mission alone, so no dispatch reads what another wrote.

Use the `invoke_subagent` tool, each entry's `TypeName` set to the name this plugin registers
the `digest-mission-answers` agent under, `digest-mission-answers`, and its `Role` naming the
mission. Pass it, as the entry's `Prompt`, the mission's path, exactly as the missions tool
printed it, and the `<scratch dir>` created in sub-step **a**, and nothing else — the two values
you already hold:
