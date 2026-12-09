import { prisma } from '../src/config/database.js';

const emails = ['inspector@example.test', 'conductor@smartmove.test', 'driver@example.test', 'passenger@example.test', 'manager@smartmove.test', 'kamana@gmail.com', 'kevin@gmail.com', 'superadmin@smartmove.test'];
const users = await prisma.users.findMany({
  where: { email: { in: emails } },
  include: { roles: { select: { name: true } }, company_staff: { include: { companies: { select: { id: true, name: true } } } } },
});
for (const u of users) {
  console.log(`USER ${u.id} ${u.email} role=${u.roles?.name} active=${u.is_active} companies=${u.company_staff.map((s) => `${s.companies.id}:${s.companies.name}`).join('|') || 'none'}`);
}

const future = new Date();
const schedules = await prisma.schedules.findMany({
  where: { status: { in: ['SCHEDULED', 'BOARDING'] }, departure_time: { gt: future } },
  orderBy: { departure_time: 'asc' },
  take: 20,
  include: { routes: { select: { origin_city: true, destination_city: true, company_id: true, is_active: true } }, buses: { select: { id: true, plate_number: true, is_active: true, operational_status: true, capacity: true } } },
});
console.log('\nFUTURE SCHEDULES', schedules.length);
for (const s of schedules) {
  console.log(`  S${s.id} ${s.routes.origin_city}->${s.routes.destination_city} co=${s.routes.company_id} dep=${s.departure_time.toISOString()} status=${s.status} bus=${s.buses.id} ${s.buses.plate_number} active=${s.buses.is_active} op=${s.buses.operational_status} cap=${s.buses.capacity} routeActive=${s.routes.is_active}`);
}

const companies = await prisma.companies.findMany({
  where: { id: { in: [1, 5] } },
  include: {
    routes: { where: { is_active: true }, select: { id: true, origin_city: true, destination_city: true } },
    buses: { where: { is_active: true, operational_status: 'ACTIVE' }, select: { id: true, plate_number: true, capacity: true } },
  },
});
console.log('\nCOMPANIES');
for (const c of companies) {
  console.log(`  C${c.id} ${c.name} routes=${c.routes.map((r) => `${r.id}:${r.origin_city}-${r.destination_city}`).join('|') || 'none'} buses=${c.buses.map((b) => `${b.id}:${b.plate_number}(${b.capacity})`).join('|') || 'none'}`);
}

await prisma.$disconnect();
