import { createClientSchema } from '@modules/user/dto/create-client.dto';
import { z } from 'zod';

export const updateClientSchema = createClientSchema
  .omit({ password: true })
  .extend({ bonuses: z.int32().min(0), expectedBonuses: z.int32() })
  .partial();

export type UpdateClientDto = z.infer<typeof updateClientSchema>;
