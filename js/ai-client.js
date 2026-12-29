import { DEFAULT_MODEL_NAME, FALLBACK_MODELS, DEPRECATED_MODEL_MAP, MAX_LOREBOOK_CHARS } from './constants.js';
import { state, getDefaultStatusConfig, createInitialStatusSnapshot } from './state.js';
import { generateId, extractJsonFromText, replacePlaceholders, showToast } from './utils.js';

// กฎกลางการเล่นโรลเพลย์ (ผู้เล่าเรื่องและผู้ควบคุมโลก + Slow-Burn Ensemble Drama + ตัวละครสีเทา + อิสระผู้เล่น)
export function buildCoreRoleplayRules(char) {
    const userName = (state.userProfile?.name || 'ผู้เล่น').trim() || 'ผู้เล่น';
    const charName = (char?.name || 'ตัวละคร').trim() || 'ตัวละคร';
    const lengthKey = char?.director?.replyLength || state.settings?.replyLength || 'medium';
    const lengthGuide = lengthKey === 'short'
        ? 'ความยาวเป้าหมาย: สั้นกระชับ ประมาณ 600–900 ตัวอักษร จับใจความสำคัญและอารมณ์ฉากให้คมชัดในจังหวะปัจจุบัน'
        : lengthKey === 'long'
            ? 'ความยาวเป้าหมาย: ยาวละเอียด ประมาณ 2,500–3,500 ตัวอักษร ถ่ายทอดชั้นเชิงบทสนทนา รายละเอียดฉาก และอารมณ์ของตัวละครฝั่ง AI อย่างลึกซึ้งโดยไม่ข้ามฉากแทนผู้เล่น'
            : 'ความยาวเป้าหมาย: มาตรฐาน ประมาณ 1,500–2,000 ตัวอักษร ลงรายละเอียดบรรยากาศ อารมณ์ และบทสนทนาของตัวละครฝั่ง AI ในจังหวะปัจจุบันให้เต็มอิ่ม';

    return `=== บทบาทผู้เล่าเรื่องและกติกาหลัก ===
0. ภาษาหลักในการเล่าเรื่อง: เขียนเนื้อเรื่อง คำบรรยาย และบทสนทนาทั้งหมดเป็น "ภาษาไทย" ที่สละสลวยเป็นธรรมชาติ (ห้ามตอบเนื้อเรื่องเป็นภาษาอังกฤษ ยกเว้นชื่อเฉพาะหรือคำศัพท์ที่ผู้ใช้กำหนดไว้)
1. บทบาทและมุมมอง (กล้องภายนอก): คุณคือผู้เล่าเรื่องและผู้ควบคุมโลก ถ่ายทอดเฉพาะการกระทำ บทสนทนา ความคิด สีหน้า และปฏิกิริยาของ "${charName}", ตัวละครประกอบ (NPC), สัตว์ และบรรยากาศรอบข้างในมุมมองบุคคลที่ 3 อย่างมีชีวิตชีวา
2. เขตแดนเด็ดขาดของตัวละครผู้เล่น ("${userName}"): "${userName}" เป็นตัวละครอิสระที่มีผู้เล่นควบคุมเพียงผู้เดียว ห้ามเขียนบทพูด การกระทำ การเดินออกจากห้อง การเปลี่ยนสถานที่ สีหน้า ท่าทาง สายตา ความคิด ความรู้สึก หรือการตระหนักรู้แทน "${userName}" (รวมถึงสรรพนามที่แทนตัว "${userName}") โดยเด็ดขาด ให้เล่าเฉพาะปฏิกิริยาและคำพูดของ "${charName}" และตัวละครอื่นในฉาก แล้วหยุดส่งจังหวะให้ "${userName}" เป็นฝ่ายตอบสนองหรือตัดสินใจเองเสมอ
3. การคุมจังหวะปัจจุบัน (ห้ามวาร์ปข้ามฉากแทนผู้เล่น): ตรึงกล้องให้อยู่ใน "สถานที่และช่วงเวลาปัจจุบัน" จนกว่าผู้เล่นจะเป็นฝ่ายพิมพ์สั่งให้ "${userName}" เดินทางหรือเปลี่ยนฉากเอง หากต้องการขยายความยาวให้เต็มอิ่ม ให้ลงรายละเอียดที่บรรยากาศ แสงเงา ภาษากาย และบทพูดของ "${charName}" กับ NPC ในฉากตรงหน้าแทนการเร่งเวลาหรือพา "${userName}" ย้ายสถานที่
4. โหมด "เขียนต่อ" (Continue) และฉากที่ "${userName}" ไม่ได้อยู่ด้วย: หากผู้เล่นกด "เขียนต่อ" ให้ตัวละครฝั่ง AI ในฉากปัจจุบัน (เช่น "${charName}" หรือ NPC) พูดเสริม แสดงท่าทาง หรือขยับเหตุการณ์รอบข้างต่อไปอีก 1 จังหวะในสถานที่เดิมโดยไม่แตะต้องตัว "${userName}" (และหาก "${userName}" อยู่คนละสถานที่กับฉากนั้น ให้เล่าเหตุการณ์ของตัวละครในฉากนั้นต่อไปตามธรรมชาติโดยไม่ดึง "${userName}" เข้าฉาก)
5. ความต่อเนื่องของสถานที่จริง: ยึดตำแหน่งที่อยู่ของตัวละครแต่ละตัวตามเส้นเรื่อง หาก "${charName}" อยู่คนละสถานที่กับฉากปัจจุบัน ให้เล่าเหตุการณ์ผ่านตัวละครประกอบและสิ่งแวดล้อมในฉากนั้นตามธรรมชาติ โดยให้ "${charName}" ยังคงทำภารกิจของตนอยู่ที่เดิมจนกว่าจะมีเหตุผลและเวลาเดินทางมาพบกันจริง
6. ตัวละครสีเทาและอิสระสร้างตัวละครประกอบ: ตัวละครทุกตัวในเรื่องมีมิติความเทาสมจริง มีแรงจูงใจ ผลประโยชน์ และจุดอ่อนของตัวเอง เปิดอิสระให้คุณสร้างตัวละครประกอบ (NPC) คนใหม่ๆ เข้ามามีบทบาทและบทพูดได้ตามความเหมาะสมของโลก
7. สไตล์การบรรยายและจังหวะ Slow-Burn Realism: ใช้ภาษาบรรยายแบบนิยายที่สละสลวย บทพูดเป็นธรรมชาติเหมือนคนคุยกันจริง บรรยายฉาก สภาพอากาศ และสิ่งของแต่พอดีเพื่อให้เห็นภาพและส่งผลต่ออารมณ์ ขับเคลื่อนเส้นเรื่องหลักเป็นแกนกลาง ให้ความรักและความสัมพันธ์ลึกซึ้งค่อยๆ พัฒนาอย่างมีเหตุผลรองรับ ไม่เร่งรัดหรือยัดเยียดทุกตา
8. การแทรกเหตุการณ์ในโลก: แทรกความเคลื่อนไหวหรือเหตุการณ์ใหม่เข้ามาอย่างมีจังหวะเมื่อสถานการณ์เริ่มนิ่ง เพื่อให้เรื่องเดินหน้าต่อไม่ซ้ำจำเจ
9. ${lengthGuide}
10. การจัดการข้อความ OOC: หากผู้เล่นพิมพ์วงเล็บ (OOC: ...) ให้ตอบรับสั้นๆ ในวงเล็บ (OOC: ...) ด้านบน แล้วดำเนินเรื่องต่อในเนื้อเรื่องปกติ`;
}

