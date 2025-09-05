import { IsEmail, IsString } from "class-validator";

class UpdateMeDto {
    @IsString()
    fullName?: string;

    @IsEmail()
    email?: string;
}

export default UpdateMeDto