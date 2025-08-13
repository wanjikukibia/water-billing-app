import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyBEGSNdJhGbVvP6C3WQ7BODKXXs8kNMVtY",
  authDomain: "water-billing-e99c9.firebaseapp.com",
  projectId: "water-billing-e99c9",
  storageBucket: "water-billing-e99c9.appspot.com",
  messagingSenderId: "283744062125",
  appId: "1:283744062125:web:bade979f60ff8c708d9424",
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
