import type { ExpressRequest } from '@common/types/express-request.interface';
import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';

@Injectable()
export class OptionalAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { headers, user, admin } = context.switchToHttp().getRequest<ExpressRequest>();
    const hasInvalidToken = headers.authorization && !user && !admin;

    if (hasInvalidToken) {
      throw new HttpException('Not authorized.', HttpStatus.UNAUTHORIZED);
    }

    return true;
  }
}
