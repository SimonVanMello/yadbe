import { expect, test, type Page } from '@playwright/test';

/** Status bar: the notifications of the session, the version that opens "What's new". */

const THEMES = [
  { name: 'graphite', colorScheme: 'dark' },
  { name: 'paper', colorScheme: 'light' },
] as const;

async function capture(page: Page, theme: string, state: string) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: test.info().outputPath(`statusbar-${state}-${theme}.png`),
    animations: 'disabled',
  });
}

const connection = (page: Page) =>
  page
    .getByRole('tree', { name: 'Connections' })
    .getByRole('treeitem', { name: /^local postgres,/ });

for (const { name: theme, colorScheme } of THEMES) {
  test.describe(`${theme} theme`, () => {
    test.use({ colorScheme, locale: 'en-US', viewport: { width: 1440, height: 900 } });

    test.beforeEach(async ({ page, context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await page.goto('/');
      await expect(connection(page)).toBeVisible();
    });

    test('notifications: a dismissed toast stays listed, with an unread count', async ({
      page,
    }) => {
      const bell = page.getByRole('button', { name: 'Notifications', exact: true });
      await expect(bell).toBeVisible();
      await bell.click();
      await expect(page.getByText('No notifications yet')).toBeVisible();
      await page.keyboard.press('Escape');

      await connection(page).dblclick();
      await expect(connection(page)).toHaveAccessibleName(/Connected/);
      await connection(page).click({ button: 'right' });
      await page.getByRole('menuitem', { name: 'Copy as' }).click();
      await page.getByRole('menuitem', { name: 'ADO.NET connection string', exact: true }).click();
      const toastText = page.getByText('ADO.NET connection string copied', { exact: true });
      await expect(toastText).toBeVisible();
      await page
        .locator('li', { hasText: 'ADO.NET connection string copied' })
        .getByRole('button', { name: 'Close' })
        .click();
      await expect(toastText).toBeHidden();

      const unread = page.getByRole('button', { name: 'Notifications, 1 new' });
      await expect(unread).toBeVisible();
      await unread.click();
      const list = page.getByRole('list', { name: 'Last notifications' });
      await expect(list.getByText('ADO.NET connection string copied')).toBeVisible();
      await expect(list.getByText(/^local postgres · /)).toBeVisible();
      await capture(page, theme, 'notifications');
      await page.keyboard.press('Escape');
      await expect(page.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible();
    });

    test('the version opens what is new, on the installed release', async ({ page }) => {
      await page.getByRole('button', { name: 'yadbe 0.1.0' }).click();
      const dialog = page.getByRole('dialog', { name: "What's new" });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText('yadbe 0.1.0 is installed.', { exact: false })).toBeVisible();
      await expect(dialog.getByRole('region', { name: '0.1.0' })).toContainText('Installed');
      await expect(dialog.getByRole('heading', { name: 'Unreleased' })).toBeVisible();
      await capture(page, theme, 'changelog');
      await dialog.getByRole('button', { name: 'Close' }).last().click();
      await expect(dialog).toBeHidden();
    });
  });
}
