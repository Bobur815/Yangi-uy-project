/*
  Warnings:

  - Added the required column `rooms` to the `Listing` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "public"."Listing" ADD COLUMN     "rooms" TEXT NOT NULL;
