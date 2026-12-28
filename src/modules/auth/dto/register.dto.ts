import { Role } from '@common/types/role.enum';
import { adminSchema } from '@modules/admin/dto/admin.dto';
import { createClientSchema } from '@modules/user/dto/create-client.dto';
import { z } from 'zod';

const clientRegisterSchema = createClientSchema.omit({ phone: true }).extend({ role: z.literal(Role.CLIENT) });

const adminRegisterSchema = adminSchema.extend({ role: z.literal(Role.ADMIN) });

export const registerSchema = z.discriminatedUnion('role', [clientRegisterSchema, adminRegisterSchema], {
  error: `role must be one of the following values: ${Object.values(Role).join(', ')}`,
});

export type RegisterDto = z.infer<typeof registerSchema>;
