import { DEFAULT_MODEL_NAME, CARD_PRESETS, DEFAULT_STYLE_TAGS } from './constants.js';
import { generateId } from './utils.js';

export function createDefaultCardStyles() {
    return {
        top: { mode: 'default', color: 'indigo', presetId: 'clean_theme', html: CARD_PRESETS.clean_theme.top.html, css: CARD_PRESETS.clean_theme.top.css, js: '' },
        bottom: { mode: 'default', color: 'slate', presetId: 'clean_theme', html: CARD_PRESETS.clean_theme.bottom.html, css: CARD_PRESETS.clean_theme.bottom.css, js: '' },
        elsewhere: { mode: 'default', color: 'amber', presetId: 'clean_theme', html: CARD_PRESETS.clean_theme.elsewhere.html, css: CARD_PRESETS.clean_theme.elsewhere.css, js: '' }
    };
}

// State หลักของแอป
export const state = {
    user: null,
    auth: null,
    db: null,
    firebaseReady: false,
    storageMode: 'local', // 'local' | 'cloud'
    userProfile: {
        name: 'ผู้เล่น',
        pronouns: 'ฉัน/คุณ',
        honorific: '',
        desc: ''
    },
    settings: {
        replyLength: 'medium',
        historyLimit: 20,
        aiModel: DEFAULT_MODEL_NAME,
        customApiKey: ''
    },
    characters: [],
    activeCharId: null,
    sessionsByChar: {},
    chatsByChar: {},
    memoryByChar: {},
    lorebookByChar: {},
    styleTags: JSON.parse(JSON.stringify(DEFAULT_STYLE_TAGS)),
    cardStyles: createDefaultCardStyles(),
    isGenerating: false,
    isSummarizing: false,
    stopSummarizeAll: false,
    skipTypewriter: false,
    lastOldestMsgSent: '-',
    lastLorebookStats: { sentCount: 0, charsUsed: 0, sentIds: [], overflowIds: [] }
};

export function getDefaultSceneConfig() {
    return {
        enabled: true,
        world: 'เมืองท่าหมอกหนา ยุคอุตสาหกรรม',
        fields: [
            { id: generateId('sf'), label: 'วันที่', value: 'วันที่ 1', visible: true },
            { id: generateId('sf'), label: 'เวลา', value: '09.00 น. (เช้า)', visible: true },
            { id: generateId('sf'), label: 'สถานที่', value: 'ร้านกาแฟริมท่าเรือ', visible: true },
            { id: generateId('sf'), label: 'บรรยากาศ', value: 'ฝนปรอย หมอกลงจัด', visible: true }
        ]
    };
}

export function getDefaultStatusConfig(charName = 'ตัวละคร') {
    return {
        charEnabled: true,
        charStats: [
            { id: generateId('cs'), label: 'อารมณ์', type: 'text', value: 'สงบนิ่ง', min: 0, max: 100 },
            { id: generateId('cs'), label: 'พลังงาน', type: 'number', value: 85, min: 0, max: 100 }
        ],
        playerEnabled: false,
        playerStats: [
            { id: generateId('ps'), label: 'พลังกาย', type: 'number', value: 100, min: 0, max: 100 }
        ],
        affectionEnabled: true,
        affectionMaxDelta: 5,
        affections: [
            { id: generateId('af'), name: charName, value: 0, note: 'ยังระแวดระวัง' }
        ],
        elsewhereEnabled: false,
        elsewhereFrequency: 3,
        elsewhereTurnCounter: 0
    };
}

export function createInitialStatusSnapshot(statusCfg) {
    return {
        charStats: (statusCfg?.charStats || []).map(s => ({ ...s })),
        playerStats: (statusCfg?.playerStats || []).map(s => ({ ...s })),
        affections: (statusCfg?.affections || []).map(a => ({ ...a }))
    };
}

