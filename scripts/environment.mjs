/**
 * @param {string} name
 * @param {string} fallback
 */
export function environmentValue(name, fallback) {
  const value = process.env[name];

  return value === undefined || value === '' ? fallback : value;
}
