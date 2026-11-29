import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SiteContent } from "../demo/mockApi";
import { renderSiteHtml } from "../demo/siteHtml";

type Props = {
  content: SiteContent;
  published?: boolean;
  revisionId?: string;
  readyToken?: string;
  renderFailure?: boolean;
  onReady?: (token: string) => void;
  onError?: () => void;
};

export function SiteFrame({ content, published = false, revisionId = "live", readyToken = "", renderFailure = false, onReady, onError }: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  // Keep the document and browsing context for the entire mount. Edits only
  // patch text and color, preserving scroll, focus, and the rendered page.
  const [session] = useState(() => {
    const updateToken = crypto.randomUUID();
    return { updateToken, html: renderSiteHtml(content, { published, updateToken }) };
  });
  const update = useMemo(() => ({
    type: "tend:site-update", updateToken: session.updateToken, updateId: crypto.randomUUID(),
    content, revisionId, readyToken, renderFailure,
  }), [session, content.headline, content.description, content.accent, revisionId, readyToken, renderFailure]);
  const latest = useRef(update);
  const readyCallback = useRef(onReady);
  latest.current = update;
  readyCallback.current = onReady;
  const sendUpdate = useCallback(() => {
    frame.current?.contentWindow?.postMessage(latest.current, "*");
  }, []);

  useEffect(() => {
    function receive(event: MessageEvent) {
      const data = event.data;
      // An opaque sandbox origin alone is not enough: validate the exact
      // iframe, session, and latest update before acknowledging readiness.
      if (event.source !== frame.current?.contentWindow || !data || data.updateToken !== session.updateToken) return;
      if (data.type === "tend:site-mounted") { sendUpdate(); return; }
      const current = latest.current;
      if (data.type === "tend:preview-ready" && data.updateId === current.updateId &&
          data.token === current.readyToken && data.revisionId === current.revisionId) {
        readyCallback.current?.(data.token);
      }
    }
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [session, sendUpdate]);

  useEffect(() => { sendUpdate(); }, [update, sendUpdate]);

  return <iframe ref={frame} className="published-site" title={published ? "Published website content" : "Website preview"}
    srcDoc={session.html} sandbox="allow-scripts" referrerPolicy="no-referrer" onLoad={sendUpdate} onError={onError} />;
}
