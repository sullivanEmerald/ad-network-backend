
import { AccountType } from "../../users/schemas/user.schema";

export interface JwtPayload {
    sub: string;
    accountType: AccountType,
    email: string;
    name: string;
}

export interface AuthenticatedUser {
    userId: string;
    accountType: AccountType,
    name: string;
    email: string;
}
