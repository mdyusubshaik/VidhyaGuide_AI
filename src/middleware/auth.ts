import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Please sign in first.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Missing authentication token.' });
    return;
  }

  try {
    req.user = await adminAuth.verifyIdToken(token);
    next();
    return;
  } catch (error) {
    const code = (error as { code?: string })?.code || 'invalid-token';
    console.warn(`Rejected Firebase ID token (${code}).`);
    res.status(401).json({ error: 'Unauthorized: Your session expired. Please sign in again.' });
    return;
  }
};

// Verifies any supplied Bearer token strictly (rejects forged/expired tokens with 401),
// while allowing stateless guest demo requests with no Authorization header.
export const optionalVerifiedAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    next();
    return;
  }
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Invalid authorization header.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Missing authentication token.' });
    return;
  }
  try {
    req.user = await adminAuth.verifyIdToken(token);
    next();
  } catch (error) {
    const code = (error as { code?: string })?.code || 'invalid-token';
    console.warn(`Rejected optional Firebase ID token (${code}).`);
    res.status(401).json({ error: 'Unauthorized: Your session expired. Please sign in again.' });
  }
};
