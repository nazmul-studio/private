import { RULE_PRIORITY, LIMITS } from '../contracts.js';
import { esc, ic, banner, pageHead } from './ui.js';

export function rulesView(s) {
  const g = s.settings.globalRules, dirty = s.dirty.rules;
  const ed = (key, label, help, val, ph) => `<div class="pai-card"><div class="pai-card-h"><h3>${label}</h3><span class="pai-count" data-count-for="${key}">${val.length.toLocaleString()} / ${LIMITS.rules.toLocaleString()}</span></div><p class="pai-muted">${help}</p><textarea class="pai-editor" rows="9" maxlength="${LIMITS.rules}" data-pai-input="field" data-key="${key}" placeholder="${esc(ph)}">${esc(val)}</textarea></div>`;
  return `${pageHead('Global AI Rules', 'System-level instructions that apply to every personality.', `<button type="button" class="pai-btn pai-btn-ghost" data-pai="reset" data-section="rules"${dirty ? '' : ' disabled'}>Reset</button><button type="button" class="pai-btn pai-btn-primary" data-pai="save" data-section="rules"${dirty ? '' : ' disabled'}>Save rules</button>`)}
  ${banner(s.conn, true)}
  <div class="pai-grid-rules">
    <div class="pai-stack">
      ${ed('globalRules.instructions', 'Permanent global instructions', 'Applied first, to every conversation and every personality.', g.instructions, 'Write the instructions Private AI must always follow.')}
      ${ed('globalRules.religiousRules', 'Personal religious rules', 'Your own religious framework. Private AI treats it as your personal rules and keeps it separate from established religious rulings.', g.religiousRules, 'Describe the religious rules you want respected.')}
    </div>
    <aside class="pai-stack">
      <div class="pai-card"><div class="pai-card-h"><h3>Status</h3></div><div class="pai-enabled">${ic('check')}<div><b>Rules enabled</b><p>Always on. No personality can turn them off.</p></div></div></div>
      <div class="pai-card"><div class="pai-card-h"><h3>Priority</h3></div><ol class="pai-prio">${RULE_PRIORITY.map((r, i) => `<li><span class="pai-prio-n">${i + 1}</span><div><b>${esc(r.name)}${r.locked ? ` <em class="pai-tag pai-tag-lock">${ic('lock')}Always on</em>` : ''}</b><p>${esc(r.desc)}</p></div></li>`).join('')}</ol></div>
      <div class="pai-card pai-explain"><h3>How these rules work</h3><p>These rules are persistent configuration, not part of any single chat. They apply to Uncensored, Atheist / Secular, My Religious Rules and Custom alike.</p><p>The Atheist / Secular personality may discuss religion critically and from a secular perspective while still respecting these rules.</p><p>No particular religious interpretation is built in. Only what you write here is used.</p></div>
    </aside>
  </div>`;
}
