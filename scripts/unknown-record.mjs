/**
 * @param {unknown} value
 * @returns {Readonly<Record<string, unknown>>} the value itself, or an empty record when it is not an object
 */
export function recordOf(value) {
  return isRecord(value) ? value : {};
}

/**
 * @param {unknown} value
 * @returns {value is Readonly<Record<string, unknown>>}
 */
function isRecord(value) {
  return typeof value === 'object' && value !== null;
}
