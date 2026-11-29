import { renderSiteHtml } from "./siteHtml.ts";

export type SiteContent = {
  headline: string;
  description: string;
  accent: string;
};

export type Draft = {
  id: string;
  headRevisionId: string;
  baseLiveVersion: string;
  status: "active" | "published" | "discarded";
};

export type Snapshot = {
  liveVersion: string;
  liveContent: SiteContent;
  draft: Draft | null;
  draftContent: SiteContent | null;
  pendingEdits: boolean;
};

export type Preview = {
  draftId: string;
  revisionId: string;
  baseLiveVersion: string;
  url: string;
  readyToken: string;
  srcDoc?: string;
};

export type PublishInput = {
  draftId: string;
  revisionId: string;
  expectedLiveVersion: string;
  idempotencyKey: string;
};

export type PublishMode = "success" | "fail-before" | "timeout-after-success";
export type PublishResult = {
  liveVersion: string;
  publishedRevisionId: string;
  replayed: boolean;
};

export class DemoApiError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "DemoApiError";
    this.code = code;
  }
}

export const INITIAL_CONTENT: Readonly<SiteContent> = Object.freeze({
  headline: "Make room for your next idea.",
  description: "A thoughtful space for independent work, shared plans, and new possibilities.",
  accent: "#286653",
});

const pause = (milliseconds: number) => new Promise<void>((resolve) => {
  setTimeout(resolve, Math.max(0, milliseconds));
});

