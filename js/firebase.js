import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyBMzA0L16HtN4rBCVaNvXavQd_utK5xQ9M",
  authDomain: "kilicla-kuvvet.firebaseapp.com",
  projectId: "kilicla-kuvvet",
  storageBucket: "kilicla-kuvvet.firebasestorage.app",
  messagingSenderId: "374252403575",
  appId: "1:374252403575:web:df1dfe73020326e7d8ff72",
  measurementId: "G-MGGFKHC3Z2"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
