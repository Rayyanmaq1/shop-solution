import { SellerSignIn } from "./seller-sign-in";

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

/** /seller for visitors: what selling involves, next to the sign-in card. */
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
        <SellerSignIn />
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
