import { PagedOrdersRequestDto } from '@modules/order/dto/paged-orders.dto';
import { OrderFilterService } from '@modules/order/order-filters.service';
import { OrderStatus, PaymentType } from '@modules/order/order.constants';
import { OrderEntity } from '@modules/order/order.entity';
import { createQueryBuilderMock, QueryBuilderMock } from '@test/helpers/query-builder.mock';
import { createRepositoryMock, RepositoryMock } from '@test/helpers/repository.mock';
import { Repository } from 'typeorm';

describe('OrderFilterService', () => {
  const orders = [{ id: 6 }, { id: 5 }];
  let orderRepository: RepositoryMock;
  let queryBuilder: QueryBuilderMock;
  let orderFilterService: OrderFilterService;

  beforeEach(() => {
    orderRepository = createRepositoryMock();
    queryBuilder = createQueryBuilderMock(orders, 25);
    orderRepository.createQueryBuilder.mockReturnValue(queryBuilder);
    orderFilterService = new OrderFilterService(orderRepository as unknown as Repository<OrderEntity>);
  });

  it('pages orders without filters, the newest first', async () => {
    const result = await orderFilterService.getFilteredData({ page: 2, pageSize: 10, status: undefined });

    expect(queryBuilder.andWhere).not.toHaveBeenCalled();
    expect(queryBuilder.orderBy).toHaveBeenCalledWith({ 'order.createdAt': 'DESC', 'order.id': 'DESC' });
    expect(queryBuilder.skip).toHaveBeenCalledWith(10);
    expect(queryBuilder.take).toHaveBeenCalledWith(10);
    expect(result).toEqual({
      totalPages: 3,
      totalElements: 25,
      pageSize: 10,
      pageNumber: 2,
      nextPage: true,
      prevPage: true,
      content: orders,
    });
  });

  it.each<[Partial<PagedOrdersRequestDto>, string, object]>([
    [{ orderId: 5 }, 'order.id = :id', { id: 5 }],
    [{ userId: 3 }, 'order.userId = :userId', { userId: 3 }],
    [{ adminId: 2 }, 'order.adminId = :adminId', { adminId: 2 }],
    [{ username: 'john' }, 'order.username = :username', { username: 'john' }],
    [{ primaryPhone: '+380501234567' }, 'order.primaryPhone = :primaryPhone', { primaryPhone: '+380501234567' }],
    [{ status: OrderStatus.PAID }, 'order.status = :status', { status: 'PAID' }],
    [{ paymentType: PaymentType.CASH_PAYMENT }, 'order.paymentType = :paymentType', { paymentType: 'CASH_PAYMENT' }],
    [
      { createdAt: '2026-10-09' },
      'order.createdAt BETWEEN :dayStart AND :dayEnd',
      { dayStart: new Date('2026-10-09T00:00:00.000Z'), dayEnd: new Date('2026-10-09T23:59:59.999Z') },
    ],
    [
      { dateFrom: '2026-10-08T21:00:00.000Z' },
      'order.createdAt >= :dateFrom',
      { dateFrom: new Date('2026-10-08T21:00:00.000Z') },
    ],
    [
      { dateTo: '2026-10-09T20:59:59.999Z' },
      'order.createdAt <= :dateTo',
      { dateTo: new Date('2026-10-09T20:59:59.999Z') },
    ],
  ])('filters by %p', async (filter, condition, parameters) => {
    await orderFilterService.getFilteredData({ page: 1, pageSize: 10, ...filter });

    expect(queryBuilder.andWhere).toHaveBeenCalledTimes(1);
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(condition, parameters);
  });

  it('searches by a part of the name or the phone', async () => {
    await orderFilterService.getFilteredData({ page: 1, pageSize: 10, search: ' 50% ' });

    expect(queryBuilder.andWhere).toHaveBeenCalledWith(expect.stringMatching(/username ILIKE .* OR .*primaryPhone/), {
      search: '%50\\%%',
    });
  });
});
