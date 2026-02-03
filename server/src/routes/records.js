import express from 'express';
import { PrismaClient } from '@prisma/client';
import { mapValueToRecordValue, normalizeRecordValues, validateFieldValue } from '../utils.js';

const router = express.Router();
const prisma = new PrismaClient();

async function getTableWithFields(tableId) {
  return prisma.metaTable.findUnique({
    where: { id: tableId },
    include: { fields: { include: { type: true }, orderBy: { order: 'asc' } } }
  });
}

function hasWriteAccess(user) {
  return user?.roles?.includes('ADMIN') || user?.roles?.includes('WRITE');
}

router.get('/:tableId', async (req, res) => {
  const { tableId } = req.params;
  const { page = '1', pageSize = '20', search = '', sortField, sortDir = 'asc' } = req.query;
  const table = await getTableWithFields(tableId);
  if (!table) {
    return res.status(404).json({ error: 'Table not found' });
  }

  const records = await prisma.record.findMany({
    where: { tableId },
    include: { values: true }
  });

  const normalized = records.map((record) => ({
    id: record.id,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    values: normalizeRecordValues(record, table.fields)
  }));

  let filtered = normalized;
  if (search) {
    const lowered = search.toLowerCase();
    filtered = filtered.filter((record) =>
      Object.values(record.values).some((value) => String(value ?? '').toLowerCase().includes(lowered))
    );
  }

  const filterEntries = Object.entries(req.query).filter(([key]) => key.startsWith('filter_'));
  if (filterEntries.length) {
    filterEntries.forEach(([key, value]) => {
      const fieldName = key.replace('filter_', '');
      filtered = filtered.filter((record) => String(record.values[fieldName] ?? '').includes(String(value)));
    });
  }

  if (sortField) {
    filtered.sort((a, b) => {
      const left = a.values[sortField];
      const right = b.values[sortField];
      if (left === right) return 0;
      if (sortDir === 'desc') return left > right ? -1 : 1;
      return left > right ? 1 : -1;
    });
  }

  const pageNum = Number(page);
  const size = Number(pageSize);
  const start = (pageNum - 1) * size;
  const paged = filtered.slice(start, start + size);

  return res.json({
    data: paged,
    total: filtered.length,
    page: pageNum,
    pageSize: size
  });
});

router.get('/:tableId/:recordId', async (req, res) => {
  const { tableId, recordId } = req.params;
  const table = await getTableWithFields(tableId);
  if (!table) {
    return res.status(404).json({ error: 'Table not found' });
  }
  const record = await prisma.record.findUnique({
    where: { id: recordId },
    include: { values: true }
  });
  if (!record) {
    return res.status(404).json({ error: 'Record not found' });
  }
  return res.json({
    id: record.id,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    values: normalizeRecordValues(record, table.fields)
  });
});

router.post('/:tableId', async (req, res) => {
  if (!hasWriteAccess(req.user)) {
    return res.status(403).json({ error: 'Write access required' });
  }
  const { tableId } = req.params;
  const table = await getTableWithFields(tableId);
  if (!table) {
    return res.status(404).json({ error: 'Table not found' });
  }

  const errors = [];
  for (const field of table.fields) {
    const value = req.body[field.name];
    const error = validateFieldValue(field, field.type, value);
    if (error) errors.push(error);
    if (field.isUnique && value) {
      const existing = await prisma.recordValue.findFirst({
        where: {
          fieldId: field.id,
          valueText: field.type.baseType === 'string' || field.type.baseType === 'text' ? String(value) : undefined,
          valueNumber: ['integer', 'decimal'].includes(field.type.baseType) ? Number(value) : undefined,
          valueBool: field.type.baseType === 'boolean' ? value === true || value === 'true' : undefined,
          valueDate: field.type.baseType === 'date' ? new Date(value) : undefined,
          valueDatetime: field.type.baseType === 'datetime' ? new Date(value) : undefined
        }
      });
      if (existing) errors.push(`${field.label} must be unique`);
    }
  }

  if (errors.length) {
    return res.status(400).json({ errors });
  }

  const record = await prisma.record.create({
    data: {
      tableId,
      createdById: req.user?.id
    }
  });

  for (const field of table.fields) {
    const value = req.body[field.name] ?? field.defaultValue;
    const mapped = mapValueToRecordValue(field.type.baseType, value);
    await prisma.recordValue.create({
      data: {
        recordId: record.id,
        fieldId: field.id,
        ...mapped
      }
    });
  }

  return res.status(201).json({ id: record.id });
});

router.put('/:tableId/:recordId', async (req, res) => {
  if (!hasWriteAccess(req.user)) {
    return res.status(403).json({ error: 'Write access required' });
  }
  const { tableId, recordId } = req.params;
  const table = await getTableWithFields(tableId);
  if (!table) {
    return res.status(404).json({ error: 'Table not found' });
  }

  const errors = [];
  for (const field of table.fields) {
    const value = req.body[field.name];
    const error = validateFieldValue(field, field.type, value);
    if (error) errors.push(error);
    if (field.isUnique && value) {
      const existing = await prisma.recordValue.findFirst({
        where: {
          fieldId: field.id,
          recordId: { not: recordId },
          valueText: field.type.baseType === 'string' || field.type.baseType === 'text' ? String(value) : undefined,
          valueNumber: ['integer', 'decimal'].includes(field.type.baseType) ? Number(value) : undefined,
          valueBool: field.type.baseType === 'boolean' ? value === true || value === 'true' : undefined,
          valueDate: field.type.baseType === 'date' ? new Date(value) : undefined,
          valueDatetime: field.type.baseType === 'datetime' ? new Date(value) : undefined
        }
      });
      if (existing) errors.push(`${field.label} must be unique`);
    }
  }

  if (errors.length) {
    return res.status(400).json({ errors });
  }

  for (const field of table.fields) {
    const value = req.body[field.name];
    const mapped = mapValueToRecordValue(field.type.baseType, value);
    await prisma.recordValue.upsert({
      where: { recordId_fieldId: { recordId, fieldId: field.id } },
      update: mapped,
      create: { recordId, fieldId: field.id, ...mapped }
    });
  }

  await prisma.record.update({ where: { id: recordId }, data: {} });
  return res.json({ id: recordId });
});

router.delete('/:tableId/:recordId', async (req, res) => {
  if (!hasWriteAccess(req.user)) {
    return res.status(403).json({ error: 'Write access required' });
  }
  await prisma.recordValue.deleteMany({ where: { recordId: req.params.recordId } });
  await prisma.record.delete({ where: { id: req.params.recordId } });
  return res.status(204).end();
});

export default router;
