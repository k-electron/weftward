/** Natural dyes, from docs/DESIGN.md, plus the shades the canvas needs. */
export const DYE = {
  indigo: 0x141c33,
  indigoDeep: 0x0d1224,
  woad: 0x3d6a8f,
  linen: 0xefe6d2,
  weld: 0xe6b549,
  madder: 0xc2492f,
  verdigris: 0x5a9c86,
  walnut: 0x2a2320,
  oak: 0x7a5636,
  oakLight: 0xa57a4c,
  oakDark: 0x4a3324,
  brass: 0xc09448,
  moss: 0x5f7a52,
  mossDark: 0x3f5540,
  stone: 0x6d6a74,
  stoneDark: 0x454452,
  plum: 0x6a4a63,
  rose: 0xb0706a,
  dust: 0xf0cf7a,
  mothTaupe: 0x9d8b76,
  mothPale: 0xc4b59c,
  mothShadow: 0x5d5062,
} as const;

type Rgb = [number, number, number];

function rgb(hex: number): Rgb {
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}

/** 3D vertex colours are linear light; the dye table is sRGB. */
export function linear(hex: number): Rgb {
  const out = rgb(hex);
  for (let i = 0; i < 3; i++) {
    const c = out[i] as number;
    out[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }
  return out;
}

export function mix(a: number, b: number, t: number): number {
  const ca = rgb(a);
  const cb = rgb(b);
  let out = 0;
  for (let i = 0; i < 3; i++) {
    const v = Math.round(((ca[i] as number) * (1 - t) + (cb[i] as number) * t) * 255);
    out = (out << 8) | Math.max(0, Math.min(255, v));
  }
  return out;
}
