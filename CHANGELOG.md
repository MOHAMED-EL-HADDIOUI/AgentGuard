# Changelog

All notable changes to AgentGuard will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project uses [Conventional Commits](https://www.conventionalcommits.org/).

## [Unreleased]

### Added

- Initialized the pnpm monorepo workspace for Phase 0.
- Added shared TypeScript, ESLint, Prettier, EditorConfig, and Git attributes
  baselines.
- Added package scaffolds for core, CLI, CI action, VSCode extension, and
  dashboard.
- Added an internal cross-platform GitHub Actions CI skeleton.
- Implemented the shared detector engine, CLI scan/fix/doctor/watch commands,
  Next.js dashboard API shell, Prisma schema, CI action, and VSCode extension.
- Added CLI scan upload metadata and watcher webhook alerts.
- Added optional sticky pull-request comments for the GitHub Action.
- Added CLI, API, CI, detector, and local dashboard documentation.
- Added the Phase 9 desktop workspace placeholder.
- Added dashboard API-key creation/listing and optional Bearer-token enforcement
  for scan/repo writes.
- Added a Prisma-capable dashboard storage adapter with the existing in-memory
  store retained for local development.
- Added Stripe checkout/webhook handling and provider-backed Slack, Discord, and
  Resend notification tests.
- Added Phase 2 detector test coverage and dashboard integration fallback tests.

### Fixed

- Made clean scan tests deterministic by disabling the live disk I/O benchmark.
- Hardened dashboard route payload validation under strict TypeScript and ESLint.
- Limited dashboard open-issue drill-downs to latest scans per repository.
