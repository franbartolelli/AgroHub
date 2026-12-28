import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { UsersService } from '../users/users.service.js';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly usersService: UsersService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{ headers: Record<string, string>; user?: unknown }>();
    try {
      request.user = await this.usersService.authenticateToken(request.headers.authorization);
      return true;
    } catch {
      throw new UnauthorizedException('Inicie sesión para continuar');
    }
  }
}
