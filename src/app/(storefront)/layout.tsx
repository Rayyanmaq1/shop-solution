import type { Metadata } from "next";
import "./storefront.css";
import Header from "@/features/storefront/components/Header";
import Footer from "@/features/storefront/components/Footer";
import AttributionTracker from "@/features/storefront/components/AttributionTracker";
import CartSync from "@/features/storefront/components/CartSync";
import AnnouncementBar from "@/features/storefront/components/AnnouncementBar";
import {
  loadAnnouncementPromo,
  loadInfoLinks,
  loadShippingNotice,
} from "@/features/storefront/server/services/announcements";
import { loadMainNavigation } from "@/features/storefront/server/services/navigation";
import { loadFooterContent } from "@/features/storefront/server/services/footer";

export const metadata: Metadata = {
  title: "Shop Solution — Storefront",
  description: "Browse products from the Shop Solution storefront.",
};

export default async function StorefrontLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [
    announcementLinks,
    announcementPromo,
    shippingNotice,
    mainNavItems,
    footerContent,
  ] = await Promise.all([
    loadInfoLinks(),
    loadAnnouncementPromo(),
    loadShippingNotice(),
    loadMainNavigation(),
    loadFooterContent(),
  ]);

  return (
    <div className="flex min-h-screen flex-col">
      <AttributionTracker />
      <CartSync />
      <Header navItems={mainNavItems} />
      <AnnouncementBar
        links={announcementLinks}
        promo={announcementPromo}
        shipping={shippingNotice}
      />
      <main className="flex-1">{children}</main>
      <Footer content={footerContent} />
    </div>
  );
}
