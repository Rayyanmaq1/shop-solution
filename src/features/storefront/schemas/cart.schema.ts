import { z } from "zod";

export const cartSyncItemSchema = z.object({
  offerItemId: z.string().min(1).max(128).optional(),
  productId: z.string().min(1).max(128),
  variation: z.string().max(128).nullable().optional(),
  quantity: z.number().int().min(1).max(99),
});

export const syncCartSchema = z.object({
  items: z.array(cartSyncItemSchema).max(100),
});

export type CartSyncItemInput = z.infer<typeof cartSyncItemSchema>;
export type SyncCartInput = z.infer<typeof syncCartSchema>;
