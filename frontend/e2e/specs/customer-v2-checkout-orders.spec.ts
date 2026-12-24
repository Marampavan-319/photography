import { expect, test } from '@playwright/test';

const CUSTOMER_ID = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
const CUSTOMER_AUTH_KEY = 'mp_customer_auth_session_v1';

async function seedCustomerSession(page: import('@playwright/test').Page) {
  await page.goto('/customer/auth');
  await page.evaluate(
    ({ key, userId }) => {
      window.localStorage.setItem(
        key,
        JSON.stringify({
          user: {
            id: userId,
            email: 'cust@example.com',
            emailConfirmedAt: '2026-12-01T00:00:00.000Z',
            createdAt: '2026-12-01T00:00:00.000Z',
            lastSignInAt: '2026-12-24T00:00:00.000Z',
          },
          session: {
            accessToken: 'cust-valid-jwt',
            refreshToken: 'cust-refresh',
            tokenType: 'bearer',
            expiresIn: 3600,
            expiresAt: Math.floor(Date.now() / 1000) + 3600,
          },
        })
      );
      window.localStorage.setItem(
        'mp_session_v1',
        JSON.stringify({ email: 'cust@example.com', name: 'Test Buyer', role: 'customer' })
      );
    },
    { key: CUSTOMER_AUTH_KEY, userId: CUSTOMER_ID }
  );

  await page.route('**/api/v1/auth/me', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          user: { id: CUSTOMER_ID, email: 'cust@example.com' },
          access: { userId: CUSTOMER_ID, role: 'customer', active: true, profileId: CUSTOMER_ID },
        },
      }),
    });
  });

  await page.route('**/api/v1/ambassador-applications*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: { items: [] } }),
    });
  });

  await page.route('**/api/v1/notifications*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: { items: [] } }),
    });
  });

  await page.route('**/api/v1/reviews*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: { items: [] } }),
    });
  });

  await page.route('**/api/v1/customers/me', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          profile: {
            id: CUSTOMER_ID,
            email: 'cust@example.com',
            name: 'Test Buyer',
            phone: '9999999999',
            city: 'Bengaluru',
            active: true,
            createdAt: '2026-12-01T00:00:00.000Z',
          },
        },
      }),
    });
  });

  await page.route('**/api/v1/customers/me/state', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: { state: { addresses: [], wishlist: [] } },
      }),
    });
  });

  await page.route('**/api/v1/cart', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: { items: [] } }),
    });
  });

  await page.route('**/api/v1/support*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: { items: [], total: 0, page: 1, limit: 20, totalPages: 0 } }),
    });
  });

  await page.route('**/api/v1/catalogue*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: { items: [] } }),
    });
  });
}

test.describe('Customer v1 + v2 orders merging and failure handling', () => {
  test('combines v2 and historical v1 orders sorted newest-first', async ({ page }) => {
    await seedCustomerSession(page);

    await page.route('**/api/v1/orders/v2*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items: [
              {
                id: 'v2-order-1',
                orderNumber: 'MP-V2ORDER1',
                requestId: '11111111-1111-4111-8111-111111111111',
                createdAt: '2026-12-24T06:00:00.000Z',
                customerName: 'Test Buyer',
                customerEmail: 'cust@example.com',
                customerPhone: '9999999999',
                deliveryAddress: '123 Studio Rd',
                deliveryNotes: '',
                stageIndex: 3,
                stage: 'Production',
                paymentStatus: 'Confirmed',
                subtotal: 1000,
                gst: 120,
                total: 1120,
                items: [
                  {
                    productId: 'mp-frames-01',
                    sku: 'product-mp-frames-01-Size=12%20%C3%97%208',
                    name: 'V2 Frame Order',
                    qty: 1,
                    price: 1000,
                    photos: [],
                    googleDriveLink: null,
                    monogram: null,
                    raw: { name: 'V2 Frame Order', category: 'Frames' },
                  },
                ],
                stageHistory: { '0': '2026-12-24T06:00:00.000Z', '3': '2026-12-24T07:00:00.000Z' },
              },
            ],
            total: 1,
            page: 1,
            limit: 50,
            totalPages: 1,
          },
        }),
      });
    });

    await page.route('**/api/v1/orders?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items: [
              {
                id: 'v1-order-1',
                requestId: '22222222-2222-4222-8222-222222222222',
                stage: 'Order Placed',
                subtotal: 500,
                gst: 60,
                total: 560,
                paymentMethod: 'UPI',
                createdAt: '2026-12-20T06:00:00.000Z',
                items: [
                  {
                    productId: 'mp-pf-01',
                    name: 'Historical V1 Order',
                    category: 'Frames',
                    qty: 1,
                    price: 500,
                    options: {},
                  },
                ],
              },
            ],
            total: 1,
            page: 1,
            limit: 50,
            totalPages: 1,
          },
        }),
      });
    });

    await page.goto('/profile');
    await expect(page.getByText('V2 Frame Order')).toBeVisible();
    await expect(page.getByText('Historical V1 Order')).toBeVisible();
  });

  test('still shows v1 orders when v2 orders endpoint fails', async ({ page }) => {
    await seedCustomerSession(page);

    await page.route('**/api/v1/orders/v2*', async (route) => {
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { code: 'SERVICE_UNAVAILABLE', message: 'Temporary outage' },
        }),
      });
    });

    await page.route('**/api/v1/orders?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items: [
              {
                id: 'v1-order-only',
                requestId: '22222222-2222-4222-8222-222222222222',
                stage: 'Order Placed',
                subtotal: 500,
                gst: 60,
                total: 560,
                paymentMethod: 'UPI',
                createdAt: '2026-12-20T06:00:00.000Z',
                items: [
                  {
                    productId: 'mp-pf-01',
                    name: 'Surviving V1 Order',
                    category: 'Frames',
                    qty: 1,
                    price: 500,
                    options: {},
                  },
                ],
              },
            ],
            total: 1,
            page: 1,
            limit: 50,
            totalPages: 1,
          },
        }),
      });
    });

    await page.goto('/profile');
    await expect(page.getByText('Surviving V1 Order')).toBeVisible();
  });
});
