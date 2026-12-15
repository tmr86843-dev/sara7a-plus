// إعدادات تطبيق الويب العامة من Firebase
const firebaseConfig = {
  apiKey: "AIzaSyAP9N5MGlCb4vvOg2av6dSPCfDWjDCBCRY",
  authDomain: "sara7a-plus.firebaseapp.com",
  projectId: "sara7a-plus",
  storageBucket: "sara7a-plus.firebasestorage.app",
  messagingSenderId: "1053671104926",
  appId: "1:1053671104926:web:2bf67ee7be6c1a7a87f68f"
};
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();
const $ = id => document.getElementById(id);
let isRegister = true;
let unsubscribeMessages = null;
let cachedMessages = [];

function toast(message) {
  $("toast").textContent = message;
  $("toast").classList.add("show");
  setTimeout(() => $("toast").classList.remove("show"), 2800);
}
function show(view) {
  ["authView","ownerView","sendView"].forEach(id => $(id).classList.toggle("hidden", id !== view));
}
function cleanText(value) {
  return String(value).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
}
function shareLink(uid) {
  const url = new URL(location.href);
  url.search = ""; url.hash = "";
  url.searchParams.set("to", uid);
  return url.toString();
}
function stopInbox() {
  if (unsubscribeMessages) unsubscribeMessages();
  unsubscribeMessages = null;
}
function renderInbox() {
  const term = $("messageSearch").value.trim().toLocaleLowerCase("ar");
  const filtered = cachedMessages.filter(item => item.text.toLocaleLowerCase("ar").includes(term));
  if (!filtered.length) {
    $("inbox").innerHTML = '<p class="empty">'+(term ? "مفيش رسالة فيها الكلمة دي." : "لسه مفيش رسائل. انسخ رابطك وشاركه.")+'</p>';
    return;
  }
  $("inbox").innerHTML = filtered.map(item =>
    '<article class="message"><p>'+cleanText(item.text)+'</p><div class="message-actions"><small>✦ رسالة مجهولة</small><div class="action-group"><button class="copy-message" data-copy="'+item.id+'">نسخ</button><button class="delete-btn" data-id="'+item.id+'">حذف</button></div></div></article>'
  ).join("");
  document.querySelectorAll(".delete-btn").forEach(button => {
    button.onclick = async () => {
      if (!confirm("هل تريد حذف هذه الرسالة نهائياً؟")) return;
      try { await db.collection("messages").doc(button.dataset.id).delete(); toast("تم حذف الرسالة"); }
      catch (error) { toast("تعذر حذف الرسالة. راجع قواعد Firestore."); }
    };
  });
  document.querySelectorAll(".copy-message").forEach(button => {
    button.onclick = async () => {
      const item = cachedMessages.find(x => x.id === button.dataset.copy);
      if (!item) return;
      try { await navigator.clipboard.writeText(item.text); toast("تم نسخ نص الرسالة"); }
      catch { toast("تعذر النسخ من المتصفح"); }
    };
  });
}
async function loadOwner(user) {
  stopInbox();
  const profileRef = db.collection("profiles").doc(user.uid);
  let profile = await profileRef.get();
  if (!profile.exists) {
    const proposedName = prompt("اكتب الاسم الظاهر في صفحتك:");
    const displayName = (proposedName || "عضو صراحة").trim().slice(0,30) || "عضو صراحة";
    await profileRef.set({displayName, createdAt: firebase.firestore.FieldValue.serverTimestamp()});
    profile = await profileRef.get();
  }
  const name = profile.data().displayName || "عضو صراحة";
  $("helloName").textContent = name;
  $("shareUrl").textContent = shareLink(user.uid);
  $("copyBtn").onclick = async () => {
    try { await navigator.clipboard.writeText(shareLink(user.uid)); toast("تم نسخ رابطك"); }
    catch { toast("انسخ الرابط الظاهر في صفحتك"); }
  };
  $("editNameBtn").onclick = async () => {
    const next = prompt("اكتب الاسم الجديد الذي سيظهر للناس:", $("helloName").textContent);
    if (next === null) return;
    const displayName = next.trim().slice(0,30);
    if (!displayName) return toast("الاسم لا يمكن أن يكون فارغاً");
    try {
      await profileRef.update({displayName});
      $("helloName").textContent = displayName;
      toast("تم تحديث اسم صفحتك");
    } catch (error) { toast("تعذر تعديل الاسم. راجع قواعد Firestore."); }
  };
  show("ownerView");
  unsubscribeMessages = db.collection("messages").where("ownerUid","==",user.uid).onSnapshot(snapshot => {
    $("msgCount").textContent = snapshot.size;
    cachedMessages = snapshot.docs.map(doc => ({id:doc.id,text:doc.data().text || "",createdAt:doc.data().createdAt?.toMillis?.() || 0}))
      .sort((a,b) => b.createdAt-a.createdAt);
    renderInbox();
  }, error => toast("تعذر تحميل الرسائل. راجع قواعد Firestore."));
}
async function openRecipient(uid) {
  try {
    const snap = await db.collection("profiles").doc(uid).get();
    if (!snap.exists) { show("sendView"); $("recipientName").textContent = "حساب غير موجود"; $("sendBtn").disabled = true; return; }
    $("recipientName").textContent = snap.data().displayName || "عضو صراحة";
    $("sendBtn").disabled = false;
    $("sendBtn").onclick = async () => {
      const text = $("messageText").value.trim();
      if (!text) return toast("اكتب الرسالة أولاً");
      if (text.length > 300) return toast("الرسالة أطول من المسموح");
      $("sendBtn").disabled = true;
      try {
        await db.collection("messages").add({
          ownerUid: uid, text, status: "new",
          createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        $("messageText").value = ""; $("count").textContent = "0";
        toast("وصلت رسالتك بنجاح");
      } catch (error) {
        toast("تعذر الإرسال. تأكد من إعدادات قاعدة البيانات.");
      } finally { $("sendBtn").disabled = false; }
    };
    show("sendView");
  } catch (error) { toast("تعذر فتح الصفحة. تأكد من إعدادات Firestore."); }
}
$("toggleAuth").onclick = () => {
  isRegister = !isRegister;
  $("registerFields").classList.toggle("hidden", !isRegister);
  $("authBtn").textContent = isRegister ? "إنشاء حساب" : "تسجيل الدخول";
  $("toggleAuth").textContent = isRegister ? "لديك حساب؟ تسجيل الدخول" : "ليس لديك حساب؟ إنشاء حساب";
};
$("authBtn").onclick = async () => {
  const email = $("email").value.trim();
  const password = $("password").value;
  const displayName = $("displayName").value.trim();
  if (!email || password.length < 8) return toast("اكتب البريد وكلمة مرور من 8 أحرف على الأقل");
  if (isRegister && !displayName) return toast("اكتب الاسم الظاهر");
  $("authBtn").disabled = true;
  try {
    if (isRegister) {
      const credential = await auth.createUserWithEmailAndPassword(email,password);
      await db.collection("profiles").doc(credential.user.uid).set({
        displayName: displayName.slice(0,30),
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
    } else await auth.signInWithEmailAndPassword(email,password);
  } catch (error) { toast(error.message); }
  finally { $("authBtn").disabled = false; }
};
$("messageText").oninput = () => $("count").textContent = $("messageText").value.length;
$("messageSearch").oninput = renderInbox;
$("logoutBtn").onclick = () => auth.signOut();
auth.onAuthStateChanged(async user => {
  $("logoutBtn").classList.toggle("hidden", !user);
  const recipient = new URLSearchParams(location.search).get("to");
  if (recipient) { await openRecipient(recipient); return; }
  if (user) {
    try { await loadOwner(user); }
    catch (error) { show("authView"); toast("تعذر فتح الحساب. تأكد من قواعد Firestore."); }
  } else show("authView");
});