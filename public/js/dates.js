// Date helpers. Days are 'YYYY-MM-DD' strings in the player's local calendar.
// Math is done on UTC midnights so daylight-saving changes never shift a day.

export const MS_DAY = 86400000;

export function todayStr(d = new Date()) {
  const y = d.getFullYear(), m = d.getMonth() + 1, dd = d.getDate();
  return `${y}-${String(m).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
}

export function toUTC(day) {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function fromUTC(ms) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export const addDays = (day, n) => fromUTC(toUTC(day) + n * MS_DAY);
export const diffDays = (a, b) => Math.round((toUTC(a) - toUTC(b)) / MS_DAY); // a - b

// Weeks start on Monday.
export function weekStart(day) {
  const dow = new Date(toUTC(day)).getUTCDay(); // 0 = Sunday
  return addDays(day, -((dow + 6) % 7));
}

export const weekDays = ws => Array.from({ length: 7 }, (_, i) => addDays(ws, i));
export const dayIndex = day => (new Date(toUTC(day)).getUTCDay() + 6) % 7; // Mon = 0
export const yearOf = day => Number(day.slice(0, 4));

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const dowShort = day => DOW[dayIndex(day)];
export const dowLetter = i => DOW[i][0];

export function prettyDay(day, today) {
  const n = diffDays(day, today);
  if (n === 0) return 'Today';
  if (n === -1) return 'Yesterday';
  const d = new Date(toUTC(day));
  const s = `${DOW[dayIndex(day)]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}`;
  return yearOf(day) === yearOf(today) ? s : `${s} ${yearOf(day)}`;
}

export function shortDate(day) {
  const d = new Date(toUTC(day));
  return `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`;
}
