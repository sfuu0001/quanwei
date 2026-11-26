import io

# ---------- 1) 菜品弹层补 aria-modal，作为「有弹层」的稳定判据 ----------
p1 = 'src/components/DishDetailModal.tsx'
s1 = io.open(p1, encoding='utf-8').read()
old1 = '        className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200"'
new1 = '        role="dialog"\n        aria-modal="true"\n        aria-label={`${dish.name} 菜品详情`}\n        className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200"'
assert old1 in s1, 'modal root not found'
s1 = s1.replace(old1, new1, 1)
io.open(p1, 'w', encoding='utf-8', newline='').write(s1)
print('OK  DishDetailModal: role=dialog + aria-modal')

# ---------- 2) 气泡：有弹层时隐藏 + 限位视口内 ----------
p2 = 'src/components/CouponWalletGuideBubble.tsx'
s2 = io.open(p2, encoding='utf-8').read()

old_hook = """function useWalletAnchorRect(visible: boolean) {
  const [rect, setRect] = useState<{ top: number; left: number; width: number; height: number } | null>(null);

  useEffect(() => {
    if (!visible) return;
    let raf = 0;
    const measure = () => {
      const btn = document.querySelector<HTMLElement>('[data-sidebar-wallet="coupon-wallet"]');
      if (btn) {
        const r = btn.getBoundingClientRect();
        setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
      }
      raf = requestAnimationFrame(measure);
    };
    raf = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(raf);
  }, [visible]);

  return rect;
}"""

new_hook = """/**
 * 定位：跟随侧边栏券包标签的实时位置（含滚动），每帧校准。
 *
 * 【2026-11-27 修】两个问题：
 *   ① 菜品详情弹层打开时，气泡仍浮在上面盖住主图与偏好芯片 —— 弹层在 z-50，
 *      气泡在 z-48 但仍可见（弹层是 fixed 全屏、气泡后挂 body），实测会压住内容。
 *      现在检测到 aria-modal 弹层就直接不渲染。
 *   ② 窄屏（430px）下 left = 标签右侧 12px 会把气泡推到视口外或横跨内容区。
 *      现在统一 clamp 到视口内，并在右侧空间不足时改放到标签下方。
 */
function useWalletAnchorRect(visible: boolean) {
  const [rect, setRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
    placeBelow: boolean;
    maxLeft: number;
  } | null>(null);

  useEffect(() => {
    if (!visible) return;
    let raf = 0;
    const BUBBLE_W = 248; // 气泡最大占位（含内距）
    const measure = () => {
      const btn = document.querySelector<HTMLElement>('[data-sidebar-wallet="coupon-wallet"]');
      const modalOpen = !!document.querySelector('[aria-modal="true"]');
      if (modalOpen) {
        setRect(null);
      } else if (btn) {
        const r = btn.getBoundingClientRect();
        const preferLeft = r.left + r.width + 12;
        const placeBelow = preferLeft + BUBBLE_W > window.innerWidth - 8;
        setRect({
          top: r.top,
          left: r.left,
          width: r.width,
          height: r.height,
          placeBelow,
          maxLeft: Math.max(8, window.innerWidth - BUBBLE_W - 8),
        });
      }
      raf = requestAnimationFrame(measure);
    };
    raf = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(raf);
  }, [visible]);

  return rect;
}"""

assert old_hook in s2, 'hook block not found'
s2 = s2.replace(old_hook, new_hook, 1)

old_style = """          style={{
            position: 'fixed',
            top: anchor.top + anchor.height / 2,
            left: anchor.left + anchor.width + 12,
            transform: 'translateY(-50%)',
            zIndex: 48
          }}"""
new_style = """          style={{
            position: 'fixed',
            /* 放右侧：垂直居中于标签；右侧空间不足则改放标签下方，并统一限位在视口内 */
            top: anchor.placeBelow ? anchor.top + anchor.height + 10 : anchor.top + anchor.height / 2,
            left: Math.min(anchor.left + anchor.width + 12, anchor.maxLeft),
            transform: anchor.placeBelow ? 'none' : 'translateY(-50%)',
            maxWidth: 248,
            zIndex: 48
          }}"""
assert old_style in s2, 'style block not found'
s2 = s2.replace(old_style, new_style, 1)

# 指向三角：放到下方时朝上
old_arrow = """          {/* 左侧指向三角标（瞄准券包标签） */}
          <div
            className="absolute -left-2 top-1/2 -translate-y-1/2 w-0 h-0 border-y-[7px] border-y-transparent border-r-[9px]"
            style={{ borderRightColor: accentColor }}
          />"""
new_arrow = """          {/* 指向三角标：正常在左侧瞄准券包标签；改放下方时转成朝上 */}
          <div
            className={
              anchor.placeBelow
                ? 'absolute -top-2 left-5 w-0 h-0 border-x-[7px] border-x-transparent border-b-[9px]'
                : 'absolute -left-2 top-1/2 -translate-y-1/2 w-0 h-0 border-y-[7px] border-y-transparent border-r-[9px]'
            }
            style={anchor.placeBelow ? { borderBottomColor: accentColor } : { borderRightColor: accentColor }}
          />"""
assert old_arrow in s2, 'arrow block not found'
s2 = s2.replace(old_arrow, new_arrow, 1)

io.open(p2, 'w', encoding='utf-8', newline='').write(s2)
print('OK  bubble: hide on modal + viewport clamp')
