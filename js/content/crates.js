export const CRATE_ODDS = [
  ['weapon', 0.68], ['repair', 0.12], ['shield', 0.07], ['nitro', 0.07], ['damage', 0.06],
];
export const CRATE_EFFECTS = { repair: 130, shield: 5, nitro: 1, damage: 8 };
export const CRATE_R = 7;
export const CRATE_RESPAWN = 5;
export const cratesFor = cars => 2 + cars * 2;
