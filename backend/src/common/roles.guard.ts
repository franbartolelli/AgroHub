import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from './roles.decorator.js';
import type { AuthenticatedUser } from '../users/users.service.js';
import { UsersService } from '../users/users.service.js';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly usersService: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const roles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles) return true;
    const request = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    if (!request.user || !roles.includes(request.user.rol)) {
      if (request.user) {
        await this.usersService.audit(
          request.user.id,
          null,
          'ACCESO_NO_AUTORIZADO',
          'DENEGADO',
          { rolesRequeridos: roles },
        );
      }
      throw new ForbiddenException('No tiene permisos para realizar esta acción');
    }
    return true;
  }
}
