import { emailSchema } from '@common/schemas/email.schema';
import { passwordSchema } from '@common/schemas/password.schema';
import { z } from 'zod';

export const loginSchema = z.strictObject({
  email: emailSchema,
  password: passwordSchema,
});

export type LoginDto = z.infer<typeof loginSchema>;
