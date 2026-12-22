import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('shows the products and counts items in the cart', async ({ page }) => {
  await expect(page).toHaveTitle(/NexusCore/);
  await expect(page.getByRole('heading', { name: 'Nexus Quantum X1 Laptop' })).toBeVisible();

  const addToCart = page.getByRole('button', { name: /Add to Cart/i });
  await addToCart.first().click();
  await expect(page.getByTestId('cart-count')).toHaveText('1');
  await addToCart.nth(1).click();
  await expect(page.getByTestId('cart-count')).toHaveText('2');
});

test('opens the AI concierge demo, replies and closes', async ({ page }) => {
  await page.getByRole('button', { name: 'AI Concierge', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'AI Concierge (demo)' })).toBeVisible();

  await page.getByLabel('Message', { exact: true }).fill('Do you sell laptops?');
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect(page.getByText('Sample reply to "Do you sell laptops?"')).toBeVisible();

  await page.getByRole('button', { name: 'Close AI Concierge' }).click();
  await expect(page.getByRole('heading', { name: 'AI Concierge (demo)' })).toBeHidden();
});
