import { orderSchema } from '@modules/order/dto/order.dto';
import { z } from 'zod';

export const updateOrderSchema = orderSchema
  .extend({ comment: z.string(), expectedUpdatedAt: z.iso.datetime() })
  .partial();

export type UpdateOrderRequestDto = z.infer<typeof updateOrderSchema>;
