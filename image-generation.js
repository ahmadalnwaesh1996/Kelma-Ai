'use strict';
const crypto = require('node:crypto');

const MAX_SOURCE_BYTES = 5 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 12 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);

function decodeImageData(value, mimeType, maxBytes = MAX_SOURCE_BYTES) {
  if (typeof value !== 'string' || !ALLOWED_MIME.has(mimeType)) {
    const error = new Error('INVALID_IMAGE_INPUT'); error.status = 400; throw error;
  }
  const encoded = value.replace(/^data:image\/(?:png|jpeg|webp);base64,/i, '');
  if (!encoded || encoded.length > Math.ceil(maxBytes * 4 / 3) + 8 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
    const error = new Error('INVALID_IMAGE_SIZE_OR_ENCODING'); error.status = 400; throw error;
  }
  const buffer = Buffer.from(encoded, 'base64');
  if (!buffer.length || buffer.length > maxBytes || buffer.toString('base64').replace(/=+$/, '') !== encoded.replace(/=+$/, '')) {
    const error = new Error('INVALID_IMAGE_SIZE_OR_ENCODING'); error.status = 400; throw error;
  }
  const png = buffer.length >= 8 && buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const jpeg = buffer.length >= 3 && buffer[0]===0xff && buffer[1]===0xd8 && buffer[2]===0xff;
  const webp = buffer.length >= 12 && buffer.toString('ascii',0,4)==='RIFF' && buffer.toString('ascii',8,12)==='WEBP';
  if ((mimeType==='image/png'&&!png)||(mimeType==='image/jpeg'&&!jpeg)||(mimeType==='image/webp'&&!webp)) {
    const error = new Error('IMAGE_MIME_SIGNATURE_MISMATCH'); error.status = 400; throw error;
  }
  return buffer;
}

function extractGeneratedImage(data) {
  const candidates = [];
  if (data?.output_image?.data) candidates.push(data.output_image);
  for (const step of Array.isArray(data?.steps) ? data.steps : []) {
    for (const part of Array.isArray(step?.content) ? step.content : []) {
      if (part?.type === 'image' && part.data) candidates.push(part);
    }
  }
  const image = candidates.find(item => typeof item.data === 'string' && ALLOWED_MIME.has(item.mime_type || item.mimeType));
  if (!image) throw new Error('IMAGE_PROVIDER_RETURNED_NO_IMAGE');
  const mimeType = image.mime_type || image.mimeType;
  const buffer = Buffer.from(image.data, 'base64');
  if (!buffer.length || buffer.length > MAX_OUTPUT_BYTES) throw new Error('IMAGE_OUTPUT_SIZE_INVALID');
  const valid = mimeType==='image/png'
    ? buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
    : mimeType==='image/jpeg'
      ? buffer[0]===0xff && buffer[1]===0xd8 && buffer[2]===0xff
      : buffer.length>=12 && buffer.toString('ascii',0,4)==='RIFF' && buffer.toString('ascii',8,12)==='WEBP';
  if (!valid) throw new Error('IMAGE_OUTPUT_SIGNATURE_INVALID');
  return { mimeType, dataBase64: buffer.toString('base64'), sizeBytes: buffer.length };
}

async function requestGeminiImage({ apiKey, prompt, sourceImage, signal, model = 'gemini-3.1-flash-image' }) {
  const endpoint = 'https://generativelanguage.googleapis.com/v1beta/interactions';
  const input = [{ type: 'text', text: prompt }];
  if (sourceImage) input.push({ type: 'image', mime_type: sourceImage.mimeType, data: sourceImage.buffer.toString('base64') });
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener('abort', abort, { once: true });
  const timeout = setTimeout(() => controller.abort(), 90000);
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        input,
        response_format: { type: 'image', mime_type: 'image/png', aspect_ratio: '1:1', image_size: '1K' }
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error('GEMINI_IMAGE_HTTP_' + response.status);
      error.status = response.status;
      error.retryAfter = response.headers.get('retry-after') || null;
      throw error;
    }
    if (data.status && data.status !== 'completed') throw new Error('IMAGE_PROVIDER_NOT_COMPLETED');
    return extractGeneratedImage(data);
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}

function createImageBudgetGuard({ limit = 5 } = {}) {
  let utcDay = new Date().toISOString().slice(0,10);
  let used = 0;
  return {
    reserve() {
      const today = new Date().toISOString().slice(0,10);
      if (today !== utcDay) { utcDay = today; used = 0; }
      if (used >= limit) return false;
      used += 1;
      return true;
    },
    snapshot() { return { day: utcDay, used, limit }; }
  };
}

module.exports = { decodeImageData, requestGeminiImage, createImageBudgetGuard };
