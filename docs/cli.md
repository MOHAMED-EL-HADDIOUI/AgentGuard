# CLI Reference

## `agentguard scan`

Runs all detectors from `@agentguard/core`.

```sh
agentguard scan --root . --json --ci --fail-on high
```

Useful options:

- `--json` prints the full `ScanResult`.
- `--ci` enables non-zero exit behavior.
- `--fail-on <severity>` chooses the minimum blocking severity.
- `--api-url <url>` uploads scan metadata to `/api/scans`.
- `--api-key <key>` sends a Bearer token with uploads.
- `--repo-name <name>` names the repository in dashboard uploads.
- `--no-io-benchmark` disables the disk latency smoke test.

## `agentguard fix`

Builds a repair plan from the current scan and applies safe actions.
Confirmation-required actions are skipped unless `--yes` is passed.

```sh
agentguard fix --dry-run
agentguard fix --yes
```

AgentGuard does not rewrite Git history, regenerate lockfiles, or migrate
repositories automatically. Those remain guided/manual actions.

## `agentguard doctor`

Interactive walkthrough for every available repair action.

```sh
agentguard doctor
```

## `agentguard watch`

Runs an initial scan, watches the repository, and reruns scans after changes.

```sh
agentguard watch --webhook-url https://hooks.example.test/agentguard
```

Webhook payloads include repository path, health score, and new issue metadata.
File contents are never sent.
