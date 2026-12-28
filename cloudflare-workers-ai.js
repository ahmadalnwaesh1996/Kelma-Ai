'use strict';

const MAX_OUTPUT_BYTES = 12 * 1024 * 1024;
const DEFAULT_MODEL = '@cf/black-forest-labs/flux-1-schnell';
const DEFAULT_TEXT_MODEL = '@cf/zai-org/glm-4.7-flash';
const DEFAULT_IMAGE_EDIT_MODEL = '@cf/black-forest-labs/flux-2-klein-4b';

function providerError(message, status = 503) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function validateImage(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || !buffer.length || buffer.length > MAX_OUTPUT_BYTES) {
    throw providerError('CLOUDFLARE_IMAGE_SIZE_INVALID', 502);
  }
  const valid = mimeType === 'image/png'
    ? buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    : mimeType === 'image/jpeg'
      ? buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
      : mimeType === 'image/webp'
        ? buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP'
        : false;
  if (!valid) throw providerError('CLOUDFLARE_IMAGE_SIGNATURE_INVALID', 502);
  return { mimeType, dataBase64: buffer.toString('base64'), sizeBytes: buffer.length };
}


function getReferenceImageDimensions(buffer, mimeType) {
  if (mimeType === 'image/png' && buffer.length >= 24 &&
      buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) {
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
  }
  if (mimeType === 'image/jpeg' && buffer.length >= 4 && buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2;
    while (offset + 4 < buffer.length) {
      if (buffer[offset] !== 0xff) { offset++; continue; }
      const marker = buffer[offset + 1];
      offset += 2;
      if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (offset + 2 > buffer.length) break;
      const length = buffer.readUInt16BE(offset);
      if (length < 2 || offset + length > buffer.length) break;
      if ([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)) {
        if (length < 7) break;
        return { height: buffer.readUInt16BE(offset + 3), width: buffer.readUInt16BE(offset + 5) };
      }
      offset += length;
    }
  }
  throw providerError('CLOUDFLARE_IMAGE_EDIT_FORMAT_UNSUPPORTED', 415);
}

async function requestCloudflareImage({ prompt, sourceImage, signal, fetchImpl = fetch, env = process.env } = {}) {
  if (env.FREE_MODE === 'false') {
    throw providerError('Cloudflare free image adapter is only enabled in FREE_MODE.', 503);
  }
  if (env.CLOUDFLARE_FREE_PLAN_CONFIRMED !== 'true') {
    throw providerError('CLOUDFLARE_FREE_PLAN_NOT_CONFIRMED', 503);
  }
  const accountId = String(env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  const apiToken = String(env.CLOUDFLARE_API_TOKEN || '').trim();
  if (!accountId || !apiToken) throw providerError('CLOUDFLARE_AI_NOT_CONFIGURED', 503);
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 2000) {
    throw providerError('CLOUDFLARE_IMAGE_PROMPT_INVALID', 400);
  }

  const editing = Boolean(sourceImage);
  const model = String(editing
    ? (env.CLOUDFLARE_IMAGE_EDIT_MODEL || DEFAULT_IMAGE_EDIT_MODEL)
    : (env.CLOUDFLARE_IMAGE_MODEL || DEFAULT_MODEL)).trim();
  if (!/^@[a-z0-9-]+\\/[a-z0-9._-]+\\/[a-z0-9._-]+$/i.test(model)) {
    throw providerError('CLOUDFLARE_IMAGE_MODEL_INVALID', 500);
  }
  const endpoint = 'https://api.cloudflare.com/client/v4/accounts/' +
    encodeURIComponent(accountId) + '/ai/run/' + model.split('/').map(encodeURIComponent).join('/');
  const headers = { Authorization: 'Bearer ' + apiToken };
  let body;
  if (editing) {
    if (!Buffer.isBuffer(sourceImage.buffer) || !['image/png', 'image/jpeg'].includes(sourceImage.mimeType)) {
      throw providerError('CLOUDFLARE_IMAGE_EDIT_INPUT_INVALID', 400);
    }
    const dimensions = getReferenceImageDimensions(sourceImage.buffer, sourceImage.mimeType);
    if (dimensions.width < 1 || dimensions.height < 1 || dimensions.width >= 512 || dimensions.height >= 512) {
      throw providerError('CLOUDFLARE_IMAGE_EDIT_DIMENSIONS_UNSUPPORTED', 413);
    }
    const form = new FormData();
    form.append('prompt', prompt.trim());
    form.append('input_image_0', new Blob([sourceImage.buffer], { type: sourceImage.mimeType }), sourceImage.mimeType === 'image/png' ? 'reference.png' : 'reference.jpg');
    form.append('width', '1024');
    form.append('height', '768');
    body = form;
  } else {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify({ prompt: prompt.trim() });
  }
  const response = await fetchImpl(endpoint, { method: 'POST', headers, body, signal });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.success === false) {
    const status = response.status === 429 ? 429 : response.status >= 500 ? 502 : 503;
    throw providerError('CLOUDFLARE_IMAGE_REQUEST_FAILED', status);
  }
  const encoded = typeof data.result?.image === 'string' ? data.result.image : '';
  if (!encoded || encoded.length > Math.ceil(MAX_OUTPUT_BYTES * 4 / 3) + 16 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
    throw providerError('CLOUDFLARE_IMAGE_RESPONSE_INVALID', 502);
  }
  const buffer = Buffer.from(encoded, 'base64');
  if (!buffer.length || buffer.toString('base64').replace(/=+$/, '') !== encoded.replace(/=+$/, '')) {
    throw providerError('CLOUDFLARE_IMAGE_RESPONSE_INVALID', 502);
  }
  return validateImage(buffer, 'image/png');
}


