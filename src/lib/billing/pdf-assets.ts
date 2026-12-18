import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import * as fontkit from "fontkit";

/** Fuentes y logo de la factura impresa (assets/billing, fuera de /public). */
const DIR = path.join(process.cwd(), "assets", "billing");
export const FONTS = {
  regular: path.join(DIR, "fonts", "Inter-Regular.ttf"),
  semibold: path.join(DIR, "fonts", "Inter-SemiBold.ttf"),
  bold: path.join(DIR, "fonts", "Inter-Bold.ttf"),
  stamp: path.join(DIR, "fonts", "BebasNeue-Regular.ttf"),
  signature: path.join(DIR, "fonts", "MrsSaintDelafield-Regular.ttf"),
};

export const INK = "#1d3a9a";

let defaultLogo: string | null | undefined;
/** SVG del logo: el de Ajustes de facturación o, si no hay, assets/billing/logo.svg. */
export function logoSvg(custom?: string | null): string | null {
  if (custom?.trim().startsWith("<svg") || custom?.trim().startsWith("<?xml")) return custom;
  if (defaultLogo === undefined) {
    try {
      defaultLogo = readFileSync(path.join(DIR, "logo.svg"), "utf8");
    } catch {
      defaultLogo = null;
    }
  }
  return defaultLogo;
}

/** Cambia todos los colores de trazo/relleno del logo por uno solo (tinta o gris para térmica). */
function recolor(svg: string, color: string) {
  // Las máscaras (<defs>) conservan su blanco/negro: si se tiñen, el logo sale transparente.
  const parts = svg.split(/(<defs>[\s\S]*?<\/defs>)/);
  return parts
    .map((p) => (p.startsWith("<defs>") ? p.replace(/<linearGradient[\s\S]*?<\/linearGradient>/g, "") : p.replace(/(stroke|fill)="(?!none)(?!url)[^"]*"/g, (_m, attr) => `${attr}="${color}"`)))
    .join("")
    .replace(/<rect[^>]*fill="url\([^"]*\)"[^>]*\/>/g, "")
    .replace(/<title>[\s\S]*?<\/title>/, "");
}

const pngCache = new Map<string, Buffer>();
async function cached(key: string, make: () => Promise<Buffer>) {
  const hit = pngCache.get(key);
  if (hit) return hit;
  const png = await make();
  if (pngCache.size > 64) pngCache.delete(pngCache.keys().next().value!);
  pngCache.set(key, png);
  return png;
}

/** Logo como PNG nítido para el PDF. */
export async function logoPng(svg: string, color: string, px = 512) {
  return cached(`logo:${color}:${px}:${svg.length}:${svg.slice(-80)}`, () => sharp(Buffer.from(recolor(svg, color)), { density: 600 }).resize(px, px, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer());
}

// ─── Sello ────────────────────────────────────────────────────────

type Font = { unitsPerEm: number; layout: (s: string) => { glyphs: { path: { toSVG: () => string } }[]; positions: { xAdvance: number }[] } };
let stampFont: Font | null = null;
const font = () => (stampFont ??= fontkit.create(readFileSync(FONTS.stamp)) as unknown as Font);

/** Texto curvado sobre un círculo, glifo a glifo, como trazos (no depende de fuentes del sistema). */
function arcText(text: string, r: number, size: number, where: "top" | "bottom", tracking = 0.08) {
  const f = font();
  const run = f.layout(text);
  const k = size / f.unitsPerEm;
  const adv = run.positions.map((p) => p.xAdvance * k + size * tracking);
  const total = adv.reduce((a, b) => a + b, 0) - size * tracking;
  const span = (total / r) * (180 / Math.PI);
  let s = "";
  let along = 0;
  run.glyphs.forEach((g, i) => {
    const mid = along + (adv[i] - size * tracking) / 2;
    const deg = where === "top" ? -90 - span / 2 + (mid / r) * (180 / Math.PI) : 90 + span / 2 - (mid / r) * (180 / Math.PI);
    const rad = (deg * Math.PI) / 180;
    const x = 300 + r * Math.cos(rad);
    const y = 300 + r * Math.sin(rad);
    const rot = where === "top" ? deg + 90 : deg - 90;
    const half = (adv[i] - size * tracking) / 2 / k;
    s += `<path transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${rot.toFixed(2)}) scale(${k.toFixed(5)} ${(-k).toFixed(5)}) translate(${(-half).toFixed(1)} 0)" d="${g.path.toSVG()}"/>`;
    along += adv[i];
  });
  return s;
}

function lineText(text: string, cy: number, size: number, tracking = 0.06) {
  const f = font();
  const run = f.layout(text);
  const k = size / f.unitsPerEm;
  const adv = run.positions.map((p) => p.xAdvance * k + size * tracking);
  const total = adv.reduce((a, b) => a + b, 0) - size * tracking;
  let x = 300 - total / 2;
  let s = "";
  run.glyphs.forEach((g, i) => {
    s += `<path transform="translate(${x.toFixed(2)} ${cy}) scale(${k.toFixed(5)} ${(-k).toFixed(5)})" d="${g.path.toSVG()}"/>`;
    x += adv[i];
  });
  return s;
}

const star = (cx: number, cy: number, r: number) => {
  const p = Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.42 : r;
    return `${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`;
  });
  return `<polygon points="${p.join(" ")}"/>`;
};

