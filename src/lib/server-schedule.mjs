import { DAY } from './server-timer.mjs';

// Kefir, 4 Nov 2026. These are daily plans, never observations of actual States.
export const scheduleSource = 'https://steamcommunity.com/ogg/4262460/announcements/detail/712291399099220570';
export const openingRegions = [
  { key: 'eu', name: 'Europe', label: '17:00 UTC' },
  { key: 'us', name: 'East US', label: '20:00 New York' },
];
const newYork = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', hourCycle: 'h23', hour: '2-digit',
});

export function nextOpening(region, now = Date.now()) {
  if (!Number.isFinite(now) || !['eu', 'us'].includes(region)) throw new RangeError('Invalid schedule input');
  const midnight = Math.floor(now / DAY) * DAY;
  // 20:00 New York falls at 00:00 or 01:00 on the next UTC day.
  // Evaluate each candidate date separately so a DST change does not shift the next event.
  for (const date of [midnight, midnight + DAY]) {
    const hour = region === 'eu' ? 17 : 20 - Number(newYork.format(date));
    const at = date + hour * 3600000;
    if (at > now) return at;
  }
  throw new RangeError('Invalid schedule date');
}

export function openingCountdown(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(n => String(n).padStart(2, '0')).join(':');
}

export function openingCalendar(region, now = Date.now()) {
  const at = nextOpening(region, now);
  const name = openingRegions.find(r => r.key === region).name;
  const stamp = t => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ROB RUN Companion//Openings//EN',
    'BEGIN:VEVENT', `UID:opening-${region}-${at}@robrun.win`, `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(at)}`, `DTEND:${stamp(at + 900000)}`,
    `SUMMARY:ROB RUN - ${name} scheduled opening`,
    'DESCRIPTION:Planned time only. Check State Selection in game.',
    'URL:https://robrun.win/servers/#openings', 'BEGIN:VALARM',
    at - now > 600000 ? 'TRIGGER:-PT10M' : 'TRIGGER:PT0S',
    'ACTION:DISPLAY', `DESCRIPTION:ROB RUN - ${name} scheduled opening`,
    'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}
