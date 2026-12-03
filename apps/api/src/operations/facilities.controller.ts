import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { and, asc, count, desc, eq, ilike, inArray, lt, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { ParentPrincipal, Principal, StudentPrincipal } from '../auth/auth.types';
import { CurrentUser, ForAudience, LEADERSHIP, Roles } from '../auth/decorators';
import { todayInLagos } from '../common/access';
import { found, parse, uuidParam } from '../common/validation';
import { Tx } from '../db/client';
import { DbService } from '../db/db.service';
import {
  classes,
  hostelAllocations,
  hostelRooms,
  hostels,
  libraryBooks,
  libraryLoans,
  staff,
  studentGuardians,
  students,
  transportAssignments,
  transportRoutes,
} from '../db/schema';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const hostelSchema = z.object({
  name: z.string().trim().min(2).max(60),
  gender: z.enum(['male', 'female', 'mixed']).default('mixed'),
  warden: z.string().trim().max(80).nullable().optional(),
  wardenPhone: z.string().trim().max(20).nullable().optional(),
});
const roomSchema = z.object({ name: z.string().trim().min(1).max(40), capacity: z.number().int().min(1).max(100) });
const allocateSchema = z.object({ studentId: z.string().uuid(), roomId: z.string().uuid(), bed: z.string().trim().max(20).optional() });
const bookSchema = z.object({
  title: z.string().trim().min(1).max(200),
  author: z.string().trim().max(120).nullable().optional(),
  isbn: z.string().trim().max(20).nullable().optional(),
  category: z.string().trim().max(60).nullable().optional(),
  shelf: z.string().trim().max(30).nullable().optional(),
  copies: z.number().int().min(1).max(1000).default(1),
});
const lendSchema = z.object({
  bookId: z.string().uuid(),
  studentId: z.string().uuid().optional(),
  staffId: z.string().uuid().optional(),
  dueOn: isoDate,
});
const routeSchema = z.object({
  name: z.string().trim().min(2).max(60),
  vehicle: z.string().trim().max(60).nullable().optional(),
  driverName: z.string().trim().max(80).nullable().optional(),
  driverPhone: z.string().trim().max(20).nullable().optional(),
  capacity: z.number().int().min(1).max(100).default(18),
  feeKobo: z.number().int().min(0).max(1_000_000_000).default(0),
  stops: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
  pickupTime: z.string().trim().max(10).nullable().optional(),
});
const assignSchema = z.object({ studentId: z.string().uuid(), routeId: z.string().uuid(), stop: z.string().trim().max(60).optional() });

const studentName = sql<string>`${students.lastName} || ' ' || ${students.firstName}`;

async function assertGuardian(tx: Tx, guardianId: string, studentId: string) {
  const [link] = await tx.select().from(studentGuardians).where(and(eq(studentGuardians.guardianId, guardianId), eq(studentGuardians.studentId, studentId)));
  if (!link) throw new NotFoundException('Student not found');
}

async function copiesOut(tx: Tx, bookId: string): Promise<number> {
  const [{ n }] = await tx.select({ n: count() }).from(libraryLoans).where(and(eq(libraryLoans.bookId, bookId), eq(libraryLoans.status, 'out')));
  return Number(n);
}

/** Boarding houses, rooms and who sleeps where. */
@Roles(...LEADERSHIP)
@Controller('hostels')
export class HostelController {
  constructor(private readonly dbs: DbService) {}

  @Get()
  list(@CurrentUser() u: Principal) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const houses = await tx.select().from(hostels).orderBy(asc(hostels.name));
      const rooms = await tx.select().from(hostelRooms).orderBy(asc(hostelRooms.name));
      const beds = await tx
        .select({ id: hostelAllocations.id, roomId: hostelAllocations.roomId, studentId: hostelAllocations.studentId, bed: hostelAllocations.bed, name: studentName, admissionNumber: students.admissionNumber, className: classes.name, arm: classes.arm })
        .from(hostelAllocations)
        .innerJoin(students, eq(students.id, hostelAllocations.studentId))
        .leftJoin(classes, eq(classes.id, students.classId))
        .orderBy(asc(students.lastName));
      return houses.map((h) => {
        const mine = rooms.filter((r) => r.hostelId === h.id).map((r) => ({ ...r, occupants: beds.filter((b) => b.roomId === r.id) }));
        const capacity = mine.reduce((s, r) => s + r.capacity, 0);
        const occupied = mine.reduce((s, r) => s + r.occupants.length, 0);
        return { ...h, rooms: mine, capacity, occupied };
      });
    });
  }

  @Post()
  async create(@CurrentUser() u: Principal, @Body() body: unknown) {
    const input = parse(hostelSchema, body);
    const [row] = await this.dbs.withSchool(u.schoolId, (tx) => tx.insert(hostels).values({ ...input, schoolId: u.schoolId }).returning());
    return row;
  }

  @Post(':id/rooms')
  addRoom(@CurrentUser() u: Principal, @Param('id') id: string, @Body() body: unknown) {
    const input = parse(roomSchema, body);
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const [h] = await tx.select().from(hostels).where(eq(hostels.id, parse(uuidParam, id)));
      found(h, 'Hostel');
      const [row] = await tx.insert(hostelRooms).values({ ...input, schoolId: u.schoolId, hostelId: h.id }).returning();
      return row;
    });
  }

  @Delete('rooms/:roomId')
  removeRoom(@CurrentUser() u: Principal, @Param('roomId') roomId: string) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const id = parse(uuidParam, roomId);
      const [{ n }] = await tx.select({ n: count() }).from(hostelAllocations).where(eq(hostelAllocations.roomId, id));
      if (Number(n) > 0) throw new BadRequestException('Move the students out of this room first');
      await tx.delete(hostelRooms).where(eq(hostelRooms.id, id));
      return { deleted: true };
    });
  }

  /** Puts a student in a room (moving them if they already have one). Checks room space and the hostel's gender. */
  @Put('allocations')
  allocate(@CurrentUser() u: Principal, @Body() body: unknown) {
    const input = parse(allocateSchema, body);
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const [room] = await tx.select({ room: hostelRooms, hostel: hostels }).from(hostelRooms).innerJoin(hostels, eq(hostels.id, hostelRooms.hostelId)).where(eq(hostelRooms.id, input.roomId));
      found(room, 'Room');
      const [student] = await tx.select().from(students).where(eq(students.id, input.studentId));
      found(student, 'Student');
      if (room.hostel.gender !== 'mixed' && student.gender && student.gender !== room.hostel.gender) {
        throw new BadRequestException(`${room.hostel.name} is a ${room.hostel.gender} hostel`);
      }
      const [{ n }] = await tx
        .select({ n: count() })
        .from(hostelAllocations)
        .where(and(eq(hostelAllocations.roomId, room.room.id), sql`${hostelAllocations.studentId} <> ${student.id}`));
      if (Number(n) >= room.room.capacity) throw new BadRequestException(`${room.room.name} is full (${room.room.capacity} beds)`);
      const [row] = await tx
        .insert(hostelAllocations)
        .values({ schoolId: u.schoolId, roomId: room.room.id, studentId: student.id, bed: input.bed })
        .onConflictDoUpdate({ target: hostelAllocations.studentId, set: { roomId: room.room.id, bed: input.bed ?? null, allocatedAt: new Date() } })
        .returning();
      return row;
    });
  }

  @Delete('allocations/:studentId')
  release(@CurrentUser() u: Principal, @Param('studentId') studentId: string) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      await tx.delete(hostelAllocations).where(eq(hostelAllocations.studentId, parse(uuidParam, studentId)));
      return { released: true };
    });
  }
}

