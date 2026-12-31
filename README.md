# mas-harness-frontend

Repository R15 of the harness: its user interface. Today this tree is a **source-only shell** (packet
UI-REPO-BOOTSTRAP-R15). It holds the token export and nothing else:

- `tokens/source/tokens.json`: the design tokens, a byte copy of the file that Design-UX owns, and
  `PROVENANCE.json`, which says where the copy comes from. The copy is never edited here;
- `tools/token-export.mjs`: turns the tokens into the four files of `packages/tokens/dist/`: `tokens.css`,
  `tokens.js`, `tokens.d.ts` and `MANIFEST.json`. They are generated and committed;
- `tools/css-media.mjs`: replaces named breakpoints, such as `@media (--bp-medium)`, in style sheets to come;
- `tests/tokens.test.mjs`: the one test file;
- `ci/`: four offline transport files, byte copies of harness-onion's pinned files.

There is no component, screen, mock, package release, image, deployment or hosted workflow. To generate and to test,
only Node 24.20.0 is needed. There is no third-party package, so nothing is installed.

## Regenerate

After a change of the token source or of the generator:

```
node tools/token-export.mjs
```

A new token source comes in a change of its own, which replaces `tokens.json` and `PROVENANCE.json` together.

## Verification

Pull requests are checked by the owner-operated verifier, offline, through `ci/verify-offline.sh`, with the
hash-pinned task packet and all outbound network denied. No hosted runner is used. The check runs
`node --test tests/tokens.test.mjs`, which writes nothing: it generates the four files in memory and compares them
with the committed ones. `ci/verify-offline.sh` itself also needs bash, python3 and, to deny the network,
`sandbox-exec` on macOS or `firejail` on Linux.

## What comes next

- No package enters before UI-FOUNDATION-PINS-001 has pinned it.
- UI-FOUNDATION-001 brings the first components. Design-UX passes or fails it.

## License

Apache License 2.0; see `LICENSE` and `NOTICE`.
