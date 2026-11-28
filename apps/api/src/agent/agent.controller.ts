import { Body, Controller, Get, Post } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, ForAudience } from '../auth/decorators';
import { parse } from '../common/validation';
import { AgentService, AgentUser } from './agent.service';

const chatSchema = z.object({
  message: z.string().trim().min(1, 'Type a question first').max(1000),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().max(4000) }))
    .max(40)
    .default([]),
});

/**
 * Linx AI, the assistant page in every portal. The same two routes serve staff, parents,
 * students and the platform team; what the assistant can see depends on who is signed in.
 */
@ForAudience('staff', 'parent', 'student', 'platform')
@Controller('agent')
export class AgentController {
  constructor(private readonly agent: AgentService) {}

  /** Greeting, today's highlights and suggested questions for the signed-in user. */
  @Get()
  home(@CurrentUser() user: AgentUser) {
    return this.agent.home(user);
  }

  /** One question in, one reply out. The page keeps the conversation and sends recent turns back. */
  @Post('chat')
  chat(@CurrentUser() user: AgentUser, @Body() body: unknown) {
    return this.agent.chat(user, parse(chatSchema, body));
  }
}
