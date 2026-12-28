import { ExtraIngredientEntity } from '@modules/extra-ingredient/extra-ingredient.entity';
import { CreateOrderRequestDto } from '@modules/order/dto/create-order.dto';
import { OrderFilterService } from '@modules/order/order-filters.service';
import { OrderStatus, PaymentType } from '@modules/order/order.constants';
import { OrderEntity } from '@modules/order/order.entity';
import { OrderService } from '@modules/order/order.service';
import { PizzaEntity } from '@modules/pizza/pizza.entity';
import { UserEntity } from '@modules/user/user.entity';
import { HttpStatus } from '@nestjs/common';
import { createRepositoryMock, RepositoryMock } from '@test/helpers/repository.mock';
import { mockTransaction, TransactionManagerMock } from '@test/helpers/transaction-manager.mock';
import { In, Repository } from 'typeorm';

describe('OrderService', () => {
  const orderDto: CreateOrderRequestDto = {
    status: OrderStatus.PENDING,
    paymentType: PaymentType.CASH_PAYMENT,
    pizzas: [
      { pizzaId: 1, count: 2, extraIngredientsIds: [10], cheeseStuffedCrust: true, sausageStuffedCrust: false },
      { pizzaId: 2, count: 1, extraIngredientsIds: [], cheeseStuffedCrust: false, sausageStuffedCrust: true },
      { pizzaId: 1, count: 1, extraIngredientsIds: [], cheeseStuffedCrust: false, sausageStuffedCrust: false },
    ],
    primaryPhone: '+380501234567',
    username: 'john',
    comment: '',
  };
  const margherita = { id: 1, price: 200 };
  const pepperoni = { id: 2, price: 300 };
  const cheese = { id: 10, price: 30 };
  const orderPrice = (200 + 30 + 50) * 2 + (300 + 70) + 200;
  const paidWithBonuses = { status: OrderStatus.PAID, paymentType: PaymentType.BONUS_PAYMENT };
  const notEnoughBonuses = { message: 'Payment failed. Not enough bonuses', status: HttpStatus.BAD_REQUEST };
  const orderFilters = { getFilteredData: jest.fn() };
  let transactionManager: TransactionManagerMock;
  let orderRepository: RepositoryMock;
  let userRepository: RepositoryMock;
  let pizzaRepository: RepositoryMock;
  let ingredientRepository: RepositoryMock;
  let orderService: OrderService;

  beforeEach(() => {
    jest.clearAllMocks();
    orderRepository = createRepositoryMock();
    userRepository = createRepositoryMock();
    transactionManager = mockTransaction(orderRepository, (entity) =>
      entity === OrderEntity ? orderRepository : userRepository,
    );
    pizzaRepository = createRepositoryMock();
    ingredientRepository = createRepositoryMock();
    pizzaRepository.findBy.mockResolvedValue([margherita, pepperoni]);
    ingredientRepository.findBy.mockResolvedValue([cheese]);
    orderService = new OrderService(
      orderRepository as unknown as Repository<OrderEntity>,
      userRepository as unknown as Repository<UserEntity>,
      pizzaRepository as unknown as Repository<PizzaEntity>,
      ingredientRepository as unknown as Repository<ExtraIngredientEntity>,
      orderFilters as unknown as OrderFilterService,
    );
  });

  it('delegates paging to the filter service', async () => {
    const query = { page: 1, pageSize: 10 } as never;
    orderFilters.getFilteredData.mockResolvedValue({ content: [] });

    await expect(orderService.findAll(query)).resolves.toEqual({ content: [] });
    expect(orderFilters.getFilteredData).toHaveBeenCalledWith(query);
  });

  describe('create', () => {
    it('saves a guest order with calculated price', async () => {
      const order = await orderService.create(orderDto);

      expect(userRepository.findOne).not.toHaveBeenCalled();
      expect(pizzaRepository.findBy).toHaveBeenCalledWith({ id: In([1, 2, 1]) });
      expect(ingredientRepository.findBy).toHaveBeenCalledWith({ id: In([10]) });
      expect(order).toMatchObject({ ...orderDto, price: orderPrice, userId: null });
    });

    it.each([
      [OrderStatus.PENDING, 150],
      [OrderStatus.CANCELED, 150],
      [OrderStatus.PAID, 250],
      [OrderStatus.DONE, 250],
    ])('links a %s order to the user and leaves %i bonuses', async (status, bonuses) => {
      const user = { id: 1, bonuses: 150 };
      userRepository.findOne.mockResolvedValue(user);

      const order = await orderService.create({ ...orderDto, status }, 1);

      expect(user.bonuses).toBe(bonuses);
      expect(order.userId).toBe(1);
    });

    it('saves the user and the order in one transaction', async () => {
      const user = { id: 1, bonuses: 150 };
      userRepository.findOne.mockResolvedValue(user);

      const order = await orderService.create({ ...orderDto, status: OrderStatus.PAID }, 1);

      expect(orderRepository.manager.transaction).toHaveBeenCalledTimes(1);
      expect(transactionManager.save.mock.calls).toEqual([[user], [order]]);
    });

    it('links an admin order to the given user', async () => {
      const user = { id: 3, bonuses: 150 };
      userRepository.findOne.mockResolvedValue(user);

      const order = await orderService.create({ ...orderDto, userId: 3 }, undefined, 9);

      expect(userRepository.findOne).toHaveBeenCalledWith({ where: { id: 3 } });
      expect(user.bonuses).toBe(150);
      expect(order).toMatchObject({ userId: 3, adminId: 9 });
    });

    it('rejects an admin order for an unknown user', async () => {
      userRepository.findOne.mockResolvedValue(null);

      await expect(orderService.create({ ...orderDto, userId: 3 }, undefined, 9)).rejects.toMatchObject({
        message: 'User not found',
        status: HttpStatus.NOT_FOUND,
      });
      expect(transactionManager.save).not.toHaveBeenCalled();
    });

    it('ignores the body user id for a client order', async () => {
      userRepository.findOne.mockResolvedValue({ id: 1, bonuses: 150 });

      const order = await orderService.create({ ...orderDto, userId: 3 }, 1);

      expect(userRepository.findOne).toHaveBeenCalledWith({ where: { id: 1 } });
      expect(order).toMatchObject({ userId: 1, adminId: null });
    });

    it('saves a guest order when the user is not found', async () => {
      userRepository.findOne.mockResolvedValue(null);

      await expect(orderService.create(orderDto, 1)).resolves.toMatchObject({ userId: null });
    });

    it('spends bonuses on an order created as already paid with them', async () => {
      const user = { id: 1, bonuses: 2000 };
      userRepository.findOne.mockResolvedValue(user);

      await orderService.create({ ...orderDto, ...paidWithBonuses }, 1);

      expect(user.bonuses).toBe(2000 - orderPrice + 100);
    });

    it('rejects an order created as paid with missing bonuses', async () => {
      userRepository.findOne.mockResolvedValue({ id: 1, bonuses: orderPrice - 1 });

      await expect(orderService.create({ ...orderDto, ...paidWithBonuses }, 1)).rejects.toMatchObject(notEnoughBonuses);
      expect(transactionManager.save).not.toHaveBeenCalled();
    });

    it('rejects a pizza with both stuffed crusts', async () => {
      const pizzas = [{ ...orderDto.pizzas[0], cheeseStuffedCrust: true, sausageStuffedCrust: true }];

      await expect(orderService.create({ ...orderDto, pizzas })).rejects.toMatchObject({
        status: HttpStatus.BAD_REQUEST,
      });
      expect(pizzaRepository.findBy).not.toHaveBeenCalled();
    });

    it('rejects an unknown pizza', async () => {
      pizzaRepository.findBy.mockResolvedValue([margherita]);

      await expect(orderService.create(orderDto)).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });
      expect(transactionManager.save).not.toHaveBeenCalled();
    });

    it('rejects an unknown extra ingredient', async () => {
      ingredientRepository.findBy.mockResolvedValue([]);

      await expect(orderService.create(orderDto)).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });
      expect(transactionManager.save).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    const { PENDING, PAID, DONE, CANCELED } = OrderStatus;

    it('rejects an unknown order', async () => {
      orderRepository.findOne.mockResolvedValue(null);

      await expect(orderService.update(1, { comment: 'call me' })).rejects.toMatchObject({
        status: HttpStatus.NOT_FOUND,
      });
    });

    it('updates fields without touching the price', async () => {
      orderRepository.findOne.mockResolvedValue({ id: 1, price: 999, comment: '' });

      const order = await orderService.update(1, { comment: 'call me', status: OrderStatus.DONE });

      expect(order).toEqual({ id: 1, price: 999, comment: 'call me', status: OrderStatus.DONE });
      expect(pizzaRepository.findBy).not.toHaveBeenCalled();
    });

    it.each([OrderStatus.PAID, OrderStatus.DONE, OrderStatus.CANCELED])(
      'rejects changing pizzas of a %s order',
      async (status) => {
        orderRepository.findOne.mockResolvedValue({ id: 1, price: 400, status });

        await expect(orderService.update(1, { pizzas: orderDto.pizzas })).rejects.toMatchObject({
          message: 'Order is not pending. Pizzas cannot be changed',
          status: HttpStatus.BAD_REQUEST,
        });
        expect(transactionManager.save).not.toHaveBeenCalled();
      },
    );

    it('recalculates the price when pizzas change', async () => {
      orderRepository.findOne.mockResolvedValue({ id: 1, price: 999, status: OrderStatus.PENDING });

      const order = await orderService.update(1, { pizzas: orderDto.pizzas });

      expect(order).toMatchObject({ id: 1, price: orderPrice, pizzas: orderDto.pizzas });
      expect(transactionManager.save).toHaveBeenCalledWith(order);
    });

    it('locks the order and its user before moving bonuses', async () => {
      const lock = { mode: 'pessimistic_write' };
      orderRepository.findOne.mockResolvedValue({ id: 1, price: 400, userId: 3, status: PENDING });
      userRepository.findOne.mockResolvedValue({ id: 3, bonuses: 500 });

      await orderService.update(1, { status: PAID });

      expect(transactionManager.findOne.mock.calls).toEqual([
        [OrderEntity, { where: { id: 1 }, lock }],
        [UserEntity, { where: { id: 3 }, lock }],
      ]);
    });

    describe('with the expected update date', () => {
      const updatedAt = new Date('2026-12-28T10:00:00.123Z');

      it('saves the changes when the order is still the same', async () => {
        orderRepository.findOne.mockResolvedValue({ id: 1, comment: '', updatedAt });

        const order = await orderService.update(1, {
          comment: 'call me',
          expectedUpdatedAt: '2026-12-28T10:00:00.123Z',
        });

        expect(order).toEqual({ id: 1, comment: 'call me', updatedAt });
      });

      it('rejects the changes when the order has been changed', async () => {
        orderRepository.findOne.mockResolvedValue({ id: 1, comment: '', updatedAt });

        await expect(
          orderService.update(1, { comment: 'call me', expectedUpdatedAt: '2026-12-28T09:59:59.000Z' }),
        ).rejects.toMatchObject({ message: 'Order has been changed', status: HttpStatus.CONFLICT });
        expect(transactionManager.save).not.toHaveBeenCalled();
      });
    });

    describe('of a cash order', () => {
      const cashOrder = { id: 1, price: 400, userId: 3, paymentType: PaymentType.CASH_PAYMENT };

      it.each([
        [PENDING, PAID, 500, 600],
        [PENDING, DONE, 500, 600],
        [CANCELED, PAID, 500, 600],
        [PAID, PENDING, 500, 400],
        [PAID, CANCELED, 500, 400],
        [DONE, CANCELED, 500, 400],
        [PAID, CANCELED, 50, 0],
      ])('moves earned bonuses from %s to %s: %i -> %i', async (status, newStatus, bonuses, newBonuses) => {
        const user = { id: 3, bonuses };
        orderRepository.findOne.mockResolvedValue({ ...cashOrder, status });
        userRepository.findOne.mockResolvedValue(user);

        const order = await orderService.update(1, { status: newStatus });

        expect(user.bonuses).toBe(newBonuses);
        expect(transactionManager.save.mock.calls).toEqual([[user], [order]]);
      });

      it.each([
        [PAID, DONE],
        [DONE, PAID],
        [PENDING, CANCELED],
      ])('keeps bonuses when the status goes from %s to %s', async (status, newStatus) => {
        orderRepository.findOne.mockResolvedValue({ ...cashOrder, status });

        await orderService.update(1, { status: newStatus });

        expect(userRepository.findOne).not.toHaveBeenCalled();
        expect(transactionManager.save).toHaveBeenCalledTimes(1);
      });

      it('pays a guest order', async () => {
        orderRepository.findOne.mockResolvedValue({ ...cashOrder, userId: null, status: PENDING });

        await expect(orderService.update(1, { status: PAID })).resolves.toMatchObject({ status: PAID });
        expect(transactionManager.save).toHaveBeenCalledTimes(1);
      });
    });

    describe('of a bonus order', () => {
      const bonusOrder = { id: 1, price: 400, userId: 3, paymentType: PaymentType.BONUS_PAYMENT };

      it.each([
        [PENDING, PAID, 200],
        [PENDING, DONE, 200],
        [CANCELED, PAID, 200],
        [PAID, PENDING, 800],
        [PAID, CANCELED, 800],
        [DONE, CANCELED, 800],
      ])('moves bonuses together with the status from %s to %s', async (status, newStatus, bonuses) => {
        const user = { id: 3, bonuses: 500 };
        orderRepository.findOne.mockResolvedValue({ ...bonusOrder, status });
        userRepository.findOne.mockResolvedValue(user);

        const order = await orderService.update(1, { status: newStatus });

        expect(order).toMatchObject({ status: newStatus });
        expect(user.bonuses).toBe(bonuses);
        expect(transactionManager.save).toHaveBeenCalledWith(user);
        expect(transactionManager.save).toHaveBeenCalledWith(order);
      });

      it.each([
        [PAID, DONE],
        [PAID, PAID],
        [PENDING, CANCELED],
      ])('keeps bonuses when the status goes from %s to %s', async (status, newStatus) => {
        orderRepository.findOne.mockResolvedValue({ ...bonusOrder, status });

        await orderService.update(1, { status: newStatus });

        expect(userRepository.findOne).not.toHaveBeenCalled();
        expect(transactionManager.save).toHaveBeenCalledWith(expect.objectContaining({ status: newStatus }));
      });

      it('returns bonuses when a paid order gets another payment type', async () => {
        const user = { id: 3, bonuses: 500 };
        orderRepository.findOne.mockResolvedValue({ ...bonusOrder, status: PAID });
        userRepository.findOne.mockResolvedValue(user);

        await orderService.update(1, { paymentType: PaymentType.CASH_PAYMENT });

        expect(user.bonuses).toBe(900);
      });

      it('spends bonuses on the new price when pizzas change together with the status', async () => {
        const user = { id: 3, bonuses: 2000 };
        orderRepository.findOne.mockResolvedValue({ ...bonusOrder, status: PENDING });
        userRepository.findOne.mockResolvedValue(user);

        await orderService.update(1, { status: PAID, pizzas: orderDto.pizzas });

        expect(user.bonuses).toBe(2000 - orderPrice + 100);
      });

      it.each([[{ id: 3, bonuses: 399 }], [null]])('rejects the payment by %p', async (user) => {
        orderRepository.findOne.mockResolvedValue({ ...bonusOrder, status: PENDING });
        userRepository.findOne.mockResolvedValue(user);

        await expect(orderService.update(1, { status: PAID })).rejects.toMatchObject(notEnoughBonuses);
        expect(transactionManager.save).not.toHaveBeenCalled();
      });

      it('does not let the earned bonuses pay for the same order', async () => {
        orderRepository.findOne.mockResolvedValue({ ...bonusOrder, price: 100, status: PENDING });
        userRepository.findOne.mockResolvedValue({ id: 3, bonuses: 0 });

        await expect(orderService.update(1, { status: PAID })).rejects.toMatchObject(notEnoughBonuses);
      });

      it('cancels an order of a deleted user', async () => {
        orderRepository.findOne.mockResolvedValue({ ...bonusOrder, userId: null, status: PAID });

        await expect(orderService.update(1, { status: CANCELED })).resolves.toMatchObject({ status: CANCELED });
        expect(transactionManager.save).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe('findById', () => {
    it('rejects an unknown order', async () => {
      orderRepository.findOne.mockResolvedValue(null);

      await expect(orderService.findById(1)).rejects.toMatchObject({
        message: 'Order not found',
        status: HttpStatus.NOT_FOUND,
      });
    });

    it('returns the order', async () => {
      orderRepository.findOne.mockResolvedValue({ id: 1 });

      await expect(orderService.findById(1)).resolves.toEqual({ id: 1 });
    });
  });

  describe('buildCreateOrderResult', () => {
    it('rejects an unknown order', async () => {
      orderRepository.findOne.mockResolvedValue(null);

      await expect(orderService.buildCreateOrderResult(1)).rejects.toMatchObject({ status: HttpStatus.NOT_FOUND });
    });

    it('keeps every order line and returns the stored price', async () => {
      orderRepository.findOne.mockResolvedValue({ id: 5, ...orderDto, price: 999 });

      const result = await orderService.buildCreateOrderResult(5);

      expect(result).toEqual({
        id: 5,
        price: 999,
        pizzas: [
          {
            pizza: margherita,
            extraIngredients: [cheese],
            count: 2,
            cheeseStuffedCrust: true,
            sausageStuffedCrust: false,
          },
          { pizza: pepperoni, extraIngredients: [], count: 1, cheeseStuffedCrust: false, sausageStuffedCrust: true },
          { pizza: margherita, extraIngredients: [], count: 1, cheeseStuffedCrust: false, sausageStuffedCrust: false },
        ],
      });
    });
  });

  describe('payOrder', () => {
    it('rejects an unknown order', async () => {
      orderRepository.findOne.mockResolvedValue(null);

      await expect(
        orderService.payOrder({ orderId: 1, paymentType: PaymentType.ONLINE_PAYMENT }),
      ).rejects.toMatchObject({ message: 'Payment failed. Order not found', status: HttpStatus.BAD_REQUEST });
    });

    it.each([OrderStatus.PAID, OrderStatus.DONE, OrderStatus.CANCELED])('rejects a %s order', async (status) => {
      orderRepository.findOne.mockResolvedValue({ id: 1, price: 400, userId: 3, status });

      await expect(
        orderService.payOrder({ orderId: 1, paymentType: PaymentType.ONLINE_PAYMENT }),
      ).rejects.toMatchObject({ message: 'Payment failed. Order is not pending', status: HttpStatus.BAD_REQUEST });
      expect(userRepository.findOne).not.toHaveBeenCalled();
      expect(transactionManager.save).not.toHaveBeenCalled();
    });

    it('marks the order as paid', async () => {
      orderRepository.findOne.mockResolvedValue({ id: 1, status: OrderStatus.PENDING });

      await orderService.payOrder({ orderId: 1, paymentType: PaymentType.ONLINE_PAYMENT });

      expect(transactionManager.save).toHaveBeenCalledWith({
        id: 1,
        status: OrderStatus.PAID,
        paymentType: PaymentType.ONLINE_PAYMENT,
      });
    });

    it('adds bonuses for a cash payment', async () => {
      const user = { id: 3, bonuses: 500 };
      const cashOrder = { id: 1, price: 400, userId: 3, paymentType: PaymentType.CASH_PAYMENT };
      orderRepository.findOne.mockResolvedValue({ ...cashOrder, status: OrderStatus.PENDING });
      userRepository.findOne.mockResolvedValue(user);

      await orderService.payOrder({ orderId: 1, paymentType: PaymentType.CASH_PAYMENT });

      expect(user.bonuses).toBe(600);
    });

    it('pays the order with bonuses', async () => {
      const user = { id: 3, bonuses: 500 };
      orderRepository.findOne.mockResolvedValue({ id: 1, status: OrderStatus.PENDING, price: 400, userId: 3 });
      userRepository.findOne.mockResolvedValue(user);

      await orderService.payOrder({ orderId: 1, paymentType: PaymentType.BONUS_PAYMENT });

      expect(user.bonuses).toBe(200);
      expect(transactionManager.save).toHaveBeenCalledWith(user);
      expect(transactionManager.save).toHaveBeenCalledWith(expect.objectContaining({ status: OrderStatus.PAID }));
    });

    it('rejects bonus payment when bonuses are not enough', async () => {
      orderRepository.findOne.mockResolvedValue({ id: 1, status: OrderStatus.PENDING, price: 400, userId: 3 });
      userRepository.findOne.mockResolvedValue({ id: 3, bonuses: 100 });

      await expect(orderService.payOrder({ orderId: 1, paymentType: PaymentType.BONUS_PAYMENT })).rejects.toMatchObject(
        { message: 'Payment failed. Not enough bonuses', status: HttpStatus.BAD_REQUEST },
      );
      expect(transactionManager.save).not.toHaveBeenCalled();
    });
  });
});
