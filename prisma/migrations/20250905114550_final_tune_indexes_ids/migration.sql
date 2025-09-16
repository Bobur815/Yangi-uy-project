/*
  Warnings:

  - You are about to drop the column `type` on the `Listing` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[userId]` on the table `Contact` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `categoryId` to the `Listing` table without a default value. This is not possible if the table is not empty.
  - Added the required column `deal` to the `Listing` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "public"."Deal" AS ENUM ('SALE', 'RENT');

-- CreateEnum
CREATE TYPE "public"."RentTerm" AS ENUM ('MONTHLY', 'LONG_TERM', 'DAILY');

-- CreateEnum
CREATE TYPE "public"."RequestType" AS ENUM ('INTERESTED', 'QUALIFIED');

-- CreateEnum
CREATE TYPE "public"."RequestStatus" AS ENUM ('NEW', 'CONTACTED', 'SCHEDULED', 'NO_SHOW', 'CLOSED_WON', 'CLOSED_LOST', 'CANCELLED');

-- DropIndex
DROP INDEX "public"."User_googleId_idx";

-- AlterTable
ALTER TABLE "public"."Listing" DROP COLUMN "type",
ADD COLUMN     "availableFrom" TIMESTAMP(3),
ADD COLUMN     "categoryId" INTEGER NOT NULL,
ADD COLUMN     "deal" "public"."Deal" NOT NULL,
ADD COLUMN     "rentTerm" "public"."RentTerm";

-- DropEnum
DROP TYPE "public"."ListingType";

-- DropEnum
DROP TYPE "public"."Provider";

-- CreateTable
CREATE TABLE "public"."Category" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "imgUrl" TEXT NOT NULL,

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Review" (
    "id" TEXT NOT NULL,
    "cleanliness" DOUBLE PRECISION NOT NULL,
    "communication" DOUBLE PRECISION NOT NULL,
    "checkIn" DOUBLE PRECISION NOT NULL,
    "accuracy" DOUBLE PRECISION NOT NULL,
    "location" DOUBLE PRECISION NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "message" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Review_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Request" (
    "id" TEXT NOT NULL,
    "meetingAt" TIMESTAMP(3),
    "phone" TEXT,
    "email" TEXT,
    "message" TEXT NOT NULL,
    "type" "public"."RequestType" NOT NULL DEFAULT 'INTERESTED',
    "status" "public"."RequestStatus" NOT NULL DEFAULT 'NEW',
    "buyerId" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Request_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Category_name_key" ON "public"."Category"("name");

-- CreateIndex
CREATE INDEX "Review_listingId_idx" ON "public"."Review"("listingId");

-- CreateIndex
CREATE INDEX "Review_userId_idx" ON "public"."Review"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Review_userId_listingId_key" ON "public"."Review"("userId", "listingId");

-- CreateIndex
CREATE INDEX "Request_buyerId_idx" ON "public"."Request"("buyerId");

-- CreateIndex
CREATE INDEX "Request_listingId_idx" ON "public"."Request"("listingId");

-- CreateIndex
CREATE INDEX "Request_type_status_idx" ON "public"."Request"("type", "status");

-- CreateIndex
CREATE INDEX "Request_meetingAt_idx" ON "public"."Request"("meetingAt");

-- CreateIndex
CREATE INDEX "Request_createdAt_idx" ON "public"."Request"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Contact_userId_key" ON "public"."Contact"("userId");

-- CreateIndex
CREATE INDEX "Listing_deal_rentTerm_status_price_idx" ON "public"."Listing"("deal", "rentTerm", "status", "price");

-- CreateIndex
CREATE INDEX "Listing_categoryId_region_district_idx" ON "public"."Listing"("categoryId", "region", "district");

-- CreateIndex
CREATE INDEX "Listing_sellerId_idx" ON "public"."Listing"("sellerId");

-- CreateIndex
CREATE INDEX "Listing_createdAt_idx" ON "public"."Listing"("createdAt");

-- CreateIndex
CREATE INDEX "User_role_isDisabled_idx" ON "public"."User"("role", "isDisabled");

-- CreateIndex
CREATE INDEX "User_createdAt_idx" ON "public"."User"("createdAt");

-- AddForeignKey
ALTER TABLE "public"."Listing" ADD CONSTRAINT "Listing_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "public"."Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Review" ADD CONSTRAINT "Review_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "public"."Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Review" ADD CONSTRAINT "Review_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Request" ADD CONSTRAINT "Request_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "public"."Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Request" ADD CONSTRAINT "Request_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
