import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import authRoutes from './routes/auth.js';
import usersRoutes from './routes/users.js';
import metaTablesRoutes from './routes/meta-tables.js';
import metaFieldsRoutes from './routes/meta-fields.js';
import metaTypesRoutes from './routes/meta-types.js';
import metaRelationsRoutes from './routes/meta-relations.js';
import metaMenusRoutes from './routes/meta-menus.js';
import recordsRoutes from './routes/records.js';
import reportsRoutes from './routes/reports.js';
import templatesRoutes from './routes/templates.js';
import { authenticate, requireRole } from './middleware/auth.js';

dotenv.config();

const app = express();
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200
});

app.use(cors());
app.use(helmet());
app.use(express.json());
app.use(morgan('dev'));
app.use(limiter);

app.get('/health', (req, res) => res.json({ ok: true }));

app.use('/api/auth', authRoutes);

app.use('/api', authenticate);
app.use('/api/users', requireRole(['ADMIN']), usersRoutes);
app.use('/api/meta/tables', requireRole(['ADMIN']), metaTablesRoutes);
app.use('/api/meta/fields', requireRole(['ADMIN']), metaFieldsRoutes);
app.use('/api/meta/types', requireRole(['ADMIN']), metaTypesRoutes);
app.use('/api/meta/relations', requireRole(['ADMIN']), metaRelationsRoutes);
app.use('/api/meta/menus', requireRole(['ADMIN', 'WRITE', 'VIEW_ONLY']), metaMenusRoutes);
app.use('/api/records', requireRole(['ADMIN', 'WRITE', 'VIEW_ONLY']), recordsRoutes);
app.use('/api/reports', requireRole(['ADMIN', 'WRITE', 'VIEW_ONLY']), reportsRoutes);
app.use('/api/templates', requireRole(['ADMIN']), templatesRoutes);

app.get('/api/auth/me', (req, res) => {
  res.json({ user: req.user });
});

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientPath = path.resolve(__dirname, '../../client');
app.use(express.static(clientPath));

app.get('*', (req, res) => {
  res.sendFile(path.join(clientPath, 'index.html'));
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

const port = process.env.PORT || 4000;
app.listen(port, () => {
  console.log(`Server listening on ${port}`);
});
