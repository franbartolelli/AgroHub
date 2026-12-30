import {
  ConflictException,
  Injectable,
  NotFoundException,
  BadRequestException,
  UnauthorizedException,
  ForbiddenException,
  OnModuleInit,
} from '@nestjs/common';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';

const ROLES = ['ADMIN', 'JEFE', 'OFICINISTA', 'ENCARGADO', 'OPERARIO'] as const;
const ADMIN_NAME = 'Francisco';
const ADMIN_CUIT = '20-46540788-4';

export type UserRole = (typeof ROLES)[number];

export interface CreateUserDto {
  nombre: string;
  cuit: string;
  fechaInicioActividad?: string | null;
  rol: UserRole;
  fotoPerfil?: string | null;
  password: string;
  activo?: boolean;
}

export interface UpdateUserDto {
  nombre?: string;
  cuit?: string;
  fechaInicioActividad?: string | null;
  rol?: UserRole;
  fotoPerfil?: string | null;
  password?: string;
  activo?: boolean;
}

export interface LoginDto {
  usuario: string;
  password: string;
}

export interface RegisterDto {
  nombre: string;
  cuit: string;
  password: string;
  fotoPerfil?: string | null;
}

export type AuthenticatedUser = {
  id: number;
  nombre: string;
  rol: UserRole;
  activo: boolean;
};

@Injectable()
export class UsersService implements OnModuleInit {
  private readonly sessions = new Map<string, number>();

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    const admins = await this.prisma.usuario.findMany({
      where: { rol: 'ADMIN' },
      select: { nombre: true, cuit: true, activo: true },
    });

    if (admins.length > 1) {
      throw new Error('La base de datos debe tener un único administrador');
    }
    if (admins.length === 1) {
      const [admin] = admins;
      if (
        admin.nombre !== ADMIN_NAME ||
        admin.cuit !== ADMIN_CUIT ||
        !admin.activo
      ) {
        throw new Error('El único administrador debe ser Francisco y estar activo');
      }
      return;
    }

    const initialPassword = process.env.ADMIN_INITIAL_PASSWORD;
    if (!initialPassword?.trim()) {
      throw new Error(
        'Configure ADMIN_INITIAL_PASSWORD mediante un almacén seguro para crear el administrador inicial',
      );
    }
    await this.prisma.usuario.create({
      data: {
        nombre: ADMIN_NAME,
        cuit: ADMIN_CUIT,
        rol: 'ADMIN',
        password: this.hashPassword(initialPassword),
        activo: true,
      },
    });
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  async audit(
    actorId: number | null,
    affectedId: number | null,
    action: string,
    result: 'EXITO' | 'DENEGADO',
    detail: Record<string, unknown> = {},
  ) {
    await this.prisma.auditoria.create({
      data: {
        actor_id: actorId,
        afectado_id: affectedId,
        accion: action,
        resultado: result,
        detalle: detail as Prisma.InputJsonValue,
      },
    });
  }

  async authenticateToken(token?: string): Promise<AuthenticatedUser> {
    if (!token?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Inicie sesión para continuar');
    }
    const rawToken = token.slice(7);
    const session = await this.prisma.sesion.findUnique({
      where: { token_hash: this.hashToken(rawToken) },
      include: {
        usuario: {
          select: {
            id: true,
            nombre: true,
            rol: true,
            activo: true,
            perfil_eliminado: true,
          },
        },
      },
    });
    if (!session || session.fecha_fin) {
      throw new UnauthorizedException('La sesión no es válida');
    }
    if (!session.usuario.activo || session.usuario.perfil_eliminado) {
      await this.prisma.sesion.update({
        where: { id: session.id },
        data: { fecha_fin: new Date() },
      });
      throw new UnauthorizedException('La cuenta está desactivada');
    }
    return {
      id: session.usuario.id,
      nombre: session.usuario.nombre,
      rol: session.usuario.rol as UserRole,
      activo: session.usuario.activo,
    };
  }

