# AgentGuard Desktop

This package reserves the Phase 9 desktop app workspace from the build brief.
The production implementation should use Tauri v2 with a React UI that wraps
the `agentguard watch` daemon and the shared `@agentguard/core` fix planner.

No desktop build is wired yet, so the workspace CI does not attempt to compile
Tauri artifacts.
