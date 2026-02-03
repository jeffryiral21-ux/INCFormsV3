import bcrypt from 'bcrypt';
import { PrismaClient, Role } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('admin123!', 10);
  const admin = await prisma.user.upsert({
    where: { email: 'admin@example.com' },
    update: {},
    create: {
      email: 'admin@example.com',
      passwordHash,
      displayName: 'Default Admin',
      roles: {
        create: [{ role: Role.ADMIN }]
      }
    }
  });

  const baseTypes = [
    { name: 'string', baseType: 'string' },
    { name: 'text', baseType: 'text' },
    { name: 'integer', baseType: 'integer' },
    { name: 'decimal', baseType: 'decimal' },
    { name: 'boolean', baseType: 'boolean' },
    { name: 'date', baseType: 'date' },
    { name: 'datetime', baseType: 'datetime' }
  ];

  for (const type of baseTypes) {
    await prisma.metaType.upsert({
      where: { name: type.name },
      update: {},
      create: type
    });
  }

  await prisma.metaMenu.upsert({
    where: { id: 'root-menu' },
    update: {},
    create: {
      id: 'root-menu',
      label: 'Data',
      route: '#',
      order: 1
    }
  });

  console.log('Seed completed. Admin user:', admin.email);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
