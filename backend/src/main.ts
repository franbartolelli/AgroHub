import { NestFactory } from '@nestjs/core';
import type { NextFunction, Request, Response } from 'express';
import { json, urlencoded } from 'express';
import { AppModule, ObserveInstrument } from './app.module.js';

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 10;

type LoginAttemptWindow = { startedAt: number; count: number };
type CorsOriginValue = boolean | string | RegExp | Array<string | RegExp>;
type CorsOriginCallback = (error: Error | null, origin?: CorsOriginValue) => void;
const loginAttempts = new Map<string, LoginAttemptWindow>();
let loginRequestsSinceCleanup = 0;

function loginRateLimit(req: Request, res: Response, next: NextFunction) {
  const now = Date.now();
  loginRequestsSinceCleanup += 1;
  if (loginRequestsSinceCleanup >= 256) {
    loginRequestsSinceCleanup = 0;
    for (const [address, window] of loginAttempts) {
      if (now - window.startedAt >= LOGIN_WINDOW_MS) loginAttempts.delete(address);
    }
  }
  const key = req.ip || req.socket.remoteAddress || 'unknown';
  const current = loginAttempts.get(key);

  if (!current || now - current.startedAt >= LOGIN_WINDOW_MS) {
    loginAttempts.set(key, { startedAt: now, count: 1 });
    next();
    return;
  }

  if (current.count >= LOGIN_MAX_ATTEMPTS) {
    const retryAfter = Math.max(
      1,
      Math.ceil((LOGIN_WINDOW_MS - (now - current.startedAt)) / 1000),
    );
    res.setHeader('Retry-After', String(retryAfter));
    res
      .status(429)
      .json({ statusCode: 429, message: 'Demasiados intentos. Intente más tarde.' });
    return;
  }

  current.count += 1;
  next();
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
    bodyParser: false,
  });

  app.use(json({ limit: '4mb' }));
  app.use(urlencoded({ extended: true, limit: '100kb' }));
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cache-Control', 'no-store');
    if (process.env.NODE_ENV === 'production') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    }
    next();
  });

  const allowedOrigins = new Set(
    (process.env.CORS_ORIGINS ?? '')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  );
  const corsOrigin = (origin: string | undefined, callback: CorsOriginCallback) => {
    if (!origin || allowedOrigins.has(origin)) {
      callback(null, true);
      return;
    }
    callback(null, false);
  };
  app.enableCors({
    origin: corsOrigin,
  });

  app.use(
    '/api/usuarios/auth/login',
    (req: Request, res: Response, next: NextFunction) => {
      if (req.method !== 'POST') {
        next();
        return;
      }
      loginRateLimit(req, res, next);
    },
  );
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
