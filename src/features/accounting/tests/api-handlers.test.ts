import { beforeEach, describe, expect, it, vi } from "vitest";

const checkAccountingStaff = vi.fn();
vi.mock("../server/session", () => ({ checkAccountingStaff }));

const invoiceOrder = vi.fn();
const listInvoices = vi.fn();
const getInvoice = vi.fn();
const resetAccounting = vi.fn();
vi.mock("../server/services/invoices", () => ({
  invoiceOrder,
  listInvoices,
  getInvoice,
  resetAccounting,
}));

const {
  createInvoiceHandler,
  getInvoiceHandler,
  listInvoicesHandler,
  resetHandler,
} = await import("../server/actions/api-handlers");

const base = "http://localhost/api/v1/accounting/invoices";
const post = (body: string) => new Request(base, { method: "POST", body });

beforeEach(() => {
  vi.clearAllMocks();
  checkAccountingStaff.mockResolvedValue({ ok: true, mode: "staff" });
});

describe("POST /api/v1/accounting/invoices", () => {
  it.each([
    [401, "UNAUTHENTICATED"],
    [403, "FORBIDDEN"],
    [503, "IDENTITY_UNAVAILABLE"],
  ])(
    "answers %i (%s) and does nothing without access",
    async (status, code) => {
      checkAccountingStaff.mockResolvedValue({ ok: false, status });
      const response = await createInvoiceHandler(post('{"orderId":"O-1"}'));
      expect(response.status).toBe(status);
      expect((await response.json()).error.code).toBe(code);
      expect(invoiceOrder).not.toHaveBeenCalled();
    },
  );

  it("invoices the order: 201 when new, with invoices:write", async () => {
    invoiceOrder.mockResolvedValue({
      ok: true,
      data: { invoice: { invoiceId: "INV-1" }, created: true },
    });
    const response = await createInvoiceHandler(post('{"orderId":"O-1"}'));
    expect(response.status).toBe(201);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ data: { invoiceId: "INV-1" } });
    expect(invoiceOrder).toHaveBeenCalledWith("O-1");
    expect(checkAccountingStaff).toHaveBeenCalledWith(
      expect.any(Headers),
      "invoices:write",
    );
  });

  it("answers 200 when the order already had its invoice", async () => {
    invoiceOrder.mockResolvedValue({
      ok: true,
      data: { invoice: { invoiceId: "INV-1" }, created: false },
    });
    expect((await createInvoiceHandler(post('{"orderId":"O-1"}'))).status).toBe(
      200,
    );
  });

  it.each([
    ["not JSON", "{not json"],
    ["no orderId", "{}"],
    ["extra fields", '{"orderId":"O-1","total":5}'],
  ])(
    "answers 422 for a body with %s, without invoicing",
    async (_name, body) => {
      const response = await createInvoiceHandler(post(body));
      expect(response.status).toBe(422);
      expect(invoiceOrder).not.toHaveBeenCalled();
    },
  );

  it("passes the service's errors on in the shared envelope", async () => {
    invoiceOrder.mockResolvedValue({
      ok: false,
      status: 409,
      code: "NOT_PAID",
      message: "not paid",
    });
    const response = await createInvoiceHandler(post('{"orderId":"O-1"}'));
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: { code: "NOT_PAID", message: "not paid" },
    });
  });
});

describe("GET /api/v1/accounting/invoices", () => {
  it("forwards only the known, non-empty filters, with invoices:read", async () => {
    listInvoices.mockResolvedValue({ ok: true, data: [] });
    await listInvoicesHandler(
      new Request(`${base}?orderId=O-1&customerId=&evil=1`),
    );
    expect(listInvoices).toHaveBeenCalledWith({ orderId: "O-1" });
    expect(checkAccountingStaff).toHaveBeenCalledWith(
      expect.any(Headers),
      "invoices:read",
    );
  });

  it("reads one invoice by its decoded number", async () => {
    getInvoice.mockResolvedValue({ ok: true, data: { invoiceId: "INV-1" } });
    const response = await getInvoiceHandler(new Request(`${base}/INV-1`), {
      params: Promise.resolve({ invoiceId: "INV-1" }),
    });
    expect(response.status).toBe(200);
    expect(getInvoice).toHaveBeenCalledWith("INV-1");
  });
});

describe("POST /api/v1/accounting/reset", () => {
  it("passes the reset's answer on (404 outside test environments)", async () => {
    resetAccounting.mockResolvedValue({
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      message: "test only",
    });
    expect((await resetHandler()).status).toBe(404);
    resetAccounting.mockResolvedValue({
      ok: true,
      data: { deletedInvoices: 2 },
    });
    const response = await resetHandler();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { deletedInvoices: 2 } });
  });
});
