/**
 * Each isle's own pair of dyes: its sky in a crossing, the bands woven there, and its patch in
 * Homerow's sky. `main` carries the colour, `second` the trim.
 */
import { DYE } from './palette.ts';

export interface Dyes {
  main: number;
  second: number;
}

const PAIRS: Dyes[] = [
  { main: 0xc99a2e, second: 0xead9a0 }, // Pinfold: weld and straw
  { main: 0x3f6fc0, second: 0xdce6ee }, // The Two Masts: woad and sailcloth
  { main: 0x1f9a96, second: 0xa6e6d4 }, // Ringmere: pond water
  { main: 0xc4558a, second: 0xf3c4c0 }, // Thimble Cay: cochineal and blossom
  { main: 0x7c8796, second: 0xd88a52 }, // Buttontin: tin and copper
  { main: 0xb8373f, second: 0x4f9466 }, // Mitten Holm: crimson and fir, one each side
  { main: 0x8550b4, second: 0xcbb4ea }, // Twinsby: orchil and lavender
  { main: 0xdc7424, second: 0x34487c }, // Lantern Head: lamp amber and night
  { main: 0x829a34, second: 0xe9e6b4 }, // Longwarp: olive and cream
  { main: 0xe8957a, second: 0xbfdcf0 }, // Morrow: dawn and frost
];

export function dyesFor(level: number): Dyes {
  return PAIRS[(level - 1) % PAIRS.length] as Dyes;
}

/** The sky away from any isle. */
export const PLAIN_DYES: Dyes = { main: DYE.woad, second: 0xc7c2b0 };