/** The school library: books, lending, returns and student requests. */
@Controller('library')
export class LibraryController {
  constructor(private readonly dbs: DbService) {}

  @Get('books')
  books(@CurrentUser() u: Principal, @Query('q') q?: string) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const rows = await tx
        .select()
        .from(libraryBooks)
        .where(q ? or(ilike(libraryBooks.title, `%${q.slice(0, 60)}%`), ilike(libraryBooks.author, `%${q.slice(0, 60)}%`)) : undefined)
        .orderBy(asc(libraryBooks.title))
        .limit(500);
      const out = await tx.select({ bookId: libraryLoans.bookId, n: count() }).from(libraryLoans).where(eq(libraryLoans.status, 'out')).groupBy(libraryLoans.bookId);
      return rows.map((b) => {
        const lent = Number(out.find((o) => o.bookId === b.id)?.n ?? 0);
        return { ...b, out: lent, available: Math.max(0, b.copies - lent) };
      });
    });
  }

  @Roles(...LEADERSHIP)
  @Post('books')
  async addBook(@CurrentUser() u: Principal, @Body() body: unknown) {
    const input = parse(z.union([bookSchema, z.object({ books: z.array(bookSchema).min(1).max(500) })]), body);
    const rows = 'books' in input ? input.books : [input];
    const saved = await this.dbs.withSchool(u.schoolId, (tx) => tx.insert(libraryBooks).values(rows.map((r) => ({ ...r, schoolId: u.schoolId }))).returning());
    return 'books' in input ? { added: saved.length } : saved[0];
  }

  @Roles(...LEADERSHIP)
  @Patch('books/:id')
  async editBook(@CurrentUser() u: Principal, @Param('id') id: string, @Body() body: unknown) {
    const [row] = await this.dbs.withSchool(u.schoolId, (tx) =>
      tx.update(libraryBooks).set(parse(bookSchema.partial(), body)).where(eq(libraryBooks.id, parse(uuidParam, id))).returning(),
    );
    return found(row, 'Book');
  }

  /** Loans and requests, newest first. Overdue loans are flagged. */
  @Get('loans')
  loans(@CurrentUser() u: Principal, @Query('status') status?: string) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const rows = await tx
        .select({
          loan: libraryLoans,
          title: libraryBooks.title,
          student: studentName,
          admissionNumber: students.admissionNumber,
          staffName: staff.fullName,
        })
        .from(libraryLoans)
        .innerJoin(libraryBooks, eq(libraryBooks.id, libraryLoans.bookId))
        .leftJoin(students, eq(students.id, libraryLoans.studentId))
        .leftJoin(staff, eq(staff.id, libraryLoans.staffId))
        .where(status ? eq(libraryLoans.status, status.slice(0, 20)) : inArray(libraryLoans.status, ['requested', 'out']))
        .orderBy(desc(libraryLoans.requestedAt))
        .limit(500);
      const today = todayInLagos();
      return rows.map((r) => ({
        ...r.loan,
        title: r.title,
        borrower: r.student ? `${r.student} (${r.admissionNumber})` : (r.staffName ?? 'Unknown'),
        overdue: r.loan.status === 'out' && !!r.loan.dueOn && r.loan.dueOn < today,
      }));
    });
  }

  @Roles(...LEADERSHIP)
  @Post('loans')
  lend(@CurrentUser() u: Principal, @Body() body: unknown) {
    const input = parse(lendSchema, body);
    if (!input.studentId === !input.staffId) throw new BadRequestException('Lend to one student or one staff member');
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const [book] = await tx.select().from(libraryBooks).where(eq(libraryBooks.id, input.bookId));
      found(book, 'Book');
      if ((await copiesOut(tx, book.id)) >= book.copies) throw new BadRequestException('Every copy is out');
      const [row] = await tx
        .insert(libraryLoans)
        .values({ schoolId: u.schoolId, bookId: book.id, studentId: input.studentId, staffId: input.staffId, status: 'out', borrowedOn: todayInLagos(), dueOn: input.dueOn })
        .returning();
      return row;
    });
  }

  /** Approve a student's request (lend it), decline it, or mark a loan returned. */
  @Roles(...LEADERSHIP)
  @Patch('loans/:id')
  update(@CurrentUser() u: Principal, @Param('id') id: string, @Body() body: unknown) {
    const input = parse(z.object({ action: z.enum(['lend', 'decline', 'return']), dueOn: isoDate.optional() }), body);
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const [loan] = await tx.select().from(libraryLoans).where(eq(libraryLoans.id, parse(uuidParam, id)));
      found(loan, 'Loan');
      const today = todayInLagos();
      if (input.action === 'return') {
        if (loan.status !== 'out') throw new BadRequestException('This book is not out');
        const [row] = await tx.update(libraryLoans).set({ status: 'returned', returnedOn: today }).where(eq(libraryLoans.id, loan.id)).returning();
        return row;
      }
      if (loan.status !== 'requested') throw new BadRequestException('This request has already been handled');
      if (input.action === 'decline') {
        const [row] = await tx.update(libraryLoans).set({ status: 'declined' }).where(eq(libraryLoans.id, loan.id)).returning();
        return row;
      }
      const [book] = await tx.select().from(libraryBooks).where(eq(libraryBooks.id, loan.bookId));
      if ((await copiesOut(tx, loan.bookId)) >= book.copies) throw new BadRequestException('Every copy is out');
      const due = input.dueOn ?? new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
      const [row] = await tx.update(libraryLoans).set({ status: 'out', borrowedOn: today, dueOn: due }).where(eq(libraryLoans.id, loan.id)).returning();
      return row;
    });
  }

  /** Books out past their due date, for a reminder list. */
  @Roles(...LEADERSHIP)
  @Get('overdue')
  overdue(@CurrentUser() u: Principal) {
    return this.dbs.withSchool(u.schoolId, (tx) =>
      tx
        .select({ id: libraryLoans.id, title: libraryBooks.title, dueOn: libraryLoans.dueOn, student: studentName, admissionNumber: students.admissionNumber })
        .from(libraryLoans)
        .innerJoin(libraryBooks, eq(libraryBooks.id, libraryLoans.bookId))
        .leftJoin(students, eq(students.id, libraryLoans.studentId))
        .where(and(eq(libraryLoans.status, 'out'), lt(libraryLoans.dueOn, todayInLagos())))
        .orderBy(asc(libraryLoans.dueOn)),
    );
  }
}

