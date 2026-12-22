# Delete chats for DeepSeek Harness

A small local plugin bundle that lets you permanently delete an individual idle chat from DeepSeek Harness, with an explicit confirmation and clear boundaries.

Deletion is a destructive, owner-only action. It is never performed by a model or an agent tool.

> **Platform status:** This release has only been tested on **Windows** (DSH `0.3.0-rc.4` Desktop). Linux and macOS are not yet verified. Contributions and pull requests from Linux or macOS users are very welcome—please include your DSH version, OS, and test results.

![Right-click menu on a synthetic chat, with Delete chat… highlighted and its tooltip visible](docs/delete-chat-menu.png)

Right-click a chat and choose the red **Delete chat…** action, then confirm below.

![Delete chats confirmation dialog in the DeepSeek Harness desktop app](docs/delete-confirmation.png)

> **Release status:** `0.1.0` is the first public release candidate. Its destructive paths are guarded and refuse when the installed DSH no longer exposes a compatible lifecycle or storage layout. See [Compatibility](#compatibility) before installing on a DSH version other than the one listed there.

## Install

DSH installs bundles through its Plugins interface or the `plugin_manager` tool. This package has no dependencies, build step, or install scripts.

The public repository is [Andrew-Saliba/Deepseek-Harness-Delete-Chats-Plugin](https://github.com/Andrew-Saliba/Deepseek-Harness-Delete-Chats-Plugin). Installation examples use that repository directly; the npm package name remains `dsh-delete-chats`.

### From GitHub

Ask DSH to install this bundle using its GitHub spec:

```text
github:Andrew-Saliba/Deepseek-Harness-Delete-Chats-Plugin
```

The plugin manager accepts GitHub shorthand and repository URLs. A tag or full commit can be pinned using pnpm's Git fragment syntax. For a reproducible installation, prefer a tagged GitHub Release archive over a moving branch.

### From a release archive

Download `dsh-delete-chats-0.1.0.tgz` from the GitHub Releases page and install that file by its absolute local path. The plugin manager also accepts an HTTPS URL ending in `.tgz`:

```text
https://github.com/Andrew-Saliba/Deepseek-Harness-Delete-Chats-Plugin/releases/download/v0.1.0/dsh-delete-chats-0.1.0.tgz
```

Verify the archive against the published SHA-256 checksum before installing.

### From a checkout

Clone the repository, then install the absolute path to its package directory as a local bundle. DSH links a local directory; moving or deleting that checkout later breaks the linked installation. Install the packed archive instead if you want an independent profile copy.

After installation, confirm **Delete chats** is enabled under Plugins. No restart is normally required when DSH's live plugin updates are active.

## Use

1. Hover an idle chat in the sidebar and open its **•••** menu.
2. Choose the red trash action **Delete chat…**, shown before **Archive session**.
3. Review the named chat, the permanence warning, and what is and is not removed.
4. Choose **Delete permanently**.

The Host checks the chat when the dialog opens and revalidates it immediately before deleting. If the chat is not safe to delete, the dialog explains why and does not arm the destructive button.

| Situation | Behavior |
|---|---|
| Chat is running, has queued input, or is finishing maintenance | Refused; stop or clear the work, then **Try again** |
| Chat has active background work or a scheduled task | Refused; finish or remove that work, then **Try again** |
| Storage backend or layout is unsupported | Refused; nothing is deleted |
| Network request or response is lost | The chat may already be deleted; only **Close and check chat list** is offered |
| Deletion succeeds | The row disappears and a dismissible notice names the deleted chat |
| Deletion succeeds but secondary metadata cleanup fails | The chat is deleted; a persistent warning explains that some app metadata may need a refresh or restart |

The dialog places initial focus on **Cancel**, traps Tab, closes with Escape while idle, and links its warning and boundary text to assistive technology. Success notices stay for eight seconds, pause while hovered or focused, and can be dismissed sooner. Metadata warnings stay until dismissed.

If the deleted chat was open, the main pane returns to its empty state. You can then choose a workspace and start another chat.

## What is removed

For the one selected chat, the Host:

- refuses running agents, queued inbox messages, unfinished maintenance, and activity reported through DSH's `workspace/session-activity` hook;
- waits briefly for internal maintenance and then closes an idle live chat using DSH's own AgentLoop teardown;
- removes that session's validated JSONL directory, including all format generations stored in it;
- clears its workspace membership, pin, and archive references through the registry API;
- removes its record from the `session_projcache` storage domain around the agent-disposal checkpoint;
- asks the session-query service to reconcile the SQLite search index when content search is enabled; and
- emits DSH's existing `api-session/removed` notice so open clients drop the row.

Before `fs.rm`, the directory path must match DSH's canonical JSONL artifact layout and must be a real directory, not a symlink. Destructive requests are serialized. A failure before removal leaves the stored chat in place; cleanup failures after successful removal are reported as warnings rather than claimed as full success.

### What is not removed

- **The deleted chat is gone permanently.** There is no undo or trash bin, and this plugin makes no backup.
- **Other chats and forks remain.** A fork is an independent stored conversation, even if it inherited text from the deleted chat.
- **Workspace files, exported logs, and app-managed attachment copies remain.** The attachment store is separate and content-addressed.
- This is not forensic erasure of backups, storage media, SQLite free pages, or WAL history.
- Archived is not deleted. If UI archiving succeeds but the Host deletion fails, the idle chat can remain archived; restore it from the archived list.

## Safety model

- The browser calls two exact POST routes under `/api/chat-deletion` through DSH's connection layer. That layer admits trusted, authenticated owner peers and rejects other principals.
- The bundle registers no model tool, sends no telemetry, makes no external network requests, and has no third-party dependencies or lifecycle scripts.
- The Host revalidates the chat identity, storage layout, agent state, and background work before mutation. It never trusts a title or filesystem path supplied by the browser.
- Full-text search is optional in DSH. When search is disabled (`openAt: never`), there is no SQLite index and reconciliation is a safe no-op.
- The plugin logs only cleanup warning categories and error strings to DSH's local logger; it does not log chat content.

Please report security issues privately as described in [SECURITY.md](SECURITY.md).

## Compatibility

| DSH version | Platform | Status |
|---|---|---|
| `0.3.0-rc.4` | Windows Desktop | **Core flow verified live** in the running app with a synthetic throwaway chat: menu, confirmation, live-agent close, filesystem removal, projection-cache cleanup, workspace-reference cleanup, and success notice. See the UI follow-up note below. |
| Later `0.3.x` releases admitted by `^0.3.0-rc.4` | Any | **Not verified.** The manifest range permits them, but compatibility is not guaranteed. Run the tests and one disposable-chat deletion before relying on the plugin. |
| `0.4.0` and newer | Any | **Refused by `engines.dsh` until reviewed.** Do not grant a version exemption without reviewing the adapter and storage assumptions below. |
| `0.3.0-rc.4` | Linux, macOS, non-desktop Web | **Not live-verified.** The Host uses Node's platform path operations; run the test suite on the target OS first. PRs reporting tested Linux/macOS results are welcome. |

`engines.dsh` is a SemVer admission range, not a compatibility promise. The manifest's `^0.3.0-rc.4` admits prereleases and patch releases in the `0.3` line, not `0.4`.

### Version-pinned integration points

The installed DSH Host has no public per-chat deletion API. This bundle therefore uses narrowly scoped, fail-closed integration points that a DSH update could change:

1. **Idle-agent close:** for agents created after activation, it records the `AgentHandle.dispose` capability returned to callers of the AgentLoop factory while leaving the public factory behavior intact. For agents already open at activation, it looks up the exact labeled `agentLoop.scope(<sessionId>)` Cordis effect. Both run DSH's own teardown. If neither path is available, preflight refuses without touching files.
2. **JSONL storage recognition:** it checks the pinned backend's public config and runtime root/compression shape, then accepts only canonical session artifact paths.
3. **Projection cache:** it uses the generic storage-domain table delete handle for `session_projcache`, with a second delete after the disposal checkpoint can write.
4. **Client extension:** the menu uses DSH's exported legacy session-row menu slot and the frame overlay uses the shell overlay slot. The browser module is loaded through DSH's client module loader and uses only the React runtime DSH supplies.

The live acceptance chat was created after installation and exercised the captured-handle close path. The already-open labeled-effect fallback and the enabled SQLite reconciliation path are covered by unit tests with synthetic services, not by a live deletion of an existing user chat or a live search index. See the project changelog for verification scope.

The final Client polish—named dismissible success notices, stable focus fallback, persistent warnings, localized fallback errors, and the revised retry/uncertain-network actions—was added after that live acceptance deletion. Those states passed syntax checks, the factory smoke test, and static review, but were not clicked through interactively in the desktop app. Treat their live visual behavior as unverified in `0.1.0`.

When a new DSH version is released:

1. Run `npm test` and `npm run check` on the release candidate.
2. Install it in a test profile and delete a disposable chat on each supported OS.
3. Review changes to AgentLoop, session persistence, storage domains, workspace registry, session query, connection routes, module loading, and the menu slot.
4. Update this table and the adapter together. Never silently widen `engines.dsh`.

## Development

Requirements: Node.js 24 for the bundled test runner and npm. Runtime code itself has no npm dependencies.

```sh
npm test          # Host, lifecycle adapter, client factory, and release hygiene tests
npm run check     # Manifest, exports, packaged file candidates, and privacy checks
npm pack --dry-run
```

The tests use fresh OS temporary directories and synthetic service doubles. They never operate on a real DSH profile. Client tests load the actual browser factory with a minimal React/service facade; interactive UI states are not covered by a browser automation harness.

Repository layout:

```text
index.js                 Host entry: authenticated routes and lifecycle adapter ownership
client.js                Browser module: menu contribution, dialog, notices, translations
lib/deletion.js          Validation, serialized deletion, cleanup, JSON route handler
lib/agent-closer.js      Version-pinned AgentLoop close adapter
cordis.patch.yml         Bundle insertion row
locale/en.json           Display metadata (English)
locale/zh.json           Display metadata (Chinese)
icon.svg                 Original plugin icon
test/                    Node test suites and synthetic fixtures
scripts/check-release.mjs  Public-release hygiene checks
.github/workflows/ci.yml Continuous integration
```

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. Never attach real chat logs, credentials, or unsanitized screenshots to an issue.

## License

[MIT](LICENSE). This is an independent community project and is not affiliated with or endorsed by DeepSeek.
