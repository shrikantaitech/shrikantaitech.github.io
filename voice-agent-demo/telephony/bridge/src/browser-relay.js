'use strict';
const {randomUUID}=require('node:crypto');

// One private link per visit. No patient directory or transcript passes back.
function browserRelay(wss,origin,token){
  let owner;
  const invitations=new Map();
  function send(ws,data){if(ws.readyState===1)ws.send(JSON.stringify(data));}
  function revoke(id){
    const entry=invitations.get(id);
    if(!entry)return;
    clearTimeout(entry.timer);clearTimeout(entry.timeout);
    invitations.delete(id);
    entry.guest?.close();
  }
  return function upgrade(req,socket,head,path){
    if(!['/office','/visit'].includes(path))return false;
    if(req.headers.origin!==origin || !token || token.length<32 || wss.clients.size>=32){
      socket.destroy();return true;
    }
    wss.handleUpgrade(req,socket,head,ws=>{
      let grant;
      const timer=setTimeout(()=>ws.close(),8000);
      ws.on('error',()=>ws.terminate());
      ws.on('close',()=>{
        clearTimeout(timer);
        if(owner===ws){owner=null;for(const id of invitations.keys())revoke(id);}
        if(grant?.guest===ws)grant.guest=null;
      });
      ws.on('message',raw=>{
        try {
          const m=JSON.parse(raw);
          if(path==='/office'){
            if(owner!==ws){
              if(owner || m.token!==token)return ws.close();
              clearTimeout(timer);owner=ws;return send(ws,{ready:true});
            }
            if(m.invite && invitations.size<20){
              const id=randomUUID();
              invitations.set(id,{id,info:m.invite,timer:setTimeout(()=>revoke(id),1800000)});
              return send(ws,{created:id});
            }
            const entry=invitations.get(m.id);
            if(!entry)return;
            if(m.revoke)return revoke(m.id);
            if(!entry.pending || m.request!==entry.pending)return;
            clearTimeout(entry.timeout);
            entry.pending=null;
            entry.info=m.info;
            send(entry.guest || {},{status:m.status,info:m.info});
            if(['cancelled','unknown'].includes(m.status))revoke(m.id);
            return;
          }
          if(!grant){
            const entry=invitations.get(m.invitation);
            if(!owner || !entry || entry.guest || entry.pending)return ws.close();
            grant=entry;grant.guest=ws;clearTimeout(timer);
            return send(ws,{info:grant.info});
          }
          if(grant.pending || !owner || !['book','move','cancel'].includes(m.action))return ws.close();
          grant.pending=randomUUID();
          grant.timeout=setTimeout(()=>revoke(grant.id),10000);
          send(owner,{id:grant.id,request:grant.pending,expires:Date.now()+8000,
            action:m.action,slot:m.slot,name:m.name,phone:m.phone});
        }catch{ws.close();}
      });
    });
    return true;
  };
}
module.exports={browserRelay};
