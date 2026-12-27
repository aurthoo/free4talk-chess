# Local CI workflow

GitHub-hosted CI is temporarily paused to conserve the repository's Actions quota. The CI workflow now runs only when manually dispatched; pushes and pull requests do not start it.

## Requirements

- Node.js 24 or newer
- pnpm 9.15.0

## One-time setup

```sh
corepack enable
corepack prepare pnpm@9.15.0 --activate
pnpm install --frozen-lockfile
```

## Run the local quality gate

Run this before every commit or push:

```sh
pnpm ci:local
```

The command runs, in order:

1. `pnpm lint` — ESLint.
2. `pnpm test` — the complete Node test suite.
3. `pnpm build` — TypeScript project build and Vite production build.

The command stops on the first failure. Fix the failure before committing.

Formatting can be checked separately:

```sh
pnpm format:check
```

Formatting remains advisory for now because the repository has pre-existing formatting debt; it is not part of the blocking local quality gate.

## Optional GitHub verification

The CI workflow remains available for an intentional manual run through the repository's Actions tab using **CI → Run workflow**. Avoid doing this for routine commits while the Actions quota is constrained.

The GitHub Pages deployment workflow is separate from CI and is unchanged. It remains configured for its existing `main` branch deployment trigger.
