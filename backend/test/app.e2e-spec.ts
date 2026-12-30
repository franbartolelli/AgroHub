import 'dotenv/config';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

describe('Seguridad empresarial (e2e)', () => {
  let app: INestApplication<App>;
  let adminToken = '';
  let adminId = 0;
  let jefeId = 0;
  let operarioId = 0;
  let oficinistaId = 0;
  let encargadoId = 0;
  const createdClientIds: number[] = [];
  const createdWorkOrderIds: number[] = [];
  const createdJobIds: number[] = [];
  const unique = Date.now();

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    const login = await request(app.getHttpServer())
      .post('/api/usuarios/auth/login')
      .send({ usuario: 'Francisco', password: 'Admin123' });
    adminToken = login.body.token;
    adminId = login.body.id;
  });

  afterAll(async () => {
    if (app) {
      const prisma = app.get(PrismaService);
      if (createdClientIds.length) {
        await prisma.cliente.deleteMany({
          where: { id: { in: createdClientIds } },
        });
      }
      if (createdWorkOrderIds.length) {
        await prisma.orden_trabajo.deleteMany({
          where: { id: { in: createdWorkOrderIds } },
        });
      }
      if (createdJobIds.length) {
        await prisma.orden.deleteMany({ where: { id: { in: createdJobIds } } });
      }
    }
    if (encargadoId) {
      await request(app.getHttpServer())
        .delete(`/api/usuarios/${encargadoId}`)
        .set('Authorization', `Bearer ${adminToken}`);
    }
    if (operarioId) {
      await request(app.getHttpServer())
        .delete(`/api/usuarios/${operarioId}`)
        .set('Authorization', `Bearer ${adminToken}`);
    }
    if (oficinistaId) {
      await request(app.getHttpServer())
        .delete(`/api/usuarios/${oficinistaId}`)
        .set('Authorization', `Bearer ${adminToken}`);
    }
    if (jefeId) {
      await request(app.getHttpServer())
        .delete(`/api/usuarios/${jefeId}`)
        .set('Authorization', `Bearer ${adminToken}`);
    }
    if (app) {
      const testUserIds = [jefeId, operarioId, oficinistaId, encargadoId].filter(Boolean);
      if (testUserIds.length) {
        const prisma = app.get(PrismaService);
        await prisma.sesion.updateMany({
          where: { usuario_id: { in: testUserIds }, fecha_fin: null },
          data: { fecha_fin: new Date() },
        });
        await prisma.usuario.updateMany({
          where: { id: { in: testUserIds } },
          data: { activo: false },
        });
      }
    }
  });

  it('rechaza recursos privados sin autenticación', async () => {
    await request(app.getHttpServer()).get('/api/trabajos').expect(401);
    await request(app.getHttpServer()).get('/api/usuarios').expect(401);
    await request(app.getHttpServer()).get('/api/clientes').expect(401);
    await request(app.getHttpServer()).get('/api/ordenes-trabajo').expect(401);
    await request(app.getHttpServer())
      .post('/api/ordenes-trabajo')
      .send({})
      .expect(401);
  });

  it('permite que el administrador cree un jefe', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/usuarios')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nombre: `Jefe Seguridad ${unique}`,
        cuit: `20-${unique.toString().slice(-8)}-1`,
        rol: 'JEFE',
        password: 'Jefe123',
      })
      .expect(201);
    jefeId = response.body.id;
  });

  it('el jefe crea operarios, oficinistas y encargados', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/usuarios/auth/login')
      .send({ usuario: `Jefe Seguridad ${unique}`, password: 'Jefe123' })
      .expect(201);
    const jefeToken = login.body.token;

    const operario = await request(app.getHttpServer())
      .post('/api/usuarios')
      .set('Authorization', `Bearer ${jefeToken}`)
      .send({
        nombre: `Operario Seguridad ${unique}`,
        cuit: `20-${unique.toString().slice(-8)}-2`,
        rol: 'OPERARIO',
        password: 'Operario123',
      })
      .expect(201);
    operarioId = operario.body.id;

    const oficinista = await request(app.getHttpServer())
      .post('/api/usuarios')
      .set('Authorization', `Bearer ${jefeToken}`)
      .send({
        nombre: `Oficinista Seguridad ${unique}`,
        cuit: `20-${unique.toString().slice(-8)}-3`,
        rol: 'OFICINISTA',
        password: 'Oficina123',
      })
      .expect(201);
    oficinistaId = oficinista.body.id;

    const encargado = await request(app.getHttpServer())
      .post('/api/usuarios')
      .set('Authorization', `Bearer ${jefeToken}`)
      .send({
        nombre: `Encargado Seguridad ${unique}`,
        cuit: `20-${unique.toString().slice(-8)}-8`,
        rol: 'ENCARGADO',
        password: 'Encargado123',
      })
      .expect(201);
    encargadoId = encargado.body.id;
  });

  it('rechaza CUIT con formato inválido al crear un usuario', async () => {
    await request(app.getHttpServer())
      .post('/api/usuarios')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nombre: 'CUIT inválido',
        cuit: '20-1234-5',
        rol: 'OPERARIO',
        password: 'Operario123',
      })
      .expect(400);
  });

  it('un jefe no puede crear jefes ni administradores', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/usuarios/auth/login')
      .send({ usuario: `Jefe Seguridad ${unique}`, password: 'Jefe123' })
      .expect(201);
    for (const rol of ['JEFE', 'ADMIN']) {
      await request(app.getHttpServer())
        .post('/api/usuarios')
        .set('Authorization', `Bearer ${login.body.token}`)
        .send({
          nombre: `Intento ${rol}`,
          cuit: `20-${unique.toString().slice(-8)}-${rol === 'JEFE' ? '4' : '5'}`,
          rol,
          password: 'Incorrecta123',
        })
        .expect(403);
    }
  });

  it('un operario no puede crear usuarios ni acceder a administración', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/usuarios/auth/login')
      .send({ usuario: `Operario Seguridad ${unique}`, password: 'Operario123' })
      .expect(201);
    await request(app.getHttpServer())
      .post('/api/usuarios')
      .set('Authorization', `Bearer ${login.body.token}`)
      .send({
        nombre: 'Operario no autorizado',
        cuit: `20-${unique.toString().slice(-8)}-6`,
        rol: 'OPERARIO',
        password: 'Operario123',
      })
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/usuarios')
      .set('Authorization', `Bearer ${login.body.token}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/clientes')
      .set('Authorization', `Bearer ${login.body.token}`)
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/clientes')
      .set('Authorization', `Bearer ${login.body.token}`)
      .send({})
      .expect(403);
  });

  it('jefe y oficinista pueden administrar clientes y grupos económicos', async () => {
    const jefeLogin = await request(app.getHttpServer())
      .post('/api/usuarios/auth/login')
      .send({ usuario: `Jefe Seguridad ${unique}`, password: 'Jefe123' })
      .expect(201);
    const officeLogin = await request(app.getHttpServer())
      .post('/api/usuarios/auth/login')
      .send({ usuario: `Oficinista Seguridad ${unique}`, password: 'Oficina123' })
      .expect(201);
    const suffix = unique.toString().slice(-8);

    const group = await request(app.getHttpServer())
      .post('/api/clientes')
      .set('Authorization', `Bearer ${jefeLogin.body.token}`)
      .send({
        nombre: `Cliente Grupo ${unique}`,
        cuit: `30-${suffix}-1`,
        posicionFiscal: 'Responsable inscripto',
        localidad: 'Rosario',
        direccion: 'Calle 123',
        telefono: '3410000000',
        email: `grupo${unique}@example.com`,
        grupoEconomico: true,
        asociados: [
          {
            nombre: `Asociado Uno ${unique}`,
            cuit: `30-${suffix}-2`,
            direccion: 'Ruta 1',
            localidad: 'Funes',
            telefono: '3410000001',
          },
        ],
      })
      .expect(201);
    createdClientIds.push(group.body.id);
    expect(group.body).toMatchObject({
      nombre: `Cliente Grupo ${unique}`,
      grupo_economico: true,
      cliente_asociado: [{ nombre: `Asociado Uno ${unique}` }],
    });

    const search = await request(app.getHttpServer())
      .get('/api/clientes')
      .query({ nombre: `Cliente Grupo ${unique}` })
      .set('Authorization', `Bearer ${officeLogin.body.token}`)
      .expect(200);
    expect(search.body).toHaveLength(1);
    expect(search.body[0].nombre).toBe(`Cliente Grupo ${unique}`);

    const detail = await request(app.getHttpServer())
      .get(`/api/clientes/${group.body.id}`)
      .set('Authorization', `Bearer ${officeLogin.body.token}`)
      .expect(200);
    expect(detail.body.cliente_asociado[0]).toMatchObject({
      cuit: `30-${suffix}-2`,
      localidad: 'Funes',
      telefono: '3410000001',
    });

    const updated = await request(app.getHttpServer())
      .patch(`/api/clientes/${group.body.id}`)
      .set('Authorization', `Bearer ${officeLogin.body.token}`)
      .send({
        nombre: `Cliente Grupo Editado ${unique}`,
        cuit: `30-${suffix}-1`,
        posicionFiscal: 'Monotributo',
        localidad: 'Roldán',
        direccion: 'Calle 456',
        telefono: '3410000010',
        email: `editado${unique}@example.com`,
        grupoEconomico: true,
        asociados: [
          {
            nombre: `Asociado Dos ${unique}`,
            cuit: `30-${suffix}-3`,
            direccion: 'Ruta 2',
            localidad: 'Pérez',
            telefono: '3410000011',
          },
        ],
      })
      .expect(200);
    expect(updated.body).toMatchObject({
      nombre: `Cliente Grupo Editado ${unique}`,
      posicion_fiscal: 'Monotributo',
      cliente_asociado: [{ nombre: `Asociado Dos ${unique}` }],
    });

    const regular = await request(app.getHttpServer())
      .post('/api/clientes')
      .set('Authorization', `Bearer ${officeLogin.body.token}`)
      .send({
        nombre: `Cliente Individual ${unique}`,
        cuit: `30-${suffix}-4`,
      })
      .expect(201);
    createdClientIds.push(regular.body.id);
    expect(regular.body).toMatchObject({
      grupo_economico: false,
      cliente_asociado: [],
    });

    await request(app.getHttpServer())
      .delete(`/api/clientes/${group.body.id}`)
      .set('Authorization', `Bearer ${jefeLogin.body.token}`)
      .expect(200);
    createdClientIds.pop();
    await request(app.getHttpServer())
      .delete(`/api/clientes/${regular.body.id}`)
      .set('Authorization', `Bearer ${jefeLogin.body.token}`)
      .expect(200);
    createdClientIds.pop();
  });

  it('un operario puede crear órdenes sin alterar operador ni acceder a revisión', async () => {
    const operatorLogin = await request(app.getHttpServer())
      .post('/api/usuarios/auth/login')
      .send({ usuario: `Operario Seguridad ${unique}`, password: 'Operario123' })
      .expect(201);
    const jefeLogin = await request(app.getHttpServer())
      .post('/api/usuarios/auth/login')
      .send({ usuario: `Jefe Seguridad ${unique}`, password: 'Jefe123' })
      .expect(201);
    const operatorOptions = await request(app.getHttpServer())
      .get('/api/ordenes-trabajo/operadores')
      .set('Authorization', `Bearer ${operatorLogin.body.token}`)
      .expect(200);
    expect(operatorOptions.body).toEqual([
      { id: operarioId, nombre: `Operario Seguridad ${unique}`, rol: 'OPERARIO' },
    ]);

    const unauthorizedAssignment = await request(app.getHttpServer())
      .post('/api/ordenes-trabajo')
      .set('Authorization', `Bearer ${operatorLogin.body.token}`)
      .send({
        cliente: `Cliente Orden ${unique}`,
        operadorId: jefeId,
        tipoAplicacion: 'Herbicida',
        cultivo: 'Soja',
        hectareas: 15.5,
      });
    if (unauthorizedAssignment.status === 201) {
      createdWorkOrderIds.push(unauthorizedAssignment.body.id);
    }
    expect(unauthorizedAssignment.status).toBe(403);

    const manipulatedPayload = await request(app.getHttpServer())
      .post('/api/ordenes-trabajo')
      .set('Authorization', `Bearer ${operatorLogin.body.token}`)
      .send({
        cliente: `Cliente Orden ${unique}`,
        operadorId: operarioId,
        tipoAplicacion: 'Herbicida',
        cultivo: 'Soja',
        hectareas: 15.5,
        ubicacion: 'Lote 1',
        observaciones: 'Orden de prueba',
        estado: 'ACEPTADA',
        precioPorHectarea: 900,
      });
    if (manipulatedPayload.status === 201) {
      createdWorkOrderIds.push(manipulatedPayload.body.id);
    }
    expect(manipulatedPayload.status).toBe(400);
    const escalationAudit = await app.get(PrismaService).auditoria.findFirst({
      where: {
        actor_id: operarioId,
        accion: 'INTENTO_ESCALADA_PRIVILEGIOS_ORDEN_TRABAJO',
      },
      select: { id: true },
    });
    expect(escalationAudit).not.toBeNull();

    const created = await request(app.getHttpServer())
      .post('/api/ordenes-trabajo')
      .set('Authorization', `Bearer ${operatorLogin.body.token}`)
      .send({
        cliente: `Cliente Orden ${unique}`,
        operadorId: operarioId,
        tipoAplicacion: 'Herbicida',
        cultivo: 'Soja',
        hectareas: 15.5,
        ubicacion: 'Lote 1',
        observaciones: 'Orden de prueba',
        equipoId: null,
      })
      .expect(201);
    createdWorkOrderIds.push(created.body.id);
    expect(created.body.estado).toBe('REVISION');

    await request(app.getHttpServer())
      .get('/api/ordenes-trabajo')
      .set('Authorization', `Bearer ${operatorLogin.body.token}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/ordenes-trabajo/historial')
      .set('Authorization', `Bearer ${operatorLogin.body.token}`)
      .expect(403);
    const encargadoLogin = await request(app.getHttpServer())
      .post('/api/usuarios/auth/login')
      .send({ usuario: `Encargado Seguridad ${unique}`, password: 'Encargado123' })
      .expect(201);
    await request(app.getHttpServer())
      .get('/api/ordenes-trabajo')
      .set('Authorization', `Bearer ${encargadoLogin.body.token}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/ordenes-trabajo/historial')
      .set('Authorization', `Bearer ${encargadoLogin.body.token}`)
      .expect(403);
    const accessAudit = await app.get(PrismaService).auditoria.findFirst({
      where: { actor_id: operarioId, accion: 'ACCESO_NO_AUTORIZADO' },
      select: { id: true },
    });
    expect(accessAudit).not.toBeNull();

    const pending = await request(app.getHttpServer())
      .get('/api/ordenes-trabajo')
      .set('Authorization', `Bearer ${jefeLogin.body.token}`)
      .expect(200);
    const order = pending.body.find((item: { id: number }) => item.id === created.body.id);
    expect(order).toMatchObject({
      cliente: `Cliente Orden ${unique}`,
      operador: `Operario Seguridad ${unique}`,
      estado: 'REVISION',
      precio_por_hectarea: null,
    });

    const today = new Date().toISOString().slice(0, 10);
    const history = await request(app.getHttpServer())
      .get('/api/ordenes-trabajo/historial')
      .set('Authorization', `Bearer ${jefeLogin.body.token}`)
      .query({
        desde: today,
        hasta: today,
        cliente: `Cliente Orden ${unique}`,
        operario: `Operario Seguridad ${unique}`,
      })
      .expect(200);
    expect(history.body).toHaveLength(1);
    expect(history.body[0]).toMatchObject({
      cliente: `Cliente Orden ${unique}`,
      operador: `Operario Seguridad ${unique}`,
      estado: 'REVISION',
    });
  });

  it('jefe y oficinista pueden editar, aceptar y rechazar órdenes pendientes', async () => {
    const operatorLogin = await request(app.getHttpServer())
      .post('/api/usuarios/auth/login')
      .send({ usuario: `Operario Seguridad ${unique}`, password: 'Operario123' })
      .expect(201);
    const jefeLogin = await request(app.getHttpServer())
      .post('/api/usuarios/auth/login')
      .send({ usuario: `Jefe Seguridad ${unique}`, password: 'Jefe123' })
      .expect(201);
    const officeLogin = await request(app.getHttpServer())
      .post('/api/usuarios/auth/login')
      .send({ usuario: `Oficinista Seguridad ${unique}`, password: 'Oficina123' })
      .expect(201);

    const acceptedOrder = await request(app.getHttpServer())
      .post('/api/ordenes-trabajo')
      .set('Authorization', `Bearer ${operatorLogin.body.token}`)
      .send({
        cliente: `Cliente Aceptada ${unique}`,
        operadorId: operarioId,
        tipoAplicacion: 'Herbicida',
        cultivo: 'Soja',
        hectareas: 12,
      })
      .expect(201);
    createdWorkOrderIds.push(acceptedOrder.body.id);

    const accepted = await request(app.getHttpServer())
      .patch(`/api/ordenes-trabajo/${acceptedOrder.body.id}`)
      .set('Authorization', `Bearer ${officeLogin.body.token}`)
      .send({
        ubicacion: 'Lote norte',
        precioPorHectarea: 1250,
        estado: 'ACEPTADA',
      })
      .expect(200);
    expect(accepted.body).toMatchObject({
      estado: 'ACEPTADA',
      ubicacion: 'Lote norte',
      precio_por_hectarea: '1250',
    });

    const rejectedOrder = await request(app.getHttpServer())
      .post('/api/ordenes-trabajo')
      .set('Authorization', `Bearer ${operatorLogin.body.token}`)
      .send({
        cliente: `Cliente Rechazada ${unique}`,
        operadorId: operarioId,
        tipoAplicacion: 'Fungicida',
        cultivo: 'Trigo',
        hectareas: 8,
      })
      .expect(201);
    createdWorkOrderIds.push(rejectedOrder.body.id);
    const rejected = await request(app.getHttpServer())
      .patch(`/api/ordenes-trabajo/${rejectedOrder.body.id}`)
      .set('Authorization', `Bearer ${jefeLogin.body.token}`)
      .send({ estado: 'RECHAZADA' })
      .expect(200);
    expect(rejected.body.estado).toBe('RECHAZADA');

    await request(app.getHttpServer())
      .patch(`/api/ordenes-trabajo/${rejectedOrder.body.id}`)
      .set('Authorization', `Bearer ${jefeLogin.body.token}`)
      .send({ estado: 'ACEPTADA' })
      .expect(409);
  });

  it('al marcar un trabajo como realizado genera una única orden de revisión', async () => {
    const jefeLogin = await request(app.getHttpServer())
      .post('/api/usuarios/auth/login')
      .send({ usuario: `Jefe Seguridad ${unique}`, password: 'Jefe123' })
      .expect(201);
    const operatorLogin = await request(app.getHttpServer())
      .post('/api/usuarios/auth/login')
      .send({ usuario: `Operario Seguridad ${unique}`, password: 'Operario123' })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/trabajos')
      .set('Authorization', `Bearer ${jefeLogin.body.token}`)
      .send({
        cliente: `Cliente Trabajo Sin Aplicacion ${unique}`,
        has: 22,
        tipoCultivo: 'Soja',
        categoriaAplicacion: '',
        productos: 'Entrega en campo',
        riesgoAledano: 'No especificado',
        tipoTrabajo: 'Siembra terrestre',
      })
      .expect(400);

    const job = await request(app.getHttpServer())
      .post('/api/trabajos')
      .set('Authorization', `Bearer ${jefeLogin.body.token}`)
      .send({
        cliente: `Cliente Trabajo Automatico ${unique}`,
        has: 22,
        tipoCultivo: 'Soja',
        categoriaAplicacion: 'Herbicida',
        ubicacion: 'Lote sur',
        productos: 'Entrega en campo',
        riesgoAledano: 'No especificado',
        tipoTrabajo: 'Siembra terrestre',
      })
      .expect(201);
    createdJobIds.push(job.body.id);
    expect(job.body.ubicacion).toBe('Lote sur');

    await request(app.getHttpServer())
      .patch(`/api/trabajos/${job.body.id}`)
      .set('Authorization', `Bearer ${jefeLogin.body.token}`)
      .send({ categoriaAplicacion: '' })
      .expect(400);

    const updatedJob = await request(app.getHttpServer())
      .patch(`/api/trabajos/${job.body.id}`)
      .set('Authorization', `Bearer ${jefeLogin.body.token}`)
      .send({ ubicacion: 'Lote oeste' })
      .expect(200);
    expect(updatedJob.body.ubicacion).toBe('Lote oeste');

    for (let attempt = 0; attempt < 2; attempt += 1) {
      await request(app.getHttpServer())
        .patch(`/api/trabajos/${job.body.id}/estado`)
        .set('Authorization', `Bearer ${operatorLogin.body.token}`)
        .send({ estado: 'REALIZADO' })
        .expect(200);
    }

    const pending = await request(app.getHttpServer())
      .get('/api/ordenes-trabajo')
      .set('Authorization', `Bearer ${jefeLogin.body.token}`)
      .expect(200);
    const matching = pending.body.filter(
      (item: { cliente: string }) => item.cliente === `Cliente Trabajo Automatico ${unique}`,
    );
    expect(matching).toHaveLength(1);
    expect(matching[0]).toMatchObject({
      operador: `Operario Seguridad ${unique}`,
      tipo_aplicacion: 'Herbicida',
      cultivo: 'Soja',
      hectareas: '22',
      estado: 'REVISION',
    });
    createdWorkOrderIds.push(matching[0].id);
  });

  it('ningún usuario puede modificar su propio rol por HTTP', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/usuarios/auth/login')
      .send({ usuario: `Jefe Seguridad ${unique}`, password: 'Jefe123' })
      .expect(201);
    await request(app.getHttpServer())
      .patch(`/api/usuarios/${jefeId}`)
      .set('Authorization', `Bearer ${login.body.token}`)
      .send({ rol: 'ADMIN' })
      .expect(403);
  });

  it('un usuario solo puede cambiar contraseña y foto desde su perfil', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/usuarios/auth/login')
      .send({ usuario: `Operario Seguridad ${unique}`, password: 'Operario123' })
      .expect(201);

    await request(app.getHttpServer())
      .patch('/api/usuarios/auth/profile')
      .set('Authorization', `Bearer ${login.body.token}`)
      .send({ nombre: 'Nombre manipulado', cuit: '00-00000000-0', fechaInicioActividad: '2020-01-01' })
      .expect(403);
  });

  it('bloquea cuentas desactivadas y revoca sus sesiones', async () => {
    const operarioLogin = await request(app.getHttpServer())
      .post('/api/usuarios/auth/login')
      .send({ usuario: `Operario Seguridad ${unique}`, password: 'Operario123' })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/usuarios/${operarioId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ activo: false })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/usuarios/auth/login')
      .send({ usuario: `Operario Seguridad ${unique}`, password: 'Operario123' })
      .expect(401);

    await request(app.getHttpServer())
      .get('/api/trabajos')
      .set('Authorization', `Bearer ${operarioLogin.body.token}`)
      .expect(401);
  });

  it('impide que un jefe consulte o modifique administradores', async () => {
    const jefeLogin = await request(app.getHttpServer())
      .post('/api/usuarios/auth/login')
      .send({ usuario: `Jefe Seguridad ${unique}`, password: 'Jefe123' })
      .expect(201);

    await request(app.getHttpServer())
      .get('/api/usuarios')
      .set('Authorization', `Bearer ${jefeLogin.body.token}`)
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/usuarios/${adminId}`)
      .set('Authorization', `Bearer ${jefeLogin.body.token}`)
      .send({ rol: 'OPERARIO' })
      .expect(403);
  });

  afterAll(async () => {
    if (app) await app.close();
  });
});
