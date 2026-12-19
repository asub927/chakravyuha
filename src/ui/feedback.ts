import { serializeState, type GameState } from "../game";

const STORAGE_KEY = "chakravyuha-feedback";

export class FeedbackOverlay {
  private readonly host: HTMLElement;
  private modal: HTMLElement | null = null;

  constructor(host: HTMLElement) {
    this.host = host;
  }

  get isOpen(): boolean {
    return this.modal !== null;
  }

  open(state: GameState, extras: Record<string, unknown>): void {
    this.close();
    const payload = {
      capturedAt: new Date().toISOString(),
      ...serializeState(state),
      ...extras,
    };
    const modal = document.createElement("div");
    modal.className = "feedback-modal";
    modal.dataset.testid = "feedback-modal";
    modal.innerHTML = `
      <div class="feedback-card">
        <h2>F2 Feedback</h2>
        <pre data-testid="feedback-json">${JSON.stringify(payload, null, 2)}</pre>
        <textarea data-testid="feedback-note" placeholder="What felt good or rough?"></textarea>
        <div class="row">
          <button data-testid="copy-json" type="button">Copy JSON</button>
          <button data-testid="save-feedback" type="button">Save to localStorage</button>
          <button data-testid="close-feedback" type="button">Close</button>
        </div>
      </div>
    `;
    const note = modal.querySelector("textarea")!;
    const jsonText = (): string =>
      JSON.stringify({ ...payload, note: note.value }, null, 2);
    modal.querySelector("[data-testid=copy-json]")!.addEventListener("click", async () => {
      await navigator.clipboard.writeText(jsonText());
    });
    modal.querySelector("[data-testid=save-feedback]")!.addEventListener("click", () => {
      const existing = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]") as unknown[];
      existing.push(JSON.parse(jsonText()) as unknown);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
    });
    modal.querySelector("[data-testid=close-feedback]")!.addEventListener("click", () => {
      this.close();
    });
    modal.addEventListener("click", (ev) => {
      if (ev.target === modal) this.close();
    });
    this.host.append(modal);
    this.modal = modal;
    note.focus();
  }

  close(): void {
    this.modal?.remove();
    this.modal = null;
  }
}
