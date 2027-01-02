import { describe, expect, it } from 'vitest';
import { ASSET_MASTERS } from '../../src/data/generated/asset-masters.js';
import { ART_FILES } from '../../src/ui/assets/art-manifest.js';
import { frameCount, pickAsset } from '../../src/ui/assets/resolve.js';

// 溜め・中割り・戻りなどのコマは、表示アセットマスタの枚数（tools/genmaster/authoring/assets.js）と実体の目録の両方に載る。
// 目録に無いコマが1枚でもマスタに残ると frameCount が 0 を返し、その動きが丸ごと示されない。画を取り込み直して枚数が
// 変わったときの直し漏れを、ここで見つける。
const FRAME = /^(art\/standing\/.+)-\d+\.png$/;
const files = [...ART_FILES].filter((file) => FRAME.test(file));
const listed = Object.values(ASSET_MASTERS)
  .map((record) => record.path.split('#')[0] ?? '')
  .filter((file) => FRAME.test(file));
const groupOf = (file: string): string => FRAME.exec(file)?.[1] ?? '';

describe('立ち絵のコマの枚数', () => {
  it('取り込んだ動きのコマは、マスタに載るすべてが実体を持つ', () => {
    const imported = new Set(files.map(groupOf));
    const have = new Set(files);
    expect(listed.length).toBeGreaterThan(0);
    expect(listed.filter((file) => imported.has(groupOf(file)) && !have.has(file))).toEqual([]);
  });

  it('取り込んだコマは、すべてマスタに載る', () => {
    const known = new Set(listed);
    expect(files.filter((file) => !known.has(file))).toEqual([]);
  });

  it('1つの動きに、外套の違うコマを混ぜない', () => {
    const motions = [
      ...(['MARTIAL', 'STANCE', 'MIND'] as const).flatMap((pose) =>
        (['CHARGE', 'SWING', 'RETURN'] as const).map((phase) => ({ pose, phase })),
      ),
      { pose: 'HEAVY', phase: 'CHARGE' },
      { pose: 'HEAVY', phase: 'SWING' },
      { pose: 'STAGGER', phase: 'RISE' },
      { pose: 'DOWN', phase: 'FALL' },
    ] as const;
    for (const act of [1, 2, 3]) {
      const test = (condition: string): boolean => condition.includes(`== ${act}`);
      for (const { pose, phase } of motions) {
        const count = frameCount(ASSET_MASTERS, 'HERO', null, test, pose, phase);
        const coats = Array.from(
          { length: count },
          (_, index) => pickAsset(ASSET_MASTERS, 'HERO', null, 'STANDING', test, { pose, phase, frame: index + 1 })?.condition ?? null,
        );
        expect(count, `アクト${act} ${pose} ${phase}`).toBeGreaterThan(0);
        expect(new Set(coats).size, `アクト${act} ${pose} ${phase}`).toBe(1);
      }
    }
  });
});
