/** Cricket helpers. Overs are written in cricket notation: "41.4" = 41 overs and 4 balls. */

/** "41.4" or 41.4 -> 250 balls. Rejects fractions above .5 (an over has 6 balls). */
export function oversToBalls(overs: string | number): number {
  const [whole, part = '0'] = String(overs).split('.');
  const balls = Number(part);
  if (!Number.isInteger(balls) || balls > 5) throw new Error(`Invalid overs value "${overs}"`);
  return Number(whole) * 6 + balls;
}

/** A batter was dismissed when outdec is neither "" (did not bat) nor "not out". */
export const isDismissed = (outdec: string) => outdec !== '' && outdec.toLowerCase() !== 'not out';

/** Run-outs are wickets that no bowler is credited with. */
export const isRunOut = (outdec: string) => /^run out/i.test(outdec);

/** Strike rate as the API writes it: runs*100/balls, at most 2 decimals, "0" for 0 balls. */
export function strikeRate(runs: number, balls: number): number {
  return balls === 0 ? 0 : Math.round((runs * 10000) / balls) / 100;
}

/** Last word of a name, for the player search ("Shubman Gill" -> "Gill"). */
export const surname = (name: string) => name.trim().split(/\s+/).pop() ?? name;
