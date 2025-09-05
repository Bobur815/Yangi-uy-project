import { Role } from "@prisma/client";

class AdminUpdateUserDto {
  fullName?: string;
  email?: string;
  role?: Role; // USER | SELLER | AGENT | ADMIN
  isDisabled?: boolean;
}

export default AdminUpdateUserDto