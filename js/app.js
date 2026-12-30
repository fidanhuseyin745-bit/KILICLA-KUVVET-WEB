import { auth, googleProvider } from "./firebase.js";
import {
 signInWithEmailAndPassword,createUserWithEmailAndPassword,
 signInWithPopup,signOut,onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

const $=id=>document.getElementById(id);
let currentUser=null,currentRole="guest";
const say=t=>$("message").textContent=t;

$("openLogin").onclick=$("joinBtn").onclick=()=>$("account").scrollIntoView({behavior:"smooth"});

$("loginBtn").onclick=async()=>{
 try{await signInWithEmailAndPassword(auth,$("email").value.trim(),$("password").value);say("Giriş başarılı.");}
 catch(e){say("Giriş yapılamadı: "+e.message);}
};
$("registerBtn").onclick=async()=>{
 try{await createUserWithEmailAndPassword(auth,$("email").value.trim(),$("password").value);say("Hesabın oluşturuldu.");}
 catch(e){say("Kayıt yapılamadı: "+e.message);}
};
$("googleBtn").onclick=async()=>{
 try{await signInWithPopup(auth,googleProvider);say("Google girişi başarılı.");}
 catch(e){say("Google girişi yapılamadı: "+e.message);}
};
$("logoutBtn").onclick=()=>signOut(auth);

async function api(path,options={}){
 if(!currentUser)throw Error("Önce giriş yapmalısın.");
 const token=await currentUser.getIdToken();
 const response=await fetch(path,{...options,headers:{
  Authorization:"Bearer "+token,
  "Content-Type":"application/json",
  ...(options.headers||{})
 }});
 const data=await response.json().catch(()=>({error:"Sunucu yanıtı okunamadı."}));
 if(!response.ok)throw Error(data.error||"İşlem başarısız.");
 return data;
}
function empty(target,message){
 target.innerHTML="";
 const el=document.createElement("div");
 el.className="empty-state";el.textContent=message;target.append(el);
}
function addUser(target,user){
 const row=document.createElement("div");row.className="user-row";
 const info=document.createElement("div");info.className="user-info";
 const email=document.createElement("strong");email.textContent=user.email||"E-posta yok";
 const meta=document.createElement("small");
 meta.textContent=(user.displayName||"Oyuncu")+" • "+String(user.role).toUpperCase()+(user.banned?" • ENGELLİ":"");
 info.append(email,meta);row.append(info);
 if(user.role==="member"){
  const actions=document.createElement("div");actions.className="user-actions";
  const btn=document.createElement("button");
  btn.className=user.banned?"success-btn":"danger-btn";
  btn.textContent=user.banned?"Engeli kaldır":"Üyeyi engelle";
  btn.onclick=async()=>{
   btn.disabled=true;
   try{
    await api("/api/moderation/ban",{method:"POST",body:JSON.stringify({uid:user.uid,banned:!user.banned})});
    await refreshUsers(currentRole==="owner"?"owner":"admin");
   }catch(e){alert(e.message);btn.disabled=false;}
  };
  actions.append(btn);row.append(actions);
 }
 target.append(row);
}
async function refreshUsers(kind){
 const owner=kind==="owner";
 const target=$(owner?"ownerUsers":"adminUsers");
 const message=$(owner?"ownerMessage":"adminMessage");
 const query=$(owner?"ownerSearch":"adminSearch").value.trim();
 message.textContent="Üyeler yükleniyor…";
 try{
  const data=await api("/api/users?q="+encodeURIComponent(query));
  target.innerHTML="";
  if(!data.users?.length)empty(target,"Aramana uygun üye bulunamadı.");
  else data.users.forEach(u=>addUser(target,u));
  message.textContent=data.users.length+" hesap listelendi.";
 }catch(e){message.textContent=e.message;empty(target,"Üye listesi alınamadı.");}
}
async function refreshAdmins(){
 const target=$("ownerAdmins");target.innerHTML="";
 try{
  const data=await api("/api/owner/admins");
  if(!data.admins?.length){empty(target,"Henüz atanmış yönetici yok.");return;}
  data.admins.forEach(user=>{
   const row=document.createElement("div");row.className="user-row";
   const info=document.createElement("div");info.className="user-info";
   const email=document.createElement("strong");email.textContent=user.email;
   const meta=document.createElement("small");meta.textContent=user.displayName||"Topluluk yöneticisi";
   info.append(email,meta);row.append(info);
   const actions=document.createElement("div");actions.className="user-actions";
   const btn=document.createElement("button");btn.className="danger-btn";btn.textContent="Yöneticiliği kaldır";
   btn.onclick=async()=>{
    if(!confirm(user.email+" yöneticilikten çıkarılsın mı?"))return;
    btn.disabled=true;
    try{
     await api("/api/owner/admin",{method:"POST",body:JSON.stringify({action:"remove",uid:user.uid})});
     await refreshAdmins();await refreshUsers("owner");
    }catch(e){alert(e.message);btn.disabled=false;}
   };
   actions.append(btn);row.append(actions);target.append(row);
  });
 }catch(e){empty(target,e.message);}
}
async function refreshAudit(){
 const target=$("ownerAudit");target.innerHTML="";
 try{
  const data=await api("/api/owner/audit");
  if(!data.logs?.length){empty(target,"Henüz yönetim kaydı yok.");return;}
  data.logs.forEach(item=>{
   const row=document.createElement("div");row.className="audit-row";
   row.textContent=item.action+" • "+item.actor_email+" → "+(item.target_email||"—")+" • "+(item.created_at||"");
   target.append(row);
  });
 }catch(e){empty(target,e.message);}
}

$("adminRefresh").onclick=()=>refreshUsers("admin");
$("ownerRefresh").onclick=()=>refreshUsers("owner");
$("adminSearch").onkeydown=e=>{if(e.key==="Enter")refreshUsers("admin");};
$("ownerSearch").onkeydown=e=>{if(e.key==="Enter")refreshUsers("owner");};

$("addAdminBtn").onclick=async()=>{
 const email=$("newAdminEmail").value.trim().toLowerCase();
 if(!email){$("ownerMessage").textContent="Önce üyenin e-posta adresini yaz.";return;}
 const btn=$("addAdminBtn");btn.disabled=true;
 try{
  await api("/api/owner/admin",{method:"POST",body:JSON.stringify({action:"add",email})});
  $("newAdminEmail").value="";
  $("ownerMessage").textContent="Yönetici atandı.";
  await refreshAdmins();await refreshUsers("owner");
 }catch(e){$("ownerMessage").textContent=e.message;}
 finally{btn.disabled=false;}
};

onAuthStateChanged(auth,async user=>{
 currentUser=user;currentRole="guest";
 ["memberPanel","adminPanel","ownerPanel"].forEach(id=>$(id).classList.add("hidden"));
 $("authFields").classList.toggle("hidden",!!user);
 $("logoutBtn").classList.toggle("hidden",!user);
 $("authStatus").textContent=user?"Giriş yapıldı: "+(user.displayName||user.email):"Henüz giriş yapılmadı.";
 if(!user){say("Google veya e-posta adresinle giriş yap.");return;}
 say("Hesap yetkileri doğrulanıyor…");
 try{
  const data=await api("/api/me");
  currentRole=data.role||"member";
  if(currentRole==="owner"){
   $("ownerPanel").classList.remove("hidden");
   await Promise.all([refreshAdmins(),refreshUsers("owner"),refreshAudit()]);
  }else if(currentRole==="admin"){
   $("adminPanel").classList.remove("hidden");
   await refreshUsers("admin");
  }else{
   $("memberPanel").classList.remove("hidden");
  }
  say("Yetkin doğrulandı.");
 }catch(e){
  say("Sunucu doğrulaması yapılamadı: "+e.message);
 }
});
