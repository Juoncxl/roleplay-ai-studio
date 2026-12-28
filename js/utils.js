import { state } from './state.js';

export function generateId(prefix = 'id') {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getUtf8ByteLength(str) {
    return new TextEncoder().encode(str || '').length;
}

export function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function replacePlaceholders(text, char) {
    const userName = (state.userProfile?.name || 'ผู้เล่น').trim() || 'ผู้เล่น';
    const charName = (char?.name || 'ตัวละคร').trim() || 'ตัวละคร';
    return String(text || '')
        .replace(/\{\{\s*user\s*\}\}/gi, userName)
        .replace(/\{\{\s*char\s*\}\}/gi, charName);
}

export function extractJsonFromText(text) {
    const cleaned = String(text || '').replace(/```json/gi, '').replace(/```/g, '').trim();
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) return null;
    try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    } catch (e) {
        return null;
    }
}

export function showToast(msg, duration = 2600) {
    const box = document.getElementById('toast-box');
    if (!box) return;
    box.textContent = msg;
    box.classList.remove('hidden');
    clearTimeout(box._timer);
    box._timer = setTimeout(() => {
        box.classList.add('hidden');
    }, duration);
}

export function showErrorBanner(title, msg) {
    const banner = document.getElementById('error-banner');
    if (!banner) return;
    document.getElementById('error-banner-title').textContent = title;
    document.getElementById('error-banner-msg').textContent = msg;
    banner.classList.remove('hidden');
}

export function hideErrorBanner() {
    const banner = document.getElementById('error-banner');
    if (banner) banner.classList.add('hidden');
}

export function copyTextFallback(text, successMsg = '📋 คัดลอกเรียบร้อยแล้ว') {
    if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(() => {
            showToast(successMsg);
        }).catch(() => {
            legacyCopyText(text, successMsg);
        });
        return;
    }
    legacyCopyText(text, successMsg);
}

function legacyCopyText(text, successMsg) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try {
        document.execCommand('copy');
        showToast(successMsg);
    } catch (e) {
        showToast('❌ คัดลอกไม่สำเร็จ');
    }
    document.body.removeChild(ta);
}

/**
 * รวมข้อมูลบอท (ตัวละคร + คลังเรื่องที่เปิดใช้งาน) เป็นชีทข้อความพร้อมคัดลอกไปเผยแพร่บน DokiChat / Rubii / Khui
 * คง {{user}} และ {{char}} ไว้ตามต้นฉบับเพื่อให้เอาไปวางใช้ต่อได้ทันที
 */
export function buildBotPublishSheet(char, lorebookEntries = []) {
    if (!char) return '';
    const sections = [];
    sections.push(`# ${char.name || 'ตัวละคร'}`);

    if (char.tagline && char.tagline.trim()) {
        sections.push(`## คำโปรย\n${char.tagline.trim()}`);
    }
    if (char.persona && char.persona.trim()) {
        sections.push(`## บุคลิกและประวัติ\n${char.persona.trim()}`);
    }
    if (char.scenario && char.scenario.trim()) {
        sections.push(`## ฉากและสถานการณ์\n${char.scenario.trim()}`);
    }
    if (char.speech && char.speech.trim()) {
        sections.push(`## การพูด สรรพนาม คำเรียก\n${char.speech.trim()}`);
    }
    if (char.greeting && char.greeting.trim()) {
        sections.push(`## ข้อความทักทายแรก\n${char.greeting.trim()}`);
    }

    const activeLore = (lorebookEntries || []).filter(item => item.enabled !== false && item.content && item.content.trim());
    if (activeLore.length > 0) {
        const loreLines = activeLore.map((item, idx) => {
            const kw = item.keywords ? ` (คีย์เวิร์ด: ${item.keywords})` : '';
            const always = item.alwaysSend ? ' [ส่งทุกครั้ง]' : '';
            return `### ${idx + 1}. ${item.title || 'ข้อมูลเสริม'}${always}${kw}\n${item.content.trim()}`;
        });
        sections.push(`## คลังเรื่อง (Lorebook)\n${loreLines.join('\n\n')}`);
    }

    return sections.join('\n\n');
}

// Modal กลางสำหรับยืนยัน/แก้ไข/กรอกข้อมูล
export function openCustomModal(options) {
    return new Promise((resolve) => {
        const modal = document.getElementById('custom-modal');
        const titleEl = document.getElementById('modal-title');
        const descEl = document.getElementById('modal-desc');
        const selectWrap = document.getElementById('modal-select-wrap');
        const selectLabel = document.getElementById('modal-select-label');
        const selectEl = document.getElementById('modal-select');
        const inputEl = document.getElementById('modal-input');
        const textareaEl = document.getElementById('modal-textarea');
        const rangeWrap = document.getElementById('modal-range-wrap');
        const rangeStart = document.getElementById('modal-range-start');
        const rangeEnd = document.getElementById('modal-range-end');
        const dynBody = document.getElementById('modal-dynamic-body');
        const btnCancel = document.getElementById('modal-btn-cancel');
        const btnConfirm = document.getElementById('modal-btn-confirm');

        titleEl.textContent = options.title || 'ยืนยัน';
        descEl.classList.toggle('hidden', !options.desc);
        descEl.textContent = options.desc || '';

        selectWrap.classList.toggle('hidden', !options.selectOptions);
        if (options.selectOptions) {
            selectLabel.textContent = options.selectLabel || 'เลือกหมวดหมู่';
            selectEl.innerHTML = options.selectOptions.map(opt =>
                `<option value="${escapeHtml(opt.value)}" ${opt.value === options.selectValue ? 'selected' : ''}>${escapeHtml(opt.label)}</option>`
            ).join('');
        }

        inputEl.classList.toggle('hidden', !options.showInput);
        inputEl.value = options.inputValue || '';
        inputEl.placeholder = options.inputPlaceholder || '';

        textareaEl.classList.toggle('hidden', !options.showTextarea);
        textareaEl.value = options.textareaValue || '';
        textareaEl.placeholder = options.textareaPlaceholder || '';

        rangeWrap.classList.toggle('hidden', !options.showRange);
        if (options.showRange) {
            rangeStart.value = options.rangeStart || 1;
            rangeEnd.value = options.rangeEnd || 1;
        }

        dynBody.classList.toggle('hidden', !options.dynamicHtml);
        dynBody.innerHTML = options.dynamicHtml || '';

        btnConfirm.textContent = options.confirmText || 'ยืนยัน';
        btnCancel.classList.toggle('hidden', options.hideCancel === true);

        modal.classList.remove('hidden');
        modal.classList.add('flex');

        const cleanup = (result) => {
            modal.classList.add('hidden');
            modal.classList.remove('flex');
            btnCancel.onclick = null;
            btnConfirm.onclick = null;
            resolve(result);
        };

        btnCancel.onclick = () => cleanup(null);
        btnConfirm.onclick = () => {
            cleanup({
                confirmed: true,
                selectValue: selectEl.value,
                inputValue: inputEl.value,
                textareaValue: textareaEl.value,
                rangeStart: parseInt(rangeStart.value, 10) || 1,
                rangeEnd: parseInt(rangeEnd.value, 10) || 1,
                dynBody
            });
        };
    });
}
