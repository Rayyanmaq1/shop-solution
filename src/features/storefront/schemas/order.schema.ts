import { z } from "zod";

export const orderItemInputSchema = z.object({
  productId: z.string().trim().min(1).max(128),
  offerItemId: z.string().trim().min(1).max(128).optional(),
  quantity: z.number().int().min(1).max(99),
});

export const orderAddressInputSchema = z.object({
  recipientName: z.string().trim().min(1).max(160),
  street: z.string().trim().min(1).max(200),
  postalCode: z.string().trim().min(1).max(32),
  city: z.string().trim().min(1).max(120),
  country: z
    .string()
    .trim()
    .length(2)
    .transform((value) => value.toUpperCase()),
});

export const placeOrderSchema = z.object({
  shippingAddress: orderAddressInputSchema,
  shippingMethodCode: z.enum(["STANDARD", "EXPRESS"]),
  paymentMethod: z.string().trim().min(1).max(120),
  discountCode: z.string().trim().min(1).max(64).optional().nullable(),
  discountMinor: z.number().int().min(0).max(100_000_000).default(0),
  items: z.array(orderItemInputSchema).min(1).max(100),
});

export type PlaceOrderInput = z.infer<typeof placeOrderSchema>;
