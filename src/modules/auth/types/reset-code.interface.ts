export interface ResetCode {
  code: string;
  expiresAt: number;
  attempts: number;
}
