# Changelog

All notable changes to `dsh-delete-chats` are documented here. This project follows [Semantic Versioning](https://semver.org/) once it reaches a stable public API. Pre-1.0 releases may change internal integration points; compatibility is always governed by `engines.dsh` and the README compatibility table.

## [0.1.0] - 2026-12-22

First public release candidate.

### Added

- Red **Delete chat…** action in each DSH session row's ••• menu, before **Archive session**.
- Accessible confirmation dialog naming the selected chat and stating permanence, scope, and retained data.
- Authenticated owner-only `POST /api/chat-deletion/preflight` and `POST /api/chat-deletion` routes.
- Fail-closed checks for running agents, queued inbox input, unfinished maintenance, active background work or schedules, subagent records, unsupported storage backends, unsafe paths, and symlinks.
- Serialized permanent deletion of the validated JSONL session directory after DSH's own teardown of an idle live agent.
- Cleanup of workspace membership, pin/archive references, `session_projcache`, and optional SQLite search reconciliation through existing DSH services.
- English and Chinese UI messages plus plugin metadata, original icon, and a dark-theme confirmation screenshot.
- Dismissible success notice naming the deleted chat, persistent cleanup warnings, recoverable-only retry, and a no-retry uncertain-network state.
- Dependency-free Host and Client implementation with no build or install scripts.

### Compatibility

- Manifest `engines.dsh`: `^0.3.0-rc.4`.
- Verified against DSH `0.3.0-rc.4` on Windows Desktop using one synthetic throwaway chat for acceptance.
- Agent lifecycle, JSONL layout, projection cache, and menu integration are version-pinned and may need revision for later DSH releases.
- Linux, macOS, other DSH versions, live SQLite reconciliation, and the already-open-before-install agent fallback are not live-verified in this release. Unit tests cover the fallback and search-enabled/disabled calls against synthetic services.
- Windows Desktop is the only platform live-tested by the maintainers. Contributions and test reports for Linux and macOS are welcome.
- The core delete flow was observed live. Client polish added afterward (named notices, focus fallback, revised refusal/error actions) passed syntax, factory smoke, and static review but was not re-exercised interactively in the desktop app.

### Tests

- Host deletion and HTTP validation tests.
- AgentLoop adapter capture, restoration, teardown, and fallback tests.
- Browser factory load, slot registration, locale parity, and cleanup smoke test.
- Release hygiene checks for manifest, exports, package file allowlist, original icon, and absence of internal paths.
