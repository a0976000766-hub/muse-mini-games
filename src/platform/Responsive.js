// Responsive: 依寬度判斷裝置類型，監聽 resize / orientationchange。
export function deviceType(width = window.innerWidth) {
  if (width < 640) return 'phone';
  if (width < 1024) return 'tablet';
  return 'desktop';
}
export function watchResponsive(callback) {
  const emit = () => callback({ type: deviceType(), width: window.innerWidth, height: window.innerHeight, portrait: window.innerHeight >= window.innerWidth });
  window.addEventListener('resize', emit);
  window.addEventListener('orientationchange', emit);
  emit();
  return () => { window.removeEventListener('resize', emit); window.removeEventListener('orientationchange', emit); };
}
