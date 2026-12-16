# Learning from gate results

Gotchas are kept in `.agents/notes`. The file `.agents/notes/signatures.json` links a gate error signature to its gotcha.

- When the gate fails, hk prints `known trap` for each gotcha that matches the error. The seen count of that gotcha goes up by 1. When no gotcha matches, hk keeps the error pending for the session.
- Then hk tells you to record the fix for each pending error of the same role and check. Use `hk notes add "<cause> -> <fix>" --path <path> --sig <signature>`.
- A gotcha that you add again moves to the end of its file, and its seen count goes up by 1.
- A gotcha seen 3 times is a candidate for a lint rule or a test.
- hk prints a line for each candidate at the start of a session. Run `hk notes promote` to list the candidates.
- After you add the rule or test, remove the gotcha with `hk notes rm`.
- The reviewer role records each defect with `--type review`.
