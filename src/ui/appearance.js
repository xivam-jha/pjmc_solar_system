import { notifyDashboardTheme } from '../explorer/StudentAuth.js';

export function appearanceSelect() {
  const modes = ['system', 'light', 'dark'];
  const select = document.createElement('select');
  select.className = 'hud-btn appearance-select';
  select.setAttribute('aria-label', 'App appearance');
  for (const value of modes) {
    select.add(new Option({ system: 'System default', light: 'Light', dark: 'Dark' }[value], value));
  }
  const system = matchMedia('(prefers-color-scheme: dark)');
  const apply = () => {
    const dark = select.value === 'system' ? system.matches : select.value === 'dark';
    document.documentElement.dataset.appearance = dark ? 'dark' : 'light';
    notifyDashboardTheme(dark ? 'dark' : 'light');
  };
  try {
    const saved = localStorage.getItem('pjmcExplorerAppearance');
    if (modes.includes(saved)) select.value = saved;
  } catch { /* System appearance also works without storage. */ }
  select.onchange = () => {
    try { localStorage.setItem('pjmcExplorerAppearance', select.value); } catch { /* Session only. */ }
    apply();
  };
  system.addEventListener('change', apply);
  apply();
  return select;
}
