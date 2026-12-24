'use strict';
/* ---------- Data from the timer app (versions 1-17) ----------
 * This app used to be a session timer with a shift log. Its data stays untouched under the old
 * key, as a way back; the wallet only reads the jobs and shifts from it, once. The same code
 * reads JSON backups made by those versions.
 */
const TIMER_KEY = 'session-timer.v1';
const TIMER_SETTINGS_KEY = 'session-timer.settings';

const isTimerData = (s) => !!s && Array.isArray(s.activities) && Array.isArray(s.sessions);

// Returns { jobs, shifts }: jobs = [{ id, name, hours, amount, archived }],
// shifts = [{ id, jobId, date: 'YYYY-MM-DD', hours, amount }].
function readTimerData(old) {
  const version = old.version || 1;
  const okNum = (n) => Number.isFinite(n) && n >= 0;
  const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const localDate = (ms) => {
    const d = new Date(ms);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const jobs = (Array.isArray(old.jobs) ? old.jobs : [])
    .filter((j) => j && j.id && typeof j.name === 'string' && okNum(j.hours) && okNum(j.amount))
    .map((j) => ({ id: j.id, name: j.name, hours: j.hours, amount: j.amount, color: j.color, archived: !!j.archived }));
  const shifts = (Array.isArray(old.shifts) ? old.shifts : [])
    .filter((x) => x && x.id && jobs.some((j) => j.id === x.jobId) && /^\d{4}-\d{2}-\d{2}$/.test(x.date) && okNum(x.hours) && okNum(x.amount))
    .map((x) => ({ id: x.id, jobId: x.jobId, date: x.date, hours: x.hours, amount: x.amount }));

  // Versions 12-13 kept money on the timers: earnings = [{ id, activityId, subjectId, amount, at }].
  // Hours come from the time tracked for that job on that day (counted once).
  const usedTime = new Set();
  const worked = (s) => {
    const pauses = (s.pauses || []).reduce((n, p) => n + Math.max(0, Math.min(p.end ?? s.end, s.end) - Math.max(p.start, s.start)), 0);
    return Math.max(0, s.end - s.start - pauses);
  };
  for (const e of Array.isArray(old.earnings) ? old.earnings : []) {
    const a = e && old.activities.find((x) => x.id === e.activityId);
    if (!a || !e.id || !Number.isFinite(e.at) || !(Number.isFinite(e.amount) && e.amount > 0)) continue;
    const id = `earning-${e.id}`;
    if (shifts.some((x) => x.id === id)) continue;
    const subject = (a.subjects || []).find((sb) => sb.id === e.subjectId);
    const name = (subject || a).name;
    const date = localDate(e.at);
    const timeKey = `${date}|${a.id}|${subject ? subject.id : ''}`;
    let ms = 0;
    if (!usedTime.has(timeKey)) {
      usedTime.add(timeKey);
      ms = old.sessions.filter((x) => x.activityId === a.id && x.end !== null && localDate(x.start) === date
        && (x.subjectId || null) === (subject ? subject.id : null)).reduce((n, x) => n + worked(x), 0);
    }
    const hours = Math.min(24, Math.round(ms / 3600000 * 100) / 100);
    let j = jobs.find((x) => same(x.name, name));
    if (!j) jobs.push(j = { id: `job-${e.id}`, name, hours, amount: e.amount, archived: false });
    shifts.push({ id, jobId: j.id, date, hours, amount: e.amount });
  }

  // Money without a subject became a job named after its timer, with a button nobody asked for.
  if (version < 4) {
    for (const j of jobs) {
      const own = shifts.filter((x) => x.jobId === j.id);
      if (own.length && own.every((x) => x.id.startsWith('earning-'))
        && (/^work(ing)?$/i.test(j.name.trim()) || old.activities.some((a) => same(a.name, j.name)))) j.archived = true;
    }
  }

  // Version 17 added this job and one earlier shift. Not every phone had that version.
  if (version < 5) {
    let j = jobs.find((x) => same(x.name, 'Maja'));
    if (!j) jobs.push(j = { id: 'job-maja', name: 'Maja', hours: 0, amount: 100, archived: false });
    const date = '2026-12-20';
    if (!shifts.some((x) => x.jobId === j.id && x.date === date)) shifts.push({ id: 'maja-2026-12-20', jobId: j.id, date, hours: 0, amount: 100 });
  }
  return { jobs, shifts };
}

// The timer app sent hourly reminders through a small server. Stop them on this phone.
async function stopOldReminders() {
  try {
    if (!('serviceWorker' in navigator) || localStorage.getItem('lova.reminders-stopped')) return;
    const reg = await navigator.serviceWorker.ready;
    const sub = reg.pushManager && await reg.pushManager.getSubscription();
    if (sub) await sub.unsubscribe();
    const { deviceId } = JSON.parse(localStorage.getItem(TIMER_SETTINGS_KEY) || '{}');
    if (deviceId) {
      await fetch('https://study-timer-push.study-timer-push.workers.dev/unsubscribe', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ deviceId }),
      });
    }
    localStorage.setItem('lova.reminders-stopped', '1');
  } catch (e) { console.warn('Old reminders not stopped yet, trying again next time:', e); }
}
