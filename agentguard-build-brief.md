# AgentGuard — Environment Hygiene for AI Coding Agents
### Full Build Brief & Paste-Ready Agent Prompt (for Claude Code)

---

## 0. Instructions to the AI Agent (read first)

- Read this entire brief before writing any code.
- Confirm your understanding back to the user in 5–10 bullet points before starting Phase 0.
- Work strictly phase by phase, in the exact order defined in Section 11.
- At the end of **every** phase: run tests, summarize what was built, list any deviations from this brief, and **STOP**. Wait for explicit "go ahead" from the user before starting the next phase. Never skip a checkpoint.
- Use conventional commits. Keep `CHANGELOG.md` updated at every checkpoint.
- If a requirement is ambiguous, make the most reasonable assumption, state it clearly in your checkpoint summary, and continue — don't block on it unless it would waste significant work.
- Never perform a destructive action (git history rewrite, file deletion, lockfile regeneration) without an explicit confirmation step in the UX, even in "auto-fix" mode.

---

## 1. Problem Statement

Developers using AI coding agents (Claude Code, Cursor, Windsurf, Copilot) run them inside environments full of silent traps: projects living inside OneDrive/Dropbox sync folders that corrupt file writes, WSL repos accessed through the slow `/mnt/c` boundary, git hooks that lose their executable bit, mixed line endings, lockfile drift, broken symlinks, stale build caches. None of this throws a clear error — it just causes agents (and CI pipelines) to behave strangely, fail silently, or waste hours of debugging. There is currently no tool focused specifically on this class of problem.

---

## 2. Product Name & Positioning

**Name: AgentGuard**
**Tagline:** "Keep the ground steady under your AI coding agents."
**One-liner:** AgentGuard scans, monitors, and repairs the silent environment issues that break AI coding agents and CI pipelines — before they cost you hours of debugging.

*(Working name — easy to rename later if a domain/trademark conflict shows up; the brief below is name-agnostic in its architecture.)*

---

## 3. Target Users

- Solo developers/freelancers running AI coding agents on Windows+WSL, macOS, or Linux.
- Engineering teams (5–50 devs) rolling out AI coding agents at scale who need consistent, agent-safe environments across the team.
- DevOps/Platform teams who want to catch environment drift before it breaks CI.

---

## 4. Core Value Proposition

- The only tool focused specifically on failure modes that affect AI coding agents — not generic linting.
- Local-first and privacy-respecting: only metadata/hashes/paths ever leave the machine, never file contents.
- "Doctor mode" UX inspired by `flutter doctor` / `brew doctor` — clear diagnosis + one-command fixes.
- Same engine works locally, in CI, in the IDE, and in a team dashboard.

---

## 5. Feature List (Exhaustive)

### 5.1 Detection Engine (Core, CLI) — `agentguard scan`
1. **Cloud-sync corruption detector** (OneDrive, Dropbox, Google Drive, iCloud) — flags repos living inside sync-managed folders, detects file-locking artifacts, partial syncs, hash mismatches after writes.
2. **WSL ↔ Windows boundary detector** — repos on `/mnt/c` accessed from WSL (slow I/O, permission mismatches); recommends migration to a native WSL path.
3. **Git hooks integrity scan** — husky/lefthook/pre-commit installed correctly, executable bit set, correct line endings inside hook scripts, content matches expected config.
4. **Line-ending consistency** (CRLF vs LF) across the repo, especially scripts and hooks.
5. **Lockfile / node_modules drift** — multiple lockfiles present (npm + yarn + pnpm), lockfile out of sync with `package.json`, `node_modules` out of sync with lockfile.
6. **Python environment conflicts** — multiple interpreters on PATH, venv pointing to the wrong interpreter, `requirements.txt` vs installed packages drift.
7. **Broken symlinks**, especially across the WSL/Windows boundary.
8. **File permission / executable-bit audit** on scripts and hooks.
9. **Path length & special character issues** (Windows MAX_PATH, reserved characters).
10. **Secrets-in-repo scanner** — committed `.env` files, API keys/tokens in tracked files or git history.
11. **Monorepo structure validator** — nested `.git` directories, inconsistent workspace config, duplicate/conflicting dependency versions across packages.
12. **AI-agent config sanity checker** — validates `CLAUDE.md`, `.clauderc`, MCP server configs, `.cursorrules`, `.windsurfrules` for syntax errors, broken paths, or conflicting instructions.
13. **Disk I/O latency benchmark** for the project path — flags slow storage that causes agent tool-call timeouts.
14. **Case-sensitivity mismatch detector** — files differing only by case, which break silently across OS boundaries.
15. **Antivirus / Windows Defender interference detector** — real-time scanning locking files used by build tools or hooks.
16. **Stale build-cache detector** — webpack/vite/turbo/`.next`/`__pycache__` caches silently serving outdated output.
17. **Environment variable / config drift** — `.env.example` vs `.env` diffing, missing required vars.
18. **Dependency/tooling version check** — local Node/Python/pnpm versions vs `engines` field / `.tool-versions`.

