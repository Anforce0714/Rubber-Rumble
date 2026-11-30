// Cartoon face for the reward skin. Drawn from simple shapes, so there are no image
// files: the same shape list is drawn on the game canvas and turned into an SVG for
// the shop and menu previews. Coordinates are in eraser pixels: x -46..46, y -21.5..21.5
// (the top face of the eraser), with the face "upright" toward -y.

const DARK = "#2b2b3a";

const star = (cx, cy, r) => [
  [cx, cy - r], [cx + r * 0.28, cy - r * 0.28], [cx + r, cy], [cx + r * 0.28, cy + r * 0.28],
  [cx, cy + r], [cx - r * 0.28, cy + r * 0.28], [cx - r, cy], [cx - r * 0.28, cy - r * 0.28]
];

export const FACE_SHAPES = [
  // rosy cheeks
  { t: "ellipse", cx: -28, cy: 7, rx: 6.5, ry: 3.8, fill: "rgba(255,105,135,0.6)" },
  { t: "ellipse", cx: 28, cy: 7, rx: 6.5, ry: 3.8, fill: "rgba(255,105,135,0.6)" },

  // eyebrows
  { t: "path", d: [["M", -22, -14.5], ["Q", -14.5, -19, -7, -14.5]], stroke: DARK, sw: 1.9 },
  { t: "path", d: [["M", 7, -14.5], ["Q", 14.5, -19, 22, -14.5]], stroke: DARK, sw: 1.9 },

  // eyes: white, pupil, shine
  { t: "ellipse", cx: -14, cy: -3, rx: 7.5, ry: 9.5, fill: "#ffffff", stroke: DARK, sw: 1.6 },
  { t: "ellipse", cx: 14, cy: -3, rx: 7.5, ry: 9.5, fill: "#ffffff", stroke: DARK, sw: 1.6 },
  { t: "ellipse", cx: -12.8, cy: -2.2, rx: 4.3, ry: 5.8, fill: DARK },
  { t: "ellipse", cx: 15.2, cy: -2.2, rx: 4.3, ry: 5.8, fill: DARK },
  { t: "circle", cx: -14.2, cy: -4.8, r: 1.9, fill: "#ffffff" },
  { t: "circle", cx: 13.8, cy: -4.8, r: 1.9, fill: "#ffffff" },

  // open smile with tongue
  { t: "path", d: [["M", -9, 7.5], ["Q", 0, 19, 9, 7.5], ["Z"]], fill: "#7a1f3d" },
  { t: "ellipse", cx: 0, cy: 13.2, rx: 3.8, ry: 2.2, fill: "#ff7f9f" },
  { t: "path", d: [["M", -9, 7.5], ["Q", 0, 19, 9, 7.5], ["Z"]], stroke: DARK, sw: 1.8 },

  // sparkles
  { t: "poly", pts: star(36, -13, 5.5), fill: "rgba(255,255,255,0.95)" },
  { t: "poly", pts: star(-37, -10, 3.2), fill: "rgba(255,255,255,0.85)" }
];

function tracePath(ctx, d) {
  ctx.beginPath();
  for (const c of d) {
    if (c[0] === "M") ctx.moveTo(c[1], c[2]);
    else if (c[0] === "Q") ctx.quadraticCurveTo(c[1], c[2], c[3], c[4]);
    else if (c[0] === "L") ctx.lineTo(c[1], c[2]);
    else if (c[0] === "Z") ctx.closePath();
  }
}

// Draw the face on a canvas whose origin is the centre of the eraser's top face
export function drawFace(ctx) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  for (const s of FACE_SHAPES) {
    if (s.t === "ellipse") {
      ctx.beginPath();
      ctx.ellipse(s.cx, s.cy, s.rx, s.ry, 0, 0, Math.PI * 2);
    } else if (s.t === "circle") {
      ctx.beginPath();
      ctx.arc(s.cx, s.cy, s.r, 0, Math.PI * 2);
    } else if (s.t === "path") {
      tracePath(ctx, s.d);
    } else if (s.t === "poly") {
      ctx.beginPath();
      s.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
    }

    if (s.fill) {
      ctx.fillStyle = s.fill;
      ctx.fill();
    }
    if (s.stroke) {
      ctx.strokeStyle = s.stroke;
      ctx.lineWidth = s.sw || 1.5;
      ctx.stroke();
    }
  }

  ctx.restore();
}

// The same face as an SVG string (for CSS backgrounds in the shop and menu)
export function faceSvg() {
  const attr = s => {
    const fill = s.fill ? `fill="${s.fill}"` : 'fill="none"';
    const stroke = s.stroke ? `stroke="${s.stroke}" stroke-width="${s.sw || 1.5}" stroke-linecap="round" stroke-linejoin="round"` : "";
    return `${fill} ${stroke}`;
  };

  const body = FACE_SHAPES.map(s => {
    if (s.t === "ellipse") return `<ellipse cx="${s.cx}" cy="${s.cy}" rx="${s.rx}" ry="${s.ry}" ${attr(s)}/>`;
    if (s.t === "circle") return `<circle cx="${s.cx}" cy="${s.cy}" r="${s.r}" ${attr(s)}/>`;
    if (s.t === "poly") return `<polygon points="${s.pts.map(p => p.join(",")).join(" ")}" ${attr(s)}/>`;
    const d = s.d.map(c => c.join(" ")).join(" ");
    return `<path d="${d}" ${attr(s)}/>`;
  }).join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-46 -21.5 92 43">${body}</svg>`;
}

export function faceSvgUrl() {
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(faceSvg())}")`;
}