
const view=document.getElementById('view'),nav=document.getElementById('bottomNav'),picker=document.getElementById('filePicker');

const SUPABASE_URL = 'https://dpnodnnlxbjjxqmgjwuq.supabase.co';
const SUPABASE_KEY = 'sb_publishable_xn8oQxMTBv-KaYA61MlNYg_DfivBfrw';

const sb = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storage: window.localStorage
    }
  }
);

let currentSession = null;
const GUEST_MESSAGE_LIMIT = 5;
let guestMessages = Number(localStorage.getItem('kelma_guest_messages') || 0);
let page='welcome',messages=[],projects=[
  {name:'تطبيق الحجز',type:'كود',desc:'ملفات وأكواد ومحادثات',ico:'</>'},
  {name:'متجر الملابس',type:'كتابة',desc:'وصف منتجات وإعلانات',ico:'✎'},
  {name:'دورة اللغة',type:'ترجمة',desc:'دروس مترجمة وتسجيلات',ico:'文A'},
  {name:'فيديوهات القناة',type:'فيديو',desc:'ملخصات ونصوص الفيديو',ico:'▣'}
],history=[];

const tools=[
  ['كتابة','مقالات ومنشورات','✎','writing'],
  ['ترجمة','نص وصوت وصورة','文A','translate'],
  ['صور','حلّل أو صف','▧','image'],
  ['فيديو','لخّص وافهم','▣','video'],
  ['تسجيل صوتي','إلى نص وملخص','♩','voice'],
  ['كود','اكتب وشغّل','</>','code']
];

function shell(title,sub=''){
  return `<div class="page"><h1>${title}</h1>${sub?`<p>${sub}</p>`:''}`;
}

function projectCard(p){
  return `<div class="project" onclick="openProject('${p.name.replace(/'/g,"\\'")}')">
    <span class="ico">${p.ico}</span>
    <div class="desc"><b>${p.name}</b><small>${p.desc}</small></div>
    <span class="tag">${p.type}</span>
  </div>`;
}

/* التنقل: الإعدادات متاحة للزائر */
function go(p){
  const publicPages=['welcome','login','register','developer','settings','home','chat'];

  if(!currentSession && !publicPages.includes(p)){
    page='welcome';
    render();
    return;
  }

  page=p;
  render();
}

async function loginWithEmail(){
  const email=document.getElementById('authEmail')?.value.trim();
  const password=document.getElementById('authPassword')?.value;

  if(!email || !password){
    alert('أدخل البريد الإلكتروني وكلمة المرور');
    return;
  }

  const {data,error}=await sb.auth.signInWithPassword({email,password});

  if(error){
    alert('تعذر تسجيل الدخول: '+error.message);
    return;
  }

  currentSession=data?.session || null;
  go('home');
}

async function registerWithEmail(){
  const email=document.getElementById('authEmail')?.value.trim();
  const password=document.getElementById('authPassword')?.value;

  if(!email || !password){
    alert('أدخل البريد الإلكتروني وكلمة المرور');
    return;
  }

  if(password.length<6){
    alert('كلمة المرور يجب أن تكون 6 أحرف على الأقل');
    return;
  }

  const {data,error}=await sb.auth.signUp({email,password});

  if(error){
    alert('تعذر إنشاء الحساب: '+error.message);
    return;
  }

  if(data.session){
    currentSession=data.session;
    go('home');
  }else{
    alert('تم إنشاء الحساب. تحقق من بريدك الإلكتروني لتأكيده ثم سجّل الدخول.');
    go('login');
  }
}

async function loginWithGoogle(){
  const {error}=await sb.auth.signInWithOAuth({
    provider:'google',
    options:{
      redirectTo:window.location.origin
    }
  });

  if(error){
    alert('تعذر تسجيل الدخول عبر Google: '+error.message);
  }
}

async function logoutUser(){
  const {error}=await sb.auth.signOut();

  if(error){
    alert('تعذر تسجيل الخروج: '+error.message);
    return;
  }

  currentSession=null;
  go('welcome');
}

document.getElementById('backBtn').onclick=()=>go('home');

