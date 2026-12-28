import {
    MAX_UTF8_BYTES,
    SUMMARY_BATCH_SIZE,
    SUMMARY_TRIGGER_SLACK,
    KEEP_RECENT_CHAPTERS,
    ARC_BATCH_SIZE,
    MAX_FACTS_PER_CATEGORY,
    MAX_TOTAL_ACTIVE_FACTS,
    MEMORY_CAPACITY_BYTES,
    FACT_CATEGORIES
} from './constants.js';
import { state, getActiveCharacter } from './state.js';
import { generateId, getUtf8ByteLength, extractJsonFromText } from './utils.js';
import { callGeminiAPI } from './ai-client.js';
import { saveCharMemoryAndLore } from './storage.js';

export function computeMemoryUsageStats(charId) {
    const mem = state.memoryByChar[charId] || { arcs: [], chapters: [], facts: [], archivedFacts: [] };
    const arcsStr = (mem.arcs || []).map(a => `${a.title}\n${a.summary}`).join('\n');
    const chapsStr = (mem.chapters || []).map(c => `${c.title}\n${c.summary}`).join('\n');
    const factsStr = (mem.facts || []).map(f => `${f.category}: ${f.text}`).join('\n');
    const totalBytes = getUtf8ByteLength(arcsStr + chapsStr + factsStr);
    const activeFactsCount = (mem.facts || []).length;

    const bytePct = Math.round((totalBytes / MEMORY_CAPACITY_BYTES) * 100);
    const factPct = Math.round((activeFactsCount / MAX_TOTAL_ACTIVE_FACTS) * 100);
    const pct = Math.min(100, Math.max(bytePct, factPct));

    return {
        pct,
        totalBytes,
        activeFactsCount,
        arcsCount: (mem.arcs || []).length,
        chaptersCount: (mem.chapters || []).length
    };
}

export function updateMemoryCapacityGauges() {
    const char = getActiveCharacter();
    if (!char) return;
    const stats = computeMemoryUsageStats(char.id);

    const colorClass = stats.pct >= 85
        ? 'bg-red-500'
        : stats.pct >= 65
            ? 'bg-amber-500'
            : 'bg-emerald-500';
    const textColorClass = stats.pct >= 85
        ? 'text-red-300'
        : stats.pct >= 65
            ? 'text-amber-300'
            : 'text-emerald-300';

    const hWrap = document.getElementById('header-mem-gauge-wrap');
    const hBar = document.getElementById('header-mem-gauge-bar');
    const hTxt = document.getElementById('header-mem-gauge-text');
    if (hWrap && hBar && hTxt) {
        hWrap.classList.remove('hidden');
        hBar.className = `h-full ${colorClass} transition-all duration-300`;
        hBar.style.width = `${stats.pct}%`;
        hTxt.className = `text-[10px] font-medium ${textColorClass}`;
        hTxt.textContent = `${stats.pct}%`;
    }

    const mPct = document.getElementById('memory-capacity-pct');
    const mBar = document.getElementById('memory-capacity-bar');
    const mFacts = document.getElementById('memory-capacity-facts-info');
    const mLayers = document.getElementById('memory-capacity-layers-info');
    const mWarn = document.getElementById('memory-capacity-warning');
    if (mPct && mBar) {
        mPct.className = `font-semibold ${textColorClass}`;
        mPct.textContent = `${stats.pct}%`;
        mBar.className = `h-full ${colorClass} transition-all duration-300`;
        mBar.style.width = `${stats.pct}%`;
        mFacts.textContent = `ข้อเท็จจริงสำคัญ: ${stats.activeFactsCount} / ${MAX_TOTAL_ACTIVE_FACTS} ข้อ`;
        mLayers.textContent = `${stats.arcsCount} ภาค • ${stats.chaptersCount} บท`;
        mWarn.classList.toggle('hidden', stats.pct < 70);
    }
}

