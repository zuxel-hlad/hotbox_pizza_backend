import { phoneSchema } from '@common/schemas/phone.schema';
import { z } from 'zod';

export const updateClientSchema = z
  .strictObject({
    email: z.email(),
    username: z.string().trim().min(1),
    phone: z.union([phoneSchema, z.literal('')]),
    bonuses: z.int32().min(0),
  })
  .partial();

export type UpdateClientDto = z.infer<typeof updateClientSchema>;
