// Navigation: 平台頁面切換（home / recent / settings / game），手機底部導覽。
export class Navigation {
  constructor({ onNavigate } = {}) {
    this.current = 'home';
    this.onNavigate = onNavigate || (() => {});
  }
  go(page) {
    if (!['home', 'recent', 'store', 'settings', 'game'].includes(page)) throw new Error(`未知頁面: ${page}`);
    this.current = page;
    this.onNavigate(page);
  }
  backHome() { this.go('home'); }
}