function render(){
  nav.classList.toggle('hide',['welcome','login','register'].includes(page));
  nav.querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.page===page));
  document.getElementById('backBtn').hidden=['welcome','home','login'].includes(page);

  let html='';

  if(page==='welcome') html=`
    <section class="hero page">
      <div class="logo">ك<span>✦</span></div>
      <h1>Kelma <em class="lime">Ai</em></h1>
      <h2>كلمتك تصنع كل شيء</h2>
      <p class="tagline">اكتب، ترجم، حلّل الصور والفيديو، وابنِ مشاريعك البرمجية في مكان واحد</p>
      <div class="chips">${['كتابة','ترجمة','صور','فيديو','صوت','كود','ملفات','مشاريع'].map(x=>`<span class="chip">${x}</span>`).join('')}</div>
      <button class="btn" onclick="go('register')">ابدأ مجاناً</button>
      <button class="btn secondary" style="margin-top:12px" onclick="go('login')">لدي حساب</button>
    </section>`;

  if(page==='login') html=`
    ${shell('مرحباً بعودتك')}
    <div class="panel">
      <button class="btn secondary" onclick="loginWithGoogle()">المتابعة مع Google</button>
      <p class="center" style="margin:18px">أو بالبريد</p>
      <label>البريد الإلكتروني</label>
      <input class="field" id="authEmail" type="email" placeholder="name@email.com">
      <label>كلمة المرور</label>
      <input class="field" id="authPassword" type="password" placeholder="كلمة المرور">
      <button class="btn" onclick="loginWithEmail()">تسجيل الدخول</button>
      <p class="center" style="margin-top:15px">
        ليس لديك حساب؟
        <a class="lime" onclick="go('register')">أنشئ حساباً</a>
      </p>
    </div></div>`;

  if(page==='register') html=`
    ${shell('إنشاء حساب جديد')}
    <div class="panel">
      <label>البريد الإلكتروني</label>
      <input class="field" id="authEmail" type="email" placeholder="name@email.com">
      <label>كلمة المرور</label>
      <input class="field" id="authPassword" type="password" placeholder="6 أحرف على الأقل">
      <button class="btn" onclick="registerWithEmail()">إنشاء الحساب</button>
      <p class="center" style="margin-top:15px">
        لديك حساب؟
        <a class="lime" onclick="go('login')">تسجيل الدخول</a>
      </p>
    </div></div>`;

  if(page==='home') html=`
    <div class="page">
      <div class="row">
        <div>
          <h2>أهلاً، ماذا نصنع اليوم؟</h2>
          <p>Kelma Ai جاهز لمساعدتك</p>
        </div>
        <span class="logo small">ك</span>
      </div>

      <div class="panel center">
        <h2>ابدأ محادثة جديدة</h2>
        <p>تحدث مع Kelma Ai واحصل على المساعدة</p>
        <button class="btn" onclick="go('chat')">＋ محادثة جديدة</button>
      </div>

      <div class="section-head"><h2>أدواتك</h2></div>
      <div class="tool-grid">${tools.map(t=>`
        <button class="tool" onclick="openTool('${t[3]}')">
          <span class="ico">${t[2]}</span>
          <span><b>${t[0]}</b><small>${t[1]}</small></span>
        </button>`).join('')}
      </div>

      <div class="section-head">
        <h2>مشاريعك</h2>
        <button class="btn ghost small" onclick="go('projects')">عرض الكل</button>
      </div>
      ${projects.slice(0,3).map(projectCard).join('')}
    </div>`;

  if(page==='chat') html=`
    <div class="page">
      <h2>محادثة جديدة</h2>
      <div id="chat">
        ${messages.map(m=>`<div class="bubble ${m.role}">${escapeHtml(m.text)}</div>`).join('')}
      </div>
      <div class="chatbox">
        <input id="prompt" placeholder="اكتب رسالتك هنا...">
        <button class="btn small" onclick="sendPrompt()">➤</button>
        <button class="btn ghost small" onclick="pickFiles()">＋</button>
      </div>
    </div>`;

  if(page==='projects') html=`
    ${shell('مشاريعي','كل مشروع يحفظ ملفاته ومحادثاته وأكوادَه في مكان واحد')}
    <button class="btn small" onclick="newProject()">＋ مشروع جديد</button>
    ${projects.map(projectCard).join('')}
    </div>`;

  if(page==='account') html=`
    ${shell('حسابي')}
    <div class="center panel">
      <div class="logo" style="width:90px;height:90px;border-radius:50%;font-size:50px;margin:auto">أ</div>
      <h2>اسمك</h2>
      <span class="chip lime">خطة مجانية تجريبية</span>
    </div>
    <div class="panel">
      <div class="row"><b>استخدام هذا الشهر</b><small>يتجدد [التاريخ]</small></div>
      <div class="progress"><span></span></div>
      <p>مشاريع، ملفات، ورسائل الصور والصوت</p>
    </div>
    <div class="panel">
      <h2>ادعُ صديقاً واحصل على أسبوع هدية</h2>
      <p class="lime">KELMA-XXXX</p>
      <button class="btn small" onclick="copyText('KELMA-XXXX')">نسخ الرمز</button>
    </div>
    <button class="btn" onclick="go('settings')">الإعدادات</button>
    <button class="btn secondary" style="margin-top:10px" onclick="go('share')">شارك نتيجتك</button>
    </div>`;

  if(page==='settings'){
    const accountEmail=currentSession?.user?.email || 'زائر بدون تسجيل دخول';
    const accountName=currentSession?.user?.user_metadata?.full_name || 'مرحباً بك في Kelma Ai';

    html=`
      ${shell('الإعدادات')}
      <div class="panel">
        <h2>${escapeHtml(accountName)}</h2>
        <p>${escapeHtml(accountEmail)}</p>
        ${[['الحساب والاشتراك','›'],['اللغة واللهجة','العربية'],['المظهر','داكن'],['الإشعارات','›'],['الذاكرة','مفعّلة']].map(x=>`
          <div class="setting-row"><b>${x[0]}</b><span class="muted">${x[1]}</span></div>
        `).join('')}
      </div>
      <div class="panel">
        ${[['الخصوصية والأمان','›'],['المساعدة والدعم','›']].map(x=>`
          <div class="setting-row"><b>${x[0]}</b><span class="muted">${x[1]}</span></div>
        `).join('')}
        <div class="setting-row" onclick="go('developer')" style="cursor:pointer">
          <b>حول التطبيق</b><span class="muted">Kelma Ai 1.0 ›</span>
        </div>
      </div>
      ${currentSession ? '<button class="btn secondary" onclick="logoutUser()">تسجيل الخروج</button>' : ''}
      </div>`;
  }

  if(page==='developer') html=`
    ${shell('عن المطور','هوية Kelma Ai ومعلومات المطور')}
    <div class="panel" style="padding:8px;overflow:hidden">
      <img src="https://raw.githubusercontent.com/ahmadalnwaesh1996/Kelma-Ai/main/developer.png" alt="المطور" style="width:100%;height:auto;display:block;border-radius:18px">
    </div>
    <div class="panel center">
      <h2>أحمد النوايسة</h2>
      <p class="lime">المؤسس والمطور</p>
      <p>Kelma Ai — كلمتك تصنع كل شيء</p>
      <p class="muted">الإصدار 1.0</p>
      <p>تم التطوير بواسطة أحمد النوايسة</p>
      <p class="muted">© 2026 Kelma Ai. جميع الحقوق محفوظة.</p>
    </div></div>`;

  if(page==='history') html=`
    ${shell('السجل','محادثاتك وأعمالك الأخيرة')}
    ${history.length?history.map(x=>`<div class="panel"><b>${escapeHtml(x)}</b></div>`).join(''):'<div class="empty">لا توجد محادثات بعد</div>'}
    </div>`;

  if(page==='tool') html=toolPage();

  if(page==='project') html=`
    ${shell(currentProject||'المشروع')}
    <div class="panel">
      <p>ملفات المشروع ومحادثاته في مكان واحد.</p>
      <button class="btn" onclick="openTool('code')">فتح محرر الكود</button>
      <button class="btn secondary" style="margin-top:10px" onclick="pickFiles()">إضافة ملفات</button>
    </div></div>`;

  if(page==='share') html=`
    ${shell('شارك نتيجتك','بطاقة جاهزة للنشر')}
    <div class="share-card">
      <b>✦ ترجمة بـ Kelma</b>
      <strong>كل رحلة تبدأ بكلمة<br><small>Every journey begins with a word.</small></strong>
      <b>صُنع بـ Kelma Ai</b>
    </div>
    <div class="btnrow" style="margin-top:15px">
      <button class="btn" onclick="shareResult()">مشاركة</button>
      <button class="btn secondary" onclick="copyText('كل رحلة تبدأ بكلمة — صُنع بـ Kelma Ai')">نسخ النص</button>
    </div></div>`;

  if(page==='study') html=`
    ${shell('وضع الدراسة','اختبارات من ملفاتك الخاصة')}
    <div class="panel"><b>0 أيام متتالية</b><p>لا تكسر السلسلة</p></div>
    <div class="panel">
      <small class="muted">سؤال 1 من 10</small>
      <h2>ما وظيفة الميتوكوندريا في الخلية؟</h2>
      ${['تصنيع البروتينات','إنتاج الطاقة للخلية','تخزين المعلومات الوراثية'].map((x,i)=>`
        <button class="btn secondary" style="margin:7px 0" onclick="studyAnswer(${i})">${x}</button>
      `).join('')}
      <div id="studyResult"></div>
    </div></div>`;

  view.innerHTML=html;
}

