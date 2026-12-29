import {
    DEFAULT_MODEL_NAME,
    SUMMARY_BATCH_SIZE,
    KEEP_RECENT_CHAPTERS,
    MAX_FACTS_PER_CATEGORY,
    MAX_LOREBOOK_CHARS,
    MAX_GENRE_TONE_CHARS,
    MAX_DIRECTOR_NOTES_CHARS,
    FACT_CATEGORIES,
    CARD_COLOR_THEMES,
    CARD_PRESETS,
    DEFAULT_STYLE_TAGS
} from './constants.js';
import {
    state,
    getDefaultSceneConfig,
    getDefaultStatusConfig,
    createSampleCharacter,
    createFreshSessionData,
    createInitialStatusSnapshot,
    ensureCharSubStates,
    getActiveCharacter,
    getActiveSessionId,
    hasRealUserData
} from './state.js';
import {
    generateId,
    escapeHtml,
    replacePlaceholders,
    showToast,
    showErrorBanner,
    hideErrorBanner,
    copyTextFallback,
    openCustomModal,
    buildBotPublishSheet
} from './utils.js';
import {
    getActiveFirebaseConfig,
    hasCustomFirebaseConfig,
    saveCustomFirebaseConfig,
    clearCustomFirebaseConfig
} from './firebase-config.js';
import {
    loadLocalBackup,
    applyBackupObjectToState,
    initFirebaseIfConfigured,
    signInWithGoogle,
    signOutGoogle,
    saveGlobalMeta,
    saveCharMemoryAndLore,
    saveChatChunks,
    deleteSessionDocs,
    uploadAllStateToFirestore,
    loadAllFromFirestore,
    scanAndRecoverOrphanedCharacters,
    buildBackupPayload,
    restoreFromBackupObject
} from './storage.js';
import {
    scopeCssRules,
    updateScopedStyles,
    executeScopedScripts,
    formatRoleplayText,
    renderCustomCardHtml,
    renderTopSceneBox,
    renderBottomStatusBox,
    renderElsewhereBox
} from './renderer.js';
import {
    callGeminiAPI,
    buildSystemPromptForChat,
    parseAndApplyAiStructuredBlocks
} from './ai-client.js';
import {
    updateMemoryCapacityGauges,
    getVisibleHistorySlice,
    getUnsummarizedRangeInfo,
    enforceActiveFactsLimits,
    compressOldChaptersToArc,
    summarizeMessageRange,
    checkAndRunAutoSummarize
} from './memory.js';

// ==========================================
// 1. แท็บการ์ดสถานะ (4 ธีมต้นฉบับ + HTML/CSS/JS + ดูตัวอย่าง)
// ==========================================
function renderCardStylesEditor() {
    const container = document.getElementById('card-styles-editor-container');
    if (!container) return;

    const positions = [
        { key: 'top', title: 'บน', subtitle: 'แทนกล่องฉาก (บนสุดของคำตอบ)', varsHint: '{{world}}, {{items}}, {{วันที่}}, {{เวลา}}, {{สถานที่}}, {{บรรยากาศ}}' },
        { key: 'bottom', title: 'ล่าง', subtitle: 'แทนแถบสิ่งที่เปลี่ยน + ปุ่มดูที่เหลือ', varsHint: '{{changes}}, {{detail_button}}, {{all_stats}}, {{ชื่อค่าสถานะ}}' },
        { key: 'elsewhere', title: 'แทรก', subtitle: 'แทนกล่องฉากแทรก "ที่อื่น..."', varsHint: '{{สถานที่}}, {{เวลา}}, {{เหตุการณ์}}' }
    ];

    container.innerHTML = positions.map(pos => {
        const cs = state.cardStyles[pos.key] || { mode: 'default', color: 'indigo', presetId: 'clean_theme', html: '', css: '', js: '' };
        const activePresetName = cs.mode === 'default'
            ? `กล่องเดิม (${CARD_COLOR_THEMES[cs.color]?.label || 'มาตรฐาน'})`
            : `การ์ด: ${CARD_PRESETS[cs.presetId]?.name || 'กำหนดเอง'}`;

        const colorButtons = Object.entries(CARD_COLOR_THEMES).map(([cKey, cObj]) => `
            <button type="button" data-card-color="${pos.key}:${cKey}" class="px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition ${cs.mode === 'default' && cs.color === cKey ? 'bg-indigo-600 border-indigo-400 text-white' : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'}">
                ${escapeHtml(cObj.label)}
            </button>
        `).join('');

        const presetButtons = Object.values(CARD_PRESETS).map(pr => `
            <button type="button" data-card-preset="${pos.key}:${pr.id}" class="px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition ${cs.mode === 'custom' && cs.presetId === pr.id ? 'bg-indigo-600 border-indigo-400 text-white' : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'}">
                ${escapeHtml(pr.name)}
            </button>
        `).join('');

        return `<div class="p-3.5 bg-slate-800/50 border border-slate-700/80 rounded-2xl space-y-3">
            <div class="flex items-start justify-between gap-2">
                <div>
                    <h4 class="font-display font-semibold text-sm text-slate-100">${pos.title}</h4>
                    <p class="text-[11px] text-slate-400">ตอนนี้: <span class="text-indigo-300">${escapeHtml(activePresetName)}</span></p>
                </div>
                <span class="text-[11px] text-slate-400">${pos.subtitle}</span>
            </div>

            <div class="space-y-1.5">
                <p class="text-[11px] text-slate-400">เลือกธีมการ์ดต้นฉบับ:</p>
                <div class="flex flex-wrap gap-1.5">
                    ${presetButtons}
                    <button type="button" data-card-reset="${pos.key}" class="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-slate-950 border border-slate-700 text-slate-300 hover:text-white transition">
                        กลับเป็นกล่องเดิม
                    </button>
                </div>
            </div>

            <div class="space-y-1.5">
                <p class="text-[11px] text-slate-400">สีของกล่องเดิม (เมื่อไม่ใช้การ์ดแต่งเอง):</p>
                <div class="flex flex-wrap gap-1.5">${colorButtons}</div>
            </div>

            <details class="group pt-1" ${cs.mode === 'custom' ? 'open' : ''}>
                <summary class="cursor-pointer text-xs font-medium text-indigo-300 hover:text-indigo-200 select-none">
                    ▼ แก้แม่แบบ HTML / CSS / JS เอง
                </summary>
                <div class="mt-2.5 space-y-2.5">
                    <p class="text-[11px] text-slate-400">ตัวแปรที่ใช้ได้: <code class="text-indigo-300">${escapeHtml(pos.varsHint)}</code></p>
                    <div>
                        <label class="block text-[11px] text-slate-400 mb-1">หน้าตา (HTML)</label>
                        <textarea data-card-input-html="${pos.key}" rows="3" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono text-xs focus:border-indigo-500 focus:outline-none">${escapeHtml(cs.html || '')}</textarea>
                    </div>
                    <div>
                        <label class="block text-[11px] text-slate-400 mb-1">CSS (มีผลแค่การ์ดนี้)</label>
                        <textarea data-card-input-css="${pos.key}" rows="3" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono text-xs focus:border-indigo-500 focus:outline-none">${escapeHtml(cs.css || '')}</textarea>
                    </div>
                    <div>
                        <label class="block text-[11px] text-slate-400 mb-1">JS (root = การ์ดนี้, fields = ค่าทั้งหมด)</label>
                        <textarea data-card-input-js="${pos.key}" rows="3" placeholder="// เช่น const el = root.querySelector('.nh-time'); ..." class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono text-xs focus:border-amber-500 focus:outline-none">${escapeHtml(cs.js || '')}</textarea>
                    </div>
                    <div class="flex items-center gap-2">
                        <button type="button" data-card-preview-btn="${pos.key}" class="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium rounded-xl transition">
                            👁️ ดูตัวอย่าง
                        </button>
                        <button type="button" data-card-apply-btn="${pos.key}" class="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium rounded-xl transition">
                            ✓ ใช้งานแม่แบบนี้
                        </button>
                    </div>
                    <div id="card-preview-output-${pos.key}" class="hidden pt-1"></div>
                </div>
            </details>
        </div>`;
    }).join('');

    container.querySelectorAll('[data-card-color]').forEach(btn => {
        btn.onclick = () => {
            const [pos, color] = btn.getAttribute('data-card-color').split(':');
            state.cardStyles[pos].mode = 'default';
            state.cardStyles[pos].color = color;
            updateScopedStyles();
            renderCardStylesEditor();
            renderChatMessages();
        };
    });

    container.querySelectorAll('[data-card-preset]').forEach(btn => {
        btn.onclick = () => {
            const [pos, presetId] = btn.getAttribute('data-card-preset').split(':');
            const preset = CARD_PRESETS[presetId];
            if (!preset) return;
            state.cardStyles[pos] = {
                mode: 'custom',
                color: state.cardStyles[pos].color || 'indigo',
                presetId,
                html: preset[pos].html,
                css: preset[pos].css,
                js: preset[pos].js || ''
            };
            updateScopedStyles();
            renderCardStylesEditor();
            renderChatMessages();
            showToast(`🎨 ใช้ธีม "${preset.name}" แล้ว`);
        };
    });

    container.querySelectorAll('[data-card-reset]').forEach(btn => {
        btn.onclick = () => {
            const pos = btn.getAttribute('data-card-reset');
            state.cardStyles[pos].mode = 'default';
            updateScopedStyles();
            renderCardStylesEditor();
            renderChatMessages();
            showToast('↺ คืนค่าเป็นกล่องเดิมแล้ว');
        };
    });

    container.querySelectorAll('[data-card-apply-btn]').forEach(btn => {
        btn.onclick = () => {
            const pos = btn.getAttribute('data-card-apply-btn');
            const htmlVal = container.querySelector(`[data-card-input-html="${pos}"]`)?.value || '';
            const cssVal = container.querySelector(`[data-card-input-css="${pos}"]`)?.value || '';
            const jsVal = container.querySelector(`[data-card-input-js="${pos}"]`)?.value || '';
            state.cardStyles[pos] = {
                ...state.cardStyles[pos],
                mode: 'custom',
                presetId: 'custom',
                html: htmlVal,
                css: cssVal,
                js: jsVal
            };
            updateScopedStyles();
            renderCardStylesEditor();
            renderChatMessages();
            showToast('✅ ใช้แม่แบบการ์ดที่แก้ไขแล้ว');
        };
    });

    container.querySelectorAll('[data-card-preview-btn]').forEach(btn => {
        btn.onclick = () => {
            const pos = btn.getAttribute('data-card-preview-btn');
            const htmlVal = container.querySelector(`[data-card-input-html="${pos}"]`)?.value || '';
            const cssVal = container.querySelector(`[data-card-input-css="${pos}"]`)?.value || '';
            const jsVal = container.querySelector(`[data-card-input-js="${pos}"]`)?.value || '';
            const previewBox = document.getElementById(`card-preview-output-${pos}`);
            if (!previewBox) return;

            const prevState = { ...state.cardStyles[pos] };
            state.cardStyles[pos] = { ...prevState, mode: 'custom', html: htmlVal, css: cssVal, js: jsVal };
            updateScopedStyles();

            const sampleVars = pos === 'top'
                ? {
                    world: 'โลกแฟนตาซีร่วมสมัย',
                    'วันที่': 'วันศุกร์ที่ 12',
                    'เวลา': '20.30 น. (ค่ำ)',
                    'สถานที่': 'หอคอยชมดาวชั้นบน',
                    'บรรยากาศ': 'ลมเย็นสบาย ท้องฟ้าโปร่ง',
                    items: '<span class="px-2 py-0.5 rounded bg-slate-800 text-xs">วันที่: วันศุกร์ที่ 12</span> <span class="px-2 py-0.5 rounded bg-slate-800 text-xs">เวลา: 20.30 น.</span>'
                }
                : pos === 'bottom'
                    ? {
                        changes: '<span class="px-2.5 py-1 rounded-xl text-xs bg-slate-800 border border-slate-700 text-slate-100">อารมณ์: ผ่อนคลายขึ้น</span> <span class="px-2.5 py-1 rounded-xl text-xs bg-slate-800 border border-slate-700 text-pink-200">💗 ความรู้สึก: +3</span>',
                        detail_button: '<button type="button" class="px-2.5 py-1 bg-slate-800 text-slate-200 border border-slate-600 rounded-lg text-[11px]">ดูที่เหลือ</button>',
                        all_stats: 'อารมณ์: ผ่อนคลายขึ้น | พลังงาน: 85'
                    }
                    : {
                        'สถานที่': 'ตรอกหลังตลาดมืด',
                        'เวลา': '20.35 น.',
                        'เหตุการณ์': 'ชายสวมเสื้อคลุมสีเข้มส่งซองเอกสารปิดผนึกให้สายลับก่อนหายไปในเงามืด'
                    };

            const rendered = renderCustomCardHtml(htmlVal, sampleVars);
            previewBox.innerHTML = `<div data-card-scope="${pos}" data-card-fields="${escapeHtml(JSON.stringify(sampleVars))}">${rendered}</div>`;
            previewBox.classList.remove('hidden');
            executeScopedScripts(previewBox);
        };
    });
}

// ==========================================
// 2. คลังแท็กในเนื้อเรื่อง
// ==========================================
let editingTagId = null;

function renderStyleTagsList() {
    const listEl = document.getElementById('style-tags-list');
    const char = getActiveCharacter();
    if (!listEl) return;

    if (!state.styleTags || state.styleTags.length === 0) {
        listEl.innerHTML = `<p class="text-xs text-slate-500 text-center py-4">ยังไม่มีแท็กในคลัง กด "+ สร้างแท็กใหม่" หรือ "คืนค่าแท็กสำเร็จรูป"</p>`;
        return;
    }

    listEl.innerHTML = state.styleTags.map(tag => {
        const isEnabledForChar = char ? (char.enabledTagIds || []).includes(tag.id) : true;
        return `<div class="p-3 bg-slate-800/60 border border-slate-700/80 rounded-2xl space-y-2">
            <div class="flex items-center justify-between gap-2">
                <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1.5">
                        <span class="font-display font-semibold text-sm text-indigo-300 truncate">&lt;&lt;${escapeHtml(tag.name)}|...&gt;&gt;</span>
                        ${tag.jsEnabled ? '<span class="px-1.5 py-0.5 bg-amber-950 text-amber-300 border border-amber-700/60 rounded text-[10px]">JS เปิด</span>' : ''}
                    </div>
                    <p class="text-[11px] text-slate-400 truncate mt-0.5">${escapeHtml(tag.aiDesc || 'ไม่มีคำอธิบาย')}</p>
                </div>
                <button type="button" data-toggle-char-tag="${tag.id}" role="switch" aria-checked="${isEnabledForChar}" class="w-11 h-6 rounded-full ${isEnabledForChar ? 'bg-indigo-600' : 'bg-slate-700'} p-0.5 transition-colors flex items-center shrink-0">
                    <span class="w-5 h-5 rounded-full bg-white shadow transform ${isEnabledForChar ? 'translate-x-5' : 'translate-x-0'} transition-transform"></span>
                </button>
            </div>
            <div class="flex items-center justify-end gap-1.5 pt-1">
                <button type="button" data-edit-tag="${tag.id}" class="px-2.5 py-1 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-lg text-xs transition">แก้ไข / ดูตัวอย่าง</button>
                <button type="button" data-delete-tag="${tag.id}" class="px-2.5 py-1 bg-red-950/70 hover:bg-red-900 text-red-300 rounded-lg text-xs transition">ลบ</button>
            </div>
        </div>`;
    }).join('');

    listEl.querySelectorAll('[data-toggle-char-tag]').forEach(btn => {
        btn.onclick = async () => {
            const ch = getActiveCharacter();
            if (!ch) return;
            const tid = btn.getAttribute('data-toggle-char-tag');
            const set = new Set(ch.enabledTagIds || []);
            if (set.has(tid)) set.delete(tid);
            else set.add(tid);
            ch.enabledTagIds = Array.from(set);
            renderStyleTagsList();
            await saveGlobalMeta();
        };
    });

    listEl.querySelectorAll('[data-edit-tag]').forEach(btn => {
        btn.onclick = () => {
            const tid = btn.getAttribute('data-edit-tag');
            const tag = state.styleTags.find(t => t.id === tid);
            if (tag) openTagEditorModal(tag);
        };
    });

    listEl.querySelectorAll('[data-delete-tag]').forEach(btn => {
        btn.onclick = async () => {
            const tid = btn.getAttribute('data-delete-tag');
            const res = await openCustomModal({
                title: 'ลบแท็กออกจากคลัง?',
                desc: 'คุณแน่ใจหรือไม่ว่าต้องการลบแท็กนี้?',
                confirmText: 'ลบแท็ก'
            });
            if (!res?.confirmed) return;
            state.styleTags = state.styleTags.filter(t => t.id !== tid);
            updateScopedStyles();
            renderStyleTagsList();
            await saveGlobalMeta();
            showToast('🗑️ ลบแท็กแล้ว');
        };
    });
}

