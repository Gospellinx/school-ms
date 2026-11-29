import { BadGatewayException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { config } from '../common/config';

/** Longest reply read aloud by the server voice, in characters (about a minute of speech). */
const MAX_SPEAK_CHARS = 1200;

/**
 * Speech for LearnPeak AI: turns voice notes into text, and (with OpenAI) reads replies aloud.
 * OpenAI and Groq share the same speech-to-text request, so one client serves both.
 * SPEECH_PROVIDER=log is for tests only: it returns SPEECH_LOG_TRANSCRIPT without calling anyone.
 */
@Injectable()
export class SpeechService {
  private readonly log = new Logger(SpeechService.name);

  /** server: voice notes are transcribed here; browser: the page uses the browser's own dictation. */
  status() {
    const s = config.speech();
    const transcribe = s.provider === 'log' || (s.provider !== 'off' && Boolean(s.apiKey));
    return {
      transcribe: transcribe ? ('server' as const) : ('browser' as const),
      speak: s.provider === 'openai' && s.apiKey ? ('server' as const) : ('browser' as const),
    };
  }

  async transcribe(audio: Buffer, mimeType: string, fileName: string, hint?: string): Promise<string> {
    const s = config.speech();
    if (s.provider === 'log') return process.env.SPEECH_LOG_TRANSCRIPT ?? '';
    if (this.status().transcribe !== 'server') {
      throw new ServiceUnavailableException('Voice notes are not switched on yet. Ask the school to add a speech key, or type your question.');
    }
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(audio)], { type: mimeType }), fileName);
    form.append('model', s.transcribeModel);
    form.append('response_format', 'json');
    // A short hint about the setting helps with Nigerian names and school words.
    if (hint) form.append('prompt', hint.slice(0, 800));
    const res = await fetch(`${s.baseUrl}/audio/transcriptions`, { method: 'POST', headers: { authorization: `Bearer ${s.apiKey}` }, body: form }).catch(
      (err: Error) => {
        this.log.error(`Speech service unreachable: ${err.message}`);
        throw new BadGatewayException('Could not reach the voice service. Try again, or type your question.');
      },
    );
    if (!res.ok) {
      this.log.error(`Speech-to-text ${res.status}: ${(await res.text()).slice(0, 300)}`);
      throw new BadGatewayException('Could not understand the voice note. Try again in a quieter place, or type your question.');
    }
    const body = (await res.json()) as { text?: string };
    return (body.text ?? '').trim();
  }

  /** The reply as MP3 speech. Only with OpenAI; otherwise the page uses the browser's voice. */
  async speak(text: string): Promise<Buffer> {
    const s = config.speech();
    if (this.status().speak !== 'server') throw new ServiceUnavailableException('Spoken replies use your browser’s voice on this school');
    const clean = text
      .replace(/\*\*/g, '')
      .replace(/^\s*-\s+/gm, '')
      .replace(/₦\s?([\d,]+(?:\.\d+)?)/g, '$1 naira')
      .slice(0, MAX_SPEAK_CHARS);
    const res = await fetch(`${s.baseUrl}/audio/speech`, {
      method: 'POST',
      headers: { authorization: `Bearer ${s.apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: s.ttsModel,
        voice: s.voice,
        input: clean,
        response_format: 'mp3',
        instructions: 'Speak warmly and clearly, at a calm pace, like a helpful Nigerian school administrator.',
      }),
    }).catch(() => {
      throw new BadGatewayException('Could not reach the voice service');
    });
    if (!res.ok) {
      this.log.error(`Text-to-speech ${res.status}: ${(await res.text()).slice(0, 300)}`);
      throw new BadGatewayException('Could not read the reply aloud');
    }
    return Buffer.from(await res.arrayBuffer());
  }
}
