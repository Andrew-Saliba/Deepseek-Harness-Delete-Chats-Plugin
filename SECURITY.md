# Security policy

## Supported versions

Security fixes are applied to the latest published `0.1.x` release of `dsh-delete-chats`. Compatibility status is documented in [README.md](README.md#compatibility). An unsupported DSH version is not a supported security configuration.

## Reporting a vulnerability

Do not open a public issue for a vulnerability that could cause unintended chat deletion, bypass authentication or origin checks, escape the selected session directory, expose chat content, or corrupt other chats.

Use this repository's **Security → Report a vulnerability** flow on GitHub so the report stays private. Include the DSH version and OS, the affected release or commit, and a minimal description. Use synthetic chat data only; never send real chat logs, credentials, tokens, or attachments. If private reporting is unavailable, contact the repository owner through the private contact method shown on their GitHub profile before disclosing anything.

This is a community project with no guaranteed response time or bug bounty. Please allow time for triage and a coordinated release before public disclosure.

## Security model

- **Owner-only destructive API.** The Client sends same-origin, credentialed POST requests to `/api/chat-deletion/preflight` and `/api/chat-deletion`. The Host registers them through DSH's connection layer, which enforces trusted origin and authenticated owner access. The bundle does not implement its own authentication or expose a model tool.
- **Host authority is required.** The browser supplies only a chat identifier. The Host reads the authoritative snapshot and live agent state, revalidates before mutation, and derives the directory to remove from the canonical JSONL artifact path. It refuses symlinks and unexpected directory types.
- **Fail closed.** Missing lifecycle support, an unsupported backend or layout, running work, queued input, and unresolved maintenance refuse deletion. No alternative recursive path or teardown is attempted.
- **No supply-chain runtime dependencies.** The package declares no dependencies, no install scripts, and no build step. Releases should be consumed as a reviewed Git commit, release archive, or registry package with a verified checksum.
- **Local-only operation.** The bundle sends no telemetry and makes no outbound network connections. Its browser code talks only to the same-origin DSH routes above. Cleanup warnings go to DSH's local logger.
- **Destructive by design.** Successful deletion is permanent and this bundle creates no backup or undo. Workspace files, exported logs, attachment copies outside the session record, and any external backups are outside its scope.

## Trust boundary and known risks

Installing any DSH bundle runs third-party Host code inside the user's DSH profile with that profile's permissions. Review the source before installing. Repository write access, a compromised release, or a malicious dependency would defeat the protections above; that is why this project stays small, dependency-free, and auditable.

The plugin relies on version-pinned DSH integration points described in [README.md](README.md#version-pinned-integration-points). A future DSH change could make those assumptions wrong even within the declared manifest range. Refusal paths are designed to avoid partial deletion when support is missing, but they cannot prove compatibility with an untested release. Re-run the tests and a disposable-chat check after every DSH upgrade.

Only chats stored by the supported JSONL backend are eligible. Subagent records are refused. The plugin does not attempt forensic erasure and does not remove files created by other tools or exports.

## Release hygiene

Maintainers should run `npm test`, `npm run check`, and inspect `npm pack --dry-run` before tagging. The release tarball should be uploaded with its SHA-256 checksum and built from a reviewed commit. Never commit credentials, real chat content, personal profile paths, or unsanitized screenshots to the repository.
