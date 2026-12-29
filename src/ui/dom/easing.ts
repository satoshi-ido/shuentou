// [M-UI-SCREENS]［動きの緩急］画面の上の移動・回転・拡大縮小に付ける緩急。
// 既定はゆっくり動き出してゆっくり止まる曲線。画素に揃える動きは、1画素ずつの段をこの曲線に沿った時刻に置く。

const X1 = 0.42;
const Y1 = 0;
const X2 = 0.58;
const Y2 = 1;

/** 既定の緩急（CSS の easing 文字列）。 */
export const EASE_IN_OUT = `cubic-bezier(${X1}, ${Y1}, ${X2}, ${Y2})`;

function bezier(u: number, p1: number, p2: number): number {
  const v = 1 - u;
  return 3 * v * v * u * p1 + 3 * v * u * u * p2 + u * u * u;
}

// 単調な成分 component(u) が target に達する媒介変数 u を二分法で求める。
function solve(target: number, p1: number, p2: number): number {
  let low = 0;
  let high = 1;
  for (let i = 0; i < 40; i += 1) {
    const middle = (low + high) / 2;
    if (bezier(middle, p1, p2) < target) {
      low = middle;
    } else {
      high = middle;
    }
  }
  return (low + high) / 2;
}

/** 経過の割合 t（0〜1）に対する、既定の緩急での進みの割合。 */
export function easeInOut(t: number): number {
  if (t <= 0) {
    return 0;
  }
  if (t >= 1) {
    return 1;
  }
  return bezier(solve(t, X1, X2), Y1, Y2);
}

/** 既定の緩急で、進みの割合 progress に達する経過の割合。 */
export function easeInOutTimeOf(progress: number): number {
  if (progress <= 0) {
    return 0;
  }
  if (progress >= 1) {
    return 1;
  }
  return bezier(solve(progress, Y1, Y2), X1, X2);
}

function fixed(value: number): string {
  return String(Math.round(value * 10000) / 10000);
}

/**
 * 画素に揃える動きの緩急（[M-UI-HUD]【立ち絵の動き】「画素に揃える」）。
 * 進みを steps 段に分け、k 段目へ移る時刻を、既定の緩急が k/steps に達する時刻に置く（段は各時刻の後に替わる。steps(n, end) と同じ向き）。
 */
export function easedSteps(steps: number): string {
  const count = Math.max(1, Math.round(steps));
  if (count === 1) {
    return 'steps(1, end)';
  }
  const points = ['0 0%'];
  for (let k = 1; k <= count; k += 1) {
    const at = `${fixed(easeInOutTimeOf(k / count) * 100)}%`;
    points.push(`${fixed((k - 1) / count)} ${at}`, `${fixed(k / count)} ${at}`);
  }
  return `linear(${points.join(', ')})`;
}

// 3次の減速。始めが速く、終わりへ向けて止まる。2つは同じ曲線であり、CSS と計算のどちらで動かしても同じ位置になる。
export const EASE_OUT = 'cubic-bezier(0.333333, 1, 0.666667, 1)';
export function easeOut(time: number): number {
  return 1 - (1 - time) ** 3;
}
