-- CreateTable
CREATE TABLE "public"."ListingMetricsDaily" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 0,
    "uniqueViews" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ListingMetricsDaily_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ListingStat" (
    "listingId" TEXT NOT NULL,
    "viewsTotal" INTEGER NOT NULL DEFAULT 0,
    "uniqueTotal" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ListingStat_pkey" PRIMARY KEY ("listingId")
);

-- CreateIndex
CREATE INDEX "ListingMetricsDaily_date_idx" ON "public"."ListingMetricsDaily"("date");

-- CreateIndex
CREATE UNIQUE INDEX "ListingMetricsDaily_listingId_date_key" ON "public"."ListingMetricsDaily"("listingId", "date");

-- AddForeignKey
ALTER TABLE "public"."ListingMetricsDaily" ADD CONSTRAINT "ListingMetricsDaily_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "public"."Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ListingStat" ADD CONSTRAINT "ListingStat_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "public"."Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;
