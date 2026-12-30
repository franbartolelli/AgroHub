import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { UsersService } from '../users/users.service.js';

type SeedFertilization = 'SIN_FERTILIZACION' | 'SIMPLE' | 'DOBLE';

export interface CreateJobDto {
  cliente: string;
  has: number;
  tipoCultivo: string;
  categoriaAplicacion?: string | null;
  ubicacion?: string;
  productos: string;
  riesgoAledano: string;
  tipoTrabajo: string;
  variedadSemilla?: string | null;
  fertilizacionSemilla?: SeedFertilization | null;
  kgFertilizanteHa?: number | null;
}

export interface UpdateJobDto extends Partial<CreateJobDto> {}

export interface UpdateJobStatusDto {
  estado: 'PENDIENTE' | 'REALIZADO';
}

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
const SIEMBRAS_SIN_APLICACION = ['Siembra terrestre', 'Siembra aérea'];
const FERTILIZACIONES_SEMILLA: SeedFertilization[] = ['SIN_FERTILIZACION', 'SIMPLE', 'DOBLE'];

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
      if (
        typeof dto.has !== 'number' ||
        !Number.isFinite(dto.has) ||
        dto.has <= 0
      ) {
        throw new BadRequestException('Las hectáreas deben ser mayores a cero');
      }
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
      isCreate &&
      !SIEMBRAS_SIN_APLICACION.includes(dto.tipoTrabajo ?? '') &&
      !dto.categoriaAplicacion?.trim()
    ) {
      throw new BadRequestException('Seleccione una categoría');
    }
    if (
      dto.tipoCultivo !== undefined &&
      (typeof dto.tipoCultivo !== 'string' || !dto.tipoCultivo.trim() || dto.tipoCultivo.length > 100)
    ) {
      throw new BadRequestException('Tipo de cultivo inválido');
    }
    if (dto.categoriaAplicacion?.trim() && !CATEGORIAS.includes(dto.categoriaAplicacion.trim())) {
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
      where.tipo_trabajo = { notIn: ['Pulverización aérea', 'Siembra aérea'] };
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

  private validateSeedDetails(dto: Partial<CreateJobDto>, tipoTrabajo: string) {
    const isSowing = SIEMBRAS_SIN_APLICACION.includes(tipoTrabajo);
    if (
      dto.variedadSemilla !== undefined &&
      dto.variedadSemilla !== null &&
      (typeof dto.variedadSemilla !== 'string' || dto.variedadSemilla.length > 150)
    ) {
      throw new BadRequestException('La variedad de semilla no puede superar 150 caracteres');
    }
    if (
      dto.fertilizacionSemilla !== undefined &&
      dto.fertilizacionSemilla !== null &&
      !FERTILIZACIONES_SEMILLA.includes(dto.fertilizacionSemilla)
    ) {
      throw new BadRequestException('Seleccione un tipo de fertilización válido');
    }
    if (
      dto.kgFertilizanteHa !== undefined &&
      dto.kgFertilizanteHa !== null &&
      (typeof dto.kgFertilizanteHa !== 'number' ||
        !Number.isFinite(dto.kgFertilizanteHa) ||
        dto.kgFertilizanteHa <= 0 ||
        dto.kgFertilizanteHa > 999999)
    ) {
      throw new BadRequestException('Los kg de fertilizante por hectárea deben ser mayores a cero');
    }
    if (!isSowing && (dto.variedadSemilla || dto.fertilizacionSemilla || dto.kgFertilizanteHa != null)) {
      throw new BadRequestException('Los datos de semilla y fertilización solo corresponden a trabajos de siembra');
    }
    if (
      isSowing &&
      dto.kgFertilizanteHa != null &&
      dto.fertilizacionSemilla !== 'SIMPLE' &&
      dto.fertilizacionSemilla !== 'DOBLE'
    ) {
      throw new BadRequestException('Indique fertilización simple o doble para cargar kg por hectárea');
    }
  }

  async create(token: string | undefined, dto: CreateJobDto) {
    const user = await this.usersService.requireRoles(token, ['JEFE', 'OFICINISTA']);
    this.validateJob(dto, true);
    this.validateSeedDetails(dto, dto.tipoTrabajo);
    await this.ensureReferenceData();
    const [cliente, cultivo, categoria, estado, equipo] = await Promise.all([
      this.prisma.cliente.findUnique({ where: { cuit: '00-00000000-0' } }),
      this.prisma.cultivo.findUnique({ where: { nombre: dto.tipoCultivo } }),
      dto.categoriaAplicacion?.trim()
        ? this.prisma.tipo_aplicacion.findUnique({ where: { nombre: dto.categoriaAplicacion.trim() } })
        : Promise.resolve(null),
      this.prisma.estado_orden.findUnique({ where: { nombre: 'Pendiente' } }),
      this.prisma.equipo.findFirst({ where: { nombre: 'Sin asignar' } }),
    ]);
    if (!cultivo) throw new BadRequestException('Tipo de cultivo inválido');
    if (!cliente || !estado || (dto.categoriaAplicacion?.trim() && !categoria)) {
      throw new BadRequestException('No se pudieron preparar los datos del trabajo');
    }
    const isSowing = SIEMBRAS_SIN_APLICACION.includes(dto.tipoTrabajo);
    const fertilizacionSemilla = isSowing
      ? dto.fertilizacionSemilla ?? 'SIN_FERTILIZACION'
      : null;
    return this.prisma.orden.create({
      data: {
        creada_por_id: user.id,
        cliente_id: cliente.id,
        cliente_nombre: dto.cliente.trim(),
        tipo_aplicacion_id: categoria?.id ?? null,
        cultivo_id: cultivo.id,
        estado_orden_id: estado.id,
        equipo_id: equipo?.id ?? (await this.prisma.equipo.create({ data: { nombre: 'Sin asignar' } })).id,
        hectareas: dto.has,
        fecha_aplicacion: new Date(),
        tipo_cultivo: dto.tipoCultivo,
        categoria_aplicacion: dto.categoriaAplicacion?.trim() || null,
        variedad_semilla: isSowing ? dto.variedadSemilla?.trim() || null : null,
        fertilizacion_semilla: fertilizacionSemilla,
        kg_fertilizante_ha:
          isSowing && fertilizacionSemilla !== 'SIN_FERTILIZACION'
            ? dto.kgFertilizanteHa ?? null
            : null,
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
    const tipoTrabajo = dto.tipoTrabajo ?? job.tipo_trabajo ?? '';
    this.validateSeedDetails(dto, tipoTrabajo);
    await this.ensureReferenceData();
    const cultivo = dto.tipoCultivo !== undefined
      ? await this.prisma.cultivo.findUnique({ where: { nombre: dto.tipoCultivo } })
      : null;
    const nombreCategoria = dto.categoriaAplicacion?.trim();
    const categoria = nombreCategoria
      ? await this.prisma.tipo_aplicacion.findUnique({ where: { nombre: nombreCategoria } })
      : null;
    if (dto.tipoCultivo !== undefined && !cultivo) throw new BadRequestException('Cultivo inválido');
    if (dto.categoriaAplicacion && !categoria) throw new BadRequestException('Categoría inválida');
    const isSowing = SIEMBRAS_SIN_APLICACION.includes(tipoTrabajo);
    const fertilizacionSemilla = dto.fertilizacionSemilla !== undefined
      ? (isSowing ? dto.fertilizacionSemilla ?? 'SIN_FERTILIZACION' : null)
      : (isSowing ? job.fertilizacion_semilla : null);
    return this.prisma.orden.update({
      where: { id },
      data: {
        ...(dto.cliente !== undefined ? { cliente_nombre: dto.cliente.trim() } : {}),
        ...(dto.has !== undefined ? { hectareas: dto.has } : {}),
        ...(cultivo ? { cultivo_id: cultivo.id } : {}),
        ...(dto.categoriaAplicacion !== undefined
          ? { tipo_aplicacion_id: categoria?.id ?? null }
          : {}),
        ...(dto.tipoCultivo !== undefined ? { tipo_cultivo: dto.tipoCultivo } : {}),
        ...(dto.categoriaAplicacion !== undefined
          ? { categoria_aplicacion: nombreCategoria || null }
          : {}),
        variedad_semilla: isSowing
          ? (dto.variedadSemilla !== undefined
              ? dto.variedadSemilla?.trim() || null
              : job.variedad_semilla)
          : null,
        fertilizacion_semilla: fertilizacionSemilla,
        kg_fertilizante_ha:
          isSowing && fertilizacionSemilla !== 'SIN_FERTILIZACION'
            ? (dto.kgFertilizanteHa !== undefined
                ? dto.kgFertilizanteHa
                : job.kg_fertilizante_ha)
            : null,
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
      ['Pulverización aérea', 'Siembra aérea'].includes(job.tipo_trabajo ?? '')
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
            tipo_aplicacion: job.categoria_aplicacion ?? job.tipo_aplicacion?.nombre ?? 'Sin especificar',
            tipo_trabajo: job.tipo_trabajo,
            cultivo: job.tipo_cultivo ?? job.cultivo.nombre,
            hectareas: job.hectareas,
            ubicacion: job.ubicacion,
            variedad_semilla: job.variedad_semilla,
            fertilizacion_semilla: job.fertilizacion_semilla,
            kg_fertilizante_ha: job.kg_fertilizante_ha,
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