function contentsToCloudflareMessages(contents, systemInstruction) {
  const entries = Array.isArray(contents) ? contents : [];
  const messages = [];
  if (typeof systemInstruction === 'string' && systemInstruction.trim()) {
    messages.push({ role: 'system', content: systemInstruction.trim() });
  }
  for (const entry of entries) {
    const role = entry?.role === 'model' || entry?.role === 'assistant' ? 'assistant'
      : entry?.role === 'system' ? 'system'
        : entry?.role === 'user' ? 'user' : null;
    if (!role || !Array.isArray(entry.parts)) {
      throw providerError('CLOUDFLARE_TEXT_CONTENT_UNSUPPORTED', 400);
    }
    const textParts = [];
    for (const part of entry.parts) {
      if (typeof part?.text === 'string') textParts.push(part.text);
      else throw providerError('CLOUDFLARE_TEXT_ONLY_MODEL_UNSUPPORTED_CONTENT', 415);
    }
    const content = textParts.join('\n').trim();
    if (content) messages.push({ role, content });
  }
  if (!messages.some(message => message.role === 'user')) {
    throw providerError('CLOUDFLARE_TEXT_PROMPT_MISSING', 400);
  }
  const totalChars = messages.reduce((sum, message) => sum + message.content.length, 0);
  if (totalChars > 100000) throw providerError('CLOUDFLARE_TEXT_INPUT_TOO_LARGE', 413);
  return messages;
}

async function requestCloudflareText({ contents, systemInstruction, signal, fetchImpl = fetch, env = process.env } = {}) {
  if (env.FREE_MODE === 'false') {
    throw providerError('Cloudflare free text adapter is only enabled in FREE_MODE.', 503);
  }
  if (env.CLOUDFLARE_FREE_PLAN_CONFIRMED !== 'true') {
    throw providerError('CLOUDFLARE_FREE_PLAN_NOT_CONFIRMED', 503);
  }
  const accountId = String(env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  const apiToken = String(env.CLOUDFLARE_API_TOKEN || '').trim();
  if (!accountId || !apiToken) throw providerError('CLOUDFLARE_AI_NOT_CONFIGURED', 503);
  const messages = contentsToCloudflareMessages(contents, systemInstruction);
  const model = String(env.CLOUDFLARE_TEXT_MODEL || DEFAULT_TEXT_MODEL).trim();
  if (!/^@[a-z0-9-]+\/[a-z0-9._-]+\/[a-z0-9._-]+$/i.test(model)) {
    throw providerError('CLOUDFLARE_TEXT_MODEL_INVALID', 500);
  }
  const endpoint = 'https://api.cloudflare.com/client/v4/accounts/' +
    encodeURIComponent(accountId) + '/ai/run/' + model.split('/').map(encodeURIComponent).join('/');
  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + apiToken,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ messages, max_tokens: 2048, temperature: 0.6 }),
    signal
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.success === false) {
    const status = response.status === 429 ? 429 : response.status >= 500 ? 502 : 503;
    throw providerError('CLOUDFLARE_TEXT_REQUEST_FAILED', status);
  }
  const answer = typeof data.result?.response === 'string' ? data.result.response
    : typeof data.result?.choices?.[0]?.message?.content === 'string' ? data.result.choices[0].message.content
      : '';
  if (!answer.trim()) throw providerError('CLOUDFLARE_TEXT_RESPONSE_INVALID', 502);
  return answer.trim();
}

module.exports = { requestCloudflareImage, requestCloudflareText, DEFAULT_MODEL, DEFAULT_TEXT_MODEL, DEFAULT_IMAGE_EDIT_MODEL };
