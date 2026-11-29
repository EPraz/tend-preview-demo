import { useEffect, useId, useRef, type ReactNode } from "react";

type Props = {
  open: boolean;
  publishing: boolean;
  viewport: "desktop" | "mobile";
  onViewportChange: (viewport: "desktop" | "mobile") => void;
  onClose: () => void;
  children: ReactNode;
};

export function PreviewModal({ open, publishing, viewport, onViewportChange, onClose, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (!open) { if (node.open) node.close(); return; }
    if (!node.open) node.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, [open]);

  return <dialog ref={dialog} id="preview-modal" className="preview-dialog" data-viewport={viewport}
    aria-labelledby={headingId} aria-describedby={descriptionId} onClose={onClose}
    onCancel={event => { event.preventDefault(); if (!publishing) onClose(); }}>
    <header className="preview-dialog-header">
      <div>
        <h2 id={headingId}>Preview changes</h2>
        <p id={descriptionId} className="muted">Review your draft. Your live site only changes when you publish.</p>
      </div>
      <button type="button" autoFocus disabled={publishing} onClick={onClose}>Close</button>
    </header>
    <div className="preview-dialog-controls">
      <div className="segmented-control" role="group" aria-label="Preview viewport">
        <button type="button" aria-pressed={viewport === "desktop"} onClick={() => onViewportChange("desktop")}>Desktop</button>
        <button type="button" aria-pressed={viewport === "mobile"} onClick={() => onViewportChange("mobile")}>Mobile</button>
      </div>
      <span className="badge">Unpublished preview</span>
    </div>
    <div className="preview-dialog-body">{children}</div>
  </dialog>;
}
