'use strict';
const MAX_VIDEO_BYTES = 15 * 1024 * 1024;
const ALLOWED_VIDEO_MIME = new Set(['video/mp4','video/webm','video/quicktime']);

function validateVideoBuffer(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || !buffer.length || buffer.length > MAX_VIDEO_BYTES || !ALLOWED_VIDEO_MIME.has(mimeType)) {
    const error = new Error('INVALID_VIDEO_INPUT'); error.status = 400; throw error;
  }
  const mp4 = buffer.length >= 12 && buffer.toString('ascii',4,8)==='ftyp';
  const webm = buffer.length >= 4 && buffer.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]));
  if ((mimeType==='video/mp4' || mimeType==='video/quicktime') && !mp4) {
    const error = new Error('VIDEO_SIGNATURE_MISMATCH'); error.status = 400; throw error;
  }
  if (mimeType==='video/webm' && !webm) {
    const error = new Error('VIDEO_SIGNATURE_MISMATCH'); error.status = 400; throw error;
  }
  return true;
}
function wait(ms, signal) {
  return new Promise((resolve,reject)=>{
    if(signal?.aborted)return reject(new DOMException('Aborted','AbortError'));
    const timer=setTimeout(done,ms);
    function done(){signal?.removeEventListener('abort',abort);resolve();}
    function abort(){clearTimeout(timer);signal?.removeEventListener('abort',abort);reject(new DOMException('Aborted','AbortError'));}
    signal?.addEventListener('abort',abort,{once:true});
  });
}
async function fetchJson(url, options, signal) {
  const response=await fetch(url,{...options,signal});
  const data=await response.json().catch(()=>({}));
  if(!response.ok){const error=new Error('GEMINI_VIDEO_HTTP_'+response.status);error.status=response.status;throw error;}
  return {response,data};
}
async function analyzeVideoWithGemini({apiKey,buffer,mimeType,prompt,model,signal}) {
  validateVideoBuffer(buffer,mimeType);
  let uploadedName=null;
  try {
    const start=await fetch('https://generativelanguage.googleapis.com/upload/v1beta/files',{
      method:'POST',
      headers:{
        'x-goog-api-key':apiKey,
        'Content-Type':'application/json',
        'X-Goog-Upload-Protocol':'resumable',
        'X-Goog-Upload-Command':'start',
        'X-Goog-Upload-Header-Content-Length':String(buffer.length),
        'X-Goog-Upload-Header-Content-Type':mimeType
      },
      body:JSON.stringify({file:{display_name:'kelma-video-'+Date.now()}}),
      signal
    });
    if(!start.ok)throw new Error('GEMINI_VIDEO_UPLOAD_START_'+start.status);
    const uploadUrl=start.headers.get('x-goog-upload-url');
    if(!uploadUrl)throw new Error('GEMINI_VIDEO_UPLOAD_URL_MISSING');
    const parsedUploadUrl=new URL(uploadUrl);
    if(parsedUploadUrl.origin!=='https://generativelanguage.googleapis.com')throw new Error('GEMINI_VIDEO_UPLOAD_ORIGIN_INVALID');
    const uploaded=await fetchJson(uploadUrl,{
      method:'POST',
      headers:{
        'Content-Length':String(buffer.length),
        'Content-Type':mimeType,
        'X-Goog-Upload-Offset':'0',
        'X-Goog-Upload-Command':'upload, finalize'
      },
      body:buffer
    },signal);
    const file=uploaded.data.file;
    if(!file?.name||!/^files\/[A-Za-z0-9_-]+$/.test(file.name)||!file.uri)throw new Error('GEMINI_VIDEO_FILE_METADATA_INVALID');
    uploadedName=file.name;
    let state=file.state;
    const deadline=Date.now()+65000;
    while(state==='PROCESSING'||!state||state==='STATE_UNSPECIFIED'){
      if(Date.now()>=deadline)throw new Error('GEMINI_VIDEO_PROCESSING_TIMEOUT');
      await wait(2500,signal);
      const status=await fetchJson('https://generativelanguage.googleapis.com/v1beta/'+uploadedName,{
        headers:{'x-goog-api-key':apiKey}
      },signal);
      state=status.data.state;
      if(state==='FAILED')throw new Error('GEMINI_VIDEO_PROCESSING_FAILED');
    }
    if(state!=='ACTIVE')throw new Error('GEMINI_VIDEO_NOT_ACTIVE');
    const generated=await fetchJson('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent',{
      method:'POST',
      headers:{'x-goog-api-key':apiKey,'Content-Type':'application/json'},
      body:JSON.stringify({
        contents:[{role:'user',parts:[
          {text:prompt},
          {file_data:{mime_type:mimeType,file_uri:file.uri}}
        ]}],
        generationConfig:{temperature:0.35,maxOutputTokens:1800}
      })
    },signal);
    const answer=(generated.data.candidates?.[0]?.content?.parts||[]).map(part=>part.text||'').join('').trim();
    if(!answer)throw new Error('GEMINI_VIDEO_EMPTY_ANALYSIS');
    return answer.slice(0,18000);
  } finally {
    if(uploadedName){
      try{
        await fetch('https://generativelanguage.googleapis.com/v1beta/'+uploadedName,{
          method:'DELETE',
          headers:{'x-goog-api-key':apiKey},
          signal:AbortSignal.timeout(10000)
        });
      }catch{}
    }
  }
}
function createVideoBudgetGuard({limit=3}={}){
 let day=new Date().toISOString().slice(0,10),used=0;
 return {reserve(){const today=new Date().toISOString().slice(0,10);if(today!==day){day=today;used=0;}if(used>=limit)return false;used++;return true;},snapshot(){return{day,used,limit};}};
}
module.exports={MAX_VIDEO_BYTES,ALLOWED_VIDEO_MIME,validateVideoBuffer,analyzeVideoWithGemini,createVideoBudgetGuard};
