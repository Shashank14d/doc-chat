import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
const SECRET = process.env.JWT_SECRET!;
if (!SECRET || SECRET.length < 16) throw new Error("JWT_SECRET must be set (>=16 chars)");
// Online, web (Vercel) and API (Render) are different sites, so the cookie must be SameSite=None + Secure.
const online = process.env.NODE_ENV === "production";
export const cookieOpts = { httpOnly: true, sameSite: (online ? "none" : "lax") as "none" | "lax", secure: online };
export type AuthedRequest = Request & { userId: string };
export function setSession(res: Response, userId: string) {
  const token = jwt.sign({ sub: userId }, SECRET, { expiresIn: "7d" });
  res.cookie("session", token, { ...cookieOpts, maxAge: 7 * 864e5 });
}
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const { sub } = jwt.verify(req.cookies?.session ?? "", SECRET) as { sub: string };
    (req as AuthedRequest).userId = sub; next();
  } catch { res.status(401).json({ error: "Not signed in" }); }
}
