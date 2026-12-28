import { ExtraIngredientEntity } from '@modules/extra-ingredient/extra-ingredient.entity';
import { CreateOrderResultDto, OrderResultPizzaDto } from '@modules/order/dto/create-order-result.dto';
import { CreateOrderRequestDto } from '@modules/order/dto/create-order.dto';
import { OrderPizzaDto } from '@modules/order/dto/order-pizza.dto';
import { PagedOrdersRequestDto } from '@modules/order/dto/paged-orders.dto';
import { PaymentDto } from '@modules/order/dto/payment.dto';
import { UpdateOrderRequestDto } from '@modules/order/dto/update-order.dto';
import { OrderFilterService } from '@modules/order/order-filters.service';
import {
  CHEESE_CRUST_PRICE,
  ORDER_BONUSES,
  OrderStatus,
  PAID_ORDER_STATUSES,
  PaymentType,
  SAUSAGE_CRUST_PRICE,
} from '@modules/order/order.constants';
import { OrderEntity } from '@modules/order/order.entity';
import { OrderResponse } from '@modules/order/types/order-response';
import { PagedOrderResponse } from '@modules/order/types/paged-order-response';
import { PizzaEntity } from '@modules/pizza/pizza.entity';
import { UserEntity } from '@modules/user/user.entity';
import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';

@Injectable()
export class OrderService {
  constructor(
    @InjectRepository(OrderEntity)
    private readonly orderRepository: Repository<OrderEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    @InjectRepository(PizzaEntity)
    private readonly pizzaRepository: Repository<PizzaEntity>,
    @InjectRepository(ExtraIngredientEntity)
    private readonly extraIngredientRepository: Repository<ExtraIngredientEntity>,
    private readonly orderFilters: OrderFilterService,
  ) {}

  async findAll(query: PagedOrdersRequestDto): Promise<PagedOrderResponse> {
    return await this.orderFilters.getFilteredData(query);
  }

  async create(newOrder: CreateOrderRequestDto, userId?: number, adminId?: number): Promise<OrderResponse> {
    const { userId: clientId, ...orderData } = newOrder;
    const targetUserId = adminId ? clientId : userId;

    this.ensureSingleCrust(orderData.pizzas);

    const pizzas = await this.buildOrderPizzas(orderData.pizzas);
    const user = await this.findUserById(targetUserId);

    if (adminId && clientId && !user) {
      throw new HttpException('User not found', HttpStatus.NOT_FOUND);
    }

    const order = Object.assign(new OrderEntity(), {
      ...orderData,
      price: this.calculatePrice(pizzas),
      userId: user?.id ?? null,
      adminId: adminId ?? null,
    });
    const spentBonuses = this.getSpentBonuses(order);

    this.ensureEnoughBonuses(user, spentBonuses);

    if (user) {
      user.bonuses += ORDER_BONUSES - spentBonuses;
    }

    return await this.saveWithUser(order, user);
  }

  async update(orderId: number, updateOrderDto: UpdateOrderRequestDto): Promise<OrderResponse> {
    const order = await this.findById(orderId);
    const spentBonuses = this.getSpentBonuses(order);

    if (updateOrderDto.pizzas && order.status !== OrderStatus.PENDING) {
      throw new HttpException('Order is not pending. Pizzas cannot be changed', HttpStatus.BAD_REQUEST);
    }

    if (updateOrderDto.pizzas) {
      this.ensureSingleCrust(updateOrderDto.pizzas);

      const pizzas = await this.buildOrderPizzas(updateOrderDto.pizzas);
      order.price = this.calculatePrice(pizzas);
    }

    Object.assign(order, updateOrderDto);

    return await this.saveWithBonuses(order, this.getSpentBonuses(order) - spentBonuses);
  }

  async findById(orderId: number): Promise<OrderResponse> {
    const order = await this.orderRepository.findOne({ where: { id: orderId } });

    if (!order) {
      throw new HttpException('Order not found', HttpStatus.NOT_FOUND);
    }

    return order;
  }

  async buildCreateOrderResult(orderId: number): Promise<CreateOrderResultDto> {
    const order = await this.findById(orderId);
    const pizzas = await this.buildOrderPizzas(order.pizzas);

    return { id: order.id, pizzas, price: order.price };
  }

  async payOrder(paymentDto: PaymentDto): Promise<void> {
    const { orderId, paymentType } = paymentDto;
    const order = await this.orderRepository.findOne({ where: { id: orderId } });

    if (!order) {
      throw new HttpException('Payment failed. Order not found', HttpStatus.BAD_REQUEST);
    }

    if (order.status === OrderStatus.PAID || this.getSpentBonuses(order) > 0) {
      throw new HttpException('Payment failed. Order already paid', HttpStatus.BAD_REQUEST);
    }

    Object.assign(order, { paymentType, status: OrderStatus.PAID });

    await this.saveWithBonuses(order, this.getSpentBonuses(order));
  }

