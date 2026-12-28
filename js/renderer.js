import { CARD_COLOR_THEMES, CARD_PRESETS } from './constants.js';
import { state } from './state.js';
import { escapeHtml } from './utils.js';

export function scopeCssRules(rawCss, scopeSelector) {
    if (!rawCss || !rawCss.trim()) return '';
    // แปลงกฎ CSS พื้นฐานให้จำกัดขอบเขตอยู่ใต้ scopeSelector เพื่อไม่ให้รั่วไปโดนส่วนอื่นของแอป
    return rawCss.replace(/([^{}@]+)\{/g, (match, selectors) => {
        const trimmed = selectors.trim();
        if (!trimmed || trimmed.startsWith('@') || trimmed === 'from' || trimmed === 'to' || /^\d+%$/.test(trimmed)) {
            return match;
        }
        const scoped = trimmed
            .split(',')
            .map(s => {
                const sel = s.trim();
                if (!sel) return '';
                if (sel === ':root' || sel === 'root') return scopeSelector;
                return `${scopeSelector} ${sel}`;
            })
            .filter(Boolean)
            .join(', ');
        return `${scoped} {`;
    });
}

export function updateScopedStyles() {
    const styleEl = document.getElementById('dynamic-scoped-styles');
    if (!styleEl) return;
    const cssChunks = [];

    // CSS ของแท็กในเนื้อเรื่อง
    (state.styleTags || []).forEach(tag => {
        if (tag.css) {
            cssChunks.push(scopeCssRules(tag.css, `[data-tag-id="${tag.id}"]`));
        }
    });

    // CSS ของการ์ดสถานะทั้ง 3 ตำแหน่ง
    ['top', 'bottom', 'elsewhere'].forEach(pos => {
        const cs = state.cardStyles?.[pos];
        if (cs && cs.mode === 'custom' && cs.css) {
            cssChunks.push(scopeCssRules(cs.css, `[data-card-scope="${pos}"]`));
        }
    });

    styleEl.textContent = cssChunks.join('\n');
}

export function executeScopedScripts(containerEl) {
    if (!containerEl) return;

    // 1. รัน JS ของแท็กในเนื้อเรื่อง (เฉพาะแท็กที่เปิดสวิตช์ JS)
    const tagNodes = containerEl.querySelectorAll('[data-tag-id]');
    tagNodes.forEach(node => {
        if (node.dataset.jsExecuted === '1') return;
        node.dataset.jsExecuted = '1';
        const tagId = node.getAttribute('data-tag-id');
        const tagDef = (state.styleTags || []).find(t => t.id === tagId);
        if (tagDef && tagDef.jsEnabled && tagDef.js && tagDef.js.trim()) {
            try {
                const params = JSON.parse(node.getAttribute('data-tag-params') || '[]');
                const fn = new Function('el', 'params', tagDef.js);
                fn(node, params);
            } catch (err) {
                console.warn(`Tag JS Error (${tagDef.name}):`, err);
            }
        }
    });

    // 2. รัน JS ของการ์ดสถานะทั้ง 3 ตำแหน่ง (root = การ์ดนี้, fields = ค่าทั้งหมด)
    const cardNodes = containerEl.querySelectorAll('[data-card-scope]');
    cardNodes.forEach(node => {
        if (node.dataset.jsExecuted === '1') return;
        node.dataset.jsExecuted = '1';
        const pos = node.getAttribute('data-card-scope');
        const previewPresetId = node.getAttribute('data-preview-preset');
        let jsCode = '';
        if (previewPresetId && CARD_PRESETS[previewPresetId]?.[pos]) {
            jsCode = CARD_PRESETS[previewPresetId][pos].js || '';
        } else {
            const cs = state.cardStyles?.[pos];
            if (cs && cs.mode === 'custom' && cs.js) {
                jsCode = cs.js;
            }
        }
        if (jsCode && jsCode.trim()) {
            try {
                const fields = JSON.parse(node.getAttribute('data-card-fields') || '{}');
                const fn = new Function('root', 'fields', jsCode);
                fn(node, fields);
            } catch (err) {
                console.warn(`Card JS Error (${pos}):`, err);
            }
        }
    });
}

export function renderSingleTagBox(tagName, args) {
    const tagDef = (state.styleTags || []).find(t => t.name.trim() === tagName.trim());
    if (!tagDef) {
        return `<span class="inline-block px-2 py-0.5 bg-slate-800 border border-slate-700 rounded text-xs text-indigo-300">&lt;&lt;${escapeHtml(tagName)}|${args.map(escapeHtml).join('|')}&gt;&gt;</span>`;
    }
    let html = String(tagDef.html || '');
    html = html.replace(/\{\{\s*(\d+)\s*\}\}/g, (_, idxStr) => {
        const idx = parseInt(idxStr, 10) - 1;
        return escapeHtml(args[idx] ?? '');
    });
    const encodedParams = escapeHtml(JSON.stringify(args));
    return `<div data-tag-id="${escapeHtml(tagDef.id)}" data-tag-params="${encodedParams}" class="my-1.5">${html}</div>`;
}

export function formatRoleplayText(rawText, isModel = false) {
    let text = String(rawText || '');
    const tagPlaceholders = [];

    // แยกแท็ก <<ชื่อแท็ก|ช่อง1|ช่อง2...>> ออกมาก่อนเพื่อไม่ให้ถูก escapeHtml
    text = text.replace(/<<([^<>|]+)\|([^<>]+)>>/g, (_, tagName, rest) => {
        const args = rest.split('|').map(s => s.trim());
        const token = `___RP_TAG_${tagPlaceholders.length}___`;
        tagPlaceholders.push(renderSingleTagBox(tagName, args));
        return token;
    });

    const paragraphs = text.split(/\n+/).map(p => p.trim()).filter(Boolean);
    const htmlParas = paragraphs.map(p => {
        // ถ้าทั้งย่อหน้าเป็นแท็กเดียว ให้แสดงกล่องแท็กตรงๆ
        if (/^___RP_TAG_\d+___$/.test(p)) {
            const idx = parseInt(p.replace(/\D/g, ''), 10);
            return tagPlaceholders[idx] || '';
        }

        let safe = escapeHtml(p);

        // ไฮไลต์ OOC
        safe = safe.replace(/\(OOC:[\s\S]*?\)/gi, m => `<span class="rp-ooc">${m}</span>`);

        // ไฮไลต์บทพูด "..." และ “...” ให้สว่างชัดเจน
        safe = safe.replace(/(&quot;[^&]*?&quot;|“[^”]*?”)/g, m => `<span class="rp-dialogue">${m}</span>`);

        // แปลงตัวหนา **...** ให้สะอาดตาไม่ติดดอกจันคู่
        safe = safe.replace(/\*\*([^*]+)\*\*/g, (_, boldTxt) => `<strong class="text-slate-200 font-semibold">${boldTxt}</strong>`);

        // ไฮไลต์การกระทำ *...*
        safe = safe.replace(/\*([^*]+)\*/g, (_, act) => `<span class="rp-action">*${act}*</span>`);

        // คืนค่าแท็กที่ฝังอยู่ในย่อหน้า
        safe = safe.replace(/___RP_TAG_(\d+)___/g, (_, idxStr) => tagPlaceholders[parseInt(idxStr, 10)] || '');

        return `<p class="rp-para">${safe}</p>`;
    });

    return `<div class="rp-msg-body ${isModel ? 'is-model' : 'text-slate-100'}">${htmlParas.join('')}</div>`;
}

export function renderCustomCardHtml(templateHtml, varsMap) {
    let out = String(templateHtml || '');
    out = out.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (_, key) => {
        const k = key.trim();
        if (k === 'items' || k === 'changes' || k === 'detail_button' || k === 'all_stats') {
            return varsMap[k] ?? '';
        }
        return escapeHtml(varsMap[k] ?? '-');
    });
    return out;
}

