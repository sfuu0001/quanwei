import WebSocket from 'ws';
const URL='wss://urbradar.com/ws';
// 1) A 发布 rev=5001 后断开
const wsA=new WebSocket(URL);
wsA.on('open',()=>{ wsA.send(JSON.stringify({subscribe:'@dishes'})); wsA.send(JSON.stringify({publishTopic:'@dishes',rev:5001,by:'testA',payload:{probe:'replay-me',dishId:'p1'}})); setTimeout(()=>wsA.close(),300); });
// 2) C 迟到订阅（sinceRev=5000）→ 应收到回放
setTimeout(()=>{
  const wsC=new WebSocket(URL);
  wsC.on('error',(e)=>{ console.log('C error:',String(e).slice(0,120)); process.exit(1); });
  wsC.on('open',()=>{ wsC.send(JSON.stringify({subscribe:'@dishes',sinceRev:5000})); });
  wsC.on('message',(m)=>{ const j=JSON.parse(m); if(j.kind==='pong')return; if(j.rev===5001){ console.log('回放成功: rev=5001 replay='+(j.replay===true)+' payload='+JSON.stringify(j.payload)); process.exit(0);} });
},1200);
setTimeout(()=>{ console.log('回放超时'); process.exit(1); },7000);
