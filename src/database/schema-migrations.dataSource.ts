import { DataSource } from 'typeorm';
import { secureDatabaseUrl } from './secure-database-url';

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required to run migrations');
}

export default new DataSource({
  type: 'postgres',
  url: secureDatabaseUrl(process.env.DATABASE_URL),
  ssl: { rejectUnauthorized: true },
  entities: [__dirname + '/../**/*.entity.ts'],
  migrations: [__dirname + '/../migrations/*{.ts,.js}'],
  migrationsTransactionMode: 'each',
  synchronize: false,
});
