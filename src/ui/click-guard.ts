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
