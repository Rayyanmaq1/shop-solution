"use client";

/**
 * Header — ui-spec §3.1 (approved Storefront_HP_Design1 layout)
 *
 * Layout: logo (left) | main navigation (centre) | search, wishlist, cart,
 * account (right). Below 1280px the main navigation moves into a menu panel
 * opened from the button left of the logo.
 *
 * Navigation items come from loadMainNavigation() (src/services/navigation.ts)
 * via the root layout; items without a destination render as placeholders.
 *
 * Client component: dropdown, search and menu panels keep open/closed state so
 * they can be operated by keyboard (ui-spec §7). Styles: .site-header in
 * globals.css.
 */

import {
  Suspense,
  useEffect,
  useId,
  useRef,
  useState,
  type RefObject,
} from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { authClient } from "@/features/admin-identity";
import {
  isProtectedAccountRoute,
  loginWithReturn,
  productUrl,
  ROUTES,
} from "@/features/storefront/utils/routes";
import { ORDERS_ICON_PATHS } from "@/features/storefront/utils/account-icons";
import { useCartSummary } from "@/features/storefront/utils/cart-store";
import { useWishlistCount } from "@/features/storefront/utils/wishlist-store";
import { mockProducts } from "@/features/storefront/data/products";
import { shopSearch } from "@/features/storefront/utils/shop-search";
import type { MainNavItem } from "@/features/storefront/types/navigation";

// ---------------------------------------------------------------------------
// Icons (decorative; 24px outline, stroke 1.5)
// ---------------------------------------------------------------------------
function Icon({
  d,
  className = "site-header__icon",
}: {
  d: string | string[];
  className?: string;
}) {
  return (
    <svg
      className={className}
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      aria-hidden="true"
      focusable="false"
    >
      {(Array.isArray(d) ? d : [d]).map((path) => (
        <path
          key={path}
          strokeLinecap="round"
          strokeLinejoin="round"
          d={path}
        />
      ))}
    </svg>
  );
}
const ICONS = {
  search:
    "M21 21l-4.35-4.35m0 0A7.5 7.5 0 1 0 6.04 6.04a7.5 7.5 0 0 0 10.61 10.61z",
  heart:
    "M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z",
  cart: "M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 00-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 00-16.536-1.84M7.5 14.25L5.106 5.272M6 20.25a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm12.75 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0z",
  user: "M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.5 20.25a8.25 8.25 0 0115 0",
  menu: "M3.75 6.75h16.5M3.75 12h16.5M3.75 17.25h16.5",
  close: "M6 18L18 6M6 6l12 12",
  account:
    "M17.982 18.725A7.488 7.488 0 0012 15.75a7.488 7.488 0 00-5.982 2.975m11.963 0a9 9 0 10-11.963 0m11.963 0A8.966 8.966 0 0112 21a8.966 8.966 0 01-5.982-2.275M15 9.75a3 3 0 11-6 0 3 3 0 016 0z",
  orders:
    "M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25c-.669 0-1.188-.578-1.119-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007z",
  message:
    "M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75",
  profile: [
    "M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.324.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 011.37.49l1.296 2.247a1.125 1.125 0 01-.26 1.431l-1.003.827c-.293.24-.438.613-.431.992a6.759 6.759 0 010 .255c-.007.378.138.75.43.99l1.005.828c.424.35.534.954.26 1.43l-1.298 2.247a1.125 1.125 0 01-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.57 6.57 0 01-.22.128c-.331.183-.581.495-.644.869l-.213 1.28c-.09.543-.56.941-1.11.941h-2.594c-.55 0-1.02-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 01-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 01-1.369-.49l-1.297-2.247a1.125 1.125 0 01.26-1.431l1.004-.827c.292-.24.437-.613.43-.992a6.932 6.932 0 010-.255c.007-.378-.138-.75-.43-.99l-1.004-.828a1.125 1.125 0 01-.26-1.43l1.297-2.247a1.125 1.125 0 011.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.087.22-.128.332-.183.582-.495.644-.869l.214-1.281z",
    "M15 12a3 3 0 11-6 0 3 3 0 016 0z",
  ],
  dashboard:
    "M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z",
  external:
    "M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25",
};

