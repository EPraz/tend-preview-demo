import { test } from "node:test";
import assert from "node:assert/strict";
import { createDemoApi, DemoApiError, INITIAL_CONTENT, type DemoApi, type Preview, type SiteContent } from "../src/demo/mockApi.ts";
import { renderSiteHtml } from "../src/demo/siteHtml.ts";

const edited: SiteContent = { headline: "Your next chapter starts here.", description: "Review changes before making them live.", accent: "#96502e" };
const hasCode = (code: string) => (error: unknown) => error instanceof DemoApiError && error.code === code;
const publishInput = (preview: Preview, key = "attempt-1") => ({
  draftId: preview.draftId,
  revisionId: preview.revisionId,
  expectedLiveVersion: preview.baseLiveVersion,
  idempotencyKey: key,
});
async function savedPreview(api: DemoApi) {
  await api.saveDraft(edited, 0);
  return api.preparePreview({ delayMs: 0 });
}

test("draft saves preserve live content and snapshots cannot mutate internal state", async (t) => {
  const api = createDemoApi(); t.after(() => api.dispose());
  const before = api.getSnapshot();
  const snapshot = await api.saveDraft(edited, 0);
  assert.deepEqual(snapshot.liveContent, INITIAL_CONTENT);
  assert.equal(snapshot.liveVersion, before.liveVersion);
  assert.deepEqual(snapshot.draftContent, edited);
  assert.equal(snapshot.pendingEdits, false);
  snapshot.draftContent!.headline = "Mutated outside the API";
  snapshot.liveContent.headline = "Also mutated";
  snapshot.draft!.headRevisionId = "fake";
  assert.deepEqual(api.getSnapshot().draftContent, edited);
  assert.deepEqual(api.getSnapshot().liveContent, INITIAL_CONTENT);
  assert.notEqual(api.getSnapshot().draft!.headRevisionId, "fake");
});

test("preview is an immutable revision and a later draft edit blocks its publication", async (t) => {
  const api = createDemoApi(); t.after(() => api.dispose());
  const preview = await savedPreview(api);
  const originalHtml = await (await fetch(preview.url)).text();
  api.externalDraftChange();
  assert.equal(await (await fetch(preview.url)).text(), originalHtml);
  await assert.rejects(api.publish(publishInput(preview)), hasCode("DRAFT_CHANGED"));
  assert.deepEqual(api.getSnapshot().liveContent, INITIAL_CONTENT);
});

test("a concurrent live update cannot be overwritten by an old draft", async (t) => {
  const api = createDemoApi(); t.after(() => api.dispose());
  const preview = await savedPreview(api);
  const changed = api.externalLiveChange();
  await assert.rejects(api.publish(publishInput(preview)), hasCode("LIVE_CHANGED"));
  assert.deepEqual(api.getSnapshot().liveContent, changed.liveContent);
  assert.equal(api.getSnapshot().draft!.status, "active");
});

test("discard prevents a delayed save from resurrecting a draft, even after a fresh draft starts", async (t) => {
  const api = createDemoApi(); t.after(() => api.dispose());
  await api.saveDraft(edited, 0);
  const oldId = api.getSnapshot().draft!.id;
  const pendingSave = api.saveDraft({ ...edited, headline: "Late old edit" }, 30);
  const rejected = assert.rejects(pendingSave, hasCode("DRAFT_DISCARDED"));
  assert.equal(api.getSnapshot().pendingEdits, true);
  api.discardDraft();
  assert.equal(api.getSnapshot().pendingEdits, false);
  await api.saveDraft({ ...edited, headline: "Fresh draft" }, 0);
  await rejected;
  assert.notEqual(api.getSnapshot().draft!.id, oldId);
  assert.equal(api.getSnapshot().draftContent!.headline, "Fresh draft");
  assert.deepEqual(api.getSnapshot().liveContent, INITIAL_CONTENT);
});

test("latest edit intent wins when saves complete out of order", async (t) => {
  const api = createDemoApi(); t.after(() => api.dispose());
  const older = api.saveDraft({ ...edited, headline: "Older" }, 30);
  const rejected = assert.rejects(older, hasCode("SUPERSEDED_SAVE"));
  await api.saveDraft({ ...edited, headline: "Newest" }, 0);
  await rejected;
  assert.equal(api.getSnapshot().draftContent!.headline, "Newest");
  assert.equal(api.getSnapshot().pendingEdits, false);
});

test("failure before commit leaves live unchanged; retry can publish", async (t) => {
  const api = createDemoApi(); t.after(() => api.dispose());
  const preview = await savedPreview(api);
  const input = publishInput(preview);
  await assert.rejects(api.publish(input, "fail-before"), hasCode("PUBLISH_FAILED"));
  assert.deepEqual(api.getSnapshot().liveContent, INITIAL_CONTENT);
  assert.equal(api.getSnapshot().draft!.status, "active");
  const result = await api.publish(input);
  assert.equal(result.replayed, false);
  assert.equal(api.getSnapshot().liveVersion, "live-2");
  assert.deepEqual(api.getSnapshot().liveContent, edited);
});

