import type { Role } from "../auth/roles.js";

export type AuthContext = {
  userId: string;
  email: string | null;
  role: Role;
  emailVerified: boolean;
  mfaRequired: boolean;
  mfaVerified: boolean;
  aal: string;
  token: string;
};

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      auth?: AuthContext;
      rawBody?: Buffer;
    }
  }
}

export {};