/** School buses: routes, drivers and which students ride. */
@Roles(...LEADERSHIP)
@Controller('transport')
export class TransportController {
  constructor(private readonly dbs: DbService) {}

  @Get('routes')
  routes(@CurrentUser() u: Principal) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const rows = await tx.select().from(transportRoutes).orderBy(asc(transportRoutes.name));
      const riders = await tx
        .select({ routeId: transportAssignments.routeId, studentId: transportAssignments.studentId, stop: transportAssignments.stop, name: studentName, admissionNumber: students.admissionNumber, className: classes.name, arm: classes.arm })
        .from(transportAssignments)
        .innerJoin(students, eq(students.id, transportAssignments.studentId))
        .leftJoin(classes, eq(classes.id, students.classId))
        .orderBy(asc(students.lastName));
      return rows.map((r) => ({ ...r, riders: riders.filter((x) => x.routeId === r.id) }));
    });
  }

  @Post('routes')
  async create(@CurrentUser() u: Principal, @Body() body: unknown) {
    const input = parse(routeSchema, body);
    const [row] = await this.dbs.withSchool(u.schoolId, (tx) => tx.insert(transportRoutes).values({ ...input, schoolId: u.schoolId }).returning());
    return row;
  }

  @Patch('routes/:id')
  async edit(@CurrentUser() u: Principal, @Param('id') id: string, @Body() body: unknown) {
    const [row] = await this.dbs.withSchool(u.schoolId, (tx) =>
      tx.update(transportRoutes).set(parse(routeSchema.partial(), body)).where(eq(transportRoutes.id, parse(uuidParam, id))).returning(),
    );
    return found(row, 'Route');
  }

  @Put('riders')
  assign(@CurrentUser() u: Principal, @Body() body: unknown) {
    const input = parse(assignSchema, body);
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const [route] = await tx.select().from(transportRoutes).where(eq(transportRoutes.id, input.routeId));
      found(route, 'Route');
      const [{ n }] = await tx
        .select({ n: count() })
        .from(transportAssignments)
        .where(and(eq(transportAssignments.routeId, route.id), sql`${transportAssignments.studentId} <> ${input.studentId}`));
      if (Number(n) >= route.capacity) throw new BadRequestException(`${route.name} is full (${route.capacity} seats)`);
      const [row] = await tx
        .insert(transportAssignments)
        .values({ schoolId: u.schoolId, routeId: route.id, studentId: input.studentId, stop: input.stop })
        .onConflictDoUpdate({ target: transportAssignments.studentId, set: { routeId: route.id, stop: input.stop ?? null } })
        .returning();
      return row;
    });
  }

  @Delete('riders/:studentId')
  remove(@CurrentUser() u: Principal, @Param('studentId') studentId: string) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      await tx.delete(transportAssignments).where(eq(transportAssignments.studentId, parse(uuidParam, studentId)));
      return { removed: true };
    });
  }
}

