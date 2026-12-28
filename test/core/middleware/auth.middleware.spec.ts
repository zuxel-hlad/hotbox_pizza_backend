import type { ExpressRequest } from '@common/types/express-request.interface';
import { Role } from '@common/types/role.enum';
import { ACCESS_TOKEN_SECRET } from '@core/config/jwt.config';
import { AuthMiddleware } from '@core/middleware/auth.middleware';
import { AdminService } from '@modules/admin/admin.service';
import { UserEntity } from '@modules/user/user.entity';
import { UserService } from '@modules/user/user.service';
import { Response } from 'express';
import { sign } from 'jsonwebtoken';

describe('AuthMiddleware', () => {
  const payload = { id: 7, email: 'john@x.com', username: 'john', tokenVersion: 2 };
  const user = { ...payload, bonuses: 150 } as UserEntity;
  const findCurrentUser = jest.fn();
  const findAdmin = jest.fn();
  const middleware = new AuthMiddleware(
    { findCurrentUser } as unknown as UserService,
    { findOne: findAdmin } as unknown as AdminService,
  );
  const next = jest.fn();

  const run = async (authorization?: string) => {
    const request = { headers: { authorization } } as ExpressRequest;
    await middleware.use(request, {} as Response, next);
    return request;
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('sets user to null without an authorization header', async () => {
    const request = await run();

    expect(request.user).toBeNull();
    expect(findCurrentUser).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('loads the user by id and token version, so a changed name or email keeps the session', async () => {
    findCurrentUser.mockResolvedValue(user);

    const request = await run(`Token ${sign(payload, ACCESS_TOKEN_SECRET)}`);

    expect(findCurrentUser).toHaveBeenCalledWith({ id: 7, tokenVersion: 2 });
    expect(request.user).toBe(user);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('loads the admin from an admin token', async () => {
    const admin = { id: 5, email: 'admin@x.com', tokenVersion: 1 };
    findAdmin.mockResolvedValue(admin);

    const request = await run(`Token ${sign({ ...admin, role: Role.ADMIN }, ACCESS_TOKEN_SECRET)}`);

    expect(findAdmin).toHaveBeenCalledWith({ id: 5, tokenVersion: 1 });
    expect(findCurrentUser).not.toHaveBeenCalled();
    expect(request.admin).toBe(admin);
    expect(request.user).toBeUndefined();
  });

  it.each([
    ['an invalid token', 'Token invalid'],
    ['a token signed with another secret', `Token ${sign(payload, 'another-secret')}`],
    ['an expired token', `Token ${sign(payload, ACCESS_TOKEN_SECRET, { expiresIn: -1 })}`],
    ['a header without a token', 'Token'],
  ])('sets user to null for %s', async (_case, authorization) => {
    const request = await run(authorization);

    expect(request.user).toBeNull();
    expect(findCurrentUser).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['user', findCurrentUser, payload],
    ['admin', findAdmin, { ...payload, role: Role.ADMIN }],
  ])('passes the error on when the %s lookup fails', async (_account, lookup, tokenPayload) => {
    lookup.mockRejectedValueOnce(new Error('Database error'));

    await expect(run(`Token ${sign(tokenPayload, ACCESS_TOKEN_SECRET)}`)).rejects.toThrow('Database error');
    expect(next).not.toHaveBeenCalled();
  });
});
