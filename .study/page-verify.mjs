const checks = [
  ['应用外壳', 'http://localhost:3000/', 'id="root"'],
  ['商家端总控视图 MerchantSystemView', 'http://localhost:3000/src/components/merchant/MerchantSystemView.tsx', 'operations_deck'],
  ['全渠道运营总控 MerchantOperationsDeck', 'http://localhost:3000/src/components/merchant/MerchantOperationsDeck.tsx', 'MerchantOperationsDeck'],
  ['全局金额动效层', 'http://localhost:3000/src/components/ui/GlobalMoneyCounter.tsx', 'installMoneyCounter'],
  ['入口 main.tsx', 'http://localhost:3000/src/main.tsx', 'GlobalMoneyCounter']
];

let ok = 0;
for (const [label, url, needle] of checks) {
  try {
    const r = await fetch(url, { headers: { 'user-agent': 'dsh-verify' } });
    const t = await r.text();
    const hit = t.includes(needle);
    if (r.ok && hit) ok++;
    console.log(`${r.ok && hit ? 'OK  ' : 'FAIL'}  HTTP ${r.status}  ${String(t.length).padStart(8)}B  ${label}`);
  } catch (e) {
    console.log(`ERR   ${label}  ${e.message}`);
  }
}
console.log(`\n${ok}/${checks.length} 通过`);
