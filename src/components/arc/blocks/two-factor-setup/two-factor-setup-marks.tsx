import { useId, type SVGProps } from "react";

type MarkProps = Omit<SVGProps<SVGSVGElement>, "children"> & { size?: number };

/** Google Authenticator: the asterisk mark in Google's four brand colors. */
export function GoogleAuthenticatorMark({ size = 16, ...props }: MarkProps) {
  const arms: Array<[number, string]> = [[-90, "#EA4335"], [-30, "#4285F4"], [30, "#4285F4"], [90, "#34A853"], [150, "#FBBC04"], [210, "#EA4335"]];
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false" {...props}>
    {arms.map(([angle, color]) => <line key={angle} x1="12" y1="12" x2={12 + 8.6 * Math.cos(angle * Math.PI / 180)} y2={12 + 8.6 * Math.sin(angle * Math.PI / 180)} stroke={color} strokeWidth="4.4" strokeLinecap="round" />)}
    <circle cx="12" cy="12" r="2.6" fill="#4285F4" />
  </svg>;
}

/** 1Password, brand blue (Simple Icons). */
export function OnePasswordMark({ size = 16, ...props }: MarkProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false" {...props}>
    <path fill="#145FE4" d="M12 0c6.627 0 12 5.373 12 12 0 6.628-5.373 12-12 12S0 18.628 0 12C0 5.373 5.373 0 12 0m-.893 4.86c-.485 0-.727.001-.913.095a.87.87 0 0 0-.378.379c-.094.185-.095.428-.095.912v2.747c0 .12 0 .182.016.238q.02.075.065.138a1 1 0 0 0 .175.162l.695.564c.113.092.17.139.19.194a.22.22 0 0 1 0 .15c-.02.056-.077.102-.19.194l-.695.564a1 1 0 0 0-.175.162.4.4 0 0 0-.065.138 1 1 0 0 0-.016.238v6.019c0 .485 0 .728.095.913a.87.87 0 0 0 .378.378c.186.094.428.094.913.094h1.786c.485 0 .727 0 .913-.094a.87.87 0 0 0 .378-.378c.095-.185.095-.428.095-.913v-2.747c0-.12 0-.182-.016-.238a.4.4 0 0 0-.065-.138 1 1 0 0 0-.175-.162l-.695-.564c-.113-.092-.17-.138-.191-.193a.22.22 0 0 1 0-.152c.02-.055.078-.1.19-.193l.696-.564a1 1 0 0 0 .175-.162.4.4 0 0 0 .065-.138 1 1 0 0 0 .016-.238V6.246c0-.484 0-.727-.095-.912a.87.87 0 0 0-.378-.379c-.186-.094-.428-.094-.913-.094Z" />
  </svg>;
}

/** Northwind: the sample company used across Arc's demos. A plain mark with no container: a north-pointing arrow
 *  split into two facets. The left facet catches the light with a soft gradient, the right one stays solid, so the
 *  arrow reads as a folded, three-dimensional needle. It follows currentColor, so it is a calm gray gradient in
 *  light and dark themes alike. Copy this into each component's own marks file; never import across components. */
export function NorthwindMark({ title = "Northwind", ...props }: SVGProps<SVGSVGElement> & { title?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 24 24" width={16} height={16} role="img" aria-label={title} {...props}>
      <defs>
        <linearGradient id={`${id}-light`} x1="8" y1="3" x2="8" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="currentColor" stopOpacity=".42" />
          <stop offset="1" stopColor="currentColor" stopOpacity=".72" />
        </linearGradient>
        <linearGradient id={`${id}-dark`} x1="16" y1="3" x2="16" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="currentColor" stopOpacity=".88" />
          <stop offset="1" stopColor="currentColor" stopOpacity="1" />
        </linearGradient>
      </defs>
      <path d="M12 2.5 4.75 20.75 12 16.9Z" fill={`url(#${id}-light)`} />
      <path d="M12 2.5 19.25 20.75 12 16.9Z" fill={`url(#${id}-dark)`} />
    </svg>
  );
}
