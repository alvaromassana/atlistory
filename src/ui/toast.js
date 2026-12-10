// Short status message above the time bar.
let timer = 0;

export function toast(message, ms = 2600) {
  const box = document.getElementById('toast');
  box.textContent = message;
  box.classList.add('is-on');
  clearTimeout(timer);
  timer = setTimeout(() => box.classList.remove('is-on'), ms);
}
