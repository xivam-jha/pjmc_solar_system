import { language, word } from '../science/language.js';
import { getMonogramSvg } from '../config/brand.js';

export function brandDialog(title) {
  const dialog = document.createElement('dialog');
  dialog.className = 'brand-dialog';
  dialog.setAttribute('aria-label', title);
  dialog.innerHTML = `<header>${getMonogramSvg(32)}<strong></strong><button type="button" autofocus>×</button></header>`;
  dialog.querySelector('strong').textContent = title;
  const close = dialog.querySelector('button');
  close.ariaLabel = word(language(), 'Close', 'बंद करें', 'बन्द करू');
  close.onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  dialog.onkeydown = event => event.stopPropagation();
  dialog.onkeyup = event => event.stopPropagation();
  document.body.append(dialog);
  return dialog;
}
