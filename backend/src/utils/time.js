const DAY = 86400000;

const raw = process.env.MEAL_CUTOFF_HOUR;
const h = raw && raw.trim() !== '' ? Number(raw) : 21;
const CUTOFF_HOUR = Number.isInteger(h) && h >= 0 && h <= 23 ? h : 21;


const todayDhaka = () => new Date(Date.now() + 6 * 3600 * 1000).toISOString().slice(0, 10);

function isValidDate(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

const addDays = (s, n) => new Date(Date.parse(`${s}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

const daysBetween = (a, b) =>
    Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);


const cutoffFor = (date) =>
    new Date(Date.parse(`${date}T00:00:00+06:00`) - (24 - CUTOFF_HOUR) * 3600 * 1000);

const isLocked = (date) => Date.now() >= cutoffFor(date).getTime();

module.exports = { CUTOFF_HOUR, todayDhaka, isValidDate, addDays, daysBetween, cutoffFor, isLocked };