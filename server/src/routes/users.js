import express from 'express';
import bcrypt from 'bcrypt';
import { PrismaClient, Role } from '@prisma/client';

const router = express.Router();
const prisma = new PrismaClient();

router.get('/', async (req, res) => {
  const users = await prisma.user.findMany({ include: { roles: true } });
  return res.json(users.map((user) => ({
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    isActive: user.isActive,
    roles: user.roles.map((role) => role.role)
  })));
});

router.post('/', async (req, res) => {
  const { email, password, displayName, roles } = req.body;
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      displayName,
      roles: {
        create: (roles || [Role.VIEW_ONLY]).map((role) => ({ role }))
      }
    },
    include: { roles: true }
  });
  return res.status(201).json({
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    isActive: user.isActive,
    roles: user.roles.map((role) => role.role)
  });
});

router.put('/:id', async (req, res) => {
  const { displayName, isActive, roles } = req.body;
  const userId = req.params.id;
  if (roles) {
    await prisma.userRole.deleteMany({ where: { userId } });
    await prisma.userRole.createMany({
      data: roles.map((role) => ({ userId, role }))
    });
  }
  const user = await prisma.user.update({
    where: { id: userId },
    data: { displayName, isActive },
    include: { roles: true }
  });
  return res.json({
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    isActive: user.isActive,
    roles: user.roles.map((role) => role.role)
  });
});

router.delete('/:id', async (req, res) => {
  await prisma.userRole.deleteMany({ where: { userId: req.params.id } });
  await prisma.user.delete({ where: { id: req.params.id } });
  return res.status(204).end();
});

export default router;
