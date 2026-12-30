import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { UsersService } from '../users/users.service.js';

export interface AssociateClientDto {
  nombre: string;
  cuit: string;
  direccion: string;
  localidad: string;
  telefono: string;
}

export interface ClientDto {
  nombre: string;
  cuit: string;
  posicionFiscal?: string | null;
  localidad?: string | null;
  direccion?: string | null;
  telefono?: string | null;
  email?: string | null;
  grupoEconomico?: boolean;
  asociados?: AssociateClientDto[];
}

type NormalizedClient = {
  nombre: string;
  cuit: string;
  posicion_fiscal: string | null;
  localidad: string | null;
  direccion: string | null;
  telefono: string | null;
  email: string | null;
  grupo_economico: boolean;
  asociados: AssociateClientDto[];
};

const CLIENT_FIELDS = [
  'nombre',
  'cuit',
  'posicionFiscal',
  'localidad',
  'direccion',
  'telefono',
  'email',
  'grupoEconomico',
  'asociados',
];
const ASSOCIATE_FIELDS = ['nombre', 'cuit', 'direccion', 'localidad', 'telefono'];

@Injectable()
export class ClientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
  ) {}

  async findAll(token: string | undefined, name?: string) {
    await this.usersService.requireRoles(token, ['JEFE', 'OFICINISTA']);
    const filter = this.normalizeSearch(name);
    return this.prisma.cliente.findMany({
      where: filter ? { nombre: { contains: filter, mode: 'insensitive' } } : {},
      select: {
        id: true,
        nombre: true,
        cuit: true,
        localidad: true,
        telefono: true,
        grupo_economico: true,
      },
      orderBy: [{ nombre: 'asc' }, { id: 'asc' }],
    });
  }

  async findOptions(token: string | undefined) {
    await this.usersService.requireRoles(token, [
      'JEFE',
      'OFICINISTA',
      'ENCARGADO',
      'OPERARIO',
    ]);
    return this.prisma.cliente.findMany({
      where: { cuit: { not: '00-00000000-0' } },
      select: { id: true, nombre: true },
      orderBy: [{ nombre: 'asc' }, { id: 'asc' }],
    });
  }

  async findOne(token: string | undefined, id: number) {
    await this.usersService.requireRoles(token, ['JEFE', 'OFICINISTA']);
    const client = await this.prisma.cliente.findUnique({
      where: { id },
      include: { cliente_asociado: { orderBy: { nombre: 'asc' } } },
    });
    if (!client) throw new NotFoundException(`Cliente ${id} no encontrado`);
    return client;
  }

  async create(token: string | undefined, dto: ClientDto) {
    const user = await this.usersService.requireRoles(token, ['JEFE', 'OFICINISTA']);
    const client = this.normalizeClient(dto, true);
    await this.ensureUniqueCuits(client);

    try {
      const created = await this.prisma.cliente.create({
        data: {
          nombre: client.nombre,
          cuit: client.cuit,
          posicion_fiscal: client.posicion_fiscal,
          localidad: client.localidad,
          direccion: client.direccion,
          telefono: client.telefono,
          email: client.email,
          grupo_economico: client.grupo_economico,
          ...(client.asociados.length
            ? {
                cliente_asociado: {
                  create: client.asociados,
                },
              }
            : {}),
        },
        include: { cliente_asociado: { orderBy: { nombre: 'asc' } } },
      });
      await this.usersService.audit(user.id, null, 'CLIENTE_CREADO', 'EXITO', {
        clienteId: created.id,
        grupoEconomico: created.grupo_economico,
      });
      return created;
    } catch (error) {
      this.throwIfUniqueConstraint(error);
      throw error;
    }
  }

  async update(token: string | undefined, id: number, dto: ClientDto) {
    const user = await this.usersService.requireRoles(token, ['JEFE', 'OFICINISTA']);
    const existing = await this.prisma.cliente.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Cliente ${id} no encontrado`);
    const client = this.normalizeClient(dto);
    await this.ensureUniqueCuits(client, id);

    try {
      const updated = await this.prisma.$transaction(async (transaction) => {
        await transaction.cliente.update({
          where: { id },
          data: {
            nombre: client.nombre,
            cuit: client.cuit,
            posicion_fiscal: client.posicion_fiscal,
            localidad: client.localidad,
            direccion: client.direccion,
            telefono: client.telefono,
            email: client.email,
            grupo_economico: client.grupo_economico,
          },
        });
        await transaction.cliente_asociado.deleteMany({ where: { cliente_id: id } });
        if (client.asociados.length) {
          await transaction.cliente_asociado.createMany({
            data: client.asociados.map((associate) => ({
              ...associate,
              cliente_id: id,
            })),
          });
        }
        return transaction.cliente.findUniqueOrThrow({
          where: { id },
          include: { cliente_asociado: { orderBy: { nombre: 'asc' } } },
        });
      });
      await this.usersService.audit(user.id, null, 'CLIENTE_MODIFICADO', 'EXITO', {
        clienteId: id,
        grupoEconomico: updated.grupo_economico,
      });
      return updated;
    } catch (error) {
      this.throwIfUniqueConstraint(error);
      throw error;
    }
  }

  async remove(token: string | undefined, id: number) {
    const user = await this.usersService.requireRoles(token, ['JEFE', 'OFICINISTA']);
    const client = await this.prisma.cliente.findUnique({ where: { id } });
    if (!client) throw new NotFoundException(`Cliente ${id} no encontrado`);

    const linkedJobs = await this.prisma.orden.count({ where: { cliente_id: id } });
    if (linkedJobs > 0) {
      throw new ConflictException('No se puede eliminar un cliente vinculado a trabajos');
    }
    await this.prisma.cliente.delete({ where: { id } });
    await this.usersService.audit(user.id, null, 'CLIENTE_ELIMINADO', 'EXITO', {
      clienteId: id,
    });
    return { deleted: true, id };
  }

  private normalizeClient(dto: ClientDto, requirePhone = false): NormalizedClient {
    if (!dto || typeof dto !== 'object' || Array.isArray(dto)) {
      throw new BadRequestException('Los datos del cliente son obligatorios');
    }
    this.rejectUnknownFields(dto, CLIENT_FIELDS);

    const group = dto.grupoEconomico ?? false;
    if (typeof group !== 'boolean') {
      throw new BadRequestException('Indique si el cliente pertenece a un grupo económico');
    }
    const associates = dto.asociados ?? [];
    if (!Array.isArray(associates)) {
      throw new BadRequestException('La lista de asociados no es válida');
    }
    if (group && (associates.length === 0 || associates.length > 100)) {
      throw new BadRequestException('Agregue al menos un asociado al grupo económico');
    }
    if (!group && associates.length > 0) {
      throw new BadRequestException('Los asociados solo se admiten para grupos económicos');
    }

    const normalizedAssociates = associates.map((associate) => {
      if (!associate || typeof associate !== 'object' || Array.isArray(associate)) {
        throw new BadRequestException('Los datos del asociado no son válidos');
      }
      this.rejectUnknownFields(associate, ASSOCIATE_FIELDS);
      return {
        nombre: this.requiredText(associate.nombre, 'El nombre del asociado', 200),
        cuit: this.validateCuit(associate.cuit),
        direccion: this.optionalText(associate.direccion, 'La dirección del asociado', 300) ?? '',
        localidad: this.optionalText(associate.localidad, 'La localidad del asociado', 120) ?? '',
        telefono: this.requiredText(associate.telefono, 'El teléfono del asociado', 50),
      };
    });

    const nombre = this.requiredText(dto.nombre, 'El nombre del cliente', 200);
    const cuit = this.validateCuit(dto.cuit);
    const candidateCuits = [cuit, ...normalizedAssociates.map((associate) => associate.cuit)];
    if (new Set(candidateCuits).size !== candidateCuits.length) {
      throw new BadRequestException('El CUIT del cliente y sus asociados deben ser únicos');
    }

    const email = this.optionalText(dto.email, 'El email', 254);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new BadRequestException('El email no es válido');
    }

    return {
      nombre,
      cuit,
      posicion_fiscal: this.optionalText(dto.posicionFiscal, 'La posición fiscal', 120),
      localidad: this.optionalText(dto.localidad, 'La localidad', 120),
      direccion: this.optionalText(dto.direccion, 'La dirección', 300),
      telefono: requirePhone
        ? this.requiredText(dto.telefono, 'El teléfono del cliente', 50)
        : this.optionalText(dto.telefono, 'El teléfono', 50),
      email,
      grupo_economico: group,
      asociados: normalizedAssociates,
    };
  }

  private async ensureUniqueCuits(client: NormalizedClient, excludeClientId?: number) {
    const cuits = [client.cuit, ...client.asociados.map((associate) => associate.cuit)];
    const conflictingClient = await this.prisma.cliente.findFirst({
      where: {
        cuit: { in: cuits },
        ...(excludeClientId !== undefined ? { id: { not: excludeClientId } } : {}),
      },
      select: { id: true },
    });
    const conflictingAssociate = await this.prisma.cliente_asociado.findFirst({
      where: {
        cuit: { in: cuits },
        ...(excludeClientId !== undefined ? { cliente_id: { not: excludeClientId } } : {}),
      },
      select: { id: true },
    });
    if (conflictingClient || conflictingAssociate) {
      throw new ConflictException('El CUIT ya está registrado');
    }
  }

  private normalizeSearch(value: string | undefined) {
    if (value === undefined || value.trim() === '') return undefined;
    if (value.length > 200) {
      throw new BadRequestException('La búsqueda no puede superar 200 caracteres');
    }
    return value.trim();
  }

  private requiredText(value: string | null | undefined, label: string, maxLength: number) {
    if (typeof value !== 'string' || !value.trim() || value.length > maxLength) {
      throw new BadRequestException(`${label} es obligatorio y no puede superar ${maxLength} caracteres`);
    }
    return value.trim();
  }

  private optionalText(value: string | null | undefined, label: string, maxLength: number) {
    if (value === undefined || value === null || value === '') return null;
    if (typeof value !== 'string' || value.length > maxLength) {
      throw new BadRequestException(`${label} no puede superar ${maxLength} caracteres`);
    }
    return value.trim() || null;
  }

  private validateCuit(value: string) {
    if (typeof value !== 'string' || !/^\d{2}-\d{8}-\d{1,2}$/.test(value.trim())) {
      throw new BadRequestException(
        'El CUIT debe tener formato XX-XXXXXXXX-X, con 1 o 2 caracteres finales',
      );
    }
    return value.trim();
  }

  private rejectUnknownFields(value: object, allowedFields: string[]) {
    const unknownField = Object.keys(value).find((field) => !allowedFields.includes(field));
    if (unknownField) {
      throw new BadRequestException(`Campo no permitido: ${unknownField}`);
    }
  }

  private throwIfUniqueConstraint(error: unknown): void {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002'
    ) {
      throw new ConflictException('El CUIT ya está registrado');
    }
  }
}
