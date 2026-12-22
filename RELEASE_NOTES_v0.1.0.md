# Delete chats for DeepSeek Harness v0.1.0

First public release of a small, dependency-free DSH bundle for permanently deleting an idle chat from its sidebar menu.

## Highlights

- Red **Delete chat…** action in each chat's ••• menu, followed by a confirmation that names the chat and explains what is and is not erased.
- Running chats, queued messages, active background work, and scheduled tasks are refused rather than interrupted.
- Idle live chats close through DSH's own AgentLoop teardown before their canonical JSONL session directory is removed.
- Workspace membership, pin/archive references, the projection-cache record, and optional search-index entries are cleaned up through existing DSH services.
- Clear success feedback, persistent metadata-cleanup warnings, localized English/Chinese messages, keyboard focus handling, and screen-reader descriptions.
- No runtime dependencies, build step, install scripts, telemetry, or model tools.

## Compatibility

Built and verified against DeepSeek Harness `0.3.0-rc.4` on Windows Desktop. Compatibility with later releases—including other admitted `0.3.x` versions—is not established until the version-pinned integration points are reviewed and tested. DSH versions outside `^0.3.0-rc.4` are refused.

**Only Windows has been tested so far.** Linux and macOS are not yet verified; pull requests and test reports from users on those platforms are welcome.

## Important limitations

- Deletion is permanent. There is no undo, trash bin, or backup made by this bundle.
- Only the selected chat is deleted. Forks, other chats, workspace files, exported logs, and app-managed attachment copies remain.
- The live acceptance check used a synthetic throwaway chat created after installation. The already-open-agent fallback and enabled SQLite reconciliation are unit-tested only.
- This is not forensic erasure and does not remove external backups.

## Install

Use DSH's Plugins interface or `plugin_manager` with the repository spec:

```text
github:Andrew-Saliba/Deepseek-Harness-Delete-Chats-Plugin
```

Or download `dsh-delete-chats-0.1.0.tgz` from this release and install its absolute path. Verify it against `dsh-delete-chats-0.1.0.tgz.sha256`.

Read the [README](https://github.com/Andrew-Saliba/Deepseek-Harness-Delete-Chats-Plugin#readme) for usage, safety model, rollback, and compatibility details. Report vulnerabilities privately as described in [SECURITY.md](https://github.com/Andrew-Saliba/Deepseek-Harness-Delete-Chats-Plugin/blob/main/SECURITY.md).

## Verification

The 31 automated tests passed locally on Windows and in GitHub Actions on Linux (Ubuntu) and Windows with Node.js 24. Package hygiene checks passed and the packed archive was inspected, extracted, and probed in isolation. Live deletion acceptance was exercised on Windows with a synthetic chat only; other operating systems and DSH versions remain untested.

**License:** MIT. Not affiliated with or endorsed by DeepSeek.
