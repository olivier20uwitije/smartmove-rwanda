import { prisma } from '../src/config/database.js';
const buses = await prisma.buses.findMany({ where: { id: { in: [1,4,8,9] } }, select: { id: true, plate_number: true, capacity: true, company_id: true } });
for (const b of buses) {
  const seats = await prisma.seats.groupBy({ by: ['seat_type'], where: { bus_id: b.id, is_active: true }, _count: { _all: true } });
  const total = seats.reduce((s, x) => s + x._count._all, 0);
  console.log(`BUS ${b.id} ${b.plate_number} co=${b.company_id} cap=${b.capacity} activeSeats=${total} types=${seats.map((x) => `${x.seat_type}:${x._count._all}`).join(',')}`);
}
await prisma.$disconnect();
