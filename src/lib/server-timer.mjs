export const DAY = 86400000;
export const LIFETIME = 7 * DAY;
export const SERVER_STORE = 'rr_wipe_servers';
const validTime = n => Number.isFinite(n) && n >= 0 && n <= 4102444800000;
export function stateId(value, region = 'eu') {
  const text = String(value ?? '').trim().toUpperCase();
  const match = text.match(/^(?:(EU|US|NA)(?:-?0)?[\s-]*)?(\d{1,6})$/);
  if (!match || Number(match[2]) < 1) return null;
  return `${match[1] === 'US' || match[1] === 'NA' || (!match[1] && region === 'us') ? 'US' : 'EU'}-0 ${Number(match[2])}`;
}
export function timerFromLifetime(days, hours, minutes, observedAt = Date.now()) {
  if (![days, hours, minutes].every(Number.isInteger) || days < 0 || days > 7 || hours < 0 || hours > 23 || minutes < 0 || minutes > 59 || !validTime(observedAt)) throw Error('Enter whole days (0–7), hours (0–23) and minutes (0–59).');
  const age = days * DAY + hours * 3600000 + minutes * 60000;
  if (age > LIFETIME || observedAt > Date.now() + 60000) throw Error('Use a Lifetime of seven days or less and a reading time that is not in the future.');
  return timerFromOpening(observedAt - age, { source: 'manual-lifetime', checkedAt: observedAt });
}
export function timerFromOpening(startAt, extra = {}) {
  if (!validTime(startAt) || !validTime(startAt + LIFETIME)) throw Error('Enter a valid opening date and time.');
  return { startAt, wipeAt: startAt + LIFETIME, periodDays: 7, ...extra };
}
export function timerState(timer, now = Date.now()) {
  const end = timer.wipeAt;
  return { remaining: Math.max(0, end - now), elapsed: Math.max(0, now - timer.startAt), progress: Math.max(0, Math.min(1, (now - timer.startAt) / (end - timer.startAt))), reached: now >= end, future: now < timer.startAt };
}
export function duration(ms, seconds = false) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 86400)}d ${Math.floor(total % 86400 / 3600)}h ${Math.floor(total % 3600 / 60)}m${seconds ? ` ${total % 60}s` : ''}`;
}
export function cleanTimers(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 60).flatMap((row, index) => {
    if (!row || typeof row.name !== 'string' || !validTime(row.startAt) || !Number.isInteger(row.periodDays) || row.periodDays < 1 || row.periodDays > 36500) return [];
    const end = row.startAt + row.periodDays * DAY;
    if (!validTime(end) || (row.version === 2 && row.wipeAt !== end)) return [];
    return [{ version: 2, id: typeof row.id === 'string' && /^[a-z\d-]{1,80}$/i.test(row.id) ? row.id : `legacy-${index}-${row.startAt}`, name: row.name.slice(0, 80), ...(row.veteran === true ? { veteran: true } : {}), startAt: row.startAt, wipeAt: end, periodDays: row.periodDays, serverId: stateId(row.serverId) || null, region: row.region === 'us' ? 'us' : 'eu', source: ['metaforge', 'tracker', 'status', 'manual-lifetime', 'manual-opening'].includes(row.source) ? row.source : 'legacy', checkedAt: validTime(row.checkedAt) ? row.checkedAt : null }];
  });
}
export function calendar(timer, now = Date.now()) {
  const stamp = n => new Date(n).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const escape = s => String(s).replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/[,;]/g, '\\$&');
  const name = escape(timer.name || timer.serverId || 'My ROB RUN server');
  const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//ROB RUN Companion//Federal Raid Timer//EN','CALSCALE:GREGORIAN','BEGIN:VEVENT',`UID:raid-${Math.trunc(timer.wipeAt)}-${encodeURIComponent(timer.serverId || 'manual')}@robrun.win`,`DTSTAMP:${stamp(now)}`,`DTSTART:${stamp(timer.wipeAt)}`,`DTEND:${stamp(timer.wipeAt + 900000)}`,`SUMMARY:${name} - estimated Federal Raid`,'DESCRIPTION:Estimated from server opening or Lifetime. Verify in game. This is not an official maintenance notice.','URL:https://robrun.win/servers/','BEGIN:VALARM','TRIGGER:-PT1H','ACTION:DISPLAY',`DESCRIPTION:${name} - estimated Federal Raid in 1 hour`,'END:VALARM','END:VEVENT','END:VCALENDAR',''];
  const encoder = new TextEncoder();
  return lines.map(line => {
    let output = '', bytes = 0;
    for (const char of line) {
      const size = encoder.encode(char).length;
      if (bytes + size > 75) { output += '\r\n '; bytes = 1; }
      output += char; bytes += size;
    }
    return output;
  }).join('\r\n');
}
