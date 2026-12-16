# Sessions and merges

Each session works in its own folder. When jj is in use, hk uses a jj workspace. If not, hk uses a git worktree.

When git merges a session, hk replays each commit of the session. Each replay is a new commit on the branch that the session started from. Each new commit keeps the author, the date and the message of the original. The new commits are signed when commit signing is on. Then hk sets the main checkout to that branch.

When a change does not agree with the main checkout, hk puts the change in a merger ticket. The merger role works on that ticket in the background.

For background gates, locks and process groups, see [Processes](processes.md).
