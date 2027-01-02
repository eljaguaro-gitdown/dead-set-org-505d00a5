---
description: Mandatory QA gate before any Lovable publish (qa-release agent)
---

First, gather what the gate cannot look up, because it has no Lovable tools:

1. Call Lovable `get_project` (project `276b1692-bb17-4817-a9c6-aeb43f8b06a0`) and note `latest_commit_sha`, `published_commit_sha` and the time.
2. Resolve the target: the commit that will ship, as a full sha. That is the PR head before a merge, or origin/main after one.

Then use the qa-release subagent to run the pre-release checklist on eljaguaro-gitdown/dead-set-org-505d00a5 against that sha. Give it the target sha, both Lovable shas and when they were read, the merge and deploy plan, and what the change claims to do. State facts, and never tell it which tools it has.

The gate picks its own scope from the files changed since the published sha, and runs the full checklist when unsure. Do not tell it to skip an item. If the user asks for a full run, pass that on. It works in its own worktree.

If the facts could not be read, say so, and do not guess them. After a merge, confirm `latest_commit_sha` is the merged commit before any deploy. A verdict covers the commit it names, plus a following commit that changes only `src/buildInfo.ts`. Anything else needs a new run.

Return the single verdict block: PASS / BLOCK / PASS WITH NOTES with evidence. I will not publish on a BLOCK, and neither should any session.

Release context (optional — what changed): $ARGUMENTS
