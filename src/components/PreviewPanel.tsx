import { useEffect, useMemo, useRef, useState } from "react";
import type { Preview, PublishInput, SiteContent } from "../demo/mockApi";
import { SiteFrame } from "./SiteFrame";

type Props = {
  content: SiteContent;
  preview: Preview | null;
  pending: boolean;
  preparing: boolean;
  renderFailure: boolean;
  preparationError: string;
  publishing: boolean;
  saving: boolean;
  hasUnsavedChanges: boolean;
  onSave: () => void;
  onClose: () => void;
  onPublishing: (value: boolean) => void;
  onPublish: (input: PublishInput) => Promise<void>;
  onPublished: () => void;
};

export function PreviewPanel(props: Props) {
  const { content, preview, pending, preparing, renderFailure, publishing } = props;
  const attempt = useRef<{ target: string; key: string } | null>(null);
  const publishingRef = useRef(false);
  const [readyToken, setReadyToken] = useState("");
  const [frameError, setFrameError] = useState("");
  const [publishError, setPublishError] = useState("");
  const localPreview = useMemo(() => {
    const readyToken = crypto.randomUUID();
    const revisionId = "editing";
    return { readyToken, revisionId };
  }, [content.headline, content.description, content.accent, renderFailure]);
  const displayed = preview && !pending && !preparing ? preview : localPreview;
  const target = preview ? [preview.draftId, preview.revisionId, preview.baseLiveVersion].join(":") : "";

  useEffect(() => {
    setFrameError("");
    if (readyToken === displayed.readyToken) return;
    const timeout = window.setTimeout(() => setFrameError("Preview did not become ready. Edit again or choose another scenario to retry."), 15000);
    return () => window.clearTimeout(timeout);
  }, [displayed.readyToken, readyToken]);

  const canPublish = Boolean(preview && displayed === preview && readyToken === preview.readyToken &&
    !renderFailure && !frameError && !props.preparationError && !pending && !preparing && !publishing);

  async function publish() {
    if (!canPublish || !preview || publishingRef.current) return;
    publishingRef.current = true;
    props.onPublishing(true); setPublishError("");
    if (attempt.current?.target !== target) attempt.current = { target, key: crypto.randomUUID() };
    try {
      await props.onPublish({ draftId: preview.draftId, revisionId: preview.revisionId,
        expectedLiveVersion: preview.baseLiveVersion, idempotencyKey: attempt.current.key });
      props.onPublished();
    } catch (error) {
      setPublishError(error instanceof Error ? error.message : "Could not publish. Your draft is saved.");
    } finally { publishingRef.current = false; props.onPublishing(false); }
  }

  return <>
    <div className="site-stage" data-testid="preview-site" aria-busy={readyToken !== displayed.readyToken}>
      <SiteFrame content={content} revisionId={displayed.revisionId} readyToken={displayed.readyToken} renderFailure={renderFailure}
        onReady={token => { setReadyToken(token); setFrameError(""); }}
        onError={() => setFrameError("Preview could not load. Reload the demo to try again.")} />
    </div>
    <div className="preview-publish-row">
      <p className="muted" role="status">{publishing ? "Publishing…" : props.saving ? "Saving draft…"
        : pending ? "Unsaved edits are included. Save the draft before publishing."
        : preparing ? "Preparing saved revision…" : preview ? "Saved draft ready to review." : "Edit and save a draft to publish changes."}</p>
      <div className="preview-modal-actions">
        <button type="button" disabled={publishing} onClick={props.onClose}>Keep editing</button>
        {props.hasUnsavedChanges && <button className="sample-button" type="button" disabled={publishing || props.saving} onClick={props.onSave}>{props.saving ? "Saving…" : "Save to draft"}</button>}
        <button className="primary-button" type="button" disabled={!canPublish} onClick={() => void publish()}>{publishing ? "Publishing…" : "Publish this revision"}</button>
      </div>
    </div>
    {(frameError || publishError || props.preparationError) && <p className="error-message" role="alert">{frameError || publishError || props.preparationError}</p>}
  </>;
}
