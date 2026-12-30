const R='./copy/routes/smoke/';
const mg=require('mongoose');Object.defineProperty(mg.connection,'db',{get:()=>({collection:()=>({findOne:async()=>null,replaceOne:async()=>{}})})});
const assert=require('assert');const real=fetch;let calls=[],mode='ok';
const stops=Array.from({length:1203},(_,i)=>({BusStopCode:String(10000+i),RoadName:'Orchard Rd',Description:'Stop '+i,Latitude:1.3039+i*0.001,Longitude:103.8318}));
const J=(b,s=200)=>new Response(JSON.stringify(b),{status:s});
global.fetch=async(u,i)=>{u=new URL(u);if(u.hostname==='localhost')return real(u,i);calls.push(u.pathname);assert.equal(i.headers.AccountKey,'k');if(mode==='down')return J({},500);
if(u.pathname.endsWith('/BusStops')){const s=+u.searchParams.get('$skip');return J({value:stops.slice(s,s+500)})}
if(u.pathname.endsWith('/v3/BusArrival')){const e={EstimatedArrival:'',Monitored:0,Load:''};if(u.searchParams.get('BusStopCode')==='99999')return J({},500);return J({Services:[{ServiceNo:'124',NextBus:{EstimatedArrival:'2026-12-23T10:00:00+08:00',Monitored:1,Load:'SEA',Type:'DD'},NextBus2:e,NextBus3:e},{ServiceNo:'14',NextBus:{EstimatedArrival:'2026-12-23T10:03:00+08:00',Monitored:0,Load:'LSD',Type:'SD'},NextBus2:e,NextBus3:e},{ServiceNo:'7',NextBus:e,NextBus2:e,NextBus3:e}]})}
return J({value:{Status:2,AffectedSegments:[{Line:'NEL'},{Line:'NEL'}],Message:[{Content:'NEL delay'}]}})};
const app=require('express')();app.use(require('express').json());app.use(require(R+'transport.js'));
const s=app.listen(0,async()=>{const b='http://localhost:'+s.address().port;const p=async(x,y)=>{const r=await fetch(b+x,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(y)});return[r.status,await r.json()]};
try{assert.equal((await p('/stops',{lat:1.3,lng:103.8}))[1].code,'not_configured');process.env.LTA_ACCOUNT_KEY='k';
mode='down';assert.equal((await p('/stops',{lat:1.3039,lng:103.8318}))[0],502);mode='ok';calls=[];assert.equal((await p('/stops',{lat:1.3039,lng:103.8318}))[0],502);assert.equal(calls.length,0);const rn=Date.now;Date.now=()=>rn()+61000;
const [a,c]=await Promise.all([p('/stops',{lat:1.3039,lng:103.8318}),p('/stops',{lat:1.3039,lng:103.8318})]);assert.equal(calls.length,4);assert.deepEqual(a[1].stops.map(x=>x.distanceM),[0,111,221,332,442]);
assert.equal((await p('/stops',{lat:1.3039+1.202,lng:103.8318}))[1].stops[0].code,'11202');
assert.equal((await p('/stops',{lat:'x'}))[0],400);calls=[];
const r=await p('/arrivals',{stops:['10000','99999']});assert.deepEqual(r[1].arrivals['10000'].map(x=>x.no),['14','124']);assert.equal(r[1].arrivals['99999'],null);await p('/arrivals',{stops:['10000']});assert.equal(calls.filter(c=>c.endsWith('BusArrival')).length,2);
for(const bad of [{},{stops:[]},{stops:['1&x']},{stops:Array(16).fill('10000')}])assert.equal((await p('/arrivals',bad))[0],400);
assert.equal((await p('/arrivals',{stops:['99999']}))[0],502);
assert.deepEqual(await(await fetch(b+'/trains')).json(),{disrupted:true,lines:['NEL'],messages:['NEL delay']});console.log('ALL OK')}catch(e){console.log(e)}process.exit()});