function BagLogo() {
  return (
    <svg
      className="site-header__logo-icon"
      width="32"
      height="32"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M6.5 11h19l-1.4 15.2a2 2 0 0 1-2 1.8H9.9a2 2 0 0 1-2-1.8L6.5 11z"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M11.5 11V9a4.5 4.5 0 0 1 9 0v2"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function Chevron() {
  return (
    <svg
      className="site-header__chevron"
      width="16"
      height="16"
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fillRule="evenodd"
        d="M5.22 8.22a.75.75 0 011.06 0L10 11.94l3.72-3.72a.75.75 0 111.06 1.06l-4.25 4.25a.75.75 0 01-1.06 0L5.22 9.28a.75.75 0 010-1.06z"
        clipRule="evenodd"
      />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Main navigation (desktop row and mobile panel share the list)
// ---------------------------------------------------------------------------
/** Active = the item's URL is the page shown (path + query, ignoring `simulate`). */
function isActive(href: string, pathname: string, search: string): boolean {
  const target = new URL(href, "http://local");
  const norm = (q: string) => {
    const p = new URLSearchParams(q);
    p.delete("simulate");
    p.sort();
    return p.toString();
  };
  return target.pathname === pathname && norm(target.search) === norm(search);
}

function NavList({
  items,
  pathname,
  search,
  variant,
  onNavigate,
}: {
  items: MainNavItem[];
  pathname: string | null;
  search: string;
  variant: "bar" | "panel";
  onNavigate?: () => void;
}) {
  return (
    <ul className={`main-nav main-nav--${variant}`}>
      {items.map((item) => {
        const tone = item.tone === "sale" ? " main-nav__item--sale" : "";
        // Sale shows a red "%" after its label (decorative, not read out)
        const label =
          item.tone === "sale" ? (
            <>
              {item.label}
              <span className="main-nav__percent" aria-hidden="true">
                %
              </span>
            </>
          ) : (
            item.label
          );
        if (!item.href) {
          return (
            <li key={item.key}>
              <span
                className={`main-nav__item main-nav__item--placeholder${tone}`}
                aria-disabled="true"
                title={`${item.label}: coming soon`}
              >
                {label}
                <span className="sr-only"> (coming soon)</span>
              </span>
            </li>
          );
        }
        const active =
          pathname !== null && isActive(item.href, pathname, search);
        return (
          <li key={item.key}>
            <Link
              href={item.href}
              className={`main-nav__item${tone}`}
              aria-current={active ? "page" : undefined}
              onClick={onNavigate}
            >
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Reads the query string for the active state; needs its own Suspense boundary. */
function NavListWithQuery(
  props: Omit<React.ComponentProps<typeof NavList>, "search" | "pathname">,
) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  return (
    <NavList {...props} pathname={pathname} search={searchParams.toString()} />
  );
}

function MainNav(
  props: Omit<React.ComponentProps<typeof NavList>, "search" | "pathname">,
) {
  return (
    <Suspense fallback={<NavList {...props} pathname={null} search="" />}>
      <NavListWithQuery {...props} />
    </Suspense>
  );
}

// ---------------------------------------------------------------------------
// Account dropdown
// ---------------------------------------------------------------------------
function AccountDropdown() {
  const [isOpen, setIsOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const { data: session } = authClient.useSession();
  const sessionUser = session?.user ?? null;
  const isLoggedIn = Boolean(sessionUser);
  const [workspaceState, setWorkspaceState] = useState<{
    userId: string;
    links: Array<{
      id:
        | "invoices"
        | "promotions"
        | "customers"
        | "shipments"
        | "staff"
        | "seller";
      href: string;
      label: string;
    }>;
  } | null>(null);

  useEffect(() => {
    const userId = sessionUser?.id;
    if (!userId) return;

    let cancelled = false;
    fetch("/api/v1/storefront/workspaces", {
      method: "GET",
      headers: { Accept: "application/json" },
    })
      .then((response) =>
        response.ok
          ? (response.json() as Promise<{
              data?: {
                workspaces?: Array<{
                  id:
                    | "invoices"
                    | "promotions"
                    | "customers"
                    | "shipments"
                    | "staff"
                    | "seller";
                  href: string;
                  label: string;
                }>;
              };
            }>)
          : null,
      )
      .then((payload) => {
        if (!cancelled) {
          setWorkspaceState({
            userId,
            links: payload?.data?.workspaces ?? [],
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setWorkspaceState({ userId, links: [] });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [sessionUser?.id]);

  const workspaceLinks =
    sessionUser?.id && workspaceState?.userId === sessionUser.id
      ? workspaceState.links
      : [];

  // While open: Escape closes and returns focus to the trigger; a click outside closes.
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };
    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node))
        setIsOpen(false);
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [isOpen]);

  const close = () => setIsOpen(false);

  const hasSellerDashboard = workspaceLinks.some((w) => w.id === "seller");
  const shopLinks = [
    { href: ROUTES.account, label: "My account", icon: ICONS.account },
    { href: ROUTES.orders, label: "Orders", icon: ORDERS_ICON_PATHS },
    { href: ROUTES.messages, label: "Support", icon: ICONS.message },
    ...(hasSellerDashboard
      ? []
      : [
          {
            href: ROUTES.seller,
            label: "Become a seller",
            icon: ICONS.dashboard,
          },
        ]),
  ];
  const workspaceIcons: Record<
    "invoices" | "promotions" | "customers" | "shipments" | "staff" | "seller",
    string | string[]
  > = {
    invoices: ICONS.orders,
    promotions: ICONS.external,
    customers: ICONS.profile,
    shipments: ICONS.orders,
    staff: ICONS.account,
    seller: ICONS.dashboard,
  };

  return (
    <div
      ref={containerRef}
      className="account-menu"
      data-open={isOpen || undefined}
      // Close when keyboard focus leaves the trigger and the menu
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-label="Account menu"
        aria-expanded={isOpen}
        aria-controls={menuId}
        onClick={() => setIsOpen((open) => !open)}
        className="site-header__action account-menu__trigger"
      >
        <Icon d={ICONS.user} />
        <span className="account-menu__label">Account</span>
        <Chevron />
      </button>

      {/* Shown on hover (mouse) or when opened via the trigger (click / Enter / Space) */}
      <div id={menuId} className="account-menu__panel">
        <p className="account-menu__welcome">
          Welcome
          {sessionUser?.name?.trim()
            ? `, ${sessionUser.name.trim().split(/\s+/)[0]}`
            : ""}
        </p>

        <nav aria-label="Account navigation" className="account-menu__section">
          <ul>
            {workspaceLinks.map((link, index) => (
              <li
                key={link.href}
                className={
                  index === workspaceLinks.length - 1
                    ? "account-menu__staff-item account-menu__staff-divider"
                    : "account-menu__staff-item"
                }
              >
                <Link
                  href={link.href}
                  onClick={close}
                  className="account-menu__link account-menu__link--staff"
                >
                  <Icon
                    d={workspaceIcons[link.id]}
                    className="account-menu__icon"
                  />
                  <span>{link.label}</span>
                </Link>
              </li>
            ))}
            {shopLinks.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  onClick={close}
                  className="account-menu__link"
                >
                  <Icon d={link.icon} className="account-menu__icon" />
                  <span>{link.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="account-menu__footer">
          {isLoggedIn ? (
            <button
              type="button"
              onClick={async () => {
                await authClient.signOut();
                close();
                router.refresh();
                if (isProtectedAccountRoute(pathname)) {
                  router.replace(loginWithReturn(pathname));
                }
              }}
              className="account-menu__primary"
            >
              Sign out
            </button>
          ) : (
            <>
              <Link
                href={ROUTES.login}
                onClick={close}
                className="account-menu__primary"
              >
                Login
              </Link>
              <p className="account-menu__register">
                New to Storefront?{" "}
                <Link href={ROUTES.register} onClick={close}>
                  Register now
                </Link>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Wishlist and cart (counts unchanged)
// ---------------------------------------------------------------------------
function CountBadge({ count }: { count: number }) {
  return (
    <span aria-hidden="true" className="site-header__badge">
      {count}
    </span>
  );
}

function WishlistIcon() {
  const count = useWishlistCount();
  return (
    <Link
      href={ROUTES.wishlist}
      aria-label={
        count
          ? `Wishlist, ${count} ${count === 1 ? "item" : "items"}`
          : "Wishlist, empty"
      }
      className="site-header__action"
      title="Wishlist"
    >
      <Icon d={ICONS.heart} />
      {count > 0 && <CountBadge count={count} />}
    </Link>
  );
}

function CartIcon() {
  // Number of items in the browser cart; unknown (no badge) until the cart has been read
  const itemCount = useCartSummary()?.itemCount ?? null;
  return (
    <Link
      href={ROUTES.cart}
      aria-label={
        itemCount
          ? `Cart, ${itemCount} ${itemCount === 1 ? "item" : "items"}`
          : "Cart, empty"
      }
      className="site-header__action"
      title="Cart"
    >
      <Icon d={ICONS.cart} />
      {itemCount !== null && itemCount > 0 && <CountBadge count={itemCount} />}
    </Link>
  );
}

function SearchForm({
  inputRef,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
}) {
  const params = useSearchParams();
  const current = params.get("q") ?? "";
  const [value, setValue] = useState(current);
  const suggestions =
    value.trim().length >= 2 ? shopSearch(mockProducts, value).slice(0, 6) : [];

  return (
    <div className="site-header__search-wrap">
      <form
        action={ROUTES.catalogue}
        method="get"
        className="site-header__search"
      >
        <Icon d={ICONS.search} className="site-header__search-icon" />
        <input
          ref={inputRef}
          name="q"
          type="search"
          value={value}
          placeholder="Search products…"
          aria-label="Search products"
          autoComplete="off"
          onChange={(event) => setValue(event.target.value)}
        />
        <button type="submit" className="site-header__search-submit">
          Search
        </button>
      </form>
      {suggestions.length > 0 && (
        <ul className="site-header__suggestions">
          {suggestions.map((product) => (
            <li key={product.productId}>
              <Link href={productUrl(product.productId)}>
                {product.name}
                <span>{product.category}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Header
// ---------------------------------------------------------------------------
export default function Header({ navItems }: { navItems: MainNavItem[] }) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchButtonRef = useRef<HTMLButtonElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const searchId = useId();
  const menuId = useId();
  const pathname = usePathname();
  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setMenuOpen(false);
    setSearchOpen(false);
  }

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
  }, [searchOpen]);

  // Escape closes the search or menu panel and returns focus to its button
  useEffect(() => {
    if (!searchOpen && !menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (searchOpen) {
        setSearchOpen(false);
        searchButtonRef.current?.focus();
      }
      if (menuOpen) {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [searchOpen, menuOpen]);

  return (
    <header className="site-header">
      <div className="site-header__inner max-w-screen-xl mx-auto">
        {/* ── Left: menu button (narrow screens) + logo ── */}
        <div className="site-header__start">
          <button
            ref={menuButtonRef}
            type="button"
            className="site-header__action site-header__menu-button"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls={menuId}
            onClick={() => {
              setMenuOpen((open) => !open);
              setSearchOpen(false);
            }}
          >
            <Icon d={menuOpen ? ICONS.close : ICONS.menu} />
          </button>
          <Link
            href={ROUTES.home}
            className="site-header__logo"
            aria-label="ERP Storefront home"
          >
            <BagLogo />
            <span className="site-header__logo-text">Storefront</span>
          </Link>
        </div>

        {/* ── Centre: main navigation (wide screens) ── */}
        <nav aria-label="Main navigation" className="site-header__nav">
          <MainNav items={navItems} variant="bar" />
        </nav>

        {/* ── Right: search → wishlist → cart → account ── */}
        <div
          className="site-header__actions"
          role="group"
          aria-label="Header actions"
        >
          <button
            ref={searchButtonRef}
            type="button"
            className="site-header__action"
            aria-label={searchOpen ? "Close search" : "Search"}
            aria-expanded={searchOpen}
            aria-controls={searchId}
            onClick={() => {
              setSearchOpen((open) => !open);
              setMenuOpen(false);
            }}
          >
            <Icon d={searchOpen ? ICONS.close : ICONS.search} />
          </button>
          <WishlistIcon />
          <CartIcon />
          <AccountDropdown />
        </div>
      </div>

      <div id={searchId} className="site-header__panel" hidden={!searchOpen}>
        <div className="max-w-screen-xl mx-auto site-header__panel-inner">
          <Suspense fallback={null}>
            <SearchForm inputRef={searchInputRef} />
          </Suspense>
        </div>
      </div>

      {/* ── Menu panel (narrow screens) ── */}
      <div
        id={menuId}
        className="site-header__panel site-header__menu-panel"
        hidden={!menuOpen}
      >
        <nav
          aria-label="Main navigation (menu)"
          className="max-w-screen-xl mx-auto site-header__panel-inner"
        >
          <MainNav
            items={navItems}
            variant="panel"
            onNavigate={() => setMenuOpen(false)}
          />
        </nav>
      </div>
    </header>
  );
}