function openTagEditorModal(tag = null) {
    editingTagId = tag ? tag.id : null;
    document.getElementById('tag-modal-title').textContent = tag ? 'แก้ไขแท็กในเนื้อเรื่อง' : 'สร้างแท็กใหม่';
    document.getElementById('tag-edit-name').value = tag?.name || '';
    document.getElementById('tag-edit-ai-desc').value = tag?.aiDesc || '';
    document.getElementById('tag-edit-html').value = tag?.html || '<div class="my-tag"><b>{{1}}</b><p>{{2}}</p></div>';
    document.getElementById('tag-edit-css').value = tag?.css || '.my-tag { background: #1e293b; border: 1px solid #6366f1; border-radius: 12px; padding: 10px 14px; color: #f8fafc; }';
    document.getElementById('tag-edit-js').value = tag?.js || '';

    const jsEnabled = Boolean(tag?.jsEnabled);
    setTagModalJsToggle(jsEnabled);

    const modal = document.getElementById('tag-editor-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    previewTagInModal();
}

function setTagModalJsToggle(enabled) {
    const btn = document.getElementById('tag-edit-js-toggle');
    const knob = document.getElementById('tag-edit-js-knob');
    const wrap = document.getElementById('tag-edit-js-wrapper');
    btn.setAttribute('aria-checked', String(enabled));
    btn.classList.toggle('bg-amber-600', enabled);
    btn.classList.toggle('bg-slate-700', !enabled);
    knob.classList.toggle('translate-x-5', enabled);
    wrap.classList.toggle('hidden', !enabled);
}

function previewTagInModal() {
    const html = document.getElementById('tag-edit-html').value;
    const css = document.getElementById('tag-edit-css').value;
    const jsEnabled = document.getElementById('tag-edit-js-toggle').getAttribute('aria-checked') === 'true';
    const js = document.getElementById('tag-edit-js').value;
    const sampleArgs = document.getElementById('tag-preview-sample-args').value.split('|').map(s => s.trim());

    const tempId = 'preview_temp_tag';
    const renderedHtml = html.replace(/\{\{\s*(\d+)\s*\}\}/g, (_, idxStr) => escapeHtml(sampleArgs[parseInt(idxStr, 10) - 1] ?? ''));
    const scopedCss = scopeCssRules(css, `[data-preview-tag="${tempId}"]`);

    const previewBox = document.getElementById('tag-modal-preview-box');
    previewBox.innerHTML = `<style>${scopedCss}</style><div data-preview-tag="${tempId}">${renderedHtml}</div>`;

    if (jsEnabled && js.trim()) {
        try {
            const node = previewBox.querySelector(`[data-preview-tag="${tempId}"]`);
            const fn = new Function('el', 'params', js);
            fn(node, sampleArgs);
        } catch (e) {
            previewBox.innerHTML += `<p class="text-[11px] text-red-400 mt-1">JS Error: ${escapeHtml(e.message)}</p>`;
        }
    }
}

// ==========================================
// 3. แท็บความจำ 3 ชั้น
// ==========================================
function renderMemoryTab() {
    const char = getActiveCharacter();
    if (!char) return;
    ensureCharSubStates(char.id);
    const mem = state.memoryByChar[char.id];

    updateMemoryCapacityGauges();

    const autoBtn = document.getElementById('toggle-auto-summarize');
    const autoKnob = document.getElementById('toggle-auto-summarize-knob');
    const isAuto = mem.autoSummarize !== false;
    autoBtn.setAttribute('aria-checked', String(isAuto));
    autoBtn.classList.toggle('bg-indigo-600', isAuto);
    autoBtn.classList.toggle('bg-slate-700', !isAuto);
    autoKnob.classList.toggle('translate-x-5', isAuto);

    const rangeInfo = getUnsummarizedRangeInfo(char.id);
    const unseenBar = document.getElementById('unseen-messages-bar');
    const unseenText = document.getElementById('unseen-messages-text');
    if (rangeInfo.hasUnsummarized && rangeInfo.startIdx < rangeInfo.visibleStartIdx) {
        const blindCount = Math.min(rangeInfo.endIdx, rangeInfo.visibleStartIdx - 1) - rangeInfo.startIdx + 1;
        if (blindCount > 0) {
            unseenBar.classList.remove('hidden');
            unseenText.textContent = `👁️‍🗨️ มี ${blindCount} ข้อความเก่า (#${rangeInfo.startIdx}–#${rangeInfo.startIdx + blindCount - 1}) ที่หลุดระยะอ่านและยังไม่สรุป`;
        } else {
            unseenBar.classList.add('hidden');
        }
    } else {
        unseenBar.classList.add('hidden');
    }

    const errBanner = document.getElementById('summary-error-banner');
    const errReason = document.getElementById('summary-error-reason');
    if (mem.summaryError) {
        errBanner.classList.remove('hidden');
        errReason.textContent = `สาเหตุ: ${mem.summaryError}`;
    } else {
        errBanner.classList.add('hidden');
    }

    const arcsEl = document.getElementById('memory-arcs-list');
    if (!mem.arcs || mem.arcs.length === 0) {
        arcsEl.innerHTML = `<p class="text-xs text-slate-500 py-2">ยังไม่มีเรื่องย่อระดับภาค (จะรวมอัตโนมัติเมื่อสะสมบทครบ 7 บท หรือกด "รวมเป็นภาคตอนนี้")</p>`;
    } else {
        arcsEl.innerHTML = mem.arcs.map((arc, idx) => `
            <div class="p-3 bg-violet-950/25 border border-violet-700/40 rounded-2xl space-y-1.5">
                <div class="flex items-center justify-between gap-2">
                    <span class="px-2 py-0.5 bg-violet-900/70 text-violet-200 rounded-md text-[11px] font-medium">ภาคที่ ${idx + 1} • ข้อความที่ #${arc.startMsgIndex}–#${arc.endMsgIndex}</span>
                    <div class="flex gap-1">
                        <button type="button" data-edit-arc="${arc.id}" class="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-[11px]">แก้</button>
                        <button type="button" data-del-arc="${arc.id}" class="px-2 py-1 bg-red-950/70 hover:bg-red-900 text-red-300 rounded-lg text-[11px]">ลบ</button>
                    </div>
                </div>
                <p class="font-display font-semibold text-sm text-violet-200">${escapeHtml(arc.title)}</p>
                <p class="text-xs text-slate-300 leading-relaxed whitespace-pre-line">${escapeHtml(arc.summary)}</p>
            </div>
        `).join('');
    }

    const chapsEl = document.getElementById('memory-chapters-list');
    if (!mem.chapters || mem.chapters.length === 0) {
        chapsEl.innerHTML = `<p class="text-xs text-slate-500 py-2">ยังไม่มีบทที่สรุปไว้ ระบบจะเริ่มสรุปอัตโนมัติเมื่อข้อความเก่าใกล้หลุดระยะอ่าน</p>`;
    } else {
        chapsEl.innerHTML = mem.chapters.map((ch, idx) => `
            <div class="p-3 bg-slate-800/60 border border-slate-700/80 rounded-2xl space-y-1.5">
                <div class="flex items-center justify-between gap-2">
                    <span class="px-2 py-0.5 bg-indigo-950 text-indigo-300 border border-indigo-800/60 rounded-md text-[11px] font-medium">บทที่ ${idx + 1} • ข้อความที่ #${ch.startMsgIndex}–#${ch.endMsgIndex}</span>
                    <div class="flex gap-1">
                        <button type="button" data-edit-chap="${ch.id}" class="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-[11px]">แก้</button>
                        <button type="button" data-del-chap="${ch.id}" class="px-2 py-1 bg-red-950/70 hover:bg-red-900 text-red-300 rounded-lg text-[11px]">ลบ</button>
                    </div>
                </div>
                <p class="font-display font-semibold text-sm text-slate-100">${escapeHtml(ch.title)}</p>
                <p class="text-xs text-slate-300 leading-relaxed whitespace-pre-line">${escapeHtml(ch.summary)}</p>
            </div>
        `).join('');
    }

    const factsContainer = document.getElementById('memory-facts-container');
    factsContainer.innerHTML = FACT_CATEGORIES.map(cat => {
        const items = (mem.facts || []).filter(f => f.category === cat);
        if (items.length === 0) return '';
        return `<div class="p-2.5 bg-slate-800/40 border border-slate-800 rounded-xl space-y-1.5">
            <div class="flex items-center justify-between">
                <span class="text-xs font-semibold text-emerald-300">${escapeHtml(cat)}</span>
                <span class="text-[10px] text-slate-400">${items.length} / ${MAX_FACTS_PER_CATEGORY} ข้อ</span>
            </div>
            <div class="space-y-1.5">
                ${items.map(f => `
                    <div class="flex items-start justify-between gap-2 bg-slate-900/80 p-2 rounded-lg border border-slate-800/90">
                        <p class="text-xs text-slate-200 leading-relaxed flex-1 min-w-0 break-words">• ${escapeHtml(f.text)}</p>
                        <div class="flex items-center gap-1 shrink-0">
                            <button type="button" data-archive-fact="${f.id}" title="ย้ายเข้าคลังความจำที่จบแล้ว" class="px-1.5 py-0.5 bg-slate-800 hover:bg-slate-700 text-amber-300 rounded text-[10px]">จบแล้ว</button>
                            <button type="button" data-edit-fact="${f.id}" class="px-1.5 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px]">แก้</button>
                            <button type="button" data-del-fact="${f.id}" class="px-1.5 py-0.5 bg-red-950/70 hover:bg-red-900 text-red-300 rounded text-[10px]">ลบ</button>
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>`;
    }).join('') || `<p class="text-xs text-slate-500 text-center py-2">ยังไม่มีข้อเท็จจริงสำคัญที่บันทึกไว้</p>`;

    document.getElementById('archived-facts-count').textContent = String((mem.archivedFacts || []).length);
    const archList = document.getElementById('archived-facts-list');
    archList.innerHTML = (mem.archivedFacts || []).length === 0
        ? `<p class="text-[11px] text-slate-500">ยังไม่มีรายการที่พับเก็บ</p>`
        : (mem.archivedFacts || []).map(f => `
            <div class="flex items-start justify-between gap-2 bg-slate-950/80 p-2 rounded-lg border border-slate-800">
                <p class="text-[11px] text-slate-400 flex-1 min-w-0 break-words"><span class="text-slate-500">[${escapeHtml(f.category)}]</span> ${escapeHtml(f.text)}</p>
                <div class="flex gap-1 shrink-0">
                    <button type="button" data-restore-fact="${f.id}" class="px-1.5 py-0.5 bg-slate-800 hover:bg-slate-700 text-emerald-300 rounded text-[10px]">ดึงกลับ</button>
                    <button type="button" data-del-archived-fact="${f.id}" class="px-1.5 py-0.5 bg-red-950/70 hover:bg-red-900 text-red-300 rounded text-[10px]">ลบ</button>
                </div>
            </div>
        `).join('');

    bindMemoryActionEvents();
}

function bindMemoryActionEvents() {
    const char = getActiveCharacter();
    if (!char) return;
    const mem = state.memoryByChar[char.id];

    document.querySelectorAll('[data-edit-arc]').forEach(btn => {
        btn.onclick = async () => {
            const id = btn.getAttribute('data-edit-arc');
            const arc = mem.arcs.find(a => a.id === id);
            if (!arc) return;
            const res = await openCustomModal({
                title: 'แก้ไขเรื่องย่อระดับภาค',
                showInput: true,
                inputValue: arc.title,
                showTextarea: true,
                textareaValue: arc.summary,
                confirmText: 'บันทึก'
            });
            if (!res?.confirmed) return;
            arc.title = res.inputValue.trim() || arc.title;
            arc.summary = res.textareaValue.trim() || arc.summary;
            renderMemoryTab();
            await saveCharMemoryAndLore(char.id);
        };
    });

    document.querySelectorAll('[data-del-arc]').forEach(btn => {
        btn.onclick = async () => {
            const id = btn.getAttribute('data-del-arc');
            mem.arcs = mem.arcs.filter(a => a.id !== id);
            renderMemoryTab();
            await saveCharMemoryAndLore(char.id);
        };
    });

    document.querySelectorAll('[data-edit-chap]').forEach(btn => {
        btn.onclick = async () => {
            const id = btn.getAttribute('data-edit-chap');
            const ch = mem.chapters.find(c => c.id === id);
            if (!ch) return;
            const res = await openCustomModal({
                title: 'แก้ไขเรื่องย่อเป็นบท',
                showInput: true,
                inputValue: ch.title,
                showTextarea: true,
                textareaValue: ch.summary,
                confirmText: 'บันทึก'
            });
            if (!res?.confirmed) return;
            ch.title = res.inputValue.trim() || ch.title;
            ch.summary = res.textareaValue.trim() || ch.summary;
            renderMemoryTab();
            await saveCharMemoryAndLore(char.id);
        };
    });

    document.querySelectorAll('[data-del-chap]').forEach(btn => {
        btn.onclick = async () => {
            const id = btn.getAttribute('data-del-chap');
            mem.chapters = mem.chapters.filter(c => c.id !== id);
            renderMemoryTab();
            await saveCharMemoryAndLore(char.id);
        };
    });

    document.querySelectorAll('[data-archive-fact]').forEach(btn => {
        btn.onclick = async () => {
            const id = btn.getAttribute('data-archive-fact');
            const idx = mem.facts.findIndex(f => f.id === id);
            if (idx === -1) return;
            const [moved] = mem.facts.splice(idx, 1);
            mem.archivedFacts.unshift({ ...moved, archivedAt: Date.now() });
            renderMemoryTab();
            await saveCharMemoryAndLore(char.id);
            showToast('🗄️ ย้ายเข้าคลังความจำที่จบแล้ว');
        };
    });

    document.querySelectorAll('[data-edit-fact]').forEach(btn => {
        btn.onclick = async () => {
            const id = btn.getAttribute('data-edit-fact');
            const f = mem.facts.find(x => x.id === id);
            if (!f) return;
            const res = await openCustomModal({
                title: 'แก้ไขข้อเท็จจริงสำคัญ',
                selectOptions: FACT_CATEGORIES.map(c => ({ value: c, label: c })),
                selectValue: f.category,
                showTextarea: true,
                textareaValue: f.text,
                confirmText: 'บันทึก'
            });
            if (!res?.confirmed) return;
            f.category = res.selectValue;
            f.text = res.textareaValue.trim() || f.text;
            enforceActiveFactsLimits(mem);
            renderMemoryTab();
            await saveCharMemoryAndLore(char.id);
        };
    });

    document.querySelectorAll('[data-del-fact]').forEach(btn => {
        btn.onclick = async () => {
            const id = btn.getAttribute('data-del-fact');
            mem.facts = mem.facts.filter(f => f.id !== id);
            renderMemoryTab();
            await saveCharMemoryAndLore(char.id);
        };
    });

    document.querySelectorAll('[data-restore-fact]').forEach(btn => {
        btn.onclick = async () => {
            const id = btn.getAttribute('data-restore-fact');
            const idx = mem.archivedFacts.findIndex(f => f.id === id);
            if (idx === -1) return;
            const [restored] = mem.archivedFacts.splice(idx, 1);
            delete restored.resolved;
            mem.facts.push(restored);
            enforceActiveFactsLimits(mem);
            renderMemoryTab();
            await saveCharMemoryAndLore(char.id);
            showToast('♻️ ดึงกลับเข้าความจำหลักแล้ว');
        };
    });

    document.querySelectorAll('[data-del-archived-fact]').forEach(btn => {
        btn.onclick = async () => {
            const id = btn.getAttribute('data-del-archived-fact');
            mem.archivedFacts = mem.archivedFacts.filter(f => f.id !== id);
            renderMemoryTab();
            await saveCharMemoryAndLore(char.id);
        };
    });
}

// ==========================================
// 4. แท็บคลังเรื่อง (Lorebook)
// ==========================================
function renderLorebookTab() {
    const char = getActiveCharacter();
    if (!char) return;
    ensureCharSubStates(char.id);
    const entries = state.lorebookByChar[char.id] || [];
    const query = (document.getElementById('lorebook-search')?.value || '').trim().toLowerCase();

    const quotaText = document.getElementById('lorebook-quota-text');
    if (quotaText) {
        quotaText.textContent = `ส่งรอบล่าสุด: ${state.lastLorebookStats.sentCount} รายการ (${state.lastLorebookStats.charsUsed.toLocaleString()} / ${MAX_LOREBOOK_CHARS.toLocaleString()} ตัวอักษร)`;
    }

    const filtered = entries.filter(item => {
        if (!query) return true;
        return (item.title || '').toLowerCase().includes(query)
            || (item.keywords || '').toLowerCase().includes(query)
            || (item.content || '').toLowerCase().includes(query);
    });

    const listEl = document.getElementById('lorebook-list');
    if (filtered.length === 0) {
        listEl.innerHTML = `<p class="text-xs text-slate-500 text-center py-6">ไม่พบรายการคลังเรื่อง</p>`;
        return;
    }

    listEl.innerHTML = filtered.map(item => {
        const isSent = state.lastLorebookStats.sentIds.includes(item.id);
        const isOverflow = state.lastLorebookStats.overflowIds.includes(item.id);
        const isEnabled = item.enabled !== false;

        return `<div class="p-3 bg-slate-800/60 border border-slate-700/80 rounded-2xl space-y-2 min-w-0">
            <div class="flex items-start justify-between gap-2 min-w-0">
                <div class="min-w-0 flex-1">
                    <div class="flex flex-wrap items-center gap-1.5">
                        <span class="font-display font-semibold text-sm text-slate-100 truncate">${escapeHtml(item.title)}</span>
                        ${item.alwaysSend ? '<span class="px-1.5 py-0.5 bg-indigo-950 text-indigo-300 border border-indigo-700/60 rounded text-[10px]">ส่งทุกครั้ง</span>' : ''}
                        ${isSent ? '<span class="px-1.5 py-0.5 bg-emerald-950 text-emerald-300 border border-emerald-700/60 rounded text-[10px]">✅ ส่งไปรอบล่าสุด</span>' : ''}
                        ${isOverflow ? '<span class="px-1.5 py-0.5 bg-amber-950 text-amber-300 border border-amber-700/60 rounded text-[10px]">⚠️ เกินเพดาน 6,000 ตัวอักษร</span>' : ''}
                    </div>
                    <p class="text-[11px] text-indigo-300/90 truncate mt-0.5">🔑 ${escapeHtml(item.keywords || '-')}</p>
                </div>
                <button type="button" data-toggle-lore="${item.id}" role="switch" aria-checked="${isEnabled}" class="w-11 h-6 rounded-full ${isEnabled ? 'bg-indigo-600' : 'bg-slate-700'} p-0.5 transition-colors flex items-center shrink-0">
                    <span class="w-5 h-5 rounded-full bg-white shadow transform ${isEnabled ? 'translate-x-5' : 'translate-x-0'} transition-transform"></span>
                </button>
            </div>
            <p class="text-xs text-slate-300 line-clamp-3 leading-relaxed">${escapeHtml(item.content)}</p>
            <div class="flex justify-end gap-1.5">
                <button type="button" data-edit-lore="${item.id}" class="px-2.5 py-1 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-lg text-xs">แก้ไข</button>
                <button type="button" data-del-lore="${item.id}" class="px-2.5 py-1 bg-red-950/70 hover:bg-red-900 text-red-300 rounded-lg text-xs">ลบ</button>
            </div>
        </div>`;
    }).join('');

    listEl.querySelectorAll('[data-toggle-lore]').forEach(btn => {
        btn.onclick = async () => {
            const id = btn.getAttribute('data-toggle-lore');
            const item = entries.find(x => x.id === id);
            if (!item) return;
            item.enabled = item.enabled === false;
            renderLorebookTab();
            await saveCharMemoryAndLore(char.id);
        };
    });

    listEl.querySelectorAll('[data-edit-lore]').forEach(btn => {
        btn.onclick = async () => {
            const id = btn.getAttribute('data-edit-lore');
            const item = entries.find(x => x.id === id);
            if (item) openLorebookEditorModal(item);
        };
    });

    listEl.querySelectorAll('[data-del-lore]').forEach(btn => {
        btn.onclick = async () => {
            const id = btn.getAttribute('data-del-lore');
            state.lorebookByChar[char.id] = entries.filter(x => x.id !== id);
            renderLorebookTab();
            await saveCharMemoryAndLore(char.id);
        };
    });
}

async function openLorebookEditorModal(item = null) {
    const char = getActiveCharacter();
    if (!char) return;
    const res = await openCustomModal({
        title: item ? 'แก้ไขรายการคลังเรื่อง' : 'เพิ่มรายการคลังเรื่อง',
        dynamicHtml: `
            <div class="space-y-2.5">
                <div>
                    <label class="block text-xs text-slate-400 mb-1">ชื่อหัวข้อ</label>
                    <input id="lb-modal-title" type="text" value="${escapeHtml(item?.title || '')}" placeholder="เช่น ตระกูลอัศวราช, กฎเวทมนตร์..." class="w-full bg-slate-800 border border-slate-700 rounded-xl p-2.5 text-slate-100">
                </div>
                <div>
                    <label class="block text-xs text-slate-400 mb-1">คีย์เวิร์ด (คั่นด้วยจุลภาค , )</label>
                    <input id="lb-modal-keywords" type="text" value="${escapeHtml(item?.keywords || '')}" placeholder="เช่น อัศวราช, วังหลวง, ตราประทับ" class="w-full bg-slate-800 border border-slate-700 rounded-xl p-2.5 text-slate-100">
                </div>
                <div>
                    <label class="block text-xs text-slate-400 mb-1">เนื้อหาข้อมูล</label>
                    <textarea id="lb-modal-content" rows="4" placeholder="รายละเอียดที่ต้องการให้ AI รู้เมื่อเจอคีย์เวิร์ดนี้..." class="w-full bg-slate-800 border border-slate-700 rounded-xl p-2.5 text-slate-100">${escapeHtml(item?.content || '')}</textarea>
                </div>
                <label class="flex items-center gap-2 text-xs text-slate-300 cursor-pointer pt-1">
                    <input id="lb-modal-always" type="checkbox" ${item?.alwaysSend ? 'checked' : ''} class="w-4 h-4 rounded accent-indigo-600">
                    <span>ส่งทุกครั้ง (ไม่ต้องรอคีย์เวิร์ด)</span>
                </label>
            </div>
        `,
        confirmText: 'บันทึก'
    });
    if (!res?.confirmed) return;

    const title = res.dynBody.querySelector('#lb-modal-title')?.value.trim();
    const keywords = res.dynBody.querySelector('#lb-modal-keywords')?.value.trim();
    const content = res.dynBody.querySelector('#lb-modal-content')?.value.trim();
    const alwaysSend = Boolean(res.dynBody.querySelector('#lb-modal-always')?.checked);

    if (!title || !content) {
        showToast('⚠️ กรุณากรอกชื่อหัวข้อและเนื้อหา');
        return;
    }

    if (item) {
        item.title = title;
        item.keywords = keywords;
        item.content = content;
        item.alwaysSend = alwaysSend;
    } else {
        state.lorebookByChar[char.id].unshift({
            id: generateId('lb'),
            title,
            keywords,
            content,
            alwaysSend,
            enabled: true
        });
    }
    renderLorebookTab();
    await saveCharMemoryAndLore(char.id);
    showToast('💾 บันทึกคลังเรื่องแล้ว');
}

// ==========================================
// 5. สร้างคำตอบ AI และแสดงผลแชท
// ==========================================
async function generateAssistantReply({ isContinueMode = false, userPromptHint = '' } = {}) {
    const char = getActiveCharacter();
    if (!char || state.isGenerating) return;
    ensureCharSubStates(char.id);

    state.isGenerating = true;
    state.skipTypewriter = false;
    hideErrorBanner();

    const sendBtn = document.getElementById('btn-send-msg');
    const skipBtn = document.getElementById('btn-skip-stream');
    if (sendBtn) sendBtn.disabled = true;
    if (skipBtn) skipBtn.classList.remove('hidden');

    const chatObj = state.chatsByChar[char.id];
    const { messages: visibleMsgs, visibleStartIdx } = getVisibleHistorySlice(char.id);
    state.lastOldestMsgSent = visibleMsgs.length > 0 ? `#${visibleStartIdx}` : '-';

    const sysPrompt = buildSystemPromptForChat(char, userPromptHint, isContinueMode);

    const contents = visibleMsgs.map(m => ({
        role: m.role === 'user' ? 'user' : 'model',
        parts: [{ text: m.content }]
    }));

    const userName = (state.userProfile?.name || 'ผู้เล่น').trim() || 'ผู้เล่น';
    const anchorInstruction = isContinueMode
        ? `\n\n[คำสั่งกำกับจังหวะ: ผู้เล่นกด "เขียนต่อ" ให้ตัวละครฝั่ง AI ในฉากปัจจุบันพูดหรือขยับเหตุการณ์ต่อไปอีก 1 จังหวะในสถานที่เดิม ห้ามเขียนการกระทำ สีหน้า ความคิด บทพูด หรือย้ายสถานที่แทน "${userName}" เด็ดขาด]`
        : `\n\n[คำสั่งกำกับจังหวะ: เล่าเฉพาะปฏิกิริยา บทพูด และบรรยากาศของฝั่งตัวละคร AI ในสถานที่ปัจจุบัน ห้ามเขียนการกระทำ สีหน้า ความคิด บทพูด หรือพา "${userName}" เดินย้ายฉากแทนผู้เล่นเด็ดขาด แล้วหยุดส่งจังหวะให้ "${userName}" ตอบเอง]`;

    if (isContinueMode || contents.length === 0 || contents[contents.length - 1].role === 'model') {
        contents.push({
            role: 'user',
            parts: [{ text: isContinueMode
                ? `ดำเนินเนื้อเรื่องของตัวละครฝั่ง AI ในฉากปัจจุบันต่อไปอีก 1 จังหวะ${anchorInstruction}`
                : `เริ่มเปิดฉากและดำเนินเรื่องตามสถานการณ์เริ่มต้น${anchorInstruction}` }]
        });
    } else {
        const lastTurn = contents[contents.length - 1];
        lastTurn.parts = [{ text: `${lastTurn.parts[0].text}${anchorInstruction}` }];
    }

    const targetSessionId = getActiveSessionId(char);
    const tempMsgId = generateId('msg');
    chatObj.messages.push({
        id: tempMsgId,
        role: 'model',
        content: '',
        isStreamingPlaceholder: true,
        timestamp: Date.now()
    });
    renderChatMessages(true);

    try {
        const rawReply = await callGeminiAPI(contents, sysPrompt, 0.85, {
            onModelSwitched: () => {
                renderProfileAndSettingsTabs();
                saveGlobalMeta();
            }
        });
        const parsed = parseAndApplyAiStructuredBlocks(rawReply, char);

        const sessObj = state.sessionsByChar[char.id]?.[targetSessionId];
        if (sessObj) {
            sessObj.turnCounter = (sessObj.turnCounter || 0) + 1;
            char.director.turnCounter = sessObj.turnCounter;
            if (char.statusConfig?.elsewhereEnabled) {
                sessObj.elsewhereTurnCounter = (sessObj.elsewhereTurnCounter || 0) + 1;
                char.statusConfig.elsewhereTurnCounter = sessObj.elsewhereTurnCounter;
            }
        } else {
            char.director.turnCounter = (char.director.turnCounter || 0) + 1;
            if (char.statusConfig?.elsewhereEnabled) {
                char.statusConfig.elsewhereTurnCounter = (char.statusConfig.elsewhereTurnCounter || 0) + 1;
            }
        }

        const idx = chatObj.messages.findIndex(m => m.id === tempMsgId);
        const finalMsg = {
            id: tempMsgId,
            role: 'model',
            content: parsed.cleanText,
            sceneSnapshot: parsed.sceneSnapshot,
            statusSnapshot: parsed.statusSnapshot,
            statusDiff: parsed.statusDiff,
            elsewhereData: parsed.elsewhereData,
            timestamp: Date.now()
        };
        if (idx !== -1) chatObj.messages[idx] = finalMsg;
        else chatObj.messages.push(finalMsg);

        renderChatMessages(true);
        renderStatusTab();
        renderSessionLists();
        updateContextInfoBar();
        await Promise.all([saveChatChunks(char.id, targetSessionId), saveGlobalMeta()]);

        checkAndRunAutoSummarize(char.id, { onRendered: renderMemoryTab });
    } catch (err) {
        chatObj.messages = chatObj.messages.filter(m => m.id !== tempMsgId);
        renderChatMessages(false);
        showErrorBanner('ไม่สามารถสร้างคำตอบจาก AI ได้', err.message || String(err));
    } finally {
        state.isGenerating = false;
        if (sendBtn) sendBtn.disabled = false;
        if (skipBtn) skipBtn.classList.add('hidden');
        updateContextInfoBar();
    }
}

function updateContextInfoBar() {
    const char = getActiveCharacter();
    const infoText = document.getElementById('context-stats-text');
    const debugOldest = document.getElementById('debug-oldest-msg-info');
    if (!char || !infoText) return;

    const mem = state.memoryByChar[char.id] || { arcs: [], chapters: [], facts: [] };
    const { visibleStartIdx, totalMessages } = getVisibleHistorySlice(char.id);
    const oldestLabel = totalMessages > 0 ? `#${visibleStartIdx}` : '-';
    state.lastOldestMsgSent = oldestLabel;

    infoText.textContent = `ความจำ: ${(mem.arcs || []).length} ภาค, ${(mem.chapters || []).length} บท, ${(mem.facts || []).length} ข้อ | เก่าสุดที่อ่าน: ${oldestLabel}`;
    if (debugOldest) {
        debugOldest.innerHTML = `<strong class="text-slate-300">ข้อความเก่าสุดที่ส่งล่าสุด:</strong> ${oldestLabel}`;
    }
    updateMemoryCapacityGauges();
}

function renderChatMessages(scrollToBottom = false) {
    const container = document.getElementById('chat-messages');
    const emptyPrompt = document.getElementById('empty-chat-prompt');
    const noCharPrompt = document.getElementById('no-character-prompt');
    const char = getActiveCharacter();

    if (!char) {
        container.innerHTML = '';
        emptyPrompt.classList.add('hidden');
        emptyPrompt.classList.remove('flex');
        noCharPrompt.classList.remove('hidden');
        noCharPrompt.classList.add('flex');
        return;
    }

    noCharPrompt.classList.add('hidden');
    noCharPrompt.classList.remove('flex');

    ensureCharSubStates(char.id);
    const msgs = state.chatsByChar[char.id]?.messages || [];

    if (msgs.length === 0) {
        container.innerHTML = '';
        emptyPrompt.classList.remove('hidden');
        emptyPrompt.classList.add('flex');
        updateContextInfoBar();
        return;
    }

    emptyPrompt.classList.add('hidden');
    emptyPrompt.classList.remove('flex');

    const userName = state.userProfile?.name || 'ผู้เล่น';
    const charAvatar = char.avatar || 'https://placehold.co/100x100/1e293b/94a3b8?text=AI';

    let lastModelIdx = -1;
    for (let i = msgs.length - 1; i >= 0; i--) {
        if (msgs[i].role === 'model' && !msgs[i].isStreamingPlaceholder) {
            lastModelIdx = i;
            break;
        }
    }

    container.innerHTML = msgs.map((m, idx) => {
        const msgNum = idx + 1;
        if (m.role === 'user') {
            const isLastUser = idx === msgs.length - 1 && !state.isGenerating;
            return `<div class="max-w-3xl mx-auto flex flex-col items-end space-y-1">
                <div class="flex items-center gap-1.5 text-[11px] text-slate-400 px-1">
                    <span>#${msgNum}</span>
                    <span class="font-medium text-emerald-300">${escapeHtml(userName)}</span>
                </div>
                <div class="bg-indigo-600/25 border border-indigo-500/40 rounded-2xl rounded-tr-sm px-4 py-3 text-sm sm:text-base max-w-[92%] sm:max-w-[82%] shadow-xs">
                    ${formatRoleplayText(m.content, false)}
                </div>
                <div class="flex items-center gap-1.5 px-1">
                    ${isLastUser ? `<button type="button" id="btn-retry-user-last" class="px-2.5 py-1 bg-indigo-950/90 hover:bg-indigo-900 text-indigo-200 rounded-lg text-[11px] border border-indigo-700/60 font-medium transition">🔄 ให้ AI ตอบใหม่</button>` : ''}
                    <button type="button" data-msg-edit="${m.id}" class="px-2 py-1 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 rounded-lg text-[11px] border border-slate-800 transition">แก้ไข</button>
                    <button type="button" data-msg-del="${m.id}" class="px-2 py-1 bg-slate-900 hover:bg-red-950 text-slate-400 hover:text-red-300 rounded-lg text-[11px] border border-slate-800 transition">ลบ</button>
                </div>
            </div>`;
        }

        if (m.isStreamingPlaceholder) {
            return `<div class="max-w-3xl mx-auto flex items-start gap-2.5">
                <img src="${escapeHtml(charAvatar)}" onerror="this.src='https://placehold.co/100x100/1e293b/94a3b8?text=AI'" class="w-8 h-8 rounded-full object-cover border border-slate-700 shrink-0 mt-1">
                <div class="flex-1 bg-slate-900/90 border border-slate-800 rounded-2xl p-4 text-sm text-indigo-300 animate-pulse">
                    ✨ กำลังเรียบเรียงเหตุการณ์และบทสนทนา...
                </div>
            </div>`;
        }

        const isLastModel = idx === lastModelIdx;
        const sceneHtml = renderTopSceneBox(m.sceneSnapshot, isLastModel);
        const statusHtml = renderBottomStatusBox(m.statusDiff, m.statusSnapshot, char);
        const elsewhereHtml = renderElsewhereBox(m.elsewhereData);

        return `<div class="max-w-3xl mx-auto flex items-start gap-2.5 sm:gap-3">
            <img src="${escapeHtml(charAvatar)}" onerror="this.src='https://placehold.co/100x100/1e293b/94a3b8?text=AI'" class="w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover border border-slate-700 shrink-0 mt-1">
            <div class="flex-1 min-w-0 space-y-1.5">
                <div class="flex items-center gap-2 text-xs text-slate-400">
                    <span class="font-display font-semibold text-indigo-300">${escapeHtml(char.name)}</span>
                    <span class="text-[11px] text-slate-500">#${msgNum}</span>
                </div>
                <div class="bg-slate-900/85 border border-slate-800/90 rounded-2xl rounded-tl-sm p-3.5 sm:p-4 text-sm sm:text-[15.5px] shadow-sm">
                    ${sceneHtml}
                    ${formatRoleplayText(m.content, true)}
                    ${elsewhereHtml}
                    ${statusHtml}
                </div>
                <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <button type="button" data-msg-edit="${m.id}" class="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-slate-300 rounded-lg text-xs border border-slate-800 transition">แก้ไข</button>
                    <button type="button" data-msg-del="${m.id}" class="px-2.5 py-1 bg-slate-900 hover:bg-red-950 text-slate-300 hover:text-red-300 rounded-lg text-xs border border-slate-800 transition">ลบ</button>
                    ${isLastModel ? `
                        <button type="button" id="btn-regenerate-last" class="px-2.5 py-1 bg-indigo-950/80 hover:bg-indigo-900 text-indigo-200 rounded-lg text-xs border border-indigo-700/60 transition">🔄 สุ่มใหม่</button>
                        <button type="button" id="btn-continue-story" class="px-2.5 py-1 bg-emerald-950/80 hover:bg-emerald-900 text-emerald-200 rounded-lg text-xs border border-emerald-700/60 transition">✍️ เขียนต่อ</button>
                    ` : ''}
                </div>
            </div>
        </div>`;
    }).join('');

    executeScopedScripts(container);
    bindChatMessageEvents();
    updateContextInfoBar();

    if (scrollToBottom) {
        container.scrollTop = container.scrollHeight;
    }
}

function bindChatMessageEvents() {
    const container = document.getElementById('chat-messages');
    const char = getActiveCharacter();
    if (!container || !char) return;
    const chatObj = state.chatsByChar[char.id];

    container.querySelectorAll('[data-msg-edit]').forEach(btn => {
        btn.onclick = async () => {
            const id = btn.getAttribute('data-msg-edit');
            const msg = chatObj.messages.find(m => m.id === id);
            if (!msg) return;
            const res = await openCustomModal({
                title: 'แก้ไขข้อความ',
                showTextarea: true,
                textareaValue: msg.content,
                confirmText: 'บันทึกการแก้ไข'
            });
            if (!res?.confirmed) return;
            msg.content = res.textareaValue.trim();
            renderChatMessages(false);
            await saveChatChunks(char.id);
            showToast('💾 แก้ไขข้อความแล้ว');
        };
    });

    container.querySelectorAll('[data-msg-del]').forEach(btn => {
        btn.onclick = async () => {
            const id = btn.getAttribute('data-msg-del');
            const res = await openCustomModal({
                title: 'ลบข้อความนี้?',
                desc: 'คุณต้องการลบข้อความนี้ออกจากประวัติการสนทนาใช่หรือไม่?',
                confirmText: 'ลบข้อความ'
            });
            if (!res?.confirmed) return;
            chatObj.messages = chatObj.messages.filter(m => m.id !== id);
            renderChatMessages(false);
            renderSessionLists();
            await saveChatChunks(char.id);
            showToast('🗑️ ลบข้อความแล้ว');
        };
    });

    const retryUserBtn = document.getElementById('btn-retry-user-last');
    if (retryUserBtn) {
        retryUserBtn.onclick = async () => {
            if (state.isGenerating) return;
            const lastUser = chatObj.messages[chatObj.messages.length - 1];
            await generateAssistantReply({
                isContinueMode: !lastUser || lastUser.role !== 'user',
                userPromptHint: lastUser?.content || ''
            });
        };
    }

    const regenBtn = document.getElementById('btn-regenerate-last');
    if (regenBtn) {
        regenBtn.onclick = async () => {
            if (state.isGenerating) return;
            while (chatObj.messages.length > 0 && chatObj.messages[chatObj.messages.length - 1].role === 'model') {
                chatObj.messages.pop();
            }
            let prevModel = null;
            for (let i = chatObj.messages.length - 1; i >= 0; i--) {
                if (chatObj.messages[i].role === 'model') {
                    prevModel = chatObj.messages[i];
                    break;
                }
            }
            if (prevModel?.sceneSnapshot) {
                chatObj.currentScene = JSON.parse(JSON.stringify(prevModel.sceneSnapshot));
            } else {
                chatObj.currentScene = JSON.parse(JSON.stringify(char.sceneConfig));
            }
            if (prevModel?.statusSnapshot) {
                chatObj.currentStatus = JSON.parse(JSON.stringify(prevModel.statusSnapshot));
            } else {
                chatObj.currentStatus = createInitialStatusSnapshot(char.statusConfig);
            }

            const lastUser = chatObj.messages[chatObj.messages.length - 1];
            await generateAssistantReply({
                isContinueMode: !lastUser || lastUser.role !== 'user',
                userPromptHint: lastUser?.content || ''
            });
        };
    }

    const contBtn = document.getElementById('btn-continue-story');
    if (contBtn) {
        contBtn.onclick = async () => {
            if (state.isGenerating) return;
            await generateAssistantReply({ isContinueMode: true, userPromptHint: '' });
        };
    }

    container.querySelectorAll('[data-show-full-status]').forEach(btn => {
        btn.onclick = () => {
            const st = chatObj.currentStatus || createInitialStatusSnapshot(char.statusConfig);
            const cfg = char.statusConfig || {};
            const lines = [];
            if (cfg.charEnabled && st.charStats?.length) {
                lines.push(`🎭 สถานะของ ${char.name}:`);
                st.charStats.forEach(s => lines.push(`  • ${s.label}: ${s.value}`));
            }
            if (cfg.playerEnabled && st.playerStats?.length) {
                lines.push(`\n🧭 สถานะของผู้เล่น:`);
                st.playerStats.forEach(s => lines.push(`  • ${s.label}: ${s.value}`));
            }
            if (cfg.affectionEnabled && st.affections?.length) {
                const presentSet = new Set((st.lastPresentNames || []).map(n => n.toLowerCase()));
                lines.push(`\n💗 มาตรวัดใจ (สะสมทั้งหมด):`);
                st.affections.forEach(a => {
                    const inSceneTag = presentSet.size > 0
                        ? (Array.from(presentSet).some(p => p.includes(a.name.toLowerCase()) || a.name.toLowerCase().includes(p)) ? ' [อยู่ในฉาก]' : ' [นอกฉาก]')
                        : '';
                    lines.push(`  • ${a.name}${inSceneTag}: ${a.value}/100 (${a.note || '-'})`);
                });
            }
            openCustomModal({
                title: '📊 ค่าสถานะทั้งหมดในปัจจุบัน',
                desc: lines.join('\n') || 'ยังไม่มีค่าสถานะที่เปิดใช้งาน',
                confirmText: 'ปิด',
                hideCancel: true
            });
        };
    });

    container.querySelectorAll('[data-edit-latest-scene]').forEach(el => {
        el.onclick = async () => {
            const fields = chatObj.currentScene?.fields || [];
            if (fields.length === 0) return;
            const dynHtml = fields.map((f, idx) => `
                <div>
                    <label class="block text-xs text-slate-400 mb-1">${escapeHtml(f.label)}</label>
                    <input data-scene-modal-idx="${idx}" type="text" value="${escapeHtml(f.value)}" class="w-full bg-slate-800 border border-slate-700 rounded-xl p-2.5 text-slate-100">
                </div>
            `).join('');
            const res = await openCustomModal({
                title: '🎬 แก้ไขค่าฉากปัจจุบัน',
                dynamicHtml: dynHtml,
                confirmText: 'อัปเดตฉาก'
            });
            if (!res?.confirmed) return;
            res.dynBody.querySelectorAll('[data-scene-modal-idx]').forEach(inp => {
                const i = parseInt(inp.getAttribute('data-scene-modal-idx'), 10);
                if (fields[i]) fields[i].value = inp.value;
            });
            for (let i = chatObj.messages.length - 1; i >= 0; i--) {
                if (chatObj.messages[i].role === 'model') {
                    chatObj.messages[i].sceneSnapshot = JSON.parse(JSON.stringify(chatObj.currentScene));
                    break;
                }
            }
            renderChatMessages(false);
            await saveChatChunks(char.id);
            showToast('✅ อัปเดตฉากแล้ว');
        };
    });
}

// ==========================================
// 6. ห้องแชท, รายชื่อ, แท็บตัวละคร, สถานะ, โปรไฟล์, ตั้งค่า, Cloud Sync
// ==========================================
function renderSessionLists() {
    const char = getActiveCharacter();
    const badgeEl = document.getElementById('header-session-badge');
    const drawerPanel = document.getElementById('drawer-sessions-panel');
    const drawerList = document.getElementById('session-list-drawer');
    const modalList = document.getElementById('sessions-modal-list');
    const modalCharName = document.getElementById('sessions-modal-char-name');

    if (!char) {
        if (badgeEl) badgeEl.textContent = '0';
        if (drawerPanel) drawerPanel.classList.add('hidden');
        return;
    }

    ensureCharSubStates(char.id);
    const sessions = char.sessions || [];
    const activeSid = getActiveSessionId(char);

    if (badgeEl) badgeEl.textContent = String(sessions.length);
    if (drawerPanel) drawerPanel.classList.remove('hidden');
    if (modalCharName) modalCharName.textContent = char.name || 'ตัวละคร';

    const renderItemHtml = (s, isCompact = false) => {
        const isActive = s.id === activeSid;
        const sData = state.sessionsByChar[char.id]?.[s.id];
        const msgs = sData?.chat?.messages || [];
        const msgCount = msgs.length;
        const lastMsg = msgs.length > 0 ? msgs[msgs.length - 1].content.replace(/\s+/g, ' ').slice(0, 55) : 'ยังไม่มีข้อความ (พร้อมเริ่มเรื่องใหม่)';
        const chaptersCount = (sData?.memory?.chapters?.length || 0) + (sData?.memory?.arcs?.length || 0);

        if (isCompact) {
            return `<div class="p-2 rounded-xl border transition flex items-center justify-between gap-2 ${isActive ? 'bg-indigo-600/20 border-indigo-500/60 text-white' : 'bg-slate-900/80 border-slate-800 hover:bg-slate-800 text-slate-300'}">
                <button type="button" data-switch-session="${s.id}" class="flex-1 min-w-0 text-left">
                    <div class="flex items-center gap-1.5">
                        <span class="text-xs font-medium truncate">${escapeHtml(s.title || 'ห้องแชท')}</span>
                        ${isActive ? '<span class="px-1.5 py-0.2 bg-indigo-600 text-white rounded text-[9px] shrink-0">ใช้อยู่</span>' : ''}
                    </div>
                    <p class="text-[10px] text-slate-400 truncate">${msgCount} ข้อความ${chaptersCount > 0 ? ` • ${chaptersCount} บท/ภาค` : ''}</p>
                </button>
                <div class="flex items-center gap-1 shrink-0">
                    <button type="button" data-rename-session="${s.id}" title="เปลี่ยนชื่อห้อง" class="px-1.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-[10px]">✎</button>
                    ${sessions.length > 1 ? `<button type="button" data-delete-session="${s.id}" title="ลบห้องแชทนี้" class="px-1.5 py-1 bg-red-950/70 hover:bg-red-900 text-red-300 rounded-lg text-[10px]">✕</button>` : ''}
                </div>
            </div>`;
        }

        return `<div class="p-3 rounded-2xl border space-y-2 transition ${isActive ? 'bg-indigo-950/50 border-indigo-500/70' : 'bg-slate-800/50 border-slate-700/80'}">
            <div class="flex items-start justify-between gap-2">
                <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1.5">
                        <span class="font-display font-semibold text-sm text-slate-100 truncate">${escapeHtml(s.title || 'ห้องแชท')}</span>
                        ${isActive ? '<span class="px-2 py-0.5 bg-indigo-600 text-white rounded-full text-[10px] font-medium shrink-0">กำลังเล่น</span>' : ''}
                    </div>
                    <p class="text-[11px] text-indigo-300/90 mt-0.5">${msgCount} ข้อความ${chaptersCount > 0 ? ` • ความจำ ${chaptersCount} บท/ภาค` : ''}</p>
                </div>
            </div>
            <p class="text-xs text-slate-400 line-clamp-2 leading-relaxed">${escapeHtml(lastMsg)}</p>
            <div class="flex items-center justify-end gap-1.5 pt-1">
                ${!isActive ? `<button type="button" data-switch-session="${s.id}" class="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-medium transition">เปิดห้องนี้</button>` : ''}
                <button type="button" data-rename-session="${s.id}" class="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs transition">เปลี่ยนชื่อ</button>
                ${sessions.length > 1 ? `<button type="button" data-delete-session="${s.id}" class="px-2.5 py-1.5 bg-red-950/80 hover:bg-red-900 text-red-300 border border-red-800/50 rounded-lg text-xs transition">ลบ</button>` : ''}
            </div>
        </div>`;
    };

    const bindSessionButtons = (rootEl) => {
        if (!rootEl) return;
        rootEl.querySelectorAll('[data-switch-session]').forEach(btn => {
            btn.onclick = () => switchCharacterSession(char.id, btn.getAttribute('data-switch-session'));
        });
        rootEl.querySelectorAll('[data-rename-session]').forEach(btn => {
            btn.onclick = () => renameChatSession(char.id, btn.getAttribute('data-rename-session'));
        });
        rootEl.querySelectorAll('[data-delete-session]').forEach(btn => {
            btn.onclick = () => deleteChatSession(char.id, btn.getAttribute('data-delete-session'));
        });
    };

    if (drawerList) {
        drawerList.innerHTML = sessions.map(s => renderItemHtml(s, true)).join('');
        bindSessionButtons(drawerList);
    }
    if (modalList) {
        modalList.innerHTML = sessions.map(s => renderItemHtml(s, false)).join('');
        bindSessionButtons(modalList);
    }
}

function openSessionsModal() {
    const char = getActiveCharacter();
    if (!char) {
        showToast('⚠️ กรุณาเลือกหรือสร้างตัวละครก่อน');
        return;
    }
    renderSessionLists();
    const modal = document.getElementById('sessions-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function closeSessionsModal() {
    const modal = document.getElementById('sessions-modal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

async function startNewChatSession(charId) {
    const char = state.characters.find(c => c.id === charId);
    if (!char || state.isGenerating) return;
    ensureCharSubStates(charId);

    const nextNum = (char.sessions?.length || 1) + 1;
    const res = await openCustomModal({
        title: `✨ เริ่มแชทใหม่กับ ${char.name}`,
        desc: 'ระบบจะเก็บแชทเดิมและความจำเดิมไว้ครบทั้งหมด และเปิดห้องแชทใหม่ที่รีเซ็ตบทสนทนา ความจำ ฉาก และมาตรวัดใจเริ่มต้นใหม่ตั้งแต่ต้น (ใช้บุคลิกและคลังเรื่องเดิม)',
        showInput: true,
        inputValue: `แชทที่ ${nextNum}`,
        inputPlaceholder: 'ตั้งชื่อห้องแชทใหม่ เช่น รอบที่ 2 / แฟนตาซีต่างโลก...',
        confirmText: 'เริ่มแชทใหม่'
    });
    if (!res?.confirmed) return;

    const newSid = generateId('sess');
    const title = res.inputValue.trim() || `แชทที่ ${nextNum}`;

    await Promise.all([saveChatChunks(charId), saveCharMemoryAndLore(charId)]);

    state.sessionsByChar[charId][newSid] = createFreshSessionData(char);
    char.sessions.unshift({
        id: newSid,
        title,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        messageCount: 0
    });
    char.activeSessionId = newSid;
    char.director.turnCounter = 0;
    if (char.statusConfig) char.statusConfig.elsewhereTurnCounter = 0;

    ensureCharSubStates(charId);
    closeSessionsModal();
    closeMobileDrawers();
    refreshAllUI();

    await Promise.all([
        saveGlobalMeta(),
        saveChatChunks(charId, newSid),
        saveCharMemoryAndLore(charId, newSid)
    ]);
    showToast(`✨ เปิดห้องแชทใหม่ "${title}" แล้ว (แชทเดิมยังอยู่ครบ)`);
}

async function switchCharacterSession(charId, targetSessionId) {
    const char = state.characters.find(c => c.id === charId);
    if (!char || state.isGenerating) return;
    if (char.activeSessionId === targetSessionId) {
        closeSessionsModal();
        closeMobileDrawers();
        return;
    }

    await Promise.all([saveChatChunks(charId), saveCharMemoryAndLore(charId)]);

    char.activeSessionId = targetSessionId;
    ensureCharSubStates(charId);

    const sessObj = state.sessionsByChar[charId]?.[targetSessionId];
    if (sessObj) {
        char.director.turnCounter = sessObj.turnCounter || 0;
        if (char.statusConfig) {
            char.statusConfig.elsewhereTurnCounter = sessObj.elsewhereTurnCounter || 0;
        }
    }

    closeSessionsModal();
    closeMobileDrawers();
    refreshAllUI();
    await saveGlobalMeta();

    const targetMeta = char.sessions.find(s => s.id === targetSessionId);
    showToast(`💬 สลับไปยัง "${targetMeta?.title || 'ห้องแชท'}" แล้ว`);
}

async function renameChatSession(charId, sessionId) {
    const char = state.characters.find(c => c.id === charId);
    const sess = char?.sessions?.find(s => s.id === sessionId);
    if (!char || !sess) return;

    const res = await openCustomModal({
        title: 'เปลี่ยนชื่อห้องแชท',
        showInput: true,
        inputValue: sess.title || '',
        inputPlaceholder: 'กรอกชื่อห้องแชทใหม่...',
        confirmText: 'บันทึกชื่อ'
    });
    if (!res?.confirmed || !res.inputValue.trim()) return;

    sess.title = res.inputValue.trim();
    renderSessionLists();
    await saveGlobalMeta();
    showToast('✏️ เปลี่ยนชื่อห้องแชทแล้ว');
}

async function deleteChatSession(charId, sessionId) {
    const char = state.characters.find(c => c.id === charId);
    if (!char || (char.sessions || []).length <= 1) {
        showToast('⚠️ ต้องเหลือห้องแชทไว้อย่างน้อย 1 ห้อง');
        return;
    }
    const sess = char.sessions.find(s => s.id === sessionId);
    const res = await openCustomModal({
        title: `ลบห้องแชท "${sess?.title || ''}"?`,
        desc: 'ประวัติแชทและความจำของห้องนี้จะถูกลบถาวร (ห้องแชทอื่นและข้อมูลตัวละครจะไม่ถูกกระทบ)',
        confirmText: 'ลบห้องแชท'
    });
    if (!res?.confirmed) return;

    char.sessions = char.sessions.filter(s => s.id !== sessionId);
    delete state.sessionsByChar[charId]?.[sessionId];

    if (char.activeSessionId === sessionId) {
        char.activeSessionId = char.sessions[0].id;
    }

    await deleteSessionDocs(charId, sessionId);

    ensureCharSubStates(charId);
    refreshAllUI();
    await saveGlobalMeta();
    showToast('🗑️ ลบห้องแชทเรียบร้อยแล้ว');
}

function renderCharacterList() {
    const listEl = document.getElementById('char-list');
    if (!listEl) return;

    if (state.characters.length === 0) {
        listEl.innerHTML = `<p class="text-xs text-slate-500 text-center py-6">ยังไม่มีตัวละคร กด "+ สร้างตัวละคร"</p>`;
        return;
    }

    listEl.innerHTML = state.characters.map(ch => {
        const isActive = ch.id === state.activeCharId;
        const avatar = ch.avatar || 'https://placehold.co/100x100/1e293b/94a3b8?text=AI';
        return `<button type="button" data-select-char="${ch.id}" class="w-full p-2.5 rounded-2xl border text-left flex items-center gap-3 transition ${isActive ? 'bg-indigo-600/20 border-indigo-500/60 text-white' : 'bg-slate-800/40 border-slate-800 hover:bg-slate-800 text-slate-300'}">
            <img src="${escapeHtml(avatar)}" onerror="this.src='https://placehold.co/100x100/1e293b/94a3b8?text=AI'" class="w-11 h-11 rounded-full object-cover border border-slate-700 shrink-0">
            <div class="min-w-0 flex-1">
                <p class="font-display font-semibold text-sm truncate">${escapeHtml(ch.name || 'ไม่มีชื่อ')}</p>
                <p class="text-[11px] text-slate-400 truncate">${escapeHtml(ch.tagline || 'แตะเพื่อเปิดห้องสนทนา')}</p>
            </div>
        </button>`;
    }).join('');

    listEl.querySelectorAll('[data-select-char]').forEach(btn => {
        btn.onclick = async () => {
            const id = btn.getAttribute('data-select-char');
            if (id === state.activeCharId) {
                closeMobileDrawers();
                return;
            }
            state.activeCharId = id;
            ensureCharSubStates(id);
            closeMobileDrawers();
            refreshAllUI();
            await saveGlobalMeta();
        };
    });
}

function renderHeaderInfo() {
    const char = getActiveCharacter();
    const avatarEl = document.getElementById('header-char-avatar');
    const nameEl = document.getElementById('header-char-name');
    const tagEl = document.getElementById('header-char-tagline');

    if (!char) {
        avatarEl.classList.add('hidden');
        nameEl.textContent = 'Roleplay AI Studio';
        tagEl.textContent = 'เลือกหรือสร้างตัวละครเพื่อเริ่มเล่น';
        return;
    }

    avatarEl.src = char.avatar || 'https://placehold.co/100x100/1e293b/94a3b8?text=AI';
    avatarEl.classList.remove('hidden');
    nameEl.textContent = char.name || 'ตัวละคร';
    tagEl.textContent = replacePlaceholders(char.tagline || 'พร้อมเริ่มบทสนทนา', char);
}

function renderCharacterEditorTab() {
    const char = getActiveCharacter();
    if (!char) return;
    ensureCharSubStates(char.id);

    document.getElementById('edit-char-avatar-preview').src = char.avatar || 'https://placehold.co/150x150/1e293b/94a3b8?text=AI';
    document.getElementById('edit-char-name').value = char.name || '';
    document.getElementById('edit-char-tagline').value = char.tagline || '';
    document.getElementById('edit-char-persona').value = char.persona || '';
    document.getElementById('edit-char-scenario').value = char.scenario || '';
    document.getElementById('edit-char-speech').value = char.speech || '';
    document.getElementById('edit-char-greeting').value = char.greeting || '';

    const sc = char.sceneConfig;
    const scBtn = document.getElementById('toggle-scene-box');
    const scKnob = document.getElementById('toggle-scene-box-knob');
    const scBody = document.getElementById('scene-settings-body');
    scBtn.setAttribute('aria-checked', String(sc.enabled));
    scBtn.classList.toggle('bg-indigo-600', sc.enabled);
    scBtn.classList.toggle('bg-slate-700', !sc.enabled);
    scKnob.classList.toggle('translate-x-5', sc.enabled);
    scBody.classList.toggle('hidden', !sc.enabled);

    document.getElementById('edit-scene-world').value = sc.world || '';
    renderSceneFieldsEditor();

    const dir = char.director;
    document.getElementById('edit-dir-reply-length').value = dir.replyLength || 'medium';
    const genreEl = document.getElementById('edit-dir-genre');
    genreEl.value = dir.genre || '';
    document.getElementById('dir-genre-count').textContent = `${genreEl.value.length} / ${MAX_GENRE_TONE_CHARS}`;

    const notesEl = document.getElementById('edit-dir-notes');
    notesEl.value = dir.notes || '';
    document.getElementById('dir-notes-count').textContent = `${notesEl.value.length} / ${MAX_DIRECTOR_NOTES_CHARS}`;

    document.getElementById('edit-dir-world-move').value = String(dir.worldMoveInterval || 0);
    document.getElementById('dir-world-move-status').textContent = `นับตาเดินเรื่องปัจจุบัน: ${dir.turnCounter || 0} ตา`;
}

function renderSceneFieldsEditor() {
    const char = getActiveCharacter();
    const wrap = document.getElementById('scene-fields-editor');
    if (!char || !wrap) return;
    const fields = char.sceneConfig.fields || [];

    wrap.innerHTML = fields.map((f, idx) => `
        <div class="p-2 bg-slate-900 border border-slate-800 rounded-xl space-y-1.5">
            <div class="flex items-center gap-1.5">
                <input data-sf-label="${idx}" type="text" value="${escapeHtml(f.label)}" placeholder="ชื่อช่อง" class="w-28 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200">
                <input data-sf-val="${idx}" type="text" value="${escapeHtml(f.value)}" placeholder="ค่าเริ่มต้น" class="flex-1 min-w-0 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100">
                <button type="button" data-sf-vis="${idx}" title="เปิด/ซ่อนช่องนี้" class="px-2 py-1 rounded-lg text-xs border ${f.visible ? 'bg-indigo-950 border-indigo-700 text-indigo-300' : 'bg-slate-800 border-slate-700 text-slate-500'}">${f.visible ? '👁️' : 'ซ่อน'}</button>
                <button type="button" data-sf-del="${idx}" class="px-2 py-1 bg-red-950/70 text-red-300 rounded-lg text-xs">✕</button>
            </div>
        </div>
    `).join('');

    wrap.querySelectorAll('[data-sf-label]').forEach(inp => {
        inp.oninput = () => {
            const i = parseInt(inp.getAttribute('data-sf-label'), 10);
            fields[i].label = inp.value;
        };
    });
    wrap.querySelectorAll('[data-sf-val]').forEach(inp => {
        inp.oninput = () => {
            const i = parseInt(inp.getAttribute('data-sf-val'), 10);
            fields[i].value = inp.value;
        };
    });
    wrap.querySelectorAll('[data-sf-vis]').forEach(btn => {
        btn.onclick = () => {
            const i = parseInt(btn.getAttribute('data-sf-vis'), 10);
            fields[i].visible = !fields[i].visible;
            renderSceneFieldsEditor();
        };
    });
    wrap.querySelectorAll('[data-sf-del]').forEach(btn => {
        btn.onclick = () => {
            const i = parseInt(btn.getAttribute('data-sf-del'), 10);
            fields.splice(i, 1);
            renderSceneFieldsEditor();
        };
    });
}

function renderStatusTab() {
    const char = getActiveCharacter();
    if (!char) return;
    ensureCharSubStates(char.id);
    const cfg = char.statusConfig;
    const curSt = state.chatsByChar[char.id].currentStatus;

    const setSwitch = (btnId, knobId, secId, on, activeBg = 'bg-indigo-600') => {
        const b = document.getElementById(btnId);
        const k = document.getElementById(knobId);
        const s = document.getElementById(secId);
        b.setAttribute('aria-checked', String(on));
        b.className = `w-12 h-7 rounded-full ${on ? activeBg : 'bg-slate-700'} p-1 transition-colors flex items-center shrink-0`;
        k.classList.toggle('translate-x-5', on);
        if (s) s.classList.toggle('hidden', !on);
    };

    setSwitch('toggle-char-status', 'toggle-char-status-knob', 'char-status-section', cfg.charEnabled, 'bg-indigo-600');
    setSwitch('toggle-player-status', 'toggle-player-status-knob', 'player-status-section', cfg.playerEnabled, 'bg-emerald-600');
    setSwitch('toggle-affection', 'toggle-affection-knob', 'affection-section', cfg.affectionEnabled, 'bg-pink-600');
    setSwitch('toggle-elsewhere', 'toggle-elsewhere-knob', 'elsewhere-section', cfg.elsewhereEnabled, 'bg-amber-600');

    document.getElementById('affection-max-delta').value = cfg.affectionMaxDelta || 5;
    document.getElementById('elsewhere-frequency').value = String(cfg.elsewhereFrequency || 3);

    const charListEl = document.getElementById('char-status-list');
    charListEl.innerHTML = (curSt.charStats || []).map((st, idx) => `
        <div class="flex items-center gap-1.5 bg-slate-900 p-2 rounded-xl border border-slate-800">
            <input data-cst-label="${idx}" type="text" value="${escapeHtml(st.label)}" placeholder="ชื่อค่า" class="w-24 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200">
            <input data-cst-val="${idx}" type="${st.type === 'number' ? 'number' : 'text'}" value="${escapeHtml(st.value)}" placeholder="ค่าปัจจุบัน" class="flex-1 min-w-0 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100">
            <button type="button" data-cst-type="${idx}" title="สลับประเภท ตัวเลข/ข้อความ" class="px-2 py-1 bg-slate-800 text-slate-300 rounded-lg text-[11px] border border-slate-700">${st.type === 'number' ? '123' : 'Aa'}</button>
            <button type="button" data-cst-del="${idx}" class="px-2 py-1 bg-red-950/70 text-red-300 rounded-lg text-xs">✕</button>
        </div>
    `).join('');

    charListEl.querySelectorAll('[data-cst-label]').forEach(inp => {
        inp.oninput = () => {
            const i = parseInt(inp.getAttribute('data-cst-label'), 10);
            curSt.charStats[i].label = inp.value;
            if (cfg.charStats[i]) cfg.charStats[i].label = inp.value;
        };
    });
    charListEl.querySelectorAll('[data-cst-val]').forEach(inp => {
        inp.oninput = () => {
            const i = parseInt(inp.getAttribute('data-cst-val'), 10);
            const v = curSt.charStats[i].type === 'number' ? (Number(inp.value) || 0) : inp.value;
            curSt.charStats[i].value = v;
            if (cfg.charStats[i]) cfg.charStats[i].value = v;
        };
    });
    charListEl.querySelectorAll('[data-cst-type]').forEach(btn => {
        btn.onclick = () => {
            const i = parseInt(btn.getAttribute('data-cst-type'), 10);
            const nextType = curSt.charStats[i].type === 'number' ? 'text' : 'number';
            curSt.charStats[i].type = nextType;
            curSt.charStats[i].value = nextType === 'number' ? 50 : 'ปกติ';
            if (cfg.charStats[i]) {
                cfg.charStats[i].type = nextType;
                cfg.charStats[i].value = curSt.charStats[i].value;
            }
            renderStatusTab();
        };
    });
    charListEl.querySelectorAll('[data-cst-del]').forEach(btn => {
        btn.onclick = () => {
            const i = parseInt(btn.getAttribute('data-cst-del'), 10);
            curSt.charStats.splice(i, 1);
            cfg.charStats.splice(i, 1);
            renderStatusTab();
        };
    });

    const plListEl = document.getElementById('player-status-list');
    plListEl.innerHTML = (curSt.playerStats || []).map((st, idx) => `
        <div class="flex items-center gap-1.5 bg-slate-900 p-2 rounded-xl border border-slate-800">
            <input data-pst-label="${idx}" type="text" value="${escapeHtml(st.label)}" placeholder="ชื่อค่า" class="w-24 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200">
            <input data-pst-val="${idx}" type="${st.type === 'number' ? 'number' : 'text'}" value="${escapeHtml(st.value)}" placeholder="ค่าปัจจุบัน" class="flex-1 min-w-0 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100">
            <button type="button" data-pst-type="${idx}" class="px-2 py-1 bg-slate-800 text-slate-300 rounded-lg text-[11px] border border-slate-700">${st.type === 'number' ? '123' : 'Aa'}</button>
            <button type="button" data-pst-del="${idx}" class="px-2 py-1 bg-red-950/70 text-red-300 rounded-lg text-xs">✕</button>
        </div>
    `).join('');

    plListEl.querySelectorAll('[data-pst-label]').forEach(inp => {
        inp.oninput = () => {
            const i = parseInt(inp.getAttribute('data-pst-label'), 10);
            curSt.playerStats[i].label = inp.value;
            if (cfg.playerStats[i]) cfg.playerStats[i].label = inp.value;
        };
    });
    plListEl.querySelectorAll('[data-pst-val]').forEach(inp => {
        inp.oninput = () => {
            const i = parseInt(inp.getAttribute('data-pst-val'), 10);
            const v = curSt.playerStats[i].type === 'number' ? (Number(inp.value) || 0) : inp.value;
            curSt.playerStats[i].value = v;
            if (cfg.playerStats[i]) cfg.playerStats[i].value = v;
        };
    });
    plListEl.querySelectorAll('[data-pst-type]').forEach(btn => {
        btn.onclick = () => {
            const i = parseInt(btn.getAttribute('data-pst-type'), 10);
            const nextType = curSt.playerStats[i].type === 'number' ? 'text' : 'number';
            curSt.playerStats[i].type = nextType;
            curSt.playerStats[i].value = nextType === 'number' ? 100 : 'ปกติ';
            if (cfg.playerStats[i]) {
                cfg.playerStats[i].type = nextType;
                cfg.playerStats[i].value = curSt.playerStats[i].value;
            }
            renderStatusTab();
        };
    });
    plListEl.querySelectorAll('[data-pst-del]').forEach(btn => {
        btn.onclick = () => {
            const i = parseInt(btn.getAttribute('data-pst-del'), 10);
            curSt.playerStats.splice(i, 1);
            cfg.playerStats.splice(i, 1);
            renderStatusTab();
        };
    });

    const affListEl = document.getElementById('affection-list');
    affListEl.innerHTML = (curSt.affections || []).map((af, idx) => `
        <div class="p-2.5 bg-slate-900 border border-slate-800 rounded-xl space-y-1.5">
            <div class="flex items-center gap-1.5">
                <input data-aff-name="${idx}" type="text" value="${escapeHtml(af.name)}" placeholder="ชื่อตัวละคร" class="flex-1 min-w-0 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100">
                <input data-aff-val="${idx}" type="number" min="-100" max="100" value="${af.value}" class="w-16 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-center text-pink-300">
                <button type="button" data-aff-del="${idx}" class="px-2 py-1 bg-red-950/70 text-red-300 rounded-lg text-xs">✕</button>
            </div>
            <input data-aff-note="${idx}" type="text" value="${escapeHtml(af.note || '')}" placeholder="ความรู้สึกปัจจุบัน เช่น เริ่มไว้ใจ, แอบห่วง..." class="w-full bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-300">
        </div>
    `).join('');

    affListEl.querySelectorAll('[data-aff-name]').forEach(inp => {
        inp.oninput = () => {
            const i = parseInt(inp.getAttribute('data-aff-name'), 10);
            curSt.affections[i].name = inp.value;
            if (cfg.affections[i]) cfg.affections[i].name = inp.value;
        };
    });
    affListEl.querySelectorAll('[data-aff-val]').forEach(inp => {
        inp.oninput = () => {
            const i = parseInt(inp.getAttribute('data-aff-val'), 10);
            const v = Math.max(-100, Math.min(100, parseInt(inp.value, 10) || 0));
            curSt.affections[i].value = v;
            if (cfg.affections[i]) cfg.affections[i].value = v;
        };
    });
    affListEl.querySelectorAll('[data-aff-note]').forEach(inp => {
        inp.oninput = () => {
            const i = parseInt(inp.getAttribute('data-aff-note'), 10);
            curSt.affections[i].note = inp.value;
            if (cfg.affections[i]) cfg.affections[i].note = inp.value;
        };
    });
    affListEl.querySelectorAll('[data-aff-del]').forEach(btn => {
        btn.onclick = () => {
            const i = parseInt(btn.getAttribute('data-aff-del'), 10);
            curSt.affections.splice(i, 1);
            cfg.affections.splice(i, 1);
            renderStatusTab();
        };
    });
}

function renderCloudSyncUI() {
    const headerBtn = document.getElementById('btn-header-auth');
    const headerStatus = document.getElementById('header-status-text');
    const syncStatusEl = document.getElementById('cloud-sync-status');
    const syncEmailEl = document.getElementById('cloud-sync-email');
    const btnSignIn = document.getElementById('btn-google-signin');
    const btnSignOut = document.getElementById('btn-google-signout');
    const debugAuth = document.getElementById('debug-auth-info');
    const debugStorage = document.getElementById('debug-storage-info');
    const emptyCloudBtn = document.getElementById('btn-empty-cloud-sync');

    const cfg = getActiveFirebaseConfig();
    const isSignedIn = Boolean(state.user);
    if (emptyCloudBtn) emptyCloudBtn.classList.toggle('hidden', isSignedIn);

    if (isSignedIn) {
        const email = state.user.email || state.user.uid.slice(0, 10);
        if (headerBtn) {
            headerBtn.textContent = '☁️ ซิงก์แล้ว';
            headerBtn.title = `ซิงก์คลาวด์แล้ว: ${email}`;
            headerBtn.className = 'px-2.5 py-2 bg-emerald-950/80 hover:bg-emerald-900 text-emerald-300 border border-emerald-700/60 rounded-xl text-xs font-medium shrink-0 transition';
        }
        if (headerStatus) headerStatus.textContent = `ซิงก์คลาวด์: ${email}`;
        if (syncStatusEl) {
            syncStatusEl.textContent = '☁️ เชื่อมต่อ Firebase Cloud Sync แล้ว';
            syncStatusEl.className = 'text-xs font-semibold text-emerald-300';
        }
        if (syncEmailEl) syncEmailEl.textContent = `บัญชี: ${email} (โปรเจกต์: ${cfg?.projectId || '-'})`;
        if (btnSignIn) btnSignIn.classList.add('hidden');
        if (btnSignOut) btnSignOut.classList.remove('hidden');
        if (debugAuth) debugAuth.innerHTML = `<strong class="text-slate-300">สถานะบัญชี:</strong> ${escapeHtml(email)}`;
        if (debugStorage) debugStorage.innerHTML = `<strong class="text-slate-300">ที่เก็บข้อมูลหลัก:</strong> Cloud Firestore ส่วนตัว + IndexedDB ในเครื่อง`;
    } else if (state.firebaseReady && cfg) {
        if (headerBtn) {
            headerBtn.textContent = '☁️ ล็อกอิน';
            headerBtn.title = 'เข้าสู่ระบบ Google เพื่อซิงก์คลาวด์';
            headerBtn.className = 'px-2.5 py-2 bg-indigo-950/80 hover:bg-indigo-900 text-indigo-300 border border-indigo-700/60 rounded-xl text-xs font-medium shrink-0 transition';
        }
        if (headerStatus) headerStatus.textContent = 'โหมดในเครื่อง (พร้อมล็อกอินซิงก์)';
        if (syncStatusEl) {
            syncStatusEl.textContent = '💾 เก็บในเครื่อง (IndexedDB) — ยังไม่ได้ล็อกอิน';
            syncStatusEl.className = 'text-xs font-semibold text-indigo-300';
        }
        if (syncEmailEl) syncEmailEl.textContent = `โปรเจกต์ Firebase: ${cfg.projectId} — กดเข้าสู่ระบบ Google เพื่อซิงก์มือถือ ↔ คอม`;
        if (btnSignIn) btnSignIn.classList.remove('hidden');
        if (btnSignOut) btnSignOut.classList.add('hidden');
        if (debugAuth) debugAuth.innerHTML = `<strong class="text-slate-300">สถานะบัญชี:</strong> ยังไม่ได้เข้าสู่ระบบ (โหมดในเครื่อง)`;
        if (debugStorage) debugStorage.innerHTML = `<strong class="text-slate-300">ที่เก็บข้อมูลหลัก:</strong> IndexedDB ในเครื่อง`;
    } else {
        if (headerBtn) {
            headerBtn.textContent = '💾 ในเครื่อง';
            headerBtn.title = 'แตะเพื่อตั้งค่า Firebase Cloud Sync';
            headerBtn.className = 'px-2.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-xl text-xs font-medium shrink-0 transition';
        }
        if (headerStatus) headerStatus.textContent = 'โหมดในเครื่อง (IndexedDB)';
        if (syncStatusEl) {
            syncStatusEl.textContent = '💾 เก็บในเครื่อง (IndexedDB)';
            syncStatusEl.className = 'text-xs font-semibold text-slate-200';
        }
        if (syncEmailEl) syncEmailEl.textContent = 'ยังไม่ได้ตั้งค่า Firebase — เล่นบนเครื่องนี้ได้เลย หรือกดตั้งค่าด้านล่างเพื่อซิงก์ข้ามมือถือ ↔ คอม';
        if (btnSignIn) btnSignIn.classList.add('hidden');
        if (btnSignOut) btnSignOut.classList.add('hidden');
        if (debugAuth) debugAuth.innerHTML = `<strong class="text-slate-300">สถานะบัญชี:</strong> โหมดในเครื่อง (ยังไม่ตั้งค่า Firebase)`;
        if (debugStorage) debugStorage.innerHTML = `<strong class="text-slate-300">ที่เก็บข้อมูลหลัก:</strong> IndexedDB ในเครื่อง`;
    }
}

function renderProfileAndSettingsTabs() {
    document.getElementById('my-profile-name').value = state.userProfile.name || '';
    document.getElementById('my-profile-pronouns').value = state.userProfile.pronouns || '';
    document.getElementById('my-profile-honorific').value = state.userProfile.honorific || '';
    document.getElementById('my-profile-desc').value = state.userProfile.desc || '';

    document.getElementById('set-reply-length').value = state.settings.replyLength || 'medium';
    document.getElementById('set-history-limit').value = String(state.settings.historyLimit || 20);

    const activeModel = state.settings.aiModel || DEFAULT_MODEL_NAME;
    const modelSel = document.getElementById('set-ai-model');
    if (modelSel) modelSel.value = activeModel;
    const keyInp = document.getElementById('set-custom-api-key');
    if (keyInp) keyInp.value = state.settings.customApiKey || '';
    const debugModel = document.getElementById('debug-model-info');
    if (debugModel) {
        debugModel.innerHTML = `<strong class="text-slate-300">โมเดล AI:</strong> ${escapeHtml(activeModel)}${state.settings.customApiKey ? ' (ตั้งคีย์แล้ว)' : ' (ยังไม่ได้ใส่คีย์)'}`;
    }
    renderCloudSyncUI();
}

function refreshAllUI() {
    updateScopedStyles();
    renderCharacterList();
    renderSessionLists();
    renderHeaderInfo();
    renderChatMessages(true);
    renderCharacterEditorTab();
    renderMemoryTab();
    renderLorebookTab();
    renderStatusTab();
    renderStyleTagsList();
    renderCardStylesEditor();
    renderProfileAndSettingsTabs();
}

async function openFirebaseConfigModal() {
    const curCfg = getActiveFirebaseConfig();
    const curStr = curCfg ? JSON.stringify(curCfg, null, 2) : '';
    const hasCustom = hasCustomFirebaseConfig();

    const res = await openCustomModal({
        title: '☁️ ตั้งค่า Firebase Cloud Sync',
        desc: 'วางก้อน firebaseConfig จากหน้า Firebase Console (Project Settings > Your apps) เพื่อให้มือถือกับคอมซิงก์ข้อมูลกันได้อัตโนมัติ',
        showTextarea: true,
        textareaValue: curStr,
        textareaPlaceholder: '{\n  "apiKey": "...",\n  "authDomain": "xxx.firebaseapp.com",\n  "projectId": "xxx",\n  ...\n}',
        dynamicHtml: hasCustom
            ? `<label class="flex items-center gap-2 text-xs text-red-300 cursor-pointer"><input id="fb-clear-checkbox" type="checkbox" class="w-4 h-4 accent-red-500"><span>ล้างค่า Firebase Config (กลับไปใช้โหมดในเครื่องอย่างเดียว)</span></label>`
            : '',
        confirmText: 'บันทึกและเชื่อมต่อ'
    });
    if (!res?.confirmed) return;

    const shouldClear = Boolean(res.dynBody?.querySelector('#fb-clear-checkbox')?.checked);
    if (shouldClear) {
        await signOutGoogle().catch(() => {});
        clearCustomFirebaseConfig();
        state.firebaseReady = false;
        state.auth = null;
        state.db = null;
        state.user = null;
        state.storageMode = 'local';
        renderCloudSyncUI();
        showToast('💾 ล้างค่า Firebase แล้ว (ใช้โหมดในเครื่อง)');
        return;
    }

    try {
        saveCustomFirebaseConfig(res.textareaValue);
        const ok = await initFirebaseIfConfigured(handleFirebaseAuthStateChanged);
        renderCloudSyncUI();
        if (ok) {
            showToast('✅ บันทึก Firebase Config แล้ว กดเข้าสู่ระบบ Google ได้เลย');
        } else {
            showToast('⚠️ เริ่มต้น Firebase ไม่สำเร็จ กรุณาตรวจสอบค่า Config');
        }
    } catch (err) {
        showToast(`❌ ${err.message}`);
    }
}

async function handleSignInClick() {
    if (!state.firebaseReady) {
        await openFirebaseConfigModal();
        return;
    }
    try {
        await signInWithGoogle();
    } catch (err) {
        showErrorBanner('เข้าสู่ระบบ Google ไม่สำเร็จ', err.message || String(err));
    }
}

// ==========================================
// 7. Drawer & Event Bindings
// ==========================================
function openLeftDrawer() {
    document.getElementById('left-drawer').classList.remove('-translate-x-full');
    document.getElementById('drawer-backdrop').classList.remove('hidden');
}

function openRightDrawer() {
    document.getElementById('right-drawer').classList.remove('translate-x-full');
    document.getElementById('drawer-backdrop').classList.remove('hidden');
}

function closeMobileDrawers() {
    document.getElementById('left-drawer').classList.add('-translate-x-full');
    document.getElementById('right-drawer').classList.add('translate-x-full');
    document.getElementById('drawer-backdrop').classList.add('hidden');
}

function bindAllEvents() {
    document.getElementById('btn-open-left').onclick = openLeftDrawer;
    document.getElementById('btn-close-left').onclick = closeMobileDrawers;
    document.getElementById('btn-open-right').onclick = openRightDrawer;
    document.getElementById('btn-close-right').onclick = closeMobileDrawers;
    document.getElementById('drawer-backdrop').onclick = closeMobileDrawers;

    // ปุ่มล็อกอิน/ซิงก์บน Header และแท็บตั้งค่า
    document.getElementById('btn-header-auth').onclick = () => {
        if (state.user) {
            // เปิดแท็บตั้งค่าให้เห็นสถานะบัญชี
            if (window.innerWidth < 1024) openRightDrawer();
            document.querySelector('.tab-btn[data-tab="tab-settings"]')?.click();
        } else {
            handleSignInClick();
        }
    };
    document.getElementById('btn-google-signin').onclick = handleSignInClick;
    document.getElementById('btn-google-signout').onclick = async () => {
        const res = await openCustomModal({
            title: 'ออกจากระบบ Google?',
            desc: 'ข้อมูลที่ซิงก์แล้วจะยังอยู่ในเครื่อง (IndexedDB) และบนคลาวด์ตามปกติ',
            confirmText: 'ออกจากระบบ'
        });
        if (!res?.confirmed) return;
        await signOutGoogle();
        renderCloudSyncUI();
        showToast('👋 ออกจากระบบแล้ว');
    };
    document.getElementById('btn-config-firebase').onclick = openFirebaseConfigModal;

    // จัดการห้องแชท
    document.getElementById('btn-open-sessions').onclick = openSessionsModal;
    document.getElementById('btn-close-sessions-modal').onclick = closeSessionsModal;
    document.getElementById('sessions-modal').addEventListener('click', (e) => {
        if (e.target.id === 'sessions-modal') closeSessionsModal();
    });
    document.getElementById('btn-new-session-drawer').onclick = () => {
        const ch = getActiveCharacter();
        if (ch) startNewChatSession(ch.id);
    };
    document.getElementById('btn-new-session-modal').onclick = () => {
        const ch = getActiveCharacter();
        if (ch) startNewChatSession(ch.id);
    };

    // แถบแท็บด้านขวา
    const tabsNav = document.getElementById('right-tabs-nav');
    document.getElementById('btn-tabs-scroll-left').onclick = () => tabsNav.scrollBy({ left: -140, behavior: 'smooth' });
    document.getElementById('btn-tabs-scroll-right').onclick = () => tabsNav.scrollBy({ left: 140, behavior: 'smooth' });
    tabsNav.addEventListener('wheel', (e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            e.preventDefault();
            tabsNav.scrollLeft += e.deltaY;
        }
    }, { passive: false });

    let isDownTab = false, startXTab = 0, scrollLeftTab = 0;
    tabsNav.addEventListener('mousedown', (e) => {
        isDownTab = true;
        startXTab = e.pageX - tabsNav.offsetLeft;
        scrollLeftTab = tabsNav.scrollLeft;
    });
    tabsNav.addEventListener('mouseleave', () => { isDownTab = false; });
    tabsNav.addEventListener('mouseup', () => { isDownTab = false; });
    tabsNav.addEventListener('mousemove', (e) => {
        if (!isDownTab) return;
        e.preventDefault();
        const x = e.pageX - tabsNav.offsetLeft;
        tabsNav.scrollLeft = scrollLeftTab - (x - startXTab);
    });

    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.onclick = () => {
            const targetId = btn.getAttribute('data-tab');
            document.querySelectorAll('.tab-btn').forEach(b => {
                b.classList.remove('active', 'bg-indigo-600', 'text-white');
                b.classList.add('text-slate-400', 'hover:text-white', 'hover:bg-slate-800');
            });
            btn.classList.add('active', 'bg-indigo-600', 'text-white');
            btn.classList.remove('text-slate-400', 'hover:text-white', 'hover:bg-slate-800');

            document.querySelectorAll('.tab-pane').forEach(p => p.classList.add('hidden'));
            document.getElementById(targetId)?.classList.remove('hidden');
        };
    });

    // สลับแท็บย่อยในแท็บสไตล์
    document.getElementById('subtab-btn-tags').onclick = () => {
        document.getElementById('subtab-btn-tags').className = 'py-2.5 px-2 rounded-xl text-xs font-semibold bg-indigo-600 text-white transition';
        document.getElementById('subtab-btn-cards').className = 'py-2.5 px-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white transition';
        document.getElementById('style-subpane-tags').classList.remove('hidden');
        document.getElementById('style-subpane-cards').classList.add('hidden');
    };
    document.getElementById('subtab-btn-cards').onclick = () => {
        document.getElementById('subtab-btn-cards').className = 'py-2.5 px-2 rounded-xl text-xs font-semibold bg-indigo-600 text-white transition';
        document.getElementById('subtab-btn-tags').className = 'py-2.5 px-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white transition';
        document.getElementById('style-subpane-cards').classList.remove('hidden');
        document.getElementById('style-subpane-tags').classList.add('hidden');
    };

    // สร้างตัวละครใหม่ / โหลดตัวอย่าง
    const createNewCharacterFlow = async () => {
        const res = await openCustomModal({
            title: 'สร้างตัวละครใหม่',
            showInput: true,
            inputPlaceholder: 'กรอกชื่อตัวละคร เช่น เซเวียร์, อลิส...',
            confirmText: 'สร้างตัวละคร'
        });
        if (!res?.confirmed) return;
        const name = res.inputValue.trim() || 'ตัวละครใหม่';
        const newChar = {
            id: generateId('char'),
            name,
            tagline: 'ตัวละครใหม่ในโลกโรลเพลย์',
            avatar: `https://placehold.co/200x200/1e293b/c7d2fe?text=${encodeURIComponent(name.slice(0, 4))}`,
            persona: '',
            scenario: '',
            speech: '',
            greeting: '',
            sceneConfig: getDefaultSceneConfig(),
            director: { replyLength: state.settings.replyLength || 'medium', genre: '', notes: '', worldMoveInterval: 0, turnCounter: 0 },
            statusConfig: getDefaultStatusConfig(name),
            enabledTagIds: DEFAULT_STYLE_TAGS.map(t => t.id)
        };
        state.characters.unshift(newChar);
        state.activeCharId = newChar.id;
        ensureCharSubStates(newChar.id);
        refreshAllUI();
        closeMobileDrawers();
        if (window.innerWidth < 1024) openRightDrawer();
        await Promise.all([saveGlobalMeta(), saveChatChunks(newChar.id), saveCharMemoryAndLore(newChar.id)]);
        showToast(`✨ สร้างตัวละคร "${name}" แล้ว`);
    };

    document.getElementById('btn-new-char').onclick = createNewCharacterFlow;
    document.getElementById('btn-empty-create-char').onclick = createNewCharacterFlow;
    document.getElementById('btn-empty-load-sample').onclick = async () => {
        const sample = createSampleCharacter();
        state.characters.unshift(sample);
        state.activeCharId = sample.id;
        ensureCharSubStates(sample.id);
        refreshAllUI();
        await Promise.all([saveGlobalMeta(), saveChatChunks(sample.id), saveCharMemoryAndLore(sample.id)]);
        showToast('✨ โหลดตัวละครตัวอย่าง "ลูน่า" แล้ว');
    };

    document.getElementById('btn-close-error').onclick = hideErrorBanner;
    document.getElementById('btn-retry-last').onclick = async () => {
        const char = getActiveCharacter();
        if (!char || state.isGenerating) return;
        const chatObj = state.chatsByChar[char.id];
        const lastMsg = chatObj?.messages?.[chatObj.messages.length - 1];
        await generateAssistantReply({
            isContinueMode: !lastMsg || lastMsg.role !== 'user',
            userPromptHint: lastMsg?.role === 'user' ? lastMsg.content : ''
        });
    };
    document.getElementById('btn-pwa-reload').onclick = () => window.location.reload();
    document.getElementById('btn-empty-cloud-sync').onclick = handleSignInClick;

    // เริ่มด้วยข้อความทักทาย
    document.getElementById('btn-start-greeting').onclick = async () => {
        const char = getActiveCharacter();
        if (!char) return;
        ensureCharSubStates(char.id);
        const chatObj = state.chatsByChar[char.id];

        if (char.greeting && char.greeting.trim()) {
            const greetingText = replacePlaceholders(char.greeting.trim(), char);
            chatObj.messages.push({
                id: generateId('msg'),
                role: 'model',
                content: greetingText,
                sceneSnapshot: JSON.parse(JSON.stringify(chatObj.currentScene)),
                statusSnapshot: JSON.parse(JSON.stringify(chatObj.currentStatus)),
                statusDiff: [],
                timestamp: Date.now()
            });
            renderChatMessages(true);
            renderSessionLists();
            await saveChatChunks(char.id);
        } else {
            await generateAssistantReply({ isContinueMode: false, userPromptHint: '' });
        }
    };

    // ส่งข้อความผู้เล่น
    const chatInput = document.getElementById('chat-input');
    const handleSendUserMessage = async () => {
        const char = getActiveCharacter();
        if (!char || state.isGenerating) return;
        const text = chatInput.value.trim();
        if (!text) return;

        chatInput.value = '';
        chatInput.style.height = 'auto';
        ensureCharSubStates(char.id);
        delete char.isUntouchedSample;
        const chatObj = state.chatsByChar[char.id];

        chatObj.messages.push({
            id: generateId('msg'),
            role: 'user',
            content: text,
            timestamp: Date.now()
        });
        renderChatMessages(true);
        renderSessionLists();
        await saveChatChunks(char.id);

        await generateAssistantReply({ isContinueMode: false, userPromptHint: text });
    };

    document.getElementById('btn-send-msg').onclick = handleSendUserMessage;
    chatInput.addEventListener('input', () => {
        chatInput.style.height = 'auto';
        chatInput.style.height = Math.min(chatInput.scrollHeight, 144) + 'px';
    });
    chatInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey && window.innerWidth >= 768) {
            e.preventDefault();
            handleSendUserMessage();
        }
    });

    // แท็บตัวละคร
    document.getElementById('edit-char-avatar-file').onchange = (e) => {
        const file = e.target.files?.[0];
        const char = getActiveCharacter();
        if (!file || !char) return;
        const reader = new FileReader();
        reader.onload = () => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const maxSide = 256;
                const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
                canvas.width = Math.round(img.width * scale);
                canvas.height = Math.round(img.height * scale);
                canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
                const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
                char.avatar = dataUrl;
                document.getElementById('edit-char-avatar-preview').src = dataUrl;
                renderCharacterList();
                renderHeaderInfo();
            };
            img.src = reader.result;
        };
        reader.readAsDataURL(file);
    };

    document.getElementById('btn-char-avatar-url').onclick = async () => {
        const char = getActiveCharacter();
        if (!char) return;
        const res = await openCustomModal({
            title: 'ใส่ลิงก์รูปตัวละคร',
            showInput: true,
            inputValue: char.avatar || '',
            inputPlaceholder: 'https://...',
            confirmText: 'ใช้รูปนี้'
        });
        if (!res?.confirmed || !res.inputValue.trim()) return;
        char.avatar = res.inputValue.trim();
        document.getElementById('edit-char-avatar-preview').src = char.avatar;
        renderCharacterList();
        renderHeaderInfo();
    };

    document.getElementById('toggle-scene-box').onclick = () => {
        const char = getActiveCharacter();
        if (!char) return;
        char.sceneConfig.enabled = !char.sceneConfig.enabled;
        renderCharacterEditorTab();
    };

    document.getElementById('btn-add-scene-field').onclick = () => {
        const char = getActiveCharacter();
        if (!char) return;
        char.sceneConfig.fields.push({ id: generateId('sf'), label: 'หัวข้อใหม่', value: '-', visible: true });
        renderSceneFieldsEditor();
    };

    document.getElementById('edit-dir-genre').oninput = (e) => {
        document.getElementById('dir-genre-count').textContent = `${e.target.value.length} / ${MAX_GENRE_TONE_CHARS}`;
    };
    document.getElementById('edit-dir-notes').oninput = (e) => {
        document.getElementById('dir-notes-count').textContent = `${e.target.value.length} / ${MAX_DIRECTOR_NOTES_CHARS}`;
    };

    document.getElementById('btn-toggle-director-spoiler').onclick = () => {
        const wrap = document.getElementById('director-notes-wrapper');
        const btn = document.getElementById('btn-toggle-director-spoiler');
        const isHidden = wrap.classList.contains('hidden');
        wrap.classList.toggle('hidden', !isHidden);
        btn.textContent = isHidden ? '🙈 ซ่อนสปอยล์' : '👁️ เปิดดู (สปอยล์)';
    };

    document.getElementById('btn-ai-brainstorm-director').onclick = async () => {
        const char = getActiveCharacter();
        if (!char) return;
        const btn = document.getElementById('btn-ai-brainstorm-director');
        btn.disabled = true;
        btn.textContent = '⏳ กำลังวิเคราะห์ปมและวางแผนเฉลย...';
        try {
            const msgs = (state.chatsByChar[char.id]?.messages || []).slice(-12);
            const contextTxt = msgs.map(m => `${m.role}: ${m.content}`).join('\n') || char.scenario;
            const prompt = `จากข้อมูลตัวละคร "${char.name}" (${char.persona}) และเรื่องราวที่ผ่านมา:\n${contextTxt}\n\nช่วยเขียน "บันทึกผู้กำกับ (ความลับและเฉลยปมเบื้องหลัง)" เป็นภาษาไทย 3-4 ข้อที่ทำให้เรื่องน่าติดตาม มีชั้นเชิง และหักมุมอย่างมีเหตุผล (ความยาวไม่เกิน 800 ตัวอักษร)`;
            const suggestion = await callGeminiAPI([{ role: 'user', parts: [{ text: prompt }] }], 'คุณคือนักเขียนบทมืออาชีพ ตอบเป็นภาษาไทยเท่านั้น', 0.8);
            const notesEl = document.getElementById('edit-dir-notes');
            notesEl.value = (notesEl.value ? notesEl.value + '\n\n' : '') + suggestion.slice(0, MAX_DIRECTOR_NOTES_CHARS);
            document.getElementById('dir-notes-count').textContent = `${notesEl.value.length} / ${MAX_DIRECTOR_NOTES_CHARS}`;
            showToast('✨ เพิ่มแนวคิดเฉลยลงบันทึกผู้กำกับแล้ว');
        } catch (e) {
            showToast(`❌ ${e.message || 'ให้ AI ช่วยคิดไม่สำเร็จ'}`);
        } finally {
            btn.disabled = false;
            btn.innerHTML = '<span>✨ ให้ AI ช่วยคิดเฉลยจากเรื่องที่ผ่านมา</span>';
        }
    };

    document.getElementById('btn-save-char').onclick = async () => {
        const char = getActiveCharacter();
        if (!char) return;
        delete char.isUntouchedSample;
        char.name = document.getElementById('edit-char-name').value.trim() || 'ตัวละคร';
        char.tagline = document.getElementById('edit-char-tagline').value.trim();
        char.persona = document.getElementById('edit-char-persona').value;
        char.scenario = document.getElementById('edit-char-scenario').value;
        char.speech = document.getElementById('edit-char-speech').value;
        char.greeting = document.getElementById('edit-char-greeting').value;
        char.sceneConfig.world = document.getElementById('edit-scene-world').value.trim();

        char.director.replyLength = document.getElementById('edit-dir-reply-length').value;
        char.director.genre = document.getElementById('edit-dir-genre').value.slice(0, MAX_GENRE_TONE_CHARS);
        char.director.notes = document.getElementById('edit-dir-notes').value.slice(0, MAX_DIRECTOR_NOTES_CHARS);
        char.director.worldMoveInterval = parseInt(document.getElementById('edit-dir-world-move').value, 10) || 0;

        const chatObj = state.chatsByChar[char.id];
        if (chatObj) {
            chatObj.currentScene.enabled = char.sceneConfig.enabled;
            chatObj.currentScene.world = char.sceneConfig.world;
            chatObj.currentScene.fields = char.sceneConfig.fields.map(f => {
                const existing = (chatObj.currentScene.fields || []).find(old => old.id === f.id);
                return { ...f, value: existing ? existing.value : f.value };
            });
        }

        renderCharacterList();
        renderHeaderInfo();
        renderChatMessages(false);
        await Promise.all([saveGlobalMeta(), saveChatChunks(char.id)]);
        showToast('💾 บันทึกข้อมูลตัวละครเรียบร้อยแล้ว');
    };

    // ปุ่มคัดลอกข้อมูลบอทพร้อมเผยแพร่ (DokiChat / Rubii / Khui)
    document.getElementById('btn-copy-bot-sheet').onclick = () => {
        const char = getActiveCharacter();
        if (!char) return;
        const draftChar = {
            ...char,
            name: document.getElementById('edit-char-name').value.trim() || char.name,
            tagline: document.getElementById('edit-char-tagline').value.trim(),
            persona: document.getElementById('edit-char-persona').value,
            scenario: document.getElementById('edit-char-scenario').value,
            speech: document.getElementById('edit-char-speech').value,
            greeting: document.getElementById('edit-char-greeting').value
        };
        const loreEntries = state.lorebookByChar[char.id] || [];
        const sheet = buildBotPublishSheet(draftChar, loreEntries);
        copyTextFallback(sheet, '📋 คัดลอกข้อมูลบอท (พร้อมเผยแพร่) แล้ว');
    };

    document.getElementById('btn-delete-char').onclick = async () => {
        const char = getActiveCharacter();
        if (!char) return;
        const res = await openCustomModal({
            title: `ลบตัวละคร "${char.name}"?`,
            desc: 'ประวัติแชท ความจำ และคลังเรื่องของตัวละครนี้จะถูกลบออกทั้งหมด',
            confirmText: 'ลบตัวละคร'
        });
        if (!res?.confirmed) return;

        const delId = char.id;
        state.characters = state.characters.filter(c => c.id !== delId);
        delete state.sessionsByChar[delId];
        delete state.chatsByChar[delId];
        delete state.memoryByChar[delId];
        delete state.lorebookByChar[delId];

        state.activeCharId = state.characters.length > 0 ? state.characters[0].id : null;
        refreshAllUI();
        await saveGlobalMeta();
        showToast('🗑️ ลบตัวละครแล้ว');
    };

    // แท็บความจำ
    document.getElementById('toggle-auto-summarize').onclick = async () => {
        const char = getActiveCharacter();
        if (!char) return;
        const mem = state.memoryByChar[char.id];
        mem.autoSummarize = mem.autoSummarize === false;
        renderMemoryTab();
        await saveCharMemoryAndLore(char.id);
    };

    const runManualSummarizeNow = async () => {
        const char = getActiveCharacter();
        if (!char || state.isSummarizing) return;
        const msgs = state.chatsByChar[char.id]?.messages || [];
        if (msgs.length === 0) {
            showToast('⚠️ ยังไม่มีข้อความให้สรุป');
            return;
        }
        const info = getUnsummarizedRangeInfo(char.id);
        const defaultStart = info.hasUnsummarized ? info.startIdx : Math.max(1, msgs.length - SUMMARY_BATCH_SIZE + 1);
        const defaultEnd = info.hasUnsummarized ? info.endIdx : msgs.length;

        const res = await openCustomModal({
            title: '📝 สรุปช่วงข้อความเป็นบท',
            desc: `เลือกช่วงหมายเลขข้อความที่ต้องการให้ AI สรุปเป็นบทและสกัดข้อเท็จจริงสำคัญ (มีทั้งหมด ${msgs.length} ข้อความ)`,
            showRange: true,
            rangeStart: defaultStart,
            rangeEnd: defaultEnd,
            confirmText: 'เริ่มสรุปบท'
        });
        if (!res?.confirmed) return;

        const s = Math.max(1, Math.min(msgs.length, res.rangeStart));
        const e = Math.max(s, Math.min(msgs.length, res.rangeEnd));

        state.isSummarizing = true;
        showToast('⏳ กำลังสรุปบทและคัดกรองความจำ...');
        try {
            const ok = await summarizeMessageRange(char.id, s, e, { onRendered: renderMemoryTab });
            showToast(ok ? '✅ สรุปบทเรียบร้อยแล้ว' : '⚠️ สรุปบทไม่สำเร็จ ดูสาเหตุที่แถบแจ้งเตือน');
        } finally {
            state.isSummarizing = false;
        }
    };

    document.getElementById('btn-summarize-now').onclick = runManualSummarizeNow;
    document.getElementById('btn-banner-summarize-now').onclick = runManualSummarizeNow;

    document.getElementById('btn-summarize-all').onclick = async () => {
        const char = getActiveCharacter();
        if (!char || state.isSummarizing) return;
        const msgs = state.chatsByChar[char.id]?.messages || [];
        const info = getUnsummarizedRangeInfo(char.id);
        if (!info.hasUnsummarized) {
            showToast('✅ สรุปครบทุกข้อความที่มีอยู่แล้ว');
            return;
        }

        state.isSummarizing = true;
        state.stopSummarizeAll = false;
        const progBox = document.getElementById('summarize-all-progress');
        const progStatus = document.getElementById('summarize-all-status');
        const progBar = document.getElementById('summarize-all-bar');
        progBox.classList.remove('hidden');

        const initialStart = info.startIdx;
        const totalToCover = Math.max(1, msgs.length - initialStart + 1);

        try {
            while (!state.stopSummarizeAll) {
                const cur = getUnsummarizedRangeInfo(char.id);
                if (!cur.hasUnsummarized) break;
                const done = cur.startIdx - initialStart;
                const pct = Math.min(98, Math.round((done / totalToCover) * 100));
                progStatus.textContent = `กำลังสรุปข้อความ #${cur.startIdx}–#${cur.endIdx}...`;
                progBar.style.width = `${pct}%`;

                const ok = await summarizeMessageRange(char.id, cur.startIdx, cur.endIdx, { onRendered: renderMemoryTab });
                if (!ok) break;
            }
            progBar.style.width = '100%';
            showToast(state.stopSummarizeAll ? '⏹️ หยุดการสรุปทั้งหมดแล้ว' : '🎉 สรุปเรื่องที่ผ่านมาทั้งหมดเรียบร้อยแล้ว');
        } finally {
            state.isSummarizing = false;
            setTimeout(() => progBox.classList.add('hidden'), 1200);
        }
    };

    document.getElementById('btn-stop-summarize-all').onclick = () => {
        state.stopSummarizeAll = true;
    };

    document.getElementById('btn-compress-arcs-now').onclick = async () => {
        const char = getActiveCharacter();
        if (!char) return;
        const mem = state.memoryByChar[char.id];
        if ((mem.chapters || []).length < KEEP_RECENT_CHAPTERS + 2) {
            showToast(`ℹ️ ต้องมีบทอย่างน้อย ${KEEP_RECENT_CHAPTERS + 2} บทขึ้นไปเพื่อรวบบทเก่าเป็นภาค (คง 2 บทล่าสุดไว้)`);
            return;
        }
        showToast('⏳ กำลังรวบบทเก่าเป็นภาค...');
        const ok = await compressOldChaptersToArc(char.id, true);
        renderMemoryTab();
        showToast(ok ? '📦 รวมบทเก่าเป็นภาคเรียบร้อยแล้ว' : '⚠️ รวมเป็นภาคไม่สำเร็จ');
    };

    document.getElementById('btn-add-arc').onclick = async () => {
        const char = getActiveCharacter();
        if (!char) return;
        const res = await openCustomModal({
            title: 'เพิ่มเรื่องย่อระดับภาคเอง',
            showInput: true,
            inputPlaceholder: 'ชื่อภาค เช่น ภาคที่ 1: จุดเริ่มต้นที่เมืองท่า',
            showTextarea: true,
            textareaPlaceholder: 'สรุปเหตุการณ์หลักของภาคนี้...',
            confirmText: 'เพิ่มภาค'
        });
        if (!res?.confirmed || !res.textareaValue.trim()) return;
        const msgsLen = (state.chatsByChar[char.id]?.messages || []).length;
        state.memoryByChar[char.id].arcs.push({
            id: generateId('arc'),
            startMsgIndex: 1,
            endMsgIndex: Math.max(1, msgsLen),
            title: res.inputValue.trim() || 'ภาคที่กำหนดเอง',
            summary: res.textareaValue.trim()
        });
        renderMemoryTab();
        await saveCharMemoryAndLore(char.id);
    };

    document.getElementById('btn-add-chapter').onclick = async () => {
        const char = getActiveCharacter();
        if (!char) return;
        const res = await openCustomModal({
            title: 'เพิ่มเรื่องย่อเป็นบทเอง',
            showInput: true,
            inputPlaceholder: 'ชื่อบท เช่น บทที่ 1: การพบกันครั้งแรก',
            showTextarea: true,
            textareaPlaceholder: 'สรุปเหตุการณ์สำคัญในบทนี้...',
            confirmText: 'เพิ่มบท'
        });
        if (!res?.confirmed || !res.textareaValue.trim()) return;
        const msgsLen = (state.chatsByChar[char.id]?.messages || []).length;
        state.memoryByChar[char.id].chapters.push({
            id: generateId('chap'),
            startMsgIndex: Math.max(1, msgsLen),
            endMsgIndex: Math.max(1, msgsLen),
            title: res.inputValue.trim() || 'บทที่กำหนดเอง',
            summary: res.textareaValue.trim()
        });
        renderMemoryTab();
        await saveCharMemoryAndLore(char.id);
    };

    document.getElementById('btn-add-fact').onclick = async () => {
        const char = getActiveCharacter();
        if (!char) return;
        const res = await openCustomModal({
            title: 'เพิ่มข้อเท็จจริงสำคัญ',
            selectOptions: FACT_CATEGORIES.map(c => ({ value: c, label: c })),
            selectValue: FACT_CATEGORIES[0],
            showTextarea: true,
            textareaPlaceholder: 'เช่น ลูน่าแพ้เกสรดอกลิลลี่อย่างรุนแรง...',
            confirmText: 'บันทึกข้อเท็จจริง'
        });
        if (!res?.confirmed || !res.textareaValue.trim()) return;
        const mem = state.memoryByChar[char.id];
        mem.facts.push({
            id: generateId('fact'),
            category: res.selectValue,
            text: res.textareaValue.trim()
        });
        enforceActiveFactsLimits(mem);
        renderMemoryTab();
        await saveCharMemoryAndLore(char.id);
    };

    document.getElementById('btn-toggle-archived-facts').onclick = () => {
        const list = document.getElementById('archived-facts-list');
        const chev = document.getElementById('archived-facts-chevron');
        const hidden = list.classList.contains('hidden');
        list.classList.toggle('hidden', !hidden);
        chev.textContent = hidden ? '▲ ซ่อน' : '▼ เปิดดู';
    };

    // แท็บคลังเรื่อง
    document.getElementById('btn-add-lorebook').onclick = () => openLorebookEditorModal(null);
    document.getElementById('lorebook-search').oninput = () => renderLorebookTab();

    // แท็บสถานะ
    document.getElementById('toggle-char-status').onclick = () => {
        const char = getActiveCharacter();
        if (!char) return;
        char.statusConfig.charEnabled = !char.statusConfig.charEnabled;
        renderStatusTab();
    };
    document.getElementById('toggle-player-status').onclick = () => {
        const char = getActiveCharacter();
        if (!char) return;
        char.statusConfig.playerEnabled = !char.statusConfig.playerEnabled;
        renderStatusTab();
    };
    document.getElementById('toggle-affection').onclick = () => {
        const char = getActiveCharacter();
        if (!char) return;
        char.statusConfig.affectionEnabled = !char.statusConfig.affectionEnabled;
        renderStatusTab();
    };
    document.getElementById('toggle-elsewhere').onclick = () => {
        const char = getActiveCharacter();
        if (!char) return;
        char.statusConfig.elsewhereEnabled = !char.statusConfig.elsewhereEnabled;
        renderStatusTab();
    };

    document.getElementById('btn-add-char-stat').onclick = () => {
        const char = getActiveCharacter();
        if (!char) return;
        const item = { id: generateId('cs'), label: 'ค่าใหม่', type: 'text', value: 'ปกติ', min: 0, max: 100 };
        char.statusConfig.charStats.push({ ...item });
        state.chatsByChar[char.id].currentStatus.charStats.push({ ...item });
        renderStatusTab();
    };
    document.getElementById('btn-add-player-stat').onclick = () => {
        const char = getActiveCharacter();
        if (!char) return;
        const item = { id: generateId('ps'), label: 'ค่าใหม่', type: 'number', value: 100, min: 0, max: 100 };
        char.statusConfig.playerStats.push({ ...item });
        state.chatsByChar[char.id].currentStatus.playerStats.push({ ...item });
        renderStatusTab();
    };
    document.getElementById('btn-add-affection').onclick = () => {
        const char = getActiveCharacter();
        if (!char) return;
        const item = { id: generateId('af'), name: 'ตัวละครใหม่', value: 0, note: 'เพิ่งรู้จัก' };
        char.statusConfig.affections.push({ ...item });
        state.chatsByChar[char.id].currentStatus.affections.push({ ...item });
        renderStatusTab();
    };

    document.getElementById('btn-save-status-config').onclick = async () => {
        const char = getActiveCharacter();
        if (!char) return;
        char.statusConfig.affectionMaxDelta = Math.max(1, parseInt(document.getElementById('affection-max-delta').value, 10) || 5);
        char.statusConfig.elsewhereFrequency = parseInt(document.getElementById('elsewhere-frequency').value, 10) || 3;
        renderChatMessages(false);
        await Promise.all([saveGlobalMeta(), saveChatChunks(char.id)]);
        showToast('💾 บันทึกการตั้งค่าสถานะเรียบร้อยแล้ว');
    };

    // แท็บสไตล์
    document.getElementById('btn-create-style-tag').onclick = () => openTagEditorModal(null);
    document.getElementById('btn-restore-preset-tags').onclick = async () => {
        const existingNames = new Set(state.styleTags.map(t => t.name));
        DEFAULT_STYLE_TAGS.forEach(def => {
            if (!existingNames.has(def.name)) {
                state.styleTags.push(JSON.parse(JSON.stringify(def)));
            }
        });
        updateScopedStyles();
        renderStyleTagsList();
        await saveGlobalMeta();
        showToast('↺ คืนค่าแท็กสำเร็จรูปแล้ว');
    };

    document.getElementById('tag-modal-close-x').onclick = () => document.getElementById('tag-editor-modal').classList.add('hidden');
    document.getElementById('tag-modal-btn-cancel').onclick = () => document.getElementById('tag-editor-modal').classList.add('hidden');
    document.getElementById('tag-edit-js-toggle').onclick = () => {
        const cur = document.getElementById('tag-edit-js-toggle').getAttribute('aria-checked') === 'true';
        setTagModalJsToggle(!cur);
    };
    document.getElementById('btn-tag-modal-preview').onclick = previewTagInModal;

    document.getElementById('tag-modal-btn-save').onclick = async () => {
        const name = document.getElementById('tag-edit-name').value.trim();
        if (!name) {
            showToast('⚠️ กรุณากรอกชื่อแท็ก');
            return;
        }
        const aiDesc = document.getElementById('tag-edit-ai-desc').value.trim();
        const html = document.getElementById('tag-edit-html').value;
        const css = document.getElementById('tag-edit-css').value;
        const jsEnabled = document.getElementById('tag-edit-js-toggle').getAttribute('aria-checked') === 'true';
        const js = document.getElementById('tag-edit-js').value;

        if (editingTagId) {
            const tag = state.styleTags.find(t => t.id === editingTagId);
            if (tag) Object.assign(tag, { name, aiDesc, html, css, jsEnabled, js });
        } else {
            const newId = generateId('tag');
            state.styleTags.push({ id: newId, name, aiDesc, html, css, jsEnabled, js });
            const char = getActiveCharacter();
            if (char) char.enabledTagIds = Array.from(new Set([...(char.enabledTagIds || []), newId]));
        }

        document.getElementById('tag-editor-modal').classList.add('hidden');
        updateScopedStyles();
        renderStyleTagsList();
        renderChatMessages(false);
        await saveGlobalMeta();
        showToast('💾 บันทึกแท็กเรียบร้อยแล้ว');
    };

    document.getElementById('btn-save-card-styles').onclick = async () => {
        const container = document.getElementById('card-styles-editor-container');
        ['top', 'bottom', 'elsewhere'].forEach(pos => {
            const htmlInp = container.querySelector(`[data-card-input-html="${pos}"]`);
            const cssInp = container.querySelector(`[data-card-input-css="${pos}"]`);
            const jsInp = container.querySelector(`[data-card-input-js="${pos}"]`);
            if (htmlInp && cssInp && jsInp && state.cardStyles[pos].mode === 'custom') {
                state.cardStyles[pos].html = htmlInp.value;
                state.cardStyles[pos].css = cssInp.value;
                state.cardStyles[pos].js = jsInp.value;
            }
        });
        updateScopedStyles();
        renderChatMessages(false);
        await saveGlobalMeta();
        showToast('💾 บันทึกสไตล์การ์ดสถานะทั้งหมดแล้ว');
    };

    // แท็บโปรไฟล์ฉัน
    document.getElementById('btn-save-myprofile').onclick = async () => {
        state.userProfile.name = document.getElementById('my-profile-name').value.trim() || 'ผู้เล่น';
        state.userProfile.pronouns = document.getElementById('my-profile-pronouns').value.trim() || 'ฉัน/คุณ';
        state.userProfile.honorific = document.getElementById('my-profile-honorific').value.trim();
        state.userProfile.desc = document.getElementById('my-profile-desc').value;

        renderHeaderInfo();
        renderChatMessages(false);
        await saveGlobalMeta();
        showToast('💾 บันทึกโปรไฟล์ฉันเรียบร้อยแล้ว');
    };

    // แท็บตั้งค่า & สำรองข้อมูล
    document.getElementById('btn-save-settings').onclick = async () => {
        state.settings.replyLength = document.getElementById('set-reply-length').value;
        state.settings.historyLimit = parseInt(document.getElementById('set-history-limit').value, 10) || 20;
        state.settings.aiModel = document.getElementById('set-ai-model')?.value || DEFAULT_MODEL_NAME;
        state.settings.customApiKey = (document.getElementById('set-custom-api-key')?.value || '').trim();
        renderProfileAndSettingsTabs();
        updateContextInfoBar();
        await saveGlobalMeta();
        showToast('💾 บันทึกการตั้งค่าเรียบร้อยแล้ว');
    };

    document.getElementById('btn-copy-all-chat').onclick = () => {
        const char = getActiveCharacter();
        if (!char) return;
        const msgs = state.chatsByChar[char.id]?.messages || [];
        if (msgs.length === 0) {
            showToast('⚠️ ยังไม่มีบทสนทนาให้คัดลอก');
            return;
        }
        const userName = state.userProfile?.name || 'ผู้เล่น';
        const text = msgs.map((m, i) => `[#${i + 1}] ${m.role === 'user' ? userName : char.name}:\n${m.content}`).join('\n\n---\n\n');
        copyTextFallback(text);
    };

    document.getElementById('btn-copy-backup-text').onclick = () => {
        copyTextFallback(JSON.stringify(buildBackupPayload()));
    };

    document.getElementById('btn-paste-restore-text').onclick = async () => {
        const res = await openCustomModal({
            title: '📥 วางโค้ดสำรองเพื่อกู้คืนข้อมูล',
            desc: 'วางข้อความ JSON ที่คัดลอกไว้ลงในช่องด้านล่าง (ข้อมูลปัจจุบันจะถูกแทนที่)',
            showTextarea: true,
            textareaPlaceholder: '{"version":3,...}',
            confirmText: 'กู้คืนข้อมูล'
        });
        if (!res?.confirmed || !res.textareaValue.trim()) return;
        try {
            const parsed = JSON.parse(res.textareaValue.trim());
            await restoreFromBackupObject(parsed, refreshAllUI);
            showToast('🎉 กู้คืนข้อมูลจากโค้ดสำรองสำเร็จ');
        } catch (err) {
            showToast(`❌ กู้คืนไม่สำเร็จ: ${err.message}`);
        }
    };

    document.getElementById('btn-export-backup').onclick = () => {
        const jsonStr = JSON.stringify(buildBackupPayload(), null, 2);
        const blob = new Blob([jsonStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `roleplay_backup_${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('⬇️ ดาวน์โหลดไฟล์สำรองแล้ว');
    };

    document.getElementById('input-import-backup').onchange = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async () => {
            try {
                const parsed = JSON.parse(String(reader.result || ''));
                await restoreFromBackupObject(parsed, refreshAllUI);
                showToast('🎉 นำเข้าไฟล์สำรองสำเร็จ');
            } catch (err) {
                showToast(`❌ ไฟล์สำรองไม่ถูกต้อง: ${err.message}`);
            } finally {
                e.target.value = '';
            }
        };
        reader.readAsText(file);
    };

    document.getElementById('btn-recover-cloud-orphans').onclick = async () => {
        showToast('🔍 กำลังสแกนหาข้อมูลที่ตกค้างในคลาวด์...');
        await scanAndRecoverOrphanedCharacters({ silent: false, onRecovered: refreshAllUI });
    };
}

// ==========================================
// 8. เริ่มต้นระบบ (Local IndexedDB -> Firebase Google Auth -> Firestore Sync)
// ==========================================
async function handleFirebaseAuthStateChanged(user) {
    renderCloudSyncUI();
    if (!user) return;

    const hadLocalRealData = hasRealUserData();
    const localSnapshot = hadLocalRealData ? buildBackupPayload() : null;

    const loadRes = await loadAllFromFirestore();
    if (!loadRes.ok) {
        showErrorBanner(
            'เชื่อมต่อคลาวด์ไม่สำเร็จ (แสดงข้อมูลในเครื่อง)',
            'ระบบป้องกันไม่ให้เขียนทับข้อมูลบนคลาวด์แล้ว กรุณารีเฟรชเมื่ออินเทอร์เน็ตเสถียรครับ'
        );
        refreshAllUI();
        return;
    }

    await scanAndRecoverOrphanedCharacters({ silent: true, onRecovered: refreshAllUI });

    // ป้องกันข้อมูลในเครื่องหายตอนล็อกอินครั้งแรกกับบัญชี Firestore ที่ยังว่างเปล่า
    const cloudIsEmpty = !loadRes.metaExisted || state.characters.length === 0 || !hasRealUserData();
    if (cloudIsEmpty && hadLocalRealData && localSnapshot) {
        applyBackupObjectToState(localSnapshot);
        refreshAllUI();
        await uploadAllStateToFirestore();
        showToast('☁️ อัปโหลดข้อมูลเดิมจากเครื่องขึ้นคลาวด์ให้แล้ว');
        return;
    }

    if (state.characters.length === 0) {
        const sample = createSampleCharacter();
        state.characters.push(sample);
        state.activeCharId = sample.id;
        ensureCharSubStates(sample.id);
        if (!loadRes.metaExisted) await saveGlobalMeta();
    }

    refreshAllUI();
    showToast('☁️ ซิงก์ข้อมูลจากคลาวด์เรียบร้อยแล้ว');
}

async function bootstrapApp() {
    bindAllEvents();

    // 1. โหลดข้อมูลจาก IndexedDB ในเครื่องก่อนทันที เพื่อให้หน้าแอปขึ้นเร็วแม้ไม่มีเน็ต
    const localData = await loadLocalBackup();
    if (localData && Array.isArray(localData.characters) && localData.characters.length > 0) {
        try {
            applyBackupObjectToState(localData);
        } catch (e) {
            console.warn('Local backup restore warning:', e);
        }
    }

    if (state.characters.length === 0) {
        const sample = createSampleCharacter();
        state.characters.push(sample);
        state.activeCharId = sample.id;
        ensureCharSubStates(sample.id);
    }

    refreshAllUI();

    // 2. เชื่อมต่อ Firebase หากผู้ใช้ตั้งค่าไว้แล้ว
    await initFirebaseIfConfigured(handleFirebaseAuthStateChanged);
    renderCloudSyncUI();
}

// ลงทะเบียน Service Worker สำหรับติดตั้งเป็น PWA บนมือถือ
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch((err) => {
            console.warn('SW registration skipped:', err);
        });
    });
}

window.addEventListener('DOMContentLoaded', bootstrapApp);
