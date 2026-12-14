import type { ChangelogRelease } from '../bindings';

/** Shaped like the embedded `CHANGELOG.md`: an unreleased section, then versions newest first. */
export const mockChangelog: ChangelogRelease[] = [
  {
    version: null,
    date: null,
    entries: [
      {
        kind: 'feature',
        text: 'Notifications in the status bar: the bell lists the last notifications of the session.',
      },
      { kind: 'feature', text: 'The version in the status bar opens What’s new.' },
      {
        kind: 'fix',
        text: 'A long tab name no longer spills over the next tabs: it is cut short with an ellipsis.',
      },
    ],
  },
  {
    version: '0.4.1',
    date: '2026-12-08',
    entries: [
      {
        kind: 'feature',
        text: 'Choose the databases and schemas the explorer shows, per connection.',
      },
      { kind: 'fix', text: 'Connecting to a Redis server that has no password.' },
    ],
  },
  {
    version: '0.1.0',
    date: '2026-11-17',
    entries: [
      { kind: 'feature', text: 'First public release.' },
      { kind: 'feature', text: '`Mod+R` and `F5` run the query again.' },
      { kind: 'other', text: 'Secrets live in the OS keychain only.' },
    ],
  },
];
