import type { ExplorerScope, ScopeSchemas } from '../../ipc';

/**
 * What a SQL connection's explorer shows (saved with the connection): `null` shows everything.
 * `databases` lists the databases shown (`null`: all, those created later included); a database
 * absent from `schemas` shows all of its schemas. Only the display is concerned.
 */
export type Scope = ExplorerScope | null;

function schemaEntry(scope: Scope, database: string): ScopeSchemas | undefined {
  return scope?.schemas?.find((entry) => entry.database === database);
}

export function databaseShown(scope: Scope, database: string): boolean {
  const shown = scope?.databases ?? null;
  return shown === null || shown.includes(database);
}

export function schemaShown(scope: Scope, database: string, schema: string): boolean {
  const entry = schemaEntry(scope, database);
  return entry === undefined || entry.schemas.includes(schema);
}

/** Whether the schemas of `database` are a choice rather than all of them. */
export function schemasChosen(scope: Scope, database: string): boolean {
  return schemaEntry(scope, database) !== undefined;
}

/** `null` when nothing is restricted any more, like the backend stores it. */
function tidy(databases: string[] | null, schemas: ScopeSchemas[]): Scope {
  const kept = schemas.filter((entry) => databases === null || databases.includes(entry.database));
  return databases === null && kept.length === 0 ? null : { databases, schemas: kept };
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  const set = new Set(a);
  return a.length === b.length && b.every((name) => set.has(name));
}

/**
 * Shows or hides one database among `all` (every database the server lists). Showing them all
 * again goes back to "all", so that the databases created later show too.
 */
export function setDatabase(
  scope: Scope,
  all: readonly string[],
  database: string,
  shown: boolean,
): Scope {
  const current = (scope?.databases ?? all).filter((name) => all.includes(name));
  const next = shown
    ? [...current.filter((name) => name !== database), database]
    : current.filter((name) => name !== database);
  const ordered = all.filter((name) => next.includes(name));
  return tidy(sameSet(ordered, all) ? null : ordered, scope?.schemas ?? []);
}

/** Shows every database (`shown`) or none. */
export function setAllDatabases(scope: Scope, shown: boolean): Scope {
  return tidy(shown ? null : [], scope?.schemas ?? []);
}

/**
 * Shows or hides one schema of `database` among `all` (its schemas). Choosing a schema of a
 * hidden database shows the database; all of them chosen goes back to "all".
 */
export function setSchema(
  scope: Scope,
  allDatabases: readonly string[],
  database: string,
  all: readonly string[],
  schema: string,
  shown: boolean,
): Scope {
  const base =
    shown && !databaseShown(scope, database)
      ? setDatabase(scope, allDatabases, database, true)
      : scope;
  const current = (schemaEntry(base, database)?.schemas ?? all).filter((name) =>
    all.includes(name),
  );
  const next = shown
    ? [...current.filter((name) => name !== schema), schema]
    : current.filter((name) => name !== schema);
  return withSchemas(
    base,
    database,
    sameSet(next, all) ? null : all.filter((n) => next.includes(n)),
  );
}

/** All the schemas of `database` (`shown`) or none. */
export function setAllSchemas(scope: Scope, database: string, shown: boolean): Scope {
  return withSchemas(scope, database, shown ? null : []);
}

/** `schemas`: the schemas `database` shows, `null` for all of them. */
function withSchemas(scope: Scope, database: string, schemas: string[] | null): Scope {
  const others = (scope?.schemas ?? []).filter((entry) => entry.database !== database);
  const entries = schemas === null ? others : [...others, { database, schemas }];
  return tidy(scope?.databases ?? null, entries);
}

/** What a scope restricts, for the header of its section. */
export interface ScopeCounts {
  /** Databases shown, `null`: all of them. */
  databases: number | null;
  /** Databases whose schemas are a choice. */
  schemaChoices: number;
}

export function scopeCounts(scope: Scope): ScopeCounts {
  return {
    databases: scope?.databases?.length ?? null,
    schemaChoices: scope?.schemas?.length ?? 0,
  };
}