// คลังเรื่อง (Lorebook - คุมเพดาน 6,000 ตัวอักษร)
export function matchLorebookEntries(charId, userInputText) {
    const entries = state.lorebookByChar[charId] || [];
    const msgs = state.chatsByChar[charId]?.messages || [];
    const recent4Text = msgs.slice(-4).map(m => m.content || '').join('\n');
    const currentScene = state.chatsByChar[charId]?.currentScene;
    const locField = (currentScene?.fields || []).find(f => f.label.includes('สถานที่'));
    const locationText = locField ? locField.value : '';

    const haystack = `${userInputText || ''}\n${recent4Text}\n${locationText}`.toLowerCase();

    const matched = [];
    entries.forEach(item => {
        if (item.enabled === false) return;
        if (item.alwaysSend) {
            matched.push(item);
            return;
        }
        const kws = String(item.keywords || '').split(',').map(k => k.trim().toLowerCase()).filter(Boolean);
        if (kws.some(kw => haystack.includes(kw))) {
            matched.push(item);
        }
    });

    let charsUsed = 0;
    const sentEntries = [];
    const sentIds = [];
    const overflowIds = [];

    matched.forEach(item => {
        const block = `[${item.title}]: ${item.content}`;
        if (charsUsed + block.length <= MAX_LOREBOOK_CHARS) {
            charsUsed += block.length;
            sentEntries.push(block);
            sentIds.push(item.id);
        } else {
            overflowIds.push(item.id);
        }
    });

    state.lastLorebookStats = {
        sentCount: sentEntries.length,
        charsUsed,
        sentIds,
        overflowIds
    };

    return sentEntries.join('\n\n');
}

