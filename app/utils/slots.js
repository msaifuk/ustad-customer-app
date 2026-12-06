import { t } from './i18n';
// Time slots for "book for later". Pakistan time (UTC+5, no daylight saving).
// Matches the server rules: 8:00 AM to 8:00 PM, every 30 minutes, 1 hour to 7 days ahead.
const PK = 5 * 3600000;
const DAY = 86400000;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function timeLabel(date) {
  const pk = new Date(new Date(date).getTime() + PK);
  let h = pk.getUTCHours();
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${String(pk.getUTCMinutes()).padStart(2, '0')} ${ampm}`;
}

export function dayLabel(date, now = new Date()) {
  const pk = new Date(new Date(date).getTime() + PK);
  const today = Math.floor((now.getTime() + PK) / DAY);
  const that = Math.floor(pk.getTime() / DAY);
  if (that === today) return t('Aaj');
  if (that === today + 1) return t('Kal');
  return `${t(DAYS[pk.getUTCDay()])} ${pk.getUTCDate()} ${t(MONTHS[pk.getUTCMonth()])}`;
}

// "Kal, 3:30 PM"
export function slotLabel(date, now = new Date()) {
  return `${dayLabel(date, now)}, ${timeLabel(date)}`;
}

// Days (up to 8 calendar days) that still have at least one free slot, each with its slots.
export function availableDays(now = new Date()) {
  const earliest = now.getTime() + 60 * 60000;
  const latest = now.getTime() + 7 * DAY;
  const firstDay = Math.floor((now.getTime() + PK) / DAY);
  const days = [];
  for (let d = firstDay; d <= firstDay + 7; d++) {
    const slots = [];
    for (let m = 8 * 60; m <= 20 * 60; m += 30) {
      const t = d * DAY + m * 60000 - PK; // UTC time of this Pakistan slot
      if (t >= earliest && t <= latest) slots.push(new Date(t));
    }
    if (slots.length) days.push({ key: d, label: dayLabel(slots[0], now), slots });
  }
  return days;
}
