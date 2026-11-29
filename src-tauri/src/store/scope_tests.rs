//! v15: the explorer scope of a SQL connection.

use super::*;
use crate::db::config::{ExplorerScope, ScopeSchemas, sample_definition};

#[test]
fn an_explorer_scope_round_trips_and_an_update_clears_it() {
    let store = Store::open_in_memory().expect("store");
    let mut pg = sample_definition(Engine::Postgres);
    let scope = ExplorerScope {
        databases: Some(vec!["shop".into(), "hr".into()]),
        schemas: vec![ScopeSchemas {
            database: "shop".into(),
            schemas: vec!["sales".into()],
        }],
    };
    pg.explorer_scope = Some(scope.clone());
    let saved = store
        .create_connection(&pg.normalized().expect("valid"))
        .expect("save");
    let read = store.connection(&saved.id).expect("read");
    assert_eq!(read.definition.explorer_scope, Some(scope));

    let mut edited = read.definition.clone();
    edited.explorer_scope = None;
    store
        .update_connection(&saved.id, &edited.normalized().expect("valid"))
        .expect("update");
    assert_eq!(
        store
            .connection(&saved.id)
            .expect("read")
            .definition
            .explorer_scope,
        None
    );
}

#[test]
fn connections_saved_before_v15_show_everything() {
    let dir = tempfile::tempdir().expect("tempdir");
    let path = dir.path().join(DB_FILE);
    {
        let mut conn = Connection::open(&path).expect("open");
        migrations::apply_through(&mut conn, 14).expect("v14");
        conn.execute(
            "INSERT INTO connections (id, name, engine, position, host, auth, tls_mode, created_at,
                updated_at) VALUES ('c1', 'old', 'postgres', 0, 'db', 'password', 'prefer', 1, 1)",
            [],
        )
        .expect("insert");
    }
    let store = Store::open(&path).expect("reopen");
    assert_eq!(
        store
            .connection("c1")
            .expect("read")
            .definition
            .explorer_scope,
        None
    );
}