### 5.2 Auto-Fix / Repair Actions — `agentguard fix`
- One-command repo migration from a cloud-sync/WSL-mount path to a clean native path, with safe copy + verification + old-folder archive.
- Reinstall and re-link git hooks.
- Normalize line endings repo-wide (generates a `.gitattributes`).
- Regenerate a clean lockfile when drift is detected (with confirmation).
- Clear poisoned build caches.
- Flag committed secrets with guided git-history cleanup steps (never auto-rewrites history without explicit confirmation).
- Generate baseline `.gitattributes` / `.editorconfig` to prevent recurrence.
- **`agentguard doctor`** — interactive walkthrough of every failing check with a recommended fix and confirm/skip prompt for each.

### 5.3 Web Dashboard (SaaS)
- Connect repos via GitHub/GitLab OAuth or manual CLI registration (API key).
- Per-repo health score (0–100) with history/trend chart.
- Team-wide overview: all repos, all devs, health scores, most recurring issues.
- Issue drill-down: explanation, severity, affected files, recommended fix, doc link.
- Scan history timeline per repo.
- "Cleanest repo" leaderboard (opt-in, team adoption driver).
- Org settings: invite teammates, role-based access (admin/member/viewer).
- Integrations page: GitHub App, Slack, Discord, email digest config.
- API key management for CLI/CI authentication.
- Audit log of fixes applied (who/when/what).

### 5.4 CI/CD Integration
- GitHub Action (and GitLab CI template) wrapping `agentguard scan --ci`.
- Configurable mode: warning-only or blocking (fail the pipeline on P0 issues).
- Automatic PR comment with formatted report and direct links to fixes.
- Status check badge for README.

### 5.5 IDE Extension (VSCode / Cursor / Windsurf — same VSCode API)
- Inline diagnostics on affected files.
- Status bar health indicator for the current repo.
- One-click "Apply fix" actions from the Problems panel.
- Auto-scan on save (debounced) or manual trigger.

### 5.6 Real-Time Daemon / Watcher
- Background process (`agentguard watch`) using filesystem watching to catch newly introduced issues in real time.
- Desktop notification on new issue detected.
- Optional Slack/Discord webhook push for team visibility.

### 5.7 Desktop App (stretch goal, Phase 9)
- Tauri-based GUI wrapping the daemon + scan engine.
- System tray icon with live health status per open project.
- One-click fixes from a native window, no terminal required.

### 5.8 Notifications & Reporting
- Weekly email digest (org-wide health summary).
- Slack/Discord real-time alerts on new critical issues.
- Exportable PDF/CSV health reports for engineering leadership.

### 5.9 Billing & Plans
- **Free** — CLI only, local scans, unlimited personal repos, no dashboard/history.
- **Pro** (per seat/month) — Web dashboard, scan history, CI integration, Slack/email alerts, single-repo team.
- **Team** (per seat/month, higher tier) — Multi-repo orgs, role-based access, leaderboard, audit log, priority detectors.
- **Enterprise** (custom) — SSO/SAML, on-prem/self-hosted scanning agent, dedicated support, custom detectors.

