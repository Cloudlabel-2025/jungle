// Reuse Intl machinery, never formatted dates, calendars or learner state.
// Bound the cache because timezones can come from cohort configuration.
const formatters = new Map();
export function dateTimeFormat(locale, options) {
  const key = JSON.stringify([locale, Object.entries(options).sort(([a], [b]) => a.localeCompare(b))]);
  let formatter = formatters.get(key);
  if (formatter) formatters.delete(key);
  else formatter = new Intl.DateTimeFormat(locale, options);
  formatters.set(key, formatter);
  if (formatters.size > 64) formatters.delete(formatters.keys().next().value);
  return formatter;
}