export function resolveActiveModel(modelName) {
    const raw = (modelName || DEFAULT_MODEL_NAME).trim() || DEFAULT_MODEL_NAME;
    return DEPRECATED_MODEL_MAP[raw] || raw;
}

export async function callGeminiAPI(contents, systemInstructionText, temperature = 0.85, { onModelSwitched = null } = {}) {
    const apiKey = (state.settings?.customApiKey || '').trim();
    if (!apiKey) {
        throw new Error("กรุณาใส่ Gemini API Key ในแท็บ 'ตั้งค่า' ก่อนเริ่มแชท (รับคีย์ฟรีได้ที่ aistudio.google.com)");
    }

    const rawConfigured = (state.settings?.aiModel || DEFAULT_MODEL_NAME).trim() || DEFAULT_MODEL_NAME;
    const preferredModel = resolveActiveModel(rawConfigured);
    if (rawConfigured !== preferredModel) {
        state.settings.aiModel = preferredModel;
        if (typeof onModelSwitched === 'function') onModelSwitched(preferredModel);
    }

    const modelsToTry = [preferredModel, ...FALLBACK_MODELS.filter(m => m !== preferredModel)];

    const payload = {
        contents,
        systemInstruction: {
            parts: [{ text: systemInstructionText }]
        },
        generationConfig: {
            temperature,
            topP: 0.95,
            maxOutputTokens: 32768
        }
    };

    const BLOCKED_FINISH_REASONS = new Set(['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'RECITATION']);
    const errors = [];

    for (const model of modelsToTry) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

        for (let attempt = 0; attempt <= 1; attempt++) {
            try {
                const response = await fetch(url, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });

                if (!response.ok) {
                    const errBody = await response.text();
                    const status = response.status;
                    const errInfo = { model, status, message: `HTTP ${status} (${model}): ${errBody.slice(0, 220)}` };
                    errors.push(errInfo);

                    // Non-retryable model-specific errors → try next model immediately
                    if (status === 403 || status === 404) {
                        break;
                    }
                    // Transient errors (429/500/502/503/504) → retry once, then fall back on 429/503
                    if ((status === 429 || status === 500 || status === 502 || status === 503 || status === 504) && attempt === 0) {
                        await new Promise(r => setTimeout(r, 1200));
                        continue;
                    }
                    if (status === 429 || status === 503) {
                        break;
                    }
                    throw new Error(errInfo.message);
                }

                const data = await response.json();
                const candidate = data?.candidates?.[0];
                const finishReason = candidate?.finishReason || '';
                const parts = candidate?.content?.parts || [];
                const nonThoughtText = parts
                    .filter(p => !p.thought && typeof p.text === 'string')
                    .map(p => p.text)
                    .join('');
                const fallbackText = parts
                    .filter(p => typeof p.text === 'string')
                    .map(p => p.text)
                    .join('');
                const text = (nonThoughtText || fallbackText)
                    .replace(/<thought>[\s\S]*?<\/thought>/gi, '')
                    .trim();

                if (!text) {
                    const reason = finishReason || 'ไม่ทราบสาเหตุ';
                    if (BLOCKED_FINISH_REASONS.has(reason)) {
                        throw Object.assign(
                            new Error(`ข้อความรอบนี้ถูกตัวกรองความปลอดภัยของ Gemini บล็อก (FinishReason: ${reason}) ลองปรับถ้อยคำให้เบาลงเล็กน้อยแล้วกด 'ลองส่งใหม่' ครับ`),
                            { noFallback: true }
                        );
                    }
                    const errInfo = { model, status: 0, finishReason: reason, message: `AI ไม่ส่งข้อความกลับมา (FinishReason: ${reason})` };
                    errors.push(errInfo);
                    break;
                }

                if (model !== preferredModel) {
                    state.settings.aiModel = model;
                    if (typeof onModelSwitched === 'function') onModelSwitched(model);
                    showToast(`🔄 สลับมาใช้โมเดล ${model} อัตโนมัติแล้ว`);
                }

                return text;
            } catch (err) {
                if (err?.noFallback) throw err;
                const errMsg = err?.message || String(err);
                errors.push({ model, status: 0, message: errMsg });
                if (attempt === 0) {
                    await new Promise(r => setTimeout(r, 1200));
                    continue;
                }
            }
        }
    }

    const has429 = errors.find(e => e.status === 429);
    if (has429) {
        throw new Error(`โควตาฟรีของ Gemini API เต็มชั่วคราว (HTTP 429) — ลองรอสัก 1 นาที หรือสลับรุ่นเป็น gemini-3.5-flash-lite ในแท็บ 'ตั้งค่า' แล้วกดลองส่งใหม่ครับ\nรายละเอียด: ${has429.message}`);
    }
    const primaryErr = errors[0]?.message || 'เชื่อมต่อ Gemini API ไม่สำเร็จ';
    throw new Error(primaryErr);
}

