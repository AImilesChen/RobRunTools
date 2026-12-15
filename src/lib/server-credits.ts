// Never build an external link from a saved timer or an API-supplied URL.
export const trackerUrl = 'https://robruntracker.com/';
export const statusUrl = 'https://robrunstatus.com/';
export const creditNotes = '/sources/#server-data';

export function appendCredit(target: HTMLElement, source?: string) {
  const tracker = source === 'tracker';
  if (!tracker && source !== 'status' && source !== 'Steam via ROB RUN Status') return;
  const link = document.createElement('a');
  link.href = tracker ? trackerUrl : statusUrl;
  link.textContent = tracker ? 'robruntracker.com ↗' : 'ROB RUN Status ↗';
  link.rel = 'nofollow noopener noreferrer';
  link.target = '_blank';
  target.append(' · ', link);
  if (!tracker) {
    const notes = document.createElement('a');
    notes.href = creditNotes;
    notes.textContent = 'CC BY 4.0';
    target.append(' · ', notes);
  }
}
