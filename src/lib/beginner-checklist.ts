const checklist = document.querySelector<HTMLElement>('[data-beginner-checklist]');
const mobileContents = document.querySelector<HTMLDetailsElement>('[data-beginner-jump]');

if (mobileContents) {
  mobileContents.addEventListener('click', event => {
    if (event.target instanceof Element && event.target.closest('a')) mobileContents.open = false;
  });
}

if (checklist) {
  const steps = [...checklist.querySelectorAll<HTMLInputElement>('[data-beginner-step]')];
  const count = checklist.querySelector<HTMLOutputElement>('[data-beginner-count]')!;
  const progress = checklist.querySelector<HTMLProgressElement>('[data-beginner-progress]')!;
  const resume = checklist.querySelector<HTMLAnchorElement>('[data-beginner-continue]')!;
  const resumeLabel = resume.querySelector<HTMLElement>('[data-beginner-continue-label]')!;
  const reset = checklist.querySelector<HTMLButtonElement>('[data-beginner-reset]')!;
  const storageNote = checklist.querySelector<HTMLElement>('[data-beginner-storage]')!;
  const storageKey = 'robrun:beginner-checklist';
  let storageAvailable = true;

  function render() {
    const completed = steps.filter(step => step.checked).length;
    const next = steps.find(step => !step.checked);
    count.value = `${completed} of ${steps.length} complete`;
    progress.value = completed;
    reset.disabled = completed === 0;
    for (const step of steps) {
      const label = step.closest('label')!;
      const isNext = step === next;
      label.classList.toggle('is-next', isNext);
      label.querySelector<HTMLElement>('.beginner-next-label')!.hidden = !isNext;
      if (isNext) label.setAttribute('aria-current', 'step');
      else label.removeAttribute('aria-current');
    }
    resume.href = next ? `#${next.value}` : '#read-next';
    resumeLabel.textContent = next ? `Continue: ${next.dataset.title}` : 'Explore what to do next';
    storageNote.hidden = false;
    storageNote.textContent = storageAvailable
      ? 'Saved in this browser'
      : 'This browser can’t save progress. Your checks last until you leave this page.';
  }

  function restore() {
    let saved: unknown;
    try {
      const raw = localStorage.getItem(storageKey);
      saved = raw ? JSON.parse(raw) : [];
      storageAvailable = true;
    } catch (error) {
      if (error instanceof SyntaxError) saved = [];
      else {
        storageAvailable = false;
        render();
        return;
      }
    }
    const checked = new Set(Array.isArray(saved) ? saved : []);
    for (const step of steps) step.checked = checked.has(step.value);
    render();
  }

  function save() {
    try {
      const completed = steps.filter(step => step.checked).map(step => step.value);
      if (completed.length) localStorage.setItem(storageKey, JSON.stringify(completed));
      else localStorage.removeItem(storageKey);
      storageAvailable = true;
    } catch {
      storageAvailable = false;
    }
    render();
  }

  for (const step of steps) {
    step.disabled = false;
    step.addEventListener('change', save);
  }
  reset.addEventListener('click', () => {
    for (const step of steps) step.checked = false;
    save();
    steps[0].focus();
  });
  window.addEventListener('storage', event => {
    if (event.key === storageKey || event.key === null) restore();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) restore();
  });
  restore();
}
