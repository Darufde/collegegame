// National Signing Day: your ceremony as a live TV broadcast.
// The gym, the family, the caps and the press are drawn in SVG layers that a virtual camera
// pushes into (with parallax and depth of field). Arms are posed with 3D two-bone IK so the
// athlete can really reach for a cap, fake everyone out, and put the right one on.
// One clock drives everything, so the whole sequence can be skipped, replayed or scrubbed.
window.CG = window.CG || {};

(function () {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const W = 1600, H = 900, CX = 800, CY = 450, FOCAL = 1800;
  const T_CUT = 12.4, T3 = 16.75, END = 18.4; // cut to the paperwork, cut back, sequence done
  const esc = (s) => CG.UI.esc(s);

  // ---------- math + timing helpers ----------
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, p) => a + (b - a) * p;
  const smooth = (a, b, x) => { const p = clamp((x - a) / (b - a), 0, 1); return p * p * (3 - 2 * p); };
  const EASE = {
    linear: (p) => p,
    inOut: (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2),
    out: (p) => 1 - Math.pow(1 - p, 3),
    in: (p) => p * p * p,
    sine: (p) => 0.5 - Math.cos(Math.PI * p) / 2,
  };
  function mix(a, b, p) {
    if (typeof a === "number") return lerp(a, b, p);
    const o = {};
    for (const k in a) o[k] = lerp(a[k], b[k], p);
    return o;
  }
  // Keyframed value: .to(t, v) arrives at v at time t, .hold(t) stays put until t, .set(t, v) jumps.
  function keys(v0) {
    const list = [[0, v0, "linear"]];
    const last = () => list[list.length - 1];
    const api = {
      to(t, v, e) { list.push([Math.max(t, last()[0]), v, e || "inOut"]); return api; },
      hold(t) { return api.to(t, last()[1], "linear"); },
      set(t, v) { api.hold(t); list.push([t + 0.001, v, "linear"]); return api; },
      now() { return last()[1]; },
      at(t) {
        if (t <= list[0][0]) return list[0][1];
        for (let i = 1; i < list.length; i++) {
          if (t < list[i][0]) {
            const [t0, v0] = list[i - 1], [t1, v1, e] = list[i];
            return mix(v0, v1, EASE[e]((t - t0) / (t1 - t0)));
          }
        }
        return last()[1];
      },
    };
    return api;
  }
  // Step function: the value of the last entry whose time has passed.
  const steps = (list) => (t) => { let v = list[0][1]; for (const [ti, vi] of list) if (t >= ti) v = vi; return v; };

  function rng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  // ---------- color helpers ----------
  const hex = (c, fb) => (/^#[0-9a-f]{6}$/i.test(c || "") ? c : fb);
  const rgb = (c) => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  function shade(c, amt) {
    const t = amt < 0 ? 0 : 255, p = Math.abs(amt);
    return "#" + rgb(c).map((v) => Math.round(lerp(v, t, p)).toString(16).padStart(2, "0")).join("");
  }
  const luma = (c) => { const [r, g, b] = rgb(c); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };

  // ---------- 3D: perspective + two-bone IK ----------
  function proj(p) { const s = FOCAL / (FOCAL - p.z); return { x: CX + (p.x - CX) * s, y: CY + (p.y - CY) * s, s }; }
  function unproj(p) { const s = FOCAL / (FOCAL - p.z); return { x: CX + (p.x - CX) / s, y: CY + (p.y - CY) / s, z: p.z }; }
  function ik(S, T, a, b, pole) {
    const dx = T.x - S.x, dy = T.y - S.y, dz = T.z - S.z;
    const d0 = Math.hypot(dx, dy, dz) || 1;
    const d = clamp(d0, Math.abs(a - b) + 1, a + b - 1);
    const u = { x: dx / d0, y: dy / d0, z: dz / d0 };
    const pd = pole.x * u.x + pole.y * u.y + pole.z * u.z;
    let v = { x: pole.x - pd * u.x, y: pole.y - pd * u.y, z: pole.z - pd * u.z };
    const vl = Math.hypot(v.x, v.y, v.z) || 1;
    v = { x: v.x / vl, y: v.y / vl, z: v.z / vl };
    const A = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
    const ca = a * Math.cos(A), sa = a * Math.sin(A);
    return {
      E: { x: S.x + u.x * ca + v.x * sa, y: S.y + u.y * ca + v.y * sa, z: S.z + u.z * ca + v.z * sa },
      G: { x: S.x + u.x * d, y: S.y + u.y * d, z: S.z + u.z * d },
    };
  }

  // ---------- SVG helpers ----------
  function svg(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function group(parent, markup, attrs) {
    const g = svg("g", attrs || {}, parent);
    g.innerHTML = markup;
    return g;
  }
  const f1 = (n) => n.toFixed(1);
  function setLine(el, a, b, w) {
    el.setAttribute("x1", f1(a.x)); el.setAttribute("y1", f1(a.y));
    el.setAttribute("x2", f1(b.x)); el.setAttribute("y2", f1(b.y));
    el.setAttribute("stroke-width", f1(w));
  }

  // ================= ART =================
  // Skin, lips and nails from one base tone.
  function blend(a, b, p) { const A = rgb(a), B = rgb(b); return "#" + A.map((v, i) => Math.round(lerp(v, B[i], p)).toString(16).padStart(2, "0")).join(""); }
  function skinOf(base, female) {
    const up = shade(blend(base, female ? "#c0405a" : "#c0504a", female ? 0.5 : 0.4), female ? -0.18 : -0.2);
    return { base, shade: shade(base, -0.22), light: shade(base, 0.16), nail: blend(base, "#f6dccf", 0.55), lip: { up, lo: shade(up, 0.08), line: shade(up, -0.45) } };
  }
  const lookColor = (list, id) => (CG.LOOK[list].find((x) => x[0] === id) || CG.LOOK[list][0])[2];
  const LEATHER = "#e6dbc1";

  // Face outlines: cheekbones at the widest point, then a jaw angle and a chin (squarer for him, softer for her).
  const FACE = {
    M: "M0,-195 C34,-195 57,-175 58,-142 C59,-128 58,-116 55.5,-104 C53,-92 49,-80 43,-70 C36,-59 25,-50 14,-47 C8,-45.6 -8,-45.6 -14,-47 C-25,-50 -36,-59 -43,-70 C-49,-80 -53,-92 -55.5,-104 C-58,-116 -59,-128 -58,-142 C-57,-175 -34,-195 0,-195 Z",
    F: "M0,-194 C33,-194 56,-174 57,-142 C58,-128 57,-116 54,-104 C51,-91 46,-79 39,-69 C31,-58 21,-50 11,-47 C6,-46 -6,-46 -11,-47 C-21,-50 -31,-58 -39,-69 C-46,-79 -51,-91 -54,-104 C-57,-116 -58,-128 -57,-142 C-56,-174 -33,-194 0,-194 Z",
  };
  // Soft round shading blobs: d = shadow, l = light, w = warm (blood under the skin).
  const blob = (k, cx, cy, rx, ry, op, rot) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#nsd-b${k})" opacity="${op}"${rot ? ` transform="rotate(${rot} ${cx} ${cy})"` : ""}/>`;
  let headN = 0;
  // Hairstyles: front (over the forehead), back (behind the head), optional decoration, texture,
  // and a "cap" variant for when a cap sits on top (volume squashed, buns hidden).
  const PONY_FRONT = "M-59,-126 C-63,-185 -32,-207 0,-207 C32,-207 63,-185 59,-126 C57,-146 51,-161 41,-167 C25,-173 9,-171 0,-165 C-9,-171 -25,-173 -41,-167 C-51,-161 -57,-146 -59,-126 Z";
  const LONG_BACK = "M-66,-150 C-78,-216 78,-216 66,-150 C72,-98 82,-40 74,10 C34,26 -34,26 -74,10 C-82,-40 -72,-98 -66,-150 Z";
  // Hanging strands: each [x at the top, x at the bottom].
  const strands = (xs, y0, y1, w, color, op) => xs.map(([a, b]) => `<path d="M${a},${y0} C${a},${f1(y0 + (y1 - y0) * 0.4)} ${b},${f1(y0 + (y1 - y0) * 0.6)} ${b},${y1}" stroke="${color}" stroke-opacity="${op}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`).join("");
  const HAIR = {
    fade: {
      front: "M-58,-128 C-62,-184 -33,-206 0,-206 C33,-206 62,-184 58,-128 C56,-141 53,-152 47,-159 C28,-169 -28,-169 -47,-159 C-53,-152 -56,-141 -58,-128 Z",
      deco: (K, hc, sk, hf) => `<g clip-path="url(#${hf})"><ellipse cx="-57" cy="-142" rx="9" ry="22" fill="url(#${sk})" opacity=".8"/><ellipse cx="57" cy="-142" rx="9" ry="22" fill="url(#${sk})" opacity=".8"/></g>`,
    },
    buzz: { op: 0.82, front: "M-57,-130 C-60,-178 -32,-198 0,-198 C32,-198 60,-178 57,-130 C55,-144 52,-154 47,-160 C28,-168 -28,-168 -47,-160 C-52,-154 -55,-144 -57,-130 Z" },
    short: { tex: "none", front: "M-58,-132 C-61,-186 -32,-205 0,-205 C32,-205 61,-186 58,-132 C56,-146 51,-160 41,-170 C24,-177 9,-172 0,-176 C-9,-172 -24,-177 -41,-170 C-51,-160 -56,-146 -58,-132 Z" },
    curls: {
      tex: "curl",
      front: "M-61,-120 C-74,-148 -74,-196 -44,-216 C-22,-230 22,-230 44,-216 C74,-196 74,-148 61,-120 C59,-140 54,-153 46,-160 C38,-156 32,-168 22,-164 C14,-158 8,-170 0,-166 C-8,-170 -14,-158 -22,-164 C-32,-168 -38,-156 -46,-160 C-54,-153 -59,-140 -61,-120 Z",
      back: "M-68,-150 C-84,-214 84,-214 68,-150 C78,-130 80,-108 72,-92 C50,-86 -50,-86 -72,-92 C-80,-108 -78,-130 -68,-150 Z",
      cap: { front: "M-61,-120 C-71,-134 -73,-152 -67,-172 L67,-172 C73,-152 71,-134 61,-120 C59,-140 54,-153 46,-160 C38,-156 32,-168 22,-164 C14,-158 8,-170 0,-166 C-8,-170 -14,-158 -22,-164 C-32,-168 -38,-156 -46,-160 C-54,-153 -59,-140 -61,-120 Z" },
    },
    afro: {
      tex: "curl",
      front: "M-60,-112 C-82,-128 -92,-172 -80,-206 C-68,-238 -36,-252 0,-252 C36,-252 68,-238 80,-206 C92,-172 82,-128 60,-112 C59,-132 55,-150 46,-160 C28,-168 -28,-168 -46,-160 C-55,-150 -59,-132 -60,-112 Z",
      cap: { front: "M-60,-112 C-78,-124 -84,-148 -76,-168 C-72,-176 -68,-180 -64,-182 L64,-182 C68,-180 72,-176 76,-168 C84,-148 78,-124 60,-112 C59,-132 55,-150 46,-160 C28,-168 -28,-168 -46,-160 C-55,-150 -59,-132 -60,-112 Z" },
    },
    locs: {
      front: "M-60,-124 C-64,-188 -32,-208 0,-208 C32,-208 64,-188 60,-124 C57,-142 52,-156 44,-164 C36,-158 30,-170 22,-166 C14,-160 8,-172 0,-168 C-8,-172 -14,-160 -22,-166 C-30,-170 -36,-158 -44,-164 C-52,-156 -57,-142 -60,-124 Z",
      back: "M-68,-160 C-80,-216 80,-216 68,-160 C76,-110 80,-50 77,-10 C70,-2 64,-2 58,-10 C52,-2 46,-2 40,-10 L-40,-10 C-46,-2 -52,-2 -58,-10 C-64,-2 -70,-2 -77,-10 C-80,-50 -76,-110 -68,-160 Z",
      backDeco: () => strands([[-64, -72], [-58, -64], [58, 64], [64, 72]], -140, -16, 2.2, "#000", 0.3),
      deco: (K, hc) => strands([[-57, -64], [-49, -58], [49, 58], [57, 64]], -152, -76, 8.5, hc, 1) + strands([[-57, -64], [-49, -58], [49, 58], [57, 64]], -152, -76, 8.5, "#000", 0.18) + strands([[-58, -65], [-50, -59], [48, 57], [56, 63]], -150, -80, 2, "#fff", 0.08),
    },
    pony: { tex: "none", front: PONY_FRONT, back: "M22,-196 C70,-190 92,-150 88,-104 C85,-74 76,-46 66,-18 C64,-12 60,-14 61,-20 C66,-48 68,-76 64,-104 C60,-136 50,-160 22,-176 Z" },
    bun: {
      tex: "none",
      front: PONY_FRONT,
      back: "M-27,-208 C-34,-236 -18,-254 0,-254 C18,-254 34,-236 27,-208 C18,-198 -18,-198 -27,-208 Z",
      cap: { back: "" },
    },
    bob: {
      tex: "none",
      front: "M-64,-112 C-72,-186 -36,-210 4,-208 C44,-206 70,-184 64,-112 C62,-140 56,-160 40,-170 C22,-160 -12,-152 -40,-150 C-54,-142 -62,-128 -64,-112 Z",
      back: "M-68,-150 C-80,-216 80,-216 68,-150 C74,-122 78,-88 73,-62 C50,-54 -50,-54 -73,-62 C-78,-88 -74,-122 -68,-150 Z",
    },
    long: {
      tex: "none",
      front: "M-61,-116 C-69,-190 -34,-211 4,-209 C42,-207 67,-185 61,-116 C59,-147 51,-166 33,-175 C14,-166 -18,-155 -42,-149 C-53,-142 -59,-131 -61,-116 Z",
      back: LONG_BACK,
      deco: () => `<path d="M-40,-150 C-54,-120 -60,-60 -66,0 M-30,-160 C-40,-130 -46,-80 -48,-20 M40,-170 C56,-130 60,-60 64,0" stroke="#fff" stroke-opacity=".06" stroke-width="3" fill="none"/>`,
    },
    braids: {
      front: "M-60,-118 C-66,-188 -34,-208 0,-208 C34,-208 66,-188 60,-118 C58,-146 50,-162 38,-170 C24,-176 8,-176 0,-184 C-8,-176 -24,-176 -38,-170 C-50,-162 -58,-146 -60,-118 Z",
      back: "M-68,-150 C-80,-216 80,-216 68,-150 C76,-90 86,-20 80,44 C40,56 -40,56 -80,44 C-86,-20 -76,-90 -68,-150 Z",
      backDeco: () => strands([[-60, -66], [-66, -74], [60, 66], [66, 74]], -116, 44, 2.4, "#000", 0.32) + strands([[-63, -70], [63, 70]], -116, 44, 1.4, "#fff", 0.08),
      deco: () => `<path d="M0,-184 C-14,-188 -30,-186 -44,-176 M0,-184 C-10,-196 -26,-200 -40,-196 M0,-184 C14,-188 30,-186 44,-176 M0,-184 C10,-196 26,-200 40,-196" stroke="#000" stroke-opacity=".22" stroke-width="2" fill="none"/>`,
    },
  };
  // Mouths: c = {up, lo, line} lip colors.
  const MOUTHS = {
    neutral: (c) => `<path d="M-15,-74 C-9,-78.5 -3,-77 0,-75.5 C3,-77 9,-78.5 15,-74 C8,-72.5 -8,-72.5 -15,-74 Z" fill="${c.up}"/>
      <path d="M-13.5,-73.2 C-7,-65.5 7,-65.5 13.5,-73.2 C6,-71.5 -6,-71.5 -13.5,-73.2 Z" fill="${c.lo}"/>
      <path d="M-15,-74 C-8,-72.3 8,-72.3 15,-74" stroke="${c.line}" stroke-width="1.8" fill="none" stroke-linecap="round"/>
      <ellipse cx="-2" cy="-69.3" rx="5" ry="1.5" fill="#fff" opacity=".13"/><path d="M-9,-62 Q0,-59 9,-62" stroke="#000" stroke-opacity=".06" stroke-width="3" fill="none"/>`,
    smile: (c) => `<path d="M-19,-77.5 C-11,-79.5 -4,-77.5 0,-76.5 C4,-77.5 11,-79.5 19,-77.5 C10,-71.5 -10,-71.5 -19,-77.5 Z" fill="${c.up}"/>
      <path d="M-16.5,-75.5 C-9,-66 9,-66 16.5,-75.5 C8,-71.2 -8,-71.2 -16.5,-75.5 Z" fill="${c.lo}"/>
      <path d="M-19,-77.5 C-10,-71.6 10,-71.6 19,-77.5" stroke="${c.line}" stroke-width="2" fill="none" stroke-linecap="round"/>
      <ellipse cx="-2" cy="-69.5" rx="5" ry="1.4" fill="#fff" opacity=".13"/>
      <path d="M-26,-84 Q-29,-77 -24,-70 M26,-84 Q29,-77 24,-70" stroke="#000" stroke-opacity=".1" stroke-width="2" fill="none"/>`,
    smirk: (c) => `<path d="M-15,-73.5 C-8,-76.5 -2,-75.5 1,-75 C5,-76.5 12,-79.5 19,-79 C10,-73 -8,-72 -15,-73.5 Z" fill="${c.up}"/>
      <path d="M-13.5,-73 C-6,-66 8,-67 17,-77 C8,-72.4 -6,-71.6 -13.5,-73 Z" fill="${c.lo}"/>
      <path d="M-15,-73.5 C-6,-72 8,-73 19,-79" stroke="${c.line}" stroke-width="1.9" fill="none" stroke-linecap="round"/>
      <path d="M26,-87 Q30,-80 25,-73" stroke="#000" stroke-opacity=".12" stroke-width="2" fill="none"/>`,
    grin: (c) => `<path d="M-24,-78 Q0,-73 24,-78 Q20,-55 0,-52 Q-20,-55 -24,-78 Z" fill="#3b1210"/>
      <path d="M-21,-77 Q0,-72.5 21,-77 L19,-68 Q0,-65 -19,-68 Z" fill="#f2eee8"/><path d="M-7,-75 V-66.5 M7,-75 V-66.5" stroke="#000" stroke-opacity=".08" stroke-width="1.2"/>
      <path d="M-24,-78 C-14,-83.5 -4,-81.5 0,-80.5 C4,-81.5 14,-83.5 24,-78 C12,-75.5 -12,-75.5 -24,-78 Z" fill="${c.up}"/>
      <path d="M-21,-63 Q-15,-52.5 0,-50.5 Q15,-52.5 21,-63" stroke="${c.lo}" stroke-width="4.6" fill="none" stroke-linecap="round"/>
      <path d="M-30,-86 Q-34,-76 -28,-67 M30,-86 Q34,-76 28,-67" stroke="#000" stroke-opacity=".12" stroke-width="2.2" fill="none"/>`,
    cheer: (c) => `<path d="M-19,-81 Q0,-85 19,-81 Q23,-55 0,-44 Q-23,-55 -19,-81 Z" fill="#3b1210"/>
      <path d="M-17,-80.5 Q0,-84 17,-80.5 L16,-74 Q0,-76.5 -16,-74 Z" fill="#f2eee8"/><ellipse cx="0" cy="-52" rx="11" ry="5" fill="#b0464a"/>
      <path d="M-19,-81 C-11,-86.5 -3,-85.5 0,-84.5 C3,-85.5 11,-86.5 19,-81 C10,-79.5 -10,-79.5 -19,-81 Z" fill="${c.up}"/>
      <path d="M-20,-62 Q-14,-45 0,-42.5 Q14,-45 20,-62" stroke="${c.lo}" stroke-width="4.6" fill="none" stroke-linecap="round"/>
      <path d="M-29,-88 Q-33,-77 -27,-66 M29,-88 Q33,-77 27,-66" stroke="#000" stroke-opacity=".12" stroke-width="2.2" fill="none"/>`,
  };

  function torsoPath(wf) {
    const k = (v) => f1(v * wf);
    return `M${k(-34)},-12 C${k(-70)},-8 ${k(-112)},0 ${k(-140)},14 C${k(-160)},24 ${k(-170)},40 ${k(-168)},64 C${k(-164)},102 ${k(-150)},130 ${k(-152)},172 L${k(-158)},270 L${k(158)},270 L${k(152)},172 C${k(150)},130 ${k(164)},102 ${k(168)},64 C${k(170)},40 ${k(160)},24 ${k(140)},14 C${k(112)},0 ${k(70)},-8 ${k(34)},-12 Z`;
  }
  function foldsMarkup(wf) {
    const k = (v) => f1(v * wf);
    return `<g filter="url(#nsd-soft3)" fill="none" stroke-linecap="round">
      <path d="M${k(-128)},70 C${k(-112)},104 ${k(-104)},140 ${k(-110)},190" stroke="#000" stroke-opacity=".22" stroke-width="7"/>
      <path d="M${k(128)},70 C${k(112)},104 ${k(104)},140 ${k(110)},190" stroke="#000" stroke-opacity=".26" stroke-width="7"/>
      <path d="M${k(-92)},40 C${k(-70)},56 ${k(-60)},80 ${k(-62)},110" stroke="#000" stroke-opacity=".1" stroke-width="5"/>
      <path d="M${k(-40)},150 C${k(-20)},160 ${k(20)},162 ${k(48)},150" stroke="#000" stroke-opacity=".12" stroke-width="6"/>
      <path d="M${k(-100)},30 C${k(-80)},44 ${k(-70)},64 ${k(-72)},88" stroke="#fff" stroke-opacity=".07" stroke-width="6"/></g>`;
  }

  function torsoMarkup(sp) {
    const tp = torsoPath(sp.wf), o = sp.outfit;
    const shadeLayers = `<path d="${tp}" fill="url(#nsd-torso)"/>${foldsMarkup(sp.wf)}<path d="${tp}" fill="url(#nsd-torso-v)"/>`;
    if (o.type === "letterman") {
      const dark = shade(o.main, -0.45);
      const letter = esc(o.letter || "");
      return `<path d="${tp}" fill="${o.main}"/>
        <path d="${tp}" fill="url(#nsd-wool)"/>
        <path d="M0,12 V270" stroke="${shade(o.main, -0.4)}" stroke-width="3"/>
        ${[46, 94, 142, 190].map((y) => `<circle cx="0" cy="${y}" r="5.5" fill="#d7dbe2" stroke="#7d848e" stroke-width="1.5"/>`).join("")}
        <g transform="translate(${f1(92 * sp.wf)} 150)" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="98" text-anchor="middle">
          <text fill="${o.trim}" stroke="${dark}" stroke-width="18" stroke-linejoin="round" paint-order="stroke">${letter}</text>
          <text fill="${o.trim}" stroke="#f3efe4" stroke-width="7" stroke-linejoin="round" paint-order="stroke">${letter}</text>
        </g>
        ${shadeLayers}
        <path d="M-47,-14 C-37,17 37,17 47,-14 L41,-37 C31,-12 -31,-12 -41,-37 Z" fill="${o.main}"/>
        <path d="M-44.5,-21 C-34,6 34,6 44.5,-21" stroke="${o.trim}" stroke-width="4" fill="none"/>
        <path d="M-42.5,-29 C-32,-3 32,-3 42.5,-29" stroke="${o.trim}" stroke-width="4" fill="none"/>
        <path d="M-47,-14 C-37,17 37,17 47,-14 L41,-37 C31,-12 -31,-12 -41,-37 Z" fill="url(#nsd-torso)"/>`;
    }
    if (o.type === "blouse") {
      return `<path d="${tp}" fill="${o.main}"/>
        <path d="M-32,-12 L0,58 L32,-12 Z" fill="${sp.skin.base}"/>
        <path d="M-32,-12 L0,58 L32,-12 Z" fill="url(#nsd-face)"/>
        <path d="M-24,-5 Q0,40 24,-5" stroke="#d9b65c" stroke-width="2.2" fill="none"/><circle cx="0" cy="32" r="3.6" fill="#ecc96a"/>
        ${shadeLayers}
        <path d="M-32,-12 L0,58 L32,-12" stroke="${shade(o.main, -0.3)}" stroke-width="4" fill="none" stroke-linejoin="round"/>`;
    }
    // polo
    const fs = Math.min(21, Math.floor(130 / Math.max(1, (o.print || "").length * 0.56)));
    return `<path d="${tp}" fill="${o.main}"/>
      <path d="M-44,-16 C-30,-30 30,-30 44,-16" stroke="${shade(o.main, 0.12)}" stroke-width="9" fill="none"/>
      <rect x="-9" y="-8" width="18" height="80" fill="${shade(o.main, -0.12)}"/>
      <circle cx="0" cy="22" r="3.3" fill="#eee"/><circle cx="0" cy="50" r="3.3" fill="#eee"/>
      <text x="${f1(86 * sp.wf)}" y="92" text-anchor="middle" font-family="Oswald, Impact, sans-serif" font-weight="600" font-size="${fs}" letter-spacing="1" fill="${o.trim}">${esc(o.print || "")}</text>
      ${shadeLayers}
      <path d="M-44,-16 L-6,22 L-27,34 L-55,0 Z" fill="${shade(o.main, 0.14)}"/><path d="M44,-16 L6,22 L27,34 L55,0 Z" fill="${shade(o.main, 0.06)}"/>`;
  }

  // An almond eye: inner corner a little lower than the outer one, the upper lid resting on the iris,
  // a lid crease, a lash line, the pink inner corner and a catchlight from the key light.
  const eyePath = (d) => { const X = (v) => f1(v * d); return `M${X(12)},1.5 C${X(6)},-7 ${X(-5)},-6.5 ${X(-12.5)},-0.5 C${X(-7)},5.6 ${X(5)},5.2 ${X(12)},1.5 Z`; };
  function eyeMarkup(x, female, iris, K) {
    const d = x < 0 ? 1 : -1, X = (v) => f1(v * d), lash = "#1a110c";
    const upper = `M${X(12)},1.5 C${X(6)},-7 ${X(-5)},-6.5 ${X(-12.5)},-0.5`;
    const outerHalf = `M${X(1)},-5 C${X(-5)},-5.2 ${X(-9.5)},-3.6 ${X(-12.5)},-0.5`;
    const lashes = female ? `<path d="M${X(-12.5)},-0.5 q${X(-2.5)},-0.6 ${X(-4)},-2.6 M${X(-10.5)},-2.6 q${X(-1.8)},-1 ${X(-2.6)},-3 M${X(-7.5)},-4.2 q${X(-1)},-1.2 ${X(-1.4)},-3" stroke="${lash}" stroke-width="1.1" stroke-linecap="round" fill="none" opacity=".85"/>` : "";
    return `<g class="eye" data-x="${x}" transform="translate(${x} -122)">
      <path d="${eyePath(d)}" fill="url(#nsd-sclera)"/>
      <g clip-path="url(#nsd-eye${d > 0 ? "L" : "R"})"><g class="iris"><circle cy="0.3" r="5.4" fill="${iris}"/><circle cy="0.3" r="5.4" fill="url(#nsd-iris)"/>
        <path d="M0,0.3 m-3.6,-1.2 l-1.4,-0.5 M0,0.3 m3.4,1.6 l1.5,0.6 M0,0.3 m-1,3.6 l-0.4,1.4 M0,0.3 m1.4,-3.4 l0.5,-1.4" stroke="#fff" stroke-opacity=".18" stroke-width=".8"/>
        <circle cy="0.3" r="2.3" fill="#070403"/><ellipse cx="-1.7" cy="-1.5" rx="1.4" ry="1.2" fill="#fff" opacity=".92"/><circle cx="2" cy="2" r=".6" fill="#fff" opacity=".5"/></g>
        <path d="${eyePath(d)}" fill="url(#nsd-lidsh)"/></g>
      <ellipse cx="${X(10.4)}" cy="1.3" rx="2.1" ry="1.6" fill="#c98a86" opacity=".75"/>
      <path d="M${X(10)},-2.5 C${X(5)},-11 ${X(-6)},-11.5 ${X(-13.5)},-3.5 C${X(-6)},-7.5 ${X(5)},-8.2 ${X(10)},-2.5 Z" fill="#fff" opacity=".06"/>
      <path d="M${X(10.5)},-2.8 C${X(5)},-11.6 ${X(-6.5)},-12 ${X(-14)},-3.6" stroke="#2a1208" stroke-opacity=".3" stroke-width="1.4" fill="none" stroke-linecap="round"/>
      <path d="${upper}" stroke="${lash}" stroke-width="${female ? 1.9 : 1.5}" fill="none" stroke-linecap="round"/>
      <path d="${outerHalf}" stroke="${lash}" stroke-width="${female ? 2.5 : 2.1}" fill="none" stroke-linecap="round"/>
      <path d="M${X(11)},2.4 C${X(5)},6.4 ${X(-7)},6.8 ${X(-12.5)},0.4" stroke="${K.light}" stroke-opacity=".55" stroke-width="1.1" fill="none"/>
      <path d="M${X(10)},4 C${X(4)},8 ${X(-7)},8.4 ${X(-12)},2" stroke="${lash}" stroke-opacity=".28" stroke-width=".9" fill="none"/>
      <path d="M${X(9)},6.5 C${X(3)},10.5 ${X(-7)},10.5 ${X(-11)},5.5" stroke="#2a1208" stroke-opacity=".1" stroke-width="2.2" fill="none"/>${lashes}</g>`;
  }

  // Brows: tapered, thick at the inner end, with a few hairs.
  function browMarkup(female, color) {
    const one = (d) => {
      const X = (v) => f1(v * d);
      const shape = female
        ? `M${X(-9.5)},-139 C${X(-15)},-145 ${X(-24)},-149.5 ${X(-31)},-148.5 C${X(-35)},-148 ${X(-38.5)},-145.5 ${X(-40.5)},-141.5 C${X(-36.5)},-144.5 ${X(-31.5)},-145.5 ${X(-26)},-144.5 C${X(-20)},-143.5 ${X(-14.5)},-140.5 ${X(-10)},-136 Z`
        : `M${X(-8.5)},-137 C${X(-14)},-142.5 ${X(-23)},-145 ${X(-30)},-144.5 C${X(-34.5)},-144 ${X(-38)},-142 ${X(-40.5)},-138 C${X(-36)},-139.5 ${X(-31)},-140 ${X(-25.5)},-139.5 C${X(-19.5)},-139 ${X(-13.5)},-136.5 ${X(-9.5)},-131.5 Z`;
      const y = female ? -2.5 : 0;
      const hairs = [[-10.5, -134, -12, -140], [-13, -135, -15.5, -141.5], [-16, -137, -19.5, -142.5], [-20, -138.5, -25, -143], [-25, -139.5, -31, -143], [-30, -140, -36, -141.5]]
        .map(([a, b, c, e]) => `M${X(a)},${f1(b + y)} L${X(c)},${f1(e + y)}`).join(" ");
      return `<path d="${shape}" fill="${color}" opacity=".88"/><path d="${hairs}" stroke="${color}" stroke-width="1.3" stroke-linecap="round" opacity=".7"/>`;
    };
    return one(1) + one(-1);
  }

  // Ears: rim, inner fold and bowl, a little translucent red.
  function earMarkup(K) {
    const one = (d) => {
      const X = (v) => f1(v * d);
      const ear = `M${X(51)},-137 C${X(57)},-144 ${X(70)},-142 ${X(72)},-131 C${X(74)},-120 ${X(70)},-108 ${X(66)},-99 C${X(63)},-92 ${X(58)},-90 ${X(53)},-93 Z`;
      return `<path d="${ear}" fill="${K.base}"/><path d="${ear}" fill="#2a1208" opacity="${d > 0 ? 0.16 : 0.06}"/>
        ${blob("w", X(64), -118, 6, 14, 0.28)}${blob("d", X(60), -116, 4.5, 9, 0.45)}
        <path d="M${X(56)},-137 C${X(65)},-139 ${X(70)},-131 ${X(69)},-122 C${X(68)},-113 ${X(65)},-106 ${X(61)},-100" stroke="#2a1208" stroke-opacity=".28" stroke-width="1.8" fill="none" stroke-linecap="round"/>
        <path d="M${X(60)},-131 C${X(65)},-129 ${X(65)},-121 ${X(62)},-114" stroke="#fff" stroke-opacity=".12" stroke-width="1.6" fill="none" stroke-linecap="round"/>`;
    };
    return one(-1) + one(1);
  }

  // The nose: bridge light and shadow, a rounded tip, the wings and nostrils, and the shadow it casts.
  function noseMarkup(K) {
    const wing = (d) => {
      const X = (v) => f1(v * d);
      return `<path d="M${X(-6.5)},-97 C${X(-12.5)},-100 ${X(-16)},-93.5 ${X(-13.5)},-89.5 C${X(-12)},-87.5 ${X(-9)},-87.4 ${X(-6.5)},-88.8 Z" fill="${K.base}"/>
        <path d="M${X(-6.5)},-97 C${X(-12.5)},-100 ${X(-16)},-93.5 ${X(-13.5)},-89.5 C${X(-12)},-87.5 ${X(-9)},-87.4 ${X(-6.5)},-88.8 Z" fill="#2a1208" opacity="${d > 0 ? 0.1 : 0.2}"/>
        <path d="M${X(-8)},-98.6 C${X(-13.8)},-98.8 ${X(-16.2)},-93 ${X(-13.6)},-89.4" stroke="#2a1208" stroke-opacity=".34" stroke-width="1.4" fill="none" stroke-linecap="round"/>
        <path d="M${X(-10.6)},-89.8 C${X(-9.2)},-92.3 ${X(-5.2)},-92 ${X(-3.6)},-90 C${X(-5.2)},-88.8 ${X(-8.6)},-88.6 ${X(-10.6)},-89.8 Z" fill="#1c0d08" opacity=".72"/>`;
    };
    return `${blob("d", 7, -112, 5, 17, 0.2)}${blob("d", -7.5, -110, 3, 11, 0.07)}
      ${blob("l", -2.5, -116, 3, 14, 0.16)}
      ${blob("w", 0, -96, 10, 8, 0.16)}${blob("d", 1.5, -86, 12, 3.4, 0.3)}
      ${wing(1)}${wing(-1)}
      <path d="M-6.5,-97 C-6,-103 6,-103 6.5,-97 C7.5,-92 4,-89.5 0,-89.5 C-4,-89.5 -7.5,-92 -6.5,-97 Z" fill="${K.base}"/>
      <path d="M-6.5,-97 C-6,-103 6,-103 6.5,-97 C7.5,-92 4,-89.5 0,-89.5 C-4,-89.5 -7.5,-92 -6.5,-97 Z" fill="url(#nsd-tip)"/>
      ${blob("l", -1.8, -98.5, 3.6, 2.6, 0.38)}
      <path d="M-4.5,-89.6 C-2,-88.4 2,-88.4 4.5,-89.6" stroke="#2a1208" stroke-opacity=".22" stroke-width="1.2" fill="none"/>
      <path d="M-3.2,-86.5 L-4,-79.5" stroke="#fff" stroke-opacity=".09" stroke-width="2" stroke-linecap="round"/><path d="M3.2,-86.5 L4,-79.5" stroke="#2a1208" stroke-opacity=".1" stroke-width="1.8" stroke-linecap="round"/>`;
  }

  function hairPaths(d, hc, tex, op) {
    if (!d) return "";
    const texOp = luma(hc) > 0.25 ? 0.35 : luma(hc) > 0.15 ? 0.6 : 1; // texture fades on light hair
    return `<g${op ? ` opacity="${op}"` : ""}><path d="${d}" fill="${hc}" filter="url(#nsd-hairsoft)"/>${tex === "none" ? "" : `<path d="${d}" fill="url(#nsd-${tex || "coil"})" opacity="${texOp}"/>`}<path d="${d}" fill="url(#nsd-hair)"/></g>`;
  }

  // Combed strands for straight hair: curves from the part out past the hairline, clipped to the hair.
  const STRANDS = {
    short: { from: [-6, -214], spread: [-90, 90], to: -118 },
    pony: { from: [0, -216], spread: [-95, 95], to: -112 },
    bun: { from: [0, -216], spread: [-95, 95], to: -112 },
    bob: { from: [6, -214], spread: [-100, 96], to: -104 },
    long: { from: [4, -214], spread: [-100, 96], to: -104 },
    braids: { from: [0, -216], spread: [-95, 95], to: -112 },
  };
  const BACK_STRANDS = { long: [-200, 18], bob: [-190, -58], braids: null, pony: null };
  function strandMarkup(H, style, hc, clipId, backClipId) {
    const st = STRANDS[style];
    let front = "", back = "";
    const dark = shade(hc, -0.45), light = shade(hc, luma(hc) > 0.3 ? 0.25 : 0.6);
    if (st) {
      const [px, py] = st.from, n = 15;
      let d1 = "", d2 = "";
      for (let i = 0; i <= n; i++) {
        const tx = st.spread[0] + (st.spread[1] - st.spread[0]) * (i / n), ty = st.to + Math.abs(tx) * 0.08;
        const cx = px + (tx - px) * 0.75, cy = py + 12;
        const d = `M${px + (i % 3) - 1},${py} Q${f1(cx)},${f1(cy)} ${f1(tx)},${f1(ty)} `;
        if (i % 2) d1 += d; else d2 += d;
      }
      front = `<g clip-path="url(#${clipId})" fill="none" stroke-linecap="round"><path d="${d1}" stroke="${dark}" stroke-opacity=".38" stroke-width="1.5"/><path d="${d2}" stroke="${light}" stroke-opacity=".16" stroke-width="1.3"/></g>`;
    }
    const bs = BACK_STRANDS[style];
    if (bs && H.back) {
      let d1 = "", d2 = "";
      for (let x = -76; x <= 76; x += 7) {
        const d = `M${f1(x * 0.55)},${bs[0]} C${f1(x * 1.05)},${bs[0] + 60} ${f1(x * 1.02)},${bs[1] - 40} ${f1(x * 0.98)},${bs[1]} `;
        if ((x / 7) % 2) d1 += d; else d2 += d;
      }
      back = `<g clip-path="url(#${backClipId})" fill="none"><path d="${d1}" stroke="${dark}" stroke-opacity=".32" stroke-width="1.6"/><path d="${d2}" stroke="${light}" stroke-opacity=".12" stroke-width="1.4"/></g>`;
    }
    return { front, back };
  }

  function headMarkup(sp) {
    const hc = sp.hairColor, female = sp.gender === "F", K = sp.skin, lip = K.lip;
    const H = HAIR[sp.hair] || HAIR.short;
    const face = FACE[female ? "F" : "M"];
    const n = ++headN, fc = `nsd-fc${n}`, hf = `nsd-hf${n}`, hb = `nsd-hb${n}`, sk = `nsd-sk${n}`;
    const brow = luma(hc) > 0.3 ? shade(hc, -0.3) : hc;
    // A little gray coming in at the temples (Dad).
    const temples = sp.gray ? `<g clip-path="url(#${hf})" opacity=".55" filter="url(#nsd-hairsoft)"><ellipse cx="-56" cy="-146" rx="7" ry="16" fill="#9a948d"/><ellipse cx="56" cy="-146" rx="7" ry="16" fill="#9a948d"/></g>` : "";
    const strands = strandMarkup(H, sp.hair, hc, hf, hb);
    // A soft sheen band across the crown, like light catching hair.
    const sheen = H.tex && H.tex !== "none" ? "" : `<path d="M-44,-176 C-30,-196 10,-204 38,-190" stroke="#fff" stroke-opacity="${luma(hc) > 0.3 ? 0.2 : 0.12}" stroke-width="8" fill="none" stroke-linecap="round" clip-path="url(#${hf})" filter="url(#nsd-hairsoft)"/>`;
    // Parts that change when a cap goes on are drawn twice and toggled.
    const twice = (fn) => {
      if (!H.cap) return fn(H);
      const a = fn(H), b = fn(Object.assign({}, H, H.cap));
      return a === b ? a : `<g class="hair-free">${a}</g><g class="hair-capped" style="display:none">${b}</g>`;
    };
    const back = twice((v) => (v.back ? hairPaths(v.back, hc, v.tex, v.op) + (v === H ? strands.back : "") + (v.backDeco ? v.backDeco(hc) : "") : ""));
    const front = twice((v) => hairPaths(v.front, hc, v.tex, v.op) + (v === H ? strands.front + sheen : "") + temples + (v.deco ? v.deco(K, hc, sk, hf) : ""));
    const beard = sp.beard ? `<path d="M-55,-112 C-54,-80 -36,-50 0,-46 C36,-50 54,-80 55,-112 C50,-96 44,-84 34,-82 C24,-90 12,-88 0,-86 C-12,-88 -24,-90 -34,-82 C-44,-84 -50,-96 -55,-112 Z" fill="${hc}" opacity=".55"/><path d="M-20,-79 C-10,-86 10,-86 20,-79 C12,-82 -12,-82 -20,-79 Z" fill="${hc}" opacity=".7"/>` : "";
    return `<defs><radialGradient id="${sk}"><stop offset="0" stop-color="${K.base}" stop-opacity=".9"/><stop offset=".6" stop-color="${K.base}" stop-opacity=".5"/><stop offset="1" stop-color="${K.base}" stop-opacity="0"/></radialGradient><clipPath id="${fc}"><path d="${face}"/></clipPath><clipPath id="${hf}"><path d="${H.front}"/></clipPath>${H.back ? `<clipPath id="${hb}"><path d="${H.back}"/></clipPath>` : ""}</defs>
      ${back}
      <g class="ears">${earMarkup(K)}</g>
      <path d="${face}" fill="${K.base}"/>
      <g clip-path="url(#${fc})">
        <path d="${face}" fill="url(#nsd-face)"/><path d="${face}" fill="url(#nsd-form)"/>
        ${blob("l", -12, -168, 28, 13, 0.16)}${blob("d", -55, -150, 9, 22, 0.14)}${blob("d", 55, -148, 12, 24, 0.24)}
        ${blob("l", -33, -106, 13, 7, 0.2, -15)}${blob("l", 37, -104, 9, 5, 0.06, 15)}
        ${blob("d", -45, -84, 9, 15, female ? 0.08 : 0.14)}${blob("d", 46, -84, 10, 16, female ? 0.16 : 0.22)}
        ${blob("w", -31, -97, 16, 11, female ? 0.26 : 0.15)}${blob("w", 31, -97, 16, 11, female ? 0.22 : 0.12)}
        ${blob("d", 40, -64, 15, 17, 0.24)}${blob("d", -40, -64, 13, 15, 0.12)}${blob("d", 0, -44, 24, 8, 0.3)}
        ${blob("l", -3, -56, 9, 5, 0.16)}${blob("w", 0, -56, 11, 6, 0.08)}
      </g>
      <path d="${face}" fill="none" stroke="#2a1208" stroke-opacity=".12" stroke-width="1.5"/>
      <g class="feat">
        ${blob("d", -21, -127, 18, 11, 0.16)}${blob("d", 21, -127, 18, 11, 0.22)}${blob("d", -10, -127, 6, 7, 0.16)}${blob("d", 10, -127, 6, 7, 0.2)}
        ${blob("l", -22, -138, 14, 4, 0.08)}${blob("d", -21, -111, 11, 3.5, 0.07)}${blob("d", 21, -111, 11, 3.5, 0.09)}
        <path d="M-14,-93 C-20,-87 -22,-80 -21,-73 M14,-93 C20,-87 22,-80 21,-73" stroke="#2a1208" stroke-opacity="${sp.gray || sp.parent ? 0.07 : 0.03}" stroke-width="2.5" fill="none"/>
        <g class="brows">${browMarkup(female, brow)}</g>
        ${eyeMarkup(-21, female, sp.eyes, K)}${eyeMarkup(21, female, sp.eyes, K)}
        ${noseMarkup(K)}
        ${beard}
        ${Object.keys(MOUTHS).map((m) => `<g class="mouth" data-m="${m}" ${m === "neutral" ? "" : 'style="display:none"'}><g transform="translate(0 -73) scale(${MOUTH_W[m]} 1.04) translate(0 73)">${MOUTHS[m](lip)}</g></g>`).join("")}
      </g>
      ${front}
      <path class="capshade" d="M-58,-150 C-30,-132 30,-132 58,-150 L58,-118 C30,-100 -30,-100 -58,-118 Z" fill="#000" opacity="0" filter="url(#nsd-soft3)"/>
      <g class="capslot" transform="translate(0 -150)"></g>`;
  }
  // How much wider than drawn each mouth is (real mouths reach about to the pupils).
  const MOUTH_W = { neutral: 1.22, smile: 1.13, smirk: 1.15, grin: 1.02, cheer: 1.06 };

  // A real neck: as wide as the jaw allows, with the muscles that run to the collarbone and the jaw's shadow.
  function neckMarkup(sp) {
    const K = sp.skin, w = sp.gender === "F" ? 25 : 31;
    const nk = `M${-w},-98 C${-w},-66 ${-w - 2},-36 ${-w - 9},-8 C-14,4 14,4 ${w + 9},-8 C${w + 2},-36 ${w},-66 ${w},-98 Z`;
    return `<path d="${nk}" fill="${K.base}"/><path d="${nk}" fill="url(#nsd-face)"/>
      <path d="M${-w - 2},-74 C-18,-48 18,-48 ${w + 2},-74 L${w + 2},-52 C18,-30 -18,-30 ${-w - 2},-52 Z" fill="#2a1208" opacity=".42" filter="url(#nsd-soft3)"/>
      <path d="M${-w + 4},-84 C-19,-52 -11,-26 -5,-9" stroke="#2a1208" stroke-opacity=".12" stroke-width="3" fill="none"/>
      <path d="M${-w + 8},-82 C-15,-52 -8,-28 -2,-12" stroke="#fff" stroke-opacity=".07" stroke-width="3" fill="none"/>
      <path d="M${w - 4},-84 C19,-52 11,-26 5,-9" stroke="#2a1208" stroke-opacity=".16" stroke-width="3" fill="none"/>
      ${sp.gender === "M" ? `${blob("l", -1, -36, 4.5, 7, 0.22)}${blob("d", 1.5, -28, 5, 3, 0.2)}` : ""}${blob("d", 0, -6, 7, 4, 0.3)}`;
  }

  function makePerson(bodies, sp, R) {
    const g = svg("g", { transform: `translate(${sp.x} ${sp.y}) scale(${sp.s})` }, bodies);
    const neck = neckMarkup(sp);
    // Shoulder fabric that follows the arm: drawn behind the torso so only the part outside it shows.
    const bc = sp.outfit.main;
    const bridges = { "-1": svg("path", { fill: shade(bc, 0.04) }, g), "1": svg("path", { fill: shade(bc, -0.24) }, g) };
    group(g, neck + torsoMarkup(sp));
    const head = group(g, headMarkup(sp));
    const P = {
      sp, g, head, bridges,
      feat: head.querySelector(".feat"), ears: head.querySelector(".ears"), brows: head.querySelector(".brows"),
      eyes: [...head.querySelectorAll(".eye")], irises: [...head.querySelectorAll(".iris")],
      mouths: [...head.querySelectorAll(".mouth")], capshade: head.querySelector(".capshade"), capslot: head.querySelector(".capslot"),
      expr: "neutral", blinks: [],
      hairFree: [...head.querySelectorAll(".hair-free")], hairCapped: [...head.querySelectorAll(".hair-capped")], capped: false,
    };
    for (let t = 0.6 + R() * 2; t < 60; t += 2.2 + R() * 3.4) P.blinks.push(t);
    return P;
  }

  // When a cap goes on, big hair squashes under it and buns disappear.
  function setCapped(P, on) {
    if (P.capped === on) return;
    P.capped = on;
    for (const e of P.hairFree) e.style.display = on ? "none" : "";
    for (const e of P.hairCapped) e.style.display = on ? "" : "none";
  }

  // The athlete as drawn from their saved look.
  function kidLook(look, gender) {
    return { hair: look.hair, hairColor: lookColor("hairColor", look.hairColor), eyes: lookColor("eyes", look.eyes), skin: skinOf(lookColor("skin", look.skin), gender === "F") };
  }
  const kidOutfit = (o) => ({ type: "letterman", main: o.hs1, trim: o.hs2, letter: o.hsShort.charAt(0).toUpperCase() });

  // Parents: skin tones on either side of yours (or the same), hair colors near yours, their own styles.
  function familyLooks(look, R) {
    const near = (list, id, d) => { const L = CG.LOOK[list], i = Math.max(0, L.findIndex((x) => x[0] === id)); return L[clamp(i + d, 0, L.length - 1)][2]; };
    const spread = R() < 0.4 ? 0 : 1, dir = R() < 0.5 ? -1 : 1;
    const hairStep = () => (R() < 0.5 ? 0 : R() < 0.5 ? -1 : 1);
    const eyes = lookColor("eyes", look.eyes);
    return {
      mom: { hair: ["long", "bob", "bun", "long"][Math.floor(R() * 4)], hairColor: near("hairColor", look.hairColor, hairStep()), eyes, skin: skinOf(near("skin", look.skin, -spread * dir), true) },
      dad: { hair: R() < 0.6 ? "short" : "buzz", hairColor: near("hairColor", look.hairColor, hairStep()), eyes: R() < 0.5 ? eyes : lookColor("eyes", "brown"), skin: skinOf(near("skin", look.skin, spread * dir), false) },
    };
  }

  // High school colors come from the school's name, so they stay the same all game.
  const HS_COLORS = [["#14305e", "#f2b707"], ["#6d1a2a", "#e9e4d6"], ["#1c4a33", "#f1c232"], ["#1f48a8", "#ffffff"], ["#1a1a1a", "#d4a017"], ["#45266f", "#f0c419"], ["#a8431a", "#f4f4f4"], ["#9e1b25", "#c9ced6"]];
  const hsColors = (name) => HS_COLORS[hash(name || "x") % HS_COLORS.length];
  const hsShortName = (name) => (name || "Central").replace(/\b(high school|high|h\.?s\.?|school|secondary|senior)\b\.?/gi, "").replace(/\s+/g, " ").trim() || name || "Central";

  // Head-and-shoulders portrait (SVG markup) of a player, for the builder and the player card.
  // Each portrait gets its own ids so several can share a page with the broadcast.
  let portraitN = 0;
  // crop "head" frames just the face, for round avatars.
  function portrait(p, crop) {
    const look = CG.lookOf(p), gender = p.gender || "M";
    const [hs1, hs2] = hsColors(p.hsName);
    const sp = Object.assign({ x: 0, y: 0, s: 1, wf: gender === "F" ? 0.9 : 1, gender, outfit: { type: "letterman", main: hs1, trim: hs2, letter: hsShortName(p.hsName).charAt(0).toUpperCase() } }, kidLook(look, gender));
    const neck = neckMarkup(sp);
    const id = `pt${++portraitN}-`;
    const body = `<defs>${PERSON_DEFS}</defs>${neck}${torsoMarkup(sp)}<g>${headMarkup(sp)}</g>`.replace(/nsd-/g, id);
    return `<svg class="portrait" viewBox="${crop === "head" ? "-112 -258 224 224" : "-150 -268 300 300"}" aria-hidden="true">${body}</svg>`;
  }

  function posePerson(P, st, t) {
    P.head.setAttribute("transform", `rotate(${f1(st.tilt || 0)} 0 -60)`);
    const gx = st.gaze ? st.gaze.x : 0, gy = st.gaze ? st.gaze.y : 0;
    P.feat.setAttribute("transform", `translate(${f1(gx * 3)} ${f1(gy * 1.2)})`);
    P.ears.setAttribute("transform", `translate(${f1(-gx * 1.6)} 0)`);
    for (const ir of P.irises) ir.setAttribute("transform", `translate(${f1(gx * 3.8)} ${f1(gy * 2.1)})`);
    let sy = 1;
    for (const b of P.blinks) if (t >= b && t < b + 0.15) sy = 1 - Math.sin(Math.PI * (t - b) / 0.15) * 0.92;
    if (st.squint) sy = Math.min(sy, 0.72);
    for (const e of P.eyes) e.setAttribute("transform", `translate(${e.dataset.x} -122) scale(1 ${sy.toFixed(3)})`);
    const ex = st.expr || "neutral";
    if (ex !== P.expr) {
      for (const m of P.mouths) m.style.display = m.dataset.m === ex ? "" : "none";
      P.brows.setAttribute("transform", ex === "grin" || ex === "cheer" ? "translate(0 -4)" : ex === "smirk" ? "translate(0 -2) rotate(-3 20 -140)" : "");
      P.expr = ex;
    }
  }

  // Hands are drawn pointing down their local +y axis, wrist at the origin.
  function handMarkup(m, K) {
    const mx = (v) => f1(v * m);
    // back of the hand + four fingers (pinky on the outside), knuckles, nails
    const hand = `M${mx(-19)},0 C${mx(-24)},16 ${mx(-27)},32 ${mx(-26)},46 L${mx(-25)},68 C${mx(-25)},77 ${mx(-17)},78 ${mx(-16)},70 L${mx(-15)},55 L${mx(-14)},80 C${mx(-13)},89 ${mx(-3)},89 ${mx(-3)},80 L${mx(-3)},57 L${mx(-2)},84 C${mx(-1)},93 ${mx(10)},93 ${mx(10)},84 L${mx(10)},56 L${mx(11)},79 C${mx(12)},88 ${mx(22)},88 ${mx(22)},79 L${mx(22)},50 C${mx(24)},36 ${mx(22)},16 ${mx(19)},0 Z`;
    const fist = "M-24,0 C-28,20 -27,44 -18,56 C-9,64 9,64 18,56 C27,44 28,20 24,0 C14,-6 -14,-6 -24,0 Z";
    return `<g class="h-open"><path d="${hand}" fill="${K.base}" stroke="${K.shade}" stroke-width="1.6" stroke-linejoin="round"/><path d="${hand}" fill="url(#nsd-face)"/>
        <path d="M${mx(-19)},46 Q${mx(-9)},51 ${mx(3)},50 Q${mx(13)},50 ${mx(21)},46" stroke="#000" stroke-opacity=".12" stroke-width="2" fill="none"/>
        <path d="M${mx(-14)},18 L${mx(-15)},44 M${mx(-3)},16 L${mx(-3)},46 M${mx(9)},16 L${mx(10)},46" stroke="#fff" stroke-opacity=".07" stroke-width="3" stroke-linecap="round"/>
        <g fill="${K.nail}" opacity=".55"><ellipse cx="${mx(-8.5)}" cy="81" rx="3.6" ry="4.5"/><ellipse cx="${mx(4)}" cy="85" rx="3.8" ry="4.8"/><ellipse cx="${mx(16.5)}" cy="80" rx="3.4" ry="4.4"/></g>
        <path d="M${mx(18)},8 C${mx(32)},16 ${mx(40)},34 ${mx(35)},50 C${mx(32)},57 ${mx(24)},53 ${mx(22)},44 C${mx(21)},34 ${mx(19)},22 ${mx(17)},14 Z" fill="${K.base}" stroke="${K.shade}" stroke-width="1.6"/>
        <path d="M${mx(18)},8 C${mx(32)},16 ${mx(40)},34 ${mx(35)},50 C${mx(32)},57 ${mx(24)},53 ${mx(22)},44 Z" fill="#000" opacity=".1"/></g>
      <g class="h-fist" style="display:none"><path d="${fist}" fill="${K.base}"/><path d="${fist}" fill="url(#nsd-face)"/>
        <path d="M-18,52 Q-12,60 -6,53 Q0,61 6,53 Q12,60 18,52" stroke="#000" stroke-opacity=".2" stroke-width="2" fill="none"/>
        <path d="M${-20 * m},30 C${-6 * m},25 ${10 * m},30 ${18 * m},41" stroke="${K.shade}" stroke-width="10" stroke-linecap="round" fill="none"/></g>`;
  }

  function makeArm(parent, P, side, look) {
    const sp = P.sp, sc = sp.s;
    const g = svg("g", { class: "nsd-arm" }, parent);
    const part = (fill, outline) => svg("path", outline ? { fill, stroke: shade(fill, -0.32), "stroke-width": 1.6, "stroke-linejoin": "round" } : { fill }, g);
    const arm = {
      P, side, look, g, sc,
      f: part(look.fore, true), fd: part("rgba(0,0,0,.2)"), fh: part(`rgba(255,255,255,${look.sheen || 0.08})`),
      u: part(look.upper, true), ud: part("rgba(0,0,0,.2)"), uh: part(`rgba(255,255,255,${look.sheen || 0.08})`),
      S: { x: sp.x + side * 138 * sp.wf * sc, y: sp.y + 46 * sc, z: 0 },
      bridge: P.bridges[side],
      a: 184 * sc, b: 158 * sc, L: 88 * sc, pole: { x: side, y: 0.5, z: -0.6 }, z: 110,
    };
    if (look.creases) arm.creases = svg("path", { fill: "none", stroke: "#000", "stroke-opacity": 0.2, "stroke-width": 3 * sc, "stroke-linecap": "round" }, g);
    if (look.cuff) {
      arm.cuff = svg("path", { fill: look.cuff[0], stroke: shade(look.cuff[0], -0.4), "stroke-width": 1.5 }, g);
      arm.stripe = svg("path", { fill: look.cuff[1] }, g);
      arm.stripe2 = svg("path", { fill: look.cuff[1] }, g);
    }
    arm.hand = group(g, handMarkup(-side, sp.skin));
    arm.shadow = svg("ellipse", { rx: 46 * sc, ry: 10 * sc, fill: "url(#nsd-soft)", opacity: 0 }, parent.parentNode.querySelector(".shadows"));
    arm.open = arm.hand.querySelector(".h-open");
    arm.fistEl = arm.hand.querySelector(".h-fist");
    arm.isFist = false;
    return arm;
  }

  // A tapered capsule from A (width wa) to B (width wb).
  function capsule(A, B, wa, wb) {
    const dx = B.x - A.x, dy = B.y - A.y, l = Math.hypot(dx, dy) || 0.001;
    const nx = -dy / l, ny = dx / l, ra = wa / 2, rb = wb / 2;
    return `M${f1(A.x + nx * ra)},${f1(A.y + ny * ra)} L${f1(B.x + nx * rb)},${f1(B.y + ny * rb)} A${f1(rb)},${f1(rb)} 0 0 0 ${f1(B.x - nx * rb)},${f1(B.y - ny * rb)} L${f1(A.x - nx * ra)},${f1(A.y - ny * ra)} A${f1(ra)},${f1(ra)} 0 0 0 ${f1(A.x + nx * ra)},${f1(A.y + ny * ra)} Z`;
  }
  // A limb from A (width wa) to B (width wb) with a muscle swell: widest around t = at, rounded at both ends.
  function limb(A, B, wa, wb, bulge, at) {
    const dx = B.x - A.x, dy = B.y - A.y, l = Math.hypot(dx, dy) || 0.001;
    const ux = dx / l, uy = dy / l, nx = -uy, ny = ux, N = 6, L = [], Rt = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, w = (wa + (wb - wa) * t) / 2 * (1 + bulge * Math.exp(-(((t - at) / 0.3) ** 2)));
      const cx = A.x + dx * t, cy = A.y + dy * t;
      L.push({ x: cx + nx * w, y: cy + ny * w }); Rt.push({ x: cx - nx * w, y: cy - ny * w });
    }
    const P = (p) => `${f1(p.x)},${f1(p.y)}`, mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    const side = (pts) => { let d = ` L${P(mid(pts[0], pts[1]))}`; for (let i = 1; i < pts.length - 1; i++) d += ` Q${P(pts[i])} ${P(mid(pts[i], pts[i + 1]))}`; return d + ` L${P(pts[pts.length - 1])}`; };
    const ra = wa / 2, rb = wb / 2, RR = Rt.slice().reverse();
    return `M${P(L[0])}${side(L)} A${f1(rb)},${f1(rb)} 0 0 0 ${P(Rt[N])}${side(RR)} A${f1(ra)},${f1(ra)} 0 0 0 ${P(L[0])} Z`;
  }
  // A limb segment: base shape, a shadow side and a highlight side so it reads as round.
  function segment(base, dark, lite, A, B, wa, wb, bulge, at) {
    wa *= A.s; wb *= B.s;
    base.setAttribute("d", limb(A, B, wa, wb, bulge || 0, at || 0.3));
    const dx = B.x - A.x, dy = B.y - A.y, l = Math.hypot(dx, dy) || 1;
    let nx = -dy / l, ny = dx / l;
    if (nx + ny > 0) { nx = -nx; ny = -ny; } // toward the key light (upper left)
    const off = (k) => ({ a: { x: A.x + nx * wa * k, y: A.y + ny * wa * k }, b: { x: B.x + nx * wb * k, y: B.y + ny * wb * k } });
    const d = off(-0.24), h = off(0.18);
    dark.setAttribute("d", limb(d.a, d.b, wa * 0.5, wb * 0.5, bulge || 0, at || 0.3));
    lite.setAttribute("d", limb(h.a, h.b, wa * 0.4, wb * 0.4, bulge || 0, at || 0.3));
  }

  // The shoulder line (neck to the arm's near edge) and the flank (far edge down to the ribs), in the person's own coordinates.
  function shoulder(arm, s2, e2, ts) {
    const sp = arm.P.sp, sc = arm.sc, side = arm.side;
    const loc = (p) => ({ x: (p.x - sp.x) / sc, y: (p.y - sp.y) / sc });
    const s = loc(s2), e = loc(e2);
    const dl = Math.hypot(e.x - s.x, e.y - s.y) || 1, ux = (e.x - s.x) / dl, uy = (e.y - s.y) / dl;
    const r = (ts * s2.s) / sc / 2;
    const m = { x: s.x + ux * r * 1.1, y: s.y + uy * r * 1.1 };
    const pa = { x: m.x - uy * r, y: m.y + ux * r }, pb = { x: m.x + uy * r, y: m.y - ux * r };
    const N = { x: side * 56 * sp.wf, y: -10 }, A = { x: side * 146 * sp.wf, y: 132 }, I = { x: side * 90 * sp.wf, y: 64 };
    const d2 = (p) => (p.x - N.x) ** 2 + (p.y - N.y) ** 2;
    const [E1, E2] = d2(pa) < d2(pb) ? [pa, pb] : [pb, pa];
    const k1 = Math.sqrt(d2(E1)) * 0.42, k2 = Math.hypot(A.x - E2.x, A.y - E2.y) * 0.42;
    arm.bridge.setAttribute("d", `M${f1(N.x)},${f1(N.y)} C${f1(N.x + side * k1)},${f1(N.y)} ${f1(E1.x - ux * k1)},${f1(E1.y - uy * k1)} ${f1(E1.x)},${f1(E1.y)} L${f1(E2.x)},${f1(E2.y)} C${f1(E2.x - ux * k2)},${f1(E2.y - uy * k2)} ${f1(A.x)},${f1(A.y - k2)} ${f1(A.x)},${f1(A.y)} L${f1(I.x)},${f1(I.y)} Z`);
  }

  // Pose an arm so its hand's grip point lands on Gs (screen x, y + depth z).
  function poseArm(arm, Gs, fist) {
    const T = unproj(Gs);
    const up = clamp((arm.S.y - T.y) / 220, 0, 1);
    const pole = { x: arm.side * lerp(0.55, 1, up), y: lerp(1, 0.2, up), z: -0.35 };
    const { E, G } = ik(arm.S, T, arm.a, arm.b + 0.42 * arm.L, pole);
    const dl = Math.hypot(G.x - E.x, G.y - E.y, G.z - E.z) || 1;
    const Wr = { x: E.x + (G.x - E.x) / dl * arm.b, y: E.y + (G.y - E.y) / dl * arm.b, z: E.z + (G.z - E.z) / dl * arm.b };
    const s2 = proj(arm.S), e2 = proj(E), w2 = proj(Wr), g2 = proj(G);
    const [ts, te, tw] = arm.look.thick.map((v) => v * arm.sc);
    // Forearms swell just below the elbow and narrow to the wrist; upper arms carry the shoulder and biceps.
    segment(arm.f, arm.fd, arm.fh, e2, w2, te * 0.97, tw * 0.94, arm.look.bulge ? arm.look.bulge[1] : 0.16, 0.22);
    segment(arm.u, arm.ud, arm.uh, s2, e2, ts, te, arm.look.bulge ? arm.look.bulge[0] : 0.1, 0.32);
    shoulder(arm, s2, e2, ts);
    if (arm.creases) {
      // Fabric bunches on the inside of the elbow: more creases the more it bends.
      const ux = (s2.x - e2.x), uy = (s2.y - e2.y), ul = Math.hypot(ux, uy) || 1, fx = w2.x - e2.x, fy = w2.y - e2.y, fl = Math.hypot(fx, fy) || 1;
      const bend = clamp(1 - Math.acos(clamp((ux * fx + uy * fy) / (ul * fl), -1, 1)) / Math.PI, 0.15, 1);
      const w = te * e2.s * 0.5;
      let d = "";
      [[ux / ul, uy / ul, 0.55], [ux / ul, uy / ul, 1.1], [fx / fl, fy / fl, 0.6]].forEach(([dx, dy, k], i) => {
        const nx = -dy, ny = dx, c = { x: e2.x + dx * w * k, y: e2.y + dy * w * k }, span = w * (0.55 + 0.25 * bend) * (i === 1 ? 0.7 : 1);
        d += `M${f1(c.x - nx * span)},${f1(c.y - ny * span)} Q${f1(c.x + dx * w * 0.35 * bend)},${f1(c.y + dy * w * 0.35 * bend)} ${f1(c.x + nx * span)},${f1(c.y + ny * span)} `;
      });
      arm.creases.setAttribute("d", d);
      arm.creases.setAttribute("stroke-opacity", (0.1 + 0.14 * bend).toFixed(2));
    }
    const hx = g2.x - w2.x, hy = g2.y - w2.y, hl = Math.hypot(hx, hy) || 1;
    const ang = Math.atan2(hy, hx) * 180 / Math.PI - 90;
    const k = w2.s * arm.sc, fs = clamp(hl / (0.42 * arm.L * w2.s), 0.5, 1.05);
    arm.hand.setAttribute("transform", `translate(${f1(w2.x)} ${f1(w2.y)}) rotate(${f1(ang)}) scale(${k.toFixed(3)} ${(k * fs).toFixed(3)})`);
    if (arm.cuff) {
      const fx = w2.x - e2.x, fy = w2.y - e2.y, fl = Math.hypot(fx, fy) || 1, ux = fx / fl, uy = fy / fl;
      const cw = tw * w2.s + 3, len = 26 * k;
      const at = (f) => ({ x: w2.x - ux * len * f, y: w2.y - uy * len * f });
      arm.cuff.setAttribute("d", capsule(at(1), at(-0.05), cw, cw * 0.92));
      arm.stripe.setAttribute("d", capsule(at(0.72), at(0.6), cw * 0.99, cw * 0.98));
      arm.stripe2.setAttribute("d", capsule(at(0.46), at(0.34), cw * 0.98, cw * 0.97));
    }
    if (!!fist !== arm.isFist) {
      arm.isFist = !!fist;
      arm.open.style.display = fist ? "none" : "";
      arm.fistEl.style.display = fist ? "" : "none";
    }
    arm.z = Gs.z;
    arm.grip = g2;
    const near = clamp(1 - Math.abs(g2.y - 728) / 46, 0, 1);
    arm.shadow.setAttribute("cx", f1(g2.x - 6)); arm.shadow.setAttribute("cy", "742"); arm.shadow.setAttribute("opacity", (near * 0.85).toFixed(2));
  }

  // A structured cap, front on, bill toward the camera. Origin = center of the crown's base.
  function capMarkup(s) {
    const col = hex(s.color, "#333333");
    const light = luma(col) > 0.72;
    const logo = light ? s.logo : (s.logoDark || s.logo);
    const crown = "M-64,0 C-66,-36 -46,-66 0,-66 C46,-66 66,-36 64,0 Z";
    const bill = "M-64,-3 C-40,6 40,6 64,-3 C60,26 -60,26 -64,-3 Z";
    return `<g transform="scale(1.08)"><path d="${crown}" fill="${col}"/><path d="${crown}" fill="url(#nsd-cap-x)"/>
      <path d="M-6,-65 C-28,-60 -46,-38 -52,-2 M6,-65 C28,-60 46,-38 52,-2" stroke="#000" stroke-opacity=".28" stroke-width="1.6" fill="none"/>
      <circle cx="-41" cy="-40" r="2.4" fill="#000" fill-opacity=".35"/><circle cx="41" cy="-40" r="2.4" fill="#000" fill-opacity=".35"/>
      <image href="${esc(logo)}" x="-31" y="-58" width="62" height="49" preserveAspectRatio="xMidYMid meet"/>
      <path d="${crown}" fill="url(#nsd-cap-y)"/>
      <ellipse cx="0" cy="-65.5" rx="7.5" ry="3.4" fill="${shade(col, -0.25)}"/>
      <g class="bill-top"><path d="${bill}" fill="${shade(col, -0.1)}"/><path d="${bill}" fill="url(#nsd-cap-x)" opacity=".7"/>
        <path d="M-54,4 C-34,15 34,15 54,4 M-58,8 C-36,21 36,21 58,8" stroke="#fff" stroke-opacity=".2" stroke-width="1.2" stroke-dasharray="3 3" fill="none"/>
        <path d="M-64,-3 C-40,6 40,6 64,-3" stroke="#000" stroke-opacity=".38" stroke-width="2.4" fill="none"/></g>
      <g class="bill-eye" style="display:none">
        <path d="M-67,-4 C-40,4 40,4 67,-4 C62,10 36,17 0,18 C-36,17 -62,10 -67,-4 Z" fill="${shade(col, -0.55)}"/>
        <path d="M-67,-4 C-40,4 40,4 67,-4 C64,1 40,8.5 0,9 C-40,8.5 -64,1 -67,-4 Z" fill="${shade(col, -0.05)}"/><path d="M-67,-4 C-40,4 40,4 67,-4 C64,1 40,8.5 0,9 C-40,8.5 -64,1 -67,-4 Z" fill="url(#nsd-cap-x)" opacity=".6"/>
        <path d="M-60,8 C-34,16 34,16 60,8" stroke="#fff" stroke-opacity=".1" stroke-width="1.2" fill="none"/></g></g>`;
  }

  // ================= THE SCENE =================
  // Gradients, patterns and filters a person needs (shared by the broadcast and the builder portrait).
  const PERSON_DEFS = `<linearGradient id="nsd-face" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".13"/><stop offset=".42" stop-color="#fff" stop-opacity="0"/><stop offset=".72" stop-color="#000" stop-opacity=".07"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>
<linearGradient id="nsd-torso" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".1"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".4"/></linearGradient>
<linearGradient id="nsd-torso-v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset=".5" stop-color="#000" stop-opacity=".06"/><stop offset=".82" stop-color="#000" stop-opacity=".5"/></linearGradient>
<linearGradient id="nsd-hair" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient>
<clipPath id="nsd-eyeL"><path d="${eyePath(1)}"/></clipPath><clipPath id="nsd-eyeR"><path d="${eyePath(-1)}"/></clipPath>
<radialGradient id="nsd-bd"><stop offset="0" stop-color="#2a1208" stop-opacity=".9"/><stop offset=".5" stop-color="#2a1208" stop-opacity=".45"/><stop offset="1" stop-color="#2a1208" stop-opacity="0"/></radialGradient>
<radialGradient id="nsd-bl"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".5" stop-color="#fff" stop-opacity=".4"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<radialGradient id="nsd-bw"><stop offset="0" stop-color="#d4405a" stop-opacity=".9"/><stop offset=".5" stop-color="#d4405a" stop-opacity=".4"/><stop offset="1" stop-color="#d4405a" stop-opacity="0"/></radialGradient>
<radialGradient id="nsd-form" cx=".42" cy=".4" r=".62"><stop offset=".55" stop-color="#2a1208" stop-opacity="0"/><stop offset=".85" stop-color="#2a1208" stop-opacity=".14"/><stop offset="1" stop-color="#2a1208" stop-opacity=".34"/></radialGradient>
<radialGradient id="nsd-sclera" cx=".5" cy=".6" r=".62"><stop offset="0" stop-color="#f3eee8"/><stop offset=".65" stop-color="#e2d8ce"/><stop offset="1" stop-color="#ad9b8e"/></radialGradient>
<linearGradient id="nsd-lidsh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1208" stop-opacity=".6"/><stop offset=".45" stop-color="#2a1208" stop-opacity="0"/></linearGradient>
<radialGradient id="nsd-iris"><stop offset="0" stop-color="#000" stop-opacity=".3"/><stop offset=".4" stop-color="#000" stop-opacity="0"/><stop offset=".7" stop-color="#fff" stop-opacity=".14"/><stop offset=".86" stop-color="#000" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity=".75"/></radialGradient>
<radialGradient id="nsd-tip" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".1"/><stop offset=".6" stop-color="#2a1208" stop-opacity="0"/><stop offset="1" stop-color="#2a1208" stop-opacity=".22"/></radialGradient>
<filter id="nsd-soft3" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3"/></filter>
<filter id="nsd-hairsoft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="0.9"/></filter>
<pattern id="nsd-coil" width="11" height="10" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="2" r=".9" fill="#fff" fill-opacity=".07"/><circle cx="6" cy="1" r=".8" fill="#000" fill-opacity=".22"/><circle cx="9" cy="5.5" r="1" fill="#000" fill-opacity=".2"/><circle cx="4" cy="6" r=".8" fill="#fff" fill-opacity=".06"/><circle cx="2.5" cy="8.5" r=".9" fill="#000" fill-opacity=".18"/><circle cx="7.5" cy="8.8" r=".7" fill="#fff" fill-opacity=".05"/></pattern>
<pattern id="nsd-curl" width="12" height="11" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="2.6" fill="none" stroke="#fff" stroke-opacity=".08" stroke-width="1.4"/><circle cx="9" cy="8.5" r="2.6" fill="none" stroke="#000" stroke-opacity=".3" stroke-width="1.4"/></pattern>
<pattern id="nsd-wool" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0,6 L6,0" stroke="#fff" stroke-opacity=".035" stroke-width="2"/><path d="M0,0 L6,6" stroke="#000" stroke-opacity=".06" stroke-width="1.5"/></pattern>`;

  function defsMarkup(o) {
    return `<defs>
      ${PERSON_DEFS}
      <linearGradient id="nsd-cap-x" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".4"/><stop offset=".22" stop-color="#fff" stop-opacity=".12"/><stop offset=".5" stop-color="#fff" stop-opacity=".03"/><stop offset=".8" stop-color="#000" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></linearGradient>
      <linearGradient id="nsd-cap-y" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".16"/></linearGradient>
      <radialGradient id="nsd-soft"><stop offset="0" stop-color="#000" stop-opacity=".6"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
      <linearGradient id="nsd-clothtop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(o.cloth, 0.1)}"/><stop offset="1" stop-color="${shade(o.cloth, -0.05)}"/></linearGradient>
      <linearGradient id="nsd-folds" gradientUnits="userSpaceOnUse" x1="0" x2="120" spreadMethod="reflect"><stop offset="0" stop-color="#000" stop-opacity=".32"/><stop offset=".5" stop-color="#fff" stop-opacity=".05"/><stop offset="1" stop-color="#000" stop-opacity=".08"/></linearGradient>
      <linearGradient id="nsd-skirtv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".45"/><stop offset=".12" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".4"/></linearGradient>
      <linearGradient id="nsd-metal" x1="0" x2="1"><stop offset="0" stop-color="#555"/><stop offset=".4" stop-color="#cfd3d8"/><stop offset="1" stop-color="#3a3d42"/></linearGradient>
      <radialGradient id="nsd-mesh" cx=".35" cy=".35"><stop offset="0" stop-color="#9aa0a8"/><stop offset=".6" stop-color="#3a3d42"/><stop offset="1" stop-color="#16181b"/></radialGradient>
    </defs>`;
  }

  function backgroundMarkup(o) {
    const short = esc(o.hsShort.toUpperCase());
    const fs = Math.min(34, Math.floor(232 / Math.max(1, o.hsShort.length * 0.55)));
    const banner = (x, l1, l2, l3) => `<g transform="translate(${x} 36)">
        <path d="M0,0 H150 V250 L75,290 L0,250 Z" fill="${o.hs1}"/><path d="M9,9 H141 V244 L75,278 L9,244 Z" fill="none" stroke="${o.hs2}" stroke-width="4"/>
        <g font-family="Oswald, Impact, sans-serif" text-anchor="middle" fill="${o.hs2}">
          <text x="75" y="62" font-size="${Math.min(26, Math.floor(200 / Math.max(1, o.hsShort.length * 0.6)))}" font-weight="700">${short}</text>
          <text x="75" y="104" font-size="17" fill="#fff" letter-spacing="1">${l1}</text>
          <text x="75" y="150" font-size="22" font-weight="700" fill="#fff">${l2}</text>
          <text x="75" y="200" font-size="18" letter-spacing="1">${l3}</text></g>
        <path d="M0,0 H150 V250 L75,290 L0,250 Z" fill="url(#nsd-bfold)"/></g>`;
    return `<defs>
        <linearGradient id="nsd-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a2030"/><stop offset=".5" stop-color="#2b3344"/><stop offset="1" stop-color="#1a1f2a"/></linearGradient>
        <pattern id="nsd-block" width="120" height="50" patternUnits="userSpaceOnUse"><path d="M0,1 H120 M0,26 H120 M60,1 V26 M0,26 V50 M120,26 V50" stroke="#000" stroke-opacity=".3" stroke-width="2.5" fill="none"/><path d="M0,3.5 H120 M0,28.5 H120" stroke="#fff" stroke-opacity=".035" stroke-width="2" fill="none"/></pattern>
        <radialGradient id="nsd-ceil"><stop offset="0" stop-color="#fff4dc" stop-opacity=".55"/><stop offset=".35" stop-color="#fff4dc" stop-opacity=".12"/><stop offset="1" stop-color="#fff4dc" stop-opacity="0"/></radialGradient>
        <pattern id="nsd-sr" width="260" height="150" patternUnits="userSpaceOnUse" patternTransform="translate(36 30)">
          <g font-family="Oswald, Impact, sans-serif" text-anchor="middle">
            <text x="65" y="48" font-size="${fs}" font-weight="700" fill="${o.hs1}">${short}</text>
            <text x="65" y="68" font-size="12" letter-spacing="5" fill="#6b7280">ATHLETICS</text>
            <text x="195" y="123" font-size="22" font-weight="600" fill="#1f2937" letter-spacing="2">SIGNING DAY</text>
            <text x="195" y="141" font-size="12" letter-spacing="5" fill="${o.hs1}">${o.year}</text></g></pattern>
        <linearGradient id="nsd-vinyl" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".25"/><stop offset=".07" stop-color="#000" stop-opacity=".03"/><stop offset=".28" stop-color="#fff" stop-opacity=".07"/><stop offset=".45" stop-color="#000" stop-opacity=".05"/><stop offset=".63" stop-color="#fff" stop-opacity=".05"/><stop offset=".86" stop-color="#000" stop-opacity=".07"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></linearGradient>
        <radialGradient id="nsd-backlight" cx=".5" cy=".38" r=".62"><stop offset="0" stop-color="#fff" stop-opacity=".06"/><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".42"/></radialGradient>
        <linearGradient id="nsd-bfold" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".3"/><stop offset=".3" stop-color="#fff" stop-opacity=".08"/><stop offset=".7" stop-color="#000" stop-opacity=".05"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient>
        <filter id="nsd-blur12" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="12"/></filter>
        <filter id="nsd-blur30" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="30"/></filter>
      </defs>
      <rect x="-200" y="-200" width="2000" height="1300" fill="url(#nsd-wall)"/>
      <rect x="-200" y="-200" width="2000" height="1300" fill="url(#nsd-block)"/>
      <ellipse cx="250" cy="0" rx="330" ry="120" fill="url(#nsd-ceil)"/><ellipse cx="800" cy="-20" rx="380" ry="130" fill="url(#nsd-ceil)"/><ellipse cx="1350" cy="0" rx="330" ry="120" fill="url(#nsd-ceil)"/>
      ${banner(30, esc(o.sportName.toUpperCase()), "DISTRICT", "CHAMPIONS")}
      ${banner(1420, esc(o.sportName.toUpperCase()), "STATE", "QUALIFIERS")}
      <g transform="translate(105 420)"><circle r="44" fill="#d8d6cf" stroke="#30343b" stroke-width="7"/><circle r="36" fill="#f6f4ee"/>
        ${Array.from({ length: 12 }, (_, i) => `<rect x="-1.5" y="-34" width="3" height="${i % 3 ? 5 : 9}" fill="#333" transform="rotate(${i * 30})"/>`).join("")}
        <line x1="0" y1="0" x2="0" y2="-22" stroke="#222" stroke-width="4" stroke-linecap="round" transform="rotate(302)"/><line x1="0" y1="0" x2="0" y2="-30" stroke="#222" stroke-width="3" stroke-linecap="round" transform="rotate(24)"/></g>
      <g transform="translate(1470 410)"><rect x="-44" y="-17" width="88" height="34" rx="3" fill="#151515" stroke="#444" stroke-width="2"/><text y="9" text-anchor="middle" font-family="Oswald, Impact, sans-serif" font-size="24" font-weight="700" fill="#ff3b30" letter-spacing="3">EXIT</text><ellipse rx="90" ry="40" fill="#ff3b30" opacity=".08"/></g>
      <rect x="250" y="58" width="1128" height="780" fill="#000" opacity=".45" filter="url(#nsd-blur12)"/>
      <rect x="236" y="48" width="1128" height="800" fill="#f2f3f5"/>
      <rect x="236" y="48" width="1128" height="800" fill="url(#nsd-sr)"/>
      <rect x="236" y="48" width="1128" height="800" fill="url(#nsd-vinyl)"/>
      <g filter="url(#nsd-blur30)" fill="#000" opacity=".2"><ellipse cx="868" cy="600" rx="215" ry="250"/><ellipse cx="846" cy="350" rx="74" ry="96"/>
        <ellipse cx="430" cy="620" rx="175" ry="230"/><ellipse cx="420" cy="380" rx="70" ry="90"/><ellipse cx="1296" cy="620" rx="185" ry="230"/><ellipse cx="1290" cy="380" rx="70" ry="90"/></g>
      <rect x="236" y="48" width="1128" height="800" fill="url(#nsd-backlight)"/>
      <rect x="226" y="38" width="1148" height="11" rx="3" fill="#3a3f4a"/><rect x="226" y="38" width="10" height="820" fill="#3a3f4a"/><rect x="1364" y="38" width="10" height="820" fill="#3a3f4a"/>`;
  }

  function tableMarkup(o) {
    const fs = Math.min(54, Math.floor(1000 / Math.max(1, (o.hsShort.length + 10) * 0.6)));
    return `<polygon points="110,690 1490,690 1560,754 40,754" fill="url(#nsd-clothtop)"/>
      <polygon points="110,690 1490,690 1500,700 100,700" fill="#000" opacity=".25"/>
      <rect x="40" y="754" width="1520" height="260" fill="${o.cloth}"/>
      <rect x="40" y="754" width="1520" height="260" fill="url(#nsd-folds)"/>
      <rect x="40" y="754" width="1520" height="260" fill="url(#nsd-skirtv)"/>
      <line x1="40" y1="754" x2="1560" y2="754" stroke="#fff" stroke-opacity=".14" stroke-width="2"/>
      <rect x="40" y="790" width="1520" height="8" fill="${o.hs2}" opacity=".85"/>
      <text x="800" y="868" text-anchor="middle" font-family="Oswald, Impact, sans-serif" font-weight="700" font-size="${fs}" letter-spacing="8" fill="${o.hs2}" opacity=".9">${esc(o.hsShort.toUpperCase())} ATHLETICS</text>`;
  }

  function micsMarkup() {
    // A cluster of station mics on a little desk stand behind the middle cap.
    return `<ellipse cx="800" cy="714" rx="40" ry="8" fill="url(#nsd-soft)"/>
      <rect x="772" y="700" width="56" height="12" rx="5" fill="#15171a"/>
      <path d="M800,704 C800,660 790,620 768,566 M800,704 C800,650 800,610 801,556 M800,704 C800,660 812,620 834,568" stroke="#1d2024" stroke-width="7" fill="none" stroke-linecap="round"/>
      <g transform="rotate(-22 766 560)"><rect x="758" y="530" width="16" height="36" rx="5" fill="#222"/><rect x="752" y="494" width="28" height="44" rx="13" fill="url(#nsd-mesh)"/>
        <g transform="translate(766 584)"><rect x="-17" y="-14" width="34" height="28" rx="3" fill="#f5f5f5"/><rect x="-17" y="-14" width="34" height="9" fill="#1b4f9c"/><text y="11" text-anchor="middle" font-family="Oswald, Impact, sans-serif" font-weight="700" font-size="15" fill="#1b4f9c">11</text></g></g>
      <g><rect x="793" y="518" width="16" height="38" rx="5" fill="#222"/><rect x="787" y="480" width="28" height="46" rx="13" fill="url(#nsd-mesh)"/><circle cx="801" cy="536" r="2.5" fill="#d33"/>
        <g transform="translate(801 574)"><rect x="-19" y="-14" width="38" height="28" rx="3" fill="#c8102e"/><text y="7" text-anchor="middle" font-family="Oswald, Impact, sans-serif" font-weight="700" font-size="14" fill="#fff" letter-spacing="1">CGN</text></g></g>
      <g transform="rotate(20 836 562)"><rect x="828" y="532" width="16" height="36" rx="5" fill="#222"/><rect x="822" y="496" width="28" height="44" rx="13" fill="url(#nsd-mesh)"/>
        <g transform="translate(836 586)"><rect x="-17" y="-14" width="34" height="28" rx="3" fill="#ffc400"/><text y="7" text-anchor="middle" font-family="Oswald, Impact, sans-serif" font-weight="700" font-size="16" fill="#111">7</text></g></g>`;
  }

  function foregroundMarkup(o) {
    return `<defs><linearGradient id="nsd-lcd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9cc3ff" stop-opacity=".55"/><stop offset="1" stop-color="#2d4f7d" stop-opacity=".6"/></linearGradient></defs>
      <g fill="#06080c" stroke="#9fb3d6" stroke-opacity=".14" stroke-width="3">
        <path d="M-80,960 C-70,860 10,826 110,822 C200,818 290,846 330,930 L340,960 Z"/>
        <rect x="188" y="696" width="130" height="78" rx="12"/>
        <rect x="246" y="672" width="16" height="30"/><rect x="230" y="622" width="48" height="52" rx="6"/>
        <path d="M150,814 C110,814 90,780 90,738 C90,688 116,656 152,656 C190,656 214,688 214,738 C214,782 192,814 150,814 Z"/>
        <path d="M304,764 C334,776 342,806 330,836 L298,846 Z"/>
      </g>
      <rect x="208" y="710" width="76" height="50" rx="4" fill="url(#nsd-lcd)"/>
      <rect x="236" y="634" width="36" height="22" rx="2" fill="#dfe6f2" opacity=".35" class="nsd-flashhead"/>
      <g fill="#06080c" stroke="#9fb3d6" stroke-opacity=".14" stroke-width="3">
        <path d="M1250,960 C1262,872 1326,842 1400,840 C1478,838 1540,872 1562,960 Z"/>
        <path d="M1398,846 C1360,846 1342,816 1342,780 C1342,736 1366,708 1400,708 C1436,708 1458,736 1458,780 C1458,818 1436,846 1398,846 Z"/>
        <path d="M1468,866 C1478,806 1484,744 1474,690 L1500,684 C1514,742 1508,812 1496,870 Z"/>
        <rect x="1452" y="586" width="66" height="110" rx="11" transform="rotate(-6 1485 641)"/>
      </g>
      <g transform="rotate(-6 1485 641)"><rect x="1458" y="593" width="54" height="96" rx="6" fill="#0d1626"/><rect x="1458" y="618" width="54" height="50" fill="${o.team}" opacity=".55"/><rect x="1458" y="593" width="54" height="96" rx="6" fill="url(#nsd-lcd)" opacity=".7"/><circle cx="1500" cy="603" r="3.5" fill="#ff3b30"/></g>
      <g fill="#05070a" stroke="#9fb3d6" stroke-opacity=".12" stroke-width="3">
        <path d="M1480,560 L1420,548 L1420,652 L1480,640 Z"/><rect x="1478" y="532" width="200" height="124" rx="10"/><rect x="1520" y="494" width="96" height="42" rx="6"/>
        <path d="M1560,656 L1500,960 M1590,656 L1590,960 M1620,656 L1680,960" stroke="#05070a" stroke-width="16" stroke-opacity="1"/>
        <ellipse cx="980" cy="960" rx="86" ry="92"/><ellipse cx="610" cy="990" rx="80" ry="90"/>
      </g>
      <circle cx="1500" cy="524" r="7" fill="#ff2a2a"/><circle cx="1500" cy="524" r="20" fill="#ff2a2a" opacity=".25"/>`;
  }

  // The agreement, shot from above, with the writing hand.
  function docMarkup(o) {
    const cap = (ax, ay, bx, by, wa, wb) => capsule({ x: ax, y: ay }, { x: bx, y: by }, wa, wb);
    const fields = [
      ["Student-Athlete", o.fullName],
      ["Sport", o.sportLong],
      ["Award", o.award],
      ["High School", o.hsLine],
      ["Entering Term", `Fall ${o.classYear}`],
    ];
    const nameFs = Math.min(30, Math.floor(500 / Math.max(1, o.school.fullName.length * 0.5)));
    const fine = o.fine.map((l, i) => `<text x="490" y="${468 + i * 22}" ${i < o.fine.length - 1 ? 'textLength="620" lengthAdjust="spacing"' : ""}>${esc(l)}</text>`).join("");
    return `<defs>
        <pattern id="nsd-weave" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0,8 L8,0" stroke="#fff" stroke-opacity=".04" stroke-width="2"/><path d="M0,0 L8,8" stroke="#000" stroke-opacity=".14" stroke-width="2"/></pattern>
        <radialGradient id="nsd-docvig" cx=".5" cy=".55" r=".8"><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".65"/></radialGradient>
        <filter id="nsd-papershadow" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="16"/></filter>
        <linearGradient id="nsd-paper" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fffefb"/><stop offset="1" stop-color="#ebe8e1"/></linearGradient>
        <linearGradient id="nsd-skin2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${o.skin.light}"/><stop offset=".6" stop-color="${o.skin.base}"/><stop offset="1" stop-color="${o.skin.shade}"/></linearGradient>
        <radialGradient id="nsd-skin3" cx=".35" cy=".3"><stop offset="0" stop-color="${o.skin.light}"/><stop offset="1" stop-color="${o.skin.shade}"/></radialGradient>
        <filter id="nsd-handshadow" x="-40%" y="-40%" width="180%" height="180%"><feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .4 0"/><feGaussianBlur stdDeviation="10"/></filter>
        <linearGradient id="nsd-sleeve2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff8e8"/><stop offset="1" stop-color="#c9bc9e"/></linearGradient>
        <clipPath id="nsd-sigclip"><rect class="nsd-sigrect" x="480" y="560" width="0" height="180"/></clipPath>
        <clipPath id="nsd-dateclip"><rect class="nsd-daterect" x="905" y="620" width="0" height="100"/></clipPath>
      </defs>
      <rect x="-300" y="-300" width="2200" height="1500" fill="${shade(o.cloth, -0.35)}"/>
      <rect x="-300" y="-300" width="2200" height="1500" fill="url(#nsd-weave)"/>
      <g transform="rotate(-3 800 480)">
        <rect x="456" y="40" width="720" height="940" fill="#000" opacity=".6" filter="url(#nsd-papershadow)"/>
        <rect x="440" y="20" width="720" height="940" fill="url(#nsd-paper)"/>
        <image href="${esc(o.school.logo)}" x="474" y="46" width="92" height="92" preserveAspectRatio="xMidYMid meet"/>
        <text x="584" y="92" font-family="Oswald, Impact, sans-serif" font-weight="700" font-size="${nameFs}" fill="#111" letter-spacing="1">${esc(o.school.fullName.toUpperCase())}</text>
        <text x="584" y="120" font-family="Inter, Arial, sans-serif" font-size="15" fill="#555">Department of Intercollegiate Athletics · ${esc(o.school.city)}, ${esc(o.school.state)}</text>
        <rect x="474" y="150" width="652" height="6" fill="${o.team}"/><rect x="474" y="158" width="652" height="2" fill="${o.team2}"/>
        <text x="800" y="210" text-anchor="middle" font-family="Oswald, Impact, sans-serif" font-weight="700" font-size="32" letter-spacing="3" fill="#111">${esc(o.docTitle.toUpperCase())}</text>
        <text x="800" y="238" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="14" fill="#666">Academic Year ${o.classYear}–${String(o.classYear + 1).slice(2)} · ${esc(o.eventName)} · ${esc(o.dateLong)}</text>
        <g font-family="Inter, Arial, sans-serif" font-size="12.5" font-weight="600" fill="#6b6b6b" letter-spacing="1">
          ${fields.map(([l], i) => `<text x="490" y="${292 + i * 32}">${esc(l.toUpperCase())}</text><line x1="640" y1="${297 + i * 32}" x2="1120" y2="${297 + i * 32}" stroke="#d3d0c8"/>`).join("")}</g>
        <g font-family="'Courier New', Courier, monospace" font-weight="700" fill="#172a6e">
          ${fields.map(([, v], i) => `<text x="648" y="${292 + i * 32}" font-size="${Math.min(18, Math.floor(465 / Math.max(1, String(v).length * 0.6)))}">${esc(v)}</text>`).join("")}</g>
        <g font-family="Inter, Arial, sans-serif" font-size="11.5" fill="#4b4b4b">${fine}</g>
        <line x1="490" y1="700" x2="860" y2="700" stroke="#222" stroke-width="1.6"/><line x1="900" y1="700" x2="1110" y2="700" stroke="#222" stroke-width="1.6"/>
        <g font-family="Inter, Arial, sans-serif" font-size="12" fill="#666" letter-spacing=".5"><text x="490" y="720">Student-Athlete Signature</text><text x="900" y="720">Date</text>
          <text x="490" y="840">Director of Athletics</text><text x="900" y="840">Date</text></g>
        <line x1="490" y1="820" x2="860" y2="820" stroke="#222" stroke-width="1.6"/><line x1="900" y1="820" x2="1110" y2="820" stroke="#222" stroke-width="1.6"/>
        <text x="510" y="812" font-family="'Mrs Saint Delafield', 'Brush Script MT', 'Segoe Script', cursive" font-size="58" fill="#1d2b6b">${esc(o.adName)}</text>
        <text x="914" y="812" font-family="Caveat, 'Segoe Print', 'Bradley Hand', cursive" font-size="34" fill="#1d2b6b">${esc(o.adDate)}</text>
        <text class="nsd-sig" x="500" y="690" clip-path="url(#nsd-sigclip)" font-family="'Mrs Saint Delafield', 'Brush Script MT', 'Segoe Script', cursive" font-size="80" fill="#14216b">${esc(o.fullName)}</text>
        <text class="nsd-date" x="914" y="692" clip-path="url(#nsd-dateclip)" font-family="Caveat, 'Segoe Print', 'Bradley Hand', cursive" font-size="36" fill="#14216b">${esc(o.dateShort)}</text>
        <g class="nsd-penhand">
          <use href="#nsd-ph" transform="translate(16 20)" filter="url(#nsd-handshadow)"/>
          <g id="nsd-ph">
            <path d="${cap(300, 300, 680, 700, 204, 236)}" fill="url(#nsd-sleeve2)"/>
            <path d="M330,250 C380,300 420,330 470,350 M300,330 C350,370 400,400 450,410 M380,420 C420,450 470,470 520,480" stroke="#8c7d5e" stroke-opacity=".28" stroke-width="5" fill="none" stroke-linecap="round"/>
            <path d="${cap(236, 234, 326, 326, 178, 190)}" fill="${o.hs1}"/>
            <path d="${cap(266, 264, 282, 281, 184, 185)}" fill="${o.hs2}"/><path d="${cap(292, 291, 306, 305, 186, 187)}" fill="${o.hs2}"/>
            <g fill="url(#nsd-skin3)" stroke="${o.skin.shade}" stroke-width="2"><ellipse cx="56" cy="124" rx="30" ry="25"/><ellipse cx="76" cy="166" rx="30" ry="25"/><ellipse cx="110" cy="204" rx="27" ry="23"/></g>
            <path d="M34,128 C44,146 62,154 82,150 M52,170 C64,186 84,192 102,188" stroke="#000" stroke-opacity=".18" stroke-width="3" fill="none"/>
            <path d="M272,186 C300,252 252,306 190,296 C122,284 70,216 60,140 C54,86 96,52 150,62 C214,74 256,124 272,186 Z" fill="url(#nsd-skin2)" stroke="${o.skin.shade}" stroke-width="2"/>
            <path d="M232,238 C200,180 175,120 152,74 M214,256 C180,210 150,160 120,104 M190,268 C160,236 128,200 98,150" stroke="#fff" stroke-opacity=".08" stroke-width="5" fill="none" stroke-linecap="round"/>
            <g fill="#fff" opacity=".12"><ellipse cx="150" cy="72" rx="14" ry="9" transform="rotate(30 150 72)"/><ellipse cx="114" cy="104" rx="12" ry="8" transform="rotate(40 114 104)"/><ellipse cx="92" cy="146" rx="11" ry="7" transform="rotate(55 92 146)"/></g>
            <path d="${cap(172, 134, 42, 60, 48, 31)}" fill="${o.skin.base}" stroke="${o.skin.shade}" stroke-width="2"/>
            <path d="M118,92 C114,104 110,112 104,118" stroke="#000" stroke-opacity=".16" stroke-width="3" fill="none"/>
            <ellipse cx="44" cy="58" rx="12" ry="9" fill="${o.skin.nail}" transform="rotate(28 44 58)"/>
            <line x1="2" y1="2" x2="18" y2="14" stroke="#c9ced6" stroke-width="8" stroke-linecap="round"/>
            <line x1="16" y1="13" x2="74" y2="58" stroke="#1a1a1a" stroke-width="21" stroke-linecap="round"/>
            <line x1="74" y1="58" x2="236" y2="186" stroke="${o.team}" stroke-width="19" stroke-linecap="round"/>
            <line x1="80" y1="58" x2="232" y2="178" stroke="#fff" stroke-opacity=".3" stroke-width="5" stroke-linecap="round"/>
            <line x1="150" y1="104" x2="222" y2="161" stroke="url(#nsd-metal)" stroke-width="5"/>
            <path d="${cap(186, 84, 58, 27, 44, 29)}" fill="${o.skin.base}" stroke="${o.skin.shade}" stroke-width="2"/>
            <path d="${cap(186, 84, 58, 27, 44, 29)}" fill="url(#nsd-face)"/>
            <path d="M132,48 C128,58 128,66 132,74 M96,34 C92,42 92,50 96,56" stroke="#000" stroke-opacity=".16" stroke-width="2.5" fill="none"/>
            <ellipse cx="57" cy="24" rx="12" ry="9" fill="${o.skin.nail}" transform="rotate(24 57 24)"/>
          </g>
        </g>
      </g>
      <rect x="-300" y="-300" width="2200" height="1500" fill="url(#nsd-docvig)"/>`;
  }

  // The signed agreement as a prop, held up in the last shot.
  function paperPropMarkup(o) {
    return `<g transform="rotate(-7)">
      <rect x="-58" y="-76" width="116" height="150" fill="#fbfaf6" stroke="#000" stroke-opacity=".2"/>
      <image href="${esc(o.school.logo)}" x="-50" y="-70" width="26" height="26"/>
      <rect x="-20" y="-64" width="66" height="6" fill="#333"/><rect x="-20" y="-54" width="48" height="4" fill="#999"/>
      <rect x="-50" y="-38" width="100" height="3" fill="${o.team}"/>
      ${[-26, -18, -10, -2, 6, 14, 22].map((y, i) => `<rect x="-50" y="${y}" width="${i % 3 === 2 ? 70 : 100}" height="2.5" fill="#b9b6ae"/>`).join("")}
      <path d="M-46,52 C-38,36 -30,60 -22,46 C-16,36 -12,58 -4,50 C4,42 8,56 18,48 C26,42 30,52 40,46" stroke="#14216b" stroke-width="2.6" fill="none"/>
      <line x1="-50" y1="58" x2="44" y2="58" stroke="#444"/></g>`;
  }

  // ---------- broadcast graphics ----------
  // Shrink a lower-third headline so it fits the room it has (in % of the frame's width).
  function fitName(text, room) {
    return `font-size:${Math.min(3.4, room / (text.length * 0.5)).toFixed(2)}cqw`;
  }

  function gfxMarkup(o) {
    const logo = (s, cls) => `<img class="${cls || ""}" src="${esc(s.logoDark || s.logo)}" alt="" onerror="this.src='${esc(s.logo)}'">`;
    const crawl = o.ticker.map((x) => `<span>${esc(x)}</span>`).join("");
    return `<div class="nsd-gfx">
      <div class="nsd-bug"><span class="nsd-live"><i></i>Live</span><span class="nsd-event">${esc(o.eventName)}<b>${esc(o.hsCity)}</b></span></div>
      <div class="nsd-net"><b>CGN</b><small>${esc(o.dateLong.toUpperCase())}</small></div>
      <div class="nsd-l3" data-l3="id"><div class="l3-num" style="background:${o.hs1};color:${o.hs2}">${esc(o.jersey)}</div>
        <div class="l3-main"><div class="l3-name" style="${fitName(o.first + " " + o.last, 70)}"><span>${esc(o.first)}</span> ${esc(o.last)}</div>
        <div class="l3-sub">${esc(o.posLine)} · ${esc(o.hsName)} · ${esc(o.hsCity)} <em>${o.stars}</em></div></div></div>
      <div class="nsd-l3 nsd-fin" data-l3="fin"><div class="l3-tag">Finalists</div>
        <div class="l3-logos">${o.capSchools.map((s) => `<div>${logo(s)}<b>${esc(s.name)}</b></div>`).join("")}</div></div>
      <div class="nsd-l3 nsd-pick" data-l3="pick"><div class="l3-logo">${logo(o.school)}</div>
        <div class="l3-main"><div class="l3-name" style="${fitName(`${o.first} ${o.last} picks ${o.school.name}`, 70)}">${esc(o.first)} ${esc(o.last)} picks ${esc(o.school.name)}</div><div class="l3-sub">${esc(o.sportLong)} · ${esc(o.offerShort)}</div></div></div>
      <div class="nsd-l3 nsd-doccap" data-l3="doc"><div class="l3-tag">Making it official</div><div class="l3-main"><div class="l3-sub">${esc(o.school.name)} · ${esc(o.docTitle)}</div></div></div>
      <div class="nsd-l3 nsd-pick nsd-off" data-l3="official"><div class="l3-flag">Official</div><div class="l3-logo">${logo(o.school)}</div>
        <div class="l3-main"><div class="l3-name" style="${fitName(`${o.first} ${o.last} signs with ${o.school.name}`, 65)}">${esc(o.first)} ${esc(o.last)} signs with ${esc(o.school.name)}</div><div class="l3-sub">${esc(o.school.name)} ${esc(o.school.mascot)} · ${esc(o.sportLong)} · ${esc(o.offerShort)}</div></div></div>
      <div class="nsd-ticker"><b>Signing Day Tracker</b><div class="nsd-crawl"><div>${crawl}${crawl}</div></div></div>
    </div>`;
  }

  // ================= THE SCRIPT =================
  const CAP_X = [590, 800, 1010], CAP_Y = 735, CAP_Z = 170, CAP_OFF = 63;
  const capScale = (z) => FOCAL / (FOCAL - z);
  const HEAD_ANCHOR = { x: 800, y: 330 }; // kid's head group (0,-150) in scene coords

  function buildScript(o, R) {
    const k = o.chosen, j = o.fake;
    const armOf = (i) => (i === 2 ? "R" : "L");
    const rest = { L: { x: 702, y: 726, z: 110 }, R: { x: 898, y: 726, z: 110 } };
    const grip = (i) => ({ x: CAP_X[i], y: CAP_Y - CAP_OFF * capScale(CAP_Z), z: CAP_Z + 15 });
    const hover = (i) => ({ x: CAP_X[i], y: grip(i).y - 50, z: CAP_Z + 35 });
    const lifted = (i) => ({ x: CAP_X[i] + (i === 0 ? 14 : i === 2 ? -14 : 0), y: grip(i).y - 104, z: CAP_Z + 70 });
    const headGrip = { x: HEAD_ANCHOR.x, y: HEAD_ANCHOR.y - CAP_OFF * capScale(15), z: 15 };
    const raise = { L: { x: 552, y: 178, z: 40 }, R: { x: 1052, y: 166, z: 40 } }; // a V, elbows nearly straight

    const A = { L: keys(rest.L), R: keys(rest.R) };
    const aj = armOf(j), ak = armOf(k);
    // The fake-out: reach for the wrong cap, lift it... then shake your head and put it back.
    A[aj].hold(3.2).to(4.2, hover(j)).to(4.6, grip(j), "out").to(5.3, lifted(j)).hold(6.3).to(6.95, grip(j)).to(7.2, hover(j), "out");
    if (aj === ak) A[aj].to(8.0, hover(k)).to(8.4, grip(k), "out");
    else { A[aj].to(7.9, rest[aj]); A[ak].hold(7.15).to(8.0, hover(k)).to(8.4, grip(k), "out"); }
    // The real one goes on your head.
    const arc = { x: lerp(CAP_X[k], 800, 0.5) + (ak === "L" ? -70 : 70), y: 470, z: 150 };
    A[ak].to(8.9, arc, "sine").to(9.3, { x: 800, y: headGrip.y - 52, z: 50 }, "out").to(9.62, headGrip, "inOut").hold(9.75);
    const other = ak === "L" ? "R" : "L";
    A[ak].to(10.35, raise[ak], "out").hold(11.45).to(12.15, rest[ak]);
    A[other].hold(9.75).to(10.35, raise[other], "out").hold(11.45).to(12.15, rest[other]);
    // Final shot: paper held up in one hand, fist in the air with the other.
    A.L.set(T3, { x: 586, y: 462, z: 90 });
    A.R.set(T3, { x: 1044, y: 196, z: 40 });

    const fist = { L: steps([[0, false], [10.0, true], [12.0, false]]), R: steps([[0, false], [10.0, true], [12.0, false], [T3, true]]) };

    // Cap states over time. The two losing caps are cleared off the table for the last shot.
    const capMode = [0, 1, 2].map((i) => {
      if (i === k) return steps([[0, { mode: "table" }], [8.4, { mode: "held", arm: ak }], [9.62, { mode: "head" }]]);
      if (i === j) return steps([[0, { mode: "table" }], [4.6, { mode: "held", arm: aj }], [6.95, { mode: "table" }], [T3, { mode: "gone" }]]);
      return steps([[0, { mode: "table" }], [T3, { mode: "gone" }]]);
    });

    const gx = (i) => (CAP_X[i] - 800) / 230;
    const kid = {
      gaze: keys({ x: 0, y: 0 }).hold(2.9).to(3.25, { x: gx(j), y: 1 }).hold(4.9).to(5.15, { x: 0, y: 0.1 }).hold(6.3).to(6.55, { x: gx(j), y: 1 })
        .hold(6.95).to(7.25, { x: gx(k), y: 1 }).hold(8.45).to(8.8, { x: 0, y: -0.7 }).hold(9.55).to(9.8, { x: 0, y: 0 }).hold(10.3)
        .to(10.6, { x: 0, y: -0.4 }).hold(11.5).to(11.9, { x: 0, y: 0 }).set(T3, { x: 0, y: 0 }),
      tilt: keys(0).hold(3.1).to(3.5, -3 * Math.sign(gx(j) || 1)).hold(5.35).to(5.52, -8).to(5.7, 7).to(5.88, -6).to(6.06, 4).to(6.25, 0)
        .hold(9.6).to(9.9, 3).hold(10.3).to(10.6, -3).hold(11.5).to(12, 0).set(T3, -2),
      expr: steps([[0, "neutral"], [3.1, "smile"], [4.75, "smirk"], [6.95, "smile"], [9.55, "grin"], [10.3, "cheer"], [11.6, "grin"], [T3, "cheer"], [T3 + 1.6, "grin"], [T3 + 4, "cheer"], [T3 + 5.2, "grin"]]),
    };
    const mom = {
      gaze: keys({ x: 0.2, y: 0 }).hold(3.0).to(3.4, { x: 0.9, y: 0.6 }).hold(9.4).to(9.7, { x: 0.9, y: -0.2 }).set(T3, { x: 0.3, y: 0 }),
      tilt: keys(0).hold(9.5).to(9.9, 5).set(T3, 3),
      expr: steps([[0, "smile"], [4.7, "grin"], [6.0, "smile"], [9.6, "cheer"], [11.2, "grin"], [T3, "cheer"]]),
    };
    const dad = {
      gaze: keys({ x: -0.2, y: 0 }).hold(3.0).to(3.4, { x: -0.9, y: 0.6 }).hold(9.4).to(9.7, { x: -0.9, y: -0.2 }).set(T3, { x: -0.3, y: 0 }),
      tilt: keys(0).hold(9.5).to(9.9, -4).set(T3, -2),
      expr: steps([[0, "neutral"], [4.7, "smirk"], [6.2, "smile"], [9.6, "grin"], [T3, "grin"]]),
    };

    const cam = keys({ z: 1.04, x: 800, y: 470 }).hold(2.4)
      .to(4.4, { z: 1.32, x: 800, y: 590 }).to(7.4, { z: 1.38, x: 800 + (CAP_X[k] - 800) * 0.12, y: 598 }, "sine")
      .to(9.0, { z: 1.28, x: 800, y: 500 }).to(9.9, { z: 1.4, x: 800, y: 410 }, "out").to(12.4, { z: 1.2, x: 800, y: 450 }, "sine")
      .set(T3, { z: 1.08, x: 800, y: 450 }).to(T3 + 6, { z: 1.16, x: 800, y: 440 }, "sine");
    const docCam = keys({ z: 1.0, x: 800, y: 470 }).hold(T_CUT + 0.2).to(T_CUT + 1.1, { z: 1.32, x: 740, y: 640 }).to(T3, { z: 1.4, x: 780, y: 650 }, "sine");
    const black = keys(1).to(0.7, 0, "out");
    const shake = keys(1).hold(9.5).to(9.7, 2.2).to(11.5, 1.2).to(12.4, 1).set(T3, 1.6).to(T3 + 2, 1);
    const l3 = steps([[0, ""], [0.9, "id"], [2.5, "fin"], [3.3, ""], [9.85, "pick"], [T_CUT, "doc"], [T3 - 0.4, ""], [T3 + 0.35, "official"]]);

    // Camera flashes from the press pit.
    const flashes = [];
    const src = () => (R() < 0.45 ? { x: 250 + R() * 30, y: 640 } : { x: R() * 1600, y: 860 + R() * 120 });
    const add = (t, k2) => flashes.push(Object.assign({ t, k: k2 == null ? 0.55 + R() * 0.45 : k2 }, src()));
    for (let t = 1.3; t < 9.3; t += 0.7 + R() * 1.4) add(t);
    for (let i = 0; i < 6; i++) add(4.7 + R() * 0.9);
    for (let i = 0; i < 18; i++) add(9.55 + R() * 2.4);
    add(T_CUT - 0.03, 1.3);
    [T_CUT + 0.8, T_CUT + 2.0, T_CUT + 3.55, T_CUT + 3.9].forEach((t) => add(t, 0.7));
    for (let i = 0; i < 14; i++) add(T3 + 0.1 + R() * 1.8);
    for (let t = T3 + 2; t < 120; t += 0.9 + R() * 2.2) add(t, 0.4 + R() * 0.4);
    flashes.sort((a, b) => a.t - b.t);

    return { A, fist, capMode, kid, mom, dad, cam, docCam, black, shake, l3, flashes, rest };
  }

  // ================= PLAY =================
  function play(container, o, onDone) {
    const R = rng(o.seed);
    const S = buildScript(o, R);
    container.innerHTML = `<div class="nsd-wrap">
      <div class="nsd" style="--team:${o.team};--team2:${o.team2};--hs:${o.hs1};--hs2:${o.hs2}">
        <div class="nsd-shot nsd-wide">
          <div class="nsd-layer nsd-bg"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">${backgroundMarkup(o)}</svg></div>
          <div class="nsd-layer nsd-mid"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">${defsMarkup(o)}<g class="bodies"></g><g class="table">${tableMarkup(o)}</g><g class="shadows"></g><g class="sorted"></g></svg></div>
          <div class="nsd-layer nsd-fg"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">${foregroundMarkup(o)}</svg></div>
        </div>
        <div class="nsd-shot nsd-docshot" hidden><div class="nsd-layer nsd-doc"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">${docMarkup(o)}</svg></div></div>
        <canvas class="nsd-confetti"></canvas>
        <div class="nsd-flash"></div><div class="nsd-flash-src"></div>
        <div class="nsd-vignette"></div><div class="nsd-grain"></div>
        ${gfxMarkup(o)}
        <div class="nsd-stinger" hidden><i></i><i></i><i></i><div class="nsd-st-logo"><img src="${esc(o.school.logoDark || o.school.logo)}" alt=""></div></div>
        <div class="nsd-black"></div>
        <button class="nsd-skip" type="button">Skip ▸▸</button>
      </div>
      <div class="nsd-after">
        <h2>${esc(o.first)} ${esc(o.last)} signs with ${esc(o.school.name)}!</h2>
        <p>${esc(o.sportLong)} · ${esc(o.offerLabel)}</p>
        <div class="nsd-actions"><button class="btn ghost" type="button" id="nsd-replay">Replay ↺</button><button class="btn primary" type="button" id="cer-done">Continue ▶</button></div>
      </div></div>`;

    const root = container.querySelector(".nsd");
    const q = (sel) => root.querySelector(sel);
    const layers = { bg: q(".nsd-bg"), mid: q(".nsd-mid"), fg: q(".nsd-fg"), doc: q(".nsd-doc") };
    const mid = layers.mid.querySelector("svg");
    const bodies = mid.querySelector(".bodies"), sortedG = mid.querySelector(".sorted"), shadowsG = mid.querySelector(".shadows");

    // People: Mom on the left, Dad on the right, you in the middle. Your parents get related looks.
    const female = o.gender === "F", fam = familyLooks(o.look, R);
    const people = {
      mom: makePerson(bodies, Object.assign({ x: 366, y: 502, s: 0.93, wf: 0.9, gender: "F", parent: true, outfit: { type: "blouse", main: "#7a3b5e" } }, fam.mom), R),
      dad: makePerson(bodies, Object.assign({ x: 1234, y: 498, s: 0.97, wf: 1.02, gender: "M", gray: true, beard: true, outfit: { type: "polo", main: o.hs1, trim: o.hs2, print: o.hsShort.toUpperCase() } }, fam.dad), R),
      kid: makePerson(bodies, Object.assign({ x: 800, y: 480, s: 1, wf: female ? 0.9 : 1, gender: o.gender, outfit: kidOutfit(o) }, kidLook(o.look, o.gender)), R),
    };
    const sleeve = { upper: LEATHER, fore: LEATHER, thick: [80, 64, 48], cuff: [o.hs1, o.hs2], sheen: 0.15, creases: true };
    const arms = {
      kidL: makeArm(sortedG, people.kid, -1, sleeve), kidR: makeArm(sortedG, people.kid, 1, sleeve),
      momL: makeArm(sortedG, people.mom, -1, { upper: "#7a3b5e", fore: "#7a3b5e", thick: [60, 48, 36], creases: true }), momR: makeArm(sortedG, people.mom, 1, { upper: "#7a3b5e", fore: "#7a3b5e", thick: [60, 48, 36], creases: true }),
      dadL: makeArm(sortedG, people.dad, -1, { upper: o.hs1, fore: people.dad.sp.skin.base, thick: [74, 52, 40] }), dadR: makeArm(sortedG, people.dad, 1, { upper: o.hs1, fore: people.dad.sp.skin.base, thick: [74, 52, 40] }),
    };
    const caps = o.capSchools.map((s, i) => {
      const g = group(sortedG, capMarkup(s), { class: "nsd-cap" });
      const sh = svg("ellipse", { cx: CAP_X[i], cy: CAP_Y + 9, rx: 80, ry: 12, fill: "url(#nsd-soft)" }, shadowsG);
      return { g, sh, z: CAP_Z, top: g.querySelector(".bill-top"), eye: g.querySelector(".bill-eye"), onHead: false };
    });
    const mics = group(sortedG, micsMarkup(), { class: "nsd-mics" });
    const paper = group(sortedG, paperPropMarkup(o), { class: "nsd-paper", style: "display:none" });
    const items = [
      { g: mics, z: 100 }, { g: paper, z: 0 },
      ...Object.values(arms).map((a) => ({ g: a.g, arm: a, z: 110 })),
      ...caps.map((c) => ({ g: c.g, cap: c, z: CAP_Z })),
    ];
    let order = "";

    // Doc shot handles.
    const docSvg = layers.doc.querySelector("svg");
    const sigText = docSvg.querySelector(".nsd-sig"), sigRect = docSvg.querySelector(".nsd-sigrect");
    const dateText = docSvg.querySelector(".nsd-date"), dateRect = docSvg.querySelector(".nsd-daterect");
    const penHand = docSvg.querySelector(".nsd-penhand");
    let sigW = 0, dateW = 0;
    const measure = () => {
      try { sigW = sigText.getComputedTextLength() + 24; dateW = dateText.getComputedTextLength() + 12; } catch (e) { sigW = 360; dateW = 110; }
    };
    if (document.fonts && document.fonts.load) {
      Promise.all([document.fonts.load('80px "Mrs Saint Delafield"'), document.fonts.load('36px "Caveat"')]).then(() => { sigW = 0; }, () => {});
    }

    const flashEl = q(".nsd-flash"), flashSrc = q(".nsd-flash-src"), blackEl = q(".nsd-black");
    const wide = q(".nsd-wide"), docShot = q(".nsd-docshot");
    const stinger = q(".nsd-stinger"), stPanels = [...stinger.querySelectorAll("i")], stLogo = q(".nsd-st-logo");
    const l3s = [...root.querySelectorAll(".nsd-l3")];
    // Shrink any lower-third line that runs past its banner (long names, long school names).
    // Sizes stay in cqw so the graphics scale with the player.
    const fitL3 = () => {
      const w = root.clientWidth;
      if (!w) return;
      for (const box of l3s) {
        for (const el of box.querySelectorAll(".l3-name, .l3-sub")) {
          let fs = parseFloat(getComputedStyle(el).fontSize) / w * 100, guard = 0;
          while (box.scrollWidth > box.clientWidth + 1 && guard++ < 30) { fs *= 0.94; el.style.fontSize = fs.toFixed(3) + "cqw"; }
        }
      }
    };
    fitL3();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitL3, () => {});
    const after = container.querySelector(".nsd-after");
    const canvas = q(".nsd-confetti"), ctx = canvas.getContext("2d");
    const confColors = [o.team, o.team2, "#ffffff", o.team, "#ffd34d"];
    const confetti = Array.from({ length: 190 }, () => ({
      x: R(), d: R() * 3.2, v: 0.13 + R() * 0.16, amp: 0.008 + R() * 0.03, fr: 1 + R() * 2.4, ph: R() * 6.28,
      rot: R() * 6.28, spin: (R() - 0.5) * 9, flip: 2 + R() * 6, w: 0.006 + R() * 0.006, h: 0.011 + R() * 0.008,
      c: confColors[Math.floor(R() * confColors.length)], big: R() < 0.12,
    }));

    let fw = 0, fh = 0;
    const resize = () => {
      fw = root.clientWidth; fh = root.clientHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(fw * dpr); canvas.height = Math.round(fh * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    function camTo(el, cam, depth, sh) {
      const z = 1 + (cam.z - 1) * depth;
      const cx = CX + (cam.x - CX) * depth, cy = CY + (cam.y - CY) * depth;
      const u = fw / W;
      el.style.transform = `translate(${(fw / 2 + sh.x * depth).toFixed(2)}px, ${(fh / 2 + sh.y * depth).toFixed(2)}px) rotate(${sh.r.toFixed(3)}deg) scale(${z.toFixed(4)}) translate(${(-cx * u).toFixed(2)}px, ${(-cy * u).toFixed(2)}px)`;
    }

    function parentArms(t, P, L, Rr, restL, restR, rate, center) {
      // Clap once the pick is made; Dad throws a fist up in the final shot.
      const on = smooth(9.6, 10.0, t) * (1 - smooth(13.5, 14, t)) + smooth(T3, T3 + 0.3, t) * (1 - smooth(T3 + 6, T3 + 6.5, t));
      const ph = Math.abs(Math.sin(Math.PI * (t - 9.6) * rate));
      const gap = 6 + 26 * ph;
      const clapL = { x: center.x - gap, y: center.y, z: 170 }, clapR = { x: center.x + gap, y: center.y, z: 170 };
      let gl = mix(restL, clapL, on), gr = mix(restR, clapR, on);
      let fistR = false;
      if (P === people.dad && t >= T3) {
        const up = smooth(T3, T3 + 0.4, t);
        gr = mix(restR, { x: 1318, y: 300 + Math.sin(t * 9) * 10, z: 50 }, up);
        gl = mix(restL, { x: 1190, y: 640, z: 130 }, up);
        fistR = up > 0.5;
      }
      poseArm(L, gl, false); poseArm(Rr, gr, fistR);
    }

    let lastL3 = null, lastShot = null;
    function render(t) {
      // ----- shot selection -----
      const shot = t >= T_CUT && t < T3 ? "doc" : "wide";
      if (shot !== lastShot) { wide.hidden = shot !== "wide"; docShot.hidden = shot !== "doc"; lastShot = shot; }

      const amp = S.shake.at(t);
      const sh = { x: (2.2 * Math.sin(t * 1.3) + 1.3 * Math.sin(t * 2.9 + 1)) * amp, y: (1.7 * Math.sin(t * 1.7 + 2) + 1 * Math.sin(t * 3.7)) * amp, r: 0.12 * Math.sin(t * 0.9) * amp };

      if (shot === "wide") {
        const cam = S.cam.at(t);
        camTo(layers.bg, cam, 0.72, sh); camTo(layers.mid, cam, 1, sh); camTo(layers.fg, cam, 1.45, sh);

        // people
        for (const name of ["kid", "mom", "dad"]) posePerson(people[name], { gaze: S[name].gaze.at(t), tilt: S[name].tilt.at(t), expr: S[name].expr(t) }, t);
        // arms
        const pump = t >= T3 ? Math.sin((t - T3) * 7) * 14 * (1 - smooth(T3 + 3, T3 + 4, t)) : 0;
        const gL = Object.assign({}, S.A.L.at(t)), gR = Object.assign({}, S.A.R.at(t));
        if (t >= T3) gR.y += pump;
        poseArm(arms.kidL, gL, S.fist.L(t)); poseArm(arms.kidR, gR, S.fist.R(t));
        parentArms(t, people.mom, arms.momL, arms.momR, { x: 346, y: 722, z: 150 }, { x: 384, y: 726, z: 162 }, 3.4, { x: 366, y: 556 });
        parentArms(t, people.dad, arms.dadL, arms.dadR, { x: 1214, y: 724, z: 150 }, { x: 1254, y: 728, z: 162 }, 2.7, { x: 1234, y: 566 });

        // caps
        let capped = false;
        caps.forEach((c, i) => {
          const st = S.capMode[i](t);
          const onHead = st.mode === "head";
          if (onHead !== c.onHead) { c.top.style.display = onHead ? "none" : ""; c.eye.style.display = onHead ? "" : "none"; c.onHead = onHead; }
          if (onHead) {
            if (c.g.parentNode !== people.kid.capslot) { people.kid.capslot.appendChild(c.g); c.g.setAttribute("transform", ""); }
            c.g.style.display = ""; c.sh.setAttribute("opacity", 0); capped = true;
            return;
          }
          if (c.g.parentNode !== sortedG) sortedG.appendChild(c.g);
          if (st.mode === "gone") { c.g.style.display = "none"; c.sh.setAttribute("opacity", 0); return; }
          c.g.style.display = "";
          if (st.mode === "table") {
            const s = capScale(CAP_Z);
            c.g.setAttribute("transform", `translate(${CAP_X[i]} ${CAP_Y}) scale(${s.toFixed(4)})`);
            c.z = CAP_Z; c.sh.setAttribute("opacity", 1);
          } else {
            const arm = st.arm === "L" ? arms.kidL : arms.kidR, gp = arm.grip;
            const s = capScale(arm.z - 15), y = gp.y + CAP_OFF * gp.s;
            c.g.setAttribute("transform", `translate(${f1(gp.x)} ${f1(y)}) scale(${s.toFixed(4)})`);
            c.z = arm.z - 6;
            c.sh.setAttribute("opacity", clamp(1 - (CAP_Y - y) / 90, 0, 1).toFixed(2));
          }
        });
        people.kid.capshade.setAttribute("opacity", capped ? 0.3 : 0);
        setCapped(people.kid, capped);

        // the signed paper in the last shot
        if (t >= T3) {
          const gp = arms.kidL.grip;
          paper.style.display = "";
          paper.setAttribute("transform", `translate(${f1(gp.x - 4)} ${f1(gp.y - 66 * gp.s)}) scale(${gp.s.toFixed(3)})`);
        } else paper.style.display = "none";

        // depth sort the things on and over the table
        for (const it of items) it.z = it.arm ? it.arm.z : it.cap ? it.cap.z : it.g === paper ? arms.kidL.z - 5 : it.z;
        const sorted = items.filter((it) => it.g.parentNode === sortedG).sort((a, b) => a.z - b.z);
        const key = sorted.map((it) => items.indexOf(it)).join(",");
        if (key !== order) { for (const it of sorted) sortedG.appendChild(it.g); order = key; }
      } else {
        // ----- the paperwork close-up -----
        const cam = S.docCam.at(t);
        camTo(layers.doc, cam, 1, { x: sh.x * 0.6, y: sh.y * 0.6, r: sh.r * 0.5 });
        if (!sigW) measure();
        const t0 = T_CUT + 0.9, tSig = T_CUT + 1.05, tSigEnd = tSig + 1.7, tDate = tSigEnd + 0.35, tDateEnd = tDate + 0.5, tOut = tDateEnd + 0.15;
        const sigP = clamp((t - tSig) / (tSigEnd - tSig), 0, 1), dateP = clamp((t - tDate) / (tDateEnd - tDate), 0, 1);
        const sp = sigP + 0.035 * Math.sin(sigP * Math.PI * 6) * (sigP > 0 && sigP < 1 ? 1 : 0);
        sigRect.setAttribute("width", f1(20 + sigW * sp));
        dateRect.setAttribute("width", f1(10 + dateW * dateP));
        const startX = 500, baseY = 674;
        let tip;
        const wig = (k) => ({ dx: 0, dy: (Math.sin(t * 38) * 15 + Math.sin(t * 23 + 1) * 8) * k });
        if (t < t0) { const p = EASE.out(clamp((t - (T_CUT + 0.15)) / 0.75, 0, 1)); tip = { x: lerp(1450, startX - 6, p), y: lerp(1080, baseY - 30, p) }; }
        else if (t < tSig) { const p = EASE.inOut((t - t0) / (tSig - t0)); tip = { x: startX - 6 + 6 * p, y: baseY - 30 + 30 * p }; }
        else if (t < tSigEnd) { const w = wig(1); tip = { x: startX + sigW * sp - 8, y: baseY + w.dy }; }
        else if (t < tDate) { const p = EASE.inOut((t - tSigEnd) / (tDate - tSigEnd)); tip = { x: lerp(startX + sigW - 8, 914, p), y: lerp(baseY, 676, p) - Math.sin(Math.PI * p) * 40 }; }
        else if (t < tDateEnd) { const w = wig(0.6); tip = { x: 914 + dateW * dateP - 6, y: 676 + w.dy }; }
        else { const p = EASE.in(clamp((t - tOut) / 0.6, 0, 1)); tip = { x: lerp(914 + dateW - 6, 1500, p), y: lerp(676, 1100, p) - Math.sin(Math.PI * p) * 60 }; }
        const rot = Math.sin(t * 7) * 1.6 + (t > tSig && t < tSigEnd ? Math.sin(t * 31) * 1.2 : 0);
        penHand.setAttribute("transform", `translate(${f1(tip.x)} ${f1(tip.y)}) rotate(${rot.toFixed(2)})`);
      }

      // ----- flashes -----
      let I = 0, best = null;
      for (const f of S.flashes) {
        const dt = t - f.t;
        if (dt < 0) break;
        if (dt > 0.6) continue;
        const e = (dt < 0.03 ? dt / 0.03 : Math.exp(-(dt - 0.03) / 0.08)) * f.k;
        if (!best || e > best.e) best = { f, e };
        I += e;
      }
      I = Math.min(I, 1.4);
      flashEl.style.opacity = (I * 0.5).toFixed(3);
      flashSrc.style.opacity = best ? Math.min(1, best.e * 1.2).toFixed(3) : 0;
      if (best) {
        const px = (best.f.x / W) * 100, py = (best.f.y / H) * 100;
        flashEl.style.background = `radial-gradient(circle at ${px}% ${py}%, rgba(255,255,255,.9), rgba(235,242,255,.35) 38%, rgba(235,242,255,.08) 75%)`;
        flashSrc.style.left = px + "%"; flashSrc.style.top = py + "%";
      }

      // ----- confetti -----
      ctx.clearRect(0, 0, fw, fh);
      if (t >= T3) {
        const tt = t - T3 - 0.05;
        for (const p of confetti) {
          const a = tt - p.d;
          if (a < 0) continue;
          const y = (-0.06 + p.v * a) * fh * 1.6;
          if (y > fh + 30) continue;
          const x = (p.x + p.amp * Math.sin(p.fr * a + p.ph)) * fw;
          const sz = p.big ? 2.2 : 1;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(p.rot + p.spin * a);
          ctx.scale(1, Math.cos(p.flip * a));
          ctx.globalAlpha = p.big ? 0.75 : 0.95;
          ctx.fillStyle = p.c;
          ctx.fillRect((-p.w * fw * sz) / 2, (-p.h * fw * sz) / 2, p.w * fw * sz, p.h * fw * sz);
          ctx.restore();
        }
      }

      // ----- stinger wipe between the paperwork and the final shot -----
      // Panels whoosh in, ease to a stop over the cut, then whoosh out; the logo rides the last one.
      const sp0 = T3 - 0.5, sp1 = T3 + 0.5, dur = sp1 - sp0 - 0.12;
      if (t >= sp0 && t <= sp1) {
        stinger.hidden = false;
        let last = 0;
        stPanels.forEach((el, i) => {
          const u = clamp((t - sp0 - i * 0.06) / dur, 0, 1) * 2 - 1;
          last = 135 * Math.sign(u) * Math.pow(Math.abs(u), 1.7);
          el.style.transform = `translateX(${last.toFixed(1)}%) skewX(-18deg)`;
        });
        const lp = clamp((t - sp0) / (sp1 - sp0), 0, 1);
        stLogo.style.opacity = "1";
        stLogo.style.transform = `translateX(${(last * 1.08).toFixed(2)}cqw) scale(${(0.9 + lp * 0.16).toFixed(3)})`;
      } else stinger.hidden = true;

      blackEl.style.opacity = S.black.at(t).toFixed(3);

      const l3 = S.l3(t);
      if (l3 !== lastL3) { l3s.forEach((el) => el.classList.toggle("on", el.dataset.l3 === l3)); lastL3 = l3; }
      after.classList.toggle("show", t >= END);
      root.classList.toggle("ended", t >= END);
    }

    // ----- clock -----
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let start = performance.now() - (reduce ? END * 1000 : 0);
    let paused = false, pausedAt = 0, raf = 0, alive = true;
    const now = () => (paused ? pausedAt : (performance.now() - start) / 1000);
    function frame() {
      if (!alive) return;
      if (!document.body.contains(root)) { destroy(); return; }
      render(now());
      raf = requestAnimationFrame(frame);
    }
    function seek(t) { start = performance.now() - t * 1000; if (paused) pausedAt = t; render(t); }
    function destroy() { alive = false; cancelAnimationFrame(raf); window.removeEventListener("resize", resize); }

    q(".nsd-skip").addEventListener("click", () => { if (now() < END) seek(END); });
    container.querySelector("#nsd-replay").addEventListener("click", () => seek(0));
    container.querySelector("#cer-done").addEventListener("click", () => { destroy(); onDone && onDone(); });
    render(now());
    raf = requestAnimationFrame(frame);

    const ctl = {
      seek, destroy, END,
      pause() { pausedAt = now(); paused = true; },
      resume() { start = performance.now() - pausedAt * 1000; paused = false; },
      time: now,
    };
    CG.SigningDay.current = ctl;
    return ctl;
  }

  // ================= DATA FOR THE BROADCAST =================
  const FIRST_M = ["Jaylen", "Marcus", "Tyler", "Caleb", "DeShawn", "Ethan", "Isaiah", "Jordan", "Malik", "Brady", "Cole", "Xavier", "Trey", "Mason", "Andre", "Dylan", "Kendrick", "Noah", "Elijah", "Bryce", "Carson", "Jalen", "Luke", "Darius"];
  const FIRST_F = ["Aaliyah", "Madison", "Kayla", "Jasmine", "Emma", "Olivia", "Destiny", "Brooke", "Ava", "Taylor", "Sydney", "Mia", "Jada", "Riley", "Hannah", "Kennedy", "Paige", "Sofia", "Morgan", "Lauren"];
  const LAST = ["Williams", "Johnson", "Brown", "Davis", "Miller", "Wilson", "Moore", "Jackson", "Martin", "Thompson", "White", "Harris", "Robinson", "Walker", "Young", "Allen", "King", "Wright", "Scott", "Green", "Baker", "Adams", "Carter", "Mitchell", "Turner", "Parker", "Collins", "Edwards", "Stewart", "Morris", "Reed", "Brooks", "Hayes", "Price", "Bennett"];
  const MONTH_JS = (m) => (m + 7) % 12; // CALENDAR m (0 = Aug) -> JS month
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function signingDate(monthIdx, national) {
    const d = CG.CALENDAR[monthIdx], jm = MONTH_JS(d.m);
    const nth = national ? 1 : jm === 10 ? 2 : 1; // NSD: 1st Wed of Feb; early period: 2nd Wed of Nov / 1st Wed of Dec
    const first = new Date(d.year, jm, 1);
    const day = 1 + ((3 - first.getDay() + 7) % 7) + 7 * (nth - 1);
    return { long: `${MON[jm]} ${day}, ${d.year}`, short: `${jm + 1}/${day}/${String(d.year).slice(2)}`, jm, day, year: d.year };
  }

  function info(opts) {
    const c = opts.career, p = c.player, offer = opts.offer, s = opts.school;
    const R = rng(hash(p.firstName + p.lastName + s.id + offer.sport) ^ (Date.now() & 0xffff));
    const sport = CG.SPORTS[offer.sport];
    const entry = p.sports.find((x) => x.sport === offer.sport) || {};
    const rank = CG.Rankings.player(c, offer.sport);
    const hsShort = hsShortName(p.hsName);
    const [hs1, hs2] = hsColors(p.hsName);
    const look = CG.lookOf(p);
    const team = hex(s.color, "#333333");
    let team2 = hex(s.altColor, "#ffffff");
    if (Math.abs(luma(team2) - luma(team)) < 0.15) team2 = luma(team) > 0.5 ? "#111111" : "#ffffff";
    const date = signingDate(opts.month, opts.national);
    const both = sport.genders.length > 1;
    const sportLong = both ? `${p.gender === "F" ? "Women's" : "Men's"} ${sport.name}` : sport.name;
    const kind = offer.kind;
    const pct = Math.round((offer.pct || 0) * 100);
    const award = kind === "support" ? "Admissions support (no athletics aid)"
      : kind === "appointment" ? "Appointment: tuition, room & board; service commitment"
      : kind === "d3" ? "Roster spot (Division III: no athletics aid)"
      : pct >= 100 ? "Full grant-in-aid: tuition, fees, room, board, books" : `Athletics aid: ${pct}% of cost of attendance`;
    const offerShort = kind === "support" ? "Admissions support" : kind === "appointment" ? "Academy appointment" : kind === "d3" ? "D3 roster spot" : offer.label;
    const docTitle = kind === "support" ? "Statement of Intent to Enroll" : kind === "appointment" ? "Acceptance of Appointment" : kind === "d3" ? "Division III Commitment Form" : "Athletics Aid Agreement";
    const fine = kind === "d3" ? [
      "This celebratory form recognizes the student-athlete's commitment to enroll at the institution named above and",
      "to participate in the sport listed for the academic year indicated. It is not binding on the student-athlete or",
      "the institution and carries no athletically related financial aid. The student-athlete has been admitted and any",
      "financial aid is awarded on the same basis as for all students. Signed after admission, in accordance with",
      "NCAA Division III legislation. By signing below, all parties celebrate the commitment described above.",
    ] : [
      kind === "support" ? "This statement confirms the athletics department's support of the applicant's admission for the academic year"
        : kind === "appointment" ? "This document confirms the candidate's nomination and offer of appointment to the institution for the year"
        : "This agreement confirms the institution's offer of athletics financial aid to the student-athlete named above for",
      "the academic year indicated, subject to admission, certification of initial eligibility and compliance with all",
      "conference and NCAA legislation. Aid may not be reduced or cancelled during the period of the award on the basis",
      "of athletics ability, performance or contribution to team success. The student-athlete agrees to enroll full time",
      "and participate in the sport listed. By signing below, all parties confirm the terms above are understood.",
    ];

    // Finalists on the table: your school plus two that recruited you, shuffled.
    const capSchools = [s, ...opts.decoys.slice(0, 2)];
    for (let i = capSchools.length - 1; i > 0; i--) { const r = Math.floor(R() * (i + 1)); [capSchools[i], capSchools[r]] = [capSchools[r], capSchools[i]]; }
    const chosen = capSchools.indexOf(s);
    const others = [0, 1, 2].filter((i) => i !== chosen);
    const fake = others[Math.floor(R() * others.length)];

    // Ticker: other (fictional) recruits around the country signing today.
    const pool = window.SCHOOLS.filter((x) => x.id !== s.id && CG.Recruiting.sponsors(x, offer.sport, p.gender));
    const states = Object.keys(window.CITIES || {});
    const firsts = p.gender === "F" ? FIRST_F : FIRST_M;
    const ticker = [`${p.firstName} ${p.lastName} (${entry.position || sport.name}, ${p.hsCity || ""}, ${p.hsState}) set to announce live: ${capSchools.map((x) => x.name).join(" · ")}`];
    for (let i = 0; i < 9 && pool.length; i++) {
      const sc = pool[Math.floor(R() * pool.length)], st = states[Math.floor(R() * states.length)];
      const list = (window.CITIES || {})[st] || ["Springfield"], city = list[Math.floor(R() * Math.min(10, list.length))];
      const pos = sport.positions[Math.floor(R() * sport.positions.length)];
      const stars = R() < 0.35 ? " ★★★★" : R() < 0.15 ? " ★★★★★" : "";
      ticker.push(`${pos} ${firsts[Math.floor(R() * firsts.length)]} ${LAST[Math.floor(R() * LAST.length)]} (${city}, ${st})${stars} signs with ${sc.name}`);
    }
    const adFirst = "ABCDGJKLMRST".charAt(Math.floor(R() * 12));

    return {
      seed: Math.floor(R() * 1e9), first: p.firstName, last: p.lastName, fullName: `${p.firstName} ${p.lastName}`, gender: p.gender,
      look, skin: skinOf(lookColor("skin", look.skin), p.gender === "F"),
      jersey: p.jersey !== "" && p.jersey != null ? String(p.jersey) : (entry.position || "").slice(0, 3),
      posLine: `${entry.position || ""} ${entry.position ? "· " : ""}${sportLong}`.trim(),
      stars: CG.starString(rank.stars) + (rank.natl <= 1500 ? ` · No. ${rank.natl} nationally` : ""),
      hsName: p.hsName || `${hsShort} High`, hsShort, hsCity: `${p.hsCity || ""}${p.hsCity ? ", " : ""}${p.hsState}`,
      hsLine: `${p.hsName || hsShort} · ${p.hsCity || ""}, ${p.hsState}`,
      hs1, hs2, cloth: shade(hs1, -0.45), team, team2, year: date.year, classYear: CG.CLASS_YEAR,
      school: s, capSchools, chosen, fake,
      sportName: sport.name, sportLong, offerLabel: offer.label, offerShort, award, docTitle, fine,
      eventName: kind === "d3" ? "Commitment Day" : opts.national ? "National Signing Day" : opts.late ? "Signing Day" : "Early Signing Period",
      dateLong: date.long, dateShort: date.short,
      adName: `${adFirst}. ${LAST[Math.floor(R() * LAST.length)]}`, adDate: `${date.jm + 1 === 1 ? 12 : date.jm}/${Math.min(28, date.day + 9)}/${String(date.jm === 0 ? date.year - 1 : date.year).slice(2)}`,
      ticker,
    };
  }

  CG.SigningDay = {
    // opts: { career, offer, school, decoys: [school, school], national, late, month }
    play(container, opts, onDone) { return play(container, info(opts), onDone); },
    portrait,
    END,
  };
})();
