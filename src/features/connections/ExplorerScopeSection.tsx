import { useVirtualizer } from '@tanstack/react-virtual';
import { useEffect, useMemo, useRef, useState } from 'react';

import { ErrorPanel } from '../../app/errors/ErrorPanel';
import { useI18nStore } from '../../i18n/i18n';
import { useT } from '../../i18n/useT';
import { YadbeIpcError, type DatabaseInfo, type SchemaInfo, type YadbeError } from '../../ipc';
import { Button } from '../../ui/Button';
import { Disclosure } from '../../ui/Disclosure';
import { Icon } from '../../ui/Icon';
import { Spinner } from '../../ui/Spinner';
import { TextInput } from '../../ui/TextInput';
import { fuzzyMatch } from './fuzzy';
import {
  databaseShown,
  schemaShown,
  schemasChosen,
  setAllDatabases,
  setAllSchemas,
  setDatabase,
  setSchema,
  type Scope,
} from '../explorer/explorerScope';
import { connectionsApi } from './connectionsApi';
import { SCOPE_FIELDS, scopeSummary } from './connectionSections';
import type { ConnectionDraft, EngineInfo } from './model';
import styles from './ExplorerScopeSection.module.css';

type Loadable<T> =
  { state: 'loading' } | { state: 'error'; error: YadbeError } | { state: 'ready'; data: T };

type ScopeRow =
  | { type: 'database'; database: DatabaseInfo; expandable: boolean; open: boolean }
  | { type: 'schema'; database: string; schema: SchemaInfo; all: string[]; nested: boolean }
  | { type: 'status'; database: string; status: Loadable<unknown>; nested: boolean };

interface ExplorerScopeSectionProps {
  draft: ConnectionDraft;
  info: EngineInfo;
  onChange: (explorerScope: Scope) => void;
}

const ROW_HEIGHT_ESTIMATE = 28;
/** A filter box only where the list of databases is long enough to need one. */
const FILTER_FROM = 8;

function toError(error: unknown): YadbeError {
  if (error instanceof YadbeIpcError) return error.error;
  const message = error instanceof Error ? error.message : String(error);
  return { code: 'internal', message: { en: message, fr: message }, action: null, detail: null };
}

/**
 * The databases and schemas a SQL connection's explorer shows: listed from the server with what
 * the form says (like a test, nothing saved), then checked one by one. Only the display is
 * concerned; nothing chosen shows everything, the databases created later included.
 */
