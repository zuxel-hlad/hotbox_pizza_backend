import { AdminEntity } from '@modules/admin/admin.entity';
import { AuthResponse } from '@modules/auth/types/auth-response.interface';
import { UserEntity } from '@modules/user/user.entity';
import { createQueryBuilderMock } from '@test/helpers/query-builder.mock';
import { RepositoryMock } from '@test/helpers/repository.mock';
import { createAdminAuthHeader, createAuthHeader, createTestApp, TestApp } from '@test/helpers/test-app.helper';
import { mockTransaction } from '@test/helpers/transaction-manager.mock';
import request from 'supertest';
import { App } from 'supertest/types';

describe('User (e2e)', () => {
  const user = { id: 1, email: 'john@x.com', username: 'john', tokenVersion: 0, bonuses: 150 };
  const authHeader = createAuthHeader(user);
  const admin = { id: 5, email: 'admin@x.com', tokenVersion: 0 };
  const adminAuthHeader = createAdminAuthHeader(admin);
  let testApp: TestApp;
  let server: App;
  let userRepository: RepositoryMock;

  beforeAll(async () => {
    testApp = await createTestApp();
    server = testApp.app.getHttpServer();
  });

  beforeEach(() => {
    testApp.resetMocks();
    userRepository = testApp.repository(UserEntity);
    const transactionManager = mockTransaction(userRepository, () => userRepository);
    transactionManager.save.mockImplementation((entity: unknown) => userRepository.save(entity) as never);
  });

  afterAll(async () => {
    await testApp.app.close();
  });

  describe('GET /user/me', () => {
    it('requires authorization', async () => {
      await request(server).get('/user/me').expect(401);
    });

    it('rejects a token of an outdated version', async () => {
      userRepository.findOne.mockResolvedValue(null);

      await request(server).get('/user/me').set('Authorization', authHeader).expect(401);
    });

    it('returns the logged user without secrets', async () => {
      userRepository.findOne.mockResolvedValue({ ...user });

      const response = await request(server).get('/user/me').set('Authorization', authHeader).expect(200);

      expect(response.body).toEqual({ user: { id: 1, email: 'john@x.com', username: 'john', bonuses: 150 } });
    });
  });

  describe('GET /user/list', () => {
    it('is only for admins', async () => {
      userRepository.findOne.mockResolvedValue({ ...user });

      await request(server).get('/user/list?page=1&pageSize=10').expect(401);
      await request(server).get('/user/list?page=1&pageSize=10').set('Authorization', authHeader).expect(403);
    });

    it('returns a page of clients', async () => {
      testApp.repository(AdminEntity).findOne.mockResolvedValue(admin);
      userRepository.createQueryBuilder.mockReturnValue(createQueryBuilderMock([{ id: 1, username: 'john' }]));

      const response = await request(server)
        .get('/user/list?page=1&pageSize=10&search=jo')
        .set('Authorization', adminAuthHeader)
        .expect(200);

      expect(response.body).toMatchObject({ content: [{ id: 1, username: 'john' }], totalElements: 1 });
    });
  });

  describe('POST /user/create', () => {
    const client = { email: 'new@x.com', username: 'new', password: 'password123', phone: '+380501234567' };
    const create = (body: object) =>
      request(server).post('/user/create').set('Authorization', adminAuthHeader).send(body);

    beforeEach(() => {
      testApp.repository(AdminEntity).findOne.mockResolvedValue(admin);
    });

    it('is only for admins', async () => {
      userRepository.findOne.mockResolvedValue({ ...user });

      await request(server).post('/user/create').send(client).expect(401);
      await request(server).post('/user/create').set('Authorization', authHeader).send(client).expect(403);
      expect(userRepository.save).not.toHaveBeenCalled();
    });

    it('creates a client and returns it without secrets', async () => {
      userRepository.save.mockImplementation((entity: object) =>
        Promise.resolve({ ...entity, id: 2, tokenVersion: 0 }),
      );

      await create(client).expect(201, { id: 2, email: 'new@x.com', username: 'new', phone: '+380501234567' });

      expect(userRepository.save).toHaveBeenCalledWith(expect.any(UserEntity));
      expect(userRepository.save).toHaveBeenCalledWith(expect.objectContaining(client));
    });

    it('stores the email in lower case', async () => {
      await create({ ...client, email: 'New@X.com' }).expect(201);

      expect(userRepository.save).toHaveBeenCalledWith(expect.objectContaining({ email: 'new@x.com' }));
    });

    it('rejects a taken email', async () => {
      userRepository.existsBy.mockResolvedValue(true);

      const response = await create(client).expect(422);

      expect(response.body).toMatchObject({ message: 'Email has been taken' });
      expect(userRepository.save).not.toHaveBeenCalled();
    });

    it('rejects a taken username', async () => {
      userRepository.findOne.mockResolvedValue({ id: 2 });

      const response = await create(client).expect(422);

      expect(response.body).toMatchObject({ message: 'Username has been taken' });
      expect(userRepository.save).not.toHaveBeenCalled();
    });

    it.each([
      [{ password: 'short' }, 'Password must be more than 8 characters long.'],
      [{ email: undefined }, 'email should not be empty'],
      [{ username: ' ' }, 'username should not be empty'],
      [{ role: 'ADMIN' }, 'property role should not exist'],
    ])('rejects %p', async (changes, message) => {
      const response = await create({ ...client, ...changes }).expect(400);

      expect(response.body).toMatchObject({ message: [message] });
    });
  });

  describe('PUT /user/update/:id', () => {
    const update = (body: object) =>
      request(server).put('/user/update/1').set('Authorization', adminAuthHeader).send(body);

    beforeEach(() => {
      testApp.repository(AdminEntity).findOne.mockResolvedValue(admin);
    });

    it('is only for admins', async () => {
      userRepository.findOne.mockResolvedValue({ ...user });

      await request(server).put('/user/update/1').send({ bonuses: 500 }).expect(401);
      await request(server).put('/user/update/1').set('Authorization', authHeader).send({ bonuses: 500 }).expect(403);
      expect(userRepository.save).not.toHaveBeenCalled();
    });

    it('changes the bonuses only when they are still the expected ones', async () => {
      userRepository.findOne.mockImplementation(() => Promise.resolve({ ...user, bonuses: 250 }));

      const response = await update({ bonuses: 200, expectedBonuses: 150 }).expect(409);
      expect(response.body).toMatchObject({ message: 'Bonuses have been changed' });
      expect(userRepository.save).not.toHaveBeenCalled();

      await update({ bonuses: 300, expectedBonuses: 250 }).expect(200);
      const [savedClient] = userRepository.save.mock.calls[0] as [object];
      expect(savedClient).toMatchObject({ bonuses: 300 });
      expect(savedClient).not.toHaveProperty('expectedBonuses');
    });

    it('changes the given fields and returns the client without secrets', async () => {
      userRepository.findOne.mockResolvedValue({ ...user, phone: '+380501234567' });

      await update({ phone: '', bonuses: 0 }).expect(200, {
        id: 1,
        email: 'john@x.com',
        username: 'john',
        bonuses: 0,
        phone: '',
      });
    });

    it('responds 404 for an unknown client', async () => {
      userRepository.findOne.mockResolvedValue(null);

      const response = await update({ bonuses: 500 }).expect(404);

      expect(response.body).toMatchObject({ message: 'User not found' });
    });

    it('rejects a taken username', async () => {
      userRepository.findOne.mockResolvedValueOnce({ ...user }).mockResolvedValueOnce({ id: 2 });

      const response = await update({ username: 'taken' }).expect(422);

      expect(response.body).toMatchObject({ message: 'Username has been taken' });
    });

    it.each([
      [{ bonuses: -1 }, 'bonuses must not be less than 0'],
      [{ bonuses: 1.5 }, 'bonuses must be an integer number'],
      [{ bonuses: 3_000_000_000 }, 'bonuses must not be greater than 2147483647'],
      [{ username: ' ' }, 'username should not be empty'],
      [{ phone: '123' }, 'phone must be a valid phone number'],
      [{ role: 'ADMIN' }, 'property role should not exist'],
    ])('rejects %p', async (body, message) => {
      const response = await update(body).expect(400);

      expect(response.body).toMatchObject({ message: [message] });
    });
  });

  describe('PUT /user/update', () => {
    it('requires authorization', async () => {
      await request(server)
        .put('/user/update')
        .send({ user: { username: 'johnny' } })
        .expect(401);
    });

    it('updates the user and returns tokens', async () => {
      userRepository.findOne.mockResolvedValue({ ...user });

      const response = await request(server)
        .put('/user/update')
        .set('Authorization', authHeader)
        .send({ user: { email: user.email, username: user.username, phone: '+380501234567' } })
        .expect(200);

      expect((response.body as AuthResponse).access.token).toEqual(expect.any(String));
      expect(userRepository.save).toHaveBeenCalledWith(expect.objectContaining({ phone: '+380501234567' }));
    });

    it('turns empty optional fields into undefined', async () => {
      userRepository.findOne.mockResolvedValue({ ...user });
      userRepository.save.mockImplementation((entity: object) => Promise.resolve(entity));

      await request(server)
        .put('/user/update')
        .set('Authorization', authHeader)
        .send({ user: { phone: '', image: '', birthDate: '' } })
        .expect(200);

      expect(userRepository.save.mock.calls[0][0]).toMatchObject({
        phone: undefined,
        image: undefined,
        birthDate: undefined,
      });
    });

    it.each([
      [{ phone: '123' }, 'phone must be a valid phone number'],
      [{ username: '' }, 'username should not be empty'],
      [{ bonuses: 1000 }, 'property bonuses should not exist'],
      [{ image: 'ftp://x.com/a.png' }, 'image must be a URL address'],
      [{ birthDate: '31.12.2000' }, 'birthDate must be a valid ISO 8601 date string'],
    ])('rejects %p', async (body, message) => {
      userRepository.findOne.mockResolvedValue({ ...user });

      const response = await request(server)
        .put('/user/update')
        .set('Authorization', authHeader)
        .send({ user: body })
        .expect(400);

      expect(response.body).toMatchObject({ message: [message] });
    });

    it('rejects a taken username', async () => {
      userRepository.findOne
        .mockResolvedValueOnce({ ...user })
        .mockResolvedValueOnce({ ...user })
        .mockResolvedValueOnce({ id: 2 });

      const response = await request(server)
        .put('/user/update')
        .set('Authorization', authHeader)
        .send({ user: { username: 'taken' } })
        .expect(422);

      expect(response.body).toMatchObject({ message: 'Username has been taken' });
    });

    it('rejects a taken email', async () => {
      userRepository.findOne.mockResolvedValueOnce({ ...user }).mockResolvedValueOnce({ ...user });
      userRepository.existsBy.mockResolvedValue(true);

      const response = await request(server)
        .put('/user/update')
        .set('Authorization', authHeader)
        .send({ user: { email: 'taken@x.com', username: user.username } })
        .expect(422);

      expect(response.body).toMatchObject({ message: 'Email has been taken' });
    });
  });
});
