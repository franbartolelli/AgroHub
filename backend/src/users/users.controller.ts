import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Headers,
  UseGuards,
} from '@nestjs/common';
import { UsersService } from './users.service.js';
import type {
  CreateUserDto,
  UpdateUserDto,
  LoginDto,
  RegisterDto,
} from './users.service.js';
import { AuthGuard } from '../common/auth.guard.js';
import { RolesGuard } from '../common/roles.guard.js';
import { Roles } from '../common/roles.decorator.js';
import type { AuthenticatedUser } from './users.service.js';
import { Req } from '@nestjs/common';

@Controller('api/usuarios')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post('auth/login')
  login(@Body() dto: LoginDto) {
    return this.usersService.login(dto);
  }

  @Post('auth/logout')
  @UseGuards(AuthGuard)
  logout(@Headers('authorization') authorization: string | undefined) {
    return this.usersService.authenticateToken(authorization).then((actor) =>
      this.usersService.revokeSession(actor, authorization),
    );
  }

  @Patch('auth/profile')
  @UseGuards(AuthGuard)
  updateOwnProfile(
    @Body() dto: UpdateUserDto,
    @Headers('authorization') authorization: string | undefined,
  ) {
    return this.usersService.authenticateToken(authorization).then((actor) =>
      this.usersService.updateOwnProfile(actor, dto),
    );
  }

  @Post('auth/register')
  register(@Body() dto: RegisterDto) {
    return this.usersService.register(dto);
  }

  @Get()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ADMIN', 'JEFE')
  async findAll(@Headers('authorization') authorization: string | undefined) {
    const actor = await this.usersService.authenticateToken(authorization);
    if (actor.rol === 'JEFE') {
      return this.usersService.findForChief(actor);
    }
    return this.usersService.findAll();
  }

  @Get('auditoria')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ADMIN')
  findAudit(@Headers('authorization') authorization: string | undefined) {
    return this.usersService.authenticateToken(authorization).then((actor) =>
      this.usersService.findAudit(actor),
    );
  }

  @Post(':id/revoke-sessions')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ADMIN')
  revokeSessions(
    @Param('id', ParseIntPipe) id: number,
    @Headers('authorization') authorization: string | undefined,
  ) {
    return this.usersService.authenticateToken(authorization).then((actor) =>
      this.usersService.revokeUserSessions(actor, id),
    );
  }

  @Get(':id')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ADMIN', 'JEFE')
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Headers('authorization') authorization: string | undefined,
  ) {
    const actor = await this.usersService.authenticateToken(authorization);
    return this.usersService.findOneForActor(actor, id);
  }

  @Post()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ADMIN', 'JEFE')
  async create(
    @Body() dto: CreateUserDto,
    @Headers('authorization') authorization: string | undefined,
  ) {
    const actor = await this.usersService.authenticateToken(authorization);
    return this.usersService.create(actor, dto);
  }

  @Patch(':id')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ADMIN', 'JEFE')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateUserDto,
    @Headers('authorization') authorization: string | undefined,
  ) {
    const actor = await this.usersService.authenticateToken(authorization);
    return this.usersService.update(actor, id, dto);
  }

  @Delete(':id')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ADMIN', 'JEFE')
  async remove(
    @Param('id', ParseIntPipe) id: number,
    @Headers('authorization') authorization: string | undefined,
  ) {
    const actor = await this.usersService.authenticateToken(authorization);
    return this.usersService.remove(actor, id);
  }
}
