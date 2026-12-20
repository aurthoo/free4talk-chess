# Contributing

1. Read `AGENTS.md` and the architecture/integration/testing docs.
2. Create a focused branch and describe the user-visible behavior and failure cases.
3. Keep protocol changes aligned with the official Free4Talk docs; do not add undocumented host commands.
4. Add tests for success, invalid input, duplicate delivery, stale state and permission boundaries as applicable.
5. Run `pnpm install`, `pnpm lint`, `pnpm format:check`, `pnpm test`, and `pnpm build`.
6. Test host-integrated changes in Developer Mode with two separate clients.
7. Update README, changelog and docs. Never document a planned feature as available.

## Pull request checklist

- [ ] Free4Talk privacy and non-commercial policies are respected.
- [ ] OWNER-authoritative validation is preserved.
- [ ] No undocumented host protocol is introduced.
- [ ] Automated tests and production build pass.
- [ ] Two-client browser test completed where relevant.
- [ ] Accessibility, responsive behavior and minimized audio checked.
- [ ] Documentation and changelog updated.
