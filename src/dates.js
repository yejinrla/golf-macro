function pad(value) {
  return String(value).padStart(2, "0");
}

export function formatDate(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function getActionForDate(date, config) {
  const dateKey = formatDate(date);
  const day = date.getDay();

  if (day === 0 || config.holidays.has(dateKey)) {
    return config.app.actions.sundayOrHoliday;
  }

  if (day === 6) {
    return config.app.saturdayAction === "weekday" ? config.app.actions.weekday : null;
  }

  return config.app.actions.weekday;
}

export function getTargetDates(config) {
  const daysAhead = Number(config.app.targetDaysAhead || 30);
  const today = new Date();
  const dates = [];

  for (let offset = 0; offset < daysAhead; offset += 1) {
    const date = addDays(today, offset);
    const action = getActionForDate(date, config);
    if (action) dates.push({ date, dateKey: formatDate(date), action });
  }

  return dates;
}
