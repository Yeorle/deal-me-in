// The clock at the top of the page runs like the one in the app: it goes from level to level,
// and its colour follows the same rule as clockPhase() in src/utils/clock.ts.

const LEVELS = [
    { name: 'Level 6', blinds: '300 / 600', ante: 75 },
    { name: 'Level 7', blinds: '400 / 800', ante: 100 },
    { name: 'Break' },
    { name: 'Level 8', blinds: '500 / 1,000', ante: 100 },
    { name: 'Level 9', blinds: '1,000 / 2,000', ante: 200 },
    { name: 'Level 10', blinds: '1,500 / 3,000', ante: 300 },
];
const isBreak = (level) => !level.blinds;
const durationOf = (level) => (isBreak(level) ? 600 : 1200);

// What the buttons show.
const EXAMPLES = {
    running: { index: 0, left: 754, isPaused: false },
    last: { index: 0, left: 42, isPaused: false },
    break: { index: 2, left: 500, isPaused: false },
};

let clock = EXAMPLES.running;

const element = (id) => document.getElementById(id);
const hero = document.querySelector('.hero');
const buttons = [...document.querySelectorAll('[data-show]')];

function phaseOf({ index, left, isPaused }) {
    if (isPaused) return 'paused';
    if (left < 60) return 'last';
    return isBreak(LEVELS[index]) ? 'break' : 'running';
}

// The levels after this one, looking past breaks. After the last one the example starts again.
const blindsAfter = (index) =>
    [...LEVELS.slice(index + 1), ...LEVELS.slice(0, index + 1)].filter((level) => !isBreak(level));

function show() {
    const { index, left } = clock;
    const level = LEVELS[index];
    const phase = phaseOf(clock);
    const [first, second] = blindsAfter(index);
    const [main, next] = isBreak(level) ? [first, second] : [level, first];

    hero.dataset.phase = phase;
    element('level').textContent = level.name + ({ paused: ', paused', last: ', last minute' }[phase] ?? '');
    element('minutes').textContent = `${String(Math.floor(left / 60)).padStart(2, '0')}:`;
    element('seconds').textContent = String(left % 60).padStart(2, '0');
    element('progress').style.width = `${(1 - left / durationOf(level)) * 100}%`;
    element('blinds-label').textContent = `${isBreak(level) ? 'After the break' : 'Blinds'}, ante ${main.ante}`;
    element('blinds').textContent = main.blinds;
    element('next-label').textContent = `${isBreak(level) ? 'Then' : 'Next'}, ante ${next.ante}`;
    element('next').textContent = next.blinds;
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.show === phase));
}

function tick() {
    if (clock.isPaused || stillness.matches) return;
    const { index, left } = clock;
    const nextIndex = (index + 1) % LEVELS.length;
    clock =
        left > 1 ? { ...clock, left: left - 1 } : { ...clock, index: nextIndex, left: durationOf(LEVELS[nextIndex]) };
    show();
}

for (const button of buttons) {
    button.addEventListener('click', () => {
        const example = EXAMPLES[button.dataset.show];
        clock = example ?? { ...clock, isPaused: true };
        show();
    });
}

// Whoever asked their system for less motion gets a clock that stands still.
const stillness = matchMedia('(prefers-reduced-motion: reduce)');
document.querySelector('.states').hidden = false;
show();
setInterval(tick, 1000);
