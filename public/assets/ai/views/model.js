import { MODEL_INFO, LIMITS } from '../contracts.js';
import { esc, ic, banner, pageHead, statusPill } from './ui.js';

export function modelView(s) {
  const m = s.settings.model, dirty = s.dirty.model;
  const row = (k, v) => `<div class="pai-kv"><span>${k}</span><b>${v}</b></div>`;
  return `${pageHead('Model Settings', 'The model Private AI will use once connected.', `<button type="button" class="pai-btn pai-btn-ghost" data-pai="reset" data-section="model"${dirty ? '' : ' disabled'}>Reset</button><button type="button" class="pai-btn pai-btn-primary" data-pai="save" data-section="model"${dirty ? '' : ' disabled'}>Save model settings</button>`)}
  ${banner(s.conn, true)}
  <div class="pai-grid2">
    <div class="pai-card">
      <div class="pai-model-h">${ic('model', 'pai-i pai-i-lg')}<div><h3>${esc(MODEL_INFO.name)}</h3><p>${esc(MODEL_INFO.vendor)} · ${esc(MODEL_INFO.provider)}</p></div>${statusPill(s.conn)}</div>
      <p class="pai-muted">${esc(MODEL_INFO.description)}</p>
      <div class="pai-kvs">${row('Model ID', `<code>${esc(MODEL_INFO.id)}</code>`)}${row('Provider', esc(MODEL_INFO.provider))}${row('Context window', MODEL_INFO.contextWindow.toLocaleString() + ' tokens')}${row('Connection', s.conn.status === 'connected' ? 'Connected' : 'Not connected')}</div>
    </div>
    <div class="pai-card">
      <div class="pai-card-h"><h3>Generation</h3></div>
      <div class="pai-form">
        <label><span class="pai-lbl-row">Temperature <output data-out="model.temperature">${m.temperature.toFixed(2)}</output></span>
          <input type="range" min="${LIMITS.tempMin}" max="${LIMITS.tempMax}" step="0.05" value="${m.temperature}" data-pai-input="field" data-key="model.temperature" data-type="number" aria-label="Temperature">
          <small class="pai-range-l"><span>Precise</span><span>Creative</span></small></label>
        <label><span>Maximum output tokens</span><input type="number" inputmode="numeric" min="${LIMITS.tokMin}" max="${LIMITS.tokMax}" step="64" value="${m.maxTokens}" data-pai-input="field" data-key="model.maxTokens" data-type="int"><small>Between ${LIMITS.tokMin} and ${LIMITS.tokMax.toLocaleString()}. The server applies its own limit too.</small></label>
      </div>
    </div>
  </div>`;
}
