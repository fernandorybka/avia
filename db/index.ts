import { neon, neonConfig } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import { retryingFetch } from './retrying-fetch';

if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not set');
}

neonConfig.fetchFunction = retryingFetch;

const sql = neon(process.env.DATABASE_URL!);
const db = drizzle({ client: sql });

export { db };
