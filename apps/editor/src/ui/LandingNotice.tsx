/** The notice that the landing step removed pages on the merchant's behalf, with Undo (R52, model/leftovers.ts). */
export function LandingNotice({ text, onUndo, onClose }: { text: string; onUndo(): void; onClose(): void }) {
  return (
    <div className="banner info" role="status" data-testid="landing-notice">
      <span>{text}</span>
      <button type="button" className="btn" data-testid="landing-undo" onClick={() => { onUndo(); onClose(); }}>Undo</button>
      <button type="button" className="btn ghost" aria-label="Dismiss" data-testid="landing-dismiss" onClick={onClose}>×</button>
    </div>
  );
}
