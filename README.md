# Fuzzy Spec EPile — Preview before publishing

A React and TypeScript prototype built by Edwin with Codex for tend's challenge. Review a draft in a desktop or mobile preview before explicitly publishing the saved revision. Published content, saved drafts, and unsaved edits stay separate.

## Walkthrough

[![Watch the preview-before-publishing walkthrough](docs/walkthrough-preview.jpg)](https://epraz.github.io/tend-preview-demo/)

**[Watch the walkthrough online](https://epraz.github.io/tend-preview-demo/)** — 2:09, 1080p, English subtitles, no audio. Includes pointer and focus indicators. The player supports fullscreen and chapter navigation.

The video covers editing, desktop/mobile preview, saving and publishing a revision, a failed publication, and retrying successfully. [Subtitles (SRT)](docs/walkthrough/fuzzy-spec-walkthrough.srt), [WebVTT](docs/walkthrough/fuzzy-spec-walkthrough.vtt), and the [transcript](docs/walkthrough/walkthrough-script.txt) are also included. An optional [MP4 download](https://github.com/EPraz/tend-preview-demo/releases/download/v0.1.0/fuzzy-spec-walkthrough.mp4) is available.

The video page is a standalone static site in `docs/`, published through GitHub Pages from `main` → `/docs`.

## Run locally

Requires Node.js **22.12 or later** and npm. No API keys, accounts, or environment variables are needed.

```sh
git clone https://github.com/EPraz/tend-preview-demo.git
cd tend-preview-demo
npm ci
npm run dev
```

Open **http://127.0.0.1:5178**. The development server listens on your local machine.

## Try the workflow

1. Click **Try sample copy**, then **Preview** in the Live panel. The modal includes unsaved edits while Live keeps the previous published content.
2. Switch between **Desktop** and **Mobile**. Publishing remains disabled until the draft is saved and that revision's preview is ready.
3. Close with **Keep editing**, **Close**, or Escape. Your edits are preserved and focus returns to the Preview button.
4. Click **Save to draft**, open Preview, and select **Publish this revision**. The reviewed revision becomes live and the modal closes. Editing again requires another save before publication.
5. Use **Discard draft** to discard saved and unsaved changes after confirmation. **Reset demo** restores the initial state.

Preview updates do not reload the iframe or reset its scroll position. Desktop/Mobile works in both Live and Preview. The Live panel's bottom handle adjusts its height, with a minimum of 32rem; arrow keys resize it, and Home or a double-click restores the viewport height.

## Simulated failure cases

Choose a scenario in the header. The circular **?** explains the selected scenario.

| Scenario | Behavior |
| --- | --- |
| Preview fails to render | Shows a rendering error and keeps publishing disabled. A readiness timeout is reported after 15 seconds. |
| Publication fails before committing | Preserves the draft and leaves Live unchanged. Switch to Normal publication to retry. |
| Timeout after publication commits | Simulates losing the response after a successful publication. Retrying the same revision confirms the result without publishing twice. |
| Another tab changes the draft | Blocks stale publication and prepares the collaborator's revision for review. |
| Another tab changes the live site | Blocks publication on a version conflict. Discard the draft and create one based on the current live version. |
| Simulate a slow save | Allows discarding while a save is pending. The delayed save cannot recreate a discarded draft. |

## Verify

```sh
npm test
npm run build
```

The project includes **18 automated tests**. The build runs TypeScript checking before producing the static bundle in `dist/`.

## Code map

| File | Responsibility |
| --- | --- |
| `src/App.tsx` | Editor, Live panel, modal state, and demo controls |
| `src/components/PreviewModal.tsx` | Native dialog, focus, closing, and viewport controls |
| `src/components/PreviewPanel.tsx` | Immediate preview, readiness checks, and explicit publication |
| `src/components/SiteFrame.tsx` | Persistent iframe and messages validated by window, session, and edit |
| `src/demo/useDemoEditor.ts` | Saving, preparing revisions, and scenario orchestration |
| `src/demo/mockApi.ts` | In-memory revisions, conflicts, retries, and discarding |
| `src/demo/siteHtml.ts` | Shared renderer for Live and Preview |
| `tests/` | Publication rules, revision isolation, and iframe updates |

## Scope

This is a local demo with a simulated API. It does not connect to a real AI, publishing service, or authentication system. Data lives in the current tab and resets on reload. Sandboxed local HTML and preview readiness checks demonstrate the flow; a production service would need its own authorization, persistence, and isolation.

Developed with AI assistance using Codex, with directed iterations on the interface, modal workflow, failure cases, and verification.

## License

[MIT](LICENSE). You may use, modify, and redistribute this project, including commercially, while retaining the copyright and license notice. Dependencies retain their respective licenses.