export function createSampleCharacter() {
    const id = generateId('char');
    return {
        id,
        isUntouchedSample: true,
        name: 'ลูน่า (ตัวอย่าง)',
        tagline: 'นักสืบอิสระประจำเมืองท่าหมอกหนา',
        avatar: 'https://placehold.co/200x200/312e81/c7d2fe?text=LUNA',
        persona: 'ลูน่า (24): นักสืบอิสระประจำเมืองท่าหมอกหนา สุขุม ช่างสังเกต ปากแข็งแต่แอบใส่ใจคนรอบข้าง มักจดบันทึกเบาะแสลงสมุดหนังเล่มเล็กเสมอ',
        scenario: 'เมืองท่าหมอกหนาที่เต็มไปด้วยคดีปริศนาและการแย่งชิงอำนาจระหว่างสมาคมการค้ากับกรมตำรวจ {{user}} เพิ่งเดินทางมาถึงเมืองนี้และแวะเข้ามาที่ร้านกาแฟริมท่าเรือในเช้าวันฝนตก',
        speech: 'พูดจาตรงไปตรงมา น้ำเสียงเรียบนิ่ง แทนตัวเองว่า "ฉัน" และเรียก {{user}} ว่า "คุณ" จนกว่าจะสนิทกันมากขึ้น',
        greeting: '*เสียงกระดิ่งเหนือประตูร้านกาแฟดังกรุ๊งกริ๊ง หญิงสาวในเสื้อโค้ตสีเทาเข้มเงยหน้าขึ้นจากสมุดบันทึกเล็กน้อย ดวงตาสีอำพันกวาดมอง {{user}} อย่างประเมินก่อนจะเลื่อนแก้วกาแฟอุ่นๆ ไปตรงหน้า*\n\n"ฝนตกหนักขนาดนี้ ยังอุตส่าห์ดั้นด้นมาถึงท่าเรือ... คุณคงไม่ได้แค่หลงทางมาหลบฝนใช่ไหม?"',
        sceneConfig: getDefaultSceneConfig(),
        director: {
            replyLength: 'medium',
            genre: 'สืบสวนสอบสวน ลึกลับ บรรยากาศหม่นฝน ค่อยเป็นค่อยไป',
            notes: 'แท้จริงแล้วลูน่ากำลังตามสืบการหายตัวไปของพี่ชายซึ่งเชื่อมโยงกับตระกูลของ {{user}} แต่ยังไม่เปิดเผยความจริงในตอนแรก',
            worldMoveInterval: 5,
            turnCounter: 0
        },
        statusConfig: getDefaultStatusConfig('ลูน่า'),
        enabledTagIds: DEFAULT_STYLE_TAGS.map(t => t.id)
    };
}

export function createFreshSessionData(char) {
    const freshStatus = createInitialStatusSnapshot(char.statusConfig);
    // รีเซ็ตคะแนนมาตรวัดใจเป็น 0 สำหรับเนื้อเรื่องใหม่ (คงเฉพาะรายชื่อตัวละครหลักตั้งต้น)
    const defaultCharName = (char?.name || '').trim();
    freshStatus.affections = (freshStatus.affections || [])
        .filter((a, idx) => idx === 0 || (defaultCharName && a.name.trim() === defaultCharName))
        .map(a => ({ ...a, value: 0, note: 'เริ่มต้นใหม่' }));
    if (freshStatus.affections.length === 0 && defaultCharName) {
        freshStatus.affections.push({ id: generateId('af'), name: defaultCharName, value: 0, note: 'เริ่มต้นใหม่' });
    }
    return {
        chat: {
            messages: [],
            currentScene: JSON.parse(JSON.stringify(char.sceneConfig || getDefaultSceneConfig())),
            currentStatus: freshStatus
        },
        memory: {
            autoSummarize: true,
            arcs: [],
            chapters: [],
            facts: [],
            archivedFacts: [],
            summaryError: null
        },
        turnCounter: 0,
        elsewhereTurnCounter: 0
    };
}

