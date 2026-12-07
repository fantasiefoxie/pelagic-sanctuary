const params = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
const raw = params.get('debug') ?? '';
export const debugFlags = new Set(raw.split(',').filter(Boolean));
