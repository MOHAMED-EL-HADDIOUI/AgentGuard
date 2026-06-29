# Detectors

AgentGuard currently runs these detectors:

- Cloud-sync repository and conflict artifacts.
- WSL/Windows path boundary issues.
- Git hook installation, executable bits, and line endings.
- Repository line-ending consistency.
- JavaScript lockfile and `node_modules` drift.
- Python virtualenv and version declaration conflicts.
- Broken symlinks.
- File permission and executable-bit drift.
- Windows path length, reserved character, and reserved name problems.
- Secrets in `.env` files and common token patterns.
- Monorepo nested Git directories, duplicate package names, and dependency
  version conflicts.
- AI-agent config JSON and broken local path references.
- Disk I/O latency smoke test.
- Case-only path collisions.
- Antivirus lock markers and explicit interference signals.
- Stale build caches.
- `.env.example` to `.env` key drift.
- Node, pnpm, `.nvmrc`, `.node-version`, and `.tool-versions` checks.
