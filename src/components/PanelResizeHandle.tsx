import { useEffect, useRef, useState, type RefObject } from "react";

export function PanelResizeHandle({ panel }: { panel: RefObject<HTMLElement | null> }) {
  const drag = useRef<{ y: number; height: number } | null>(null);
  const [height, setHeight] = useState(0);
  const [minHeight, setMinHeight] = useState(448);
  const minimum = () => Number.parseFloat(getComputedStyle(panel.current!).minHeight);
  function resize(next: number) {
    if (panel.current) panel.current.style.height = Math.max(minimum(), next) + "px";
  }
  useEffect(() => {
    if (!panel.current) return;
    const observer = new ResizeObserver(([entry]) => {
      setHeight(Math.round(entry.target.getBoundingClientRect().height));
      setMinHeight(minimum());
    });
    observer.observe(panel.current);
    return () => observer.disconnect();
  }, [panel]);

  return <div className="panel-resize-handle" role="separator" aria-label="Website panel height" aria-orientation="horizontal"
    aria-valuemin={minHeight} aria-valuemax={Math.max(height, window.innerHeight * 3)}
    aria-valuenow={Math.max(minHeight, height)} aria-valuetext={height + " pixels"} tabIndex={0}
    title="Drag to resize. Use arrow keys to adjust height; Home to fit the window."
    onPointerDown={event => {
      if (!panel.current || event.button !== 0) return;
      event.preventDefault(); event.currentTarget.focus();
      drag.current = { y: event.clientY, height: panel.current.getBoundingClientRect().height };
      event.currentTarget.setPointerCapture(event.pointerId);
    }}
    onPointerMove={event => { if (drag.current) resize(drag.current.height + event.clientY - drag.current.y); }}
    onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
    onDoubleClick={() => { if (panel.current) panel.current.style.height = ""; }}
    onKeyDown={event => {
      if (!panel.current) return;
      if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        event.preventDefault(); resize(height + (event.key === "ArrowUp" ? -32 : 32));
      } else if (event.key === "Home") { event.preventDefault(); panel.current.style.height = ""; }
    }}><span /></div>;
}
