import { toLikePattern } from '@common/helpers/like-pattern.helper';

describe('toLikePattern', () => {
  it.each([
    [' john ', '%john%'],
    ['50%_off', '%50\\%\\_off%'],
    ['a\\b', '%a\\\\b%'],
  ])('turns "%s" into %s', (value, pattern) => {
    expect(toLikePattern(value)).toBe(pattern);
  });
});
