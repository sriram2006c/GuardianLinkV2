import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyBfTXs8930eedsTqNZXKysClCU6CwH9glQ",
  authDomain: "guardianlinkv2.firebaseapp.com",
  projectId: "guardianlinkv2",
  storageBucket: "guardianlinkv2.firebasestorage.app",
  messagingSenderId: "690568099144",
  appId: "1:690568099144:web:a4bcc1a82efa10ef4f2f7d",
  measurementId: "G-85B6GKT2TN"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Export the Auth service so you can use it in OtpLogin.tsx
export const auth = getAuth(app);
