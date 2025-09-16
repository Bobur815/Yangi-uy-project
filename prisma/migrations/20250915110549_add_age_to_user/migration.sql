-- AlterTable
ALTER TABLE "public"."Category" ALTER COLUMN "imgUrl" DROP NOT NULL;

-- AlterTable
ALTER TABLE "public"."Listing" ADD COLUMN     "garages" TEXT;
