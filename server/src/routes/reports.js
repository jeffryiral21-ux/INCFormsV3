import express from 'express';
import { PrismaClient } from '@prisma/client';
import { normalizeRecordValues } from '../utils.js';

const router = express.Router();
const prisma = new PrismaClient();

function hasWriteAccess(user) {
  return user?.roles?.includes('ADMIN') || user?.roles?.includes('WRITE');
}

router.get('/', async (req, res) => {
  const reports = await prisma.report.findMany();
  return res.json(reports);
});

router.post('/', async (req, res) => {
  if (!hasWriteAccess(req.user)) {
    return res.status(403).json({ error: 'Write access required' });
  }
  const { name, tableId, definitionJson, permissionsJson } = req.body;
  const report = await prisma.report.create({
    data: { name, tableId, definitionJson, permissionsJson, createdById: req.user?.id }
  });
  return res.status(201).json(report);
});

router.put('/:id', async (req, res) => {
  if (!hasWriteAccess(req.user)) {
    return res.status(403).json({ error: 'Write access required' });
  }
  const { name, definitionJson, permissionsJson } = req.body;
  const report = await prisma.report.update({
    where: { id: req.params.id },
    data: { name, definitionJson, permissionsJson }
  });
  return res.json(report);
});

router.delete('/:id', async (req, res) => {
  if (!hasWriteAccess(req.user)) {
    return res.status(403).json({ error: 'Write access required' });
  }
  await prisma.report.delete({ where: { id: req.params.id } });
  return res.status(204).end();
});

router.post('/:id/run', async (req, res) => {
  const report = await prisma.report.findUnique({
    where: { id: req.params.id }
  });
  if (!report) {
    return res.status(404).json({ error: 'Report not found' });
  }
  const definition = report.definitionJson;
  const table = await prisma.metaTable.findUnique({
    where: { id: report.tableId },
    include: { fields: { include: { type: true }, orderBy: { order: 'asc' } } }
  });
  if (!table) {
    return res.status(404).json({ error: 'Table not found' });
  }

  const records = await prisma.record.findMany({
    where: { tableId: report.tableId },
    include: { values: true }
  });
  let data = records.map((record) => ({
    id: record.id,
    values: normalizeRecordValues(record, table.fields)
  }));

  if (definition?.filters) {
    for (const filter of definition.filters) {
      data = data.filter((item) => String(item.values[filter.field] ?? '').includes(filter.value));
    }
  }

  if (definition?.columns && definition.columns.length) {
    data = data.map((item) => ({
      id: item.id,
      values: definition.columns.reduce((acc, column) => {
        acc[column] = item.values[column];
        return acc;
      }, {})
    }));
  }

  const aggregates = {};
  if (definition?.aggregates) {
    for (const aggregate of definition.aggregates) {
      const values = data.map((item) => Number(item.values[aggregate.field] || 0));
      if (aggregate.type === 'count') {
        aggregates[`${aggregate.field}_count`] = values.length;
      }
      if (aggregate.type === 'sum') {
        aggregates[`${aggregate.field}_sum`] = values.reduce((a, b) => a + b, 0);
      }
      if (aggregate.type === 'avg') {
        aggregates[`${aggregate.field}_avg`] = values.reduce((a, b) => a + b, 0) / Math.max(values.length, 1);
      }
    }
  }

  return res.json({ data, aggregates });
});

export default router;
