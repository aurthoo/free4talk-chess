# Code quality tooling

- ESLint uses the flat config in `eslint.config.js` with TypeScript, React Hooks and React Refresh rules.
- Prettier is configured in `.prettierrc.json`; run `pnpm format` to normalize the repository and `pnpm format:check` to verify it.
- `.editorconfig` defines UTF-8, LF, final newlines and two-space indentation.
- `.vscode/` provides recommended extensions, format-on-save, ESLint fixes, launch configuration and common tasks.

The CI workflow currently gates lint, tests and production build. Formatting remains an explicit local/review check while the pre-existing source tree is normalized to the new formatter baseline; add it to CI once the entire tree has been formatted and the check is green.
