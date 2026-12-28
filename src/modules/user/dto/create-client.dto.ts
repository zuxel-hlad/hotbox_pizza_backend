import { emailSchema } from '@common/schemas/email.schema';
import { passwordSchema } from '@common/schemas/password.schema';
import { phoneSchema } from '@common/schemas/phone.schema';
import { z } from 'zod';

export const createClientSchema = z.strictObject({
  email: emailSchema,
  username: z.string().trim().min(1),
  password: passwordSchema,
  phone: z.union([phoneSchema, z.literal('')]).optional(),
});

export type CreateClientDto = z.infer<typeof createClientSchema>;
