'use strict';
const {createHash}=require('node:crypto');
const {join}=require('node:path');
const {readFileSync}=require('node:fs');
const {mkdirSync}=require('node:fs');
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const options={open:10,close:20,duration:30,days:30};
const india=ms=>new Date(ms+19800000).toISOString().slice(0,16);
const dayAt=(now,offset)=>india(now+offset*86400000).slice(0,10);
function times(date,now){
  const slots=[];
  for(let h=options.open;h<options.close;h++)for(let min=0;min<60;min+=options.duration){
    const slot=date+'T'+String(h).padStart(2,'0')+':'+String(min).padStart(2,'0');
    if(slot>india(now))slots.push(slot);
  }
  return slots;
}
function store(connection,file){
  if(connection){
    const {Pool}=require('pg');
    const pool=new Pool({connectionString:connection,max:4,connectionTimeoutMillis:5000,statement_timeout:5000});
    pool.on('error',()=>console.warn('Calendar connection lost'));
    return {query:async(sql,args)=>(await pool.query(sql,args)).rows,close:()=>pool.end()};
  }
  const {DatabaseSync}=require('node:sqlite');
  if(!file){mkdirSync('data',{recursive:true});file='data/demo-calendar.sqlite';}
  const db=new DatabaseSync(file);
  return {query:async(sql,args=[])=>{
    const params=[];
    const statement=db.prepare(sql.replace(/\$(\d+)/g,(_,key)=>{params.push(args[Number(key)-1]);return '?';}));
    return statement.all(...params);
  },close:()=>db.close()};
}
function calendar({connection,file,clock=Date.now}={}){
  const db=store(connection,file);
  const table=connection?'aditi_demo.visits':'visits';
  const ready=connection?Promise.resolve():db.query(readFileSync(join(__dirname,'sqlite.sql'),'utf8'));
  async function run(m){
    await ready;
    if(typeof m?.key!=='string'||!uuid.test(m.key))return {status:'invalid'};
    const owner=createHash('sha256').update(m.key).digest('hex');
    const now=clock(),today=dayAt(now,0),last=dayAt(now,options.days);
    const validDay=d=>typeof d==='string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && d>=today && d<=last &&
      Number.isFinite(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
    const date=m.date??today;
    if(!validDay(date))return {status:'invalid'};
    await db.query('DELETE FROM '+table+' WHERE slot <= $1',[india(now)]);
    let status='ok';
    if(m.action!=='read'){
      if(!['book','move','cancel'].includes(m.action) || !uuid.test(m.request) ||
        (m.action!=='book' && !uuid.test(m.revision)))return {status:'invalid'};
      if(m.action!=='cancel' && !times(date,now).includes(m.slot))return {status:'invalid'};
      let rows=[];
      try{
        if(m.action==='book'){
          rows=await db.query('INSERT INTO '+table+' (owner,slot,revision) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING slot',[owner,m.slot,m.request]);
        }else if(m.action==='move'){
          rows=await db.query('UPDATE '+table+' SET slot=$1,revision=$2 WHERE owner=$3 AND revision=$4 RETURNING slot',[m.slot,m.request,owner,m.revision]);
        }else{
          rows=await db.query('DELETE FROM '+table+' WHERE owner=$1 AND revision=$2 RETURNING slot',[owner,m.revision]);
        }
      }catch(e){
        if(e.code!=='23505' && e.errcode!==2067)throw e;
      }
      status=rows.length?{book:'saved',move:'moved',cancel:'cancelled'}[m.action]:'conflict';
    }
    const [current]=await db.query('SELECT slot,revision FROM '+table+' WHERE owner=$1',[owner]);
    if(status==='conflict' && m.action!=='cancel' && current?.revision===m.request && current.slot===m.slot)
      status=m.action==='book'?'saved':'moved';
    const occupied=new Set((await db.query('SELECT slot FROM '+table+' WHERE slot >= $1 AND slot <= $2',[date+'T00:00',date+'T23:59'])).map(r=>r.slot));
    return {status,current:current??null,today,last,date,available:times(date,now).filter(s=>!occupied.has(s)),demo:true};
  }
  return {run,close:db.close};
}
function handler(origin,db){
  const limits=new Map();
  return async (req,res)=>{
    const reply=(n,obj)=>{res.writeHead(n,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(obj));};
    if(req.headers.origin!==origin)return reply(403,{status:'denied'});
    res.setHeader('Access-Control-Allow-Origin',origin);
    res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers','content-type');
    if(req.method==='OPTIONS')return reply(204,{});
    if(req.method!=='POST'||!req.headers['content-type']?.startsWith('application/json'))return reply(400,{status:'invalid'});
    const ip=req.headers['x-forwarded-for']?.split(',').pop().trim()||req.socket.remoteAddress;
    const now=Date.now();
    if(limits.size>2000)for(const [k,v] of limits)if(v.until<=now)limits.delete(k);
    let count=limits.get(ip);
    if(!count || count.until<=now){count={until:now+60000,total:0,writes:0};limits.set(ip,count);}
    try{
      let body='';
      for await(const chunk of req){body+=chunk;if(body.length>1500)return reply(413,{status:'invalid'});}
      const m=JSON.parse(body);
      if(++count.total>100 || (m.action!=='read' && ++count.writes>15))return reply(429,{status:'limited'});
      return reply(200,await db.run(m));
    }catch(e){return reply(e instanceof SyntaxError?400:503,{status:'unavailable'});}
  };
}
module.exports={calendar,handler};
