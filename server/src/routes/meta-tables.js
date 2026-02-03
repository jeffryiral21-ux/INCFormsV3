import express from 'express';
import { PrismaClient } from '@prisma/client';

const router = express.Router();
const prisma = new PrismaClient();

router.get('/', async (req, res) => {
  const tables = await prisma.metaTable.findMany({
    include: { fields: { include: { type: true }, orderBy: { order: 'asc' } } }
  });
  return res.json(tables);
});

router.post('/', async (req, res) => {
  const { name, label, description, isActive } = req.body;
  const table = await prisma.metaTable.create({
    data: { name, label, description, isActive }
  });
  return res.status(201).json(table);
});

router.put('/:id', async (req, res) => {
  const { label, description, isActive } = req.body;
  const table = await prisma.metaTable.update({
    where: { id: req.params.id },
    data: { label, description, isActive }
  });
  return res.json(table);
});

router.delete('/:id', async (req, res) => {
  const tableId = req.params.id;
  await prisma.metaField.deleteMany({ where: { tableId } });
  await prisma.recordValue.deleteMany({ where: { record: { tableId } } });
  await prisma.record.deleteMany({ where: { tableId } });
  await prisma.metaTable.delete({ where: { id: tableId } });
  return res.status(204).end();
});

export default router;
