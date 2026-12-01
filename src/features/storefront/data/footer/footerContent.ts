/**
 * Footer content: Storefront-owned text and links (src/services/footer.ts
 * combines it with category and payment data).
 *
 * Only existing routes are linked. Entries without a page yet have
 * `href: null` and render as non-interactive text. No phone number, e-mail
 * address, opening hours or social accounts are listed: none are confirmed
 * for this project; Contact Us (Customer Service) is the support entry point.
 */

import { ROUTES } from "@/features/storefront/utils/routes";
import type {
  FooterLink,
  FooterLinkGroup,
} from "@/features/storefront/types/footer";

export const footerDescription =
  "Discover fashion, electronics, home essentials, and more — all in one place.";

/** Shop column, in display order; category links are resolved by the service. */
export const shopEntries: {
  label: string;
  category?: string;
  catalogue?: true;
}[] = [
  { label: "All Products", catalogue: true },
  { label: "Fashion", category: "Fashion" },
  { label: "Electronics", category: "Electronics" },
  { label: "Home & Living", category: "Home & Living" },
  { label: "Sports & Outdoor", category: "Sports & Outdoor" },
  { label: "Beauty", category: "Beauty" },
  { label: "Brands" },
];

export const customerServiceGroup: FooterLinkGroup = {
  title: "Customer Service",
  links: [
    { label: "Help Center", href: null },
    { label: "Contact Us", href: ROUTES.contact },
    { label: "Support", href: ROUTES.messages },
    { label: "Sell on Storefront", href: ROUTES.seller },
    { label: "Returns & Refunds", href: null },
    { label: "Shipping Information", href: null },
    { label: "FAQ", href: null },
  ],
};

export const aboutGroup: FooterLinkGroup = {
  title: "About Us",
  links: [
    { label: "About Storefront", href: ROUTES.about },
    { label: "Careers", href: null },
    { label: "Press", href: null },
    { label: "Blog", href: null },
    { label: "Sustainability", href: null },
  ],
};

/** Legal pages that already existed in the footer; kept reachable. */
export const legalLinks: FooterLink[] = [
  { label: "Terms & Conditions", href: ROUTES.terms },
  { label: "Privacy Policy", href: ROUTES.privacy },
];
