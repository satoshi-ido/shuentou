// [M-UI-SCREENS]［重ねて開く画面］「脚本に続く確認」「脚本に続く継承の場」脚本を送る連打が、続けて開いた画面に届かないようにする。

export const CLICK_GUARD_MS = 500; // 暫定値

export class ClickGuard {
  private until = 0;

  start(now: number): void {
    this.until = now + CLICK_GUARD_MS;
  }

  // 受け付けない間の押下は、連打が続いているものとして、受け付けない間をその時点から数え直す。
  blocks(now: number): boolean {
    if (now >= this.until) {
      return false;
    }
    this.start(now);
    return true;
  }
}

export const POINTER_STILL_PX = 8; // 暫定値

// 「脚本に続く継承の場」「ポインタを動かすまで」始めた時の位置から動くまで、押下を受け付けない。
export class PointerStillGuard {
  private x = 0;
  private y = 0;
  private origin: { readonly x: number; readonly y: number } | null = null;

  start(): void {
    this.origin = { x: this.x, y: this.y };
  }

  moveTo(x: number, y: number): void {
    this.x = x;
    this.y = y;
    if (this.origin !== null && Math.hypot(x - this.origin.x, y - this.origin.y) > POINTER_STILL_PX) {
      this.origin = null;
    }
  }

  blocks(): boolean {
    return this.origin !== null;
  }
}
