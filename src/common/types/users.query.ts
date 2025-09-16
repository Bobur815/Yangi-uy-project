import { Role } from "@prisma/client";

export type UsersQuery = {
  search?: string;
  createdFrom?: string;
  createdTo?: string;
  offset?: number;
  limit?: number;
  hasAvatar?: string;  
  isDisabled?: string;  
  role?: Role;          
};