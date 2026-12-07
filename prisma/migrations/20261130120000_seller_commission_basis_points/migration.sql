-- Marketplace: commission rate per seller, in basis points (1200 = 12 %).
-- Existing shops get the default of 1000 (10 %). Checkout reads the rate at purchase and sends it
-- with the order line; Accounting calculates the commission. Marketplace only stores the rate.
ALTER TABLE "seller" ADD COLUMN "commissionBasisPoints" INTEGER NOT NULL DEFAULT 1000;
ALTER TABLE "seller" ADD CONSTRAINT "seller_valid_commission_basis_points"
    CHECK ("commissionBasisPoints" BETWEEN 0 AND 10000);
