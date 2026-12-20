# AI agent workflow

Start with the repository-root [`AGENTS.md`](../AGENTS.md). It is the binding instruction set for coding agents. This page adds a task workflow and review template.

## Before implementation

1. Identify the roadmap priority and acceptance criteria in [`ROADMAP.md`](ROADMAP.md).
2. Read the relevant architecture and Free4Talk integration sections.
3. Check whether the feature is genuinely supported by the host protocol and current rules engine.
4. Describe the state transitions, permissions, failure behavior and privacy implications before changing code.

## During implementation

- Keep domain logic out of React components where practical.
- Treat all host messages, participant data, FEN/PGN and persisted browser data as untrusted.
- Keep shared room state deterministic and OWNER-authoritative.
- Include limits on payload sizes, collections and user-entered text.
- Avoid assumptions about Free4Talk delivery, room membership, account identity or OWNER succession.
- Add tests before or alongside behavior changes; do not weaken tests merely to make a change pass.

## Before completion

Run all commands in [`TESTING.md`](TESTING.md). Inspect the diff for generated files, secrets, accidental asset removal and inaccurate docs. State which checks passed, which could not run, and which manual Free4Talk checks remain.

## Pull request summary template

- **Roadmap item:**
- **User-visible change:**
- **State/protocol impact:**
- **Security/privacy considerations:**
- **Automated tests added:**
- **Commands and results:**
- **Manual Free4Talk verification:**
- **Known limitations:**
