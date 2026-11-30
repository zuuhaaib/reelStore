import { Router } from 'express';
import { requireAdmin } from '../middleware/auth.ts';
import * as adminService from '../services/adminService.ts';

/** Controller for the admin back office: sales, customers, inventory. Admin role only. */
export const adminRouter = Router();

// Scoped to /admin so the check never runs for other /api routes mounted after this router.
adminRouter.use('/admin', requireAdmin);

adminRouter.get('/admin/orders', (req, res) => {
  res.json({ orders: adminService.listOrders(req.query) });
});

adminRouter.get('/admin/users', (_req, res) => {
  res.json({ users: adminService.listUsers() });
});

adminRouter.get('/admin/users/:id', (req, res) => {
  res.json(adminService.getUser(req.params.id));
});

adminRouter.put('/admin/users/:id', (req, res) => {
  res.json({ user: adminService.updateUser(req.params.id, req.body) });
});

adminRouter.post('/admin/items', (req, res) => {
  res.status(201).json({ item: adminService.createItem(req.body) });
});

adminRouter.put('/admin/items/:id', (req, res) => {
  res.json({ item: adminService.updateItem(req.params.id, req.body) });
});

adminRouter.get('/admin/inventory-log', (req, res) => {
  res.json({ entries: adminService.inventoryLog(req.query) });
});
