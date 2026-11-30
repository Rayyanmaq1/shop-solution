import { DocsLayout } from "@/features/marketplace/server";
export const metadata = {
  title: {
    default: "Marketplace Docs",
    template: "%s | Marketplace Docs",
  },
  description:
    "Developer reference for shops, products, offers and the public catalog.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return <DocsLayout>{children}</DocsLayout>;
}