/** Generador pseudoaleatorio con semilla: cada factura recibe un sello un poco distinto, pero estable. */
function seeded(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
}

export type SealInput = { name: string; bottom: string; center?: string; logo: string | null; seed: string };

/**
 * Sello de goma en tinta azul: anillos, nombre en arco, RNC abajo y el logo al centro.
 * La textura (bordes que se corren, poros sin tinta y presión desigual) se hace con filtros SVG
 * y se rasteriza con transparencia, así lo que está debajo (la firma) se sigue viendo.
 */
export async function sealPng(input: SealInput, px = 900) {
  const key = `seal:${px}:${JSON.stringify(input)}`;
  return cached(key, async () => {
    const rnd = seeded(input.seed);
    const s1 = Math.floor(rnd() * 1000);
    const s2 = Math.floor(rnd() * 1000);
    const s3 = Math.floor(rnd() * 1000);
    const tilt = -14 + rnd() * 10;
    const name = input.name.toUpperCase();
    const nameSize = Math.min(50, Math.max(34, 1250 / Math.max(10, name.length)));
    let logo = "";
    if (input.logo) {
      const inner = recolor(input.logo, INK)
        .replace(/^[\s\S]*?<svg[^>]*>/, "")
        .replace(/<\/svg>\s*$/, "");
      const vb = /viewBox="([\d.\s-]+)"/.exec(input.logo)?.[1].split(/\s+/).map(Number) ?? [0, 0, 100, 100];
      const box = 150;
      const scale = box / Math.max(vb[2], vb[3]);
      logo = `<g transform="translate(${300 - (vb[2] * scale) / 2} ${262 - (vb[3] * scale) / 2}) scale(${scale}) translate(${-vb[0]} ${-vb[1]})">${inner}</g>`;
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600">
  <defs>
    <filter id="ink" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.022" numOctaves="2" seed="${s1}" result="warp"/>
      <feDisplacementMap in="SourceGraphic" in2="warp" scale="9" xChannelSelector="R" yChannelSelector="G" result="wob"/>
      <feGaussianBlur in="wob" stdDeviation="0.9" result="bleed"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.62" numOctaves="2" seed="${s2}" result="grain"/>
      <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  6 0 0 0 -1.55" result="pores"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="3" seed="${s2 + 7}" result="blot"/>
      <feColorMatrix in="blot" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  3.4 0 0 0 -0.75" result="blots"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.0045" numOctaves="2" seed="${s3}" result="press"/>
      <feColorMatrix in="press" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  2.2 0 0 0 -0.2" result="pressure"/>
      <feComposite in="bleed" in2="pores" operator="in" result="a"/>
      <feComposite in="a" in2="blots" operator="in" result="a2"/>
      <feComposite in="a2" in2="pressure" operator="in" result="b"/>
      <feComponentTransfer in="b"><feFuncA type="gamma" amplitude="1.05" exponent="0.75" offset="0"/></feComponentTransfer>
    </filter>
  </defs>
  <g filter="url(#ink)" transform="rotate(${tilt.toFixed(1)} 300 300)">
    <g fill="none" stroke="${INK}">
      <circle cx="300" cy="300" r="282" stroke-width="13"/>
      <circle cx="300" cy="300" r="258" stroke-width="3.5"/>
      <circle cx="300" cy="300" r="172" stroke-width="3.5"/>
      <circle cx="300" cy="300" r="162" stroke-width="9"/>
    </g>
    <g fill="${INK}">
      ${arcText(name, 200, nameSize, "top")}
      ${arcText(input.bottom.toUpperCase(), 238, 40, "bottom", 0.12)}
      ${star(85, 300, 15)}${star(515, 300, 15)}
      ${input.center ? lineText(input.center.toUpperCase(), 384, 30, 0.1) : ""}
    </g>
    ${logo}
  </g>
</svg>`;
    return sharp(Buffer.from(svg), { density: (72 * px) / 600 }).png().toBuffer();
  });
}
