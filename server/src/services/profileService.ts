import { userDao, type UserChanges } from '../daos/userDao.ts';
import { HttpError } from '../httpError.ts';
import * as v from '../validate.ts';
import { toPublicUser, type PublicUser } from './authService.ts';
import { ordersForUser, type Order } from './orderService.ts';

/**
 * Reads a profile edit: any of firstName, lastName, address, card. Fields left out stay as they are.
 * Email, password and role can't be changed here. Shared by PUT /me and PUT /admin/users/:id.
 */
export function parseChanges(body: any): UserChanges {
  const c: UserChanges = {};
  if (body?.firstName !== undefined) c.firstName = v.str(body, 'firstName', 60);
  if (body?.lastName !== undefined) c.lastName = v.str(body, 'lastName', 60);
  if (body?.address !== undefined) c.address = v.address(body);
  if (body?.card !== undefined) c.card = v.card(body);
  if (Object.keys(c).length === 0) throw new HttpError(400, 'Nothing to update: send firstName, lastName, address or card');
  return c;
}

export function updateProfile(userId: number, body: unknown): PublicUser {
  const changes = parseChanges(body);
  if (!userDao.findById(userId)) throw new HttpError(404, 'User not found');
  userDao.update(userId, changes);
  return toPublicUser(userDao.findById(userId)!);
}

export function myOrders(userId: number): Order[] {
  return ordersForUser(userId);
}
