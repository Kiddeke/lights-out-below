// Draws assets/logo.svg and assets/icon.svg. Letters are scratched strokes, so no font is needed.
import { writeFileSync } from 'node:fs';

let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
const GLYPHS = { // on a 4 x 6 grid
  L: ['0,0 0,6 3.6,6'], I: ['0,0 0,6'], G: ['4,.4 0,0 0,6 4,6 4,3.2 2.2,3.2'], H: ['0,0 0,6', '4,0 4,6', '0,3 4,3'],
  T: ['0,0 4,0', '2,0 2,6'], S: ['4,.2 0,0 0,2.9 4,3.1 4,6 0,5.8'], O: ['0,0 4,0 4,6 0,6 0,-.4'], U: ['0,0 0,6 4,6 4,0'],
  B: ['0,0 3.4,0 3.8,2.7 0,3 4.2,3.2 4,6 0,6 0,-.4'], E: ['4,0 0,0 0,6 4,6', '0,3 3.2,3'], W: ['0,0 .9,6 2.5,2 4.1,6 5,0'],
};
function text(str, x, y, size, weight) {
  let out = '';
  for (const ch of str) {
    if (ch === ' ') { x += size * 3.2; continue; }
    for (let pass = 0; pass < 3; pass++) for (const stroke of GLYPHS[ch]) {
      const j = pass ? 0.5 : 0.2;
      const pts = stroke.split(' ').map((p) => p.split(',').map(Number))
        .map(([a, b]) => `${(x + (a + rnd() * j) * size).toFixed(1)} ${(y + (b + rnd() * j) * size).toFixed(1)}`);
      out += `<path d="M${pts.join('L')}" stroke-width="${(pass ? weight * 0.16 : weight).toFixed(1)}"/>`;
    }
    x += size * (ch === 'I' ? 1.9 : ch === 'W' ? 6.9 : 5.9);
  }
  return out;
}

const defs = `<defs>
<radialGradient id="halo"><stop offset="0" stop-color="#ff9a3c" stop-opacity=".6"/><stop offset="1" stop-color="#ff7a1a" stop-opacity="0"/></radialGradient>
<radialGradient id="flame" cy=".55"><stop offset="0" stop-color="#ffdf9e"/><stop offset=".6" stop-color="#ff9a35"/><stop offset="1" stop-color="#8a3208"/></radialGradient>
<linearGradient id="sink" x1="0" y1="250" x2="0" y2="465" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#e6dcc8"/><stop offset=".5" stop-color="#b8a78c"/><stop offset="1" stop-color="#3a2c20"/></linearGradient>
</defs>
<style>.f{animation:f 5s infinite}@keyframes f{0%,60%,66%,72%,100%{opacity:1}63%{opacity:.35}69%{opacity:.55}}@media(prefers-reduced-motion:reduce){.f{animation:none}}</style>`;

// Lantern centred on 0,0, about 200 wide and 330 tall: a pale blank face looks out of the glass.
const lantern = `<g stroke-linejoin="round" stroke-linecap="round">
<circle class="f" r="235" fill="url(#halo)"/>
<path d="M-58 -112C-62 -196 62 -196 58 -112" fill="none" stroke="#7c6a52" stroke-width="10"/>
<path class="f" d="M-68 -84C-98 -30 -98 50 -72 98H72C98 50 98 -30 68 -84Z" fill="url(#flame)"/>
<path d="M-46 98C-44 74 -22 70 -17 58H17C22 70 44 74 46 98Z" fill="#1b110b"/>
<path d="M0 -62C36 -62 44 -34 41 -2C38 34 20 64 0 64C-20 64 -38 34 -41 -2C-44 -34 -36 -62 0 -62Z" fill="#f1e9da"/>
<path d="M-29 -8C-24 -19 -11 -17 -8 -5C-12 5 -25 5 -29 -8ZM29 -8C24 -19 11 -17 8 -5C12 5 25 5 29 -8Z" fill="#a8977f" opacity=".6"/>
<path d="M-60 -34C-50 -84 50 -84 60 -34C30 -44 -30 -44 -60 -34Z" fill="#1b110b"/>
<circle cy="-58" r="9" fill="#ffe9bd" class="f"/>
<path d="M-68 -84C-98 -30 -98 50 -72 98M68 -84C98 -30 98 50 72 98" fill="none" stroke="#7c6a52" stroke-width="9"/>
<path d="M-40 -124H40L74 -84H-74ZM-82 96H82L92 134H-92Z" fill="#4b3d2e" stroke="#7c6a52" stroke-width="7"/>
</g>`;

const letters = (d, stroke) => `<g fill="none" stroke="${stroke}" stroke-linejoin="miter" stroke-miterlimit="2.5" stroke-linecap="square">${d}</g>`;
writeFileSync('assets/logo.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 580" role="img" aria-label="Lights Out Below">
${defs}
${letters(text('LIGHTS OUT', 112, 62, 15.4, 15), '#e6dcc8')}
${letters(text('BEL', 52, 255, 33, 35) + text('W', 790, 255, 33, 35), 'url(#sink)')}
<g transform="translate(668 344) scale(.95)">${lantern}</g>
</svg>`);
writeFileSync('assets/icon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
${defs}<rect width="512" height="512" rx="96" fill="#0a0807"/><g transform="translate(256 272) scale(1.35)">${lantern}</g>
</svg>`);