export function getVisibleHistorySlice(charId) {
    const chatObj = state.chatsByChar[charId];
    const msgs = chatObj?.messages || [];
    const limit = parseInt(state.settings?.historyLimit, 10) || 20;
    const candidate = msgs.slice(-limit);

    let accBytes = 0;
    const kept = [];
    for (let i = candidate.length - 1; i >= 0; i--) {
        const m = candidate[i];
        const b = getUtf8ByteLength(m.content || '');
        if (accBytes + b > MAX_UTF8_BYTES && kept.length > 0) {
            break;
        }
        accBytes += b;
        kept.unshift(m);
    }

    const visibleStartIdx = kept.length > 0 ? (msgs.length - kept.length + 1) : (msgs.length + 1);
    return {
        messages: kept,
        visibleStartIdx,
        totalMessages: msgs.length
    };
}

export function getUnsummarizedRangeInfo(charId) {
    const mem = state.memoryByChar[charId];
    const msgs = state.chatsByChar[charId]?.messages || [];
    const totalMsgs = msgs.length;
    if (!mem || totalMsgs === 0) {
        return { hasUnsummarized: false, startIdx: 1, endIdx: 0, slack: 999, visibleStartIdx: 1 };
    }

    let highestSummarized = 0;
    (mem.arcs || []).forEach(a => {
        if (a.endMsgIndex > highestSummarized) highestSummarized = a.endMsgIndex;
    });
    (mem.chapters || []).forEach(c => {
        if (c.endMsgIndex > highestSummarized) highestSummarized = c.endMsgIndex;
    });

    const nextStart = highestSummarized + 1;
    if (nextStart > totalMsgs) {
        return { hasUnsummarized: false, startIdx: nextStart, endIdx: totalMsgs, slack: 999, visibleStartIdx: 1 };
    }

    const { visibleStartIdx } = getVisibleHistorySlice(charId);
    const historyLimit = parseInt(state.settings?.historyLimit, 10) || 20;
    const windowCapacity = visibleStartIdx === 1 ? historyLimit : (totalMsgs - visibleStartIdx + 1);
    const msgsFromNextStart = totalMsgs - nextStart + 1;
    const slack = windowCapacity - msgsFromNextStart;

    const endIdx = Math.min(totalMsgs, nextStart + SUMMARY_BATCH_SIZE - 1);
    return {
        hasUnsummarized: true,
        startIdx: nextStart,
        endIdx,
        slack,
        visibleStartIdx
    };
}

export function enforceActiveFactsLimits(mem) {
    if (!mem) return;
    if (!Array.isArray(mem.facts)) mem.facts = [];
    if (!Array.isArray(mem.archivedFacts)) mem.archivedFacts = [];

    const stillActive = [];
    mem.facts.forEach(f => {
        if (f.resolved) {
            mem.archivedFacts.unshift({ ...f, archivedAt: Date.now() });
        } else {
            stillActive.push(f);
        }
    });
    mem.facts = stillActive;

    FACT_CATEGORIES.forEach(cat => {
        const inCat = mem.facts.filter(f => f.category === cat);
        if (inCat.length > MAX_FACTS_PER_CATEGORY) {
            const overflowCount = inCat.length - MAX_FACTS_PER_CATEGORY;
            const toArchiveIds = new Set(inCat.slice(0, overflowCount).map(x => x.id));
            const nextFacts = [];
            mem.facts.forEach(f => {
                if (toArchiveIds.has(f.id)) {
                    mem.archivedFacts.unshift({ ...f, archivedAt: Date.now() });
                } else {
                    nextFacts.push(f);
                }
            });
            mem.facts = nextFacts;
        }
    });

    while (mem.facts.length > MAX_TOTAL_ACTIVE_FACTS) {
        const oldest = mem.facts.shift();
        if (oldest) {
            mem.archivedFacts.unshift({ ...oldest, archivedAt: Date.now() });
        }
    }
}

