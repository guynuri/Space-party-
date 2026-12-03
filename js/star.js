// The little star in the middle that swells up as the turn timer runs out.
export function starSVG() {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 22 : 46;
    const a = -Math.PI / 2 + i * Math.PI / 5;
    pts.push(`${(50 + r * Math.cos(a)).toFixed(1)},${(52 + r * Math.sin(a)).toFixed(1)}`);
  }
  return `<svg viewBox="0 0 100 100" class="star-svg" aria-hidden="true">
    <defs>
      <radialGradient id="sg" cx="45%" cy="40%" r="65%">
        <stop offset="0" stop-color="var(--star-a)"/><stop offset="1" stop-color="var(--star-b)"/>
      </radialGradient>
    </defs>
    <polygon points="${pts.join(' ')}" fill="url(#sg)" stroke="var(--star-edge)" stroke-width="3" stroke-linejoin="round"/>
    <g class="face">
      <g class="eyes">
        <ellipse cx="41" cy="50" rx="4.5" ry="6" fill="#2a1240"/><ellipse cx="59" cy="50" rx="4.5" ry="6" fill="#2a1240"/>
        <circle cx="42.5" cy="47.5" r="1.7" fill="#fff"/><circle cx="60.5" cy="47.5" r="1.7" fill="#fff"/>
      </g>
      <ellipse cx="35" cy="58" rx="4" ry="2.5" fill="#ff6fa8" opacity=".75"/><ellipse cx="65" cy="58" rx="4" ry="2.5" fill="#ff6fa8" opacity=".75"/>
      <path class="mouth" d="M45 59 q5 5 10 0" stroke="#2a1240" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    </g>
  </svg>`;
}
