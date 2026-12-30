
const TIME_KEY_WORDS = /(time|date|created|updated|modified|published|expire|timestamp|last_?seen)/i;
const TIME_KEY_ENDINGS = /(_at|At|^ts)$/;
const SECONDS_MIN = 946684800; // 2000-01-01
const SECONDS_MAX = 4102444800; // 2100-01-01

/**
 * If a number under a time-like key looks like a Unix timestamp (seconds,
 * milliseconds or microseconds), returns it as a readable UTC date.
 */
export function describeTimestamp(key: string | number | undefined, value: number): string | null {
    if (typeof key !== 'string' || !(TIME_KEY_WORDS.test(key) || TIME_KEY_ENDINGS.test(key))) return null;
    let ms: number | null = null;
    if (value >= SECONDS_MIN && value <= SECONDS_MAX) ms = value * 1000;
    else if (value >= SECONDS_MIN * 1e3 && value <= SECONDS_MAX * 1e3) ms = value;
    else if (value >= SECONDS_MIN * 1e6 && value <= SECONDS_MAX * 1e6) ms = value / 1000;
    if (ms === null) return null;
    return new Date(ms).toISOString().replace('T', ' ').replace(/\.000Z$|Z$/, '') + ' UTC';
}
