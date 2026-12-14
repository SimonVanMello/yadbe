# yadbe

Local, cross-platform (Windows, macOS, Linux) SQL database explorer in the spirit of Azure Data Studio: ergonomics, safety and performance first. Sibling project of yaggui: same stack, same visual style, same way of working.

Sources of truth, to read before touching the code:

- `docs/SPEC.md`: requirements (IDs `F-xxx`, `P-xx`), architecture, UX principles.
- `docs/PLAN.md`: breakdown into tasks, dependencies, session model and effort per task.
- `docs/analysis/NOSQL.md`: MongoDB, Elasticsearch and Redis (M4): engine families, per-engine design, decisions taken.
- yaggui (`SimonVanMello/yaggui`): reference for the themes (**Graphite** dark, **Paper** light), the `ui/` primitives and the tooling. Port from it rather than reinventing.

When this file and the spec disagree, this file wins for conventions and the spec wins for functional behavior.

## Stack

| Layer | Choice |
|---|---|
| Shell | Tauri 2 |
| Frontend | React 19, strict TypeScript, Vite, pnpm |
| State | Zustand (UI state), TanStack Query (metadata, result windows) |
| UI | CSS Modules + CSS variables (tokens), Radix UI for primitives |
| SQL editor | CodeMirror 6 (`@codemirror/lang-sql`; `@codemirror/lang-javascript` for the mongosh editor) |
| Grid, lists | In-house grid and lists on TanStack Virtual |
| Backend | Stable Rust (2024 edition), `tokio` |
| Drivers | `tokio-postgres` (+ `rustls`), `tiberius`, `mysql_async`, `rusqlite`, `mongodb` + `bson` (MongoDB, rustls), `redis` (Redis / Valkey, `tokio-comp` only), `hyper` + `hyper-util` (Elasticsearch / OpenSearch over HTTP/1.1, yadbe's own connector and TLS; no client crate) |
| Scripts | `rquickjs` (QuickJS-ng): the embedded JavaScript engine of mongosh scripts (M4-3), sandboxed, never a driver |
| Secrets | `keyring` (OS keychain) |
| Updates | `tauri-plugin-updater` (`rustls-tls` only), opt-in; its `reqwest` client also reads the manifest and downloads `.deb` / `.rpm` packages (`semver`, `sha2`) |
| Bindings | `tauri-specta`: TS types and commands **generated** from Rust, never written by hand |
| Persistence | SQLite (`rusqlite`) in the OS config folder |
| Tests | Vitest + Testing Library, Playwright (front on a mocked backend), `cargo test` against real engines |

Do not add a dependency outside this list without justifying it in the commit message (size, maintenance, alternative ruled out).

## Layout

```
src/                      Frontend
  app/                    Shell: window, title bar and tabs, layout, actions and shortcuts, errors, startup and restore (tabs/familyTabState.ts: the query of a collection or index tab saved with it; a key tab is saved as a table tab named after its key)
  features/<feature>/     One feature = components + hooks + styles + tests:
    connections/          Connection list model, dialog and forms (EngineFields: the fields of each engine family, DocumentConnectionFields + mongoModel.ts for MongoDB, SearchConnectionFields + searchModel.ts for Elasticsearch: one URL; SSH tunnel section; FamilyLayout: what connecting needs open, then the Environment / TLS / SSH tunnel / Advanced sections closed by default, their headers summed up by connectionSections.ts), password / SSH secret / host key prompts, connection chip, import (other tools' files) and export dialogs
    sidebar/              Sidebar views (Connections / History / Saved / Journal), the virtualized tree of connections + explorer (rows dispatched by engine family)
    explorer/             Explorer rows (pure tree building and filter; documentRows.ts: the document family's tree; searchRows.ts: the search family's: indices, data streams, aliases, templates, fields, settings), metadata queries, context menu, Script as, the shared catalog cache (catalogCache.ts: palette + autocomplete)
    query/                Query tab: SQL editor (CodeMirror), run / cancel, transactions, results area, files, danger guard, parameter prompt, formatter, hover cards and go to definition, plan tree
    grid/                 Data grid (results and table tabs), selection and copy formats, cell viewer
    documents/            Documents view: a virtualized, foldable tree of plain values (DocNode), copy value / path / document, an optional editing layer (changed / deleted / new documents marked, row menu, F2); reused by every document-like store
    document/             The document family (MongoDB): collection tab (filter, projection, sort, pages, counts), the mongosh editor (query tab of the family: ScriptConsole, ScriptEditor in CodeMirror's JavaScript mode, result / messages panes, error mark, status bar line, scriptStore + scriptActions), grid / documents switch, dangerous-operation confirmation (also mid-script, from `mongo-script-confirm`), Extended JSON → documents view (ejsonView.ts); edits (M4-4): pending model by `_id` (docEditModel.ts: field paths, whole-document replace, delete, new documents, typed values), grid overlay (docOverlay.ts, EditableDocumentGrid), documents-view marks and menus (EditableDocuments), per-tab store and actions (docEditStore.ts, docEditActions.ts), field and JSON editors (DocFormDialog), edit bar and read-only reasons (DocEditBar), apply / conflict / revert dialog (DocApplyDialog)
    table-data/           Table tab: pages, count, filter bar, sort, cell editors, pending changes, SQL preview, apply, conflict and revert dialogs, table export, foreign key navigation (peek, jump, referencing rows, lookup editor, back / forward trail)
    completion/           Editor autocomplete: SQL context analysis, suggestions, quoting, index over the shared catalog; the other families' consoles (M4-9): pure context + options per family (mongoshCompletion.ts + mongoshApi.ts, whose method lists a node test compares with `prelude.js`; searchCompletion.ts: Kibana syntax, endpoints, Query DSL keys, mapping fields; redisCompletion.ts: commands with their arity, key arguments), consoleCompletion.ts (the shared CodeMirror source), consoleProviders.ts (feeds them the explorer's cached metadata, read once when missing)
    palette/              Command palette (ThemePicker: the color themes, previewed as you move): fuzzy matcher, sources (actions, connections, objects, tabs, history); objects of the other families (M4-9): collections, indices, data streams, aliases from the explorer's own queries (useFamilyObjects, familyObjectItems) and scanned keys found by the backend (useKeyHits); actions that are SQL-only follow the capabilities (actionAvailability)
    preferences/          Preferences screen, schema and store (theme/: the color theme gallery with live preview, the light / dark slots, the swatches); user-facing settings are read with `usePreference` / `getPreference`
    export/               Export dialog, options, progress toasts (result or table source); JSON Lines (M4-9): whole documents for document and search results (exportDocuments.ts maps a grid result to the result that holds its documents)
    library/              Saved queries and snippets: Saved view, save dialog, snippet expansion, built-in snippets
    result-edit/          Editable query results: edit session over a result (table-tab machinery), footer status and read-only reasons
    activity/             Activity monitor tab: sessions and locks lists, who blocks whom, kill confirmation
    migrations/           EF Core migrations timeline (`__EFMigrationsHistory`)
    keyvalue/             Key-value family (Redis, Valkey): explorer rows (databases, MATCH pattern, key tree of the backend's SCAN index by delimiter, scan state, lazy key summaries), key tabs (header, string / collection / RedisJSON viewers), console (editor, replies, danger confirmation); edits (M4-6): pending model and grid overlay (kvEditModel.ts, kvOverlaySource.ts), per-tab store and actions, value forms (kvFormStore.ts + KvFormDialog, kvEditForms.ts), apply / conflict / revert dialog (KvApplyDialog), explorer menus and Ctrl+click marks (KvEditMenuItems, kvMarkStore.ts)
    search/               Search family (Elasticsearch, OpenSearch): index tab (query string or Query DSL, _source, sort, pages, counts; indexStore + indexActions, IndexControls), hits as grid or documents (HitsResults, jsonView.ts: plain JSON → documents view with exact numbers), the request console (SearchConsoleEditor in Kibana's syntax, answers strip, ResponseBody: hits / table / JSON tree / raw / text, searchConsoleStore + Actions, consoleText.ts: which lines a run takes, the server's error marked in the editor), danger confirmation; document edits (M4-8): pending model, hit references and read-only reasons (searchEditModel.ts), per-tab store and actions (searchEditStore.ts, searchEditActions.ts), row and document menus (HitMenuItems), the `_source` editor (DocEditorDialog), the edit strip (PendingDocsBar), apply / conflict / revert dialog (SearchApplyDialog)
    json/                 JsonEditor: every field where JSON is typed (document and key value forms, `_source`, the collection filter bar, Query DSL): CodeMirror, coloured, `{` `[` `"` closed as typed, indented blocks; single-line mode for filter bars (Enter submits); jsonLanguage.ts (tokenizer, indentation)
    tools/                Tool tabs (never saved): guard, toolbar controls, palette actions
    updates/              Opt-in update check (F-127): startup question and check, check on demand (palette, Preferences → About), the update dialog per install channel (updater progress and restart, .deb / .rpm command to copy, AUR command, release page), its store
    journal/              Change journal view (every engine family: SQL tables, key-value keys, document collections, search indices): search and filters, change set detail, revert entry point
    objects/              DDL tab, properties dialog, drop / truncate / rename confirmation, pins, inline rename
    import/               Data import wizard (file and format, column mapping, dry run and import)
    history/              History panel, search and filters, open / insert, clear
    statement-log/        Statement log panel
    notifications/        Notification center of the status bar (ported from yaggui's Activity center): every toast becomes an entry, dismissed or not, last 20, unread count
    changelog/            "What's new" dialog: the embedded CHANGELOG.md by release, grouped by kind, installed version marked
    statusbar/, toolbar/, welcome/   Bottom bar (run status, Ln/Col, version → What's new, notifications), query toolbar (QueryTabControls: per engine family, like app/tabs/QueryTabBody), welcome screen
    demo/                 The /#primitives page
  ipc/                    Backend access: generated bindings + Tauri client + mock client (mock/ per domain; mock/mongoshScript.ts: the handful of mongosh statements the mock runs, not an interpreter; mock/search.ts + searchData.ts: a mock Elasticsearch cluster whose documents are computed from their number; mock/searchEdit.ts: its document edits, an overlay with versions, and a scripted concurrent change; mock/documentEdit.ts: document edits with a scripted conflict); sqlEngines.ts (SqlEngine, isSqlEngine, sqlEntry: what SQL-only tables are keyed by)
  ui/                     Reusable primitives (Button, Menu, Dialog, Disclosure, Toast…); reveal.ts (focusField opens the closed Disclosure that holds a field); cspNonce.ts + editorCsp.ts (what injected styles and every CodeMirror editor need under the built app's CSP: the page nonce, typing over a selection kept off WebKit's own editing)
  theme/                  tokens.css (+ the Terminal interface style), graphite.css, paper.css, terminal.css (hand-tuned); palettes.ts (yaggui's catalogue, kept identical) → themeCss.ts → themes.generated.css (`pnpm themes`); catalog.ts (ids, families, fallback per mode); themeStore.ts (mode, theme of each mode, style, preview)
  i18n/                   fr.json, en.json
  test/                   Vitest setup
e2e/                      Playwright specs (mocked backend); overflow.ts + overflow.spec.ts: nothing leaves its box on any screen (YADBE_OVERFLOW_AUDIT=1: every size, report only); perf*.spec.ts run with playwright.perf.config.ts
scripts/                  check-case, P-01 startup and P-04 WebKitGTK measurements; release scripts (version.mjs, updater-manifest.mjs, updater-key.mjs, homebrew.mjs, aur.mjs; release.test.mjs runs them under Vitest)
.github/workflows/        ci.yml; release.yml (tag → installers + latest.json in a draft release), homebrew.yml and aur.yml (on a published release); docs/RELEASING.md
src-tauri/
  src/
    changelog.rs          CHANGELOG.md embedded and parsed (Keep a Changelog), ported from yaggui
    cli.rs                Command-line arguments (`yadbe <file.sql>`, `yadbe <url>`) → launch requests the front takes at startup (src/app/launch.ts)
    updates.rs            Update check and install (F-127, ported from yaggui): "configured" only with the updater public key, install channel (updater / .deb / .rpm / AUR / manual), manifest, Tauri updater, package download + SHA256SUMS check, the package manager command (shown, never run)
    commands/             Tauri handlers: thin, no logic (validation → service call → error mapping)
    db/                   value.rs (Value model), engine.rs (engines, families, capabilities: one profile per engine), driver.rs (Driver, Backend by family, Link + SqlConnection + DocumentConnection + KeyValueConnection + SearchConnection), document/ (the document family above its driver: order-keeping Json, typed operations DocOp, read-only allow-list and danger detection, canonical Extended JSON ↔ cells, explorer model and field sampling, MongoDB settings and URIs, edit.rs: document edits planned as one guarded operation each ($expr guards, type-exact), conflicts, inverses; shell.rs: Extended JSON as mongosh literals for previews and the journal), dialect.rs + edit_dialect.rs (SQL family only: quoting, paging, DML syntax), bound.rs (SQL builder with bound values), meta.rs + introspect.rs (introspection model), split.rs (statement splitter), classify.rs (read-only classifier), script.rs (Script as), ddl.rs + object_ops.rs + object_model.rs (DDL text, object statements, properties), params.rs (query parameters: scanner, binding), activity.rs (sessions, locks, kill), ef.rs (EF Core migrations), dotnet.rs (ADO.NET / EF Core connection strings), result_source.rs (plain one-table SELECT check for editable results), tls_identity.rs (client certificate and key), plan/ (plan model, one parser per engine, fixtures of real plans), config.rs + connstring.rs (connection definitions and strings), errors.rs (catalog)
      keyvalue/           Key-value family without a driver crate: reply model, redis-cli tokenizer, command display (secrets redacted), COMMAND INFO specs and the gate's verdicts (read-only, unsupported, dangerous), edit.rs (key edits planned as a checked WATCH / MULTI / EXEC transaction, conflicts, inverse change sets)
      search/             Search family above its driver: HTTP request / response (server error and its position), Kibana console syntax (console.rs), read-only allow-list and dangerous requests (classify.rs), server product / version / features (server.rs), hits and ES|QL / SQL tables as grid rows (hits.rs), explorer model and mapping flattening (meta.rs), connection settings (auth kind, URL path), document edits (edit.rs: guarded index / create / delete requests, write blocks and data streams from `_resolve/index`) over JSON that keeps numbers digit for digit (exact.rs)
      redact.rs           Secrets in the text of mongosh scripts and search requests before they reach the history (`db.auth()`, `pwd` / `password` fields, URL credentials)
      drivers/<engine>/   postgres, mssql, sqlite, mysql, mongodb, redis, elasticsearch: the only place a driver crate (or, for elasticsearch, hyper) is used
    session/              ConnectionManager, ConnectionSession, QueryRunner, ResultStore, MetaCache, statement log, history recording, TableDataService (table tabs: pages, counts, apply) + table_sql.rs / table_shape.rs, ReferenceService (references.rs: foreign key lookups), Library (library.rs: saved queries), journal.rs (change journal, reverts), result_edit.rs (editable query results), result_view.rs + result_agg.rs + decimal.rs (sort / filter view of a result, selection aggregates), meta_objects.rs (DDL, properties, object actions), meta_activity.rs (activity, kill, migrations), connection_string.rs (copy as .NET connection string), tunnel.rs (SSH tunnel of a session), document/ (the command gate every document operation goes through: read-only, danger, timeout, statement log; DocumentService: explorer, collection pages, counts, scripts; documents into the ResultStore; script/: the mongosh runtime: QuickJS on a thread per run (engine.rs), the mongosh API in JavaScript (prelude.js), its native calls as typed operations through the gate with confirmations mid-script (bridge.rs), shell command lines (shell.rs), limits, cancel and result draining (mod.rs); edit.rs: applies in one transaction on a replica set / sharded cluster, one by one on a standalone server, conflicts, journal and reverts), keyvalue/ (KeyValueService: the command gate every key-value command goes through, key scans and their sorted index (find_keys: the palette's and the console's key suggestions, no server round trip), key reads into the result store, consoles (command_hints: `COMMAND` for the completion); edit.rs: applies on an editing connection per database, journal and reverts, namespace deletion by batches), search/ (the request gate every search request goes through: read-only, danger with its measured effect, timeout, cancel by X-Opaque-Id through the task API, statement log / history; SearchService: explorer, index pages on a point in time or by from / size, counts, console runs; hits, tables and answers into the ResultStore; edit.rs: document edits applied one at a time with `if_seq_no` / `if_primary_term`, `refresh=wait_for`, journal and reverts)
    tunnel/               SSH tunnels (russh): hops, authentication, host key checks, the loopback listener drivers dial
    edit/                 Change set → EditPlanner → parameterized DML with original-value checks, SQL preview, inverse.rs (what reverts a change set)
    secrets/              Keychain access, Secret type
    store/                SQLite: connections, tabs, history, preferences, saved queries, SSH known hosts, change journal (entries of every family: `family` + `target_kind` (table, key, keys, namespace, collection, index), v12; documents since M4-4, search indices since M4-8), pinned objects
    export/               Streaming exports: sources (result, table), CSV / JSON / JSON Lines / SQL / Markdown / xlsx encoders (lines.rs: rows as objects, or whole documents: canonical / relaxed Extended JSON, a search hit's `_source`), the background job manager
    import/               Data import: streaming text / CSV / JSON readers, type conversion, plan, run, rejects file, job manager
    conn_import/          Connections from other tools (Azure Data Studio, DBeaver, pgpass, pg_service, SSMS) and yadbe's own file, without secrets
  examples/               export_bindings.rs (`pnpm bindings`)
  tests/                  Integration tests (common/, query_common/, conformance/) + fixture schema scripts (fixtures/)
  vendor/tiberius/        tiberius 0.13.0, pristine commit then yadbe's patches (PATCHES.md says which and why)
  vendor/russh/           russh 0.65.1, same scheme (per-channel flow control; PATCHES.md)
dev/                      compose.yml (test engines; redis and valkey for the key-value family; elasticsearch and opensearch for the search family, `search` profile), mtls.yml (throwaway servers that require a client certificate), tls-certs.sh, mssql.conf, mysql-init.sql, ssh-test.sh (throwaway sshd servers)
docs/                     SPEC.md, PLAN.md, RELEASING.md (release procedure, owner setup: updater key, secrets, tap, AUR, signing), validation/Mx.md (manual checklists), analysis/ (studies that precede a milestone)
```

## Commands

Created by task M0-1; keep this list up to date when scripts change.

```bash
pnpm dev            # Frontend alone in the browser, mocked backend (VITE_MOCK=1), port 1430; primitives page at /#primitives
pnpm tauri dev      # Full app (Vite on port 1420)
pnpm build          # Typecheck + production build of the frontend
pnpm check          # file name casing + ESLint + Prettier + typecheck + Vitest — must pass before any commit
pnpm test:ui        # Playwright on `pnpm dev` (mocked backend), captures in test-results/ (set PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH to reuse a preinstalled Chromium)
pnpm bindings       # Regenerates src/ipc/bindings.ts from Rust
pnpm themes         # Regenerates src/theme/themes.generated.css from palettes.ts (`pnpm check` fails when it is stale)
pnpm release:version <x.y.z>   # Sets the version in package.json, tauri.conf.json, Cargo.toml and Cargo.lock, turns `Unreleased` of CHANGELOG.md into it; then tag vX.Y.Z (docs/RELEASING.md)
node scripts/updater-key.mjs src-tauri/tauri.conf.json   # Checks the updater public key (key ID E68481A0083FFC42; docs/RELEASING.md)
pnpm tauri build    # Installers of this OS in src-tauri/target/release/bundle (Linux: deb, rpm, AppImage); add --config '{"bundle":{"createUpdaterArtifacts":true}}' with TAURI_SIGNING_PRIVATE_KEY(_PASSWORD) set for the signed updater bundles
cd src-tauri && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test
dev/tls-certs.sh    # Throwaway CA + `localhost` server certificate in dev/certs/ (git-ignored), for the TLS tests and compose
docker compose -f dev/compose.yml up -d   # PostgreSQL (TLS on), SQL Server, MySQL, MongoDB (replica set 57017, standalone 57018) for integration tests; URLs to export in the file's header
cd src-tauri && YADBE_TEST_PG_URL=postgres://user:pw@localhost:5432/db YADBE_TEST_PG_CA=../dev/certs/ca.crt cargo test --test postgres   # unset: tests print SKIPPED
cd src-tauri && YADBE_TEST_MSSQL_URL='sqlserver://localhost:51433;database=master;user=sa;password=Yadbe-test-pw1;trustServerCertificate=true' YADBE_TEST_MSSQL_CA=../dev/certs/ca.crt cargo test --test query_mssql --test introspection   # SQL Server (compose service); the CA test needs the compose TLS certificate, unset: SKIPPED
YADBE_CONFIG_DIR=<dir> pnpm tauri dev   # App database (yadbe.db) in another folder than the OS config one
cd src-tauri && YADBE_TEST_PG_URL=… cargo test --release --test introspection p02 -- --ignored --nocapture   # P-02: introspection on a 500-table and a 10k-object schema
xvfb-run pnpm tauri dev   # Run the real app in a headless container
pnpm tauri build --debug --no-bundle   # Built front + CSP with nonces (absent under `tauri dev`): check every new screen with this binary. A lib that injects <style> must receive the page nonce (src/ui/cspNonce.ts); a CodeMirror editor takes `cspSafeEditor()` (src/ui/editorCsp.ts).
cd src-tauri && cargo test --release --test history_bench p08 -- --ignored --nocapture   # P-08: history search over 100k entries
pnpm perf:startup   # P-01 on the release binary (`pnpm tauri build --no-bundle` first; headless Linux: xvfb-run -a pnpm perf:startup)
pnpm perf:tabs      # P-07 on a production build of the front (mock): three query tabs and two table tabs, CPU ×1 and ×4
pnpm perf:grid      # P-04 on Chromium: scrolling 100k × 50 on the mock (production build), CPU ×1 and ×4
YADBE_TEST_PG_URL=… pnpm perf:grid:webkit [--binary …]   # P-04 in the real app through tauri-driver (start it with WEBKIT_DISABLE_COMPOSITING_MODE=1 under Xvfb)
pnpm perf:palette   # P-06: palette search over 10 000 objects on the mock (production build), CPU ×1 and ×4
pnpm perf:completion  # P-05: autocomplete source over a 10 000-object catalog on the mock, CPU ×1 and ×4
pnpm tauri build --bundles deb   # P-10: installer size (Linux .deb; macOS / Windows bundles on their OS)
cd src-tauri && YADBE_TEST_PG_URL=… YADBE_TEST_MSSQL_URL=… cargo test --test table_data --test export   # table browsing / edit plans on the three engines, exports
cd src-tauri && YADBE_TEST_MYSQL_URL=mysql://yadbe:yadbe-test-pw@localhost:53306/yadbe_test YADBE_TEST_MYSQL_CA=../dev/certs/ca.crt cargo test --test query_mysql --test introspection --test table_data --test export   # MySQL (compose service; `up -d -V mysql` the first time so the init grants run); P-02: `p02_mysql`
cd src-tauri && YADBE_TEST_PG_URL=… YADBE_TEST_MSSQL_URL=… YADBE_TEST_MYSQL_URL=… cargo test --test references   # foreign key lookups (SQLite always runs)
cd src-tauri && YADBE_TEST_PG_URL=… YADBE_TEST_MSSQL_URL=… YADBE_TEST_MYSQL_URL=… cargo test --test change_journal --test result_edit --test objects --test query_tools --test import --test activity --test ef_core   # optimistic concurrency and journal, editable query results, activity monitor and EF Core, object DDL and actions, parameters and plans, data import (SQLite always runs)
cd src-tauri && YADBE_BENCH_ROWS=1000000 cargo test --release --test import throughput -- --ignored --nocapture   # import throughput per engine; `large_file` instead for the 1 GiB file (about 2.5 GB of disk)
cd src-tauri && YADBE_TEST_PG_URL=… YADBE_TEST_MSSQL_URL=… YADBE_TEST_MYSQL_URL=… cargo test --test result_tools --test export_formats --test timeouts   # result sort / filter / aggregates, SQL / Markdown / xlsx exports, statement timeout and keep-alive
docker compose -f dev/compose.yml up -d mongo mongo-standalone   # MongoDB only: a single-node replica set (57017, initiated by its healthcheck) and a standalone server with auth and TLS allowed (57018)
cd src-tauri && YADBE_TEST_MONGO_URL='mongodb://localhost:57017/?replicaSet=rs0' YADBE_TEST_MONGO_STANDALONE_URL='mongodb://yadbe:yadbe-test-pw@localhost:57018/?authSource=admin' YADBE_TEST_MONGO_CA=../dev/certs/ca.crt cargo test --test document --test mongosh --test document_edit --test document_export   # document family conformance (types, paging, sampling, gate, cancel, timeout, TLS), the mongosh runtime's (API, BSON round trips, shell commands, sandbox, limits, read-only and confirmations mid-script, error positions) and edits (every operation against the resulting documents, type-exact guards, conflicts, transaction abort, standalone stop, transient errors, journal and revert) and the JSON Lines export of documents (written whole, read back equal); unset: SKIPPED
docker compose -p yadbe-mtls -f dev/mtls.yml up -d   # PostgreSQL 55433, MySQL 53307 and MongoDB 57019 requiring a client certificate; then `cargo test --test tls_client_cert` with the variables of the file's header (unset: SKIPPED)
dev/ssh-test.sh [dir]   # Throwaway OpenSSH servers (tunnel 2222, jump host 2223, no forwarding 2224) + ssh-agent; needs openssh-server and root; `dev/ssh-test.sh stop [dir]`
cd src-tauri && YADBE_TEST_SSH_DIR=/tmp/yadbe-sshd YADBE_TEST_PG_URL=… YADBE_TEST_PG_CA=… [YADBE_TEST_MSSQL_URL=… YADBE_TEST_MYSQL_URL=… YADBE_TEST_MYSQL_CA=… YADBE_TEST_ES_URL=… YADBE_TEST_ES_CA=…] cargo test --test ssh_tunnel   # SSH tunnels on every engine set (Elasticsearch: writes, pages past 10 000, one SSH connection for the HTTP pool, server-side cancel, reconnect after a drop) (unset: SKIPPED; YADBE_TEST_SSH_PORT defaults to 2222)
cd src-tauri && YADBE_TEST_PG_URL=… cargo test --release --test table_data p_table_export -- --ignored --nocapture   # table export of 1M rows (keyset paging)
pnpm screenshots    # README screenshots (docs/assets/*.png) on the mocked backend; quantize the PNGs afterwards (ImageMagick, 128 colours)
pnpm perf:explorer  # Explorer tree on the mock: first level with 500 tables, scroll, filter (at once and a key at a time) on 10k objects (YADBE_PERF_PORT / YADBE_MOCK_PORT when the default port is taken)
cd src-tauri && YADBE_TEST_PG_URL=… cargo test --release --test query_postgres p03 -- --ignored --nocapture   # P-03: query sent → first 500-row window readable, 1M rows
docker compose -f dev/compose.yml up -d redis valkey redis-open   # Redis 8 (RedisJSON, TLS on 56380) and Valkey 8 with an ACL user, a Redis without a password (56382); URLs in the file's header
cd src-tauri && YADBE_TEST_REDIS_URL=redis://yadbe:yadbe-test-pw@localhost:56379/0 YADBE_TEST_VALKEY_URL=redis://yadbe:yadbe-test-pw@localhost:56381/0 YADBE_TEST_REDIS_TLS_URL=rediss://yadbe:yadbe-test-pw@localhost:56380/0 YADBE_TEST_REDIS_CA=../dev/certs/ca.crt YADBE_TEST_REDIS_OPEN_URL=redis://localhost:56382/0 cargo test --test keyvalue --test keyvalue_edit   # key-value conformance and edits (every edit kind, conflicts, journal and revert, 100k-key namespace delete) on Redis and Valkey (unset: SKIPPED); `p_keyvalue_1m -- --ignored --nocapture`: explorer on 1M keys
docker compose -f dev/compose.yml up -d elasticsearch opensearch   # Elasticsearch 9.1 (HTTPS with the dev CA, user elastic) and OpenSearch 2.19 (plain HTTP), ~1 GB of RAM each: start them on demand, one after the other on a small machine
cd src-tauri && YADBE_TEST_ES_URL=https://elastic:yadbe-test-pw@localhost:59200 YADBE_TEST_ES_CA=../dev/certs/ca.crt YADBE_TEST_OPENSEARCH_URL=http://localhost:59201 cargo test --test search --test search_edit   # search family conformance (types, pages past 10 000, sort, counts, explorer, console, gate, cancel, timeout, TLS, auth kinds) and document edits (replace / create / delete checked on the index, conflicts, routing, exact numbers, stop at first failure, journal and revert, read-only, data streams, write blocks); unset: SKIPPED
```

`cargo build` / `cargo test` (debug or `--release`) rewrite `src-tauri/target/<profile>/yadbe` without the bundled frontend (it then loads `http://localhost:1420`): run `pnpm tauri build [--debug] --no-bundle` again before launching or measuring that binary.

Driving the real app (WebKitGTK) on Linux, e.g. to check a change end to end: `apt-get install webkit2gtk-driver`, `cargo install tauri-driver --locked`, start `Xvfb :99` and `DISPLAY=:99 YADBE_CONFIG_DIR=<dir> tauri-driver`, then speak W3C WebDriver to `http://127.0.0.1:4444` with the capability `{"tauri:options": {"application": "src-tauri/target/debug/yadbe"}}` (see `docs/validation/M0.md`, "How M0 was checked on Linux", and `docs/validation/M1.md`, `M2.md`, `M3.md`). Under Xvfb, `WEBKIT_DISABLE_COMPOSITING_MODE=1` makes WebKitGTK render much faster; GTK native dialogs can be driven with `xdotool` (`windowfocus --sync` on the dialog, Ctrl+A, type the path, Return). WebKitWebDriver sends no pointer events, ignores CSS transforms when it computes an element's center and drops Shift for `> : _`: `docs/validation/M3.md` (section 4) has the workarounds. `dev/certs` is git-ignored: copy it into a worktree before starting `dev/mtls.yml` from there. Use a fresh `YADBE_CONFIG_DIR` for measurements: saved preferences (result caps, fonts) change what the scripts see.

## Architecture rules (non-negotiable)

1. **Drivers stay behind the `Driver` trait.** No driver crate (`tokio_postgres`, `tiberius`, `mysql_async`, `rusqlite` for user databases) outside `db/drivers/<engine>/`. Engine differences are expressed by the engine's family and capabilities (`db/engine.rs`) and, inside the SQL family, by its `Dialect`; never by `match engine` in services or in the frontend. Dispatching on the family happens in the session and command layers (`Backend`) and at the front's seams (query tab, explorer, connection form); a SQL service refuses another family with `sqlOnly`.
2. **Values are bound, identifiers are quoted.** SQL generated by yadbe (edits, filters, metadata) passes values as parameters and quotes identifiers through the dialect. Never concatenate a value into SQL. Outside SQL (M4), a value yadbe sends is always a structured argument (BSON document, JSON body, RESP argument), never text spliced into a command.
3. **User SQL is sent as written.** No rewriting of what the user typed; the same holds for the scripts, requests and commands of the other engine families. The only SQL yadbe authors is metadata queries, table browsing and edit plans.
4. **Secrets live in the keychain only**, through `secrets/`. Never in SQLite, logs, history, error messages, events or any payload sent to the frontend. The `Secret` type is not `Serialize`, has a redacted `Debug`, and is zeroized on drop. Connection strings are redacted before being logged.
5. **Every statement yadbe runs on its own is recorded** in the statement log (SQL, duration, outcome). Every statement the user runs is recorded in the history.
6. **Typed errors**: Rust errors are a serialized enum (`code`, FR/EN `message`, suggested `action`), never a raw `String` sent to the front. Known driver errors go through the catalog in `db/errors.rs`.
7. **The UI never blocks**: every database call is asynchronous, reports progress through Tauri events and is cancellable with the engine's native mechanism.
8. **Rows stay in the backend.** Results live in the `ResultStore`; the frontend reads windows of 500 rows as flat arrays. Decimals, 64-bit integers and timestamps cross the IPC as strings (no precision loss).
9. **The front only talks to the backend through `src/ipc`.** No direct `invoke` in components. The mock client implements every command, so `pnpm dev` and `pnpm test:ui` work without Tauri or a database.
10. **Data changes are previewable and atomic**: edits are buffered, shown as SQL, applied in one transaction, and each `UPDATE` / `DELETE` must affect exactly one row. Where the server has no multi-statement transaction (a standalone MongoDB, Elasticsearch), changes are applied one by one, each checked, stopping at the first failure, and the preview says so and why. Read-only connections are enforced in the backend. Dangerous statements are confirmed with their concrete effect.

## Code conventions

- **Language**: code, identifiers, comments, commit messages and docs in English. UI text always goes through i18n, with FR and EN provided together.
- **TypeScript**: `strict`, no `any` (nor `as any`), no unjustified `!`. Function components, one component per file, `PascalCase.tsx` naming, hooks as `useXxx.ts`.
- **File names**: never two files in the same folder that differ only by case. `pnpm check` enforces it.
- **Styles**: no hard-coded color, size or radius in a component; only the tokens of `src/theme/tokens.css`. Both themes must stay correct in every change.
- **Rust**: `thiserror` for errors, no `unwrap()`/`expect()` outside tests and documented invariants, `tracing` for logs. Clippy without warnings.
- **Comments**: only for the non-obvious *why*.
- **Performance**: virtualize any list that can exceed ~200 items; targeted TanStack Query invalidation; measure before optimizing, and give the measurements in the commit message when the task touches a `P-xx` target.

## Tests

- Every driver passes the shared conformance suite (types, scripts, cancellation, error positions, introspection, edit plans) against a real engine.
- Integration tests read `YADBE_TEST_PG_URL`, `YADBE_TEST_MSSQL_URL`, `YADBE_TEST_MYSQL_URL`, `YADBE_TEST_MONGO_URL`, `YADBE_TEST_MONGO_STANDALONE_URL`, `YADBE_TEST_REDIS_URL`, `YADBE_TEST_VALKEY_URL`, `YADBE_TEST_ES_URL`, `YADBE_TEST_OPENSEARCH_URL`; SQLite always runs. A missing engine skips the test with a printed notice.
- Every generated-DML path has a test that checks the resulting database state.
- Fixture schemas are created by script (`src-tauri/tests/fixtures/`), never committed as database files.
- Non-trivial front logic (stores, statement splitting, connection-string parsing, grid math): Vitest. Screens: at least one Playwright capture per new screen or visual state, in both themes.
- Tests never touch the real OS keychain: `secrets/` has an in-memory backend for tests.

## Agent workflow

- A **master session** owns `docs/PLAN.md`: it breaks the work down, starts one **sub-session per task** with the model and effort of the plan's *Session* column, reviews the result, runs the checks and updates the task status.
- No pull request for now: a task is one or more commits on the development branch. Parallel sub-sessions work in separate git worktrees and are merged by the master session.
- Commits follow Conventional Commits (`feat(grid): …`, `fix(ipc): …`) and mention the task ID in the body.
- A task whose IPC contract others depend on commits the contract first (Rust types, generated bindings, mock implementation).
- Stay within the task's scope. If something else is needed, report it to the master session instead of doing it.
- If a decision is covered neither by this file nor by the spec, take the simplest option that respects the rules above and say so in the commit message and the final report.
- Screenshots go to `test-results/` (not committed).

### Definition of done

1. The task's acceptance criteria are met.
2. `pnpm check`, `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings` and `cargo test` pass.
3. The app starts (`xvfb-run pnpm tauri dev`, or at least `cargo build` + `pnpm build`) and new screens are checked with Playwright captures in both themes.
4. Final report to the master session: what was done, covered requirements (`F-xxx`), decisions taken, measurements, what could not be verified, follow-ups.
5. `docs/PLAN.md` updated (task status).
