import { Deal, RentTerm } from "@prisma/client";

export type SortKey = 'new' | 'price_asc' | 'price_desc';
export interface FindPublicArgs {
  page?: string;
  limit?: string;

  q?: string;
  region?: string;
  district?: string;
  rooms?: string;        

  priceMin?: string;
  priceMax?: string;

  sort?: SortKey;
  deal?: Deal;
  rentTerm?: RentTerm;
  categoryId?: string;
}