  requireAdmin(token?: string) {
    return this.authenticateToken(token).then(async (user) => {
      if (user.rol !== 'ADMIN') {
        await this.audit(user.id, null, 'ACCESO_ADMINISTRATIVO', 'DENEGADO');
        throw new ForbiddenException('Solo el administrador puede realizar esta acción');
      }
      return user;
    });
  }

  async requireRoles(token: string | undefined, roles: UserRole[]) {
    const user = await this.authenticateToken(token);
    if (!roles.includes(user.rol)) {
      await this.audit(user.id, null, 'ACCION_RESTRINGIDA', 'DENEGADO');
      throw new ForbiddenException('No tiene permisos para realizar esta acción');
    }
    return user;
  }

  private hashPassword(password: string): string {
    const salt = randomBytes(16).toString('hex');
    const hash = scryptSync(password, salt, 64).toString('hex');
    return `scrypt$${salt}$${hash}`;
  }

  verifyPassword(password: string, stored: string): boolean {
    if (!stored.startsWith('scrypt$')) {
      return false;
    }
    const [, salt, storedHash] = stored.split('$');
    const hash = scryptSync(password, salt, 64);
    const expected = Buffer.from(storedHash, 'hex');
    return expected.length === hash.length && timingSafeEqual(expected, hash);
  }

  private validateCreate(dto: CreateUserDto): void {
    if (!dto.nombre?.trim()) {
      throw new BadRequestException('El nombre es obligatorio');
    }
    if (!dto.cuit?.trim()) {
      throw new BadRequestException('El CUIT es obligatorio');
    }
    if (!dto.password?.trim()) {
      throw new BadRequestException('La contraseña es obligatoria');
    }
    this.validateCuit(dto.cuit);
    this.validateRole(dto.rol);
    this.validateDate(dto.fechaInicioActividad);
    this.validatePhoto(dto.fotoPerfil);
  }

  private validateUpdate(dto: UpdateUserDto): void {
    if (dto.activo !== undefined && typeof dto.activo !== 'boolean') {
      throw new BadRequestException('El estado activo debe ser verdadero o falso');
    }
    if (dto.nombre !== undefined && !dto.nombre.trim()) {
      throw new BadRequestException('El nombre no puede estar vacío');
    }
    if (dto.cuit !== undefined && !dto.cuit.trim()) {
      throw new BadRequestException('El CUIT no puede estar vacío');
    }
    if (dto.cuit !== undefined) {
      this.validateCuit(dto.cuit);
    }
    if (dto.password !== undefined && !dto.password.trim()) {
      throw new BadRequestException('La contraseña no puede estar vacía');
    }
    if (dto.rol !== undefined) {
      this.validateRole(dto.rol);
    }
    if (dto.fechaInicioActividad !== undefined) {
      this.validateDate(dto.fechaInicioActividad);
    }
    this.validatePhoto(dto.fotoPerfil);
  }

  private validateCuit(value: string): void {
    if (!/^\d{2}-\d{8}-\d{1,2}$/.test(value.trim())) {
      throw new BadRequestException(
        'El CUIT debe tener formato XX-XXXXXXXX-XX, con 1 o 2 caracteres finales',
      );
    }
  }

