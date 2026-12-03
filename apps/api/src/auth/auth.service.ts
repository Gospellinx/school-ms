import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { DbService, scopeToSchool } from '../db/db.service';
import { partners, schools, sections, staff } from '../db/schema';
import { rethrowUnique } from '../common/validation';
import { DEFAULT_SECTIONS } from '../setup/defaults';
import { TokenRole } from './auth.types';

export const registerSchema = z.object({
  school: z.object({
    name: z.string().min(2),
    slug: z
      .string()
      .min(2)
      .max(40)
      .regex(/^[a-z0-9-]+$/, 'Use lowercase letters, numbers and dashes'),
    motto: z.string().optional(),
    address: z.string().optional(),
    phone: z.string().optional(),
    email: z.string().email().optional(),
  }),
  owner: z.object({
    fullName: z.string().min(2),
    email: z.string().email(),
    password: z.string().min(8),
  }),
  /** A partner's referral code, from the sign-up link (?ref=) or typed in. */
  referralCode: z.string().trim().max(20).optional(),
});

/** Days of free access to every feature for a new school. */
export const TRIAL_DAYS = 30;

export const loginSchema = z.object({
  schoolSlug: z.string(),
  email: z.string().email(),
  password: z.string(),
});

@Injectable()
export class AuthService {
  constructor(
    private readonly dbs: DbService,
    private readonly jwt: JwtService,
  ) {}

  /** Creates a school, its default sections and its proprietor account. */
  async registerSchool(input: z.infer<typeof registerSchema>) {
    const passwordHash = await bcrypt.hash(input.owner.password, 10);
    const [partner] = input.referralCode
      ? await this.dbs.db.select({ id: partners.id, status: partners.status }).from(partners).where(eq(partners.code, input.referralCode.toUpperCase()))
      : [];
    try {
      return await this.dbs.db.transaction(async (tx) => {
        const [school] = await tx
          .insert(schools)
          .values({
            ...input.school,
            planKey: 'trial',
            trialEndsAt: new Date(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000),
            partnerId: partner?.status === 'active' ? partner.id : null,
          })
          .returning();
        await scopeToSchool(tx, school.id);
        await tx.insert(sections).values(DEFAULT_SECTIONS.map((s) => ({ ...s, schoolId: school.id })));
        const [owner] = await tx
          .insert(staff)
          .values({
            schoolId: school.id,
            fullName: input.owner.fullName,
            email: input.owner.email.toLowerCase(),
            passwordHash,
            role: 'proprietor',
          })
          .returning();
        return { school, token: await this.sign(owner.id, school.id, owner.role) };
      });
    } catch (err) {
      rethrowUnique(err, 'That school address is already taken');
    }
  }

  /** Staff log in through their school's address (slug), so the same email can exist in two schools. */
  async login(input: z.infer<typeof loginSchema>) {
    const [school] = await this.dbs.db.select().from(schools).where(eq(schools.slug, input.schoolSlug));
    if (!school) throw new UnauthorizedException('Wrong school, email or password');
    const [member] = await this.dbs.withSchool(school.id, (tx) =>
      tx
        .select()
        .from(staff)
        .where(and(eq(staff.schoolId, school.id), eq(staff.email, input.email.toLowerCase()))),
    );
    if (!member || !(await bcrypt.compare(input.password, member.passwordHash))) {
      throw new UnauthorizedException('Wrong school, email or password');
    }
    return {
      token: await this.sign(member.id, school.id, member.role),
      staff: { id: member.id, fullName: member.fullName, role: member.role },
    };
  }

  /** Staff tokens last 12 hours, parent tokens 30 days (they log in on their phones), student tokens 6 hours. */
  sign(subjectId: string, schoolId: string | null, role: TokenRole): Promise<string> {
    const expiresIn = role === 'parent' ? '30d' : role === 'student' ? '6h' : '12h';
    return this.jwt.signAsync({ sub: subjectId, school: schoolId, role }, { expiresIn });
  }
}
