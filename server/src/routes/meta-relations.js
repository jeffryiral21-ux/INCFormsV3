import express from 'express';
import { PrismaClient } from '@prisma/client';

const router = express.Router();
const prisma = new PrismaClient();

router.get('/', async (req, res) => {
  const relations = await prisma.metaRelation.findMany();
  return res.json(relations);
});

router.post('/', async (req, res) => {
  const { fromTableId, toTableId, relationKind, junctionTableId, fkFieldFrom, fkFieldTo, cascadeRule } = req.body;
  const relation = await prisma.metaRelation.create({
    data: { fromTableId, toTableId, relationKind, junctionTableId, fkFieldFrom, fkFieldTo, cascadeRule }
  });
  return res.status(201).json(relation);
});

router.put('/:id', async (req, res) => {
  const { relationKind, junctionTableId, fkFieldFrom, fkFieldTo, cascadeRule } = req.body;
  const relation = await prisma.metaRelation.update({
    where: { id: req.params.id },
    data: { relationKind, junctionTableId, fkFieldFrom, fkFieldTo, cascadeRule }
  });
  return res.json(relation);
});

router.delete('/:id', async (req, res) => {
  await prisma.metaRelation.delete({ where: { id: req.params.id } });
  return res.status(204).end();
});

export default router;
