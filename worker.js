const json=(data,status=200)=>new Response(JSON.stringify(data),{
 status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}
});

async function identity(req,env){
 const h=req.headers.get("Authorization")||"";
 const token=h.startsWith("Bearer ")?h.slice(7):"";
 if(!token)throw Error("Oturum doğrulanamadı.");
 const r=await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key="+env.FIREBASE_WEB_API_KEY,{
  method:"POST",headers:{"content-type":"application/json"},
  body:JSON.stringify({idToken:token})
 });
 const d=await r.json(),u=d.users?.[0];
 if(!r.ok||!u)throw Error("Firebase oturumu geçersiz.");
 return {uid:u.localId,email:(u.email||"").toLowerCase(),name:u.displayName||""};
}
async function log(env,u,action,target=""){
 await env.DB.prepare("INSERT INTO audit_logs(actor_uid,actor_email,action,target_email) VALUES(?,?,?,?)")
 .bind(u.uid,u.email,action,target).run();
}
async function getUser(env,u){
 // Kurucu UID yalnızca Cloudflare gizli değişkeninden okunur.
 const isOwner=!!env.OWNER_UID && u.uid===env.OWNER_UID;
 await env.DB.prepare("INSERT OR IGNORE INTO users(uid,email,display_name,role) VALUES(?,?,?,'member')")
 .bind(u.uid,u.email,u.name).run();
 if(isOwner)await env.DB.prepare("UPDATE users SET role='owner' WHERE uid=?").bind(u.uid).run();
 const row=await env.DB.prepare("SELECT uid,email,display_name AS displayName,role,banned FROM users WHERE uid=?").bind(u.uid).first();
 if(!row||row.banned)throw Error("Bu hesap topluluk erişimine kapatılmış.");
 if(isOwner&&row.role!=="owner")throw Error("Kurucu yetkisi doğrulanamadı.");
 return row;
}
export default {
 async fetch(req,env){
  const url=new URL(req.url);
  if(!url.pathname.startsWith("/api/"))return env.ASSETS.fetch(req);
  if(req.method==="OPTIONS")return new Response(null,{headers:{
   "access-control-allow-origin":url.origin,
   "access-control-allow-headers":"Authorization,Content-Type",
   "access-control-allow-methods":"GET,POST,OPTIONS"
  }});
  try{
   const actor=await identity(req,env);
   const me=await getUser(env,actor);
   const owner=me.role==="owner",admin=me.role==="admin";
   if(url.pathname==="/api/me")return json({role:me.role,email:me.email});
   if(url.pathname==="/api/users"&&req.method==="GET"){
    if(!owner&&!admin)return json({error:"Yetki yok."},403);
    const q="%"+(url.searchParams.get("q")||"").slice(0,80)+"%";
    const rows=await env.DB.prepare("SELECT uid,email,display_name AS displayName,role,banned FROM users WHERE email LIKE ? OR display_name LIKE ? ORDER BY created_at DESC LIMIT 100").bind(q,q).all();
    return json({users:rows.results});
   }
   if(url.pathname==="/api/owner/admins"&&owner){
    const a=await env.DB.prepare("SELECT uid,email,display_name AS displayName,role,banned FROM users WHERE role='admin'").all();
    return json({admins:a.results});
   }
   if(url.pathname==="/api/owner/audit"&&owner){
    const a=await env.DB.prepare("SELECT actor_email,action,target_email,created_at FROM audit_logs ORDER BY id DESC LIMIT 50").all();
    return json({logs:a.results});
   }
   if(url.pathname==="/api/owner/admin"&&req.method==="POST"){
    if(!owner)return json({error:"Yalnızca kurucu."},403);
    const b=await req.json();
    if(b.action==="add"){
     const t=await env.DB.prepare("SELECT uid,email,role FROM users WHERE email=?").bind(String(b.email||"").toLowerCase()).first();
     if(!t||t.role!=="member")return json({error:"Önce üye hesabı açılmalı. Yönetici/kurucu değiştirilemez."},400);
     await env.DB.prepare("UPDATE users SET role='admin' WHERE uid=?").bind(t.uid).run();
     await log(env,actor,"admin_add",t.email);
    }else if(b.action==="remove"){
     const t=await env.DB.prepare("SELECT email,role FROM users WHERE uid=?").bind(String(b.uid||"")).first();
     if(!t||t.role!=="admin")return json({error:"Yönetici bulunamadı."},400);
     await env.DB.prepare("UPDATE users SET role='member' WHERE uid=?").bind(String(b.uid)).run();
     await log(env,actor,"admin_remove",t.email);
    }else return json({error:"Geçersiz işlem."},400);
    return json({ok:true});
   }
   if(url.pathname==="/api/moderation/ban"&&req.method==="POST"){
    if(!owner&&!admin)return json({error:"Yetki yok."},403);
    const b=await req.json();
    const t=await env.DB.prepare("SELECT email,role FROM users WHERE uid=?").bind(String(b.uid||"")).first();
    if(!t||t.role!=="member")return json({error:"Yalnızca normal üyeler yönetilebilir."},403);
    await env.DB.prepare("UPDATE users SET banned=? WHERE uid=?").bind(b.banned?1:0,String(b.uid)).run();
    await log(env,actor,b.banned?"member_ban":"member_unban",t.email);
    return json({ok:true});
   }
   return json({error:"Bulunamadı."},404);
  }catch(e){return json({error:e.message||"Sunucu hatası."},401);}
 }
};
