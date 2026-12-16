import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const WEEKDAY_ALL = [1, 2, 3, 4, 5, 6];

async function main(): Promise<void> {
  console.log('Seeding database...');

  // Reset demo data so the seed can be re-run safely.
  await prisma.$transaction([
    prisma.appointment.deleteMany(),
    prisma.workingHours.deleteMany(),
    prisma.masterService.deleteMany(),
    prisma.pet.deleteMany(),
    prisma.service.deleteMany(),
    prisma.master.deleteMany(),
    prisma.user.deleteMany(),
  ]);

  const adminPassword = await bcrypt.hash('admin12345', 10);
  const clientPassword = await bcrypt.hash('client12345', 10);

  const admin = await prisma.user.create({
    data: {
      email: 'admin@groomer.local',
      passwordHash: adminPassword,
      name: 'Администратор',
      phone: '+79990000001',
      role: 'ADMIN',
    },
  });

  const client = await prisma.user.create({
    data: {
      email: 'client@groomer.local',
      passwordHash: clientPassword,
      name: 'Анна Петрова',
      phone: '+79990000002',
      role: 'CLIENT',
      pets: {
        create: [
          { name: 'Бублик', breed: 'Пудель', birthYear: 2021 },
          { name: 'Марсик', breed: 'Шпиц', birthYear: 2023 },
        ],
      },
    },
  });

  const serviceData = [
    { name: 'Гигиеническая стрижка', description: 'Короткая стрижка и уход', priceCents: 250000, durationMin: 60 },
    { name: 'Полная стрижка', description: 'Модельная стрижка с укладкой', priceCents: 450000, durationMin: 120 },
    { name: 'Купание и сушка', description: 'Шампунь, сушка, расчёсывание', priceCents: 150000, durationMin: 45 },
    { name: 'Стрижка когтей', description: 'Аккуратная обработка когтей', priceCents: 50000, durationMin: 15 },
  ];

  const services = await Promise.all(
    serviceData.map((data) => prisma.service.create({ data })),
  );

  const masterData = [
    { name: 'Ольга Смирнова', bio: 'Опыт 8 лет, любит пуделей и терьеров', phone: '+79990000011' },
    { name: 'Дмитрий Иванов', bio: 'Специалист по крупным породам', phone: '+79990000012' },
    { name: 'Екатерина Волкова', bio: 'Работает с выставочными собаками', phone: '+79990000013' },
  ];

  for (const [index, data] of masterData.entries()) {
    const master = await prisma.master.create({ data });

    // Two intervals per working day: 10:00-14:00 and 15:00-19:00.
    const hours = WEEKDAY_ALL.flatMap((weekday) => [
      { masterId: master.id, weekday, startMin: 600, endMin: 840 },
      { masterId: master.id, weekday, startMin: 900, endMin: 1140 },
    ]);
    // Sunday is a day off, Saturday is shorter for one of the masters.
    if (index === 2) {
      hours.push({ masterId: master.id, weekday: 0, startMin: 660, endMin: 1080 });
    }

    await prisma.workingHours.createMany({ data: hours });

    // Every master provides every service except the last one.
    const assigned = index === 2 ? services : services.slice(0, 3);
    await prisma.masterService.createMany({
      data: assigned.map((service) => ({ masterId: master.id, serviceId: service.id })),
    });
  }

  const masters = await prisma.master.findMany({ orderBy: { id: 'asc' } });

  // One upcoming demo appointment for the test client.
  const firstMaster = masters[0];
  const firstService = services[1];
  if (firstMaster && firstService) {
    const startsAt = new Date();
    startsAt.setDate(startsAt.getDate() + 2);
    startsAt.setHours(11, 0, 0, 0);

    await prisma.appointment.create({
      data: {
        userId: client.id,
        masterId: firstMaster.id,
        serviceId: firstService.id,
        startsAt,
        endsAt: new Date(startsAt.getTime() + firstService.durationMin * 60_000),
        status: 'CONFIRMED',
        petName: 'Бублик',
      },
    });
  }

  console.log('Seed completed.');
  console.log(`  admin  -> ${admin.email} / admin12345`);
  console.log(`  client -> ${client.email} / client12345`);
  console.log(`  services: ${services.length}, masters: ${masters.length}`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });