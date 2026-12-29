import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient, type ServiceType } from '@prisma/client';

const db = new PrismaClient();
async function seed() {
  if (process.env.DEMO_MODE !== 'true' || process.env.NODE_ENV === 'production')
    throw new Error('Seed is allowed only with DEMO_MODE=true in a local demo environment.');
  const adminPassword = process.env.DEMO_ADMIN_PASSWORD ?? '';
  const vendorPassword = process.env.DEMO_VENDOR_PASSWORD ?? '';
  if (
    [adminPassword, vendorPassword].some((x) => x.length < 12 || Buffer.byteLength(x) > 72) ||
    adminPassword === vendorPassword
  ) {
    throw new Error(
      'Set different DEMO_ADMIN_PASSWORD and DEMO_VENDOR_PASSWORD values, each 12–72 UTF-8 bytes, in backend/.env.',
    );
  }
  const adminEmail = (process.env.DEMO_ADMIN_EMAIL ?? 'admin@roadside.test').toLowerCase();
  await db.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      name: 'Demo Administrator',
      email: adminEmail,
      role: 'ADMIN',
      passwordHash: await bcrypt.hash(adminPassword, 12),
    },
  });
  const providers = [
    {
      email: 'central@roadside.test',
      name: 'Central Roadside (Demo)',
      reg: 'DEMO001',
      city: 'Kandy',
      lat: 7.2906,
      lng: 80.6337,
      coverage: 35,
      capacity: 3,
      services: ['TOWING', 'BATTERY', 'TYRE', 'MECHANICAL', 'UNKNOWN'] as ServiceType[],
    },
    {
      email: 'city@roadside.test',
      name: 'City Rescue (Demo)',
      reg: 'DEMO002',
      city: 'Colombo',
      lat: 6.9271,
      lng: 79.8612,
      coverage: 35,
      capacity: 2,
      services: ['TOWING', 'BATTERY', 'TYRE', 'FUEL', 'LOCKOUT', 'UNKNOWN'] as ServiceType[],
    },
    {
      email: 'metro@roadside.test',
      name: 'Metro Assist (Demo)',
      reg: 'DEMO003',
      city: 'Nugegoda',
      lat: 6.8724,
      lng: 79.8899,
      coverage: 25,
      capacity: 2,
      services: ['BATTERY', 'TYRE', 'MECHANICAL', 'UNKNOWN'] as ServiceType[],
    },
    {
      email: 'hill@roadside.test',
      name: 'Hill Country Auto (Demo)',
      reg: 'DEMO004',
      city: 'Peradeniya',
      lat: 7.2631,
      lng: 80.5968,
      coverage: 25,
      capacity: 2,
      services: ['BATTERY', 'TYRE', 'FUEL', 'MECHANICAL', 'UNKNOWN'] as ServiceType[],
    },
  ];
  const passwordHash = await bcrypt.hash(vendorPassword, 12);
  for (const p of providers) {
    await db.user.upsert({
      where: { email: p.email },
      update: {},
      create: {
        email: p.email,
        name: 'Demo Vendor Owner',
        passwordHash,
        role: 'VENDOR',
        vendor: {
          create: {
            name: p.name,
            registrationNo: p.reg,
            phone: '0000000000',
            address: p.city + ', Sri Lanka (synthetic)',
            isDemo: true,
            verification: 'APPROVED',
            accountStatus: 'ACTIVE',
            reviewNote: 'Synthetic seed record; no real verification performed.',
            reviewedAt: new Date(),
            branches: {
              create: {
                name: p.city + ' service base',
                address: p.city + ', Sri Lanka',
                latitude: p.lat,
                longitude: p.lng,
                coverageKm: p.coverage,
                capacity: p.capacity,
                approved: true,
                availability: 'ONLINE',
                offerings: {
                  create: p.services.map((service) => ({
                    service,
                    vehicleTypes: ['CAR', 'MOTORCYCLE', 'VAN', 'SUV', 'LIGHT_TRUCK'],
                  })),
                },
              },
            },
          },
        },
      },
    });
  }
  console.log(
    'Demo records ready. Admin:',
    adminEmail,
    '| Vendor: central@roadside.test or city@roadside.test',
  );
  console.log(
    'All vendor records are synthetic. Re-running seed does not reset passwords, statuses or bookings.',
  );
}
seed()
  .catch((error) => {
    console.error('Seed failed:', error instanceof Error ? error.message : 'Unknown error');
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