  private getSpentBonuses({ paymentType, status, price }: OrderEntity): number {
    const isPaidWithBonuses = paymentType === PaymentType.BONUS_PAYMENT && PAID_ORDER_STATUSES.includes(status);

    return isPaidWithBonuses ? price : 0;
  }

  private ensureEnoughBonuses(user: UserEntity | null, bonusesToSpend: number): void {
    const availableBonuses = user?.bonuses ?? 0;

    if (availableBonuses < bonusesToSpend) {
      throw new HttpException('Payment failed. Not enough bonuses', HttpStatus.BAD_REQUEST);
    }
  }

  private async saveWithBonuses(order: OrderEntity, bonusesToSpend: number): Promise<OrderEntity> {
    if (bonusesToSpend === 0) {
      return await this.orderRepository.save(order);
    }

    const user = await this.findUserById(order.userId);

    this.ensureEnoughBonuses(user, bonusesToSpend);

    if (user) {
      user.bonuses -= bonusesToSpend;
    }

    return await this.saveWithUser(order, user);
  }

  private async saveWithUser(order: OrderEntity, user: UserEntity | null): Promise<OrderEntity> {
    if (!user) {
      return await this.orderRepository.save(order);
    }

    return await this.orderRepository.manager.transaction(async (manager) => {
      await manager.save(user);

      return await manager.save(order);
    });
  }

  private ensureSingleCrust(orderPizzas: OrderPizzaDto[]): void {
    const hasBothCrusts = orderPizzas.some(
      (orderPizza) => orderPizza.cheeseStuffedCrust && orderPizza.sausageStuffedCrust,
    );

    if (hasBothCrusts) {
      throw new HttpException('Pizza cannot have both cheese and sausage stuffed crust', HttpStatus.BAD_REQUEST);
    }
  }

  private async buildOrderPizzas(orderPizzas: OrderPizzaDto[]): Promise<OrderResultPizzaDto[]> {
    const pizzaIds = orderPizzas.map((orderPizza) => orderPizza.pizzaId);
    const extraIngredientsIds = orderPizzas.flatMap((orderPizza) => orderPizza.extraIngredientsIds);

    const [pizzas, extraIngredients] = await Promise.all([
      this.pizzaRepository.findBy({ id: In(pizzaIds) }),
      this.extraIngredientRepository.findBy({ id: In(extraIngredientsIds) }),
    ]);

    return orderPizzas.map((orderPizza) => {
      const pizza = pizzas.find((pizzaEntity) => pizzaEntity.id === orderPizza.pizzaId);
      const hasAllExtraIngredients = orderPizza.extraIngredientsIds.every((ingredientId) =>
        extraIngredients.some((ingredient) => ingredient.id === ingredientId),
      );

      if (!pizza) {
        throw new HttpException(`Pizza ${orderPizza.pizzaId} not found`, HttpStatus.BAD_REQUEST);
      }

      if (!hasAllExtraIngredients) {
        throw new HttpException('Extra ingredient not found', HttpStatus.BAD_REQUEST);
      }

      return {
        pizza,
        extraIngredients: extraIngredients.filter((ingredient) =>
          orderPizza.extraIngredientsIds.includes(ingredient.id),
        ),
        count: orderPizza.count,
        cheeseStuffedCrust: orderPizza.cheeseStuffedCrust,
        sausageStuffedCrust: orderPizza.sausageStuffedCrust,
      };
    });
  }

  private calculatePrice(orderPizzas: OrderResultPizzaDto[]): number {
    return orderPizzas.reduce((total, orderPizza) => {
      const extraIngredientsPrice = orderPizza.extraIngredients.reduce((sum, ingredient) => sum + ingredient.price, 0);
      const cheeseCrustPrice = orderPizza.cheeseStuffedCrust ? CHEESE_CRUST_PRICE : 0;
      const sausageCrustPrice = orderPizza.sausageStuffedCrust ? SAUSAGE_CRUST_PRICE : 0;
      const pizzaPrice = orderPizza.pizza.price + extraIngredientsPrice + cheeseCrustPrice + sausageCrustPrice;

      return total + pizzaPrice * orderPizza.count;
    }, 0);
  }

  private async findUserById(userId: number | null | undefined): Promise<UserEntity | null> {
    if (!userId) {
      return null;
    }

    return await this.userRepository.findOne({ where: { id: userId } });
  }
}
