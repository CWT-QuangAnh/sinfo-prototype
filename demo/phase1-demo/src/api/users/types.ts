export type AccountRole = 'ADMIN' | 'QC_MANAGER' | 'QC_LEADER' | 'OPERATOR' | 'VIEWER';

export type Account = {
  id: number;
  username: string;
  fullName: string;
  email: string;
  role: string;        // raw DB code
  admin: boolean;      // derived: role === 'ADMIN'
  status: 'ACTIVE' | 'INACTIVE' | 'LOCKED';
  lastLoginAt: string | null;
};

export type CreateAccount = {
  username: string;
  fullName: string;
  email: string;
  role: AccountRole;
  password: string;
};
