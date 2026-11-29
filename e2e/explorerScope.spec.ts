import { expect, test, type Locator, type Page } from '@playwright/test';

/** The databases and schemas a connection's explorer shows, chosen in its form. */

const THEMES = [
  { name: 'graphite', colorScheme: 'dark' },
  { name: 'paper', colorScheme: 'light' },
] as const;

async function capture(page: Page, theme: string, state: string) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: test.info().outputPath(`explorer-scope-${state}-${theme}.png`),
    animations: 'disabled',
  });
}

const tree = (page: Page) => page.getByRole('tree', { name: 'Connections' });
const item = (page: Page, name: string | RegExp) => tree(page).getByRole('treeitem', { name });

async function expand(row: Locator) {
  await expect(row).toBeVisible();
  if ((await row.getAttribute('aria-expanded')) === 'false') {
    await row.locator('span').first().click();
  }
  await expect(row).toHaveAttribute('aria-expanded', 'true');
}

async function editLocalPostgres(page: Page) {
  await item(page, /^local postgres,/).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Edit…' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}

for (const { name, colorScheme } of THEMES) {
  test.describe(`${name} theme`, () => {
    test.use({ colorScheme, locale: 'en-US', viewport: { width: 1280, height: 1000 } });

    test.beforeEach(async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('html')).toHaveAttribute('data-theme', name);
      await expect(item(page, /^local postgres,/)).toBeVisible();
    });

    test('chooses the databases and schemas the explorer shows', async ({ page }) => {
      let dialog = await editLocalPostgres(page);
      const section = dialog.getByRole('button', { name: /^Explorer/ });
      await expect(section).toContainText('All databases and schemas');
      await section.click();
      await dialog.getByRole('button', { name: 'List the databases' }).click();
      const list = dialog.getByTestId('scope-list');
      await expect(list.getByRole('checkbox', { name: /^app_dev/ })).toBeChecked();
      await expect(dialog.getByText('4 of 4 databases shown')).toBeVisible();
      await capture(page, name, 'listed');

      // Hide a database, then choose the schemas of the one the connection opens on.
      await list.getByRole('checkbox', { name: /^postgres/ }).uncheck();
      await dialog.getByRole('button', { name: 'Show the schemas of app_dev' }).click();
      await list.getByRole('checkbox', { name: 'analytics', exact: true }).uncheck();
      await expect(list.getByRole('checkbox', { name: /^app_dev/ })).toHaveJSProperty(
        'indeterminate',
        true,
      );
      await expect(dialog.getByText('3 of 4 databases shown')).toBeVisible();
      await expect(section).toContainText('3 databases · schemas chosen in 1 database');
      await capture(page, name, 'chosen');
      await dialog.getByRole('button', { name: 'Save' }).click();
      await expect(dialog).toBeHidden();

      // The explorer follows the choice.
      await item(page, /^local postgres,/).dblclick();
      await expect(item(page, /^local postgres,/)).toHaveAccessibleName(/Connected/);
      await expand(item(page, /^app_dev$/));
      await expect(item(page, /^sales$/)).toBeVisible();
      await expect(item(page, /^analytics$/)).toHaveCount(0);
      await expect(item(page, /^postgres$/)).toHaveCount(0);
      await capture(page, name, 'explorer');

      // Reopened, the form keeps the choice; "Show everything" goes back to all.
      dialog = await editLocalPostgres(page);
      await expect(dialog.getByRole('button', { name: /^Explorer/ })).toContainText('3 databases');
      await dialog.getByRole('button', { name: /^Explorer/ }).click();
      await dialog.getByTestId('scope-reset').click();
      await expect(dialog.getByRole('button', { name: /^Explorer/ })).toContainText(
        'All databases and schemas',
      );
      await dialog.getByRole('button', { name: 'Save' }).click();
      await expect(dialog).toBeHidden();
      await expect(item(page, /^postgres$/)).toBeVisible();
    });
  });
}
