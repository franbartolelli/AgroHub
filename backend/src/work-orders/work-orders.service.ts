import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { UsersService } from '../users/users.service.js';
import type { AuthenticatedUser } from '../users/users.service.js';

export interface CreateWorkOrderDto {
  cliente: string;
  operadorId: number;
  tipoAplicacion: string;
  cultivo: string;
  hectareas: number;
  ubicacion?: string;
  observaciones?: string;
  equipoId?: null;
}

export interface ReviewWorkOrderDto {
  cliente?: string;
  tipoAplicacion?: string;
  cultivo?: string;
  hectareas?: number;
  ubicacion?: string | null;
  observaciones?: string | null;
  precioPorHectarea?: number | null;
  equipoId?: null;
  estado?: 'ACEPTADA' | 'RECHAZADA';
}

export interface WorkOrderHistoryFilters {
  desde?: string;
  hasta?: string;
  cliente?: string;
  operario?: string;
  campaniaId?: string;
}

const TIPOS_APLICACION = [
  'Pre-emergente',
  'Post-emergente',
  'Barbecho largo',
  'Barbecho corto',
  'Herbicida',
  'Graminicida',
  'Insecticida',
  'Fungicida',
  'Fertilizante',
  'Fin de ciclo',
];

@Injectable()
export class WorkOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
  ) {}

  async findPending(token: string | undefined) {
    await this.usersService.requireRoles(token, ['JEFE', 'OFICINISTA']);
    const orders = await this.prisma.orden_trabajo.findMany({
      where: { estado: 'REVISION' },
      include: {
        usuario_operador: { select: { id: true, nombre: true } },
        equipo: { select: { nombre: true } },
      },
      orderBy: [{ creada_en: 'asc' }, { id: 'asc' }],
    });
    return orders.map((order) => this.toPublicOrder(order));
  }

  async findHistory(token: string | undefined, filters: WorkOrderHistoryFilters) {
    await this.usersService.requireRoles(token, ['JEFE', 'OFICINISTA']);
    const from = this.parseDateFilter(filters.desde, 'desde');
    const to = this.parseDateFilter(filters.hasta, 'hasta');
    if (from && to && from > to) {
      throw new BadRequestException('La fecha inicial no puede ser posterior a la fecha final');
    }

    const normalizedClient = this.normalizeFilter(filters.cliente, 'cliente');
    const normalizedOperator = this.normalizeFilter(filters.operario, 'operario');
    let campaignFilter = {};
    if (filters.campaniaId !== undefined && filters.campaniaId !== '') {
      const campaignId = Number(filters.campaniaId);
      if (!Number.isSafeInteger(campaignId) || campaignId < 1) {
        throw new BadRequestException('La campaña seleccionada no es válida');
      }
      const campaign = await this.prisma.campania.findUnique({
        where: { id: campaignId },
        select: { anio_inicio: true },
      });
      if (!campaign) throw new NotFoundException('La campaña seleccionada no existe');
      const start = new Date(Date.UTC(campaign.anio_inicio, 4, 1));
      const end = new Date(Date.UTC(campaign.anio_inicio + 1, 4, 1));
      campaignFilter = {
        OR: [
          {
            trabajo_id: null,
            creada_en: { gte: start, lt: end },
          },
          {
            trabajo: {
              is: {
                fecha_aplicacion: { gte: start, lt: end },
              },
            },
          },
        ],
      };
    }
    const orders = await this.prisma.orden_trabajo.findMany({
      where: {
        ...campaignFilter,
        ...(from || to
          ? {
              creada_en: {
                ...(from ? { gte: from } : {}),
                ...(to ? { lt: new Date(to.getTime() + 24 * 60 * 60 * 1000) } : {}),
              },
            }
          : {}),
        ...(normalizedClient
          ? { cliente: { contains: normalizedClient, mode: 'insensitive' } }
          : {}),
        ...(normalizedOperator
          ? {
              usuario_operador: {
                nombre: { contains: normalizedOperator, mode: 'insensitive' },
              },
            }
          : {}),
      },
      include: {
        usuario_operador: { select: { id: true, nombre: true } },
        equipo: { select: { nombre: true } },
      },
      orderBy: [{ creada_en: 'desc' }, { id: 'desc' }],
    });
    return orders.map((order) => ({
      ...this.toPublicOrder(order),
      fecha: order.creada_en.toISOString(),
    }));
  }

  async findOperators(token: string | undefined) {
    const user = await this.usersService.requireRoles(token, [
      'JEFE',
      'OFICINISTA',
      'ENCARGADO',
      'OPERARIO',
    ]);
    return this.prisma.usuario.findMany({
      where: this.operatorScope(user),
      orderBy: { nombre: 'asc' },
      select: { id: true, nombre: true, rol: true },
    });
  }

  async create(token: string | undefined, dto: CreateWorkOrderDto) {
    const user = await this.usersService.requireRoles(token, [
      'JEFE',
      'OFICINISTA',
      'ENCARGADO',
      'OPERARIO',
    ]);
    await this.rejectUnexpectedFields(dto, [
      'cliente',
      'operadorId',
      'tipoAplicacion',
      'cultivo',
      'hectareas',
      'ubicacion',
      'observaciones',
      'equipoId',
    ], user.id);
    this.validateCreate(dto);
    await this.validateCrop(dto.cultivo);
    if (dto.equipoId !== undefined && dto.equipoId !== null) {
      throw new BadRequestException('No hay equipos disponibles para seleccionar');
    }
    const operator = await this.prisma.usuario.findFirst({
      where: {
        AND: [{ id: dto.operadorId }, this.operatorScope(user)],
      },
      select: { id: true },
    });
    if (!operator) {
      await this.usersService.audit(
        user.id,
        null,
        'ASIGNACION_OPERADOR_NO_AUTORIZADA',
        'DENEGADO',
        { operadorId: dto.operadorId },
      );
      throw new ForbiddenException('No puede asignar este operador a la orden');
    }

    const order = await this.prisma.orden_trabajo.create({
      data: {
        creada_por_id: user.id,
        operador_id: operator.id,
        cliente: dto.cliente.trim(),
        tipo_aplicacion: dto.tipoAplicacion,
        cultivo: dto.cultivo,
        hectareas: dto.hectareas,
        ubicacion: this.optionalText(dto.ubicacion),
        observaciones: this.optionalText(dto.observaciones),
        estado: 'REVISION',
      },
      select: { id: true, estado: true },
    });
    await this.usersService.audit(user.id, null, 'ORDEN_TRABAJO_CREADA', 'EXITO', {
      ordenTrabajoId: order.id,
    });
    return { id: order.id, estado: order.estado };
  }

  async review(token: string | undefined, id: number, dto: ReviewWorkOrderDto) {
    const user = await this.usersService.requireRoles(token, ['JEFE', 'OFICINISTA']);
    const order = await this.prisma.orden_trabajo.findUnique({ where: { id } });
    if (!order) throw new NotFoundException(`Orden de trabajo ${id} no encontrada`);
    if (order.estado !== 'REVISION') {
      throw new ConflictException('La orden ya fue revisada');
    }
    await this.rejectUnexpectedFields(dto, [
      'cliente',
      'tipoAplicacion',
      'cultivo',
      'hectareas',
      'ubicacion',
      'observaciones',
      'precioPorHectarea',
      'equipoId',
      'estado',
    ], user.id);
    await this.validateReview(dto);

    const updated = await this.prisma.orden_trabajo.update({
      where: { id },
      data: {
        ...(dto.cliente !== undefined ? { cliente: dto.cliente.trim() } : {}),
        ...(dto.tipoAplicacion !== undefined ? { tipo_aplicacion: dto.tipoAplicacion } : {}),
        ...(dto.cultivo !== undefined ? { cultivo: dto.cultivo } : {}),
        ...(dto.hectareas !== undefined ? { hectareas: dto.hectareas } : {}),
        ...(dto.ubicacion !== undefined ? { ubicacion: this.optionalText(dto.ubicacion) } : {}),
        ...(dto.observaciones !== undefined
          ? { observaciones: this.optionalText(dto.observaciones) }
          : {}),
        ...(dto.precioPorHectarea !== undefined
          ? { precio_por_hectarea: dto.precioPorHectarea }
          : {}),
        ...(dto.equipoId !== undefined ? { equipo_id: null } : {}),
        ...(dto.estado !== undefined
          ? { estado: dto.estado, revisada_por_id: user.id }
          : {}),
      },
      include: {
        usuario_operador: { select: { id: true, nombre: true } },
        equipo: { select: { nombre: true } },
      },
    });
    await this.usersService.audit(user.id, null, 'ORDEN_TRABAJO_REVISADA', 'EXITO', {
      ordenTrabajoId: id,
      estado: updated.estado,
    });
    return this.toPublicOrder(updated);
  }

  private validateCreate(dto: CreateWorkOrderDto) {
    if (!dto || typeof dto !== 'object') {
      throw new BadRequestException('Los datos de la orden son obligatorios');
    }
    this.validateText(dto.cliente, 'El cliente', 200, true);
    if (!Number.isInteger(dto.operadorId) || dto.operadorId <= 0) {
      throw new BadRequestException('Seleccione un operador válido');
    }
    this.validateApplication(dto.tipoAplicacion);
    this.validateHectares(dto.hectareas);
    this.validateText(dto.ubicacion, 'La ubicación', 500);
    this.validateText(dto.observaciones, 'Las observaciones', 2000);
  }

  private parseDateFilter(value: string | undefined, field: string): Date | undefined {
    if (value === undefined || value === '') return undefined;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new BadRequestException(`El filtro ${field} debe tener formato AAAA-MM-DD`);
    }
    const date = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
      throw new BadRequestException(`El filtro ${field} no es una fecha válida`);
    }
    return date;
  }

  private normalizeFilter(value: string | undefined, field: string): string | undefined {
    if (value === undefined || value.trim() === '') return undefined;
    if (value.length > 200) {
      throw new BadRequestException(`El filtro ${field} no puede superar 200 caracteres`);
    }
    return value.trim();
  }

  private operatorScope(user: AuthenticatedUser) {
    if (user.rol === 'JEFE') {
      return {
        activo: true,
        rol: { in: ['OPERARIO', 'ENCARGADO'] },
        creado_por_id: user.id,
      };
    }
    if (user.rol === 'OFICINISTA') {
      return { activo: true, rol: { in: ['OPERARIO', 'ENCARGADO'] } };
    }
    return { id: user.id, activo: true };
  }

  private async rejectUnexpectedFields(
    dto: object,
    allowedFields: string[],
    actorId: number,
  ) {
    if (!dto || typeof dto !== 'object') {
      throw new BadRequestException('Los datos de la orden son obligatorios');
    }
    const unexpectedFields = Object.keys(dto).filter((field) => !allowedFields.includes(field));
    if (!unexpectedFields.length) return;
    await this.usersService.audit(
      actorId,
      null,
      'INTENTO_ESCALADA_PRIVILEGIOS_ORDEN_TRABAJO',
      'DENEGADO',
      { campos: unexpectedFields },
    );
    throw new BadRequestException('La solicitud contiene campos no permitidos');
  }

  private async validateReview(dto: ReviewWorkOrderDto) {
    if (!dto || typeof dto !== 'object') {
      throw new BadRequestException('Los datos de revisión son obligatorios');
    }
    if (dto.cliente !== undefined) this.validateText(dto.cliente, 'El cliente', 200, true);
    if (dto.tipoAplicacion !== undefined) this.validateApplication(dto.tipoAplicacion);
    if (dto.cultivo !== undefined) await this.validateCrop(dto.cultivo);
    if (dto.hectareas !== undefined) this.validateHectares(dto.hectareas);
    if (dto.ubicacion !== undefined) this.validateText(dto.ubicacion, 'La ubicación', 500);
    if (dto.observaciones !== undefined) {
      this.validateText(dto.observaciones, 'Las observaciones', 2000);
    }
    if (dto.precioPorHectarea !== undefined && dto.precioPorHectarea !== null) {
      if (!Number.isFinite(dto.precioPorHectarea) || dto.precioPorHectarea < 0) {
        throw new BadRequestException('El precio por hectárea debe ser un número no negativo');
      }
    }
    if (dto.equipoId !== undefined && dto.equipoId !== null) {
      throw new BadRequestException('No hay equipos disponibles para seleccionar');
    }
    if (dto.estado !== undefined && !['ACEPTADA', 'RECHAZADA'].includes(dto.estado)) {
      throw new BadRequestException('Estado de revisión inválido');
    }
  }

  private validateText(value: unknown, label: string, maxLength: number, required = false) {
    if (value === undefined || value === null || value === '') {
      if (required) throw new BadRequestException(`${label} es obligatorio`);
      return;
    }
    if (typeof value !== 'string' || value.length > maxLength || (required && !value.trim())) {
      throw new BadRequestException(`${label} no es válido`);
    }
  }

  private validateApplication(value: string) {
    if (!TIPOS_APLICACION.includes(value)) {
      throw new BadRequestException('Tipo de aplicación inválido');
    }
  }

  private async validateCrop(value: string) {
    if (
      typeof value !== 'string' ||
      !value.trim() ||
      !(await this.prisma.cultivo.findUnique({ where: { nombre: value }, select: { id: true } }))
    ) {
      throw new BadRequestException('Tipo de cultivo inválido');
    }
  }

  private validateHectares(value: number) {
    if (!Number.isFinite(value) || value <= 0 || value > 99999999) {
      throw new BadRequestException('Las hectáreas deben ser mayores a cero');
    }
  }

  private optionalText(value: string | null | undefined) {
    return value?.trim() || null;
  }

  private toPublicOrder(order: {
    id: number;
    cliente: string;
    tipo_aplicacion: string;
    cultivo: string;
    hectareas: unknown;
    ubicacion: string | null;
    observaciones: string | null;
    precio_por_hectarea: unknown;
    estado: string;
    usuario_operador: { id: number; nombre: string };
    equipo: { nombre: string } | null;
  }) {
    return {
      id: order.id,
      cliente: order.cliente,
      operador: order.usuario_operador.nombre,
      tipo_aplicacion: order.tipo_aplicacion,
      cultivo: order.cultivo,
      hectareas: order.hectareas,
      ubicacion: order.ubicacion,
      observaciones: order.observaciones,
      precio_por_hectarea: order.precio_por_hectarea,
      equipo: order.equipo?.nombre ?? null,
      estado: order.estado,
    };
  }
}
