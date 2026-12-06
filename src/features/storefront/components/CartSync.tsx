"use client";

import { useEffect } from "react";
import { authClient } from "@/features/admin-identity";
import { syncCartSession } from "@/features/storefront/utils/cart-store";

export default function CartSync() {
  const { data: session, isPending } = authClient.useSession();

  useEffect(() => {
    if (isPending) return;
    void syncCartSession(session?.user?.id ?? null);
  }, [isPending, session?.user?.id]);

  return null;
}
