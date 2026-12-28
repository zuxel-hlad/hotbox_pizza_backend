import { OptionalAuthGuard } from '@core/guards/optional-auth.guard';
import { ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';

const createContext = (request: { headers: object; user?: object | null; admin?: object | null }) =>
  ({ switchToHttp: () => ({ getRequest: () => request }) }) as unknown as ExecutionContext;

describe('OptionalAuthGuard', () => {
  const guard = new OptionalAuthGuard();
  const headers = { authorization: 'Token jwt' };

  it.each([
    [{ headers: {}, user: null, admin: null }],
    [{ headers, user: { id: 1 } }],
    [{ headers, admin: { id: 1 } }],
  ])('allows %p', (request) => {
    expect(guard.canActivate(createContext(request))).toBe(true);
  });

  it('rejects a token without an account', () => {
    expect(() => guard.canActivate(createContext({ headers, user: null, admin: null }))).toThrow(
      new HttpException('Not authorized.', HttpStatus.UNAUTHORIZED),
    );
  });
});