test("timeout after commit is reconciled by idempotent replay before terminal-draft checks", async (t) => {
  const api = createDemoApi(); t.after(() => api.dispose());
  const preview = await savedPreview(api);
  const input = publishInput(preview);
  await assert.rejects(api.publish(input, "timeout-after-success"), hasCode("PUBLISH_TIMEOUT"));
  assert.equal(api.getSnapshot().draft!.status, "published");
  assert.equal(api.getSnapshot().liveVersion, "live-2");
  const retry = await api.publish(input, "timeout-after-success");
  assert.equal(retry.replayed, true);
  assert.equal(retry.liveVersion, "live-2");
  assert.equal(api.getSnapshot().liveVersion, "live-2");
  await assert.rejects(api.publish({ ...input, revisionId: "other" }), hasCode("IDEMPOTENCY_KEY_REUSED"));
  await assert.rejects(api.publish({ ...input, idempotencyKey: "different" }), hasCode("DRAFT_NOT_ACTIVE"));
});

test("concurrent identical publication attempts commit only once", async (t) => {
  const api = createDemoApi(); t.after(() => api.dispose());
  const preview = await savedPreview(api);
  const input = publishInput(preview);
  const results = await Promise.all([api.publish(input), api.publish(input)]);
  assert.deepEqual(results.map((result) => result.replayed).sort(), [false, true]);
  assert.equal(api.getSnapshot().liveVersion, "live-2");
});

test("publication uses the input captured at request time", async (t) => {
  const api = createDemoApi(); t.after(() => api.dispose());
  const preview = await savedPreview(api);
  const input = publishInput(preview);
  const publishing = api.publish(input);
  input.revisionId = "mutated-by-caller";
  input.idempotencyKey = "different-key";
  const result = await publishing;
  assert.equal(result.publishedRevisionId, preview.revisionId);
  assert.equal((await api.publish(publishInput(preview))).replayed, true);
});

test("preview JSON safely contains HTML-like text and carries the exact ready handshake", async (t) => {
  const api = createDemoApi(); t.after(() => api.dispose());
  const text = '</script><img src=x onerror="alert(1)">\u2028';
  await api.saveDraft({ ...edited, headline: text }, 0);
  const preview = await api.preparePreview({ delayMs: 0 });
  const html = await (await fetch(preview.url)).text();
  assert.equal(html.includes(text), false);
  assert.equal((html.match(/<script>/g) ?? []).length, 1);
  assert.equal((html.match(/<\/script>/g) ?? []).length, 1);
  assert.ok(html.includes('textContent = content.headline'));
  assert.ok(html.includes('"type":"tend:preview-ready"'));
  assert.ok(html.includes(preview.revisionId));
  assert.ok(html.includes(preview.readyToken));
  assert.ok(html.includes("form-action 'none'"));
});

test("simulated rendering failure creates a preview that never announces readiness", async (t) => {
  const api = createDemoApi(); t.after(() => api.dispose());
  await api.saveDraft(edited, 0);
  const preview = await api.preparePreview({ renderFailure: true, delayMs: 0 });
  const html = await (await fetch(preview.url)).text();
  assert.ok(html.includes("Simulated rendering failure"));
  assert.equal(html.includes("parent.postMessage"), false);
  assert.deepEqual(api.getSnapshot().liveContent, INITIAL_CONTENT);
});

test("a new edit during preview preparation is rejected rather than returning a stale preview", async (t) => {
  const api = createDemoApi(); t.after(() => api.dispose());
  await api.saveDraft(edited, 0);
  const preparing = api.preparePreview({ delayMs: 30 });
  const rejected = assert.rejects(preparing, hasCode("DRAFT_CHANGED"));
  await api.saveDraft({ ...edited, headline: "New revision" }, 0);
  await rejected;
});

test("reset and dispose invalidate work already in flight and revoke Blob URLs", async () => {
  const api = createDemoApi();
  const preview = await savedPreview(api);
  const saving = api.saveDraft(edited, 20);
  const resetRejected = assert.rejects(saving, hasCode("STALE_OPERATION"));
  api.reset();
  await resetRejected;
  assert.equal(api.getSnapshot().draft, null);
  assert.equal(api.getSnapshot().liveVersion, "live-1");
  await assert.rejects(fetch(preview.url));
  const pending = api.saveDraft(edited, 20);
  const disposeRejected = assert.rejects(pending, hasCode("DISPOSED"));
  api.dispose();
  await disposeRejected;
  assert.throws(() => api.getSnapshot(), hasCode("DISPOSED"));
  api.dispose();
});

test("pending edits block preview and publication, including edits started during publish latency", async (t) => {
  const api = createDemoApi(); t.after(() => api.dispose());
  const preview = await savedPreview(api);
  const publishing = api.publish(publishInput(preview));
  const publishRejected = assert.rejects(publishing, hasCode("EDITS_PENDING"));
  const saving = api.saveDraft({ ...edited, headline: "Still saving" }, 250);
  await assert.rejects(api.preparePreview({ delayMs: 0 }), hasCode("EDITS_PENDING"));
  await publishRejected;
  await saving;
  assert.deepEqual(api.getSnapshot().liveContent, INITIAL_CONTENT);
});

test("published and draft sites share their layout, styles and content renderer", () => {
  const draft = renderSiteHtml(edited);
  const published = renderSiteHtml(edited, { published: true, revisionId: "ignored", readyToken: "ignored" });
  const style = (html: string) => html.match(/<style>([\s\S]*?)<\/style>/)?.[1];
  assert.equal(style(published), style(draft));
  assert.ok(published.includes("Published demo site"));
  assert.equal(published.includes("parent.postMessage"), false);
  assert.equal(draft.includes("parent.postMessage"), false);
  assert.equal(published.match(/const content = .*;/)?.[0], draft.match(/const content = .*;/)?.[0]);
});
