// Draws an entity in the Entity Library scene by what it is (person, mammal, reptile, frog, bird, insect),
// in its own colour and size. Rendering only: it never changes behaviour.
const SIZE = { tiny: .45, small: .72, medium: 1, large: 1.2 };
const shade = (hex, k) => { const n = parseInt(String(hex || '#a8c879').slice(1), 16); const f = c => Math.max(0, Math.min(255, Math.round(c * k))); return `rgb(${f(n >> 16 & 255)},${f(n >> 8 & 255)},${f(n & 255)})`; };

export function shapeOf(p) {
  const k = p && p.kind;
  if (!k) return p && p.template === 'smoke' ? 'smoke' : 'lizard';
  if (k.category === 'person') return 'person';
  if (k.category === 'bird') return 'bird';
  if (k.category === 'insect') return k.type === 'flyer' ? 'flyer' : 'crawler';
  if (k.category === 'animal') return k.type === 'mammal' ? 'mammal' : k.type === 'amphibian' ? 'frog' : k.variant === 'tortoise' ? 'tortoise' : 'lizard';
  return 'lizard';
}

export function drawEntityBody(ctx, x, y, facing, p, phase = 0, moving = true) {
  const shape = shapeOf(p), col = (p && (p.appearance?.colour || p.color)) || '#a8c879', s = p && p.kind ? (SIZE[p.appearance?.size] || .8) : 1;
  const feat = new Set(p?.appearance?.features || []), dark = shade(col, .55), light = shade(col, 1.25), step = moving ? Math.sin(phase * .35) : 0, variant = p?.kind?.variant;
  ctx.save(); ctx.translate(x, y); ctx.scale(facing * s, s); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (feat.has('glowing')) { const g = ctx.createRadialGradient(0, -10, 2, 0, -10, 60); g.addColorStop(0, 'rgba(240,255,150,.55)'); g.addColorStop(1, 'rgba(240,255,150,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -10, 60, 0, 6.3); ctx.fill(); }
  ctx.fillStyle = col; ctx.strokeStyle = col;
  if (shape === 'person') {   // upright figure, feet on the ground line (y + 18)
    ctx.strokeStyle = dark; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(-8 * step, 18); ctx.moveTo(0, -22); ctx.lineTo(8 * step, 18); ctx.stroke();
    ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-12, -68, 24, 50, 9) : ctx.rect(-12, -68, 24, 50); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-9, -60); ctx.lineTo(-14 - 6 * step, -30); ctx.moveTo(9, -60); ctx.lineTo(14 + 6 * step, -30); ctx.stroke();
    ctx.fillStyle = light; ctx.beginPath(); ctx.arc(0, -82, 13, 0, 6.3); ctx.fill(); ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(5, -84, 2, 0, 6.3); ctx.fill();
  } else if (shape === 'mammal') {
    const tailLong = variant === 'mouse', bushy = variant === 'squirrel' || variant === 'fox';
    ctx.strokeStyle = col; ctx.lineWidth = bushy ? 14 : tailLong ? 3 : 7;
    ctx.beginPath(); ctx.moveTo(-34, -4); variant === 'squirrel' ? ctx.quadraticCurveTo(-70, -10, -52, -48) : ctx.quadraticCurveTo(-62, -8, -76, tailLong ? 6 : -20); ctx.stroke();
    ctx.strokeStyle = dark; ctx.lineWidth = 6; for (const lx of [-22, -12, 18, 28]) { ctx.beginPath(); ctx.moveTo(lx, 6); ctx.lineTo(lx + (lx % 2 ? 4 : -4) * step, 20); ctx.stroke(); }
    ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(0, -2, 38, 17, 0, 0, 6.3); ctx.fill();
    ctx.beginPath(); ctx.ellipse(40, -16, 15, 12, 0, 0, 6.3); ctx.fill();
    if (variant === 'dog') { ctx.fillStyle = dark; ctx.beginPath(); ctx.ellipse(32, -16, 6, 11, .3, 0, 6.3); ctx.fill(); ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(52, -12, 9, 6, 0, 0, 6.3); ctx.fill(); }
    else if (variant === 'mouse') { ctx.fillStyle = light; for (const ex of [32, 42]) { ctx.beginPath(); ctx.arc(ex, -28, 7, 0, 6.3); ctx.fill(); } }
    else { ctx.fillStyle = col; for (const ex of [32, 46]) { ctx.beginPath(); ctx.moveTo(ex - 6, -24); ctx.lineTo(ex, -38); ctx.lineTo(ex + 6, -24); ctx.fill(); } if (variant === 'fox') { ctx.beginPath(); ctx.moveTo(50, -20); ctx.lineTo(64, -12); ctx.lineTo(50, -8); ctx.fill(); } }
    ctx.fillStyle = '#101614'; ctx.beginPath(); ctx.arc(46, -19, 2.6, 0, 6.3); ctx.fill();
  } else if (shape === 'frog') {
    ctx.strokeStyle = dark; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-18, 6); ctx.lineTo(-30, 18); ctx.lineTo(-12, 18); ctx.moveTo(18, 6); ctx.lineTo(28, 18); ctx.stroke();
    ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(0, 0, 28, 18, 0, 0, 6.3); ctx.fill(); for (const ex of [8, 22]) { ctx.beginPath(); ctx.arc(ex, -16, 7, 0, 6.3); ctx.fill(); ctx.fillStyle = '#101614'; ctx.beginPath(); ctx.arc(ex + 1, -17, 2.5, 0, 6.3); ctx.fill(); ctx.fillStyle = col; }
  } else if (shape === 'tortoise') {
    ctx.fillStyle = dark; for (const lx of [-20, 20]) { ctx.beginPath(); ctx.ellipse(lx, 12, 7, 5, 0, 0, 6.3); ctx.fill(); }
    ctx.beginPath(); ctx.ellipse(40, -2, 11, 8, 0, 0, 6.3); ctx.fill(); ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(0, -4, 36, 22, 0, Math.PI, 0); ctx.fill(); ctx.strokeStyle = dark; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-18, -4); ctx.lineTo(-10, -20); ctx.lineTo(10, -20); ctx.lineTo(18, -4); ctx.stroke();
  } else if (shape === 'bird') {
    const flap = moving ? Math.sin(phase * .9) : .2;
    ctx.strokeStyle = '#c9a24a'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-4, 10); ctx.lineTo(-6, 20); ctx.moveTo(4, 10); ctx.lineTo(6, 20); ctx.stroke();
    ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(0, -2, 20, 13, -.15, 0, 6.3); ctx.fill(); ctx.beginPath(); ctx.moveTo(-18, -2); ctx.lineTo(-34, -8); ctx.lineTo(-32, 4); ctx.fill();
    ctx.beginPath(); ctx.arc(18, -14, 9, 0, 6.3); ctx.fill(); ctx.fillStyle = '#d8a83a'; ctx.beginPath(); ctx.moveTo(26, -15); ctx.lineTo(35, -12); ctx.lineTo(26, -10); ctx.fill();
    ctx.fillStyle = dark; ctx.beginPath(); ctx.ellipse(-2, -6 - flap * 10, 16, 7, -.4 - flap * .5, 0, 6.3); ctx.fill(); ctx.fillStyle = '#101614'; ctx.beginPath(); ctx.arc(21, -16, 2, 0, 6.3); ctx.fill();
  } else if (shape === 'flyer') {
    const flap = Math.sin(phase * 1.6); ctx.translate(0, -40);
    ctx.fillStyle = col; ctx.globalAlpha = .9; ctx.beginPath(); ctx.ellipse(-9, -4, 13, 6 + 6 * flap, -.5, 0, 6.3); ctx.fill(); ctx.beginPath(); ctx.ellipse(9, -4, 13, 6 + 6 * flap, .5, 0, 6.3); ctx.fill(); ctx.globalAlpha = 1;
    ctx.fillStyle = dark; ctx.beginPath(); ctx.ellipse(0, 1, 3.5, 9, 0, 0, 6.3); ctx.fill();
  } else if (shape === 'crawler') {
    ctx.strokeStyle = dark; ctx.lineWidth = 2.5; for (const lx of [-10, 0, 10]) for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(lx, 4); ctx.lineTo(lx + 6 * sd + 3 * step, 14); ctx.stroke(); }
    ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(0, 0, 18, 10, 0, 0, 6.3); ctx.fill(); ctx.beginPath(); ctx.arc(19, -1, 6, 0, 6.3); ctx.fill();
  } else {   // lizard (the original gecko drawing)
    ctx.strokeStyle = col; ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(-24, 0); ctx.quadraticCurveTo(-70, -24, -92, -5); ctx.stroke();
    ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(0, 0, 35, 17, 0, 0, 6.3); ctx.fill(); ctx.beginPath(); ctx.ellipse(30, -8, 17, 13, 0, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#142018'; ctx.beginPath(); ctx.arc(36, -12, 3.5, 0, 6.3); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 5; for (const sx of [-18, 14]) for (const sy of [-10, 10]) { ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 5, sy + 14); ctx.lineTo(sx + 13, sy + 14); ctx.stroke(); }
  }
  if (feat.has('spotted') || feat.has('striped')) { ctx.fillStyle = dark; ctx.globalAlpha = .55; if (feat.has('spotted')) for (const [sx, sy] of [[-12, -4], [4, -8], [14, 2]]) { ctx.beginPath(); ctx.arc(sx, sy + (shape === 'person' ? -40 : shape === 'flyer' ? -2 : 0), 3, 0, 6.3); ctx.fill(); } else for (const sx of [-14, -4, 6]) ctx.fillRect(sx, (shape === 'person' ? -66 : shape === 'flyer' ? -10 : -12), 4, shape === 'person' ? 46 : 20); ctx.globalAlpha = 1; }
  ctx.restore();
}
