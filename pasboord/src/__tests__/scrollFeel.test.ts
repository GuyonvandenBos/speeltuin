import { createScrollFeel } from '@/feel/scrollFeel';

function setup() {
  const felt: string[] = [];
  const move = createScrollFeel(() => felt.push('tick'), () => felt.push('bump'));
  let time = 0;
  return { felt, go: (y: number, x = 0, max = 500) => move({ x, y, max, time: (time += 100) }), move };
}

test('ticks while scrolling, up and down', () => {
  const { felt, go } = setup();
  [0, 20, 60, 120, 60, 0].forEach((y) => go(y));
  expect(felt).toEqual(['tick', 'tick', 'tick', 'tick']);
});

test('one bump per pull past the top, the bottom or the side', () => {
  const { felt, go } = setup();
  [-5, -20, -40, -20, 0].forEach((y) => go(y));
  [15, 30, 0].forEach((x) => go(0, x));
  [-15, 0].forEach((x) => go(0, x));
  expect(felt).toEqual(['bump', 'bump', 'bump']);
});

test('a page that fits still bumps', () => {
  const { felt, go } = setup();
  [5, 20].forEach((y) => go(y, 0, -100));
  expect(felt).toEqual(['bump']);
});

test('a fast flick does not turn into a buzz', () => {
  const { felt, move } = setup();
  for (let i = 0; i <= 10; i++) move({ x: 0, y: i * 60, max: 2000, time: i * 10 });
  expect(felt.length).toBeLessThanOrEqual(3);
});
