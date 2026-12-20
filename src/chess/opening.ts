const OPENINGS: readonly [string, string][] = [
  ['e4 e5 Nf3 Nc6 Bb5', 'Ruy López'],
  ['e4 e5 Nf3 Nc6 Bc4', 'Italian Game'],
  ['e4 c5', 'Sicilian Defence'],
  ['d4 d5 c4', "Queen's Gambit"],
  ['e4 e6', 'French Defence'],
  ['e4 c6', 'Caro-Kann Defence'],
  ['d4 Nf6 c4 g6', 'King’s Indian Defence'],
];

/** Returns the first recognized opening prefix from the current main-line SAN. */
export function recognizeOpening(san: readonly string[]): string {
  const moves = san.slice(0, 6).join(' ');
  return OPENINGS.find(([prefix]) => moves.startsWith(prefix))?.[1]
    || (moves ? 'Opening not identified yet' : 'Waiting for the first moves');
}
