import express from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';

const router = express.Router();
const prisma = new PrismaClient();

router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  const user = await prisma.user.findUnique({
    where: { email },
    include: { roles: true }
  });
  if (!user || !user.isActive) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  const match = await bcrypt.compare(password, user.passwordHash);
  if (!match) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  const roles = user.roles.map((role) => role.role);
  const token = jwt.sign({ id: user.id, email: user.email, roles }, process.env.JWT_SECRET, {
    expiresIn: '8h'
  });
  return res.json({ token, user: { id: user.id, email: user.email, displayName: user.displayName, roles } });
});

export default router;