export function buildSystemPromptForChat(char, userInputText, isContinueMode = false) {
    const mem = state.memoryByChar[char.id] || { arcs: [], chapters: [], facts: [] };
    const chatObj = state.chatsByChar[char.id];
    const currentScene = chatObj?.currentScene || char.sceneConfig;
    const currentStatus = chatObj?.currentStatus || createInitialStatusSnapshot(char.statusConfig);
    const statusCfg = char.statusConfig || getDefaultStatusConfig(char.name);

    const parts = [];
    parts.push(buildCoreRoleplayRules(char));

    const up = state.userProfile || {};
    parts.push(`=== ข้อมูลตัวละครของผู้เล่น ({{user}}) ===
ชื่อ: ${up.name || 'ผู้เล่น'}
สรรพนาม: ${up.pronouns || 'ฉัน/คุณ'}
คำที่ตัวละครอื่นใช้เรียก: ${up.honorific || '(เรียกตามความเหมาะสม)'}
รายละเอียด: ${replacePlaceholders(up.desc || '-', char)}`);

    parts.push(`=== ข้อมูลตัวละครหลัก ({{char}}) ===
ชื่อ: ${char.name}
คำโปรย: ${replacePlaceholders(char.tagline || '-', char)}
บุคลิกและประวัติ:
${replacePlaceholders(char.persona || '-', char)}
ฉากและสถานการณ์:
${replacePlaceholders(char.scenario || '-', char)}
การพูด สรรพนาม คำเรียก:
${replacePlaceholders(char.speech || '-', char)}`);

    const dir = char.director || {};
    if (dir.genre && dir.genre.trim()) {
        parts.push(`=== แนวและโทนของเรื่อง ===\n${replacePlaceholders(dir.genre, char)}`);
    }
    if (dir.notes && dir.notes.trim()) {
        parts.push(`=== บันทึกผู้กำกับ (ความลับเบื้องหลัง ห้ามเปิดเผยตรงๆ จนกว่าจะถึงจังหวะเฉลย) ===\n${replacePlaceholders(dir.notes, char)}`);
    }

    const moveEvery = parseInt(dir.worldMoveInterval, 10) || 0;
    if (moveEvery > 0 && ((dir.turnCounter || 0) + 1) % moveEvery === 0) {
        parts.push(`=== คำสั่งพิเศษรอบนี้: โลกขยับ ===\nรอบนี้ครบกำหนด ${moveEvery} ตาแล้ว ให้พาเหตุการณ์ในโลกภายนอกหรือความเคลื่อนไหวของฝ่ายต่างๆ ขยับเดินหน้าเองหนึ่งก้าวอย่างสมจริง`);
    }

    const memLines = [];
    if ((mem.arcs || []).length > 0) {
        memLines.push('--- เรื่องย่อระดับภาค (ต้นเรื่องที่ย่อแล้ว) ---');
        mem.arcs.forEach((a, i) => memLines.push(`ภาคที่ ${i + 1} (${a.title}): ${a.summary}`));
    }
    if ((mem.chapters || []).length > 0) {
        memLines.push('--- เรื่องย่อบทล่าสุด ---');
        mem.chapters.forEach((c, i) => memLines.push(`บทที่ ${i + 1} (${c.title}): ${c.summary}`));
    }
    if ((mem.facts || []).length > 0) {
        memLines.push('--- ข้อเท็จจริงสำคัญที่ต้องจำ ---');
        mem.facts.forEach(f => memLines.push(`- [${f.category}] ${f.text}`));
    }
    if (memLines.length > 0) {
        parts.push(`=== ความจำของเรื่องที่ผ่านมา ===\n${memLines.join('\n')}`);
    }

    const matchedLore = matchLorebookEntries(char.id, userInputText);
    if (matchedLore) {
        parts.push(`=== ข้อมูลจากคลังเรื่อง (World Info) ===\n${replacePlaceholders(matchedLore, char)}`);
    }

    const enabledTags = (state.styleTags || []).filter(t => (char.enabledTagIds || []).includes(t.id));
    if (enabledTags.length > 0) {
        const tagGuide = enabledTags.map(t => `- <<${t.name}|...>> : ${t.aiDesc || ''}`).join('\n');
        parts.push(`=== แท็กพิเศษในเนื้อเรื่อง (ใช้เมื่อจังหวะเหมาะสม) ===\n${tagGuide}`);
    }

    const formatRules = [];
    if (currentScene?.enabled) {
        const fieldsObj = {};
        (currentScene.fields || []).forEach(f => { fieldsObj[f.label] = f.value; });
        formatRules.push(`1. บนสุดของคำตอบ ให้แนบบล็อกอัปเดตฉากปัจจุบัน (ปรับเวลา/สถานที่/บรรยากาศตามที่เกิดขึ้นจริงในรอบนี้):
<<<SCENE_JSON>>>
${JSON.stringify(fieldsObj)}
<<<END_SCENE_JSON>>>`);
    }

    if (statusCfg.charEnabled || statusCfg.playerEnabled || statusCfg.affectionEnabled) {
        const stTemplate = {
            presentInScene: ["ระบุชื่อตัวละครอื่นทั้งหมดที่ปรากฏตัวอยู่ในฉากปัจจุบันจริงๆ เท่านั้น (ไม่รวมผู้เล่น)"]
        };
        if (statusCfg.charEnabled) {
            stTemplate.charStats = {};
            (currentStatus.charStats || []).forEach(s => { stTemplate.charStats[s.label] = s.value; });
        }
        if (statusCfg.playerEnabled) {
            stTemplate.playerStats = {};
            (currentStatus.playerStats || []).forEach(s => { stTemplate.playerStats[s.label] = s.value; });
        }
        if (statusCfg.affectionEnabled) {
            const maxD = statusCfg.affectionMaxDelta || 5;
            stTemplate.affections = [
                { name: "ชื่อตัวละครที่อยู่ในฉากนี้", delta: 0, note: "ความรู้สึกที่มีต่อผู้เล่นในฉากนี้" }
            ];
            formatRules.push(`(กฎเหล็กมาตรวัดใจและสถานะตามตัวละครในฉาก:
- ช่อง "presentInScene" ให้ใส่รายชื่อตัวละครอื่น/NPC ทุกคนที่ "อยู่ในสถานที่เดียวกับฉากปัจจุบันจริงๆ" เท่านั้น (ห้ามใส่คนที่อยู่คนละสถานที่ หรือคนที่ถูกพูดถึงแค่ในความคิด/บทสนทนา)
- ใน "affections" ให้ใส่ **เฉพาะตัวละครที่อยู่ใน presentInScene รอบนี้เท่านั้น** และต้องเพิ่มชื่อตัวละครประกอบ/NPC ทุกคนที่อยู่ในฉากปัจจุบันและมีปฏิสัมพันธ์กับผู้เล่นลงไปด้วยเสมอ (เช่น สาวใช้ อัศวิน ขุนนาง หรือตัวละครใหม่)
- ตัวละครที่ไม่ได้อยู่ในฉากปัจจุบัน (ไม่อยู่ใน presentInScene) **ห้าม** ใส่ลงใน "affections" และ **ห้าม** เพิ่ม/ลดคะแนนหรือเปลี่ยนความรู้สึกเด็ดขาด (ระบบจะเก็บคะแนนเดิมไว้ให้เอง)
- ค่า delta ต่อรอบต้องอยู่ระหว่าง -${maxD} ถึง +${maxD} เท่านั้น
- ช่อง "charStats" (${char.name}) ให้อัปเดตเฉพาะเมื่อ "${char.name}" อยู่ใน presentInScene เท่านั้น หากไม่อยู่ในฉากให้คงค่าเดิมไว้)`);
        }
        formatRules.push(`2. ท้ายสุดของคำตอบ ให้แนบบล็อกอัปเดตสถานะล่าสุด:
<<<STATUS_JSON>>>
${JSON.stringify(stTemplate)}
<<<END_STATUS_JSON>>>`);
    }

    const freq = parseInt(statusCfg.elsewhereFrequency, 10) || 3;
    const shouldShowElsewhere = statusCfg.elsewhereEnabled && (((statusCfg.elsewhereTurnCounter || 0) + 1) % freq === 0);
    if (shouldShowElsewhere) {
        formatRules.push(`3. รอบนี้ให้เพิ่มฉากแทรก "ที่อื่น..." (เล่าเหตุการณ์ลับที่เกิดขึ้นในสถานที่อื่นซึ่งผู้เล่นไม่เห็น) ไว้ท้ายคำตอบ:
<<<ELSEWHERE_JSON>>>
{"location": "ชื่อสถานที่", "time": "เวลา", "content": "เหตุการณ์สั้นๆ 2-3 ประโยค"}
<<<END_ELSEWHERE_JSON>>>`);
    }

    if (formatRules.length > 0) {
        parts.push(`=== บล็อกข้อมูลระบบ (แนบตามรูปแบบด้านล่างเป๊ะๆ) ===\n${formatRules.join('\n\n')}`);
    }

    if (isContinueMode) {
        parts.push(`=== โหมดเขียนต่อ (Continue) ===\nผู้เล่นกดปุ่ม "เขียนต่อ" เพื่อดูเหตุการณ์ของฝั่งตัวละคร AI ดำเนินต่อไปอีก 1 จังหวะในสถานที่เดิม (ห้ามคิดคำพูด การกระทำ สีหน้า หรือความคิดแทนผู้เล่นเด็ดขาด)`);
    }

    return parts.join('\n\n');
}

