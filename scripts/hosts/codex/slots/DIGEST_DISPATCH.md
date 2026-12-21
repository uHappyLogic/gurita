Dispatch one subagent per mission, in **rounds of at most the session's configured subagent
thread cap**: the value of the `agents.max_threads` setting in the session's configuration (also
read under its newer name, `agents.max_concurrent_threads_per_session`), or 6, its default, when
the setting is unset; a spawn beyond the cap is refused. Dispatch a round of up to that many
pending missions at once, each under its own task name, then wait with the `wait_agent` tool
until every agent in the round has delivered its final message. One `wait_agent` call names no
agent: it returns at the first update from any of them, or at its timeout, and each agent's
final message reaches you on its own, so call it again, with a long `timeout_ms`, until the
round's last final message has arrived. A finished agent holds no slot and needs no closing, so
dispatch the next round at the full cap, and repeat until every mission has been dispatched and
its round's last final message has arrived. No order precedes the dispatches: each agent
condenses its own mission alone, so no dispatch reads what another wrote. However many run at
once, the run lands the same digests; the cap changes only wall-clock time.

Use the `spawn_agent` tool to spawn one default (generic) subagent per mission, with no custom
agent type, and have it act as the plugin's `digest-mission-answers` agent by reading and
following that agent's file, `{{PLUGIN_ROOT}}/agents/digest-mission-answers.md`. Pass it that
file's path, the mission's path, exactly as the missions tool printed it, and the
`<scratch dir>` created in sub-step **a**, and nothing else — the path, which the subagent has no
other way to learn, and the two values you already hold:
