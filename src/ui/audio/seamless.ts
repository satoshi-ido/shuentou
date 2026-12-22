// [M-DATA-AUDIO-CUE]【BGM の構成】「層」層の資産は頭が静かに立ち上がり、終わりが薄れて消える。そのまま繰り返すと継ぎ目で音が途切れるため、
// 終わりの薄れる手前と頭を重ねてつなぐ。

// 継ぎ目で重ねる長さ（秒。暫定値）。
export const LOOP_OVERLAP_SEC = 4;
const WINDOW_SEC = 0.25; // 音量を測る窓
const TAIL_RATIO = 0.5; // 全体の音量のこの割合を下回る終わりの部分を、薄れとみなして除く

function rms(channels: readonly Float32Array[], from: number, to: number): number {
  let sum = 0;
  for (const channel of channels) {
    for (let index = from; index < to; index += 1) {
      const value = channel[index] ?? 0;
      sum += value * value;
    }
  }
  return Math.sqrt(sum / Math.max(1, (to - from) * channels.length));
}

// 終わりの薄れを除いた長さ（サンプル数）。
export function bodyLength(channels: readonly Float32Array[], sampleRate: number): number {
  const total = channels[0]?.length ?? 0;
  const window = Math.round(WINDOW_SEC * sampleRate);
  const floor = rms(channels, 0, total) * TAIL_RATIO;
  let end = total;
  while (end > window && rms(channels, end - window, end) < floor) {
    end -= window;
  }
  return end;
}

// 繰り返しの1周の波形。頭の重なりの区間に、終わりの区間を下げながら足す。短くて重ねられない資産はそのまま返す。
export function seamlessLoop(channels: readonly Float32Array[], sampleRate: number): readonly Float32Array[] {
  const end = bodyLength(channels, sampleRate);
  const overlap = Math.round(LOOP_OVERLAP_SEC * sampleRate);
  if (end < overlap * 3) {
    return channels;
  }
  const length = end - overlap;
  return channels.map((channel) => {
    const out = channel.slice(0, length);
    for (let index = 0; index < overlap; index += 1) {
      const angle = ((index / overlap) * Math.PI) / 2; // 足した大きさが途中で落ちない曲線
      out[index] = (channel[index] ?? 0) * Math.sin(angle) + (channel[length + index] ?? 0) * Math.cos(angle);
    }
    return out;
  });
}
