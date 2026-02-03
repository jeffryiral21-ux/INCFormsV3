import express from 'express';
import { PrismaClient } from '@prisma/client';

const router = express.Router();
const prisma = new PrismaClient();

router.get('/', async (req, res) => {
  const types = await prisma.metaType.findMany();
  return res.json(types);
});

router.post('/', async (req, res) => {
  const { name, baseType, configJson } = req.body;
  const type = await prisma.metaType.create({
    data: { name, baseType, configJson }
  });
  return res.status(201).json(type);
});

router.put('/:id', async (req, res) => {
  const { name, baseType, configJson } = req.body;
  const type = await prisma.metaType.update({
    where: { id: req.params.id },
    data: { name, baseType, configJson }
  });
  return res.json(type);
});

router.delete('/:id', async (req, res) => {
  await prisma.metaType.delete({ where: { id: req.params.id } });
  return res.status(204).end();
});

export default router;
