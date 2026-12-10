/**
 * Shared database access layer (not connected).
 *
 * TODO: add a real database client/ORM here (e.g. Postgres) and expose
 * server-only data access functions used by both frontend and admin apps.
 * No database is configured in this foundation.
 */
export type DatabaseStatus = {
  connected: false;
  provider: null;
};

export function getDatabaseStatus(): DatabaseStatus {
  return { connected: false, provider: null };
}