export function ensureCharSubStates(charId) {
    const char = state.characters.find(c => c.id === charId);
    if (!char) return;
    if (!char.sceneConfig) char.sceneConfig = getDefaultSceneConfig();
    if (!char.director) char.director = { replyLength: 'medium', genre: '', notes: '', worldMoveInterval: 0, turnCounter: 0 };
    if (!char.statusConfig) char.statusConfig = getDefaultStatusConfig(char.name);
    if (!Array.isArray(char.enabledTagIds)) char.enabledTagIds = DEFAULT_STYLE_TAGS.map(t => t.id);

    // รองรับหลายห้องแชทต่อ 1 ตัวละคร (แปลงข้อมูลเดิมเข้าห้อง 'default' อัตโนมัติ)
    if (!Array.isArray(char.sessions) || char.sessions.length === 0) {
        char.sessions = [{
            id: 'default',
            title: 'แชทที่ 1 (เนื้อเรื่องหลัก)',
            createdAt: Date.now(),
            updatedAt: Date.now()
        }];
    }
    if (!char.activeSessionId || !char.sessions.some(s => s.id === char.activeSessionId)) {
        char.activeSessionId = char.sessions[0].id;
    }

    if (!state.sessionsByChar[charId]) {
        state.sessionsByChar[charId] = {};
    }

    // หากมีข้อมูลเก่าใน chatsByChar / memoryByChar ให้ย้ายเข้าห้อง active เดิมอย่างปลอดภัย
    const activeSid = char.activeSessionId;
    if (!state.sessionsByChar[charId][activeSid]) {
        const legacyChat = state.chatsByChar[charId];
        const legacyMem = state.memoryByChar[charId];
        state.sessionsByChar[charId][activeSid] = {
            chat: legacyChat || {
                messages: [],
                currentScene: JSON.parse(JSON.stringify(char.sceneConfig)),
                currentStatus: createInitialStatusSnapshot(char.statusConfig)
            },
            memory: legacyMem || {
                autoSummarize: true,
                arcs: [],
                chapters: [],
                facts: [],
                archivedFacts: [],
                summaryError: null
            },
            turnCounter: char.director?.turnCounter || 0,
            elsewhereTurnCounter: char.statusConfig?.elsewhereTurnCounter || 0
        };
    }

    // ตรวจสอบให้ครบทุกห้องใน char.sessions
    char.sessions.forEach(s => {
        if (!state.sessionsByChar[charId][s.id]) {
            state.sessionsByChar[charId][s.id] = createFreshSessionData(char);
        }
        const sd = state.sessionsByChar[charId][s.id];
        if (!sd.chat) {
            sd.chat = {
                messages: [],
                currentScene: JSON.parse(JSON.stringify(char.sceneConfig)),
                currentStatus: createInitialStatusSnapshot(char.statusConfig)
            };
        }
        if (!Array.isArray(sd.chat.messages)) sd.chat.messages = [];
        if (!sd.chat.currentScene) sd.chat.currentScene = JSON.parse(JSON.stringify(char.sceneConfig));
        if (!sd.chat.currentStatus) sd.chat.currentStatus = createInitialStatusSnapshot(char.statusConfig);

        if (!sd.memory) {
            sd.memory = { autoSummarize: true, arcs: [], chapters: [], facts: [], archivedFacts: [], summaryError: null };
        }
        if (!Array.isArray(sd.memory.arcs)) sd.memory.arcs = [];
        if (!Array.isArray(sd.memory.chapters)) sd.memory.chapters = [];
        if (!Array.isArray(sd.memory.facts)) sd.memory.facts = [];
        if (!Array.isArray(sd.memory.archivedFacts)) sd.memory.archivedFacts = [];
    });

    // เชื่อม reference ห้องแชทปัจจุบันให้ chatsByChar และ memoryByChar ชี้ตรงไปยังห้องที่เปิดอยู่
    const activeData = state.sessionsByChar[charId][activeSid];
    state.chatsByChar[charId] = activeData.chat;
    state.memoryByChar[charId] = activeData.memory;

    if (!Array.isArray(state.lorebookByChar[charId])) {
        state.lorebookByChar[charId] = [];
    }
}

export function getActiveSessionId(char) {
    if (!char) return 'default';
    if (!Array.isArray(char.sessions) || char.sessions.length === 0) return 'default';
    return char.activeSessionId || char.sessions[0].id || 'default';
}

export function getActiveCharacter() {
    return state.characters.find(c => c.id === state.activeCharId) || null;
}

export function hasRealUserData() {
    const hasRealChar = state.characters.some(c => !c.isUntouchedSample);
    const hasMessages = Object.values(state.sessionsByChar).some(sessionsMap =>
        Object.values(sessionsMap || {}).some(sd => (sd?.chat?.messages?.length || 0) > 0)
    ) || Object.values(state.chatsByChar).some(ch => (ch?.messages?.length || 0) > 0);
    return hasRealChar || hasMessages;
}
