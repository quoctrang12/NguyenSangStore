import { loadPrefs } from './prefs';

/**
 * Tiếng "bíp" khi quét mã vạch.
 * Dùng thẻ <audio> (thay vì Web Audio) vì trên iPhone, Web Audio bị tắt tiếng
 * khi gạt nút im lặng và không kêu nếu chưa được "mở khoá" bằng một lần chạm.
 */
type Kind = 'ok' | 'error';

/** Tạo file WAV ngắn: danh sách [tần số Hz (0 = im lặng), thời gian ms] */
function wavUrl(tones: [number, number][], rate = 22050): string {
  const samples: number[] = [];
  for (const [freq, ms] of tones) {
    const n = Math.round((rate * ms) / 1000);
    const fade = Math.min(n / 2, rate * 0.004);
    for (let i = 0; i < n; i++) {
      const env = Math.min(1, i / fade, (n - i) / fade);
      // sóng vuông bo mềm: nghe giống máy quét, rõ trong tiệm ồn
      const s = freq ? Math.tanh(4 * Math.sin((2 * Math.PI * freq * i) / rate)) : 0;
      samples.push(s * env * 0.7);
    }
  }
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const str = (o: number, t: string) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + samples.length * 2, true);
  str(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => v.setInt16(44 + i * 2, s * 0x7fff, true));
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

let players: Record<Kind, HTMLAudioElement> | null = null;
let unlocked = false;

function getPlayers() {
  players ??= {
    ok: new Audio(wavUrl([[2400, 110]])),
    error: new Audio(
      wavUrl([
        [420, 140],
        [0, 70],
        [420, 140],
      ]),
    ),
  };
  return players;
}

/** Gọi trong một lần chạm/bấm của người dùng để trình duyệt cho phép phát tiếng sau này */
export function unlockSound() {
  if (unlocked || typeof Audio === 'undefined') return;
  unlocked = true;
  for (const a of Object.values(getPlayers())) {
    a.muted = true;
    a.play()
      .then(() => {
        a.pause();
        a.currentTime = 0;
        a.muted = false;
      })
      .catch(() => {
        a.muted = false;
        unlocked = false; // thử lại ở lần chạm sau
      });
  }
}

export function playSound(kind: Kind = 'ok') {
  navigator.vibrate?.(kind === 'ok' ? 60 : [80, 60, 80]);
  if (!loadPrefs().sound) return;
  try {
    const a = getPlayers()[kind];
    a.muted = false;
    a.currentTime = 0;
    void a.play().catch(() => {});
  } catch {
    /* không phát được tiếng cũng không sao */
  }
}