export function createDemoApi() {
  let liveContent: SiteContent = { ...INITIAL_CONTENT };
  let liveSequence = 1;
  let liveVersion = "live-1";
  let draft: Draft | null = null;
  let draftContent: SiteContent | null = null;
  let sequence = 0;
  let generation = 0;
  let disposed = false;
  const revisions = new Map<string, SiteContent>();
  const pending = new Map<number, string>();
  const latestSave = new Map<string, number>();
  const terminalDrafts = new Map<string, Draft["status"]>();
  const previews = new Map<string, string>();
  const receipts = new Map<string, { fingerprint: string; result: PublishResult }>();

  function usable() {
    if (disposed) throw new DemoApiError("DISPOSED", "This demo session has ended.");
  }

  function sameGeneration(expected: number) {
    usable();
    if (generation !== expected) throw new DemoApiError("STALE_OPERATION", "The demo was reset. Try again.");
  }

  function activeDraft(id?: string) {
    usable();
    if (id && terminalDrafts.get(id) === "discarded") {
      throw new DemoApiError("DRAFT_DISCARDED", "That draft was discarded. Start a new draft to continue.");
    }
    if (!draft || draft.status !== "active" || (id && draft.id !== id)) {
      throw new DemoApiError("DRAFT_NOT_ACTIVE", "This draft is no longer active.");
    }
    return draft;
  }

  function getSnapshot(): Snapshot {
    usable();
    return {
      liveVersion,
      liveContent: { ...liveContent },
      draft: draft ? { ...draft } : null,
      draftContent: draftContent ? { ...draftContent } : null,
      pendingEdits: Boolean(draft?.status === "active" && [...pending.values()].includes(draft.id)),
    };
  }

  function appendRevision(content: SiteContent) {
    const revisionId = `revision-${++sequence}`;
    revisions.set(revisionId, { ...content });
    draftContent = { ...content };
    draft = { ...activeDraft(), headRevisionId: revisionId };
  }

  function ensureDraft() {
    usable();
    if (!draft || draft.status !== "active") {
      draft = {
        id: `draft-${++sequence}`,
        headRevisionId: "",
        baseLiveVersion: liveVersion,
        status: "active",
      };
      appendRevision(liveContent);
    }
    return draft;
  }

  async function saveDraft(content: SiteContent, delayMs = 200): Promise<Snapshot> {
    usable();
    if (typeof content.headline !== "string" || typeof content.description !== "string" ||
        typeof content.accent !== "string" || !/^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(content.accent)) {
      throw new DemoApiError("INVALID_CONTENT", "Use text and a three- or six-digit hex accent color.");
    }
    const savedContent = { headline: content.headline, description: content.description, accent: content.accent };
    const id = ensureDraft().id;
    const operation = ++sequence;
    const expectedGeneration = generation;
    latestSave.set(id, operation);
    pending.set(operation, id);
    try {
      await pause(delayMs);
      sameGeneration(expectedGeneration);
      activeDraft(id);
      if (latestSave.get(id) !== operation) {
        throw new DemoApiError("SUPERSEDED_SAVE", "A newer edit replaced this pending save.");
      }
      appendRevision(savedContent);
    } finally {
      pending.delete(operation);
    }
    return getSnapshot();
  }

  async function preparePreview(options: { renderFailure?: boolean; delayMs?: number } = {}): Promise<Preview> {
    const current = { ...activeDraft() };
    if (getSnapshot().pendingEdits) throw new DemoApiError("EDITS_PENDING", "Wait for edits to finish saving.");
    const content = { ...revisions.get(current.headRevisionId)! };
    const expectedGeneration = generation;
    await pause(options.delayMs ?? 250);
    sameGeneration(expectedGeneration);
    const latest = activeDraft(current.id);
    if (latest.headRevisionId !== current.headRevisionId || getSnapshot().pendingEdits) {
      throw new DemoApiError("DRAFT_CHANGED", "New edits arrived. Refresh the preview to review them.");
    }
    const readyToken = crypto.randomUUID();
    const srcDoc = renderSiteHtml(content, { revisionId: current.headRevisionId, readyToken, renderFailure: options.renderFailure });
    const url = URL.createObjectURL(new Blob([srcDoc], { type: "text/html" }));
    previews.set(url, current.id);
    return {
      draftId: current.id,
      revisionId: current.headRevisionId,
      baseLiveVersion: current.baseLiveVersion,
      url,
      readyToken,
      srcDoc,
    };
  }

  async function publish(payload: PublishInput, mode: PublishMode = "success"): Promise<PublishResult> {
    const input = { ...payload };
    usable();
    if (!input.idempotencyKey) throw new DemoApiError("INVALID_KEY", "A publish attempt needs an idempotency key.");
    const fingerprint = JSON.stringify([input.draftId, input.revisionId, input.expectedLiveVersion]);
    function replay() {
      const receipt = receipts.get(input.idempotencyKey);
      if (!receipt) return null;
      if (receipt.fingerprint !== fingerprint) {
        throw new DemoApiError("IDEMPOTENCY_KEY_REUSED", "Use a new publish attempt for a different revision.");
      }
      return { ...receipt.result, replayed: true };
    }
    const completed = replay();
    if (completed) return completed;
    const expectedGeneration = generation;
    await pause(180);
    sameGeneration(expectedGeneration);
    // Recheck after latency: concurrent retries may already have committed.
    const concurrentReceipt = replay();
    if (concurrentReceipt) return concurrentReceipt;
    const current = activeDraft(input.draftId);
    if (getSnapshot().pendingEdits) throw new DemoApiError("EDITS_PENDING", "Wait for edits to finish before publishing.");
    if (current.headRevisionId !== input.revisionId) {
      throw new DemoApiError("DRAFT_CHANGED", "The draft changed. Refresh and review the latest revision.");
    }
    if (liveVersion !== input.expectedLiveVersion || current.baseLiveVersion !== input.expectedLiveVersion) {
      throw new DemoApiError("LIVE_CHANGED", "The live site changed. Keep your draft and review it against the current live site.");
    }
    if (mode === "fail-before") throw new DemoApiError("PUBLISH_FAILED", "Publishing failed before any changes went live. You can retry.");
    liveContent = { ...revisions.get(input.revisionId)! };
    liveVersion = `live-${++liveSequence}`;
    draft = { ...current, status: "published" };
    terminalDrafts.set(current.id, "published");
    const result: PublishResult = { liveVersion, publishedRevisionId: input.revisionId, replayed: false };
    receipts.set(input.idempotencyKey, { fingerprint, result });
    if (mode === "timeout-after-success") {
      throw new DemoApiError("PUBLISH_TIMEOUT", "The response timed out. Retry this same attempt to confirm whether it published.");
    }
    return { ...result };
  }

  function revokePreviews(draftId?: string) {
    for (const [url, owner] of previews) {
      if (!draftId || owner === draftId) {
        URL.revokeObjectURL(url);
        previews.delete(url);
      }
    }
  }

  function discardDraft() {
    usable();
    if (draft?.status !== "active") return;
    terminalDrafts.set(draft.id, "discarded");
    revokePreviews(draft.id);
    draft = { ...draft, status: "discarded" };
    draftContent = null;
  }

  function externalDraftChange(): Snapshot {
    const current = ensureDraft();
    latestSave.set(current.id, ++sequence);
    appendRevision({ ...draftContent!, headline: `${draftContent!.headline} — collaborator edit` });
    return getSnapshot();
  }

  function externalLiveChange(): Snapshot {
    usable();
    liveContent = { ...liveContent, description: "A teammate has just updated the published website." };
    liveVersion = `live-${++liveSequence}`;
    return getSnapshot();
  }

  function reset() {
    usable();
    generation++;
    revokePreviews();
    revisions.clear(); pending.clear(); latestSave.clear(); terminalDrafts.clear(); receipts.clear();
    liveSequence = 1;
    liveVersion = "live-1";
    liveContent = { ...INITIAL_CONTENT };
    draft = null;
    draftContent = null;
  }

  function dispose() {
    if (disposed) return;
    generation++;
    revokePreviews();
    pending.clear(); revisions.clear(); latestSave.clear(); terminalDrafts.clear(); receipts.clear();
    disposed = true;
  }

  return { getSnapshot, saveDraft, preparePreview, publish, discardDraft, externalDraftChange, externalLiveChange, reset, dispose };
}

export type DemoApi = ReturnType<typeof createDemoApi>;