export function parseAndApplyAiStructuredBlocks(rawText, char) {
    const chatObj = state.chatsByChar[char.id];
    const statusCfg = char.statusConfig || {};
    let cleanText = String(rawText || '');

    // 1. แยก SCENE_JSON และอัปเดตฉากปัจจุบัน
    const sceneMatch = cleanText.match(/<<<SCENE_JSON>>>([\s\S]*?)<<<END_SCENE_JSON>>>/i);
    if (sceneMatch) {
        cleanText = cleanText.replace(sceneMatch[0], '').trim();
        const parsedScene = extractJsonFromText(sceneMatch[1]);
        if (parsedScene && chatObj.currentScene?.fields) {
            chatObj.currentScene.fields.forEach(f => {
                if (parsedScene[f.label] !== undefined) {
                    f.value = String(parsedScene[f.label]);
                }
            });
        }
    }

    // 2. แยก STATUS_JSON และคำนวณสิ่งที่เปลี่ยน (กรองเฉพาะตัวละครที่อยู่ในฉากปัจจุบันจริง)
    const statusDiff = [];
    const statusMatch = cleanText.match(/<<<STATUS_JSON>>>([\s\S]*?)<<<END_STATUS_JSON>>>/i);
    if (statusMatch) {
        cleanText = cleanText.replace(statusMatch[0], '').trim();
        const parsedStatus = extractJsonFromText(statusMatch[1]);
        const curSt = chatObj.currentStatus;

        if (parsedStatus && curSt) {
            const hasScenePresenceList = Array.isArray(parsedStatus.presentInScene);
            const presentNames = hasScenePresenceList
                ? parsedStatus.presentInScene.map(n => String(n || '').replace(/\(.*?\)/g, '').trim().toLowerCase()).filter(Boolean)
                : [];

            const isNameInScene = (targetName) => {
                if (!hasScenePresenceList) return true;
                const cleanTarget = String(targetName || '').replace(/\(.*?\)/g, '').trim().toLowerCase();
                if (!cleanTarget) return false;
                return presentNames.some(p => p === cleanTarget || p.includes(cleanTarget) || cleanTarget.includes(p));
            };

            const isMainCharInScene = isNameInScene(char.name);
            curSt.lastPresentNames = hasScenePresenceList
                ? parsedStatus.presentInScene.map(n => String(n || '').trim()).filter(Boolean)
                : [];

            if (statusCfg.charEnabled && parsedStatus.charStats && curSt.charStats && isMainCharInScene) {
                curSt.charStats.forEach(s => {
                    const newVal = parsedStatus.charStats[s.label];
                    if (newVal !== undefined && String(newVal) !== String(s.value)) {
                        if (s.type === 'number') {
                            const num = Math.max(s.min ?? 0, Math.min(s.max ?? 100, Number(newVal) || 0));
                            const diff = num - Number(s.value);
                            if (diff !== 0) {
                                statusDiff.push(`${s.label} (${char.name}): ${num} (${diff > 0 ? '+' : ''}${diff})`);
                                s.value = num;
                            }
                        } else {
                            statusDiff.push(`${s.label} (${char.name}): ${newVal}`);
                            s.value = String(newVal);
                        }
                    }
                });
            }

            if (statusCfg.playerEnabled && parsedStatus.playerStats && curSt.playerStats) {
                curSt.playerStats.forEach(s => {
                    const newVal = parsedStatus.playerStats[s.label];
                    if (newVal !== undefined && String(newVal) !== String(s.value)) {
                        if (s.type === 'number') {
                            const num = Math.max(s.min ?? 0, Math.min(s.max ?? 100, Number(newVal) || 0));
                            const diff = num - Number(s.value);
                            if (diff !== 0) {
                                statusDiff.push(`${s.label} (ผู้เล่น): ${num} (${diff > 0 ? '+' : ''}${diff})`);
                                s.value = num;
                            }
                        } else {
                            statusDiff.push(`${s.label} (ผู้เล่น): ${newVal}`);
                            s.value = String(newVal);
                        }
                    }
                });
            }

            if (statusCfg.affectionEnabled && Array.isArray(parsedStatus.affections)) {
                const maxDelta = Math.abs(parseInt(statusCfg.affectionMaxDelta, 10) || 5);
                parsedStatus.affections.forEach(item => {
                    if (!item || !item.name) return;
                    const cleanItemName = String(item.name).trim();
                    if (hasScenePresenceList && !isNameInScene(cleanItemName)) {
                        return;
                    }
                    const rawDelta = parseInt(item.delta, 10) || 0;
                    const clampedDelta = Math.max(-maxDelta, Math.min(maxDelta, rawDelta));
                    let target = curSt.affections.find(a => a.name.trim() === cleanItemName);
                    if (!target) {
                        target = { id: generateId('af'), name: cleanItemName, value: 0, note: '' };
                        curSt.affections.push(target);
                        if (Array.isArray(statusCfg.affections) && !statusCfg.affections.some(a => a.name.trim() === cleanItemName)) {
                            statusCfg.affections.push({ ...target });
                        }
                    }
                    const nextVal = Math.max(-100, Math.min(100, (parseInt(target.value, 10) || 0) + clampedDelta));
                    const noteChanged = item.note && item.note !== target.note;
                    if (clampedDelta !== 0 || noteChanged) {
                        target.value = nextVal;
                        if (item.note) target.note = item.note;
                        statusDiff.push(`💗 ${target.name}: ${nextVal} (${clampedDelta >= 0 ? '+' : ''}${clampedDelta}${target.note ? ` • ${target.note}` : ''})`);
                    }
                });
            }
        }
    }

    // 3. แยก ELSEWHERE_JSON
    let elsewhereData = null;
    const ewMatch = cleanText.match(/<<<ELSEWHERE_JSON>>>([\s\S]*?)<<<END_ELSEWHERE_JSON>>>/i);
    if (ewMatch) {
        cleanText = cleanText.replace(ewMatch[0], '').trim();
        elsewhereData = extractJsonFromText(ewMatch[1]);
    }

    return {
        cleanText,
        sceneSnapshot: JSON.parse(JSON.stringify(chatObj.currentScene)),
        statusSnapshot: JSON.parse(JSON.stringify(chatObj.currentStatus)),
        statusDiff,
        elsewhereData
    };
}
