export default {
  slug: 'timer',
  name: 'Countdown timer',
  category: 'utilities',
  description: 'A countdown timer in minutes and seconds that beeps when it reaches zero.',
  keywords: 'timer countdown minutes seconds alarm beep kitchen',
  about: [
    'Set minutes and seconds, press Start, and the display counts down to zero. It beeps through Web Audio when it finishes, and the time left is recomputed from the clock rather than from a tick counter.',
    'The beep is a tone generated in the page. It needs a browser that allows audio after a click, and a muted tab or device will stay silent. Browsers slow timers in background tabs, so a hidden tab may beep late, and nothing runs after the page is closed.',
  ],
  related: ['countdown-timer', 'pomodoro-timer', 'duration-calculator'],
};