export function renderTopSceneBox(sceneSnapshot, isLatest = false) {
    if (!sceneSnapshot || !sceneSnapshot.enabled) return '';
    const topStyle = state.cardStyles?.top || { mode: 'default', color: 'indigo' };

    const varsMap = { world: sceneSnapshot.world || '' };
    const itemsHtml = [];
    (sceneSnapshot.fields || []).forEach(f => {
        varsMap[f.label] = f.value || '';
        if (f.visible) {
            itemsHtml.push(`<span class="px-2 py-0.5 rounded-lg text-xs bg-slate-800/90 border border-slate-700/80 text-slate-200"><span class="opacity-75">${escapeHtml(f.label)}:</span> <strong>${escapeHtml(f.value)}</strong></span>`);
        }
    });
    if (!varsMap['บรรยากาศ'] && varsMap['สภาพอากาศ']) {
        varsMap['บรรยากาศ'] = varsMap['สภาพอากาศ'];
    }
    varsMap.items = itemsHtml.join(' ');

    const editAttr = isLatest ? `data-edit-latest-scene="1" title="แตะเพื่อแก้ไขค่าฉากล่าสุด"` : '';
    const cursorCls = isLatest ? 'cursor-pointer hover:brightness-110 transition' : '';

    if (topStyle.mode === 'custom' && topStyle.html) {
        const rendered = renderCustomCardHtml(topStyle.html, varsMap);
        const encodedFields = escapeHtml(JSON.stringify(varsMap));
        return `<div ${editAttr} data-card-scope="top" data-card-fields="${encodedFields}" class="mb-2.5 ${cursorCls}">${rendered}</div>`;
    }

    const theme = CARD_COLOR_THEMES[topStyle.color] || CARD_COLOR_THEMES.indigo;
    return `<div ${editAttr} class="mb-2.5 p-3 rounded-2xl border ${theme.bg} ${theme.border} ${cursorCls}">
        <div class="flex items-center justify-between gap-2 mb-1.5">
            <span class="text-xs font-display font-semibold ${theme.title}">🎬 ${escapeHtml(sceneSnapshot.world || 'ฉากปัจจุบัน')}</span>
            ${isLatest ? '<span class="text-[10px] text-slate-400">✎ แตะแก้ฉาก</span>' : ''}
        </div>
        <div class="flex flex-wrap gap-1.5">${itemsHtml.join('')}</div>
    </div>`;
}