export async function compressOldChaptersToArc(charId, forceAllOld = false) {
    const char = state.characters.find(c => c.id === charId);
    const mem = state.memoryByChar[charId];
    if (!char || !mem) return false;

    const minNeeded = forceAllOld ? (KEEP_RECENT_CHAPTERS + 2) : (KEEP_RECENT_CHAPTERS + ARC_BATCH_SIZE);
    if ((mem.chapters || []).length < minNeeded) return false;

    const countToCompress = forceAllOld
        ? (mem.chapters.length - KEEP_RECENT_CHAPTERS)
        : ARC_BATCH_SIZE;
    const targetChapters = mem.chapters.slice(0, countToCompress);
    const startMsgIndex = targetChapters[0].startMsgIndex;
    const endMsgIndex = targetChapters[targetChapters.length - 1].endMsgIndex;

    const prompt = `รวบย่อบทต่อไปนี้ให้กลายเป็น "เรื่องย่อระดับภาค" เพียง 1 ย่อหน้าสั้นๆ (ความยาวไม่เกิน 450 ตัวอักษร) โดยเก็บเฉพาะจุดเปลี่ยนสำคัญของเนื้อเรื่อง พัฒนาการตัวละคร และผลลัพธ์หลักเพื่อให้ AI จำต้นเรื่องได้โดยประหยัดพื้นที่ที่สุด
ตอบกลับเป็น JSON รูปแบบเดียวเท่านั้น: {"title": "ชื่อภาคสั้นๆ", "summary": "เนื้อหาย่อ 1 ย่อหน้า"}

รายการบทที่ต้องรวบ:
${targetChapters.map((c, i) => `บทที่ ${i + 1} (${c.title}): ${c.summary}`).join('\n\n')}`;

    try {
        const raw = await callGeminiAPI([{ role: 'user', parts: [{ text: prompt }] }], 'คุณคือบรรณาธิการสรุปโครงเรื่อง ตอบเป็น JSON ภาษาไทยเท่านั้น', 0.3);
        const parsed = extractJsonFromText(raw);
        const arcTitle = parsed?.title || `ภาคเหตุการณ์ที่ #${startMsgIndex}–#${endMsgIndex}`;
        const arcSummary = parsed?.summary || targetChapters.map(c => c.summary).join(' ');

        mem.arcs.push({
            id: generateId('arc'),
            startMsgIndex,
            endMsgIndex,
            title: arcTitle,
            summary: arcSummary
        });
        mem.chapters = mem.chapters.slice(countToCompress);
        await saveCharMemoryAndLore(charId);
        return true;
    } catch (err) {
        console.warn('compressOldChaptersToArc failed:', err);
        return false;
    }
}