/** A student's library: browse, request a book, and see what they have out. */
@ForAudience('student')
@Controller('student/library')
export class StudentLibraryController {
  constructor(private readonly dbs: DbService) {}

  @Get()
  mine(@CurrentUser() u: StudentPrincipal, @Query('q') q?: string) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const books = await tx
        .select()
        .from(libraryBooks)
        .where(q ? or(ilike(libraryBooks.title, `%${q.slice(0, 60)}%`), ilike(libraryBooks.author, `%${q.slice(0, 60)}%`)) : undefined)
        .orderBy(asc(libraryBooks.title))
        .limit(200);
      const out = await tx.select({ bookId: libraryLoans.bookId, n: count() }).from(libraryLoans).where(eq(libraryLoans.status, 'out')).groupBy(libraryLoans.bookId);
      const loans = await tx
        .select({ loan: libraryLoans, title: libraryBooks.title })
        .from(libraryLoans)
        .innerJoin(libraryBooks, eq(libraryBooks.id, libraryLoans.bookId))
        .where(and(eq(libraryLoans.studentId, u.studentId), inArray(libraryLoans.status, ['requested', 'out'])))
        .orderBy(desc(libraryLoans.requestedAt));
      return {
        books: books.map((b) => ({ id: b.id, title: b.title, author: b.author, category: b.category, available: Math.max(0, b.copies - Number(out.find((o) => o.bookId === b.id)?.n ?? 0)) })),
        loans: loans.map((l) => ({ ...l.loan, title: l.title })),
      };
    });
  }

  @Post('requests')
  request(@CurrentUser() u: StudentPrincipal, @Body() body: unknown) {
    const { bookId } = parse(z.object({ bookId: z.string().uuid() }), body);
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const [book] = await tx.select().from(libraryBooks).where(eq(libraryBooks.id, bookId));
      found(book, 'Book');
      const [open] = await tx
        .select()
        .from(libraryLoans)
        .where(and(eq(libraryLoans.studentId, u.studentId), eq(libraryLoans.bookId, bookId), inArray(libraryLoans.status, ['requested', 'out'])));
      if (open) throw new BadRequestException(open.status === 'out' ? 'You already have this book' : 'You have already asked for this book');
      const [row] = await tx.insert(libraryLoans).values({ schoolId: u.schoolId, bookId, studentId: u.studentId, status: 'requested' }).returning();
      return row;
    });
  }
}