---

## 6. Tech Stack

- **CLI:** Node.js + TypeScript, oclif (or Commander), distributed via npm, packaged as a standalone binary (pkg/nexe) for non-Node users.
- **Detection engine:** shared TS package (`@agentguard/core`) used by CLI, daemon, and CI action.
- **Web dashboard:** Next.js (App Router) + TypeScript + Tailwind + shadcn/ui.
- **Backend API:** Next.js API routes + Prisma ORM.
- **Database:** PostgreSQL via Supabase.
- **Auth:** Supabase Auth or NextAuth with GitHub/GitLab OAuth.
- **Billing:** Stripe (subscriptions, seat-based metering).
- **CI integration:** GitHub Action (`@actions/core`), GitLab CI YAML template.
- **IDE extension:** VSCode Extension API (TypeScript) — reused as-is for Cursor/Windsurf.
- **Desktop app (stretch):** Tauri v2 + Rust + React.
- **Notifications:** Resend/SendGrid (email), Slack/Discord incoming webhooks.
- **Observability:** OpenTelemetry traces on scan runs.
- **Hosting:** Vercel (dashboard + API), Supabase (DB + auth), npm registry (CLI).

---

## 7. Architecture Overview

```
[Local machine]
  CLI / daemon ──▶ @agentguard/core ──▶ local filesystem (read-only scans)
       │                                        ▲
       ▼                                        │
  POST /api/scans (metadata only) ───▶ [Backend API] ───▶ [Postgres / Supabase]
       ▲                                        │
       │                                        ▼
[CI Action] ──▶ core engine ──▶ API     [Web Dashboard] ◀── reads via API
       │
[IDE Extension] ──▶ core engine (local) + API (auth, history)
```

---

## 8. Database Schema (sketch)

```
users(id, email, name, created_at)
orgs(id, name, plan, stripe_customer_id, created_at)
org_members(org_id, user_id, role)
repos(id, org_id, name, provider, remote_url, last_scan_at)
scans(id, repo_id, triggered_by, source[cli|ci|daemon], started_at, finished_at, health_score)
issues(id, scan_id, detector_code, severity, file_path, message, status[open|fixed|ignored])
fixes_applied(id, issue_id, applied_by, applied_at, method[auto|manual])
api_keys(id, org_id, key_hash, created_at, last_used_at)
notification_settings(org_id, channel, target, events[])
audit_log(id, org_id, actor, action, target, created_at)
```

---

## 9. API Surface (sketch)

```
POST   /api/scans                 — upload a scan result (CLI/CI/daemon)
GET    /api/repos/:id/scans       — scan history
GET    /api/repos/:id/health      — current health score + trend
POST   /api/repos                 — register a repo
GET    /api/orgs/:id/overview     — org-wide dashboard data
POST   /api/issues/:id/resolve    — mark an issue fixed/ignored
POST   /api/billing/checkout      — Stripe checkout session
POST   /api/billing/webhook       — Stripe webhook handler
POST   /api/notifications/test    — send a test alert
```

---

## 10. Monorepo Folder Structure

```
agentguard/
├── packages/
│   ├── core/                # detection engine, shared types, fix actions
│   ├── cli/                 # oclif CLI, thin wrapper over core
│   ├── ci-action/           # GitHub Action entrypoint
│   ├── vscode-extension/
│   └── desktop/              # Tauri app (Phase 9)
├── apps/
│   └── dashboard/            # Next.js web app (UI + API routes)
├── prisma/
│   └── schema.prisma
├── docs/
└── CHANGELOG.md
```

---

## 11. Phased Implementation Plan (mandatory checkpoints)

> Rule for the agent: each phase ends with a ✅ CHECKPOINT. Stop, summarize, wait for "go ahead."

**Phase 0 — Foundations**
- Monorepo setup (pnpm workspaces), TS config, lint/format baseline, internal CI skeleton.
- ✅ CHECKPOINT: scaffolding reviewed.

