import type { Request, Response } from 'express';
import { AppError } from '../../utils/AppError';
import * as authService from './auth.service';
import type { LoginInput, RegisterInput } from './auth.types';

/**
 * Controllers only translate between HTTP and the service layer:
 * read the request, call a service function, send the response.
 * Errors thrown here are passed to the central error handler by Express 5.
 */

export async function register(req: Request, res: Response): Promise<void> {
  // req.body was already checked and cleaned by validateBody(registerSchema).
  const user = await authService.registerUser(req.body as RegisterInput);

  res.status(201).json({
    success: true,
    message: 'Registration successful',
    data: { user },
  });
}

export async function login(req: Request, res: Response): Promise<void> {
  const result = await authService.loginUser(req.body as LoginInput);

  res.json({
    success: true,
    message: 'Login successful',
    data: result,
  });
}

export async function me(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError(401, 'Authentication required');
  }
  const user = await authService.getCurrentUser(req.user.id);

  res.json({
    success: true,
    message: 'Current user fetched successfully',
    data: { user },
  });
}

export function logout(_req: Request, res: Response): void {
  // Access tokens are stateless: the server keeps no list of them, so it cannot
  // cancel one. Logging out means the client deletes its copy of the token.
  // The token itself stays valid until it expires.
  res.json({
    success: true,
    message:
      'Logged out. Delete the access token on the client; it remains valid until it expires.',
  });
}