  private validatePhoto(value: string | null | undefined): void {
    if (value === undefined || value === null || value === '') return;
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) {
      throw new BadRequestException('La foto debe ser una imagen JPG, PNG o WebP');
    }
    if (value.length > 2.75 * 1024 * 1024) {
      throw new BadRequestException('La foto no puede superar los 2 MB');
    }
  }

  private validateRole(role: UserRole): void {
    if (!ROLES.includes(role)) {
      throw new BadRequestException(`Rol inválido. Roles válidos: ${ROLES.join(', ')}`);
    }
  }

  private validateDate(value: string | null | undefined): void {
    if (value === undefined || value === null || value === '') {
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) {
      throw new BadRequestException('La fecha debe tener formato AAAA-MM-DD');
    }
  }

  private normalizeDate(value: string | null | undefined): Date | null | undefined {
    if (value === undefined) {
      return undefined;
    }
    return value ? new Date(`${value}T00:00:00.000Z`) : null;
  }

  async findAll() {
    return this.prisma.usuario.findMany({
      orderBy: { id: 'asc' },
      select: {
        id: true,
        nombre: true,
        cuit: true,
        fecha_inicio_actividad: true,
        rol: true,
        foto_perfil: true,
        activo: true,
        perfil_eliminado: true,
      },
    });
  }

  async findForChief(actor: AuthenticatedUser) {
    return this.prisma.usuario.findMany({
      where: {
        rol: { in: ['OPERARIO', 'OFICINISTA', 'ENCARGADO'] },
        perfil_eliminado: false,
      },
      orderBy: { id: 'asc' },
      select: {
        id: true,
        nombre: true,
        cuit: true,
        fecha_inicio_actividad: true,
        rol: true,
        foto_perfil: true,
        activo: true,
        perfil_eliminado: true,
      },
    });
  }

  async findOneForActor(actor: AuthenticatedUser, id: number) {
    if (actor.rol !== 'ADMIN' && actor.rol !== 'JEFE') {
      await this.audit(actor.id, id, 'CONSULTA_USUARIO', 'DENEGADO');
      throw new ForbiddenException('No puede consultar usuarios');
    }
    const affected = await this.findOne(id);
    if (
      actor.rol === 'JEFE' &&
      (!['OPERARIO', 'OFICINISTA', 'ENCARGADO'].includes(affected.rol as UserRole) ||
        affected.perfil_eliminado)
    ) {
      await this.audit(actor.id, id, 'CONSULTA_USUARIO', 'DENEGADO', {
        motivo: 'FUERA_DE_AMBITO',
      });
      throw new ForbiddenException('No puede consultar usuarios fuera de su ámbito');
    }
    return affected;
  }

  async findOne(id: number) {
    const user = await this.prisma.usuario.findUnique({
      where: { id },
      select: {
        id: true,
        nombre: true,
        cuit: true,
        fecha_inicio_actividad: true,
        rol: true,
        foto_perfil: true,
        activo: true,
        perfil_eliminado: true,
      },
    });
    if (!user) {
      throw new NotFoundException(`Usuario ${id} no encontrado`);
    }
    return user;
  }

  async login(dto: LoginDto) {
    if (!dto.usuario?.trim()) {
      throw new BadRequestException('El usuario es obligatorio');
    }
    if (!dto.password) {
      throw new BadRequestException('La contraseña es obligatoria');
    }
    if (dto.password.length > 1024) {
      throw new UnauthorizedException('Usuario o contraseña incorrectos');
    }

    const usuario = await this.prisma.usuario.findFirst({
      where: {
        OR: [
          { cuit: dto.usuario.trim() },
          { nombre: dto.usuario.trim() },
        ],
      },
      select: {
        id: true,
        nombre: true,
        cuit: true,
        fecha_inicio_actividad: true,
        rol: true,
        foto_perfil: true,
        password: true,
        activo: true,
        perfil_eliminado: true,
      },
    });

    if (
      !usuario ||
      !usuario.activo ||
      usuario.perfil_eliminado ||
      !this.verifyPassword(dto.password, usuario.password)
    ) {
      if (usuario) {
        await this.audit(usuario.id, usuario.id, 'INICIO_SESION', 'DENEGADO', {
          motivo:
            !usuario.activo || usuario.perfil_eliminado
              ? 'CUENTA_DESACTIVADA'
              : 'CREDENCIALES_INVALIDAS',
        });
      }
      throw new UnauthorizedException('Usuario o contraseña incorrectos');
    }

    const token = randomBytes(32).toString('hex');
    this.sessions.set(token, usuario.id);
    await this.prisma.sesion.create({
      data: {
        usuario_id: usuario.id,
        token_hash: this.hashToken(token),
      },
    });
    await this.audit(usuario.id, usuario.id, 'INICIO_SESION', 'EXITO');
    const { password: _password, ...sessionUser } = usuario;
    return { ...sessionUser, token };
  }

  async register(dto: RegisterDto) {
    void dto;
    throw new ForbiddenException(
      'La creación de cuentas está deshabilitada. Solo el administrador puede crear usuarios.',
    );
  }

  async create(actor: AuthenticatedUser, dto: CreateUserDto) {
    if (dto.rol === 'ADMIN') {
      await this.audit(actor.id, null, 'CREACION_USUARIO', 'DENEGADO', {
        rol_solicitado: dto.rol,
        motivo: 'ADMINISTRADOR_UNICO',
      });
      throw new ForbiddenException('Francisco es el único administrador del sistema');
    }
    if (actor.rol === 'JEFE' && !['OPERARIO', 'OFICINISTA', 'ENCARGADO'].includes(dto.rol)) {
      await this.audit(actor.id, null, 'CREACION_USUARIO', 'DENEGADO', {
        rol_solicitado: dto.rol,
        motivo: 'ROL_NO_AUTORIZADO_PARA_JEFE',
      });
      throw new ForbiddenException('Un jefe solo puede crear operarios, oficinistas y encargados');
    }
    if (actor.rol !== 'ADMIN' && actor.rol !== 'JEFE') {
      await this.audit(actor.id, null, 'CREACION_USUARIO', 'DENEGADO', {
        motivo: 'ROL_SIN_PERMISO',
      });
      throw new ForbiddenException('No puede crear usuarios');
    }
    this.validateCreate(dto);
    try {
      const created = await this.prisma.usuario.create({
        data: {
          nombre: dto.nombre.trim(),
          cuit: dto.cuit.trim(),
          fecha_inicio_actividad: this.normalizeDate(dto.fechaInicioActividad),
          rol: dto.rol,
          foto_perfil: dto.fotoPerfil?.trim() || null,
          password: this.hashPassword(dto.password),
          activo: dto.activo ?? true,
          creado_por_id: actor.id,
          modificado_por_id: actor.id,
        },
        select: {
          id: true,
          nombre: true,
          cuit: true,
          fecha_inicio_actividad: true,
          rol: true,
          foto_perfil: true,
          activo: true,
          perfil_eliminado: true,
        },
      });
      await this.audit(actor.id, created.id, 'CREACION_USUARIO', 'EXITO', { rol: dto.rol });
      return created;
    } catch (error: unknown) {
      if (this.isUniqueConstraintError(error)) {
        throw new ConflictException('Ya existe un usuario con ese CUIT');
      }
      throw error;
    }
  }

  async updateOwnProfile(actor: AuthenticatedUser, dto: UpdateUserDto) {
    if (
      dto.rol !== undefined ||
      dto.activo !== undefined ||
      dto.nombre !== undefined ||
      dto.cuit !== undefined ||
      dto.fechaInicioActividad !== undefined
    ) {
      await this.audit(actor.id, actor.id, 'MODIFICACION_PERFIL_PROTEGIDA', 'DENEGADO');
      throw new ForbiddenException(
        'Desde el perfil solo puede cambiar la contraseña y la foto de perfil',
      );
    }
    this.validateUpdate(dto);
    const updated = await this.prisma.usuario.update({
      where: { id: actor.id },
      data: {
        ...(dto.fotoPerfil !== undefined
          ? { foto_perfil: dto.fotoPerfil?.trim() || null }
          : {}),
        ...(dto.password !== undefined
          ? { password: this.hashPassword(dto.password) }
          : {}),
        modificado_por_id: actor.id,
      },
      select: {
        id: true,
        nombre: true,
        cuit: true,
        fecha_inicio_actividad: true,
        rol: true,
        foto_perfil: true,
        activo: true,
        perfil_eliminado: true,
      },
    });
    await this.audit(actor.id, actor.id, 'MODIFICACION_PERFIL', 'EXITO');
    return updated;
  }

  async update(actor: AuthenticatedUser, id: number, dto: UpdateUserDto) {
    const affected = await this.findOne(id);
    if (affected.perfil_eliminado) {
      await this.audit(actor.id, id, 'MODIFICACION_USUARIO', 'DENEGADO', {
        motivo: 'PERFIL_ELIMINADO',
      });
      throw new ConflictException('El perfil fue eliminado y no se puede modificar');
    }
    if (
      (dto.rol === 'ADMIN' && affected.rol !== 'ADMIN') ||
      (affected.rol === 'ADMIN' &&
        ((dto.rol !== undefined && dto.rol !== 'ADMIN') ||
          dto.activo === false ||
          (dto.nombre !== undefined && dto.nombre.trim() !== ADMIN_NAME) ||
          (dto.cuit !== undefined && dto.cuit.trim() !== ADMIN_CUIT) ||
          dto.fechaInicioActividad !== undefined))
    ) {
      await this.audit(actor.id, id, 'MODIFICACION_ADMIN_UNICO', 'DENEGADO');
      throw new ForbiddenException('Francisco debe permanecer como único administrador activo');
    }
    if (actor.id === id && dto.rol !== undefined && dto.rol !== actor.rol) {
      await this.audit(actor.id, id, 'MODIFICACION_ROL_PROPIO', 'DENEGADO', {
        rol_solicitado: dto.rol,
      });
      throw new ForbiddenException('No puede modificar su propio rol');
    }
    if (actor.rol === 'JEFE') {
      if (!['OPERARIO', 'OFICINISTA', 'ENCARGADO'].includes(affected.rol as UserRole)) {
        await this.audit(actor.id, id, 'MODIFICACION_USUARIO', 'DENEGADO', {
          motivo: 'FUERA_DE_AMBITO',
        });
        throw new ForbiddenException('No puede administrar este usuario');
      }
      if (dto.rol !== undefined && !['OPERARIO', 'OFICINISTA', 'ENCARGADO'].includes(dto.rol)) {
        await this.audit(actor.id, id, 'ASIGNACION_ROL', 'DENEGADO', {
          rol_solicitado: dto.rol,
        });
        throw new ForbiddenException('Un jefe solo puede asignar OPERARIO, OFICINISTA o ENCARGADO');
      }
    } else if (actor.rol !== 'ADMIN') {
      await this.audit(actor.id, id, 'MODIFICACION_USUARIO', 'DENEGADO');
      throw new ForbiddenException('No puede modificar usuarios');
    }
    this.validateUpdate(dto);
    try {
      const updated = await this.prisma.usuario.update({
        where: { id },
        data: {
          ...(dto.nombre !== undefined ? { nombre: dto.nombre.trim() } : {}),
          ...(dto.cuit !== undefined ? { cuit: dto.cuit.trim() } : {}),
          ...(dto.fechaInicioActividad !== undefined
            ? { fecha_inicio_actividad: this.normalizeDate(dto.fechaInicioActividad) }
            : {}),
          ...(dto.rol !== undefined ? { rol: dto.rol } : {}),
          ...(dto.fotoPerfil !== undefined
            ? { foto_perfil: dto.fotoPerfil?.trim() || null }
            : {}),
          ...(dto.password !== undefined
            ? { password: this.hashPassword(dto.password) }
            : {}),
          ...(dto.activo !== undefined ? { activo: dto.activo } : {}),
          modificado_por_id: actor.id,
        },
        select: {
          id: true,
          nombre: true,
          cuit: true,
          fecha_inicio_actividad: true,
          rol: true,
          foto_perfil: true,
          activo: true,
          perfil_eliminado: true,
        },
      });
      if (dto.activo === false) {
        await this.prisma.sesion.updateMany({
          where: { usuario_id: id, fecha_fin: null },
          data: { fecha_fin: new Date() },
        });
      }
      const { password: _password, ...auditedChanges } = dto;
      await this.audit(actor.id, id, dto.activo === false ? 'DESACTIVACION_USUARIO' : 'MODIFICACION_USUARIO', 'EXITO', {
        cambios: auditedChanges,
      });
      return updated;
    } catch (error: unknown) {
      if (this.isUniqueConstraintError(error)) {
        throw new ConflictException('Ya existe un usuario con ese CUIT');
      }
      throw error;
    }
  }

  async remove(actor: AuthenticatedUser, id: number) {
    const affected = await this.findOne(id);
    if (affected.rol === 'ADMIN') {
      await this.audit(actor.id, id, 'ELIMINACION_USUARIO', 'DENEGADO', {
        motivo: 'ADMINISTRADOR_UNICO',
      });
      throw new ForbiddenException('Francisco es el único administrador y no puede eliminarse');
    }
    if (actor.rol === 'JEFE') {
      if (!['OPERARIO', 'OFICINISTA', 'ENCARGADO'].includes(affected.rol as UserRole)) {
        await this.audit(actor.id, id, 'ELIMINACION_USUARIO', 'DENEGADO', {
          motivo: 'FUERA_DE_AMBITO',
        });
        throw new ForbiddenException('No puede eliminar este perfil');
      }
      if (affected.perfil_eliminado) {
        throw new ConflictException('El perfil ya fue eliminado');
      }
      await this.prisma.$transaction(async (transaction) => {
        await transaction.usuario.update({
          where: { id },
          data: {
            activo: false,
            perfil_eliminado: true,
            modificado_por_id: actor.id,
          },
        });
        await transaction.sesion.updateMany({
          where: { usuario_id: id, fecha_fin: null },
          data: { fecha_fin: new Date() },
        });
      });
      await this.audit(actor.id, id, 'ELIMINACION_PERFIL_USUARIO', 'EXITO', {
        historialConservado: true,
      });
      return { deleted: true, archived: true, id };
    }
    if (actor.rol !== 'ADMIN') {
      await this.audit(actor.id, id, 'ELIMINACION_USUARIO', 'DENEGADO');
      throw new ForbiddenException('Solo el administrador puede eliminar usuarios');
    }
    try {
      await this.prisma.usuario.delete({ where: { id } });
      await this.audit(actor.id, id, 'ELIMINACION_USUARIO', 'EXITO');
      return { deleted: true, id };
    } catch (error: unknown) {
      if (this.isRelationConstraintError(error)) {
        throw new ConflictException(
          'No se puede eliminar el usuario porque tiene compras, órdenes o sesiones asociadas',
        );
      }
      throw error;
    }
  }

  async revokeSession(actor: AuthenticatedUser, token?: string) {
    if (!token?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Inicie sesión para continuar');
    }
    await this.prisma.sesion.updateMany({
      where: { usuario_id: actor.id, fecha_fin: null },
      data: { fecha_fin: new Date() },
    });
    await this.audit(actor.id, actor.id, 'REVOCACION_SESION', 'EXITO');
    return { revoked: true };
  }

  async revokeUserSessions(actor: AuthenticatedUser, id: number) {
    if (actor.rol !== 'ADMIN') {
      await this.audit(actor.id, id, 'REVOCACION_SESION_USUARIO', 'DENEGADO');
      throw new ForbiddenException('Solo el administrador puede revocar sesiones de otros usuarios');
    }
    await this.prisma.sesion.updateMany({
      where: { usuario_id: id, fecha_fin: null },
      data: { fecha_fin: new Date() },
    });
    await this.audit(actor.id, id, 'REVOCACION_SESION_USUARIO', 'EXITO');
    return { revoked: true, id };
  }

  async findAudit(actor: AuthenticatedUser) {
    if (actor.rol !== 'ADMIN') {
      await this.audit(actor.id, null, 'CONSULTA_AUDITORIA', 'DENEGADO');
      throw new ForbiddenException('Solo el administrador puede consultar auditoría');
    }
    return this.prisma.auditoria.findMany({
      orderBy: { fecha: 'desc' },
      take: 1000,
      include: {
        actor: { select: { id: true, nombre: true, rol: true } },
        afectado: { select: { id: true, nombre: true, rol: true } },
      },
    });
  }

  private isUniqueConstraintError(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002'
    );
  }

  private isRelationConstraintError(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error.code === 'P2003' || error.code === 'P2014')
    );
  }
}