export function ExplorerScopeSection({ draft, info, onChange }: ExplorerScopeSectionProps) {
  const t = useT();
  const locale = useI18nStore((store) => store.locale);
  const { multipleDatabases, schemas: hasSchemas } = info.capabilities;
  const scope = draft.explorerScope;
  const [databases, setDatabases] = useState<Loadable<DatabaseInfo[]> | null>(null);
  const [schemas, setSchemas] = useState<ReadonlyMap<string, Loadable<SchemaInfo[]>>>(new Map());
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [filter, setFilter] = useState('');
  const requests = useRef(new Set<string>());
  // The listing belongs to the form as it was: a later answer for an older one is dropped.
  const generation = useRef(0);

  useEffect(() => {
    const pending = requests.current;
    return () => {
      for (const id of pending) void connectionsApi.cancelTest(id).catch(() => undefined);
    };
  }, []);

  const list = (schemasOf: string[] | null) => {
    const requestId = crypto.randomUUID();
    requests.current.add(requestId);
    return connectionsApi.listScope(requestId, draft, info, schemasOf).finally(() => {
      requests.current.delete(requestId);
    });
  };

  const load = () => {
    generation.current += 1;
    const current = generation.current;
    setDatabases({ state: 'loading' });
    setSchemas(new Map());
    setOpen(new Set());
    list(null)
      .then((result) => {
        if (generation.current !== current) return;
        setDatabases({ state: 'ready', data: result.databases });
        setSchemas(
          new Map(
            result.schemas.map((entry) => [
              entry.database,
              entry.error
                ? { state: 'error', error: entry.error }
                : { state: 'ready', data: entry.schemas },
            ]),
          ),
        );
        // Without a database level, its schemas are the list.
        if (!multipleDatabases && result.schemas[0]) {
          setOpen(new Set([result.schemas[0].database]));
        }
      })
      .catch((error: unknown) => {
        if (generation.current === current) setDatabases({ state: 'error', error: toError(error) });
      });
  };

  const loadSchemas = (database: string) => {
    const current = generation.current;
    setSchemas((map) => new Map(map).set(database, { state: 'loading' }));
    list([database])
      .then((result) => {
        if (generation.current !== current) return;
        const entry = result.schemas.find((s) => s.database === database);
        const value: Loadable<SchemaInfo[]> = entry?.error
          ? { state: 'error', error: entry.error }
          : { state: 'ready', data: entry?.schemas ?? [] };
        setSchemas((map) => new Map(map).set(database, value));
      })
      .catch((error: unknown) => {
        if (generation.current !== current) return;
        setSchemas((map) => new Map(map).set(database, { state: 'error', error: toError(error) }));
      });
  };

  const toggleOpen = (database: string) => {
    const next = new Set(open);
    if (next.has(database)) next.delete(database);
    else {
      next.add(database);
      if (!schemas.has(database)) loadSchemas(database);
    }
    setOpen(next);
  };

  const ready = databases?.state === 'ready' ? databases.data : null;
  const allNames = useMemo(() => (ready ?? []).map((d) => d.name), [ready]);

  const rows = useMemo(() => {
    if (!ready) return [];
    const out: ScopeRow[] = [];
    const needle = filter.trim();
    const matches = (name: string) => needle === '' || fuzzyMatch(needle, name) !== null;
    const schemaRows = (database: string, nested: boolean) => {
      const loaded = schemas.get(database);
      if (!loaded || loaded.state !== 'ready') {
        out.push({ type: 'status', database, status: loaded ?? { state: 'loading' }, nested });
        return;
      }
      const all = loaded.data.map((s) => s.name);
      for (const schema of loaded.data) {
        if (nested || matches(schema.name)) {
          out.push({ type: 'schema', database, schema, all, nested });
        }
      }
    };
    if (!multipleDatabases) {
      const only = ready.find((d) => d.current) ?? ready[0];
      if (only && hasSchemas) schemaRows(only.name, false);
      return out;
    }
    for (const database of ready) {
      if (!matches(database.name)) continue;
      const expandable = hasSchemas && database.accessible;
      const isOpen = expandable && open.has(database.name);
      out.push({ type: 'database', database, expandable, open: isOpen });
      if (isOpen) schemaRows(database.name, true);
    }
    return out;
  }, [ready, schemas, open, filter, multipleDatabases, hasSchemas]);

  const scrollRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line react-hooks/incompatible-library -- rows are plain props, nothing memoized reads the virtualizer
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT_ESTIMATE,
    overscan: 12,
  });

  const summary = scopeSummary(draft, info, t);
  const shownCount = multipleDatabases
    ? allNames.filter((name) => databaseShown(scope, name)).length
    : null;

  const renderRow = (row: ScopeRow) => {
    switch (row.type) {
      case 'database': {
        const { database } = row;
        const shown = databaseShown(scope, database.name);
        const partial = shown && schemasChosen(scope, database.name);
        const id = `scope-db-${database.name}`;
        return (
          <div className={styles.row} data-testid="scope-database">
            {row.expandable ? (
              <button
                type="button"
                className={styles.twisty}
                aria-expanded={row.open}
                aria-label={t(row.open ? 'connection.scope.collapse' : 'connection.scope.expand', {
                  name: database.name,
                })}
                onClick={() => {
                  toggleOpen(database.name);
                }}
              >
                <Icon name={row.open ? 'chevronDown' : 'chevronRight'} size="sm" />
              </button>
            ) : (
              <span className={styles.twisty} />
            )}
            <input
              id={id}
              type="checkbox"
              className={styles.check}
              checked={shown && !partial}
              ref={(input) => {
                if (input) input.indeterminate = partial;
              }}
              onChange={() => {
                onChange(
                  partial
                    ? setAllSchemas(scope, database.name, true)
                    : setDatabase(scope, allNames, database.name, !shown),
                );
              }}
            />
            <label htmlFor={id} className={styles.label}>
              <Icon name="database" size="sm" />
              <span className={styles.name}>{database.name}</span>
              {database.current && (
                <span className={styles.tag}>{t('connection.scope.current')}</span>
              )}
              {database.system && (
                <span className={styles.tag}>{t('connection.scope.system')}</span>
              )}
              {!database.accessible && (
                <span className={styles.tag}>{t('connection.scope.noAccess')}</span>
              )}
            </label>
          </div>
        );
      }
      case 'schema': {
        const { database, schema } = row;
        const shown = databaseShown(scope, database) && schemaShown(scope, database, schema.name);
        const id = `scope-schema-${database}-${schema.name}`;
        return (
          <div
            className={styles.row}
            data-nested={row.nested || undefined}
            data-testid="scope-schema"
          >
            <span className={styles.twisty} />
            <input
              id={id}
              type="checkbox"
              className={styles.check}
              checked={shown}
              onChange={() => {
                onChange(setSchema(scope, allNames, database, row.all, schema.name, !shown));
              }}
            />
            <label htmlFor={id} className={styles.label}>
              <Icon name="layers" size="sm" />
              <span className={styles.name}>{schema.name}</span>
              {schema.system && <span className={styles.tag}>{t('connection.scope.system')}</span>}
            </label>
          </div>
        );
      }
      case 'status':
        return (
          <div className={styles.status} data-nested={row.nested || undefined}>
            {row.status.state === 'error' ? (
              <span className={styles.statusError}>
                <Icon name="warning" size="sm" />
                <span className={styles.name}>{row.status.error.message[locale]}</span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    loadSchemas(row.database);
                  }}
                >
                  {t('connection.scope.retry')}
                </Button>
              </span>
            ) : (
              <>
                <Spinner />
                {t('connection.scope.loadingSchemas')}
              </>
            )}
          </div>
        );
    }
  };

  return (
    <Disclosure
      title={t('connection.section.scope')}
      icon="tree"
      summary={summary.text}
      summaryText={summary.text}
      modified={summary.modified}
      modifiedLabel={t('connection.section.modified')}
      fields={SCOPE_FIELDS}
      data-testid="scope-section"
    >
      <div className={styles.section}>
        <p className={styles.hint}>
          {t(multipleDatabases ? 'connection.scope.hint' : 'connection.scope.hintSchemas')}
        </p>
        <div className={styles.toolbar}>
          <Button
            size="sm"
            data-field="explorerScope"
            onClick={load}
            disabled={databases?.state === 'loading'}
          >
            <Icon name={databases === null ? 'database' : 'retry'} size="sm" />
            {databases === null ? t('connection.scope.load') : t('connection.scope.reload')}
          </Button>
          {ready && multipleDatabases && (
            <>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  onChange(setAllDatabases(scope, true));
                }}
              >
                {t('connection.scope.all')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  onChange(setAllDatabases(scope, false));
                }}
              >
                {t('connection.scope.none')}
              </Button>
            </>
          )}
          {scope !== null && (
            <Button
              size="sm"
              variant="ghost"
              data-testid="scope-reset"
              onClick={() => {
                onChange(null);
              }}
            >
              {t('connection.scope.reset')}
            </Button>
          )}
          {ready && shownCount !== null && (
            <span className={styles.count} role="status">
              {t('connection.scope.count', { shown: shownCount, total: allNames.length })}
            </span>
          )}
        </div>
        {databases?.state === 'loading' && (
          <div className={styles.status} role="status">
            <Spinner />
            {t('connection.scope.loading')}
          </div>
        )}
        {databases?.state === 'error' && (
          <ErrorPanel
            compact
            title={t('connection.scope.failed')}
            error={databases.error}
            context={{ retry: load }}
          />
        )}
        {ready && (
          <>
            {multipleDatabases && allNames.length >= FILTER_FROM && (
              <TextInput
                value={filter}
                placeholder={t('connection.scope.filter')}
                aria-label={t('connection.scope.filter')}
                onChange={(event) => {
                  setFilter(event.currentTarget.value);
                }}
              />
            )}
            {rows.length === 0 ? (
              <p className={styles.hint}>{t('connection.scope.empty')}</p>
            ) : (
              <div ref={scrollRef} className={styles.list} data-testid="scope-list">
                <div className={styles.inner} style={{ height: virtualizer.getTotalSize() }}>
                  {virtualizer.getVirtualItems().map((item) => {
                    const row = rows[item.index];
                    if (!row) return null;
                    return (
                      <div
                        key={item.key}
                        data-index={item.index}
                        ref={virtualizer.measureElement}
                        className={styles.item}
                        style={{ transform: `translateY(${String(item.start)}px)` }}
                      >
                        {renderRow(row)}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            <p className={styles.hint}>{t('connection.scope.systemHint')}</p>
          </>
        )}
      </div>
    </Disclosure>
  );
}
