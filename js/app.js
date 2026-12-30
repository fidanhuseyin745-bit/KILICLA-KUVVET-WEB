import { auth, googleProvider } from "./firebase.js";
import {
  signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signInWithPopup, signOut, onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

const $ = id => document.getElementById(id);
const say = text => $("message").textContent = text;

$("openLogin").onclick = $("joinBtn").onclick = () => $("account").scrollIntoView({behavior:"smooth"});
$("loginBtn").onclick = async () => {
  try { await signInWithEmailAndPassword(auth,$("email").value,$("password").value); say("Giriş başarılı."); }
  catch(e) { say("Giriş yapılamadı: " + e.message); }
};
$("registerBtn").onclick = async () => {
  try { await createUserWithEmailAndPassword(auth,$("email").value,$("password").value); say("Hesabın oluşturuldu."); }
  catch(e) { say("Kayıt yapılamadı: " + e.message); }
};
$("googleBtn").onclick = async () => {
  try { await signInWithPopup(auth,googleProvider); say("Google girişi başarılı."); }
  catch(e) { say("Google girişi yapılamadı: " + e.message); }
};
$("logoutBtn").onclick = () => signOut(auth);

onAuthStateChanged(auth, async user => {
  $("memberPanel").classList.toggle("hidden",!user);
  $("logoutBtn").classList.toggle("hidden",!user);
  $("loginBtn").classList.toggle("hidden",!!user);
  $("registerBtn").classList.toggle("hidden",!!user);
  $("googleBtn").classList.toggle("hidden",!!user);
  $("authStatus").textContent = user ? "Giriş yapıldı: " + user.email : "Henüz giriş yapılmadı.";
  $("adminPanel").classList.add("hidden");
  $("ownerPanel").classList.add("hidden");
  if (!user) return;

  // Yönetim yetkisi sadece güvenli sunucu API'sinden alınacak.
  // API kurulana kadar hiçbir kullanıcıya yönetici/kurucu yetkisi verilmez.
  try {
    const token = await user.getIdToken();
    const response = await fetch("/api/me",{headers:{Authorization:"Bearer "+token}});
    if (!response.ok) return;
    const data = await response.json();
    if (data.role === "owner") $("ownerPanel").classList.remove("hidden");
    else if (data.role === "admin") $("adminPanel").classList.remove("hidden");
  } catch(e) {
    console.info("Yönetim API'si henüz kurulmadı.");
  }
});
