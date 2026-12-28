export enum OrderStatus {
  CANCELED = 'CANCELED',
  DONE = 'DONE',
  PENDING = 'PENDING',
  PAID = 'PAID',
}

export enum PaymentType {
  CASH_PAYMENT = 'CASH_PAYMENT',
  ONLINE_PAYMENT = 'ONLINE_PAYMENT',
  BONUS_PAYMENT = 'BONUS_PAYMENT',
  WAIT_FOR_PAYMENT = 'WAIT_FOR_PAYMENT',
}

export const PAID_ORDER_STATUSES = [OrderStatus.PAID, OrderStatus.DONE];

export const CHEESE_CRUST_PRICE = 50;
export const SAUSAGE_CRUST_PRICE = 70;
export const ORDER_BONUSES = 100;
