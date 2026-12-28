'use strict';
(() => {
  const ID = 'kelma-smart-tutor';
  const NAV_ID = 'kelma-smart-tutor-nav';
  const css = `#${ID}[hidden]{display:none!important}#${ID}{position:fixed;inset:0;z-index:10060;background:rgba(3,8,15,.78);display:grid;place-items:center;padding:14px}#${ID} .kt-panel{width:min(100%,760px);max-height:92dvh;overflow:auto;background:var(--panel,#121a28);color:var(--text,#f4f6fc);border:1px solid var(--line,rgba(166,185,215,.12));border-radius:20px;padding:20px;box-shadow:0 24px 80px #0008}#${ID} .kt-head{display:flex;justify-content:space-between;align-items:center;gap:12px}#${ID} .kt-close{width:40px;height:40px;border-radius:12px;background:var(--panel2,#182235);color:inherit;font-size:22px}#${ID} p{color:var(--muted,#9aa6b5);line-height:1.8}#${ID} label{display:block;margin:13px 0 6px;font-weight:700}#${ID} textarea,#${ID} select{width:100%;background:#0d1421;color:#f4f6fc;border:1px solid var(--line,rgba(166,185,215,.2));border-radius:12px;padding:12px;font:inherit}#${ID} textarea{min-height:85px;resize:vertical}#${ID} .kt-actions{display:flex;gap:9px;flex-wrap:wrap;margin:12px 0}#${ID} button{cursor:pointer}#${ID} .kt-action{border-radius:12px;padding:11px 16px;background:var(--lime,#c4f52b);color:#10130a;font-weight:800}#${ID} .kt-action.secondary{background:var(--panel2,#1a2637);color:var(--text,#f4f6fc)}#${ID} button:disabled{opacity:.5;cursor:wait}#${ID} .kt-result{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.9;border:1px solid var(--line,rgba(166,185,215,.15));border-radius:14px;padding:14px;margin-top:14px}#${ID} .kt-status{font-size:13px;min-height:22px;color:var(--muted,#9aa6b5)}#${ID} .kt-error{color:#ffaaa3}#${ID} .kt-note{font-size:12px}#${ID} .kt-stop{background:transparent;color:#ffaaa3;padding:8px}`;
  function install() {
    if (!document.getElementById('kelma-smart-tutor-style')) { const style=document.createElement('style'); style.id='kelma-smart-tutor-style'; style.textContent=css; document.head.appendChild(style); }
    const nav=document.querySelector('#kelmaSidebar .sidebar-primary-nav');
    if (nav && !document.getElementById(NAV_ID)) { const b=document.createElement('button'); b.id=NAV_ID; b.type='button'; b.className='sidebar-nav-button'; b.innerHTML='<span class="sidebar-nav-icon" aria-hidden="true">✧</span><span>المعلم الذكي</span>'; b.addEventListener('click',open); nav.appendChild(b); }
  }
  function open() {
    let root=document.getElementById(ID);
    if (!root) {
      root=document.createElement('div'); root.id=ID; root.hidden=true;
      root.innerHTML='<section class="kt-panel" role="dialog" aria-modal="true" aria-labelledby="kt-title"><div class="kt-head"><div><small>KELMA AI · LEARNING STUDIO</small><h2 id="kt-title">المعلم الذكي</h2></div><button class="kt-close" type="button" aria-label="إغلاق">×</button></div><p>تعلم خطوة بخطوة، اختبر فهمك، واحصل على تصحيح يوضح لك طريقة التفكير.</p><label for="kt-topic">ما الموضوع الذي تريد تعلمه؟</label><textarea id="kt-topic" maxlength="2000" placeholder="مثال: أساسيات البرمجة بلغة JavaScript..."></textarea><label for="kt-level">مستواك الحالي</label><select id="kt-level"><option>مبتدئ</option><option>متوسط</option><option>متقدم</option></select><div class="kt-actions"><button class="kt-action" data-action="lesson">ابدأ الشرح</button><button class="kt-action secondary" data-action="quiz">اختبر فهمي</button></div><label for="kt-answer">إجابتك أو سؤالك الإضافي</label><textarea id="kt-answer" maxlength="3000" placeholder="اكتب إجابتك هنا ليصححها المعلم..."></textarea><div class="kt-actions"><button class="kt-action secondary" data-action="check">صحّح إجابتي واشرح لي</button><button class="kt-stop" type="button" hidden>إيقاف</button></div><div class="kt-status" role="status" aria-live="polite"></div><div class="kt-result" hidden></div><p class="kt-note">جلسة مؤقتة: لا تُحفظ موضوعات الدروس أو إجاباتك في سجل تعليمي مستقل.</p></section>';
      root.addEventListener('click',e=>{if(e.target===root||e.target.closest('.kt-close'))close();});
      root.querySelectorAll('[data-action]').forEach(b=>b.addEventListener('click',()=>run(b.dataset.action)));
      root.querySelector('.kt-stop').addEventListener('click',()=>controller?.abort());
      document.body.appendChild(root);
    }
    root.hidden=false; document.body.style.overflow='hidden'; root.querySelector('#kt-topic').focus();
  }
  let controller=null;
  function close(){const root=document.getElementById(ID);if(root)root.hidden=true;document.body.style.overflow='';if(controller)controller.abort();}
  async function run(action){
    const root=document.getElementById(ID), topic=root.querySelector('#kt-topic').value.trim(), level=root.querySelector('#kt-level').value, answer=root.querySelector('#kt-answer').value.trim();
    const status=root.querySelector('.kt-status'), result=root.querySelector('.kt-result'), buttons=[...root.querySelectorAll('[data-action]')], stop=root.querySelector('.kt-stop');
    if(!topic){status.textContent='اكتب الموضوع الذي تريد تعلمه أولاً.';return;} if(action==='check'&&!answer){status.textContent='اكتب إجابتك أولاً ليتمكن المعلم من تصحيحها.';return;}
    controller=new AbortController(); buttons.forEach(b=>b.disabled=true); stop.hidden=false; result.hidden=true; status.textContent='المعلم يجهز محتوى تعليمياً مناسباً لمستواك…';
    const timeout=setTimeout(()=>controller.abort(),65000);
    try{
      const headers=typeof window.getApiAuthHeaders==='function'?await window.getApiAuthHeaders({'Content-Type':'application/json'}):{'Content-Type':'application/json'};
      const response=await fetch(window.location.origin+'/api/tutor/lesson',{method:'POST',headers,cache:'no-store',signal:controller.signal,body:JSON.stringify({action,topic,level,answer})});
      const payload=await response.json().catch(()=>({})); if(!response.ok)throw new Error(payload.error||'تعذر تشغيل المعلم الذكي.');
      if(typeof window.syncGuestQuotaFromResponse==='function')window.syncGuestQuotaFromResponse(response);
      result.textContent=String(payload.text||'لم يصل محتوى تعليمي.'); result.hidden=false; status.textContent='اكتمل الرد التعليمي.';
    }catch(error){status.textContent=error.name==='AbortError'?'تم إيقاف الطلب أو تجاوز الحد الزمني.':'تعذر إكمال الطلب: '+(error.message||'خطأ غير معروف');status.classList.add('kt-error');}
    finally{clearTimeout(timeout);controller=null;buttons.forEach(b=>b.disabled=false);stop.hidden=true;}
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
  new MutationObserver(install).observe(document.body,{childList:true,subtree:true});
})();