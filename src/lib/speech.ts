/** Nhận dạng giọng nói tiếng Việt (Chrome Android, Safari iOS 14.5+) */
interface Recognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  onresult: ((e: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}

type Ctor = new () => Recognition;

function getCtor(): Ctor | null {
  const w = window as unknown as { SpeechRecognition?: Ctor; webkitSpeechRecognition?: Ctor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const speechSupported = () => typeof window !== 'undefined' && getCtor() !== null;

export function listen(onText: (text: string) => void, onEnd: (error?: string) => void): () => void {
  const Ctor = getCtor();
  if (!Ctor) {
    onEnd('Máy không hỗ trợ nhận giọng nói');
    return () => {};
  }
  const r = new Ctor();
  r.lang = 'vi-VN';
  r.interimResults = false;
  r.maxAlternatives = 1;
  let err: string | undefined;
  r.onresult = (e) => onText(e.results[0][0].transcript.replace(/[.。]$/, ''));
  r.onerror = (e) => {
    err = e.error === 'not-allowed' ? 'Chưa cho phép dùng micro' : e.error === 'no-speech' ? 'Không nghe thấy gì' : e.error;
  };
  r.onend = () => onEnd(err);
  r.start();
  return () => r.stop();
}
