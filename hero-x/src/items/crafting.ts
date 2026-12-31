import type { Vec2 } from '../player/movement';

/**
 * 검 만들기 계산 (순수 함수 → 테스트 대상)
 * - 처음에는 검이 없다(맨주먹). 적·보물 상자에서 나오는 쇠 조각을 swordCost 개 모아 출발 구역의 모루에서 기본 검을 만든다.
 * - 검(근접 무기)을 하나라도 가지면 쇠 조각은 더 떨어지지 않고 모루 안내도 사라진다.
 */
export const SWORD_TEMPLATE_ID = 'sword_basic';

export interface CraftStatus {
  /** 지금 만들 수 있는지 */
  canCraft: boolean;
  /** 모자란 쇠 조각 수 (0 이면 충분) */
  missing: number;
  /** 모루 앞 안내 문구 (검이 이미 있으면 null) */
  prompt: string | null;
}

export function craftStatus(scrap: number, cost: number, hasSword: boolean, interactKey = 'E'): CraftStatus {
  if (hasSword) return { canCraft: false, missing: 0, prompt: null };
  const missing = Math.max(0, cost - scrap);
  return {
    canCraft: missing === 0,
    missing,
    prompt: missing === 0 ? `${interactKey} 검 만들기 (쇠 조각 ${scrap}/${cost})` : `${interactKey} 검 만들기 — 쇠 조각 ${scrap}/${cost} (${missing}개 부족)`,
  };
}

/** 쇠 조각을 떨어뜨릴지: 검이 있으면 없음, 운이 나빠 pity 번 연속으로 못 받았으면 반드시, 그 밖은 확률 */
export function scrapDropMode(hasSword: boolean, killsSinceScrap: number, pity: number): 'none' | 'chance' | 'force' {
  if (hasSword) return 'none';
  return killsSinceScrap >= pity ? 'force' : 'chance';
}

/** 모루 자리: 출발 지점에서 offset 만큼 */
export function anvilPosition(start: Vec2, offset: Vec2): Vec2 {
  return { x: start.x + offset.x, z: start.z + offset.z };
}
