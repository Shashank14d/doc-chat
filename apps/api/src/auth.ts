import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
const SECRET = process.env.JWT_SECRET as string;
if (!SECRET || SECRET.length < 16) throw new Error("JWT_SECRET must be set (>=16 chars)");
const online = process.env.NODE_ENV === "production";
export const cookieOpts = { httpOnly: true, sameSite: (online ? "none" : "lax") as "none" | "lax", secure: online };
export type AuthedRequest = Request & { userId: string };
// Returns the token so the frontend can also send it as "Authorization: Bearer" (works even when browsers block cross-site cookies).
export function setSession(res: Response, userId: string): string {
  const token = jwt.sign({ sub: userId }, SECRET, { expiresIn: "7d" });
  res.cookie("session", token, { ...cookieOpts, maxAge: 7 * 864e5 });
  return token;
}
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization?.replace(/^Bearer /, "");
    const { sub } = jwt.verify(header || req.cookies?.session || "", SECRET) as { sub: string };
    (req as AuthedRequest).userId = sub; next();
  } catch { res.status(401).json({ error: "Not signed in" }); }
}
