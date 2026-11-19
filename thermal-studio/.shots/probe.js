// Layout probe: measures overflow and key panel widths at a given viewport.
// Usage: chrome --headless=new --window-size=W,H --virtual-time-budget=8000 --dump-dom
//        is unreliable for computed styles, so this runs via --headless screenshot path only.
// Instead we expose measurements by writing them into document.title, which --dump-dom captures.

const measure = () => {
  const de = document.documentElement;
  const out = {
    viewport: `${de.clientWidth}x${de.clientHeight}`,
    docScrollWidth: de.scrollWidth,
    horizontalOverflowPx: de.scrollWidth - de.clientWidth,
    bodyScrollWidth: document.body.scrollWidth,
  };

  const sel = (s) => document.querySelector(s);
  const rect = (el) => (el ? Math.round(el.getBoundingClientRect().width) : null);

  const header = sel('header');
  const headerInner = header?.querySelector(':scope > div');
  const receipt = sel('#receipt-bento');
  const main = sel('main');
  const workRow = main?.parentElement;

  out.headerWidth = rect(header);
  out.headerInnerScrollWidth = headerInner?.scrollWidth ?? null;
  out.headerInnerClientWidth = headerInner?.clientWidth ?? null;
  out.headerInnerOverflow = headerInner ? headerInner.scrollWidth - headerInner.clientWidth : null;
  out.workRowWidth = rect(workRow);
  out.mainWidth = rect(main);
  out.receiptViewportWidth = rect(receipt);

  // Right-hand control column (MechanicalPanel / NodeInspector host)
  const rightCol = receipt?.closest('.grid')?.lastElementChild;
  out.rightColWidth = rect(rightCol);

  // Left dock
  const dock = workRow?.firstElementChild;
  out.leftDockWidth = rect(dock);

  // Count elements whose right edge exceeds the viewport (true horizontal overflow)
  let overflowing = 0;
  const offenders = [];
  document.querySelectorAll('*').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.right > de.clientWidth + 1) {
      overflowing++;
      if (offenders.length < 12) {
        offenders.push(`${el.tagName.toLowerCase()}.${(el.className || '').toString().split(' ').slice(0, 2).join('.')} right=${Math.round(r.right)}`);
      }
    }
  });
  out.overflowingElements = overflowing;
  out.offenders = offenders;

  // Header children wrapping detection: any header child taller than 40px suggests wrap
  out.headerHeight = header ? Math.round(header.getBoundingClientRect().height) : null;

  return out;
};

window.addEventListener('load', () => {
  setTimeout(() => {
    const m = measure();
    document.title = 'PROBE::' + JSON.stringify(m);
  }, 2500);
});
