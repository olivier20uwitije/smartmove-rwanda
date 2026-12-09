import { prisma } from '../src/config/database.js';
import { hashPassword } from '../src/utils/password.js';

const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'SmartMove@2026';

const ACCOUNTS = [
  { email: 'superadmin@smartmove.test', fullName: 'Demo Super Admin', role: 'SUPER_ADMIN', phone: '+250788100001' },
  { email: 'admin@smartmove.test', fullName: 'Demo Platform Admin', role: 'ADMIN', phone: '+250788100002' },
  { email: 'owner@smartmove.test', fullName: 'Demo Company Owner', role: 'TRANSPORT_COMPANY_OWNER', phone: '+250788100003', company: true, position: 'Managing Director' },
  { email: 'manager@smartmove.test', fullName: 'Demo Company Manager', role: 'COMPANY_MANAGER', phone: '+250788100004', company: true, position: 'Operations Manager' },
  { email: 'booking@smartmove.test', fullName: 'Demo Booking Agent', role: 'BOOKING_AGENT', phone: '+250788100005', company: true, position: 'Booking Agent' },
  { email: 'inspector@example.test', fullName: 'Demo Ticket Agent', role: 'TICKET_INSPECTOR', phone: '+250788100006', company: true, position: 'Ticket Agent', existing: true },
  { email: 'driver@example.test', fullName: 'Demo Driver', role: 'DRIVER', phone: '+250788100007', company: true, position: 'Driver', existing: true },
  { email: 'conductor@smartmove.test', fullName: 'Demo Conductor', role: 'CONDUCTOR', phone: '+250788100008', company: true, position: 'Conductor' },
  { email: 'passenger@example.test', fullName: 'Demo Passenger', role: 'PASSENGER', phone: '+250788100009', existing: true },
  { email: 'finance@smartmove.test', fullName: 'Demo Finance Officer', role: 'FINANCE_MANAGER', phone: '+250788100010', company: true, position: 'Finance Officer' },
  { email: 'support@smartmove.test', fullName: 'Demo Support Agent', role: 'CUSTOMER_SUPPORT', phone: '+250788100011' },
  { email: 'auditor@smartmove.test', fullName: 'Demo System Auditor', role: 'SYSTEM_AUDITOR', phone: '+250788100012' },
];

async function ensureUser(account, roleId, companyId, passwordHash) {
  let user = await prisma.users.findUnique({ where: { email: account.email } });

  if (!user) {
    user = await prisma.users.create({
      data: {
        role_id: roleId,
        full_name: account.fullName,
        email: account.email,
        phone: account.phone,
        password_hash: passwordHash,
        is_active: true,
      },
    });
    console.log(`Created ${account.email}`);
  } else {
    const data = { role_id: roleId, is_active: true };
    if (user.password_hash?.startsWith('REPLACE')) {
      data.password_hash = passwordHash;
    }
    user = await prisma.users.update({ where: { id: user.id }, data });
    console.log(`Reused ${account.email}`);
  }

  if (account.company && companyId) {
    await prisma.company_staff.upsert({
      where: {
        company_id_user_id: { company_id: companyId, user_id: user.id },
      },
      update: { position: account.position || 'Staff' },
      create: {
        company_id: companyId,
        user_id: user.id,
        position: account.position || 'Staff',
        hired_at: new Date(),
      },
    });

    // The legacy user_roles table has an incompatible INT/BIGINT foreign key
    // on this database, so company membership is recorded in company_staff.
  }

  const existingNotification = await prisma.notifications.findFirst({
    where: { user_id: user.id },
    select: { id: true },
  });

  if (!existingNotification) {
    await prisma.notifications.create({
      data: {
        user_id: user.id,
        channel: 'IN_APP',
        title: 'Welcome to your SmartMove dashboard',
        message:
          'Your role-based workspace is ready. Use the sidebar to open the resources available to your role.',
      },
    });
  }

  return user;
}

async function ensureSeats(bus) {
  const existing = await prisma.seats.count({ where: { bus_id: bus.id } });
  if (existing > 0) return;

  const capacity = Math.min(Math.max(bus.capacity || 40, 4), 60);
  const rows = Math.ceil(capacity / 4);
  let created = 0;

  for (let row = 1; row <= rows && created < capacity; row += 1) {
    for (const column of ['A', 'B', 'C', 'D']) {
      if (created >= capacity) break;
      await prisma.seats.create({
        data: {
          bus_id: bus.id,
          seat_number: `${row}${column}`,
          row_num: row,
          column_num: ['A', 'B', 'C', 'D'].indexOf(column) + 1,
          seat_type: row <= 2 ? 'VIP' : 'REGULAR',
        },
      });
      created += 1;
    }
  }
}

