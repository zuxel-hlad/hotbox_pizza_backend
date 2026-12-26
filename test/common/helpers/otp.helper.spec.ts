import { generateOTP } from '@common/helpers/otp.helper';

describe('generateOTP', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns a six-digit string', () => {
    expect(generateOTP()).toMatch(/^\d{6}$/);
  });

  it('does not use the predictable Math.random', () => {
    const random = jest.spyOn(Math, 'random');

    generateOTP();

    expect(random).not.toHaveBeenCalled();
  });
});
