import { AdminEntity } from '@modules/admin/admin.entity';
import { ExtraIngredientEntity } from '@modules/extra-ingredient/extra-ingredient.entity';
import { OrderStatus, PaymentType } from '@modules/order/order.constants';
import { OrderEntity } from '@modules/order/order.entity';
import { PizzaEntity } from '@modules/pizza/pizza.entity';
import { UserEntity } from '@modules/user/user.entity';
import { createQueryBuilderMock } from '@test/helpers/query-builder.mock';
import { RepositoryMock } from '@test/helpers/repository.mock';
import { createAdminAuthHeader, createAuthHeader, createTestApp, TestApp } from '@test/helpers/test-app.helper';
import { mockTransaction, TransactionManagerMock } from '@test/helpers/transaction-manager.mock';
import request from 'supertest';
import { App } from 'supertest/types';

describe('Order (e2e)', () => {
  const user = { id: 1, email: 'john@x.com', username: 'john', tokenVersion: 0, bonuses: 150 };
  const newOrder = {
    status: OrderStatus.PENDING,
    paymentType: PaymentType.CASH_PAYMENT,
    pizzas: [{ pizzaId: 1, count: 2, extraIngredientsIds: [10], cheeseStuffedCrust: true, sausageStuffedCrust: false }],
    primaryPhone: '+380501234567',
    username: 'john',
    comment: '',
  };
  const orderPrice = (200 + 30 + 50) * 2;
  const order = { id: 5, ...newOrder, price: orderPrice, userId: null };
  let transactionManager: TransactionManagerMock;
  let testApp: TestApp;
  let server: App;
  let orderRepository: RepositoryMock;
  let userRepository: RepositoryMock;

  beforeAll(async () => {
    testApp = await createTestApp();
    server = testApp.app.getHttpServer();
  });

  beforeEach(() => {
    testApp.resetMocks();
    orderRepository = testApp.repository(OrderEntity);
    userRepository = testApp.repository(UserEntity);
    transactionManager = mockTransaction(orderRepository, (entity) =>
      entity === OrderEntity ? orderRepository : userRepository,
    );
    testApp.repository(PizzaEntity).findBy.mockResolvedValue([{ id: 1, price: 200 }]);
    testApp.repository(ExtraIngredientEntity).findBy.mockResolvedValue([{ id: 10, price: 30 }]);
  });

  afterAll(async () => {
    await testApp.app.close();
  });

  describe('GET /order/list', () => {
    it('returns a page of orders', async () => {
      orderRepository.createQueryBuilder.mockReturnValue(createQueryBuilderMock([order]));

      const response = await request(server)
        .get('/order/list')
        .query({ page: 1, pageSize: 10, status: OrderStatus.PENDING })
        .expect(200);

      expect(response.body).toMatchObject({ totalElements: 1, totalPages: 1, content: [order] });
    });

    it.each([
      [{ status: 'LOST' }, 'status must be one of the following values: CANCELED, DONE, PENDING, PAID'],
      [{ orderId: 'abc' }, 'orderId must be a number'],
      [{ createdAt: '01.01.2026' }, 'createdAt must be a valid ISO 8601 date string'],
      [{ primaryPhone: '0501234567' }, 'primaryPhone must be a valid phone number'],
      [{ dateFrom: '2026-10-09' }, 'dateFrom must be a valid ISO 8601 date string'],
    ])('rejects the query %p', async (query, message) => {
      const response = await request(server)
        .get('/order/list')
        .query({ page: 1, pageSize: 10, ...query })
        .expect(400);

      expect(response.body).toMatchObject({ message: [message] });
    });
  });

  describe('GET /order/:id', () => {
    it('returns an order', async () => {
      orderRepository.findOne.mockResolvedValue(order);

      await request(server).get('/order/5').expect(200, order);
    });

    it('responds 404 for an unknown order', async () => {
      orderRepository.findOne.mockResolvedValue(null);

      const response = await request(server).get('/order/5').expect(404);

      expect(response.body).toMatchObject({ message: 'Order not found' });
    });
  });

  it('GET /order/result/:id returns the order with its pizzas', async () => {
    orderRepository.findOne.mockResolvedValue(order);

    const response = await request(server).get('/order/result/5').expect(200);

    expect(response.body).toMatchObject({ id: 5, price: orderPrice, pizzas: [{ pizza: { id: 1 }, count: 2 }] });
  });

  describe('POST /order/create', () => {
    it('creates a guest order', async () => {
      const response = await request(server).post('/order/create').send(newOrder).expect(201);

      expect(response.body).toMatchObject({ ...newOrder, price: orderPrice, userId: null });
    });

    it('rejects a paid order from a client', async () => {
      userRepository.findOne.mockImplementation(() => Promise.resolve({ ...user }));

      const response = await request(server)
        .post('/order/create')
        .set('Authorization', createAuthHeader(user))
        .send({ ...newOrder, status: OrderStatus.PAID, paymentType: PaymentType.ONLINE_PAYMENT })
        .expect(403);

      expect(response.body).toMatchObject({ message: 'Only admin can set order status' });
      expect(transactionManager.save).not.toHaveBeenCalled();
    });

    it('rejects an invalid token instead of creating a guest order', async () => {
      const response = await request(server)
        .post('/order/create')
        .set('Authorization', 'Token expired')
        .send(newOrder)
        .expect(401);

      expect(response.body).toMatchObject({ message: 'Not authorized.' });
      expect(transactionManager.save).not.toHaveBeenCalled();
    });

    it('lets an admin create a paid order', async () => {
      const admin = { id: 9, email: 'admin@x.com', tokenVersion: 0 };
      testApp.repository(AdminEntity).findOne.mockResolvedValue(admin);

      const response = await request(server)
        .post('/order/create')
        .set('Authorization', createAdminAuthHeader(admin))
        .send({ ...newOrder, status: OrderStatus.PAID })
        .expect(201);

      expect(response.body).toMatchObject({ adminId: 9, status: OrderStatus.PAID });
    });

    it('ignores a foreign user id sent by a client', async () => {
      userRepository.findOne.mockResolvedValueOnce(user).mockResolvedValueOnce({ ...user });

      const response = await request(server)
        .post('/order/create')
        .set('Authorization', createAuthHeader(user))
        .send({ ...newOrder, userId: 99 })
        .expect(201);

      expect(response.body).toMatchObject({ userId: 1, adminId: null });
      expect(userRepository.findOne).toHaveBeenLastCalledWith({ where: { id: 1 } });
    });

    it('defaults a missing comment to an empty string', async () => {
      const response = await request(server)
        .post('/order/create')
        .send({ ...newOrder, comment: undefined })
        .expect(201);

      expect(response.body).toMatchObject({ comment: '' });
    });

    it.each([
      [{ primaryPhone: '123' }, 'primaryPhone must be a valid phone number'],
      [{ pizzas: [] }, 'pizzas should not be empty'],
      [
        { pizzas: [{ ...newOrder.pizzas[0], extraIngredientsIds: [10, 10] }] },
        'pizzas.0.extraIngredientsIds elements must be unique',
      ],
      [{ pizzas: [{ ...newOrder.pizzas[0], count: 0 }] }, 'pizzas.0.count must not be less than 1'],
    ])('rejects %p', async (body, message) => {
      const response = await request(server)
        .post('/order/create')
        .send({ ...newOrder, ...body })
        .expect(400);

      expect(response.body).toMatchObject({ message: [message] });
    });
  });

  describe('PUT /order/update/:id', () => {
    const admin = { id: 9, email: 'admin@x.com', tokenVersion: 0 };
    const updatedAt = '2026-12-28T10:00:00.123Z';
    const update = (body: object) =>
      request(server).put('/order/update/5').set('Authorization', createAdminAuthHeader(admin)).send(body);

    beforeEach(() => {
      testApp.repository(AdminEntity).findOne.mockResolvedValue(admin);
      orderRepository.findOne.mockResolvedValue({ ...order, updatedAt: new Date(updatedAt) });
    });

    it('updates an order that is still the same', async () => {
      const response = await update({ comment: 'call me', expectedUpdatedAt: updatedAt }).expect(200);

      expect(response.body).toMatchObject({ comment: 'call me', updatedAt });
      expect(response.body).not.toHaveProperty('expectedUpdatedAt');
    });

    it('rejects changes of an outdated order', async () => {
      const response = await update({ comment: 'call me', expectedUpdatedAt: '2026-12-28T09:00:00.000Z' }).expect(409);

      expect(response.body).toMatchObject({ message: 'Order has been changed' });
      expect(transactionManager.save).not.toHaveBeenCalled();
    });

    it('rejects an invalid expected date', async () => {
      const response = await update({ expectedUpdatedAt: 'yesterday' }).expect(400);

      expect(response.body).toMatchObject({ message: ['expectedUpdatedAt must be a valid ISO 8601 date string'] });
    });
  });

  describe('POST /order/payment', () => {
    it('saves the payment type and leaves the order pending', async () => {
      orderRepository.findOne.mockResolvedValue({ ...order });

      await request(server)
        .post('/order/payment')
        .send({ orderId: 5, paymentType: PaymentType.ONLINE_PAYMENT })
        .expect(201);

      expect(transactionManager.save).toHaveBeenCalledWith(
        expect.objectContaining({ status: OrderStatus.PENDING, paymentType: PaymentType.ONLINE_PAYMENT }),
      );
    });

    it.each([
      [1, 201],
      [2, 403],
    ])('responds to user 1 paying an order of user %i with %i', async (userId, status) => {
      userRepository.findOne.mockImplementation(() => Promise.resolve({ ...user }));
      orderRepository.findOne.mockResolvedValue({ ...order, userId });

      await request(server)
        .post('/order/payment')
        .set('Authorization', createAuthHeader(user))
        .send({ orderId: 5, paymentType: PaymentType.ONLINE_PAYMENT })
        .expect(status);
    });

    it('rejects an invalid token', async () => {
      orderRepository.findOne.mockResolvedValue({ ...order });

      const response = await request(server)
        .post('/order/payment')
        .set('Authorization', 'Token expired')
        .send({ orderId: 5, paymentType: PaymentType.ONLINE_PAYMENT })
        .expect(401);

      expect(response.body).toMatchObject({ message: 'Not authorized.' });
      expect(transactionManager.save).not.toHaveBeenCalled();
    });

    it('rejects a guest paying an order of a user', async () => {
      orderRepository.findOne.mockResolvedValue({ ...order, userId: 1 });

      await request(server)
        .post('/order/payment')
        .send({ orderId: 5, paymentType: PaymentType.BONUS_PAYMENT })
        .expect(403);

      expect(transactionManager.save).not.toHaveBeenCalled();
    });

    it('rejects an unknown order', async () => {
      orderRepository.findOne.mockResolvedValue(null);

      await request(server)
        .post('/order/payment')
        .send({ orderId: 5, paymentType: PaymentType.ONLINE_PAYMENT })
        .expect(400);
    });
  });
});
