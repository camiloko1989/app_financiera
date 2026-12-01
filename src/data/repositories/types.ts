import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';

import type * as schema from '../schema';

/**
 * Base de datos que reciben los repositorios. En la app es expo-sqlite; en los tests,
 * better-sqlite3 en memoria. Ambos son síncronos, así que los repositorios también.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AppDb = BaseSQLiteDatabase<'sync', any, typeof schema>;

export type Row<T extends { $inferSelect: unknown }> = T['$inferSelect'];
export type NewRow<T extends { $inferInsert: unknown }> = T['$inferInsert'];