**Phase 1 — Core Detection Engine (CLI MVP)**
- Implement `@agentguard/core` with the 8 highest-impact detectors: cloud-sync corruption, WSL/Windows boundary, git hooks integrity, line-ending consistency, lockfile drift, secrets-in-repo, broken symlinks, stale build cache.
- `agentguard scan` command, human-readable + JSON output.
- Unit tests per detector using fixture repos (temp dirs simulating each failure mode).
- ✅ CHECKPOINT: CLI scan works end-to-end, demo on a real corrupted repo.

**Phase 2 — Remaining Detectors + Auto-Fix**
- Implement remaining detectors (Python conflicts, case-sensitivity, path length, monorepo validator, AI-agent config checker, disk I/O benchmark, AV interference, env var drift, tooling version checks).
- Implement `agentguard fix` + `agentguard doctor`.
- ✅ CHECKPOINT: full detector suite + fix flow demoed.

**Phase 3 — Backend API + Database**
- Prisma schema, Supabase setup, core endpoints (scans, repos, issues), API key issuance.
- ✅ CHECKPOINT: CLI pushes real scan results to the backend.

**Phase 4 — Web Dashboard MVP**
- GitHub OAuth, repo connection flow, scan history, issue drill-down, health score + trend chart.
- ✅ CHECKPOINT: a connected repo shows real scan data in the dashboard.

**Phase 5 — Billing**
- Stripe: Free/Pro/Team plans, checkout, webhook-driven plan updates, seat counting.
- ✅ CHECKPOINT: subscription flow tested end-to-end in Stripe test mode.

**Phase 6 — CI/CD Integration**
- GitHub Action + GitLab CI template, PR comment bot, blocking vs warning mode.
- ✅ CHECKPOINT: demo on a real PR in a test repo.

**Phase 7 — Notifications + Daemon**
- `agentguard watch`, desktop notifications, Slack/Discord webhooks, email weekly digest.
- ✅ CHECKPOINT: live demo of a new issue triggering a real-time alert.

**Phase 8 — IDE Extension** *(can run in parallel with Phase 7)*
- Inline diagnostics, status bar, quick-fix actions.
- ✅ CHECKPOINT: extension tested in a real VSCode/Cursor window.

**Phase 9 — Desktop App (stretch)**
- Tauri GUI wrapping daemon + engine, system tray, native fix actions.
- ✅ CHECKPOINT: demo on Windows + macOS.

**Phase 10 — Polish & Launch Prep**
- Docs site, landing page, onboarding flow, error tracking, rate limiting, final security review (confirm no file contents ever leave the machine without explicit consent).
- ✅ CHECKPOINT: launch readiness review.

---

## 12. Testing Strategy

- Unit tests (Vitest) for every detector against fixture repos (corrupted, clean, edge cases).
- Integration tests for CLI commands (`scan`/`fix`/`doctor`) against temp git repos.
- E2E tests (Playwright) for critical dashboard flows (connect repo → see scan → resolve issue → billing checkout).
- Contract tests for the API.
- Cross-platform CI matrix: Windows, WSL2, macOS, Linux — platform-specific bugs are the whole point of this product.

---

## 13. Non-Functional Requirements

- Local-first & privacy: only metadata/hashes/paths leave the machine, never file contents, unless the user explicitly opts into a "share repro" feature.
- Performance target: full scan of a 50k-file monorepo in under 10 seconds on average hardware.
- Telemetry: opt-in only, clearly disclosed.
- All auto-fix actions reversible or require explicit confirmation before anything destructive.

---

## 14. Definition of Done — MVP

- CLI published on npm with the 8 Phase-1 detectors + `fix`/`doctor` working reliably.
- Dashboard live with auth, repo connection, scan history, and health score.
- Stripe Pro plan checkout functional.
- GitHub Action published (at least as a usable workflow template).
- Minimal docs site covering install, first scan, and each detector's meaning.

---

## 15. Out of Scope for v1

- Desktop app (Phase 9, post-MVP).
- Enterprise SSO/SAML, on-prem agent.
- Non-English UI.
- Mobile app.
- Native Slack App Store listing (webhook-based alerts only for v1).