export async function summarizeMessageRange(charId, startIdx, endIdx, { onRendered = null } = {}) {
    const char = state.characters.find(c => c.id === charId);
    const mem = state.memoryByChar[charId];
    const msgs = state.chatsByChar[charId]?.messages || [];
    if (!char || !mem || startIdx > endIdx || startIdx < 1 || endIdx > msgs.length) return false;

    const slice = msgs.slice(startIdx - 1, endIdx);
    const userName = state.userProfile?.name || 'ผู้เล่น';
    const transcript = slice.map((m, idx) => {
        const speaker = m.role === 'user' ? userName : char.name;
        return `[#${startIdx + idx}] ${speaker}: ${m.content}`;
    }).join('\n\n');

    const existingFactsText = (mem.facts || []).map(f => `- (${f.id}) [${f.category}] ${f.text}`).join('\n') || 'ไม่มี';

    const prompt = `สรุปเหตุการณ์จากบทสนทนาช่วงข้อความที่ #${startIdx} ถึง #${endIdx} เป็น "เรื่องย่อประจำบท" ภาษาไทยที่กระชับ ชัดเจน (ไม่เกิน 500 ตัวอักษร) และสกัดเฉพาะ "ข้อเท็จจริงสำคัญที่ส่งผลต่ออนาคต" (ห้ามใส่รายละเอียดปลีกย่อยที่ไม่สำคัญ)
หมวดหมู่ข้อเท็จจริงที่ใช้ได้เท่านั้น: ${FACT_CATEGORIES.join(', ')}

ข้อเท็จจริงเดิมที่มีอยู่แล้ว:
${existingFactsText}

กติกาเพิ่มเติม:
1. ถ้ามีข้อเท็จจริงใหม่ที่สำคัญและไม่ซ้ำเดิม ให้ใส่ใน "newFacts"
2. ถ้ามีข้อเท็จจริงเดิม (ระบุ id) ที่ปมคลี่คลายแล้ว คำสัญญาทำสำเร็จแล้ว หรือจบหน้าที่ไปแล้ว ให้ใส่ id ใน "resolvedFactIds" เพื่อย้ายออกจากความจำหลัก

ตอบกลับเป็น JSON รูปแบบเดียวเท่านั้น:
{
  "title": "ชื่อบทสั้นๆ",
  "summary": "สรุปเหตุการณ์สำคัญในบทนี้",
  "newFacts": [{"category": "ชื่อหมวด", "text": "ข้อเท็จจริงสั้นๆ"}],
  "resolvedFactIds": ["id_ที่จบแล้ว"]
}

บทสนทนา:
${transcript}`;

    try {
        const raw = await callGeminiAPI([{ role: 'user', parts: [{ text: prompt }] }], 'คุณคือระบบสรุปความจำนิยาย ตอบกลับเป็น JSON ภาษาไทยที่ถูกต้องเท่านั้น', 0.3);
        const parsed = extractJsonFromText(raw);
        if (!parsed || !parsed.summary) {
            throw new Error('รูปแบบคำตอบสรุปบทไม่สมบูรณ์');
        }

        mem.chapters.push({
            id: generateId('chap'),
            startMsgIndex: startIdx,
            endMsgIndex: endIdx,
            title: parsed.title || `บทเหตุการณ์ #${startIdx}–#${endIdx}`,
            summary: parsed.summary
        });

        const resolvedSet = new Set(Array.isArray(parsed.resolvedFactIds) ? parsed.resolvedFactIds : []);
        if (resolvedSet.size > 0) {
            mem.facts.forEach(f => {
                if (resolvedSet.has(f.id)) f.resolved = true;
            });
        }

        if (Array.isArray(parsed.newFacts)) {
            parsed.newFacts.forEach(nf => {
                const cat = FACT_CATEGORIES.includes(nf.category) ? nf.category : 'อื่นๆ';
                const txt = String(nf.text || '').trim();
                if (txt && !mem.facts.some(old => old.text === txt)) {
                    mem.facts.push({ id: generateId('fact'), category: cat, text: txt });
                }
            });
        }

        enforceActiveFactsLimits(mem);
        mem.summaryError = null;

        if (mem.chapters.length >= KEEP_RECENT_CHAPTERS + ARC_BATCH_SIZE) {
            await compressOldChaptersToArc(charId, false);
        }

        await saveCharMemoryAndLore(charId);
        if (state.activeCharId === charId && typeof onRendered === 'function') onRendered();
        return true;
    } catch (err) {
        mem.summaryError = err.message || 'เชื่อมต่อ AI ไม่สำเร็จ';
        await saveCharMemoryAndLore(charId);
        if (state.activeCharId === charId && typeof onRendered === 'function') onRendered();
        return false;
    }
}

export async function checkAndRunAutoSummarize(charId, { onRendered = null } = {}) {
    const mem = state.memoryByChar[charId];
    if (!mem || mem.autoSummarize === false || state.isSummarizing) return;

    const info = getUnsummarizedRangeInfo(charId);
    if (info.hasUnsummarized && info.slack <= SUMMARY_TRIGGER_SLACK && info.endIdx >= info.startIdx) {
        state.isSummarizing = true;
        try {
            await summarizeMessageRange(charId, info.startIdx, info.endIdx, { onRendered });
        } finally {
            state.isSummarizing = false;
        }
    }
}
