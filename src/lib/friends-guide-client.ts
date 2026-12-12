import { stateId } from './server-timer.mjs';

const page = document.querySelector<HTMLElement>('.friends')!;
const form = page.querySelector<HTMLFormElement>('#fr-check')!;
const result = page.querySelector<HTMLElement>('#fr-result')!;
form.hidden = false;
form.addEventListener('input', () => result.replaceChildren());
form.addEventListener('submit', event => {
  event.preventDefault();
  const ids = [...form.querySelectorAll('input')].map(field => {
    const value = field.value.trim().replace(/^state\s+/i,'');
    // A bare player or server number must never be given an assumed region.
    return /^(?:EU|US)(?:-0\s*|[ -])\d{1,6}$/i.test(value) ? stateId(value) : null;
  });
  result.dataset.match = 'false';
  if (!ids[0] || !ids[1]) {
    result.textContent = 'Check '+(!ids[0] ? 'your State' : 'your friend’s State')+'. Use the complete EU or US label, such as EU-0 6288. For other formats, compare the codes in game.';
    return;
  }
  const same = ids[0] === ids[1];
  result.dataset.match = String(same);
  result.textContent = same ? 'Same State. Stay where you are. ' : 'Different States. Check the transfer risks before moving. ';
  const link = document.createElement('a');
  link.href = same ? '#invite' : '#change';
  link.textContent = same ? 'Invite a friend →' : 'Review options →';
  result.append(link);
});

const options = page.querySelector<HTMLElement>('.fr-options')!;
const buttons = [...options.querySelectorAll('button')];
const panels = [...page.querySelectorAll<HTMLElement>('.fr-results section')];
function selectIssue(index: number) {
  buttons.forEach((button,i) => button.setAttribute('aria-pressed', String(i === index)));
  panels.forEach((panel,i) => panel.hidden = i !== index);
}
buttons.forEach((button,i) => button.addEventListener('click', () => {
  selectIssue(i);
  const box = panels[i].getBoundingClientRect();
  if (box.bottom > window.innerHeight - 40) panels[i].scrollIntoView({block:'nearest'});
}));
options.hidden = false;
selectIssue(0);

const viewer = page.querySelector('dialog')!;
const frame = viewer.querySelector('div')!;
viewer.addEventListener('click', e => { if (e.target === viewer) viewer.close(); });
viewer.addEventListener('close', () => frame.replaceChildren());
page.querySelectorAll<HTMLAnchorElement>('.fr-zoom').forEach(link => {
  link.addEventListener('click', e => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || typeof viewer.showModal !== 'function') return;
    e.preventDefault();
    const image = new Image();
    image.alt = link.querySelector('img')!.alt;
    image.src = link.href;
    const example = link.querySelector('.fr-example');
    const wrapper = document.createElement('figure');
    wrapper.append(image);
    if (example) wrapper.append(example.cloneNode(true));
    frame.replaceChildren(wrapper);
    viewer.querySelector('p')!.textContent = link.parentElement!.querySelector('figcaption')!.firstChild!.textContent;
    viewer.showModal();
    const focusImage = () => {
      if (viewer.open && frame.contains(image)) {
        frame.scrollTo({left: link.closest('#steam') ? frame.scrollWidth : 0, top: 0, behavior: 'instant'});
      }
    };
    if (image.complete) focusImage();
    else image.addEventListener('load', focusImage, {once:true});
  });
});
