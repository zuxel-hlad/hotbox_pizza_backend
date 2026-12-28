import { AdminService } from '@modules/admin/admin.service';
import { UserResponseDto } from '@modules/user/dto/user-response.dto';
import { UserFiltersService } from '@modules/user/user-filters.service';
import { UserEntity } from '@modules/user/user.entity';
import { UserService } from '@modules/user/user.service';
import { HttpException, HttpStatus } from '@nestjs/common';
import { createRepositoryMock, RepositoryMock } from '@test/helpers/repository.mock';
import { mockTransaction } from '@test/helpers/transaction-manager.mock';
import { Repository } from 'typeorm';

describe('UserService', () => {
  let userRepository: RepositoryMock;
  const adminService = { ensureEmailIsFree: jest.fn() };
  let userService: UserService;

  const createUser = (): UserEntity =>
    Object.assign(new UserEntity(), {
      id: 1,
      email: 'john@x.com',
      username: 'john',
      tokenVersion: 2,
    });

  beforeEach(() => {
    userRepository = createRepositoryMock();
    const transactionManager = mockTransaction(userRepository, () => userRepository);
    transactionManager.save.mockImplementation((entity: unknown) => userRepository.save(entity) as never);
    adminService.ensureEmailIsFree.mockReset();
    userService = new UserService(
      userRepository as unknown as Repository<UserEntity>,
      adminService as unknown as AdminService,
      {} as UserFiltersService,
    );
  });

  describe('updateLoggedUser', () => {
    it('rejects a taken email', async () => {
      userRepository.findOne.mockResolvedValue(createUser());
      adminService.ensureEmailIsFree.mockRejectedValue(
        new HttpException('Email has been taken', HttpStatus.UNPROCESSABLE_ENTITY),
      );

      await expect(userService.updateLoggedUser(1, { email: 'taken@x.com', username: 'john' })).rejects.toMatchObject({
        message: 'Email has been taken',
        status: HttpStatus.UNPROCESSABLE_ENTITY,
      });
      expect(userRepository.save).not.toHaveBeenCalled();
    });

    it('saves the updated fields', async () => {
      userRepository.findOne.mockResolvedValue(createUser());

      const user = await userService.updateLoggedUser(1, {
        email: 'new@x.com',
        username: 'john',
        phone: '+380501234567',
      });

      expect(adminService.ensureEmailIsFree).toHaveBeenCalledWith('new@x.com');
      expect(user).toMatchObject({ id: 1, email: 'new@x.com', phone: '+380501234567' });
      expect(userRepository.save).toHaveBeenCalledWith(user);
    });

    it('keeps bonuses that changed after the first read', async () => {
      userRepository.findOne
        .mockResolvedValueOnce(Object.assign(createUser(), { bonuses: 150 }))
        .mockResolvedValueOnce(Object.assign(createUser(), { bonuses: 250 }));

      await expect(userService.updateLoggedUser(1, { phone: '+380501234567' })).resolves.toMatchObject({
        bonuses: 250,
        phone: '+380501234567',
      });
      expect(userRepository.findOne).toHaveBeenLastCalledWith({
        where: { id: 1 },
        lock: { mode: 'pessimistic_write' },
      });
    });

    it('rejects a username taken by another user', async () => {
      userRepository.findOne.mockResolvedValueOnce(createUser()).mockResolvedValueOnce({ id: 2 });

      await expect(userService.updateLoggedUser(1, { email: 'john@x.com', username: 'taken' })).rejects.toMatchObject({
        message: 'Username has been taken',
        status: HttpStatus.UNPROCESSABLE_ENTITY,
      });
      expect(userRepository.findOne).toHaveBeenLastCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ username: 'taken' }) as object }),
      );
    });

    it('skips uniqueness checks for omitted email and username', async () => {
      userRepository.findOne.mockResolvedValue(createUser());

      await expect(userService.updateLoggedUser(1, { phone: '+380501234567' })).resolves.toMatchObject({
        email: 'john@x.com',
        phone: '+380501234567',
      });
      expect(adminService.ensureEmailIsFree).not.toHaveBeenCalled();
      expect(userRepository.findOne).not.toHaveBeenCalledWith({ where: { username: expect.anything() as string } });
    });
  });

  it('finds the current user by the given criteria', async () => {
    await userService.findCurrentUser({ id: 1, tokenVersion: 2 });

    expect(userRepository.findOne).toHaveBeenCalledWith({ where: { id: 1, tokenVersion: 2 } });
  });

  it('builds a user response without secrets', () => {
    const { user } = JSON.parse(JSON.stringify(userService.buildUserResponse(createUser()))) as UserResponseDto;

    expect(user).toMatchObject({ id: 1, email: 'john@x.com', username: 'john' });
    expect(user).not.toHaveProperty('password');
    expect(user).not.toHaveProperty('tokenVersion');
  });
});
