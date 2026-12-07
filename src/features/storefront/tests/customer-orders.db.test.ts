// Customer order reads against real Better Auth sessions and PostgreSQL.
// Skipped unless ADMIN_IDENTITY_TEST_DATABASE_URL points at a DISPOSABLE local
// database with the committed migrations applied (the shared variable keeps
// all database test files running one at a time). The test deletes the rows
// it creates, all of which use the "it-sf-orders" prefix.
//   docker run -d --rm --name shop-orders-pg -e POSTGRES_USER=shop \
//     -e POSTGRES_PASSWORD=shop -e POSTGRES_DB=shop_orders_test \
//     -p 127.0.0.1:55435:5432 postgres:17-alpine
//   DATABASE_URL=postgresql://shop:shop@localhost:55435/shop_orders_test pnpm db:deploy
//   ADMIN_IDENTITY_TEST_DATABASE_URL=<same URL> pnpm test customer-orders.db
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.ADMIN_IDENTITY_TEST_DATABASE_URL;
if (url && !/^postgres(ql)?:\/\/[^@]+@(localhost|127\.0\.0\.1)[:/]/.test(url)) {
  throw new Error("ADMIN_IDENTITY_TEST_DATABASE_URL must be a local database");
}

// db.ts and auth.ts read these on import, so set them before importing.
const appOrigin = "http://localhost:3000";
if (url) {
  process.env.DATABASE_URL = url;
  process.env.BETTER_AUTH_URL = appOrigin;
  process.env.BETTER_AUTH_SECRET ??=
    "test-only-secret-not-used-anywhere-else-0123";
}

const P = "it-sf-orders";
const ORDER_A_OLD = "O-ITSF-A1";
const ORDER_A_NEW = "O-ITSF-A2";
const ORDER_B = "O-ITSF-B1";
const ALL_ORDERS = [ORDER_A_OLD, ORDER_A_NEW, ORDER_B];
const PASSWORD = "correct-horse-battery";
const EMAIL_A = `${P}-a@example.test`;
const EMAIL_B = `${P}-b@example.test`;

