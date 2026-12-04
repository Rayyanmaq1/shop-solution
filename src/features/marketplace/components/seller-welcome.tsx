import { withReturnPath } from "@/features/admin-identity";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";

const STEPS = [
  ["Set up your shop", "Add your shop name, contact details and address."],
  [
    "Add your products",
    "Include photos, prices, stock, and any sizes or colors.",
  ],
  [
    "Go live after approval",
    "A moderator checks your shop and each product first.",
  ],
];

/**
 * /seller for visitors: what selling involves, and links to the shared login.
 * Plain links load the page in full, so Storefront's global CSS on /login is
 * gone again when the visitor goes back.
 */
export function SellerWelcome() {
  return (
    <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_26rem] lg:gap-16">
      <div className="space-y-3">
        <h1 className="font-display text-4xl tracking-tight sm:text-5xl">
          Sell on the marketplace
        </h1>
        <p className="max-w-md text-lg text-muted-foreground">
          Open a shop, add your products and see your sales in one place.
        </p>
      </div>
      <div className="lg:row-span-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              <h2>Start selling</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Use your shop account. The same account works for buying and
              selling.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild className="min-h-11">
                <a href={withReturnPath("/login", "/seller")}>Sign in</a>
              </Button>
              <Button asChild variant="outline" className="min-h-11">
                <a href={withReturnPath("/signup", "/seller")}>
                  Create an account
                </a>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
      <section aria-labelledby="how-heading">
        <h2 id="how-heading" className="mb-4 font-semibold">
          How it works
        </h2>
        <ol className="max-w-xl divide-y rounded-xl border bg-card">
          {STEPS.map(([title, text], index) => (
            <li key={title} className="flex gap-4 p-5">
              <span
                aria-hidden="true"
                className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-foreground"
              >
                {index + 1}
              </span>
              <div>
                <h3 className="font-medium">{title}</h3>
                <p className="text-sm text-muted-foreground">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
