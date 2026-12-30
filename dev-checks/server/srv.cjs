const R='./copy/routes/smoke/';
const mg=require('mongoose');Object.defineProperty(mg.connection,'db',{get:()=>({collection:()=>({findOne:async()=>null,replaceOne:async()=>{}})})});
const assert=require('assert');const real=fetch;let calls=[],mode='ok';
const stops=Array.from({length:1203},(_,i)=>({BusStopCode:String(10000+i),RoadName:'Orchard Rd',Description:'Stop '+i,Latitude:1.3039+i*0.001,Longitude:103.8318}));
const J=(b,s=200)=>new Response(JSON.stringify(b),{status:s});
global.fetch=async(u,i)=>{u=new URL(u);if(u.hostname==='localhost')return real(u,i);calls.push(u.pathname);assert.equal(i.headers.AccountKey,'k');if(mode==='down')return J({},500);
if(u.pathname.endsWith('/BusStops')){const s=+u.searchParams.get('$skip');return J({value:stops.slice(s,s+500)})}
if(u.pathname.endsWith('/v3/BusArrival')){global.up=(global.up||0)+1;global.act=(global.act||0)+1;global.mx=Math.max(global.mx||0,global.act);setTimeout(()=>global.act--,250);const e={EstimatedArrival:'',Monitored:0,Load:''};if(u.searchParams.get('BusStopCode')==='99999')return J({},500);await new Promise(r=>setTimeout(r,250));return J({Services:[{ServiceNo:'124',NextBus:{EstimatedArrival:'2026-12-23T10:00:00+08:00',Monitored:1,Load:'SEA',Type:'DD',Feature:'WAB',DestinationCode:'10005',Latitude:'1.3129',Longitude:'103.8318'},NextBus2:e,NextBus3:e},{ServiceNo:'14',NextBus:{EstimatedArrival:'2026-12-23T10:03:00+08:00',Monitored:0,Load:'LSD',Type:'SD'},NextBus2:e,NextBus3:e},{ServiceNo:'7',NextBus:e,NextBus2:e,NextBus3:e}]})}
return J({value:{Status:2,AffectedSegments:[{Line:'NEL'},{Line:'NEL'}],Message:[{Content:'NEL delay'}]}})};

process.env.LTA_ACCOUNT_KEY='k';process.env.X=1;
const app=require('express')();app.set('trust proxy',2);app.use(require('compression')());app.use(require('express').json());
app.post('/mode',(q,r)=>{mode=q.body.m;r.json({up:global.up,mx:global.mx,mem:Math.round(process.memoryUsage().rss/1e6)})});
app.use('/transport',require(R+'transport.js'));app.listen(4300,()=>console.log('ready'));
