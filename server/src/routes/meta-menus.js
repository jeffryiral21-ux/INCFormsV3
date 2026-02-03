import express from 'express';
import { PrismaClient } from '@prisma/client';

const router = express.Router();
const prisma = new PrismaClient();

function isAdmin(user) {
  return user?.roles?.includes('ADMIN');
}

router.get('/', async (req, res) => {
  const menus = await prisma.metaMenu.findMany({ orderBy: { order: 'asc' } });
  return res.json(menus);
});

router.post('/', async (req, res) => {
  if (!isAdmin(req.user)) {
    return res.status(403).json({ error: 'Admin access required' });
  }
  const { label, route, parentId, tableId, order } = req.body;
  const menu = await prisma.metaMenu.create({
    data: { label, route, parentId, tableId, order }
  });
  return res.status(201).json(menu);
});

router.put('/:id', async (req, res) => {
  if (!isAdmin(req.user)) {
    return res.status(403).json({ error: 'Admin access required' });
  }
  const { label, route, parentId, tableId, order } = req.body;
  const menu = await prisma.metaMenu.update({
    where: { id: req.params.id },
    data: { label, route, parentId, tableId, order }
  });
  return res.json(menu);
});

router.delete('/:id', async (req, res) => {
  if (!isAdmin(req.user)) {
    return res.status(403).json({ error: 'Admin access required' });
  }
  await prisma.metaMenu.delete({ where: { id: req.params.id } });
  return res.status(204).end();
});

export default router;
