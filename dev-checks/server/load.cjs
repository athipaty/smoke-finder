
const http=require('http'),assert=require('assert');const agent=new http.Agent({keepAlive:true,maxSockets:500});
const rq=(m,path,body,h={})=>new Promise((ok,no)=>{const d=body&&JSON.stringify(body);const r=http.request({port:4300,path,method:m,agent,headers:{'x-forwarded-for':h.ip||'1.1.1.1',...(d&&{'content-type':'application/json','content-length':Buffer.byteLength(d)}),...(h.ip?{}:h)}},s=>{const b=[];s.on('data',x=>b.push(x));s.on('end',()=>ok({s:s.statusCode,h:s.headers,b:Buffer.concat(b)}))});r.on('error',no);r.end(d)});
const arr=(c,ip)=>rq('POST','/transport/arrivals',{stops:c},ip?{ip}:{});
(async()=>{let r=await arr(['10000','99999']);let j=JSON.parse(r.b);console.log(JSON.stringify(j).slice(0,420));
const l=await rq('GET','/transport/stop-list',null,{'accept-encoding':'gzip'});const z=JSON.parse(require('zlib').gunzipSync(l.b));assert.equal(z.length,1203);assert.equal((await rq('GET','/transport/stop-list',null,{'if-none-match':l.h.etag})).s,304);assert.equal(JSON.parse((await rq('GET','/transport/stop-list')).b).length,1203);console.log('PASS stop list',l.b.length,'bytes');
const base=JSON.parse((await rq('POST','/mode',{m:'ok'})).b).up;
const T=20000,t0=Date.now();const lat=[];let bad=0;
await Promise.all(Array.from({length:T},async(_,i)=>{const s=Date.now();const r=await arr([String(10000+i%200),String(10000+(i*7)%200)],'9.9.'+(i%250)+'.'+(i%199));lat.push(Date.now()-s);if(r.s!==200)bad++}));
const ms=Date.now()-t0;const m=JSON.parse((await rq('POST','/mode',{m:'down'})).b);console.log(T,'requests,',ms,'ms =',Math.round(T/ms*1000),'per s; not ok:',bad,'; LTA calls:',m.up-base,'; most at once:',m.mx,'; memory MB',m.mem);
await new Promise(r=>setTimeout(r,21000));r=await arr(['10000']);j=JSON.parse(r.b);assert(r.s===200&&j.ages['10000']>=20);console.log('PASS LTA down keeps last times, age',j.ages['10000']);
const s=Date.now();r=await arr(['11100']);assert.equal(r.s,502);r=await arr(['11100']);assert(r.s===502);console.log('PASS unknown stop fails quickly',Date.now()-s,'ms');process.exit()})().catch(e=>{console.log(e);process.exit(1)})