// Small helpers shared by the page modules.
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
export const fmt = n => new Intl.NumberFormat('en').format(n);
export const clip = (text, n) => text.length > n ? text.slice(0, n).replace(/\s\S*$/, '') + '…' : text;
export const RESEARCH = 'Research literature', WATCHED = 'Watch records';
export const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Pages live in the address after "#": #/archive?basin=mekong, #/archive?q=padma&sort=oldest.
export function href(path, params = {}) {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null)).toString();
  return `#${path}${qs ? '?' + qs : ''}`;
}
export function route() {
  const [path, qs = ''] = location.hash.replace(/^#/, '').split('?');
  const parts = path.split('/').filter(Boolean);
  return {page: parts[0] || '', anchor: parts[1] || '', params: Object.fromEntries(new URLSearchParams(qs))};
}