let currentTool='writing',currentProject='';

function openTool(t){
  currentTool=t;
  go('tool');
}

function toolPage(){
  const labels={
    writing:'كتابة',
    translate:'ترجمة',
    image:'تحليل الصور',
    video:'تلخيص الفيديو',
    voice:'تسجيل صوتي',
    code:'وضع الكود'
  };

  let extra=currentTool==='code'?`
    <label>لغة البرمجة</label>
    <select class="field" id="lang">
      <option>Python</option>
      <option>JavaScript</option>
      <option>HTML</option>
    </select>
    <textarea class="field code" id="toolInput" dir="ltr" placeholder="اكتب الكود هنا...">def hello():
    print("Hello, Kelma!")

hello()</textarea>
    <div class="btnrow">
      <button class="btn small" onclick="runCode()">شغّل</button>
      <button class="btn ghost small" onclick="copyText(document.getElementById('toolInput').value)">نسخ</button>
    </div>
    <pre class="bubble" id="output">Output يظهر هنا</pre>`:

  currentTool==='voice'?`
    <p>استخدم الميكروفون لتسجيل ملاحظة صوتية. يتطلب ذلك إذن المتصفح.</p>
    <button class="btn" onclick="recordVoice()">بدء التسجيل</button>
    <p id="voiceStatus"></p>`:

  currentTool==='image'||currentTool==='video'?`
    <button class="btn secondary" onclick="pickFiles()">اختيار ${currentTool==='image'?'صورة':'فيديو'} أو ملف</button>
    <p id="fileStatus" class="muted"></p>
    <textarea class="field" id="toolInput" placeholder="اكتب ما تريد معرفته عن الملف..."></textarea>
    <button class="btn" onclick="localDemo()">متابعة</button>`:

  `<textarea class="field" id="toolInput" placeholder="${currentTool==='translate'?'اكتب النص وحدد اللغة المطلوبة...':'اكتب طلبك هنا...'}"></textarea>
    <label>ملاحظات إضافية (اختياري)</label>
    <input class="field" id="extra" placeholder="${currentTool==='translate'?'إلى أي لغة تريد الترجمة؟':'النبرة أو الأسلوب المطلوب'}">
    <button class="btn" onclick="localDemo()">إنشاء</button>`;

  return `${shell(labels[currentTool]||'الأداة')}
    <div class="panel">
      ${extra}
      <div id="toolResult"></div>
      <p class="muted" style="margin-top:15px;font-size:12px">هذه نسخة واجهات أولية. للحصول على إجابات ذكاء اصطناعي فعلية يجب ربط خادم آمن بمزوّد AI.</p>
    </div></div>`;
}

