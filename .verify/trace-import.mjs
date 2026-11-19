import fs from 'node:fs';
import path from 'node:path';
const SRC='C:/Users/Public/wb-p0-ws/src';
const norm=p=>p.split(path.sep).join('/');
function deps(file){
  const code=fs.readFileSync(file,'utf8'); const out=[];
  const re=/(?:^|\n)\s*(?:import|export)\s+(?:[^'"();]*?from\s+)?['"]([^'"]+)['"]/g;
  let m; while((m=re.exec(code))){ if(m[1].startsWith('.')) out.push(m[1]); }
  return out;
}
function resolve(from,spec){
  const base=path.resolve(path.dirname(from),spec);
  for(const c of [base,base+'.ts',base+'.tsx',base+'.js',path.join(base,'index.ts'),path.join(base,'index.tsx')]){
    if(fs.existsSync(c)&&fs.statSync(c).isFile()) return c;
  } return null;
}
const start=path.join(SRC,'main.tsx');
const prev=new Map([[start,null]]);
const q=[start];
while(q.length){ const f=q.shift();
  for(const s of deps(f)){ const r=resolve(f,s); if(r&&!prev.has(r)){ prev.set(r,f); q.push(r); } }
}
function pathTo(target){
  const t=path.join(SRC,target);
  if(!prev.has(t)) return null;
  const chain=[]; let cur=t;
  while(cur){ chain.unshift('src/'+norm(path.relative(SRC,cur))); cur=prev.get(cur); }
  return chain;
}
for(const t of process.argv.slice(2)){
  const p=pathTo(t);
  console.log('=== '+t+' ===');
  if(!p){ console.log('  不在静态闭包内'); continue; }
  console.log('  路径深度 '+p.length);
  p.slice(-4).forEach((x,i)=>console.log('    '+(i===p.slice(-4).length-1?'└─ ':'   ')+x));
}
