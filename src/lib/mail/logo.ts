/**
 * Logo «JJ» de juliojimenezdev.com (los mismos trazos que los SVG de la web).
 * light: J blanca y J menta, para fondos oscuros · dark: las dos en verde oscuro, para fondos claros · white: todo blanco.
 */
export type LogoVariant = "light" | "dark" | "white";

const BACK = "M22 28 H49.0 M44.5 28 V60.4 C44.5 73.0 36.4 80.2 25.6 80.2 C18.4 80.2 13.0 76.6 10.3 71.2";
const FRONT = "M44 16 H74.0 M69.0 16 V52.0 C69.0 66.0 60.0 74.0 48.0 74.0 C40.0 74.0 34.0 70.0 31.0 64.0";
const SKEW = "translate(50 50) skewX(-12) translate(-44 -48)";
const COLORS: Record<LogoVariant, [string, string]> = { light: ["#6bfdd9", "#ffffff"], dark: ["#163031", "#163031"], white: ["#ffffff", "#ffffff"] };

export function jjLogoSvg(v: LogoVariant = "light") {
  const [back, front] = COLORS[v];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><mask id="jj-cut" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100"><rect width="100" height="100" fill="#fff"/><path d="${FRONT}" fill="none" stroke="#000" stroke-width="21" transform="${SKEW}"/></mask></defs><g fill="none" stroke-linecap="butt" stroke-linejoin="miter" stroke-width="10"><path d="${BACK}" stroke="${back}" mask="url(#jj-cut)" transform="${SKEW}"/><path d="${FRONT}" stroke="${front}" transform="${SKEW}"/></g></svg>`;
}