async function sendPrompt(){
  const el=document.getElementById('prompt');
  const v=el?.value.trim();

  if(!v)return;

  messages.push({role:'user',text:v});
  history.unshift(v);
  messages.push({role:'assistant',text:'جاري التفكير...'});
  render();

  try{
    const response=await fetch('https://kelma-ai.onrender.com/api/chat',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({message:v})
    });

    const data=await response.json();

    if(!response.ok) throw new Error(data.error||'حدث خطأ');

    messages[messages.length-1].text=data.answer;
  }catch(error){
    messages[messages.length-1].text='تعذر الاتصال: '+error.message;
  }

  render();
}

function localDemo(){
  let t=document.getElementById('toolInput')?.value||'';
  let out=document.getElementById('toolResult');

  if(out){
    out.innerHTML=`<div class="bubble">تم استلام طلبك بنجاح. هذه معاينة للواجهة وليست معالجة ذكاء اصطناعي فعلية بعد.</div>`;
  }

  history.unshift(t.slice(0,80)||'استخدام '+currentTool);
}

function runCode(){
  let code=document.getElementById('toolInput').value;
  document.getElementById('output').textContent='تم تجهيز الكود للتشغيل. تشغيل Python/لغات أخرى يحتاج بيئة تنفيذ آمنة على الخادم.';
  history.unshift('تشغيل كود');
}

function newProject(){
  let n=prompt('ما اسم المشروع الجديد؟');

  if(n){
    projects.push({name:n,type:'عام',desc:'مشروع جديد',ico:'✦'});
    render();
  }
}

function openProject(n){
  currentProject=n;
  go('project');
}

function pickFiles(){
  picker.click();
}

picker.addEventListener('change',()=>{
  let names=[...picker.files].map(f=>f.name);
  let s=document.getElementById('fileStatus');

  if(s){
    s.textContent=names.length?'تم اختيار: '+names.join('، '):'لم يتم اختيار ملفات';
  }else{
    alert(names.length?'تم اختيار '+names.length+' ملف':'لم يتم اختيار ملفات');
  }
});

function copyText(t){
  navigator.clipboard?.writeText(t)
    .then(()=>alert('تم النسخ'))
    .catch(()=>alert(t));
}

function shareResult(){
  if(navigator.share){
    navigator.share({title:'Kelma Ai',text:'كل رحلة تبدأ بكلمة — صُنع بـ Kelma Ai'});
  }else{
    copyText('كل رحلة تبدأ بكلمة — صُنع بـ Kelma Ai');
  }
}

function studyAnswer(i){
  document.getElementById('studyResult').innerHTML=`
    <p class="${i===1?'lime':''}">
      ${i===1?'إجابة صحيحة!':'ليست الإجابة الصحيحة. الإجابة: إنتاج الطاقة للخلية.'}
    </p>`;
}

function recordVoice(){
  let status=document.getElementById('voiceStatus');

  if(!('webkitSpeechRecognition'in window||'SpeechRecognition'in window)){
    status.textContent='التعرف على الكلام غير مدعوم في هذا المتصفح.';
    return;
  }

  let R=window.SpeechRecognition||window.webkitSpeechRecognition;
  let r=new R();

  r.lang='ar';
  r.onresult=e=>status.textContent=e.results[0][0].transcript;
  r.onerror=()=>status.textContent='تعذر التسجيل. تحقق من إذن الميكروفون.';
  r.start();
  status.textContent='أستمع الآن...';
}

function escapeHtml(s){
  return String(s).replace(/[&<>"']/g,c=>({
    '&':'&amp;',
    '<':'&lt;',
    '>':'&gt;',
    '"':'&quot;',
    "'":'&#39;'
  }[c]));
}

/* تهيئة تسجيل الدخول: نسخة واحدة فقط */
async function initAuth(){
  try{
    const {data,error}=await sb.auth.getSession();

    if(error) console.error(error);

    currentSession=data?.session||null;

    if(currentSession && ['welcome','login','register'].includes(page)){
      page='home';
    }

    render();

    sb.auth.onAuthStateChange((event,session)=>{
      currentSession=session||null;

      if(session && ['welcome','login','register'].includes(page)){
        go('home');
      }

      if(event==='SIGNED_OUT'){
        go('welcome');
      }

      if(page==='settings'){
        render();
      }
    });

  }catch(error){
    console.error('Auth initialization error:',error);
    render();
  }
}

initAuth();
