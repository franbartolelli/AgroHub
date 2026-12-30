import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { UsersService } from '../users/users.service.js';

export interface CreateJobDto {
  cliente: string;
  has: number;
  tipoCultivo: string;
  categoriaAplicacion: string;
  ubicacion?: string;
  productos: string;
  riesgoAledano: string;
  tipoTrabajo: string;
}

export interface UpdateJobDto extends Partial<CreateJobDto> {}

export interface UpdateJobStatusDto {
  estado: 'PENDIENTE' | 'REALIZADO';
}

const CULTIVOS = ['Soja', 'Trigo', 'Maiz', 'Sorgo', 'Girasol'];
const CATEGORIAS = [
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
const TIPOS_TRABAJO = [
  'Siembra aérea',
  'Siembra terrestre',
  'Pulverización aérea',
  'Pulverización terrestre',
  'Subsolado',
];
const RIESGOS_ALEDANOS = ['No especificado', 'Norte', 'Sur', 'Este', 'Oeste'];

@Injectable()
export class JobsService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
  ) {}

  async onModuleInit() {
    await this.ensureReferenceData();
  }

  private async ensureReferenceData() {
    await this.prisma.cliente.upsert({
      where: { cuit: '00-00000000-0' },
      update: {},
      create: { nombre: 'Cliente de trabajo', cuit: '00-00000000-0' },
    });
    const equipoSinAsignar = await this.prisma.equipo.findFirst({
      where: { nombre: 'Sin asignar' },
    });
    if (!equipoSinAsignar) {
      await this.prisma.equipo.create({ data: { nombre: 'Sin asignar' } });
    }
    for (const nombre of ['Pendiente', 'Realizado', 'Borrador', 'Aceptada']) {
      await this.prisma.estado_orden.upsert({
        where: { nombre },
        update: {},
        create: { nombre },
      });
    }
    for (const nombre of CULTIVOS) {
      await this.prisma.cultivo.upsert({
        where: { nombre },
        update: {},
        create: { nombre },
      });
    }
    for (const nombre of CATEGORIAS) {
      await this.prisma.tipo_aplicacion.upsert({
        where: { nombre },
        update: {},
        create: { nombre },
      });
    }
  }

  private validateJob(dto: Partial<CreateJobDto>, isCreate = false) {
    if (isCreate) {
      if (!dto.cliente?.trim()) throw new BadRequestException('El cliente es obligatorio');
      if (!dto.has || dto.has <= 0) throw new BadRequestException('Las hectáreas deben ser mayores a cero');
      if (!dto.tipoCultivo?.trim()) throw new BadRequestException('El tipo de cultivo es obligatorio');
      if (!dto.productos?.trim()) throw new BadRequestException('Seleccione una opción de productos');
      if (!dto.riesgoAledano?.trim()) throw new BadRequestException('Seleccione el riesgo aledaño');
      if (!dto.tipoTrabajo?.trim()) throw new BadRequestException('Seleccione el tipo de trabajo');
    }
    if (
      dto.ubicacion !== undefined &&
      (typeof dto.ubicacion !== 'string' || dto.ubicacion.length > 500)
    ) {
      throw new BadRequestException('La ubicación no puede superar los 500 caracteres');
    }
    if (
      (isCreate || dto.categoriaAplicacion !== undefined) &&
      !dto.categoriaAplicacion?.trim()
    ) {
      throw new BadRequestException('Seleccione una categoría');
    }
    if (dto.tipoCultivo && !CULTIVOS.includes(dto.tipoCultivo)) {
      throw new BadRequestException('Tipo de cultivo inválido');
    }
    if (dto.categoriaAplicacion && !CATEGORIAS.includes(dto.categoriaAplicacion)) {
      throw new BadRequestException('Categoría inválida');
    }
    if (dto.tipoTrabajo && !TIPOS_TRABAJO.includes(dto.tipoTrabajo)) {
      throw new BadRequestException('Tipo de trabajo inválido');
    }
    if (dto.riesgoAledano && !RIESGOS_ALEDANOS.includes(dto.riesgoAledano)) {
      throw new BadRequestException('Riesgo aledaño inválido');
    }
  }

  async findAll(token?: string) {
    const user = await this.usersService.requireRoles(token, [
      'JEFE',
      'OFICINISTA',
      'ENCARGADO',
      'OPERARIO',
    ]);
    const where: any = {};
    if (user.rol === 'ENCARGADO' || user.rol === 'OPERARIO') {
      where.tipo_trabajo = { not: 'Pulverización aérea' };
    }
    return this.prisma.orden.findMany({
      where,
      include: {
        cliente: { select: { id: true, nombre: true } },
        cultivo: true,
        tipo_aplicacion: true,
        estado_orden: true,
        usuario_orden_creada_por_idTousuario: { select: { id: true, nombre: true } },
        usuario_orden_aceptada_por_idTousuario: { select: { id: true, nombre: true } },
      },
      orderBy: [{ tipo_trabajo: 'asc' }, { id: 'desc' }],
    });
  }

  async create(token: string | undefined, dto: CreateJobDto) {
    const user = await this.usersService.requireRoles(token, ['JEFE', 'OFICINISTA']);
    this.validateJob(dto, true);
    await this.ensureReferenceData();
    const [cliente, cultivo, categoria, estado, equipo] = await Promise.all([
      this.prisma.cliente.findUnique({ where: { cuit: '00-00000000-0' } }),
      this.prisma.cultivo.findUnique({ where: { nombre: dto.tipoCultivo } }),
      this.prisma.tipo_aplicacion.findUnique({ where: { nombre: dto.categoriaAplicacion } }),
      this.prisma.estado_orden.findUnique({ where: { nombre: 'Pendiente' } }),
      this.prisma.equipo.findFirst({ where: { nombre: 'Sin asignar' } }),
    ]);
    if (!cliente || !cultivo || !categoria || !estado) {
      throw new BadRequestException('No se pudieron preparar los datos del trabajo');
    }
    return this.prisma.orden.create({
      data: {
        creada_por_id: user.id,
        cliente_id: cliente.id,
        cliente_nombre: dto.cliente.trim(),
        tipo_aplicacion_id: categoria.id,
        cultivo_id: cultivo.id,
        estado_orden_id: estado.id,
        equipo_id: equipo?.id ?? (await this.prisma.equipo.create({ data: { nombre: 'Sin asignar' } })).id,
        hectareas: dto.has,
        fecha_aplicacion: new Date(),
        tipo_cultivo: dto.tipoCultivo,
        categoria_aplicacion: dto.categoriaAplicacion,
        ubicacion: dto.ubicacion?.trim() || null,
        productos: dto.productos,
        riesgo_aledano: dto.riesgoAledano,
        tipo_trabajo: dto.tipoTrabajo,
      },
      include: {
        cultivo: true,
        tipo_aplicacion: true,
        estado_orden: true,
      },
    });
  }

  async update(token: string | undefined, id: number, dto: UpdateJobDto) {
    await this.usersService.requireRoles(token, ['JEFE', 'OFICINISTA']);
    this.validateJob(dto);
    const job = await this.prisma.orden.findUnique({ where: { id } });
    if (!job) throw new NotFoundException(`Trabajo ${id} no encontrado`);
    await this.ensureReferenceData();
    const cultivo = dto.tipoCultivo
      ? await this.prisma.cultivo.findUnique({ where: { nombre: dto.tipoCultivo } })
      : null;
    const categoria = dto.categoriaAplicacion
      ? await this.prisma.tipo_aplicacion.findUnique({ where: { nombre: dto.categoriaAplicacion } })
      : null;
    if (dto.tipoCultivo && !cultivo) throw new BadRequestException('Cultivo inválido');
    if (dto.categoriaAplicacion && !categoria) throw new BadRequestException('Categoría inválida');
    return this.prisma.orden.update({
      where: { id },
      data: {
        ...(dto.cliente !== undefined ? { cliente_nombre: dto.cliente.trim() } : {}),
        ...(dto.has !== undefined ? { hectareas: dto.has } : {}),
        ...(cultivo ? { cultivo_id: cultivo.id } : {}),
        ...(categoria ? { tipo_aplicacion_id: categoria.id } : {}),
        ...(dto.tipoCultivo !== undefined ? { tipo_cultivo: dto.tipoCultivo } : {}),
        ...(dto.categoriaAplicacion !== undefined ? { categoria_aplicacion: dto.categoriaAplicacion } : {}),
        ...(dto.ubicacion !== undefined ? { ubicacion: dto.ubicacion.trim() || null } : {}),
        ...(dto.productos !== undefined ? { productos: dto.productos } : {}),
        ...(dto.riesgoAledano !== undefined ? { riesgo_aledano: dto.riesgoAledano } : {}),
        ...(dto.tipoTrabajo !== undefined ? { tipo_trabajo: dto.tipoTrabajo } : {}),
      },
      include: { cultivo: true, tipo_aplicacion: true, estado_orden: true },
    });
  }

  async updateStatus(token: string | undefined, id: number, dto: UpdateJobStatusDto) {
    const user = await this.usersService.requireRoles(token, [
      'JEFE',
      'OFICINISTA',
      'ENCARGADO',
      'OPERARIO',
    ]);
    if (!['PENDIENTE', 'REALIZADO'].includes(dto.estado)) {
      throw new BadRequestException('Estado inválido');
    }
    const job = await this.prisma.orden.findUnique({
      where: { id },
      include: { cliente: true, cultivo: true, tipo_aplicacion: true },
    });
    if (!job) throw new NotFoundException(`Trabajo ${id} no encontrado`);
    if (
      (user.rol === 'ENCARGADO' || user.rol === 'OPERARIO') &&
      job.tipo_trabajo === 'Pulverización aérea'
    ) {
      throw new ForbiddenException('Las pulverizaciones aéreas no están disponibles para este rol');
    }
    const estado = await this.prisma.estado_orden.findUnique({
      where: { nombre: dto.estado === 'REALIZADO' ? 'Realizado' : 'Pendiente' },
    });
    if (!estado) throw new BadRequestException('El estado no está configurado');
    const updatedJob = await this.prisma.$transaction(async (transaction) => {
      const updated = await transaction.orden.update({
        where: { id },
        data: {
          estado_orden_id: estado.id,
          ...(dto.estado === 'REALIZADO'
            ? { aceptada_por_id: user.id }
            : { aceptada_por_id: null }),
        },
        include: { cultivo: true, tipo_aplicacion: true, estado_orden: true },
      });

      if (dto.estado === 'REALIZADO' && user.rol !== 'OFICINISTA') {
        await transaction.orden_trabajo.upsert({
          where: { trabajo_id: job.id },
          update: {},
          create: {
            trabajo_id: job.id,
            creada_por_id: user.id,
            operador_id: user.id,
            cliente: job.cliente_nombre ?? job.cliente.nombre,
            tipo_aplicacion: job.categoria_aplicacion ?? job.tipo_aplicacion.nombre,
            cultivo: job.tipo_cultivo ?? job.cultivo.nombre,
            hectareas: job.hectareas,
            estado: 'REVISION',
          },
        });
      }

      return updated;
    });
    if (dto.estado === 'REALIZADO' && user.rol !== 'OFICINISTA') {
      await this.usersService.audit(user.id, null, 'ORDEN_TRABAJO_GENERADA_AUTOMATICAMENTE', 'EXITO', {
        trabajoId: job.id,
      });
    }
    return updatedJob;
  }

  async remove(token: string | undefined, id: number) {
    await this.usersService.requireRoles(token, ['JEFE', 'OFICINISTA']);
    const job = await this.prisma.orden.findUnique({ where: { id } });
    if (!job) throw new NotFoundException(`Trabajo ${id} no encontrado`);
    await this.prisma.orden.delete({ where: { id } });
    return { deleted: true, id };
  }
}
