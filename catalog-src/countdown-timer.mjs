export default {
  slug: 'countdown-timer',
  name: 'Countdown',
  category: 'utilities',
  description: 'A live countdown to a date, or the time elapsed since one.',
  keywords: 'countdown days until since date event new year timer',
  about: [
    'The countdown compares the target date and time with this device clock and updates every second. If the target is already in the past, the same screen shows how long ago it was instead.',
    'The result follows the device clock and time zone, so a wrong system clock gives a wrong countdown. Browsers slow timers in background tabs, so the display may skip a second until the tab is active again, and nothing runs after the page is closed.',
  ],
  related: ['timer', 'date-calculator', 'world-clock-planner'],
};
