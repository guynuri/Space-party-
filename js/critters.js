// Original space critters, drawn as inline SVG. viewBox 0 0 100 100.

export const COLORS = ['#7c5cff', '#ff5fa2', '#2ec5ff', '#3ddc84', '#ffb020', '#ff6b4a',
  '#b06bff', '#00d1b2', '#ff8fd8', '#9ad14b', '#5b8cff', '#f2c94c'];

const shade = (hex, amt) => {
  const n = parseInt(hex.slice(1), 16);
  const c = s => Math.max(0, Math.min(255, ((n >> s) & 255) + amt));
  return `rgb(${c(16)},${c(8)},${c(0)})`;
};

const eye = (x, y, r = 7) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/><circle cx="${x + r * .2}" cy="${y + r * .15}" r="${r * .55}" fill="#1b1340"/><circle cx="${x + r * .45}" cy="${y - r * .3}" r="${r * .2}" fill="#fff"/>`;
const smile = (x, y, w = 10) => `<path d="M${x - w / 2} ${y} q${w / 2} ${w * .6} ${w} 0" stroke="#1b1340" stroke-width="3" fill="none" stroke-linecap="round"/>`;
const cheeks = (x1, x2, y) => `<ellipse cx="${x1}" cy="${y}" rx="4.5" ry="3" fill="#ff7eb6" opacity=".7"/><ellipse cx="${x2}" cy="${y}" rx="4.5" ry="3" fill="#ff7eb6" opacity=".7"/>`;

export const CRITTERS = [
  { id: 'blip', name: 'Blip', draw: c => `
    <line x1="50" y1="22" x2="50" y2="8" stroke="${shade(c, -40)}" stroke-width="3"/><circle cx="50" cy="8" r="5" fill="#ffe66d"/>
    <ellipse cx="50" cy="58" rx="34" ry="32" fill="${c}"/><ellipse cx="40" cy="42" rx="10" ry="6" fill="#fff" opacity=".25"/>
    ${eye(50, 52, 12)}${smile(50, 72, 12)}${cheeks(32, 68, 68)}` },
  { id: 'zorb', name: 'Zorb', draw: c => `
    <path d="M34 34 L28 14 M50 30 L50 10 M66 34 L72 14" stroke="${shade(c, -40)}" stroke-width="3"/>
    ${eye(28, 14, 6)}${eye(50, 10, 6)}${eye(72, 14, 6)}
    <path d="M22 60 Q22 30 50 30 Q78 30 78 60 Q78 92 50 92 Q22 92 22 60Z" fill="${c}"/>
    ${smile(50, 62, 16)}${cheeks(34, 66, 60)}` },
  { id: 'pip', name: 'Pip', draw: c => `
    <rect x="28" y="62" width="44" height="32" rx="14" fill="${c}"/><rect x="42" y="70" width="16" height="10" rx="3" fill="${shade(c, 50)}"/>
    <circle cx="50" cy="42" r="30" fill="#e9f4ff" stroke="${shade(c, -30)}" stroke-width="4"/>
    <circle cx="50" cy="46" r="20" fill="#ffd9b8"/>${eye(43, 44, 5)}${eye(57, 44, 5)}${smile(50, 54, 7)}
    <path d="M30 30 Q36 18 50 16" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" opacity=".8"/>` },
  { id: 'saturna', name: 'Saturna', draw: c => `
    <ellipse cx="50" cy="56" rx="46" ry="12" fill="none" stroke="${shade(c, 60)}" stroke-width="6" transform="rotate(-12 50 56)"/>
    <circle cx="50" cy="52" r="28" fill="${c}"/><path d="M24 46 Q50 40 76 46" stroke="${shade(c, -25)}" stroke-width="4" fill="none"/>
    <path d="M6 64 Q50 80 94 46" stroke="${shade(c, 60)}" stroke-width="6" fill="none" transform="rotate(-2 50 56)"/>
    ${eye(41, 52, 6)}${eye(59, 52, 6)}${smile(50, 63, 9)}${cheeks(33, 67, 61)}` },
  { id: 'luna', name: 'Luna', draw: c => `
    <circle cx="50" cy="58" r="32" fill="${c}"/>
    <circle cx="34" cy="72" r="5" fill="${shade(c, -25)}"/><circle cx="70" cy="68" r="4" fill="${shade(c, -25)}"/><circle cx="66" cy="44" r="3" fill="${shade(c, -25)}"/>
    <path d="M22 44 Q40 4 84 30 Q60 30 22 44Z" fill="#5b8cff"/><circle cx="86" cy="30" r="6" fill="#fff"/>
    <path d="M36 58 q5 4 10 0 M54 58 q5 4 10 0" stroke="#1b1340" stroke-width="3" fill="none" stroke-linecap="round"/>
    ${smile(50, 70, 8)}${cheeks(36, 64, 66)}` },
  { id: 'bolt', name: 'Bolt', draw: c => `
    <line x1="50" y1="20" x2="50" y2="6" stroke="#9aa3c7" stroke-width="3"/><circle cx="50" cy="6" r="5" fill="#ff5f5f"/>
    <rect x="18" y="20" width="64" height="54" rx="14" fill="${c}"/><rect x="26" y="30" width="48" height="30" rx="8" fill="#1b1340"/>
    <circle cx="40" cy="45" r="6" fill="#6ff7ff"/><circle cx="60" cy="45" r="6" fill="#6ff7ff"/>
    <rect x="34" y="78" width="32" height="16" rx="6" fill="${shade(c, -30)}"/><rect x="10" y="38" width="8" height="18" rx="4" fill="${shade(c, -30)}"/><rect x="82" y="38" width="8" height="18" rx="4" fill="${shade(c, -30)}"/>
    <path d="M44 66 h12" stroke="#fff" stroke-width="3" stroke-linecap="round"/>` },
  { id: 'ufoo', name: 'Ufoo', draw: c => `
    <path d="M30 46 Q30 18 50 18 Q70 18 70 46Z" fill="#bff3ff" opacity=".9"/>
    <circle cx="50" cy="36" r="11" fill="#9ae66e"/>${eye(46, 34, 4)}${eye(55, 34, 4)}
    <ellipse cx="50" cy="56" rx="44" ry="14" fill="${c}"/><ellipse cx="50" cy="52" rx="30" ry="6" fill="${shade(c, 45)}"/>
    <circle cx="24" cy="60" r="3.5" fill="#ffe66d"/><circle cx="50" cy="64" r="3.5" fill="#ffe66d"/><circle cx="76" cy="60" r="3.5" fill="#ffe66d"/>
    <path d="M36 72 L30 92 M64 72 L70 92" stroke="${shade(c, -30)}" stroke-width="4" stroke-linecap="round"/>` },
  { id: 'squiddo', name: 'Squiddo', draw: c => `
    ${[20, 33, 46, 59, 72].map((x, i) => `<path d="M${x + 4} 66 q${i % 2 ? 6 : -6} 14 0 26" stroke="${shade(c, -20)}" stroke-width="7" fill="none" stroke-linecap="round"/>`).join('')}
    <path d="M18 64 Q14 14 50 12 Q86 14 82 64Z" fill="${c}"/>
    ${eye(38, 44, 9)}${eye(62, 44, 9)}${smile(50, 58, 10)}<circle cx="34" cy="22" r="4" fill="#fff" opacity=".35"/>` },
  { id: 'kometa', name: 'Kometa', draw: c => `
    <path d="M60 40 L96 8 L84 30 L98 26 L72 56Z" fill="${shade(c, 60)}" opacity=".7"/>
    <circle cx="44" cy="60" r="30" fill="${c}"/>
    ${eye(36, 56, 7)}${eye(54, 56, 7)}${smile(45, 70, 10)}${cheeks(28, 62, 66)}` },
  { id: 'rocky', name: 'Rocky', draw: c => `
    <path d="M20 40 Q24 14 52 16 Q82 14 86 44 Q92 72 66 86 Q40 96 22 78 Q8 62 20 40Z" fill="${c}"/>
    <circle cx="30" cy="34" r="6" fill="${shade(c, -35)}"/><circle cx="72" cy="72" r="7" fill="${shade(c, -35)}"/><circle cx="74" cy="32" r="4" fill="${shade(c, -35)}"/>
    ${eye(42, 50, 7)}${eye(62, 50, 7)}${smile(52, 64, 10)}` },
  { id: 'jello', name: 'Jello', draw: c => `
    ${[26, 38, 50, 62, 74].map((x, i) => `<path d="M${x} 58 q${i % 2 ? 5 : -5} 16 0 34" stroke="${shade(c, 40)}" stroke-width="4" fill="none" stroke-linecap="round" opacity=".8"/>`).join('')}
    <path d="M14 58 Q14 14 50 14 Q86 14 86 58 Q74 66 62 58 Q50 66 38 58 Q26 66 14 58Z" fill="${c}" opacity=".92"/>
    ${eye(40, 40, 7)}${eye(60, 40, 7)}${smile(50, 50, 8)}` },
  { id: 'zoom', name: 'Zoom', draw: c => `
    <path d="M38 76 L26 92 L42 86Z M62 76 L74 92 L58 86Z" fill="${shade(c, -30)}"/>
    <path d="M50 92 l-6 -8 h12z" fill="#ffb020"/>
    <path d="M50 6 Q74 26 70 80 H30 Q26 26 50 6Z" fill="${c}"/>
    <circle cx="50" cy="44" r="15" fill="#e9f4ff" stroke="${shade(c, -30)}" stroke-width="4"/>
    ${eye(45, 43, 4)}${eye(55, 43, 4)}${smile(50, 50, 6)}` },
];

export function critterSVG(id, color, cls = '') {
  const c = CRITTERS.find(x => x.id === id) || CRITTERS[0];
  return `<svg class="critter ${cls}" viewBox="0 0 100 100" aria-hidden="true">${c.draw(color)}</svg>`;
}
