// Drawing shown when a listing or article has no photo, or its photo fails to load.
// Inline SVG (data URI): no request, so it can't fail too. An <img> can't read our CSS
// tokens, so the brand blues are repeated here as hex. Blue, navy and white only, except the
// yellow sun (--color-highlight), which the owner asked for.
// Cards crop it to anything from tall to wide: keep the building in the middle 250 x 270.

const range = (n) => Array.from({ length: n }, (_, i) => i);

// Front tower: 6 floors, each a pale window, a blue window and a glass balcony
const floors = range(6)
  .map((i) => {
    const y = 104 + i * 32;
    const [left, right] = i % 3 === 1 ? ["#dbe5ff", "#8fabff"] : ["#8fabff", i % 2 ? "#8fabff" : "#dbe5ff"];
    return `<rect x="226" y="${y}" width="42" height="21" rx="2" fill="${left}"/>
<rect x="282" y="${y}" width="42" height="21" rx="2" fill="${right}"/>
<path d="M247 ${y}v21M303 ${y}v21" stroke="#fff" stroke-width="2"/>
<rect x="220" y="${y + 12}" width="54" height="11" rx="2" fill="#2457ff" opacity=".82"/>
<rect x="276" y="${y + 12}" width="54" height="11" rx="2" fill="#2457ff" opacity=".82"/>
<rect x="217" y="${y + 23}" width="116" height="3" fill="#c5d2fb"/>`;
  })
  .join("");

// Navy wing on the right: 4 floors of 3 windows
const wing = range(12)
  .map((i) => {
    const lit = [1, 3, 8, 10].includes(i);
    return `<rect x="${362 + (i % 3) * 19}" y="${190 + Math.floor(i / 3) * 29}" width="11" height="17" rx="2" fill="${lit ? "#fff" : "#4a62b8"}"/>`;
  })
  .join("");

const tree = (x, y, r, fill, shade) =>
  `<path d="M${x} ${y}v${r * 1.9}" stroke="#0c1f66" stroke-width="4" stroke-linecap="round"/>
<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 1.25}" fill="${fill}"/>
<path d="M${x} ${y - r * 1.25}a${r} ${r * 1.25} 0 0 1 0 ${r * 2.5}z" fill="${shade}"/>`;

const cloud = (x, y, s) =>
  `<path transform="translate(${x} ${y}) scale(${s})" d="M0 0h74a13 13 0 0 0 0-26 11 11 0 0 0-10 2 23 23 0 0 0-43-3A13 13 0 0 0 0 0z" fill="#fff" opacity=".9"/>`;

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400" preserveAspectRatio="xMidYMid slice">
<defs>
<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfdcff"/><stop offset=".85" stop-color="#f3f6ff"/></linearGradient>
<linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#e9eeff"/></linearGradient>
<linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c2f86"/><stop offset="1" stop-color="#0c1f66"/></linearGradient>
</defs>
<path fill="url(#s)" d="M0 0h600v400H0z"/>
<circle cx="376" cy="128" r="62" fill="#fde68a" opacity=".45"/><circle cx="376" cy="128" r="42" fill="#fbbf24"/>
${cloud(182, 88, 0.62)}${cloud(392, 100, 0.55)}${cloud(40, 130, 1)}${cloud(480, 90, 1)}
<path fill="#c3d1ff" d="M0 330V236h38v-34h44v52h30v-78h46v62h28v-30h40v122zM410 330V220h36v-46h44v70h28v-36h42v26h40v96z"/>
<path fill="#d9e2ff" d="M0 330v-52q80-34 170-6t190-4 240 2v60z"/>
<path fill="url(#w)" d="M346 176a4 4 0 0 1 4-4h66a4 4 0 0 1 4 4v156h-74z"/>${wing}
<path fill="#c5d2fb" d="M334 90l16 9v233h-16z"/>
<rect x="216" y="90" width="118" height="242" fill="url(#f)"/>
<rect x="211" y="84" width="128" height="8" rx="2" fill="#0c1f66"/>
<rect x="240" y="68" width="34" height="16" rx="2" fill="#8fabff"/><path d="M306 84V58" stroke="#0c1f66" stroke-width="3" stroke-linecap="round"/>
${floors}
<rect x="252" y="304" width="46" height="28" fill="#0c1f66"/><path d="M256 308h17v24h-17zM277 308h17v24h-17z" fill="#dbe5ff"/>
<rect x="244" y="297" width="62" height="6" rx="2" fill="#2457ff"/>
<path fill="#b4c6ff" d="M0 330h600v70H0z"/><path fill="#9db4ff" d="M0 352q150-22 300 0t300-4v52H0z"/>
<path fill="#f3f6ff" d="M254 332h42q8 30 62 68H188q58-36 66-68z"/>
${tree(196, 288, 17, "#4a70f5", "#2f58e6")}${tree(434, 292, 16, "#4a70f5", "#2f58e6")}${tree(140, 296, 22, "#7d9bff", "#5f82f8")}${tree(492, 292, 24, "#7d9bff", "#5f82f8")}
<path fill="#2f58e6" d="M210 336a11 11 0 0 1 20-4 9 9 0 0 1 16 4zM306 336a9 9 0 0 1 16-4 11 11 0 0 1 20 4zM366 336a10 10 0 0 1 18-4 10 10 0 0 1 18 4z"/>
</svg>`;

export const fallbackImg = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(SVG.replace(/\n/g, ""))}`;
