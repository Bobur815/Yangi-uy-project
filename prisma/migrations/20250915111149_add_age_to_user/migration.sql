-- AlterTable
ALTER TABLE "public"."Listing" ADD COLUMN     "features" JSONB,
ALTER COLUMN "availableFrom" SET DEFAULT CURRENT_TIMESTAMP;
