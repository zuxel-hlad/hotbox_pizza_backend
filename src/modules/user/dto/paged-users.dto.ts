import { createPagedSchema, pagedRequestSchema } from '@common/dto/paged.dto';
import { clientResponseSchema } from '@modules/user/dto/user-response.dto';
import { z } from 'zod';

export const pagedUsersRequestSchema = pagedRequestSchema.extend({
  search: z.string().optional(),
});

export const pagedUsersResponseSchema = createPagedSchema(clientResponseSchema);

export type PagedUsersRequestDto = z.infer<typeof pagedUsersRequestSchema>;
export type PagedUsersResponseDto = z.infer<typeof pagedUsersResponseSchema>;
