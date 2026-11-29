import { describe, expect, it } from 'vitest';

import {
  databaseShown,
  schemaShown,
  schemasChosen,
  scopeCounts,
  setAllDatabases,
  setAllSchemas,
  setDatabase,
  setSchema,
  type Scope,
} from './explorerScope';

const DBS = ['app', 'hr', 'postgres'];
const SCHEMAS = ['public', 'sales', 'auth'];

describe('explorer scope', () => {
  it('shows everything without a choice', () => {
    expect(databaseShown(null, 'any')).toBe(true);
    expect(schemaShown(null, 'any', 'any')).toBe(true);
    expect(schemasChosen(null, 'app')).toBe(false);
    expect(scopeCounts(null)).toEqual({ databases: null, schemaChoices: 0 });
  });

  it('hides a database, and goes back to "all" once every one is shown again', () => {
    const hidden = setDatabase(null, DBS, 'hr', false);
    expect(hidden).toEqual({ databases: ['app', 'postgres'], schemas: [] });
    expect(databaseShown(hidden, 'hr')).toBe(false);
    expect(databaseShown(hidden, 'app')).toBe(true);
    // A database created later is not shown by a choice.
    expect(databaseShown(hidden, 'later')).toBe(false);
    expect(setDatabase(hidden, DBS, 'hr', true)).toBeNull();
  });

  it('drops names the server no longer lists when it rewrites a choice', () => {
    const stale: Scope = { databases: ['app', 'gone'], schemas: [] };
    expect(setDatabase(stale, DBS, 'hr', true)).toEqual({
      databases: ['app', 'hr'],
      schemas: [],
    });
  });

  it('shows every database or none', () => {
    const none = setAllDatabases(null, false);
    expect(none).toEqual({ databases: [], schemas: [] });
    expect(databaseShown(none, 'app')).toBe(false);
    expect(setAllDatabases(none, true)).toBeNull();
  });

  it('chooses schemas per database', () => {
    const one = setSchema(null, DBS, 'app', SCHEMAS, 'auth', false);
    expect(one).toEqual({
      databases: null,
      schemas: [{ database: 'app', schemas: ['public', 'sales'] }],
    });
    expect(schemaShown(one, 'app', 'auth')).toBe(false);
    expect(schemaShown(one, 'hr', 'auth')).toBe(true);
    expect(schemasChosen(one, 'app')).toBe(true);
    expect(scopeCounts(one)).toEqual({ databases: null, schemaChoices: 1 });
    expect(setSchema(one, DBS, 'app', SCHEMAS, 'auth', true)).toBeNull();
    expect(setAllSchemas(one, 'app', true)).toBeNull();
    expect(setAllSchemas(null, 'app', false)).toEqual({
      databases: null,
      schemas: [{ database: 'app', schemas: [] }],
    });
  });

  it('shows the database of a schema chosen in it, and forgets the schemas of a hidden one', () => {
    const hidden = setDatabase(null, DBS, 'app', false);
    const chosen = setSchema(hidden, DBS, 'app', SCHEMAS, 'sales', true);
    // Every schema was shown before: choosing one keeps them all, the database comes back.
    expect(chosen).toBeNull();

    const partial = setSchema(null, DBS, 'app', SCHEMAS, 'auth', false);
    expect(setDatabase(partial, DBS, 'app', false)).toEqual({
      databases: ['hr', 'postgres'],
      schemas: [],
    });
  });
});