async function main() {
  console.log('Seeding SMARTMOVE demo accounts and sample operations (non-destructive)...');

  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const company = await prisma.companies.findFirst({ orderBy: { id: 'asc' } });
  if (!company) {
    throw new Error('No transport company exists. Cannot seed company-linked demo accounts.');
  }

  const users = {};

  for (const account of ACCOUNTS) {
    const role = await prisma.roles.findUnique({ where: { name: account.role } });
    if (!role) {
      throw new Error(`Role ${account.role} is missing. Run npm run seed:rbac first.`);
    }
    users[account.role] = await ensureUser(account, role.id, company.id, passwordHash);
  }

  const passenger = users.PASSENGER;

  const buses = await prisma.buses.findMany({ orderBy: { id: 'asc' } });
  for (const bus of buses) {
    await ensureSeats(bus);
  }

  const schedules = await prisma.schedules.findMany({ orderBy: { id: 'asc' }, take: 5 });
  const seat = await prisma.seats.findFirst({
    where: { bus_id: schedules[0]?.bus_id || buses[0]?.id },
    orderBy: { id: 'asc' },
  });
  const secondSeat = await prisma.seats.findFirst({
    where: { bus_id: schedules[1]?.bus_id || buses[0]?.id, id: { not: seat?.id } },
    orderBy: { id: 'asc' },
  });

  let confirmedBooking = null;

  if (schedules[0] && seat && passenger) {
    confirmedBooking = await prisma.bookings.findUnique({ where: { booking_ref: 'SMR-DEMO-0001' } });

    if (!confirmedBooking) {
      confirmedBooking = await prisma.bookings.create({
        data: {
          booking_ref: 'SMR-DEMO-0001',
          passenger_id: passenger.id,
          schedule_id: schedules[0].id,
          total_amount: schedules[0].base_price,
          status: 'CONFIRMED',
        },
      });

      await prisma.booking_passengers.create({
        data: {
          booking_id: confirmedBooking.id,
          schedule_id: schedules[0].id,
          seat_id: seat.id,
          passenger_name: passenger.full_name,
          passenger_phone: passenger.phone,
          ticket_number: 'SMR-TKT-0001',
          ticket_status: 'VALID',
        },
      });

      await prisma.booking_status_history.create({
        data: {
          booking_id: confirmedBooking.id,
          old_status: 'PENDING',
          new_status: 'CONFIRMED',
          changed_by: passenger.id,
          note: 'Demo booking confirmed',
        },
      });
      console.log('Created demo booking SMR-DEMO-0001');
    }

    const existingPayment = await prisma.payments.findUnique({
      where: { transaction_ref: 'SMR-PAY-0001' },
    });

    if (!existingPayment) {
      await prisma.payments.create({
        data: {
          booking_id: confirmedBooking.id,
          amount: confirmedBooking.total_amount,
          method: 'MTN_MOMO',
          transaction_ref: 'SMR-PAY-0001',
          status: 'SUCCESS',
          paid_at: new Date(),
        },
      });
      console.log('Created demo payment SMR-PAY-0001');
    }

    const payment = await prisma.payments.findUnique({
      where: { transaction_ref: 'SMR-PAY-0001' },
    });

    if (payment) {
      const existingRefund = await prisma.refunds.findFirst({
        where: { payment_id: payment.id },
      });
      if (!existingRefund) {
        await prisma.refunds.create({
          data: {
            payment_id: payment.id,
            amount: payment.amount,
            reason: 'Demo refund request for dashboard testing',
            status: 'REQUESTED',
          },
        });
        console.log('Created demo refund request');
      }
    }

    const existingComplaint = await prisma.complaints.findFirst({
      where: { passenger_id: passenger.id, subject: 'Demo: Delay on Kigali–Huye service' },
    });
    if (!existingComplaint) {
      const complaint = await prisma.complaints.create({
        data: {
          passenger_id: passenger.id,
          booking_id: confirmedBooking.id,
          subject: 'Demo: Delay on Kigali–Huye service',
          description:
            'This is a demo support request created to exercise the customer support dashboard.',
          status: 'OPEN',
        },
      });
      await prisma.support_messages.create({
        data: {
          complaint_id: complaint.id,
          sender_user_id: passenger.id,
          message: 'Could you confirm the revised departure time for this trip?',
        },
      });
      console.log('Created demo support request');
    }
  }

  if (schedules[1] && secondSeat && passenger) {
    const secondBooking = await prisma.bookings.findUnique({
      where: { booking_ref: 'SMR-DEMO-0002' },
    });

    if (!secondBooking) {
      const createdBooking = await prisma.bookings.create({
        data: {
          booking_ref: 'SMR-DEMO-0002',
          passenger_id: passenger.id,
          schedule_id: schedules[1].id,
          total_amount: schedules[1].base_price,
          status: 'PENDING',
        },
      });

      await prisma.booking_passengers.create({
        data: {
          booking_id: createdBooking.id,
          schedule_id: schedules[1].id,
          seat_id: secondSeat.id,
          passenger_name: passenger.full_name,
          passenger_phone: passenger.phone,
          ticket_number: 'SMR-TKT-0002',
          ticket_status: 'VALID',
        },
      });
      console.log('Created demo booking SMR-DEMO-0002');
    }
  }

  console.log('');
  console.log('Demo accounts (password for all: %s):', DEMO_PASSWORD);
  for (const account of ACCOUNTS) {
    console.log(`- ${account.role.padEnd(24)} ${account.email}`);
  }
  console.log('');
  console.log('Demo seed complete. No existing records were deleted or reset.');
}

main()
  .catch((error) => {
    console.error('Demo seed failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
