import { PERSONALITIES, LIMITS } from '../contracts.js';
import { esc, ic, banner, pageHead } from './ui.js';

export function personalitiesView(s) {
  const st = s.settings, cp = st.customPersonality;
  const cards = PERSONALITIES.map((p) => {
    const on = st.personalityId === p.id;
    const custom = p.id === 'custom' ? `<div class="pai-form pai-custom">
      <label><span>Personality name</span><input type="text" maxlength="${LIMITS.customName}" data-pai-input="field" data-key="customPersonality.name" value="${esc(cp.name)}" placeholder="Name"></label>
      <label><span>Conversational tone</span><input type="text" maxlength="${LIMITS.customTone}" data-pai-input="field" data-key="customPersonality.tone" value="${esc(cp.tone)}" placeholder="For example: calm and concise"></label>
      <label><span>Custom instructions</span><textarea rows="4" maxlength="${LIMITS.customInstructions}" data-pai-input="field" data-key="customPersonality.instructions" placeholder="How should this personality think and answer?">${esc(cp.instructions)}</textarea></label>
    </div>` : '';
    return `<article class="pai-persona${on ? ' on' : ''}">
      <div class="pai-persona-h"><div><h3>${esc(p.name)}</h3><span class="pai-tag">${esc(p.tag)}</span></div>
        <button type="button" class="pai-btn ${on ? 'pai-btn-on' : 'pai-btn-ghost'} pai-btn-sm" data-pai="pick-persona" data-id="${p.id}" aria-pressed="${on}">${on ? ic('check') + '<span>Selected</span>' : '<span>Use this personality</span>'}</button></div>
      <p class="pai-persona-s">${esc(p.summary)}</p>
      <ul class="pai-dots">${p.points.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      <p class="pai-persona-n">${ic('rules')}<span>${esc(p.note)}</span></p>
      ${custom}
    </article>`;
  }).join('');
  const dirty = s.dirty.persona;
  return `${pageHead('Personalities', 'Choose how Private AI talks to you.', `<button type="button" class="pai-btn pai-btn-primary" data-pai="save" data-section="persona"${dirty ? '' : ' disabled'}>Save personality</button>`)}
  ${banner(s.conn, true)}
  <div class="pai-note">${ic('lock')}<p><b>Your global rules and personal religious rules stay active in every personality.</b> Changing personality never disables, bypasses or overrides them.</p></div>
  <div class="pai-personas">${cards}</div>`;
}
