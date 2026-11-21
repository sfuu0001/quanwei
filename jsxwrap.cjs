const ts=require('typescript'), fs=require('fs');
const file=process.argv[2];
const code=fs.readFileSync(file,'utf8');
const sf=ts.createSourceFile(file,code,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
let target=null;
function attrText(open){
  const attrs=open.attributes;
  const list=Array.isArray(attrs)?attrs:(attrs&&attrs.properties)||[];
  for(const a of list){
    if(!a||!a.name) continue;
    const n=a.name.getText? a.name.getText(sf):'';
    if(n==='id'&&a.initializer&&/role-container-customer/.test(a.initializer.getText(sf))) return true;
  }
  return false;
}
function visit(n){
  if(ts.isJsxElement(n) && attrText(n.openingElement)) target=n;
  ts.forEachChild(n,visit);
}
visit(sf);
if(!target){console.error('未找到');process.exit(1);}
const s=target.getStart(sf), e=target.getEnd();
console.log(JSON.stringify({
  startLine: sf.getLineAndCharacterOfPosition(s).line+1,
  endLine: sf.getLineAndCharacterOfPosition(e).line+1,
  start:s, end:e}));
