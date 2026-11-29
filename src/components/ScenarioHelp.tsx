import { useId, useState } from "react";
import type { Scenario } from "../demo/useDemoEditor";

const explanations: Record<Scenario, { label: string; description: string }> = {
  normal: {
    label: "Normal publication",
    description: "Everything works normally. Save a draft, review it in Preview, then publish it to update Live.",
  },
  "render-failure": {
    label: "Preview fails to render",
    description: "Simulates a preview that cannot finish loading. Publishing stays disabled. Choose Normal publication to recover.",
  },
  "fail-before": {
    label: "Publication fails before committing",
    description: "Publishing returns an error before anything goes live. Your draft is kept. Choose Normal publication and try publishing again.",
  },
  "timeout-after-success": {
    label: "Timeout after publication commits",
    description: "The site goes live, but its confirmation is lost. Publish the same revision again to confirm the result without publishing twice.",
  },
  "draft-conflict": {
    label: "Another tab changes the draft",
    description: "A simulated collaborator edits your draft before you publish. The old revision is blocked and the updated draft appears in Preview. Review it before publishing again.",
  },
  "live-conflict": {
    label: "Another tab changes the live site",
    description: "A simulated collaborator updates Live before you publish. Publishing is blocked to protect that update. Discard your draft, then save and review a new one.",
  },
};

export function ScenarioHelp({ scenario }: { scenario: Scenario }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const explanation = explanations[scenario];

  return <div className="scenario-help" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); setOpen(false); } }}>
    <button className="help-button" type="button" aria-label="About demo scenarios" aria-describedby={open ? id : undefined}
      onFocus={() => setOpen(true)} onClick={() => setOpen(true)}>?</button>
    {open && <div className="scenario-tooltip" id={id} role="tooltip">
      <div className="scenario-tooltip-content">
        <strong>{explanation.label}</strong>
        <p>{explanation.description}</p>
        <p className="tooltip-note">These options simulate edge cases in this demo. Select one to test the preview or publication flow.</p>
        <p className="tooltip-note">Simulate a slow save adds a delay so you can test saving and discarding a pending draft.</p>
      </div>
    </div>}
  </div>;
}
