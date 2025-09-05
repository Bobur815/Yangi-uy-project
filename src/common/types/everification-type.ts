export enum EVerificationTypes{
    REGISTER = 'register',
    RESET_PASSWORD = 'reset_password',
    EDIT_EMAIL = 'edit_email',
    RESEND_OTP = 'resend_otp'
}

export interface ICheckOtp{
    type:EVerificationTypes;
    email:string;
    otp:string
}