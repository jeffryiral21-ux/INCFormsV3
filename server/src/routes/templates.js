import express from 'express';
import { PrismaClient } from '@prisma/client';
import { normalizeRecordValues } from '../utils.js';

const router = express.Router();
const prisma = new PrismaClient();

router.get('/', async (req, res) => {
  const templates = await prisma.template.findMany();
  return res.json(templates);
});

router.get('/:id', async (req, res) => {
  const template = await prisma.template.findUnique({ where: { id: req.params.id } });
  if (!template) {
    return res.status(404).json({ error: 'Template not found' });
  }
  return res.json(template);
});

router.post('/', async (req, res) => {
  const { name, tableId, layoutJson, html, css } = req.body;
  const template = await prisma.template.create({
    data: { name, tableId, layoutJson, html, css, createdById: req.user?.id }
  });
  return res.status(201).json(template);
});

router.put('/:id', async (req, res) => {
  const { name, layoutJson, html, css } = req.body;
  const template = await prisma.template.update({
    where: { id: req.params.id },
    data: { name, layoutJson, html, css }
  });
  return res.json(template);
});

router.delete('/:id', async (req, res) => {
  await prisma.template.delete({ where: { id: req.params.id } });
  return res.status(204).end();
});

router.get('/:id/preview', async (req, res) => {
  const template = await prisma.template.findUnique({
    where: { id: req.params.id }
  });
  if (!template) {
    return res.status(404).json({ error: 'Template not found' });
  }
  const recordId = req.query.recordId;
  let populatedHtml = template.html;

  if (recordId) {
    const table = await prisma.metaTable.findUnique({
      where: { id: template.tableId },
      include: { fields: { include: { type: true } } }
    });
    const record = await prisma.record.findUnique({
      where: { id: recordId },
      include: { values: true }
    });
    if (table && record) {
      const values = normalizeRecordValues(record, table.fields);
      for (const [key, value] of Object.entries(values)) {
        const token = new RegExp(`{{\\s*${key}\\s*}}`, 'g');
        populatedHtml = populatedHtml.replace(token, value ?? '');
      }
    }
  }

  res.setHeader('Content-Type', 'text/html');
  return res.send(`<!DOCTYPE html>
<html>
<head>
<style>${template.css}</style>
</head>
<body>
${populatedHtml}
</body>
</html>`);
});

export default router;
