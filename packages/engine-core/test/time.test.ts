import { getGameTime } from '../src';
import { miniWorld } from './fixtures/miniWorld';

test('时间换算：第 1 天辰时与第 2 天子时', () => {
  const b = miniWorld();

  expect(getGameTime(b, 240)).toEqual({
    day: 1,
    hourIndex: 4,
    hourName: '辰',
  });

  expect(getGameTime(b, 720)).toEqual({
    day: 2,
    hourIndex: 0,
    hourName: '子',
  });
});

test('时间换算边界：第 1 天首尾与第 2 天推进', () => {
  const b = miniWorld();

  expect(getGameTime(b, 0)).toEqual({
    day: 1,
    hourIndex: 0,
    hourName: '子',
  });

  expect(getGameTime(b, 719)).toEqual({
    day: 1,
    hourIndex: 11,
    hourName: '亥',
  });

  expect(getGameTime(b, 780)).toEqual({
    day: 2,
    hourIndex: 1,
    hourName: '丑',
  });
});

test('无效时间配置抛出中文错误', () => {
  const badTph = miniWorld();
  badTph.manifest.time.ticksPerHour = 0;
  expect(() => getGameTime(badTph, 0)).toThrow(/tick/);

  const badHours = miniWorld();
  badHours.manifest.time.hourNames = [];
  expect(() => getGameTime(badHours, 0)).toThrow(/hourNames/);
});
