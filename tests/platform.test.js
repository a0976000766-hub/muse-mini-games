import { describe, it, expect } from 'vitest';
import { GameRegistry } from '../src/platform/GameRegistry.js';
import { GameLoader } from '../src/platform/GameLoader.js';
import { Navigation } from '../src/platform/Navigation.js';
import { deviceType } from '../src/platform/Responsive.js';

const base = { id: 'g1', title: 'G', description: 'd', category: '休閒', thumbnail: 'x', entry: async () => ({}), version: '1.0.0', status: 'playable' };

describe('GameRegistry', () => {
  it('註冊與查詢', () => {
    const r = new GameRegistry(); r.register(base);
    expect(r.get('g1').title).toBe('G');
    expect(r.list()).toHaveLength(1);
    expect(r.categories()).toEqual(['休閒']);
  });
  it('缺欄位拋錯', () => {
    const r = new GameRegistry();
    expect(() => r.register({ ...base, title: '' })).toThrow();
  });
  it('重複 id 拋錯', () => {
    const r = new GameRegistry(); r.register(base);
    expect(() => r.register(base)).toThrow();
  });
  it('playable entry 非函式拋錯', () => {
    const r = new GameRegistry();
    expect(() => r.register({ ...base, entry: 'x' })).toThrow();
  });
});

function fakeContainer() {
  return { children: [], replaceChildren(...nodes) { this.children = nodes; } };
}
globalThis.document = globalThis.document || { createElement: () => ({ className: '', dataset: {}, remove() {} }) };

describe('GameLoader', () => {
  it('開啟與關閉清理實例', async () => {
    let destroyed = false;
    const loader = new GameLoader({ container: fakeContainer() });
    const ok = await loader.open({ ...base, entry: async () => ({ destroy: () => { destroyed = true; } }) });
    expect(ok).toBe(true); expect(loader.isPlaying).toBe(true);
    await loader.close();
    expect(destroyed).toBe(true); expect(loader.state).toBe('idle');
  });
  it('載入錯誤進 error 狀態', async () => {
    const loader = new GameLoader({ container: fakeContainer() });
    const ok = await loader.open({ ...base, entry: async () => { throw new Error('boom'); } });
    expect(ok).toBe(false); expect(loader.state).toBe('error');
  });
  it('coming-soon 不開啟', async () => {
    const loader = new GameLoader({ container: fakeContainer() });
    expect(await loader.open({ ...base, status: 'coming-soon', entry: 'x' })).toBe(false);
  });
});

describe('Navigation / Responsive', () => {
  it('導覽切換', () => {
    const seen = []; const nav = new Navigation({ onNavigate: p => seen.push(p) });
    nav.go('recent'); nav.backHome();
    expect(seen).toEqual(['recent', 'home']);
    expect(() => nav.go('nope')).toThrow();
  });
  it('裝置判斷', () => {
    expect(deviceType(390)).toBe('phone');
    expect(deviceType(820)).toBe('tablet');
    expect(deviceType(1440)).toBe('desktop');
  });
});
