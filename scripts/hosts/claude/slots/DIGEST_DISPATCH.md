Dispatch one subagent per mission, **all of them together in one message**, with no cap beyond
one dispatch per mission, and run every dispatch in the background, never in the foreground:
each `Agent` call returns at once, and each agent's ending wakes you with its final message. No
foreground shell loop, background shell loop, or event monitor serves as the wait: the wake-ups
the agents' endings bring are the whole wait. No order precedes the dispatches: each agent
condenses its own mission alone, so no dispatch reads what another wrote.

**A dispatch the host refuses for its limit on concurrent subagents is held, never dropped.**
When an `Agent` call is refused because that limit is reached, hold its mission's path as
pending, despite the refusal message telling you not to retry. Each time you wake with an ended
agent, send one held mission again per agent that ended, in the background like the first
dispatches and with the same prompt, the oldest held first; a resend the host refuses again
stays held. A held mission is still outstanding: the wait does not end, and the check of what
landed (sub-step **c**) does not run, while any mission is held.

Use the `Agent` tool with `subagent_type` set to the namespaced registry name of the
`digest-mission-answers` agent under this plugin's namespace, `gurita:digest-mission-answers`.
Pass it the mission's path, exactly as the missions tool printed it, and the `<scratch dir>`
created in sub-step **a**, and nothing else — the two values you already hold:
