// src/main.ts
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import compression from 'compression';
import { join } from 'path';
import * as express from 'express';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // --- Config flags ---
  const PORT = Number(process.env.PORT ?? 3000);
  const FRONTEND_URL = process.env.FRONTEND_URL ?? 'http://localhost:5173';
  const USE_COOKIES = true; // turn on if you set tokens as cookies in auth.controller
  app.use('/uploads', express.static(join(process.cwd(), 'uploads')));

  // If behind Nginx/Proxy (VPS, Render, etc.), trust proxy so secure cookies work
  // @ts-ignore (express instance)
  app.set('trust proxy', 1);

  // Global route prefix
  app.setGlobalPrefix('api');

  // Security & performance
  app.use(helmet({ crossOriginResourcePolicy: false })); // allow serving static if you have it
  app.use(compression());

  // JSON limits (optional; increase if you upload bigger payloads)
  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,         // strips unknown DTO props
      forbidNonWhitelisted: false,
      transform: true,         // auto-transform payloads to DTO types
    }),
  );

  // CORS — if you use cookies, you MUST set credentials: true + exact origin
  app.enableCors({
    origin: [FRONTEND_URL, 'http://localhost:5173', 'http://127.0.0.1:5173'],
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    credentials: USE_COOKIES,           // true only if you set httpOnly cookies
    exposedHeaders: ['Content-Length'], // optional
  });

  // Swagger
  const config = new DocumentBuilder()
    .setTitle('My LMS API')
    .setDescription('Learning Management System API dokumentatsiyasi')
    .setVersion('1.0')
    .addBearerAuth() // Authorization: Bearer <token>
    .build();

  const document = SwaggerModule.createDocument(app, config);
  // Note: your REST routes are under /api/*, Swagger UI is at /docs (that’s fine)
  SwaggerModule.setup('docs', app, document);

  await app.listen(PORT, '0.0.0.0');
  const base = `http://localhost:${PORT}`;
  console.log(`Server:     ${base}`);
  console.log(`API prefix: ${base}/api`);
  console.log(`Swagger:    ${base}/docs`);
}
bootstrap();
