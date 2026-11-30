import { Router } from 'express';
import { requireAuth } from '../middleware/auth.ts';
import * as profileService from '../services/profileService.ts';

/** Controller for the signed-in user's own profile and order history. */
export const profileRouter = Router();

profileRouter.put('/me', requireAuth, (req, res) => {
  res.json({ user: profileService.updateProfile(req.session.userId!, req.body) });
});

profileRouter.get('/me/orders', requireAuth, (req, res) => {
  res.json({ orders: profileService.myOrders(req.session.userId!) });
});
