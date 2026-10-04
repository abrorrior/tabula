try {
  const root = document.documentElement;
  const theme = localStorage.getItem('tabula-theme');
  if (theme === 'light' || theme === 'dark') root.dataset.theme = theme;
  const look = JSON.parse(localStorage.getItem('tabula-appearance') ?? 'null');
  if (look && typeof look === 'object') {
    if (['classic', 'panorama'].includes(look.tileStyle)) root.dataset.tileStyle = look.tileStyle;
    if ([1, 2, 3, 4, 5, 6, 7].includes(look.perRow)) root.dataset.perRow = String(look.perRow);
    if (['picture', 'hover', 'below'].includes(look.titles)) root.dataset.titles = look.titles;
    if (['normal', 'wide', 'full'].includes(look.width)) root.dataset.width = look.width;
  }
} catch {}
