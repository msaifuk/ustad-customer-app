// How each trade looks on the home screen: icon (MaterialCommunityIcons), colours and a
// one-line tagline. Order = order of the banners and tiles. Unknown trades get DEFAULT.
export const CATEGORY_ORDER = [
  'Electrician', 'Plumber', 'AC Technician', 'Painter', 'Carpenter', 'Mechanic', 'Welder', 'General Labor',
];

const META = {
  'Electrician':   { icon: 'flash',            bg: '#FFF1C2', accent: '#C98A00', tagline: 'Wiring, fan, switch aur UPS' },
  'Plumber':       { icon: 'pipe-wrench',      bg: '#D9ECFF', accent: '#1F6FD1', tagline: 'Nalkay, pipe, tanki aur leakage' },
  'AC Technician': { icon: 'air-conditioner',  bg: '#D6F5F2', accent: '#0E8F86', tagline: 'AC service, gas aur fitting' },
  'Painter':       { icon: 'format-paint',     bg: '#FFE1EC', accent: '#D13F74', tagline: 'Ghar aur deewaron ka rang' },
  'Carpenter':     { icon: 'hand-saw',         bg: '#F4E6D6', accent: '#94582B', tagline: 'Darwazay, furniture aur taalay' },
  'Mechanic':      { icon: 'car-wrench',       bg: '#E5E7F0', accent: '#4A5068', tagline: 'Gaari aur bike ki marammat' },
  'Welder':        { icon: 'fire',             bg: '#FFE4D6', accent: '#D9561C', tagline: 'Gate, grill aur welding ka kaam' },
  'General Labor': { icon: 'account-hard-hat', bg: '#E5F5DA', accent: '#468A1B', tagline: 'Shifting, safai aur madad' },
};
const DEFAULT = { icon: 'tools', bg: '#ECEBFF', accent: '#6353F7', tagline: 'Ghar ke har kaam ke liye' };

export const categoryMeta = (name) => META[name] || DEFAULT;

// Groups services by category in display order: [{ name, services, from }]
export function groupServices(services) {
  const by = {};
  for (const s of services) (by[s.category] = by[s.category] || []).push(s);
  const names = Object.keys(by).sort((a, b) => {
    const ia = CATEGORY_ORDER.indexOf(a), ib = CATEGORY_ORDER.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
  });
  return names.map((name) => ({
    name,
    services: by[name],
    from: Math.min(...by[name].map((s) => Number(s.fixed_price) || 0)),
  }));
}
