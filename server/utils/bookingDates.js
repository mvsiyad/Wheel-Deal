const MS_PER_DAY = 1000 * 60 * 60 * 24;

/**
 * Parses a Date or date string (YYYY-MM-DD / ISO) into UTC midnight.
 * @param {string | Date} value
 * @returns {Date}
 */
export const toUtcMidnight = (value) => {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new Error("Invalid date");
    }
    return new Date(
      Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate())
    );
  }

  if (typeof value === "string") {
    const datePart = value.trim().slice(0, 10);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart);
    if (match) {
      const year = Number(match[1]);
      const month = Number(match[2]) - 1;
      const day = Number(match[3]);
      const utc = new Date(Date.UTC(year, month, day));
      if (
        utc.getUTCFullYear() === year &&
        utc.getUTCMonth() === month &&
        utc.getUTCDate() === day
      ) {
        return utc;
      }
    }
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return new Date(
        Date.UTC(
          parsed.getUTCFullYear(),
          parsed.getUTCMonth(),
          parsed.getUTCDate()
        )
      );
    }
  }

  throw new Error("Invalid date");
};

/**
 * Formats a UTC Date as YYYY-MM-DD.
 * @param {Date} date
 * @returns {string}
 */
export const formatUtcDay = (date) => {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

/**
 * Returns the list of YYYY-MM-DD strings for the half-open interval [pickupDate, returnDate).
 * The return day is not charged and can be booked by the next customer.
 * @param {string | Date} pickupDate
 * @param {string | Date} returnDate
 * @returns {string[]}
 */
export const getBookedDays = (pickupDate, returnDate) => {
  const start = toUtcMidnight(pickupDate);
  const end = toUtcMidnight(returnDate);

  if (end <= start) {
    return [];
  }

  const days = [];
  for (let ms = start.getTime(); ms < end.getTime(); ms += MS_PER_DAY) {
    days.push(formatUtcDay(new Date(ms)));
  }
  return days;
};
