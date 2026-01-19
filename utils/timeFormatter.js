export class TimeFormatter {
  constructor(locale = 'en-GB') {
    this.rtf = new Intl.RelativeTimeFormat(locale, {
      numeric: 'auto',
    });
  }

  /**
   * Format time as relative using Intl.RelativeTimeFormat
   */
  formatRelativeTime(dateString) {
    const now = new Date();
    const date = new Date(dateString);
    const diffMs = date - now;
    const diffSec = Math.round(diffMs / 1000);
    const diffMin = Math.round(diffMs / (1000 * 60));
    const diffHour = Math.round(diffMs / (1000 * 60 * 60));
    const diffDay = Math.round(diffMs / (1000 * 60 * 60 * 24));
    const diffWeek = Math.round(diffMs / (1000 * 60 * 60 * 24 * 7));
    const diffMonth = Math.round(diffMs / (1000 * 60 * 60 * 24 * 30));
    const diffYear = Math.round(diffMs / (1000 * 60 * 60 * 24 * 365));

    if (Math.abs(diffSec) < 60) {
      return this.rtf.format(diffSec, 'second');
    } else if (Math.abs(diffMin) < 60) {
      return this.rtf.format(diffMin, 'minute');
    } else if (Math.abs(diffHour) < 24) {
      return this.rtf.format(diffHour, 'hour');
    } else if (Math.abs(diffDay) < 7) {
      return this.rtf.format(diffDay, 'day');
    } else if (Math.abs(diffWeek) < 4) {
      return this.rtf.format(diffWeek, 'week');
    } else if (Math.abs(diffMonth) < 12) {
      return this.rtf.format(diffMonth, 'month');
    } else {
      return this.rtf.format(diffYear, 'year');
    }
  }

  /**
   * Format timestamp for display
   */
  formatTimestamp(dateString) {
    const date = new Date(dateString);
    return date.toLocaleString();
  }

  /**
   * Format date only
   */
  formatDate(dateString) {
    const date = new Date(dateString);
    return date.toLocaleDateString();
  }

  /**
   * Format time only
   */
  formatTime(dateString) {
    const date = new Date(dateString);
    return date.toLocaleTimeString();
  }
}
