// Every player-facing string in Pop Rush, in one table so a translation is a data change.
// Sentence case per the style card. No localisation system exists yet; screens read from STR only.

/** Player-facing strings (English). */
export const STR = {
  titleTop: 'Pop',
  titleBottom: 'Rush',
  play: 'Play',
  best: (n: number) => `Best ${n}`,
  paused: 'Paused',
  leaveGame: 'Leave game?',
  resume: 'Resume',
  home: 'Home',
  leave: 'Leave',
  partyOver: "Party's over",
  newBest: 'New best!',
  retry: 'Again',
  plus: (n: number) => `+${n}`,
  goldTag: 'x5',
} as const;