function authRequest(path: string, body: unknown): Request {
  return new Request(`${appOrigin}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: appOrigin },
    body: JSON.stringify(body),
  });
}

function cookieFrom(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((line) => line.split(";")[0])
    .join("; ");
}

describe.skipIf(!url)("customer orders against PostgreSQL", async () => {
  const { auth } = await import("@/server/auth");
  const { db } = await import("@/server/db");
  const { listMyOrders, getMyOrder } = await import("../server/index");

  const headersFor = (cookie: string) => new Headers({ cookie });
  let cookieA = "";
  let cookieB = "";

  async function cleanUp() {
    const orderFilter = { orderId: { in: ALL_ORDERS } };
    await db.refund.deleteMany({ where: { payment: orderFilter } });
    await db.payment.deleteMany({ where: orderFilter });
    await db.orderDiscountAllocation.deleteMany({ where: orderFilter });
    await db.orderDiscount.deleteMany({ where: orderFilter });
    await db.orderLine.deleteMany({ where: orderFilter });
    await db.orderAddress.deleteMany({ where: orderFilter });
    await db.order.deleteMany({ where: { id: { in: ALL_ORDERS } } });
    await db.cart.deleteMany({ where: { id: { startsWith: P } } });
    await db.promotion.deleteMany({ where: { id: { startsWith: P } } });
    await db.offerItem.deleteMany({ where: { id: { startsWith: P } } });
    await db.offer.deleteMany({ where: { id: { startsWith: P } } });
    await db.productVariant.deleteMany({ where: { id: { startsWith: P } } });
    await db.product.deleteMany({ where: { id: { startsWith: P } } });
    await db.category.deleteMany({ where: { id: { startsWith: P } } });
    await db.seller.deleteMany({ where: { id: { startsWith: P } } });
    await db.shippingMethod.deleteMany({ where: { id: { startsWith: P } } });
    await db.customer.deleteMany({
      where: { user: { email: { in: [EMAIL_A, EMAIL_B] } } },
    });
    await db.user.deleteMany({ where: { email: { in: [EMAIL_A, EMAIL_B] } } });
  }

  async function signUp(email: string): Promise<string> {
    const response = await auth.handler(
      authRequest("/api/auth/sign-up/email", {
        name: email,
        email,
        password: PASSWORD,
      }),
    );
    expect(response.status).toBe(200);
    return cookieFrom(response);
  }

  async function createOrder(options: {
    id: string;
    customerId: string;
    placedAt: Date;
  }) {
    await db.cart.create({
      data: {
        id: `${P}-cart-${options.id}`,
        customerId: options.customerId,
        currency: "EUR",
      },
    });
    // 2 × 25.00 + 3.99 shipping − 5.00 discount = 48.99 (stored, as checkout does).
    await db.order.create({
      data: {
        id: options.id,
        cartId: `${P}-cart-${options.id}`,
        customerId: options.customerId,
        currency: "EUR",
        itemsSubtotalMinor: 5000,
        shippingMinor: 399,
        discountTotalMinor: 500,
        taxTotalMinor: 782,
        grandTotalMinor: 4899,
        shippingMethodId: `${P}-ship`,
        placedAt: options.placedAt,
        deliveryAddress: {
          create: {
            recipientName: "Test Customer",
            street: "Example Street 1",
            postalCode: "10115",
            city: "Berlin",
            country: "DE",
          },
        },
        lines: {
          create: {
            id: `${P}-line-${options.id}`,
            offerItemId: `${P}-offer-item`,
            productName: "Integration lamp",
            variantLabel: "Default",
            categorySlug: `${P}-category`,
            sellerDisplayName: "Integration seller",
            quantity: 2,
            unitPriceMinor: 2500,
            taxRateBasisPoints: 1900,
            taxMinor: 718,
            totalMinor: 5000,
          },
        },
      },
    });
  }

  beforeAll(async () => {
    await cleanUp();
    cookieA = await signUp(EMAIL_A);
    cookieB = await signUp(EMAIL_B);
    const [userA, userB] = await Promise.all([
      db.user.findUniqueOrThrow({ where: { email: EMAIL_A } }),
      db.user.findUniqueOrThrow({ where: { email: EMAIL_B } }),
    ]);
    const customerA = await db.customer.create({ data: { userId: userA.id } });
    const customerB = await db.customer.create({ data: { userId: userB.id } });

    await db.shippingMethod.create({
      data: {
        id: `${P}-ship`,
        carrierCode: "DHL",
        name: "Integration Standard",
        minDeliveryDays: 3,
        maxDeliveryDays: 5,
        priceMinor: 399,
        currency: "EUR",
      },
    });
    await db.category.create({
      data: { id: `${P}-category`, slug: `${P}-category`, name: "Integration" },
    });
    await db.seller.create({
      data: {
        id: `${P}-seller`,
        displayName: "Integration seller",
        legalName: "Integration seller GmbH",
        contactEmail: `${P}-seller@example.test`,
        street: "Seller Street 1",
        postalCode: "10115",
        city: "Berlin",
        country: "DE",
      },
    });
    await db.product.create({
      data: {
        id: `${P}-product`,
        categoryId: `${P}-category`,
        name: "Integration lamp",
        description: "Test product",
      },
    });
    await db.productVariant.create({
      data: {
        id: `${P}-variant`,
        productId: `${P}-product`,
        code: "default",
        label: "Default",
      },
    });
    await db.offer.create({
      data: {
        id: `${P}-offer`,
        productId: `${P}-product`,
        sellerId: `${P}-seller`,
      },
    });
    await db.offerItem.create({
      data: {
        id: `${P}-offer-item`,
        offerId: `${P}-offer`,
        productId: `${P}-product`,
        productVariantId: `${P}-variant`,
        priceMinor: 2500,
        currency: "EUR",
      },
    });
    await db.promotion.create({
      data: {
        id: `${P}-promo`,
        name: "Integration 5 off",
        type: "FIXED",
        fixedMinor: 500,
        currency: "EUR",
        automatic: false,
        startsAt: new Date("2026-01-01T00:00:00.000Z"),
      },
    });

    await createOrder({
      id: ORDER_A_OLD,
      customerId: customerA.id,
      placedAt: new Date("2026-11-01T10:00:00.000Z"),
    });
    await createOrder({
      id: ORDER_B,
      customerId: customerB.id,
      placedAt: new Date("2026-11-15T10:00:00.000Z"),
    });
    await createOrder({
      id: ORDER_A_NEW,
      customerId: customerA.id,
      placedAt: new Date("2026-12-01T10:00:00.000Z"),
    });

    // Order A2: the discount was reversed after purchase.
    const discount = await db.orderDiscount.create({
      data: {
        orderId: ORDER_A_NEW,
        promotionId: `${P}-promo`,
        label: "Integration 5 off",
        appliedMinor: 500,
        reversedAt: new Date("2026-12-02T10:00:00.000Z"),
      },
    });
    await db.orderDiscountAllocation.create({
      data: {
        discountId: discount.id,
        orderId: ORDER_A_NEW,
        orderLineId: `${P}-line-${ORDER_A_NEW}`,
        amountMinor: 500,
      },
    });

    // Order A2: a failed and a confirmed attempt with the same timestamp,
    // then a partial refund of the confirmed payment.
    const attemptAt = new Date("2026-12-01T10:01:00.000Z");
    await db.payment.create({
      data: {
        id: `${P}-pay-a2-1`,
        orderId: ORDER_A_NEW,
        operationKey: `${P}-op-a2-1`,
        provider: "Visa ending in •••• 4242",
        providerReference: `${P}-ref-a2-1`,
        status: "FAILED",
        amountMinor: 4899,
        createdAt: attemptAt,
      },
    });
    await db.payment.create({
      data: {
        id: `${P}-pay-a2-2`,
        orderId: ORDER_A_NEW,
        operationKey: `${P}-op-a2-2`,
        provider: "PayPal",
        providerReference: `${P}-ref-a2-2`,
        status: "CONFIRMED",
        amountMinor: 4899,
        confirmedAt: new Date("2026-12-01T10:02:00.000Z"),
        createdAt: attemptAt,
        refunds: {
          create: {
            operationKey: `${P}-refund-a2`,
            amountMinor: 1000,
            recordedAt: new Date("2026-12-03T10:00:00.000Z"),
          },
        },
      },
    });
    // Order B: still pending.
    await db.payment.create({
      data: {
        id: `${P}-pay-b1`,
        orderId: ORDER_B,
        operationKey: `${P}-op-b1`,
        provider: "Visa ending in •••• 1111",
        providerReference: `${P}-ref-b1`,
        status: "PENDING",
        amountMinor: 4899,
      },
    });
  });

  afterAll(async () => {
    await cleanUp();
    await db.$disconnect();
  });

  it("lists only the signed-in customer's orders, newest first", async () => {
    const resultA = await listMyOrders(headersFor(cookieA));
    const resultB = await listMyOrders(headersFor(cookieB));

    expect(resultA.kind).toBe("ok");
    expect(resultB.kind).toBe("ok");
    if (resultA.kind !== "ok" || resultB.kind !== "ok") return;
    expect(resultA.orders.map((o) => o.id)).toEqual([ORDER_A_NEW, ORDER_A_OLD]);
    expect(resultB.orders.map((o) => o.id)).toEqual([ORDER_B]);
  });

  it("keeps status filters and counts inside the customer's own orders", async () => {
    const inProgressA = await listMyOrders(headersFor(cookieA), "in_progress");
    const completedA = await listMyOrders(headersFor(cookieA), "completed");
    const inProgressB = await listMyOrders(headersFor(cookieB), "in_progress");
    if (
      inProgressA.kind !== "ok" ||
      completedA.kind !== "ok" ||
      inProgressB.kind !== "ok"
    ) {
      throw new Error("unexpected result");
    }

    expect(inProgressA.orders.map((o) => o.id)).toEqual([
      ORDER_A_NEW,
      ORDER_A_OLD,
    ]);
    expect(completedA.orders).toEqual([]);
    expect(inProgressB.orders.map((o) => o.id)).toEqual([ORDER_B]);
    // Counts never include the other customer's orders.
    expect(inProgressA.counts).toEqual({
      all: 2,
      in_progress: 2,
      completed: 0,
      cancelled: 0,
    });
    expect(inProgressB.counts.all).toBe(1);
  });

  it("does not let customer A open customer B's order", async () => {
    expect(await getMyOrder(headersFor(cookieA), ORDER_B)).toEqual({
      kind: "not_found",
    });
    expect(await getMyOrder(headersFor(cookieB), ORDER_A_NEW)).toEqual({
      kind: "not_found",
    });
    const own = await getMyOrder(headersFor(cookieB), ORDER_B);
    expect(own.kind).toBe("ok");
    // A pending order has no invoice in Accounting.
    expect(own).toMatchObject({ invoice: { kind: "not_issued" } });
  });

  it("treats a missing order like someone else's order", async () => {
    expect(await getMyOrder(headersFor(cookieA), "O-ITSF-NONE")).toEqual({
      kind: "not_found",
    });
  });

  it("rejects requests without a session", async () => {
    expect(await listMyOrders(new Headers())).toEqual({
      kind: "unauthenticated",
    });
    expect(await getMyOrder(new Headers(), ORDER_A_NEW)).toEqual({
      kind: "unauthenticated",
    });
  });

  it("returns stored totals and keeps reversed discounts consistent", async () => {
    const result = await getMyOrder(headersFor(cookieA), ORDER_A_NEW);
    expect(result.kind).toBe("ok");
    if (result.kind !== "ok") return;
    const { order } = result;

    expect(order).toMatchObject({
      itemsSubtotalMinor: 5000,
      shippingMinor: 399,
      discountTotalMinor: 500,
      grandTotalMinor: 4899,
    });
    expect(order.lines).toEqual([
      expect.objectContaining({
        unitPriceMinor: 2500,
        totalMinor: 5000,
        discountMinor: 500,
      }),
    ]);
    expect(order.discounts).toEqual([
      {
        label: "Integration 5 off",
        appliedMinor: 500,
        reversedAt: "2026-12-02T10:00:00.000Z",
      },
    ]);
  });

  it("orders payments deterministically and sums refunds", async () => {
    const result = await getMyOrder(headersFor(cookieA), ORDER_A_NEW);
    if (result.kind !== "ok") throw new Error(`unexpected ${result.kind}`);

    expect(
      result.order.payments.map((p) => [p.method, p.status, p.refundedMinor]),
    ).toEqual([
      ["PayPal", "CONFIRMED", 1000],
      ["Visa ending in •••• 4242", "FAILED", 0],
    ]);

    const list = await listMyOrders(headersFor(cookieA));
    if (list.kind !== "ok") throw new Error(`unexpected ${list.kind}`);
    expect(list.orders[0]?.payment).toEqual({
      status: "CONFIRMED",
      amountMinor: 4899,
      refundedMinor: 1000,
    });
  });
});
