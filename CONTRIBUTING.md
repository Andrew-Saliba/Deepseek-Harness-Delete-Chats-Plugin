# Contributing

Thanks for helping test or improve Delete chats. The project is intentionally small because it performs an irreversible action inside users' DSH profiles.

## Platform contributions wanted

The current release is only live-tested on Windows Desktop with DSH `0.3.0-rc.4`. We do not yet know whether Linux or macOS desktop/Web deployments behave identically. If you use either platform, please open a pull request or issue with:

- your OS and version, DSH version, and whether you use Desktop or Web;
- `npm test` and `npm run check` results on that platform; and
- if you can safely do so, results from a new synthetic throwaway chat: menu visibility, cancellation, refusal on a running chat, idle deletion, and whether the notice and empty state look correct.

Code and documentation improvements that make Linux/macOS support testable and reliable are welcome. Please do not mark a platform “verified” based only on unit tests or static reasoning; say what you actually exercised.

## Reporting bugs

Open an issue with:

- the exact DSH version and operating system;
- the `dsh-delete-chats` version or commit;
- the smallest reproducible sequence using **synthetic throwaway chats**; and
- relevant error codes or screenshots cropped to the plugin UI.

Never post real chat logs, titles, prompts, exported conversations, credentials, tokens, profile paths containing your username, or full-screen captures of a real workspace. A redacted reproduction with synthetic content is always preferred. Follow [SECURITY.md](SECURITY.md) for vulnerabilities instead of opening a public issue.

## Development setup

Node.js 24 and npm are sufficient. There are no dependencies to install and no build step.

```sh
npm test
npm run check
npm pack --dry-run
```

Tests run directly against the workspace source. They create fresh OS temporary directories and use synthetic in-memory services; they never read or modify a real DSH profile. Do not add tests that require a real user chat or personal data.

## Design expectations

- Keep validation and refusal before the first mutation. Revalidate on the Host immediately before deleting.
- Run DSH's shipped agent teardown before removing files. Do not add a parallel teardown that bypasses work guards.
- Delete only one canonical session directory derived from the persistence snapshot. Never accept a client-supplied path or recursively clear a broader storage root.
- Separate primary deletion outcome from best-effort metadata cleanup. Do not turn a metadata warning into a claim that the chat was not deleted.
- Do not echo raw backend error messages into the UI. Add localized messages for new codes in both English and Chinese.
- Keep the browser bundle dependency-free and use only the React runtime and documented module-loader interfaces supplied by DSH.
- Update compatibility documentation, tests, and the changelog whenever a DSH integration or manifest version changes. Widen `engines.dsh` only after review and testing.

## Pull requests

Keep changes focused and explain both the user-visible effect and the failure behavior. Add tests for every refusal or mutation-order change. UI changes should consider keyboard operation, focus, screen-reader descriptions, dark-theme contrast, and both supplied locales; state clearly which states you verified interactively.

Contributions are accepted under the repository's [MIT License](LICENSE). By submitting a pull request you confirm you have the right to license your contribution under those terms.
