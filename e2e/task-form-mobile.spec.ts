import { expect, test } from 'playwright/test';
import { fr } from '../src/i18n/fr';

test('le formulaire de tâche reste dans le viewport mobile à 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/login');
  await page.getByRole('button', { name: 'Continuer sans compte', exact: true }).click();
  await expect(page.getByRole('heading', { name: "Aujourd'hui" })).toBeVisible();
  await page.getByRole('button', { name: fr.design.bottomNav.add, exact: true }).click();
  await expect(page.getByRole('dialog', { name: fr.pages.newTask })).toBeVisible();

  const layout = await page.evaluate(() => {
    const sheet = document.querySelector<HTMLElement>('.task-sheet');
    const footer = document.querySelector<HTMLElement>('.form-actions');
    return {
      viewport: document.documentElement.clientWidth,
      document: document.documentElement.scrollWidth,
      body: document.body.scrollWidth,
      sheet: sheet ? { left: sheet.getBoundingClientRect().left, right: sheet.getBoundingClientRect().right, scroll: sheet.scrollWidth, client: sheet.clientWidth } : null,
      footer: footer ? { top: footer.getBoundingClientRect().top, bottom: footer.getBoundingClientRect().bottom } : null,
    };
  });

  expect(layout.document).toBeLessThanOrEqual(layout.viewport);
  expect(layout.body).toBeLessThanOrEqual(layout.viewport);
  expect(layout.sheet).not.toBeNull();
  expect(layout.sheet!.left).toBeGreaterThanOrEqual(0);
  expect(layout.sheet!.right).toBeLessThanOrEqual(layout.viewport);
  expect(layout.sheet!.scroll).toBeLessThanOrEqual(layout.sheet!.client + 1);
  expect(layout.footer).not.toBeNull();
  expect(layout.footer!.bottom).toBeLessThanOrEqual(800);
  await expect(page.getByRole('button', { name: fr.task.cancel, exact: true }).last()).toBeVisible();
  await expect(page.getByRole('button', { name: fr.task.save, exact: true }).last()).toBeVisible();

  const reminderSection = page.locator('.task-advanced-section').last();
  await reminderSection.locator('summary').click();
  const reminderInput = page.getByLabel(fr.taskForm.reminder);
  await reminderInput.focus();
  await page.setViewportSize({ width: 360, height: 420 });
  const keyboardLayout = await page.evaluate(() => {
    const input = document.activeElement?.getBoundingClientRect();
    const footerBox = document.querySelector('.form-actions')?.getBoundingClientRect();
    return { inputBottom: input?.bottom ?? 0, footerTop: footerBox?.top ?? 0, footerBottom: footerBox?.bottom ?? Infinity };
  });
  expect(keyboardLayout.inputBottom).toBeLessThanOrEqual(keyboardLayout.footerTop);
  expect(keyboardLayout.footerBottom).toBeLessThanOrEqual(420);

  await page.setViewportSize({ width: 360, height: 800 });
  await page.locator('.form-add-another').focus();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: fr.taskForm.closeForm })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: fr.design.bottomNav.add, exact: true })).toBeFocused();
});
