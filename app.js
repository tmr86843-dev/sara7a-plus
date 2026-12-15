// إعدادات تطبيق الويب العامة من Firebase
const firebaseConfig = {
  apiKey: "AIzaSyAP9N5MGlCb4vvOg2av6dSPCfDWjDCBCRY",
  authDomain: "sara7a-plus.firebaseapp.com",
  projectId: "sara7a-plus",
  storageBucket: "sara7a-plus.firebasestorage.app",
  messagingSenderId: "1053671104926",
  appId: "1:1053671104926:web:2bf67ee7be6c1a7a87f68f"
};
// حساب المدير المعتمد لهذا التطبيق
const ADMIN_UID = "oS434mJk4vN5XyoSKoJCbKmkT6o2";
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();
const $ = id => document.getElementById(id);
let isRegister = true;
let unsubscribeMessages = null;
let unsubscribeAdminMessages = null;
let unsubscribeAdminProfiles = null;
let cachedMessages = [];
let cachedAdminMessages = [];
let currentUser = null;
let ownerFilter = "all";
let adminFilter = "all";
let previousOwnerMessageCount = null;

function toast(message) {
  $("toast").textContent = message;
  $("toast").classList.add("show");
  setTimeout(() => $("toast").classList.remove("show"), 2800);
}
function show(view) {
  ["authView","ownerView","adminView","sendView","replyView"].forEach(id => $(id).classList.toggle("hidden", id !== view));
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
function replyLink(messageId) {
  const url = new URL(location.href);
  url.search = ""; url.hash = "";
  url.searchParams.set("reply", messageId);
  return url.toString();
}
async function copyText(value, success) {
  try { await navigator.clipboard.writeText(value); toast(success); }
  catch { toast("تعذر النسخ من المتصفح"); }
}
function stopInbox() {
  if (unsubscribeMessages) unsubscribeMessages();
  if (unsubscribeAdminMessages) unsubscribeAdminMessages();
  if (unsubscribeAdminProfiles) unsubscribeAdminProfiles();
  unsubscribeMessages = null;
  unsubscribeAdminMessages = null;
  unsubscribeAdminProfiles = null;
}
async function replyToMessage(messageId) {
  const item = cachedMessages.find(x => x.id === messageId);
  if (!item) return;
  const answer = prompt("اكتب ردك على الرسالة (حتى 500 حرف):", item.reply || "");
  if (answer === null) return;
  const reply = answer.trim();
  if (!reply) return toast("اكتب الرد أولاً");
  if (reply.length > 500) return toast("الرد أطول من 500 حرف");
  try {
    await db.collection("messages").doc(messageId).update({
      reply,
      repliedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    toast("تم حفظ الرد. يمكنك الآن نسخ رابطه.");
  } catch (error) { toast("تعذر حفظ الرد. تأكد من نشر قواعد Firestore الجديدة."); }
}
function renderInbox() {
  const term = $("messageSearch").value.trim().toLocaleLowerCase("ar");
  const filtered = cachedMessages.filter(item => item.text.toLocaleLowerCase("ar").includes(term))
    .filter(item => ownerFilter === "all" || (ownerFilter === "new" ? item.status === "new" : !!item.reply));
  $("unreadCount").textContent = cachedMessages.filter(item => item.status === "new").length;
  if (!filtered.length) {
    $("inbox").innerHTML = '<p class="empty">'+(term ? "مفيش رسالة فيها الكلمة دي." : "لسه مفيش رسائل. انسخ رابطك وشاركه.")+'</p>';
    return;
  }
  $("inbox").innerHTML = filtered.map(item =>
    '<article class="message"><p>'+cleanText(item.text)+'</p><div class="message-actions"><small>✦ رسالة مجهولة <span class="message-status '+(item.status === "new" ? "unread" : "")+'">'+(item.status === "new" ? "جديدة" : item.reply ? "تم الرد" : "مقروءة")+'</span></small><div class="action-group">'+(item.status === "new" ? '<button class="mark-read" data-read="'+cleanText(item.id)+'">تمت القراءة</button>' : '')+'<button class="reply-btn" data-reply="'+cleanText(item.id)+'">'+(item.reply ? "تعديل الرد" : "رد على الرسالة")+'</button><button class="copy-reply" data-link="'+cleanText(item.id)+'" '+(item.reply ? "" : "disabled")+'>رابط الرد</button><button class="copy-message" data-copy="'+cleanText(item.id)+'">نسخ</button><button class="delete-btn" data-id="'+cleanText(item.id)+'">حذف</button></div></div>'+(item.reply ? '<div class="saved-reply"><small>ردك:</small><p>'+cleanText(item.reply)+'</p></div>' : '')+'</article>'
  ).join("");
  document.querySelectorAll("[data-read]").forEach(button => button.onclick = async () => {
    try { await db.collection("messages").doc(button.dataset.read).update({status:"read"}); toast("تم تحديد الرسالة كمقروءة"); }
    catch (error) { toast("تعذر تحديث حالة الرسالة. انشر قواعد Firestore المحدّثة."); }
  });
  document.querySelectorAll(".delete-btn").forEach(button => {
    button.onclick = async () => {
      if (!confirm("هل تريد حذف هذه الرسالة نهائياً؟")) return;
      try { await db.collection("messages").doc(button.dataset.id).delete(); toast("تم حذف الرسالة"); }
      catch (error) { toast("تعذر حذف الرسالة."); }
    };
  });
  document.querySelectorAll(".copy-message").forEach(button => {
    button.onclick = () => {
      const item = cachedMessages.find(x => x.id === button.dataset.copy);
      if (item) copyText(item.text, "تم نسخ نص الرسالة");
    };
  });
  document.querySelectorAll(".reply-btn").forEach(button => button.onclick = () => replyToMessage(button.dataset.reply));
  document.querySelectorAll(".copy-reply").forEach(button => {
    button.onclick = () => { if (!button.disabled) copyText(replyLink(button.dataset.link), "تم نسخ رابط الرسالة والرد"); };
  });
}
function renderAdminInbox() {
  $("adminMessageCount").textContent = cachedAdminMessages.length;
  const term = $("adminSearch").value.trim().toLocaleLowerCase("ar");
  const today = new Date(); today.setHours(0,0,0,0);
  $("adminRepliedCount").textContent = cachedAdminMessages.filter(item => !!item.reply).length;
  $("adminTodayCount").textContent = cachedAdminMessages.filter(item => item.createdAt >= today.getTime()).length;
  const filtered = cachedAdminMessages.filter(item => item.text.toLocaleLowerCase("ar").includes(term))
    .filter(item => adminFilter === "all" || (adminFilter === "new" ? !item.reply : !!item.reply));
  if (!filtered.length) {
    $("adminInbox").innerHTML = '<p class="empty">'+(term ? "لا توجد نتائج مطابقة." : "لا توجد رسائل حالياً.")+'</p>';
    return;
  }
  $("adminInbox").innerHTML = filtered.map(item =>
    '<article class="message"><p>'+cleanText(item.text)+'</p><div class="admin-meta"><small>'+(item.createdAt ? new Date(item.createdAt).toLocaleString("ar-EG") : "وقت الإرسال غير متاح")+'</small><small>'+(item.reply ? "تم الرد" : "لم يتم الرد")+'</small></div><div class="message-actions"><small>رسالة مجهولة</small><div class="action-group"><button class="copy-message" data-admin-copy="'+cleanText(item.id)+'">نسخ</button><button class="admin-delete" data-admin-delete="'+cleanText(item.id)+'">حذف الرسالة</button></div></div>'+(item.reply ? '<div class="saved-reply"><small>الرد المنشور:</small><p>'+cleanText(item.reply)+'</p></div>' : '')+'</article>'
  ).join("");
  document.querySelectorAll("[data-admin-copy]").forEach(button => button.onclick = () => {
    const item = cachedAdminMessages.find(x => x.id === button.dataset.adminCopy);
    if (item) copyText(item.text, "تم نسخ الرسالة");
  });
  document.querySelectorAll("[data-admin-delete]").forEach(button => button.onclick = async () => {
    if (!confirm("حذف هذه الرسالة نهائياً؟")) return;
    try { await db.collection("messages").doc(button.dataset.adminDelete).delete(); toast("تم حذف الرسالة"); }
    catch (error) { toast("تعذر الحذف. تحقق من صلاحيات المدير."); }
  });
}
async function openAdminRoom() {
  if (!currentUser) return toast("سجّل الدخول أولاً");
  try {
    if (currentUser.uid !== ADMIN_UID) return toast("ليس لديك صلاحية دخول غرفة الإدارة");
    show("adminView");
    if (unsubscribeAdminMessages) unsubscribeAdminMessages();
    if (unsubscribeAdminProfiles) unsubscribeAdminProfiles();
    unsubscribeAdminProfiles = db.collection("profiles").onSnapshot(snapshot => {
      $("registeredCount").textContent = snapshot.size;
    }, error => toast("تعذر تحميل عدد الحسابات. راجع صلاحيات المدير."));
    unsubscribeAdminMessages = db.collection("messages").onSnapshot(snapshot => {
      cachedAdminMessages = snapshot.docs.map(doc => ({
        id:doc.id,
        text:doc.data().text || "",
        reply:doc.data().reply || "",
        status:doc.data().status || "new",
        createdAt:doc.data().createdAt?.toMillis?.() || 0
      })).sort((a,b) => b.createdAt-a.createdAt);
      renderAdminInbox();
    }, error => toast("تعذر تحميل غرفة الإدارة. راجع القواعد."));
  } catch (error) { toast("تعذر التحقق من صلاحية الإدارة."); }
}
async function openPublicReply(messageId) {
  show("replyView");
  $("publicMessageText").textContent = "جارٍ تحميل الرسالة...";
  $("publicReplyText").textContent = "";
  try {
    const snap = await db.collection("messages").doc(messageId).get();
    if (!snap.exists) {
      $("publicMessageText").textContent = "هذه الرسالة غير موجودة أو تم حذفها.";
      return;
    }
    const data = snap.data();
    if (typeof data.reply !== "string" || !data.reply.trim()) {
      $("publicMessageText").textContent = "لم يتم نشر رد على هذه الرسالة بعد.";
      return;
    }
    $("publicMessageText").textContent = data.text || "";
    $("publicReplyText").textContent = data.reply;
  } catch (error) {
    $("publicMessageText").textContent = "تعذر تحميل الرد. تحقق من قواعد Firestore.";
  }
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
  $("copyBtn").onclick = () => copyText(shareLink(user.uid), "تم نسخ رابطك");
  $("editNameBtn").onclick = async () => {
    const next = prompt("اكتب الاسم الجديد الذي سيظهر للناس:", $("helloName").textContent);
    if (next === null) return;
    const displayName = next.trim().slice(0,30);
    if (!displayName) return toast("الاسم لا يمكن أن يكون فارغاً");
    try {
      await profileRef.update({displayName});
      $("helloName").textContent = displayName;
      toast("تم تحديث اسمك بنجاح");
    } catch (error) { toast("تعذر تعديل الاسم. راجع قواعد Firestore."); }
  };
  $("adminEntry").classList.toggle("hidden", user.uid !== ADMIN_UID);
  show("ownerView");
  unsubscribeMessages = db.collection("messages").where("ownerUid","==",user.uid).onSnapshot(snapshot => {
    $("msgCount").textContent = snapshot.size;
    if (previousOwnerMessageCount !== null && snapshot.size > previousOwnerMessageCount) toast("وصلتك رسالة جديدة");
    previousOwnerMessageCount = snapshot.size;
    cachedMessages = snapshot.docs.map(doc => ({
      id:doc.id,
      text:doc.data().text || "",
      reply:doc.data().reply || "",
      status:doc.data().status || "new",
      createdAt:doc.data().createdAt?.toMillis?.() || 0
    })).sort((a,b) => b.createdAt-a.createdAt);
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
      } catch (error) { toast("تعذر الإرسال. تأكد من إعدادات قاعدة البيانات."); }
      finally { $("sendBtn").disabled = false; }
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
document.querySelectorAll("[data-owner-filter]").forEach(button => button.onclick = () => {
  ownerFilter = button.dataset.ownerFilter;
  document.querySelectorAll("[data-owner-filter]").forEach(x => x.classList.toggle("active", x === button));
  renderInbox();
});
document.querySelectorAll("[data-admin-filter]").forEach(button => button.onclick = () => {
  adminFilter = button.dataset.adminFilter;
  document.querySelectorAll("[data-admin-filter]").forEach(x => x.classList.toggle("active", x === button));
  renderAdminInbox();
});
const themeBtn = $("themeBtn");
function applyTheme(theme) { document.body.classList.toggle("light-theme", theme === "light"); themeBtn.textContent = theme === "light" ? "الوضع الداكن" : "الوضع الفاتح"; }
applyTheme(localStorage.getItem("sara7a-theme") || "dark");
themeBtn.onclick = () => { const next = document.body.classList.contains("light-theme") ? "dark" : "light"; localStorage.setItem("sara7a-theme", next); applyTheme(next); };
$("adminSearch").oninput = renderAdminInbox;
$("adminRoomBtn").onclick = openAdminRoom;
$("backOwnerBtn").onclick = () => show("ownerView");
$("logoutBtn").onclick = () => auth.signOut();
auth.onAuthStateChanged(async user => {
  currentUser = user;
  $("logoutBtn").classList.toggle("hidden", !user);
  const params = new URLSearchParams(location.search);
  const publicReplyId = params.get("reply");
  const recipient = params.get("to");
  if (publicReplyId) { stopInbox(); await openPublicReply(publicReplyId); return; }
  if (recipient) { await openRecipient(recipient); return; }
  if (user) {
    try { await loadOwner(user); }
    catch (error) { show("authView"); toast("تعذر فتح الحساب. تأكد من قواعد Firestore."); }
  } else show("authView");
});