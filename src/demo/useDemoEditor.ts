import { useCallback, useRef, useState } from "react";
import { createDemoApi, type Preview, type PublishInput, type SiteContent } from "./mockApi";

export type Scenario = "normal" | "render-failure" | "fail-before" |
  "timeout-after-success" | "draft-conflict" | "live-conflict";

export function useDemoEditor() {
  const [api] = useState(() => createDemoApi());
  const [snapshot, setSnapshot] = useState(() => api.getSnapshot());
  const [preview, setPreview] = useState<Preview | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [scenario, setScenario] = useState<Scenario>("normal");
  const previewRequest = useRef(0);
  const injectedConflict = useRef(false);

  function refreshSnapshot() { setSnapshot(api.getSnapshot()); }
  function report(reason: unknown) {
    const message = reason instanceof Error ? reason.message : "Something went wrong.";
    setError(message);
  }

  async function save(content: SiteContent, slow = false) {
    setSaving(true); setError("");
    previewRequest.current++; setPreview(null); setPreparing(false);
    try {
      const operation = api.saveDraft(content, slow ? 3500 : 350);
      refreshSnapshot();
      await operation;
    } catch (reason) { report(reason); }
    finally { setSaving(false); refreshSnapshot(); }
  }

  const refreshPreview = useCallback(async () => {
    const request = ++previewRequest.current;
    setPreparing(true); setError(""); setPreview(null);
    try {
      const result = await api.preparePreview({ renderFailure: scenario === "render-failure", delayMs: 450 });
      if (request === previewRequest.current) setPreview(result);
    } catch (reason) { if (request === previewRequest.current) report(reason); }
    finally { if (request === previewRequest.current) setPreparing(false); }
  }, [api, scenario]);

  async function publish(input: PublishInput) {
    setError("");
    try {
      if (!injectedConflict.current && scenario === "draft-conflict") {
        api.externalDraftChange(); injectedConflict.current = true;
      }
      if (!injectedConflict.current && scenario === "live-conflict") {
        api.externalLiveChange(); injectedConflict.current = true;
      }
      const mode = scenario === "fail-before" || scenario === "timeout-after-success" ? scenario : "success";
      await api.publish(input, mode);
    }
    finally { refreshSnapshot(); }
  }

  async function discard() {
    setError("");
    try {
      api.discardDraft(); previewRequest.current++; setPreview(null);
    } catch (reason) { report(reason); }
    finally { refreshSnapshot(); }
  }

  function reset() {
    previewRequest.current++; api.reset(); refreshSnapshot(); setPreview(null);
    setPreparing(false); setError(""); setScenario("normal"); injectedConflict.current = false;
  }

  return {
    snapshot, preview, preparing, saving, error, scenario,
    save, refreshPreview, publish, discard, reset,
    published: () => { previewRequest.current++; setPreview(null); setPreparing(false); },
    setScenario: (value: Scenario) => { setScenario(value); injectedConflict.current = false; },
  };
}