export function renderBottomStatusBox(statusDiff, statusSnapshot, char) {
    const statusCfg = char?.statusConfig;
    if (!statusCfg) return '';
    const hasAnyEnabled = statusCfg.charEnabled || statusCfg.playerEnabled || statusCfg.affectionEnabled;
    if (!hasAnyEnabled) return '';

    const changes = Array.isArray(statusDiff) ? statusDiff : [];
    const presentList = Array.isArray(statusSnapshot?.lastPresentNames) && statusSnapshot.lastPresentNames.length > 0
        ? `ตัวละครในฉาก: ${statusSnapshot.lastPresentNames.join(', ')} • `
        : '';
    const changeBadges = changes.length > 0
        ? changes.map(c => `<span class="px-2.5 py-1 rounded-xl text-xs bg-slate-800/95 border border-slate-700/90 text-slate-100">${escapeHtml(c)}</span>`).join('')
        : `<span class="text-xs text-slate-400">${escapeHtml(presentList)}ไม่มีค่าเปลี่ยนในรอบนี้</span>`;

    const detailBtnHtml = `<button type="button" data-show-full-status="1" class="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600/80 rounded-lg text-[11px] font-medium shrink-0 transition">ดูที่เหลือ</button>`;

    const varsMap = {
        changes: changeBadges,
        detail_button: detailBtnHtml,
        all_stats: ''
    };
    const allParts = [];
    if (statusCfg.charEnabled && statusSnapshot?.charStats) {
        statusSnapshot.charStats.forEach(s => {
            varsMap[s.label] = String(s.value);
            allParts.push(`${s.label}: ${s.value}`);
        });
    }
    if (statusCfg.playerEnabled && statusSnapshot?.playerStats) {
        statusSnapshot.playerStats.forEach(s => {
            varsMap[`${s.label} (ผู้เล่น)`] = String(s.value);
            varsMap[s.label] = varsMap[s.label] ?? String(s.value);
            allParts.push(`${s.label} (ผู้เล่น): ${s.value}`);
        });
    }
    if (statusCfg.affectionEnabled && statusSnapshot?.affections) {
        statusSnapshot.affections.forEach(a => {
            varsMap[`ความรู้สึก_${a.name}`] = `${a.value} (${a.note || ''})`;
            allParts.push(`💗 ${a.name}: ${a.value} (${a.note || ''})`);
        });
    }
    varsMap.all_stats = allParts.join(' | ');

    const bottomStyle = state.cardStyles?.bottom || { mode: 'default', color: 'slate' };
    if (bottomStyle.mode === 'custom' && bottomStyle.html) {
        const rendered = renderCustomCardHtml(bottomStyle.html, varsMap);
        const encodedFields = escapeHtml(JSON.stringify(varsMap));
        return `<div data-card-scope="bottom" data-card-fields="${encodedFields}" class="mt-3">${rendered}</div>`;
    }

    const theme = CARD_COLOR_THEMES[bottomStyle.color] || CARD_COLOR_THEMES.slate;
    return `<div class="mt-3 p-3 rounded-2xl border ${theme.bg} ${theme.border}">
        <div class="flex items-center justify-between gap-2 mb-2">
            <span class="text-xs font-display font-semibold ${theme.title}">✨ บันทึกสถานะ</span>
            ${detailBtnHtml}
        </div>
        <div class="flex flex-wrap gap-1.5">${changeBadges}</div>
    </div>`;
}

export function renderElsewhereBox(elsewhereData) {
    if (!elsewhereData || !elsewhereData.content) return '';
    const ewStyle = state.cardStyles?.elsewhere || { mode: 'default', color: 'amber' };
    const varsMap = {
        สถานที่: elsewhereData.location || 'อีกฟากหนึ่ง',
        เวลา: elsewhereData.time || '',
        เหตุการณ์: elsewhereData.content || ''
    };

    if (ewStyle.mode === 'custom' && ewStyle.html) {
        const rendered = renderCustomCardHtml(ewStyle.html, varsMap);
        const encodedFields = escapeHtml(JSON.stringify(varsMap));
        return `<div data-card-scope="elsewhere" data-card-fields="${encodedFields}" class="mt-3">${rendered}</div>`;
    }

    const theme = CARD_COLOR_THEMES[ewStyle.color] || CARD_COLOR_THEMES.amber;
    return `<div class="mt-3 p-3 rounded-2xl border ${theme.bg} ${theme.border}">
        <div class="flex items-center justify-between gap-2 mb-1">
            <span class="text-xs font-display font-semibold ${theme.title}">👁️ ที่อื่น... • ${escapeHtml(varsMap['สถานที่'])} ${varsMap['เวลา'] ? `(${escapeHtml(varsMap['เวลา'])})` : ''}</span>
        </div>
        <p class="text-xs sm:text-sm text-amber-100/90 leading-relaxed">${escapeHtml(varsMap['เหตุการณ์'])}</p>
    </div>`;
}
