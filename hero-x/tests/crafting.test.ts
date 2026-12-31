import { describe, expect, it } from 'vitest';
import { DUNGEONS } from '../src/game/DungeonDefs';
import { GameConfig } from '../src/game/GameConfig';
import { anvilPosition, craftStatus, scrapDropMode } from '../src/items/crafting';
import { rollChestLoot, rollLoot } from '../src/items/loot';
import { weaponStyleFor } from '../src/items/weaponStyle';
import { buildWeaponModel } from '../src/player/EquipmentVisuals';

describe('검 만들기 (crafting)', () => {
  it('무기가 없으면 맨주먹(fist) 방식이고 손에 보이는 외형이 없다', () => {
    const st = weaponStyleFor('melee', null);
    expect(st.look).toBe('fist');
    expect(st.melee?.steps.length).toBe(3);
    for (const s of st.melee!.steps) expect(s.damageMul).toBeLessThan(1);
    const g = buildWeaponModel({ look: 'fist', color: '#fff', rarityColor: '#fff' }, 1);
    expect(g.children.length).toBe(0);
  });
  it('쇠 조각이 모자라면 못 만들고 안내 문구에 부족 수가 나온다, 검이 있으면 안내 없음', () => {
    const a = craftStatus(1, 3, false);
    expect(a.canCraft).toBe(false);
    expect(a.missing).toBe(2);
    expect(a.prompt).toContain('1/3');
    expect(a.prompt).toContain('2개 부족');
    const b = craftStatus(3, 3, false);
    expect(b.canCraft).toBe(true);
    expect(b.prompt).toContain('검 만들기');
    expect(craftStatus(5, 3, true).prompt).toBeNull();
  });
  it('쇠 조각 드롭: 검이 있으면 없음, 운 보정(pity) 횟수에 닿으면 반드시', () => {
    expect(scrapDropMode(true, 99, 2)).toBe('none');
    expect(scrapDropMode(false, 0, 2)).toBe('chance');
    expect(scrapDropMode(false, 2, 2)).toBe('force');
    const base = { ...GameConfig.loot, equipChance: 0 };
    const forced = rollLoot(10, { ...base, scrapChance: 'force' }, () => 0.99);
    expect(forced.some((d) => d.kind === 'scrap')).toBe(true);
    const none = rollLoot(10, { ...base, scrapChance: 0 }, () => 0.0);
    expect(none.some((d) => d.kind === 'scrap')).toBe(false);
    const chance = rollLoot(10, { ...base, scrapChance: 0.5 }, () => 0.1);
    expect(chance.filter((d) => d.kind === 'scrap').length).toBe(1);
    const chest = rollChestLoot({ ...GameConfig.dungeon.chestLoot, healAmount: 10, scrapChance: 1 }, () => 0.5);
    expect(chest.some((d) => d.kind === 'scrap')).toBe(true);
  });
  it('모루 자리는 모든 여정 던전의 출발 구역 안이고 상자·장애물과 겹치지 않는다', () => {
    for (const d of DUNGEONS) {
      if (!d.journey) continue;
      const p = anvilPosition(d.journey.start, GameConfig.crafting.anvilOffset);
      const start = d.journey.zones.find((z) => z.kind === 'start')!;
      expect(Math.abs(p.x - start.rect.x), d.id).toBeLessThan(start.rect.w / 2 - 1);
      expect(Math.abs(p.z - start.rect.z), d.id).toBeLessThan(start.rect.d / 2 - 1);
      for (const c of d.chests) expect(Math.hypot(c.x - p.x, c.z - p.z), `${d.id} 상자`).toBeGreaterThan(1.5);
      for (const o of d.obstacles) expect(Math.abs(o.x - p.x) > o.w / 2 + 0.8 || Math.abs(o.z - p.z) > o.d / 2 + 0.8, `${d.id} 장애물`).toBe(true);
      expect(Math.hypot(d.journey.start.x - p.x, d.journey.start.z - p.z)).toBeGreaterThan(GameConfig.player.radius + 0.8);
    }
  });
});
