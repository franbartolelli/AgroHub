import 'dotenv/config';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';

describe('Seguridad empresarial (e2e)', () => {
  let app: INestApplication<App>;
  let adminToken = '';
  let adminId = 0;
  let jefeId = 0;
  let operarioId = 0;
  let oficinistaId = 0;
  let encargadoId = 0;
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
  });

  it('rechaza recursos privados sin autenticación', async () => {
    await request(app.getHttpServer()).get('/api/trabajos').expect(401);
    await request(app.getHttpServer()).get('/api/usuarios').expect(401);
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
