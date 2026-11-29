import { useEffect, useRef, useState } from "react";
import { PreviewPanel } from "./components/PreviewPanel";
import { PreviewModal } from "./components/PreviewModal";
import { PanelResizeHandle } from "./components/PanelResizeHandle";
import { ScenarioHelp } from "./components/ScenarioHelp";
import { SiteCard } from "./SiteCard";
import { useDemoEditor, type Scenario } from "./demo/useDemoEditor";

export function App() {
  const editor = useDemoEditor();
  const { snapshot, refreshPreview } = editor;
  const [form, setForm] = useState(snapshot.liveContent);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const sitePanel = useRef<HTMLElement>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [notice, setNotice] = useState("");
  const activeDraft = snapshot.draft?.status === "active";
  const content = activeDraft && snapshot.draftContent ? snapshot.draftContent : snapshot.liveContent;
  const hasUnsavedChanges = form.headline !== content.headline || form.description !== content.description || form.accent !== content.accent;
  const busy = editor.saving || publishing;

  useEffect(() => { if (!editor.saving) setForm(content); }, [content.headline, content.description, content.accent, snapshot.draft?.status, editor.saving]);
  useEffect(() => {
    if (activeDraft && !editor.saving) void refreshPreview();
  }, [activeDraft, snapshot.draft?.headRevisionId, editor.saving, refreshPreview]);

  return (
    <main className="app-shell">
      <header className="app-header">
        <div className="brand-controls">
          <a className="wordmark" href="#main">Fuzzy Spec<span>EPile</span></a>
          <button className="reset-button" type="button" disabled={busy} onClick={() => {
            setConfirmDiscard(false); setForm(snapshot.liveContent); setPreviewOpen(false); setNotice(""); editor.reset();
          }}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 10a9 9 0 1 1 2 8M3 4v6h6" /></svg>
            Reset demo
          </button>
        </div>
        <div className="demo-controls" role="group" aria-label="Demo controls">
          <div className="scenario-picker">
          <label className="scenario-label" htmlFor="scenario">Test scenario</label>
          <select id="scenario" aria-label="Next preview / publish scenario" value={editor.scenario} disabled={busy}
            onChange={event => editor.setScenario(event.target.value as Scenario)}>
            <option value="normal">Normal publication</option><option value="render-failure">Preview fails to render</option>
            <option value="fail-before">Publication fails before committing</option><option value="timeout-after-success">Timeout after publication commits</option>
            <option value="draft-conflict">Another tab changes the draft</option><option value="live-conflict">Another tab changes the live site</option>
          </select>
          <ScenarioHelp scenario={editor.scenario} />
          </div>
          <button className="simulation-button" type="button" disabled={busy} onClick={() => void editor.save(form, true)}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
            Simulate a slow save
          </button>
        </div>
      </header>
      <section className="page-heading" id="main">
        <div><p className="eyebrow">EDIT. REVIEW. THEN PUBLISH.</p><h1>Your changes, on your terms.</h1>
          <p>Edit your draft, open the preview, and publish when you’re ready.</p></div>
        <span className="environment">Local demo · simulated API</span>
      </section>
      <div className="workspace">
        <section className="editor-panel" aria-labelledby="editor-heading">
          <div className="panel-heading"><h2 id="editor-heading">Edit your draft</h2>
            <span className="badge">{hasUnsavedChanges ? "Unsaved edits" : activeDraft ? "Unpublished changes" : "No pending changes"}</span></div>
          <p className="muted">These controls simulate an edit request. No AI service is connected.</p>
          <form onSubmit={event => { event.preventDefault(); setNotice(""); void editor.save(form); }}>
            <label htmlFor="headline">Page headline</label>
            <input id="headline" value={form.headline} maxLength={120} required disabled={busy} onChange={event => { setNotice(""); setForm({ ...form, headline: event.target.value }); }} />
            <label htmlFor="description">Description</label>
            <textarea id="description" rows={3} value={form.description} maxLength={500} required disabled={busy} onChange={event => { setNotice(""); setForm({ ...form, description: event.target.value }); }} />
            <label htmlFor="accent">Accent color</label>
            <select id="accent" value={form.accent} disabled={busy} onChange={event => { setNotice(""); setForm({ ...form, accent: event.target.value }); }}>
              <option value="#286653">Forest green</option><option value="#ad4d2d">Terracotta</option><option value="#215a7a">Deep blue</option>
            </select>
            <div className="actions">
              <button className="primary-button" disabled={busy} type="submit">{editor.saving ? "Saving…" : "Save to draft"}</button>
              <button className="sample-button" type="button" disabled={busy} onClick={() => { setNotice(""); setForm({ ...form, headline: "More room for your biggest ideas.", description: "A shared studio for focused work, creative conversations, and the next thing you want to build." }); }}>Try sample copy</button>
              <button className="discard-button" type="button" disabled={publishing || (!activeDraft && !hasUnsavedChanges)} onClick={() => setConfirmDiscard(true)}>Discard draft</button>
            </div>
          </form>
          {confirmDiscard && <div className="discard-confirm" role="group" aria-label="Confirm discard">
            <p>Discard all unpublished changes? The live site will stay unchanged.</p>
            <button className="discard-button" type="button" disabled={publishing} onClick={() => { setConfirmDiscard(false); setForm(snapshot.liveContent); setNotice(""); void editor.discard(); }}>Yes, discard draft</button>
            <button type="button" disabled={publishing} onClick={() => setConfirmDiscard(false)}>Keep draft</button>
          </div>}
          {editor.error && !previewOpen && <p className="error-message" role="alert">{editor.error}</p>}
        </section>
        <section ref={sitePanel} className="site-panel" aria-label="Website" data-viewport={viewport}>
          <div className="panel-heading">
            <div className="site-controls">
            <div className="segmented-control" role="group" aria-label="Website view">
              <span className="live-view-label">Live</span>
              <button type="button" id="preview-trigger" aria-haspopup="dialog" aria-controls="preview-modal" aria-expanded={previewOpen}
                onClick={() => setPreviewOpen(true)}>Preview</button>
            </div>
            <div className="segmented-control" role="group" aria-label="Website viewport">
              <button type="button" aria-pressed={viewport === "desktop"} onClick={() => setViewport("desktop")}>Desktop</button>
              <button type="button" aria-pressed={viewport === "mobile"} onClick={() => setViewport("mobile")}>Mobile</button>
            </div>
            </div>
            <span className="live-badge">Live · {snapshot.liveVersion}</span>
          </div>
          <div className="site-tab-panel" id="live-panel">
            <div className="site-stage" data-testid="live-site"><SiteCard content={snapshot.liveContent} /></div>
            <p className="muted panel-note">Only publishing updates this site.</p>
          </div>
          {notice && <p className="success-message" role="status">{notice}</p>}
          <PanelResizeHandle panel={sitePanel} />
        </section>
      </div>
      <PreviewModal open={previewOpen} publishing={publishing} viewport={viewport} onViewportChange={setViewport} onClose={() => setPreviewOpen(false)}>
        <PreviewPanel content={form} preview={editor.preview} pending={hasUnsavedChanges || editor.saving} preparing={editor.preparing}
          renderFailure={editor.scenario === "render-failure"} preparationError={editor.error} publishing={publishing}
          saving={editor.saving} hasUnsavedChanges={hasUnsavedChanges} onSave={() => void editor.save(form)} onClose={() => setPreviewOpen(false)}
          onPublishing={setPublishing} onPublish={editor.publish}
          onPublished={() => { editor.published(); setPreviewOpen(false); setNotice("Your reviewed draft is now live."); }} />
      </PreviewModal>
    </main>
  );
}
