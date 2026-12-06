import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function enterGuestDemo(page: Page) {
  await page.goto('/login');
  const guestBtn = page.locator('#guest-login-btn');
  await expect(guestBtn).toBeVisible();
  await expect(guestBtn).toContainText('Guest Login');
  await guestBtn.click();
  await page.waitForURL('**/dashboard', { timeout: 15_000 });
  await expect(page.getByText('Remaining This Month', { exact: false }).first()).toBeVisible();
}

test.describe('SpendDeck Production E2E & Accessibility Suite', () => {
  test('Guest login starts clean, logs Chai, and persists locally across reload', async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await enterGuestDemo(page);

    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toContain('NaN');
    expect(bodyText).not.toContain('undefined');
    expect(bodyText).not.toContain('Alex Sharma');
    expect(bodyText).not.toContain('1,445');

    // Fast-log Chai preset (₹15) on dashboard
    const chaiButton = page.getByRole('button', { name: /Chai/i }).first();
    await expect(chaiButton).toBeVisible();
    await chaiButton.click();

    await expect(page.locator('body')).toContainText('15');

    // Reload and confirm IndexedDB/Guest persistence retains ₹15 spend without NaN
    await page.reload();
    await page.waitForURL('**/dashboard');
    await expect(page.locator('body')).not.toContainText('NaN');
    await expect(page.locator('body')).toContainText('15');

    expect(pageErrors).toEqual([]);
    expect(consoleErrors.filter((e) => !e.includes('favicon'))).toEqual([]);
  });

  test('All core routes render cleanly without broken links, NaN, or double-plus labels', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await enterGuestDemo(page);

    const routes = [
      '/transactions',
      '/expenses',
      '/analytics',
      '/accounts',
      '/savings',
      '/goals',
      '/scheduled',
      '/calendar',
      '/tags',
      '/custom',
      '/split',
      '/more',
      '/settings',
      '/settings/preferences',
      '/settings/limits',
      '/settings/export',
      '/settings/import',
      '/settings/categories',
    ];

    for (const route of routes) {
      await page.goto(route);
      await page.waitForLoadState('domcontentloaded');
      const text = await page.locator('body').innerText();
      expect(text, `Route ${route} should not render NaN`).not.toContain('NaN');
      expect(text, `Route ${route} should not 404`).not.toContain('This page could not be found');

      if (route === '/scheduled') {
        expect(text).not.toContain('+ + Add');
        await expect(page.getByRole('button', { name: 'Add Commitment or Bill' })).toContainText('Add Bill / Due');
      }

      if (route === '/accounts' || route === '/savings') {
        await expect(page.getByRole('heading', { name: 'Savings & Accounts' })).toBeVisible();
        await expect(page.locator('body')).not.toContainText('Wallets');
      }

      if (route === '/analytics') {
        await expect(page.locator('svg').first()).toBeVisible();
      }

      if (route === '/expenses' || route === '/settings/limits') {
        await expect(page.getByRole('heading', { name: 'Budgets', exact: true })).toBeVisible();
      }

      if (route === '/custom') {
        await expect(page.getByRole('heading', { name: 'Activity', exact: true })).toBeVisible();
      }
    }

    expect(pageErrors).toEqual([]);
  });

  test('Modal Escape dismissal and mobile responsive viewport check', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await enterGuestDemo(page);

    // Check zero horizontal overflow on mobile
    const overflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(overflow).toBe(false);

    // Open Add Expense modal via mobile FAB and dismiss with Escape
    const fab = page.getByRole('button', { name: 'Add Expense' }).first();
    await expect(fab).toBeVisible();
    await fab.click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });

  test('WCAG AA automated accessibility check via Axe across primary routes', async ({ page }) => {
    await page.goto('/login');
    await expect(page.locator('#guest-login-btn')).toBeVisible();
    await page.waitForTimeout(700);
    const loginResults = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();
    const loginCritical = loginResults.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
    expect(loginCritical, `Login WCAG violations: ${JSON.stringify(loginCritical)}`).toEqual([]);

    await enterGuestDemo(page);

    for (const route of ['/dashboard', '/analytics', '/expenses', '/transactions', '/split', '/settings']) {
      await page.goto(route);
      await page.waitForLoadState('domcontentloaded');
      await page.waitForTimeout(500);
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa'])
        .analyze();
      const serious = results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
      expect(serious, `Route ${route} WCAG violations: ${JSON.stringify(serious)}`).toEqual([]);
    }
  });

  test('Guest demo sign-out cleanly returns to /login without bouncing back', async ({ page }) => {
    await enterGuestDemo(page);

    const profileBtn = page.getByRole('button', { name: 'Open user profile menu' });
    await expect(profileBtn).toBeVisible();
    await profileBtn.click();

    const signOutBtn = page.getByRole('button', { name: /Sign Out/i });
    await expect(signOutBtn).toBeVisible();
    await signOutBtn.click();

    await page.waitForURL('**/login', { timeout: 15_000 });
    await expect(page.locator('#guest-login-btn')).toBeVisible();
  });

  test('Theme Studio renders 20 self-themed specimen cards with hover preview and switching', async ({ page }) => {
    await enterGuestDemo(page);
    await page.goto('/settings');

    await expect(page.getByText('App Preferences & Haptics')).toHaveCount(0);
    const themeToggle = page.getByRole('button', { name: /Theme Studio/i });
    await expect(themeToggle).toHaveAttribute('aria-expanded', 'false');
    await themeToggle.click();
    await expect(themeToggle).toHaveAttribute('aria-expanded', 'true');

    const porcelainCard = page.locator('[data-theme-card="light"]');
    const warmPaperCard = page.locator('[data-theme-card="atelier-paper"]');
    const pitchBlackCard = page.locator('[data-theme-card="oled-pro"]');

    await expect(porcelainCard).toBeVisible();
    await expect(warmPaperCard).toBeVisible();
    await expect(pitchBlackCard).toBeVisible();

    const colors = await Promise.all([
      porcelainCard.evaluate((el) => getComputedStyle(el).backgroundColor),
      warmPaperCard.evaluate((el) => getComputedStyle(el).backgroundColor),
      pitchBlackCard.evaluate((el) => getComputedStyle(el).backgroundColor),
    ]);

    expect(colors[0]).toBe('rgb(248, 250, 252)');
    expect(colors[1]).toBe('rgb(246, 240, 228)');
    expect(colors[2]).toBe('rgb(0, 0, 0)');

    await expect(page.locator('html')).toHaveClass(/atelier-paper/);

    await pitchBlackCard.hover();
    await expect(page.getByText('Preview', { exact: true })).toBeVisible();
    await expect(page.getByText('Zero-emission AMOLED carbon pixels', { exact: false })).toBeVisible();

    await pitchBlackCard.click();
    await expect(page.locator('html')).toHaveClass(/oled-pro/);

    await warmPaperCard.click();
    await expect(page.locator('html')).toHaveClass(/atelier-paper/);
  });

  test('Recurring modal preserves typing focus across keystrokes and creates a commitment', async ({ page }) => {
    await enterGuestDemo(page);
    await page.goto('/scheduled');

    await page.getByRole('button', { name: 'Add Commitment or Bill' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    const titleInput = dialog.getByLabel('Title / Payee');
    await expect(titleInput).toBeFocused();
    await titleInput.pressSequentially('Hostel WiFi', { delay: 65 });
    await expect(titleInput).toHaveValue('Hostel WiFi');

    const amountInput = dialog.getByLabel('Amount');
    await amountInput.click();
    await amountInput.pressSequentially('499.50', { delay: 65 });
    await expect(amountInput).toHaveValue('499.50');

    await dialog.getByRole('listbox', { name: 'Select category' }).getByRole('option').first().click();

    const submitBtn = dialog.getByRole('button', { name: 'Create Scheduled Expense' });
    await expect(submitBtn).toBeEnabled();
    await submitBtn.click();

    await expect(dialog).toHaveCount(0);
    await expect(page.getByText('Hostel WiFi')).toBeVisible();
  });

  test('Settings CSV import parses unstructured bank-style CSV, previews, and imports cleanly', async ({ page }) => {
    await enterGuestDemo(page);
    await page.goto('/settings');

    await page.getByRole('button', { name: /Import Data/i }).click();
    await page.waitForURL('**/settings/import', { timeout: 15_000 });

    const messyCsv = [
      'My Other Expense App Export',
      'Generated on 02 Dec 2026',
      '',
      'Txn Date;Particulars;Withdrawal;Deposit;Mode',
      '01-12-2026;Swiggy Biryani Combo;340.00;;UPI',
      '02-12-2026;Pocket Money Transfer;;2500.00;Bank',
    ].join('\n');

    await page.locator('input[type="file"]').setInputFiles({
      name: 'messy-export.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(messyCsv, 'utf8'),
    });

    await expect(page.getByText('2 Ready')).toBeVisible();
    await expect(page.getByText('Swiggy Biryani Combo')).toBeVisible();
    await expect(page.getByText('Pocket Money Transfer')).toBeVisible();

    const importBtn = page.getByRole('button', { name: 'Import 2 Transactions' });
    await expect(importBtn).toBeEnabled();
    await importBtn.click();

    await expect(page.getByText('Imported 2 transactions!')).toBeVisible();
    await page.getByRole('button', { name: 'Go to Dashboard' }).click();
    await page.waitForURL('**/dashboard');
    await expect(page.locator('body')).toContainText('Swiggy Biryani Combo');
  });

  test('Beginner guide appears on first login, navigates steps, persists dismissal, and reopens from Settings', async ({ page }) => {
    await enterGuestDemo(page);

    const guide = page.getByTestId('beginner-guide-card');
    await expect(guide).toBeVisible();
    await expect(guide).toContainText('Set your monthly target');

    await guide.getByRole('button', { name: 'Next Step' }).click();
    await expect(guide).toContainText('Log expenses in 3 seconds');

    await guide.getByRole('button', { name: 'Dismiss beginner guide' }).click();
    await expect(guide).toHaveCount(0);

    await page.reload();
    await page.waitForURL('**/dashboard');
    await expect(page.getByTestId('beginner-guide-card')).toHaveCount(0);

    await page.goto('/settings');
    await page.getByRole('button', { name: /Beginner Quick-Start Guide/i }).click();
    await page.waitForURL('**/dashboard');
    await expect(page.getByTestId('beginner-guide-card')).toBeVisible();
  });

  test('Custom category sequence customization persists across reload and updates Add Expense picker', async ({ page }) => {
    await enterGuestDemo(page);
    await page.goto('/settings/categories');

    await page.getByRole('button', { name: '+ Add Custom Category' }).click();
    await page.getByLabel('Category Name').fill('Gym Club');
    await page.getByRole('button', { name: 'Select icon Dumbbell' }).click();
    await page.getByRole('button', { name: 'Add Category' }).click();

    await expect(page.getByText('Gym Club').first()).toBeVisible();

    const pinTopBtn = page.getByRole('button', { name: 'Move Gym Club to top' });
    await expect(pinTopBtn).toBeEnabled();
    await pinTopBtn.click();

    await expect(page.locator('[data-testid^="sequence-item-"]').first()).toContainText('Gym Club');

    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('[data-testid^="sequence-item-"]').first()).toContainText('Gym Club');

    await page.goto('/dashboard');
    await page.getByRole('button', { name: '+ Add First Expense' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('listbox', { name: 'Select category' }).getByRole('option').first()).toContainText('Gym Club');
  });

  test('Quick Log lets users add custom options and logs transactions persistently', async ({ page }) => {
    await enterGuestDemo(page);

    const manageBtn = page.getByRole('button', { name: 'Add Quick Log option' });
    await expect(manageBtn).toBeVisible();
    await manageBtn.click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Add Option' }).click();

    await dialog.getByLabel('Label').fill('Auto Ride');
    await dialog.getByLabel(/Amount/i).fill('45');
    await dialog.getByRole('option', { name: /Transport/i }).click();
    await dialog.getByRole('button', { name: 'Save Option' }).click();

    await expect(dialog.getByText('Auto Ride')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);

    const autoBtn = page.getByRole('button', { name: /Auto Ride/i }).first();
    await expect(autoBtn).toBeVisible();
    await autoBtn.click();

    await expect(page.locator('body')).toContainText('Auto Ride');
    await expect(page.locator('body')).toContainText('45');

    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.getByRole('button', { name: /Auto Ride/i }).first()).toBeVisible();
    await expect(page.locator('body')).toContainText('45');
  });

  test('Contender B: Budgets Control Center merges limits & progress bars and redirects legacy routes', async ({ page }) => {
    await enterGuestDemo(page);

    // /custom redirects to /transactions?date=custom with Activity heading and month tabs (no count strip)
    await page.goto('/custom');
    await page.waitForURL('**/transactions**date=custom**', { timeout: 15_000 });
    await expect(page.getByRole('heading', { name: 'Activity', exact: true })).toBeVisible();
    await expect(page.getByTestId('transactions-filters-panel')).toBeVisible();
    await expect(page.getByTestId('activity-count-summary')).toHaveCount(0);
    await expect(page.getByTestId('activity-month-tab-all')).toBeVisible();
    await expect(page.getByTestId('activity-select-month-trigger')).toBeVisible();

    // /settings/limits redirects to /expenses?edit=limits with editor open
    await page.goto('/settings/limits');
    await page.waitForURL('**/expenses?edit=limits', { timeout: 15_000 });
    await expect(page.getByRole('heading', { name: 'Budgets', exact: true })).toBeVisible();
    await expect(page.getByTestId('overall-budget-editor')).toBeVisible();

    // Adjust a category cap with its inline Save button and overall budget directly inside Budgets
    const firstCapInput = page.locator('input[aria-label^="Monthly limit for "]').first();
    await firstCapInput.fill('2500');
    await page.locator('[data-testid^="save-category-cap-"]').first().click();
    await expect(page.getByText(/limit saved/i)).toBeVisible();

    const overallInput = page.getByLabel('Overall monthly budget');
    await overallInput.fill('12000');

    await page.getByRole('button', { name: /Save Budget & Category Limits/i }).click();
    await expect(page.getByTestId('overall-budget-editor')).toHaveCount(0);
    await expect(page.getByText('Monthly budget updated!').or(page.getByText('Budget & category limits updated!'))).toBeVisible();

    // Overview shows progress bars and zero duplicate transaction feed
    await expect(page.getByRole('progressbar').first()).toBeVisible();
    await expect(page.getByPlaceholder('Search expenses...')).toHaveCount(0);

    // /settings no longer contains the redundant Budget & Category Limits box
    await page.goto('/settings');
    await expect(page.getByText('Budget & Category Limits')).toHaveCount(0);
  });
});
