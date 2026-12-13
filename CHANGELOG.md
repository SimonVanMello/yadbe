# Changelog

Notable changes of each yadbe release. The app shows this file in its "What's new" view; keep the
entries short and written for users.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the versions
[Semantic Versioning](https://semver.org/). Sections: `Added`, `Changed`, `Deprecated`, `Removed`,
`Fixed`, `Security`. `pnpm release:version <x.y.z>` turns `Unreleased` into the new version.

## [Unreleased]

## [0.5.0] - 2026-12-13

### Added

- Notifications in the status bar: the bell lists the last notifications of the session, toasts
  already dismissed included, with a count of the new ones.
- The version in the status bar opens “What’s new”, the changes of each version (also in the
  command palette and Preferences → About).
- Drag a connection into a folder of the sidebar.

### Fixed

- A long tab name (a Redis key, a table) no longer spills over the next tabs: it is cut short with
  an ellipsis, and every tab keeps the same width.
- The tab strips of the result panes and long error messages stay inside their boxes.

## [0.4.1] - 2026-12-08

### Added

- Choose the databases and schemas the explorer shows, per connection.

### Fixed

- Connecting to a Redis server that has no password.

## [0.3.0] - 2026-11-26

### Added

- Collection and index tabs export every document their query finds, and whole collections and
  indices can be exported from the explorer.
- Saved queries know their engine family, in the Saved view, the save dialog and the palette.
- Each history entry is coloured in the syntax of its engine.

### Fixed

- `Cmd+Q` on macOS asks before closing tabs with unsaved changes, and the window closes again.
- The toolbars of collection, index and key tabs fit on one row.
- Consistent wording across engine families (plurals, numbers, notifications, journal).

## [0.2.0] - 2026-11-17

### Added

- The color theme catalogue of yaggui: a gallery with a live preview, and a theme picker in the
  command palette.
- JSON fields close brackets as you type and colour their syntax.
- `Mod+R` and `F5` run the query again, also in collection and index tabs, and read a key tab's
  key again.

### Fixed

- No gap inside the Run and Explain split buttons.

## [0.1.0] - 2026-11-17

### Added

- First public release: PostgreSQL, SQL Server, MySQL, SQLite, MongoDB, Redis / Valkey and
  Elasticsearch / OpenSearch in one explorer, with SSH tunnels and secrets in the OS keychain.
- SQL editor with autocomplete, formatting, parameters and plans; virtualized results grid;
  table browsing and editing with a SQL preview and a change journal.
- Opt-in update check at startup, from the command palette and from Preferences.

[Unreleased]: https://github.com/SimonVanMello/yadbe/compare/v0.5.0...HEAD
[0.5.0]: https://github.com/SimonVanMello/yadbe/compare/v0.4.1...v0.5.0
[0.4.1]: https://github.com/SimonVanMello/yadbe/compare/v0.3.0...v0.4.1
[0.3.0]: https://github.com/SimonVanMello/yadbe/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/SimonVanMello/yadbe/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/SimonVanMello/yadbe/releases/tag/v0.1.0
