import { Body, Controller, ForbiddenException, Get, Param, Post, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { ParentPrincipal, Principal, StudentPrincipal } from '../auth/auth.types';
import { CurrentUser, ForAudience } from '../auth/decorators';
import { parse, uuidParam } from '../common/validation';
import { AgentActionsService } from './agent.actions';
import { AgentService, AgentUser } from './agent.service';

const chatSchema = z.object({
  message: z.string().trim().min(1, 'Type a question first').max(1000),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().max(4000) }))
    .max(40)
    .default([]),
  fileIds: z.array(z.string().uuid()).max(5).default([]),
});

/** Upload details travel in the query string; the body is the file itself (application/octet-stream). */
const fileQuery = z.object({ fileName: z.string().trim().min(1).max(200), mimeType: z.string().max(120).optional() });
const voiceQuery = z.object({ fileName: z.string().trim().max(200).optional(), mimeType: z.string().max(120).optional() });
const speakSchema = z.object({ text: z.string().trim().min(1).max(4000) });

type SchoolUser = Principal | ParentPrincipal | StudentPrincipal;
function schoolUser(u: AgentUser): SchoolUser {
  if (u.role === 'platform') throw new ForbiddenException('Files and voice notes are for school accounts');
  return u;
}

/**
 * LearnPeak AI, the assistant page in every portal. The same routes serve staff, parents, students
 * and the platform team; what the assistant can see (and, for staff, change) depends on who is
 * signed in. Changes are only ever proposed in chat and saved when the person confirms.
 */
@ForAudience('staff', 'parent', 'student', 'platform')
@Controller('agent')
export class AgentController {
  constructor(
    private readonly agent: AgentService,
    private readonly actions: AgentActionsService,
  ) {}

  /** Greeting, today's highlights, suggested questions, and what this user can do with files, voice and changes. */
  @Get()
  home(@CurrentUser() user: AgentUser) {
    return this.agent.home(user);
  }

  /** One question in (with any attached files), one reply out, plus any changes to confirm. */
  @Post('chat')
  chat(@CurrentUser() user: AgentUser, @Body() body: unknown) {
    return this.agent.chat(user, parse(chatSchema, body));
  }

  /** Gives LearnPeak AI a file: photo, PDF, Word, Excel, CSV or text. Returns its id to attach to a question. */
  @Post('files')
  upload(@CurrentUser() user: AgentUser, @Query() q: unknown, @Req() req: Request) {
    const data = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    return this.agent.upload(schoolUser(user), parse(fileQuery, q), data);
  }

  @Get('files/:id')
  async file(@CurrentUser() user: AgentUser, @Param('id') id: string, @Res() res: Response) {
    const f = await this.agent.file(schoolUser(user), parse(uuidParam, id));
    res.setHeader('content-type', f.mimeType);
    res.setHeader('content-disposition', `attachment; filename="${f.fileName.replace(/["\r\n]/g, '')}"`);
    res.send(f.data);
  }

  /** A recorded voice note in, its transcript out (the page then sends it as the question). */
  @Post('voice')
  voice(@CurrentUser() user: AgentUser, @Query() q: unknown, @Req() req: Request) {
    const data = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    return this.agent.voiceNote(schoolUser(user), parse(voiceQuery, q), data);
  }

  /** A reply read aloud, as MP3. Only when the school has an OpenAI speech key; otherwise the page uses the browser's voice. */
  @Post('speak')
  async speak(@CurrentUser() user: AgentUser, @Body() body: unknown, @Res() res: Response) {
    schoolUser(user);
    const audio = await this.agent.speak(parse(speakSchema, body).text);
    res.setHeader('content-type', 'audio/mpeg');
    res.setHeader('cache-control', 'no-store');
    res.send(audio);
  }

  // ------------------------------------------------------------ Changes (staff only)

  /** Changes made through LearnPeak AI: every one for leadership, a teacher's own for teachers. */
  @ForAudience('staff')
  @Get('actions')
  history(@CurrentUser() user: Principal) {
    return this.actions.history(user);
  }

  @ForAudience('staff')
  @Post('actions/:id/confirm')
  confirm(@CurrentUser() user: Principal, @Param('id') id: string) {
    return this.actions.confirm(user, parse(uuidParam, id));
  }

  @ForAudience('staff')
  @Post('actions/:id/cancel')
  cancel(@CurrentUser() user: Principal, @Param('id') id: string) {
    return this.actions.cancel(user, parse(uuidParam, id));
  }
}