/** What a parent sees about a child's boarding, bus and library books. */
@ForAudience('parent')
@Controller('parent/children/:studentId/services')
export class ParentServicesController {
  constructor(private readonly dbs: DbService) {}

  @Get()
  services(@CurrentUser() u: ParentPrincipal, @Param('studentId') studentId: string) {
    const id = parse(uuidParam, studentId);
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      await assertGuardian(tx, u.guardianId, id);
      const [bed] = await tx
        .select({ hostel: hostels.name, room: hostelRooms.name, bed: hostelAllocations.bed, warden: hostels.warden, wardenPhone: hostels.wardenPhone })
        .from(hostelAllocations)
        .innerJoin(hostelRooms, eq(hostelRooms.id, hostelAllocations.roomId))
        .innerJoin(hostels, eq(hostels.id, hostelRooms.hostelId))
        .where(eq(hostelAllocations.studentId, id));
      const [bus] = await tx
        .select({ route: transportRoutes.name, stop: transportAssignments.stop, pickupTime: transportRoutes.pickupTime, driverName: transportRoutes.driverName, driverPhone: transportRoutes.driverPhone, vehicle: transportRoutes.vehicle })
        .from(transportAssignments)
        .innerJoin(transportRoutes, eq(transportRoutes.id, transportAssignments.routeId))
        .where(eq(transportAssignments.studentId, id));
      const books = await tx
        .select({ title: libraryBooks.title, dueOn: libraryLoans.dueOn })
        .from(libraryLoans)
        .innerJoin(libraryBooks, eq(libraryBooks.id, libraryLoans.bookId))
        .where(and(eq(libraryLoans.studentId, id), eq(libraryLoans.status, 'out')));
      return { hostel: bed ?? null, transport: bus ?? null, books };
    });
  }
}

