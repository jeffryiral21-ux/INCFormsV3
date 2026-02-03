import express from 'express';
import { PrismaClient } from '@prisma/client';

const router = express.Router();
const prisma = new PrismaClient();

router.get('/table/:tableId', async (req, res) => {
  const fields = await prisma.metaField.findMany({
    where: { tableId: req.params.tableId },
    include: { type: true },
    orderBy: { order: 'asc' }
  });
  return res.json(fields);
});

router.post('/', async (req, res) => {
  const { tableId, name, label, typeId, isRequired, isUnique, defaultValue, validationJson, order } = req.body;
  const field = await prisma.metaField.create({
    data: { tableId, name, label, typeId, isRequired, isUnique, defaultValue, validationJson, order }
  });
  return res.status(201).json(field);
});

router.put('/:id', async (req, res) => {
  const { label, typeId, isRequired, isUnique, defaultValue, validationJson, order } = req.body;
  const field = await prisma.metaField.update({
    where: { id: req.params.id },
    data: { label, typeId, isRequired, isUnique, defaultValue, validationJson, order }
  });
  return res.json(field);
});

router.delete('/:id', async (req, res) => {
  await prisma.recordValue.deleteMany({ where: { fieldId: req.params.id } });
  await prisma.metaField.delete({ where: { id: req.params.id } });
  return res.status(204).end();
});

export default router;
