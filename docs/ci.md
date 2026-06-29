# CI Integration

## GitHub Action

```yaml
name: AgentGuard

on:
  pull_request:

jobs:
  scan:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      pull-requests: write
      issues: write
    steps:
      - uses: actions/checkout@v4
      - uses: ./packages/ci-action
        with:
          mode: blocking
          fail-on: high
          comment-pr: "true"
          github-token: ${{ secrets.GITHUB_TOKEN }}
```

The action writes a step summary on every run. When `comment-pr` is true, it
creates or updates a sticky pull-request comment.

## GitLab CI

Use the template in `docs/gitlab-agentguard.yml` and adjust the package install
step for published npm usage when AgentGuard is released.
