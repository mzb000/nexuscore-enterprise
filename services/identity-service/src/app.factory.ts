import { INestApplication, RequestMethod, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { IdentityModule } from './identity.module';
import { GlobalHttpExceptionFilter } from './presentation/filters/http-exception.filter';

export async function createApp(): Promise<INestApplication> {
  const app = await NestFactory.create(IdentityModule);

  // Same public paths as the API gateway routes; /health stays unprefixed for probes
  app.setGlobalPrefix('api/v1', { exclude: [{ path: 'health', method: RequestMethod.GET }] });

  // Security Headers
  app.use(helmet());
  app.use(cookieParser());

  // Strict Validation Pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // RFC 7807 Error Filter
  app.useGlobalFilters(new GlobalHttpExceptionFilter());

  // CORS Configuration
  app.enableCors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  });

  // Swagger Documentation
  const swaggerConfig = new DocumentBuilder()
    .setTitle('NexusCore Identity & IAM Service')
    .setDescription('RS256 JWT authentication, refresh token rotation, and Redis session management API')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swaggerConfig));

  app.enableShutdownHooks();
  return app;
}
