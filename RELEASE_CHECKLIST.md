# Maintainer release checklist

This file is for maintainers and is not included in the npm package. Preparing this candidate did **not** create a GitHub repository, commit, tag, release, or push.

## 1. Identity and repository metadata

- [x] Public identity confirmed with the operator: GitHub owner `Andrew-Saliba`, repository `Deepseek-Harness-Delete-Chats-Plugin`, npm package `dsh-delete-chats@0.1.0`.
- [x] GitHub links in `README.md` and `RELEASE_NOTES_v0.1.0.md` name `Andrew-Saliba/Deepseek-Harness-Delete-Chats-Plugin`; no owner placeholder remains.
- [x] `package.json` carries the real `repository`, `bugs`, and `homepage` fields for `Andrew-Saliba/Deepseek-Harness-Delete-Chats-Plugin`.
- [ ] Confirm the copyright holder in `LICENSE` is acceptable (`dsh-delete-chats contributors`) or update it before publishing.
- [ ] Confirm the repository will be public before uploading any release assets. Review whether you want issues enabled and private vulnerability reporting enabled.

## 2. Commit and continuous integration

- [ ] Install Git for Windows or use GitHub Desktop/a machine with Git; it was not available on `PATH` when this candidate was prepared.
- [ ] Initialize the repository on branch `main`, inspect `git status`, and commit only the candidate contents. Do not copy the internal workspace `CHANGELOG.md`, private profiles, real chat data, or artifacts outside this directory.
- [ ] Create the empty public GitHub repository and push `main`. These steps need the operator's GitHub account and explicit approval; they were not performed here.
- [ ] In GitHub repository settings, enable private vulnerability reporting and branch protection requiring the CI job.
- [ ] Wait for the `CI` workflow to pass on Ubuntu and Windows with Node 24. The local preparation machine ran the same suites on Windows only; GitHub-hosted Linux remains unobserved until CI runs.
- [ ] Inspect `npm pack --dry-run` output in CI and locally. It should contain the 14 runtime/metadata files expected by `scripts/check-release.mjs`, with no tests, CI workflows, maintainer notes, release artifacts, or user-specific paths.

## 3. Release acceptance before tagging

- [ ] Install the candidate into a disposable DSH profile from the packed `.tgz`, not from a separately linked development copy. Do not replace or disable the maintainer's working personal installation during a release check.
- [ ] Confirm the bundle details show the public title, description, README, and rendered original icon in English and Chinese.
- [ ] On the verified DSH version and OS, create a new synthetic chat, exercise menu → confirmation → cancel → reopen → confirm, and verify the row and notice.
- [ ] Confirm the one synthetic chat's directory/cache/workspace references disappear and other chats are untouched.
- [ ] Re-run the compatibility review against any newer DSH release before changing `engines.dsh`, and record what was or was not exercised.

## 4. Tag and publish the GitHub release

- [ ] Confirm `npm test`, `npm run check`, and `npm pack --dry-run` pass on the exact commit to tag.
- [ ] Create a signed or annotated tag `v0.1.0` on that commit and push the tag.
- [ ] Rebuild the release archive from the tagged checkout with `npm pack --pack-destination release-artifacts`.
- [ ] Confirm the generated filename is `dsh-delete-chats-0.1.0.tgz`, inspect its SHA-256 in `release-artifacts/dsh-delete-chats-0.1.0.tgz.sha256`, and confirm the archive is byte-for-byte rebuildable or clearly attach the exact built artifact that was tested.
- [ ] Create GitHub Release `v0.1.0` from tag `v0.1.0`, paste `RELEASE_NOTES_v0.1.0.md`, mark it a pre-1.0 release (not a draft once verified), and attach the `.tgz` and checksum.
- [ ] After publication, retest one of the README install specs (`github:Andrew-Saliba/Deepseek-Harness-Delete-Chats-Plugin` or the release archive URL) in a disposable profile.

## 5. Optional later channels

- npm registry publication was not requested and was not performed. If it is desired later, verify the package name is available, authenticate with a granular publish token that is never stored in the repository, and publish from the tested tagged source with provenance if available.
- Any DSH community catalog submission should use the final public repository and tested release; its process has not been investigated or promised here.

## Rollback

- A GitHub release or tag can be deleted or marked pre-release through GitHub, but downloaded archives and forks may persist.
- Users disable **Delete chats** in Plugins to remove the menu, dialog, routes, and AgentLoop wrappers. Disabling never restores chats already deleted.
- No rollback of this preparation is needed to the maintainer's installed development bundle: it remains the separately linked working copy used to prepare the release.
