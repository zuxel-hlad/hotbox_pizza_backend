import { toLikePattern } from '@common/helpers/like-pattern.helper';
import { toPagedData } from '@common/helpers/paged.helper';
import { PagedData } from '@common/types/paged-data.interface';
import { PagedOrdersRequestDto } from '@modules/order/dto/paged-orders.dto';
import { OrderEntity } from '@modules/order/order.entity';
import { OrderResponse } from '@modules/order/types/order-response';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

@Injectable()
export class OrderFilterService {
  constructor(
    @InjectRepository(OrderEntity)
    private readonly orderRepository: Repository<OrderEntity>,
  ) {}

  async getFilteredData(query: PagedOrdersRequestDto): Promise<PagedData<OrderResponse[]>> {
    const { page, pageSize, orderId, createdAt, search, dateFrom, dateTo, ...rest } = query;
    const exactFilters = { id: orderId, ...rest };
    const baseQuery = this.orderRepository.createQueryBuilder('order');

    for (const [field, value] of Object.entries(exactFilters)) {
      if (value !== undefined) {
        baseQuery.andWhere(`order.${field} = :${field}`, { [field]: value });
      }
    }

    if (createdAt) {
      baseQuery.andWhere('order.createdAt BETWEEN :dayStart AND :dayEnd', {
        dayStart: new Date(`${createdAt}T00:00:00.000Z`),
        dayEnd: new Date(`${createdAt}T23:59:59.999Z`),
      });
    }

    if (dateFrom) {
      baseQuery.andWhere('order.createdAt >= :dateFrom', { dateFrom: new Date(dateFrom) });
    }

    if (dateTo) {
      baseQuery.andWhere('order.createdAt <= :dateTo', { dateTo: new Date(dateTo) });
    }

    if (search) {
      baseQuery.andWhere(
        "(order.username ILIKE :search OR regexp_replace(order.primaryPhone, '[^0-9+]', '', 'g') ILIKE :search)",
        { search: toLikePattern(search) },
      );
    }

    const [content, totalElements] = await baseQuery
      .orderBy({ 'order.createdAt': 'DESC', 'order.id': 'DESC' })
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();

    return toPagedData(content, totalElements, page, pageSize);
  }
}
