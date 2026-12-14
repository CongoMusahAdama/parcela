import { ConfigService } from '@nestjs/config';
import { createApp } from './app-factory';

async function bootstrap() {
  const app = await createApp();
  const port = app.get(ConfigService).get<number>('port') ?? 3002;
  await app.listen(port, '0.0.0.0');
  console.log(`Parcela API running on http://localhost:${port}/api`);
}
bootstrap();
