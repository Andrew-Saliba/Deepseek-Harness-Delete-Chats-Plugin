# Maintainer release checklist

This file is for maintainers and is not included in the npm package. It records the preparation and publication state of `v0.1.0`; it is not legal advice or a guarantee of compatibility.

## 1. Identity and repository metadata

- [x] Public identity confirmed with the operator: GitHub owner `Andrew-Saliba`, repository `Deepseek-Harness-Delete-Chats-Plugin`, npm package `dsh-delete-chats@0.1.0`.
- [x] GitHub links in `README.md`, `RELEASE_NOTES_v0.1.0.md`, and `package.json` name `Andrew-Saliba/Deepseek-Harness-Delete-Chats-Plugin`; no owner placeholder remains.
- [x] The public repository was created with the approved description: “Permanently delete individual idle chats from DeepSeek Harness with confirmation and safe cleanup. Tested on Windows; Linux/macOS contributions welcome.”
- [x] MIT license published under the generic `dsh-delete-chats contributors` attribution; no different legal name was requested for this release.
- [x] Repository is public on its default branch `main`. Private vulnerability reporting is enabled so the flow documented in `SECURITY.md` is available. Branch protection and other optional hardening remain future maintainer choices; they are not required for this initial release.

## 2. Source and continuous integration

- [x] The staged candidate was uploaded without installing Git locally. The final public source tree contains exactly the 26 reviewed tracked files: no release artifacts, npm caches, consumer probes, private profiles, workspace logs, or real chat data.
- [x] GitHub Actions CI uses Node.js 24 on Ubuntu and Windows. The final source tree's `CI` runs passed both platform jobs.
- [x] Package hygiene checks passed: `npm test` runs 31 tests; `npm run check` validates the 14-file package allowlist. The packed archive was inspected for its file list, metadata, and privacy.

## 3. Release acceptance and known limits

- [x] The final `.tgz` was extracted and probed in an isolated test directory: Host exports `apply` and `inject`, Client exports the `dsh-delete-chats` factory, repository metadata and platform wording are correct, screenshots are ordered, and stale repository names are absent.
- [ ] Install the public archive into a completely separate disposable DSH profile and repeat the bundle-details and live-chat acceptance there. The public archive was not installed over the maintainer's desktop profile.
- [x] On Windows Desktop with DSH `0.3.0-rc.4`, the installed development bundle was exercised with a synthetic throwaway chat through menu → confirmation → cancel → reopen → confirm. Only that synthetic chat was targeted.
- [ ] Exercise Linux desktop/Web and macOS desktop/Web deployments. Only Windows has been tested; test reports and pull requests are welcome.
- [ ] Re-run the version-pinned compatibility review before widening `engines.dsh` beyond `^0.3.0-rc.4`. Enabled SQLite reconciliation and the already-open-agent fallback are covered by mocks/unit tests, not live index or restart acceptance.

## 4. GitHub release

- [x] Automated tests and release hygiene checks passed on the published source before the release was created. GitHub-hosted CI complements the local Windows run; it does not replace manual live UI testing.
- [x] `v0.1.0` tag and GitHub Release are created from the public source through the GitHub web interface. The tag is lightweight, not locally signed or annotated; no Git executable was installed on the preparation host.
- [x] Archive built with `npm pack --pack-destination release-artifacts`: `dsh-delete-chats-0.1.0.tgz`, 61,989 bytes packed and 116,029 bytes unpacked, containing the expected 14 files. SHA-256: `da8423f177c26e30fe7d7466e9dcd249cdcf85f4fcd47bae390d72b9a73b516e`.
- [x] Publish the GitHub Release as `v0.1.0` with the release notes and attach the exact `.tgz` plus its `.sha256` checksum. Verify the downloadable assets against the recorded checksum.
- [ ] After publication, retest a README install spec (`github:Andrew-Saliba/Deepseek-Harness-Delete-Chats-Plugin` or the release archive URL) in a fresh disposable DSH profile. Publication does not imply that network installation was already exercised.

## 5. Other channels

- npm registry publication was not requested and was not performed. A future npm release would need a separate package-name, authentication, token-storage, provenance, and registry-distribution review.
- Any DSH community catalog submission is a separate maintainer decision and was not performed.

## Rollback and safety

- A maintainer can delete or mark the GitHub Release or tag through GitHub, but downloaded archives, forks, caches, and copies may persist.
- Users disable **Delete chats** in Plugins to remove the menu, dialog, routes, and AgentLoop wrappers. Disabling never restores chats already deleted.
- The maintainer's originally installed development bundle was left intact by publication; the public archive was never installed over it. Rollback of publishing itself is a repository-owner action, not a DSH profile change.
