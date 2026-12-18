import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
const pause = ms => new Promise(r=>setTimeout(r,ms));
const targets = await (await fetch('http://localhost:9229/json/list')).json();
const ws = new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
let id=0; const pending=new Map();
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const [r,j]=pending.get(m.id);pending.delete(m.id);m.error?j(m.error):r(m.result)}};
function send(method,params={}){return new Promise((r,j)=>{const n=++id;pending.set(n,[r,j]);ws.send(JSON.stringify({id:n,method,params}))})}
async function shot(name,url,width,height){
 await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url}); await pause(1200);
 const {data}=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,fromSurface:true});
 await writeFile('proof/pre-submit/'+name+'.png',Buffer.from(data,'base64'));
 console.log(name);
}
await shot('desktop','http://localhost:3000',1440,900);
await shot('narrow-390','http://localhost:3000',390,844);
for(const state of ['loading','empty','error','partial']){
 const child=spawn('npm',['exec','vite','--','--port','5178','--strictPort'],{env:{...process.env,VITE_STATE_DEMO:state},stdio:'ignore',detached:true});
 try {for(let i=0;i<60;i++){try{await fetch('http://localhost:5178');break}catch{await pause(100)}} await shot(state,'http://localhost:5178',1440,900)}
 finally {try{process.kill(-child.pid,'SIGTERM')}catch{} await pause(400)}
}
ws.close();
