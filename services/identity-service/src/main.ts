import { Logger } from '@nestjs/common';
import { createApp } from './app.factory';

async function bootstrap() {
  const logger = new Logger('NexusCore-Identity');
  const app = await createApp();

  const port = process.env.PORT || 4001;
  await app.listen(port);
  logger.log(`NexusCore Identity Service is listening on port: ${port}`);
  logger.log(`OpenAPI documentation available at: http://localhost:${port}/docs`);
}

bootstrap().catch((err) => {
  new Logger('NexusCore-Identity').error('Fatal startup error', err instanceof Error ? err.stack : err);
  process.exit(1);
});
