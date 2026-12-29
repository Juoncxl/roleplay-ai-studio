import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import {
    getAuth,
    GoogleAuthProvider,
    signInWithPopup,
    signInWithRedirect,
    getRedirectResult,
    signOut,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import {
    getFirestore,
    doc,
    getDoc,
    setDoc,
    deleteDoc,
    collection,
    getDocs
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

import { CHUNK_SIZE, DEPRECATED_MODEL_MAP, DEFAULT_MODEL_NAME } from './constants.js';
import {
    state,
    createDefaultCardStyles,
    getDefaultSceneConfig,
    getDefaultStatusConfig,
    createInitialStatusSnapshot,
    createFreshSessionData,
    ensureCharSubStates,
    getActiveSessionId
} from './state.js';
import { getActiveFirebaseConfig } from './firebase-config.js';
import { showToast, openCustomModal } from './utils.js';

// ==========================================
// 1. Local IndexedDB Persistence (พื้นที่ใหญ่ เก็บแชทยาว + รูปได้สบาย)
// ==========================================
const IDB_NAME = 'rp_studio_idb_v1';
const IDB_STORE = 'kv';
const IDB_KEY = 'backup_latest';
const FALLBACK_LS_KEY = 'rp_studio_local_backup_v3';

function openLocalDb() {
    return new Promise((resolve, reject) => {
        if (!('indexedDB' in window)) {
            reject(new Error('IndexedDB not supported'));
            return;
        }
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(IDB_STORE)) {
                db.createObjectStore(IDB_STORE);
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('IndexedDB open error'));
    });
}

export async function saveLocalBackup(payload = null) {
    const data = payload || buildBackupPayload();
    try {
        const idb = await openLocalDb();
        await new Promise((resolve, reject) => {
            const tx = idb.transaction(IDB_STORE, 'readwrite');
            tx.objectStore(IDB_STORE).put(data, IDB_KEY);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
        idb.close();
    } catch (e) {
        console.warn('IndexedDB save fallback to localStorage:', e);
        try {
            localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(data));
        } catch (_) {}
    }
}

export async function loadLocalBackup() {
    // 1. ลองอ่านจาก IndexedDB ก่อน
    try {
        const idb = await openLocalDb();
        const data = await new Promise((resolve, reject) => {
            const tx = idb.transaction(IDB_STORE, 'readonly');
            const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => reject(req.error);
        });
        idb.close();
        if (data && typeof data === 'object') return data;
    } catch (e) {
        console.warn('IndexedDB load skipped:', e);
    }

    // 2. Fallback อ่านจาก localStorage (รวมคีย์เงารุ่น Canvas เดิมเผื่อเปิดใน origin เดียวกัน)
    try {
        const direct = localStorage.getItem(FALLBACK_LS_KEY);
        if (direct) return JSON.parse(direct);

        let bestData = null;
        let bestTime = 0;
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (!k || !k.startsWith('rp_studio_shadow_')) continue;
            try {
                const parsed = JSON.parse(localStorage.getItem(k) || 'null');
                const t = parsed?.exportedAt ? Date.parse(parsed.exportedAt) : 0;
                const hasReal = Array.isArray(parsed?.characters) && parsed.characters.length > 0;
                if (hasReal && t >= bestTime) {
                    bestTime = t;
                    bestData = parsed;
                }
            } catch (_) {}
        }
        return bestData;
    } catch (e) {
        console.warn('localStorage fallback load error:', e);
        return null;
    }
}

/**
 * นำข้อมูลจาก backup object (เช่นจาก IndexedDB หรือไฟล์ .json จาก Canvas) เข้าสู่ state โดยครบทุกฟิลด์
 */
export function applyBackupObjectToState(data) {
    if (!data || typeof data !== 'object') {
        throw new Error('รูปแบบข้อมูลสำรองไม่ถูกต้อง');
    }
    if (data.userProfile) state.userProfile = { ...state.userProfile, ...data.userProfile };
    if (data.settings) {
        state.settings = { ...state.settings, ...data.settings };
        const m = (state.settings.aiModel || '').trim();
        if (!m || DEPRECATED_MODEL_MAP[m]) {
            state.settings.aiModel = DEPRECATED_MODEL_MAP[m] || DEFAULT_MODEL_NAME;
        }
    }
    if (Array.isArray(data.characters)) state.characters = data.characters;
    if (data.sessionsByChar && typeof data.sessionsByChar === 'object') {
        state.sessionsByChar = data.sessionsByChar;
    } else {
        state.sessionsByChar = {};
    }
    if (data.chatsByChar) state.chatsByChar = data.chatsByChar;
    if (data.memoryByChar) state.memoryByChar = data.memoryByChar;
    if (data.lorebookByChar) state.lorebookByChar = data.lorebookByChar;
    if (Array.isArray(data.styleTags) && data.styleTags.length > 0) state.styleTags = data.styleTags;

    const defCards = createDefaultCardStyles();
    if (data.cardStyles) {
        state.cardStyles = {
            top: { ...defCards.top, ...(data.cardStyles.top || {}) },
            bottom: { ...defCards.bottom, ...(data.cardStyles.bottom || {}) },
            elsewhere: { ...defCards.elsewhere, ...(data.cardStyles.elsewhere || {}) }
        };
    } else {
        state.cardStyles = defCards;
    }

    if (state.characters.length > 0) {
        state.activeCharId = (data.activeCharId && state.characters.some(c => c.id === data.activeCharId))
            ? data.activeCharId
            : state.characters[0].id;
        state.characters.forEach(c => ensureCharSubStates(c.id));
    } else {
        state.activeCharId = null;
    }
}

// ==========================================
// 2. Firebase Auth (Google Sign-In) & Cloud Firestore
// ==========================================
function getUserDocRef(docName) {
    return doc(state.db, 'users', state.user.uid, 'rp_data', docName);
}

function getChatChunkDocRef(charId, chunkIndex, sessionId = 'default') {
    const key = (!sessionId || sessionId === 'default')
        ? `${charId}_chunk_${chunkIndex}`
        : `${charId}__${sessionId}_chunk_${chunkIndex}`;
    return doc(state.db, 'users', state.user.uid, 'rp_chats', key);
}

function getSessionMemDocRef(charId, sessionId = 'default') {
    const name = (!sessionId || sessionId === 'default')
        ? `mem_${charId}`
        : `mem_${charId}__${sessionId}`;
    return getUserDocRef(name);
}

function getSessionChatMetaDocRef(charId, sessionId = 'default') {
    const name = (!sessionId || sessionId === 'default')
        ? `chat_meta_${charId}`
        : `chat_meta_${charId}__${sessionId}`;
    return getUserDocRef(name);
}

let authStateListenerAttached = false;

export async function initFirebaseIfConfigured(onUserChanged) {
    const config = getActiveFirebaseConfig();
    if (!config) {
        state.firebaseReady = false;
        state.storageMode = 'local';
        state.auth = null;
        state.db = null;
        state.user = null;
        return false;
    }

    try {
        const app = getApps().length > 0 ? getApps()[0] : initializeApp(config);
        state.auth = getAuth(app);
        state.db = getFirestore(app);
        state.firebaseReady = true;

        // ตรวจสอบผลลัพธ์จากการ redirect กลับหลังล็อกอิน Google บนมือถือ
        try {
            await getRedirectResult(state.auth);
        } catch (redirectErr) {
            console.warn('getRedirectResult warning:', redirectErr);
        }

        if (!authStateListenerAttached) {
            authStateListenerAttached = true;
            onAuthStateChanged(state.auth, async (user) => {
                state.user = user || null;
                state.storageMode = user ? 'cloud' : 'local';
                if (typeof onUserChanged === 'function') {
                    await onUserChanged(user || null);
                }
            });
        }
        return true;
    } catch (err) {
        console.error('initFirebaseIfConfigured error:', err);
        state.firebaseReady = false;
        state.storageMode = 'local';
        return false;
    }
}

export async function signInWithGoogle() {
    if (!state.firebaseReady || !state.auth) {
        throw new Error('ยังไม่ได้ตั้งค่า Firebase Config');
    }
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    try {
        await signInWithPopup(state.auth, provider);
    } catch (err) {
        const code = err?.code || '';
        // บนมือถือ / โหมด PWA บางเบราว์เซอร์บล็อก popup → สลับไป redirect อัตโนมัติ
        if (
            code === 'auth/popup-blocked' ||
            code === 'auth/operation-not-supported-in-this-environment' ||
            code === 'auth/cancelled-popup-request'
        ) {
            await signInWithRedirect(state.auth, provider);
            return;
        }
        throw err;
    }
}

export async function signOutGoogle() {
    if (!state.auth) return;
    await signOut(state.auth);
    state.user = null;
    state.storageMode = 'local';
}

export async function saveGlobalMeta() {
    await saveLocalBackup();
    if (!state.db || !state.user) return;
    try {
        const payload = {
            userProfile: state.userProfile,
            settings: state.settings,
            characters: state.characters,
            activeCharId: state.activeCharId,
            styleTags: state.styleTags,
            cardStyles: state.cardStyles,
            updatedAt: Date.now()
        };
        await setDoc(getUserDocRef('global_meta'), payload);
        // เก็บสำเนาเงาบนคลาวด์แยกไว้อีกชั้นเมื่อมีข้อมูลตัวละครจริง
        const hasRealData = state.characters.some(c => !c.isUntouchedSample);
        if (hasRealData) {
            await setDoc(getUserDocRef('global_meta_backup'), payload);
        }
    } catch (e) {
        console.error('saveGlobalMeta error:', e);
    }
}

export async function saveCharMemoryAndLore(charId, sessionId = null) {
    await saveLocalBackup();
    if (!state.db || !state.user || !charId) return;
    const char = state.characters.find(c => c.id === charId);
    const sid = sessionId || getActiveSessionId(char);
    const memData = state.sessionsByChar[charId]?.[sid]?.memory
        || state.memoryByChar[charId]
        || { autoSummarize: true, arcs: [], chapters: [], facts: [], archivedFacts: [] };
    try {
        if (sid === 'default') {
            await setDoc(getSessionMemDocRef(charId, 'default'), {
                memory: memData,
                lorebook: state.lorebookByChar[charId] || [],
                updatedAt: Date.now()
            }, { merge: true });
        } else {
            await setDoc(getSessionMemDocRef(charId, sid), {
                memory: memData,
                updatedAt: Date.now()
            });
            // คลังเรื่องใช้ร่วมกันทุกห้องแชทของตัวละครนี้ จึงอัปเดตลงเอกสารหลักแบบ merge
            await setDoc(getSessionMemDocRef(charId, 'default'), {
                lorebook: state.lorebookByChar[charId] || [],
                updatedAt: Date.now()
            }, { merge: true });
        }
    } catch (e) {
        console.error('saveCharMemoryAndLore error:', e);
    }
}

export async function saveChatChunks(charId, sessionId = null) {
    await saveLocalBackup();
    if (!state.db || !state.user || !charId) return;
    const char = state.characters.find(c => c.id === charId);
    const sid = sessionId || getActiveSessionId(char);
    const sessObj = state.sessionsByChar[charId]?.[sid];
    const chatObj = sessObj?.chat || state.chatsByChar[charId];
    if (!chatObj) return;
    const msgs = chatObj.messages || [];
    const totalChunks = Math.max(1, Math.ceil(msgs.length / CHUNK_SIZE));

    // อัปเดตเวลาแก้ไขล่าสุดของห้องแชทนี้
    const sessMeta = char?.sessions?.find(s => s.id === sid);
    if (sessMeta) {
        sessMeta.updatedAt = Date.now();
        sessMeta.messageCount = msgs.length;
    }

    try {
        await setDoc(getSessionChatMetaDocRef(charId, sid), {
            totalChunks,
            totalMessages: msgs.length,
            currentScene: chatObj.currentScene || null,
            currentStatus: chatObj.currentStatus || null,
            turnCounter: sessObj?.turnCounter || 0,
            elsewhereTurnCounter: sessObj?.elsewhereTurnCounter || 0,
            updatedAt: Date.now()
        });

        for (let i = 0; i < totalChunks; i++) {
            const slice = msgs.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
            await setDoc(getChatChunkDocRef(charId, i, sid), {
                chunkIndex: i,
                messages: slice
            });
        }
    } catch (e) {
        console.error('saveChatChunks error:', e);
    }
}

export async function deleteSessionDocs(charId, sessionId) {
    if (!state.db || !state.user || !sessionId || sessionId === 'default') return;
    try {
        const metaRef = getSessionChatMetaDocRef(charId, sessionId);
        const metaSnap = await getDoc(metaRef);
        const totalChunks = metaSnap.exists() ? (metaSnap.data().totalChunks || 0) : 0;
        for (let i = 0; i < totalChunks; i++) {
            await deleteDoc(getChatChunkDocRef(charId, i, sessionId)).catch(() => {});
        }
        await deleteDoc(metaRef);
        await deleteDoc(getSessionMemDocRef(charId, sessionId));
    } catch (e) {
        console.warn('deleteSessionDocs warning:', e);
    }
}

export async function uploadAllStateToFirestore() {
    if (!state.db || !state.user) return;
    await saveGlobalMeta();
    for (const c of state.characters) {
        const sessions = (Array.isArray(c.sessions) && c.sessions.length > 0) ? c.sessions : [{ id: 'default' }];
        for (const s of sessions) {
            await saveChatChunks(c.id, s.id);
            await saveCharMemoryAndLore(c.id, s.id);
        }
    }
}

export async function loadCharDataFromFirestore(charId) {
    if (!state.db || !state.user || !charId) return;
    ensureCharSubStates(charId);
    const char = state.characters.find(c => c.id === charId);
    if (!char) return;

    try {
        // โหลดคลังเรื่องที่ใช้ร่วมกันจากเอกสารหลัก
        const baseMemSnap = await getDoc(getSessionMemDocRef(charId, 'default'));
        if (baseMemSnap.exists()) {
            const baseData = baseMemSnap.data();
            if (Array.isArray(baseData.lorebook)) {
                state.lorebookByChar[charId] = baseData.lorebook;
            }
        }

        // โหลดความจำและประวัติแชทของทุกห้องที่ตัวละครนี้มี
        for (const sess of char.sessions) {
            const sid = sess.id;
            if (!state.sessionsByChar[charId][sid]) {
                state.sessionsByChar[charId][sid] = createFreshSessionData(char);
            }
            const target = state.sessionsByChar[charId][sid];

            const memSnap = sid === 'default' ? baseMemSnap : await getDoc(getSessionMemDocRef(charId, sid));
            if (memSnap && memSnap.exists()) {
                const md = memSnap.data();
                if (md.memory) target.memory = md.memory;
            }

            const chatMetaSnap = await getDoc(getSessionChatMetaDocRef(charId, sid));
            if (chatMetaSnap.exists()) {
                const meta = chatMetaSnap.data();
                const totalChunks = meta.totalChunks || 1;
                let loadedMsgs = [];
                for (let i = 0; i < totalChunks; i++) {
                    const chunkSnap = await getDoc(getChatChunkDocRef(charId, i, sid));
                    if (chunkSnap.exists()) {
                        const cData = chunkSnap.data();
                        if (Array.isArray(cData.messages)) {
                            loadedMsgs = loadedMsgs.concat(cData.messages);
                        }
                    }
                }
                target.chat.messages = loadedMsgs;
                if (meta.currentScene) target.chat.currentScene = meta.currentScene;
                if (meta.currentStatus) target.chat.currentStatus = meta.currentStatus;
                if (typeof meta.turnCounter === 'number') target.turnCounter = meta.turnCounter;
                if (typeof meta.elsewhereTurnCounter === 'number') target.elsewhereTurnCounter = meta.elsewhereTurnCounter;
                sess.messageCount = loadedMsgs.length;
            }
        }

        ensureCharSubStates(charId);
    } catch (e) {
        console.error('loadCharDataFromFirestore error:', e);
    }
}

export async function loadAllFromFirestore() {
    if (!state.db || !state.user) return { ok: false, metaExisted: false };
    try {
        const metaSnap = await getDoc(getUserDocRef('global_meta'));
        const metaExisted = metaSnap.exists();
        if (metaExisted) {
            const d = metaSnap.data();
            if (d.userProfile) state.userProfile = { ...state.userProfile, ...d.userProfile };
            if (d.settings) {
                state.settings = { ...state.settings, ...d.settings };
                const m = (state.settings.aiModel || '').trim();
                if (!m || DEPRECATED_MODEL_MAP[m]) {
                    state.settings.aiModel = DEPRECATED_MODEL_MAP[m] || DEFAULT_MODEL_NAME;
                }
            }
            if (Array.isArray(d.characters)) state.characters = d.characters;
            if (d.activeCharId) state.activeCharId = d.activeCharId;
            if (Array.isArray(d.styleTags) && d.styleTags.length > 0) state.styleTags = d.styleTags;
            if (d.cardStyles) {
                const def = createDefaultCardStyles();
                state.cardStyles = {
                    top: { ...def.top, ...(d.cardStyles.top || {}) },
                    bottom: { ...def.bottom, ...(d.cardStyles.bottom || {}) },
                    elsewhere: { ...def.elsewhere, ...(d.cardStyles.elsewhere || {}) }
                };
            }
        }

        if (state.characters.length > 0) {
            if (!state.activeCharId || !state.characters.some(c => c.id === state.activeCharId)) {
                state.activeCharId = state.characters[0].id;
            }
            for (const ch of state.characters) {
                await loadCharDataFromFirestore(ch.id);
            }
        } else {
            state.activeCharId = null;
        }
        return { ok: true, metaExisted };
    } catch (e) {
        console.error('loadAllFromFirestore error:', e);
        return { ok: false, metaExisted: false, error: e };
    }
}

// สแกนหาตัวละคร ประวัติแชท ความจำ และคลังเรื่องที่ยังตกค้างอยู่ในคลาวด์แล้วกู้คืนกลับมา
export async function scanAndRecoverOrphanedCharacters({ silent = false, onRecovered = null } = {}) {
    if (!state.db || !state.user) {
        if (!silent) showToast('⚠️ กรุณาเข้าสู่ระบบ Google ก่อนสแกนคลาวด์');
        return { recoveredCount: 0, totalMessagesRecovered: 0, scannedDataDocs: 0, scannedChatDocs: 0 };
    }

    try {
        const rpDataCol = collection(state.db, 'users', state.user.uid, 'rp_data');
        const rpChatsCol = collection(state.db, 'users', state.user.uid, 'rp_chats');

        const [dataSnap, chatsSnap] = await Promise.all([getDocs(rpDataCol), getDocs(rpChatsCol)]);

        const backupCharMap = {};
        const chatMetaByChar = {};
        const memDocByChar = {};
        const chunksByChar = {};
        const discoveredIds = new Set();

        dataSnap.forEach(docSnap => {
            const id = docSnap.id;
            const d = docSnap.data() || {};
            if (id === 'global_meta_backup' && Array.isArray(d.characters)) {
                d.characters.forEach(ch => {
                    if (ch && ch.id) {
                        backupCharMap[ch.id] = ch;
                        discoveredIds.add(ch.id);
                    }
                });
            } else if (id.startsWith('chat_meta_')) {
                const rawKey = id.slice('chat_meta_'.length);
                const cid = rawKey.split('__')[0];
                if (!rawKey.includes('__')) chatMetaByChar[cid] = d;
                discoveredIds.add(cid);
            } else if (id.startsWith('mem_')) {
                const rawKey = id.slice('mem_'.length);
                const cid = rawKey.split('__')[0];
                if (!rawKey.includes('__')) memDocByChar[cid] = d;
                discoveredIds.add(cid);
            }
        });

        chatsSnap.forEach(docSnap => {
            const m = docSnap.id.match(/^(.+)_chunk_(\d+)$/);
            if (!m) return;
            const rawKey = m[1];
            const cid = rawKey.split('__')[0];
            if (rawKey.includes('__')) {
                discoveredIds.add(cid);
                return;
            }
            const chunkIdx = parseInt(m[2], 10) || 0;
            const d = docSnap.data() || {};
            if (!chunksByChar[cid]) chunksByChar[cid] = [];
            chunksByChar[cid].push({ chunkIndex: chunkIdx, messages: Array.isArray(d.messages) ? d.messages : [] });
            discoveredIds.add(cid);
        });

        const existingIds = new Set(state.characters.map(c => c.id));
        const recoveredItems = [];
        let totalMessagesRecovered = 0;

        for (const cid of discoveredIds) {
            if (existingIds.has(cid)) continue;

            const chunks = (chunksByChar[cid] || []).sort((a, b) => a.chunkIndex - b.chunkIndex);
            let msgs = [];
            chunks.forEach(ch => { msgs = msgs.concat(ch.messages); });

            const chatMeta = chatMetaByChar[cid] || null;
            const memDoc = memDocByChar[cid] || null;
            const mem = memDoc?.memory || { autoSummarize: true, arcs: [], chapters: [], facts: [], archivedFacts: [] };
            const lore = Array.isArray(memDoc?.lorebook) ? memDoc.lorebook : [];

            const hasMeaningfulData = msgs.length > 0
                || (mem.arcs?.length || 0) > 0
                || (mem.chapters?.length || 0) > 0
                || (mem.facts?.length || 0) > 0
                || lore.length > 0
                || Boolean(backupCharMap[cid] && !backupCharMap[cid].isUntouchedSample);

            if (!hasMeaningfulData) continue;

            let recoveredChar = null;
            if (backupCharMap[cid]) {
                recoveredChar = JSON.parse(JSON.stringify(backupCharMap[cid]));
                delete recoveredChar.isUntouchedSample;
            } else {
                const lastModelMsg = [...msgs].reverse().find(m => m.role === 'model');
                const statusSource = chatMeta?.currentStatus || lastModelMsg?.statusSnapshot || null;
                const sceneSource = chatMeta?.currentScene || lastModelMsg?.sceneSnapshot || null;

                let deducedName = '';
                if (statusSource?.affections?.[0]?.name) {
                    deducedName = String(statusSource.affections[0].name).trim();
                }
                if (!deducedName && lastModelMsg?.statusDiff?.length) {
                    const nameMatch = lastModelMsg.statusDiff.join(' ').match(/\(([^()]+)\)/);
                    if (nameMatch && nameMatch[1] !== 'ผู้เล่น') deducedName = nameMatch[1].trim();
                }
                if (!deducedName) deducedName = `ตัวละครที่กู้คืน (${msgs.length} ข้อความ)`;

                const statusCfg = getDefaultStatusConfig(deducedName);
                if (statusSource) {
                    if (Array.isArray(statusSource.charStats) && statusSource.charStats.length > 0) {
                        statusCfg.charStats = JSON.parse(JSON.stringify(statusSource.charStats));
                    }
                    if (Array.isArray(statusSource.playerStats) && statusSource.playerStats.length > 0) {
                        statusCfg.playerStats = JSON.parse(JSON.stringify(statusSource.playerStats));
                    }
                    if (Array.isArray(statusSource.affections) && statusSource.affections.length > 0) {
                        statusCfg.affections = JSON.parse(JSON.stringify(statusSource.affections));
                    }
                }

                recoveredChar = {
                    id: cid,
                    name: deducedName,
                    tagline: `กู้คืนจากคลาวด์ (${msgs.length} ข้อความ)`,
                    avatar: `https://placehold.co/200x200/312e81/c7d2fe?text=${encodeURIComponent(deducedName.slice(0, 4))}`,
                    persona: '',
                    scenario: '',
                    speech: '',
                    greeting: msgs[0]?.role === 'model' ? msgs[0].content : '',
                    sceneConfig: sceneSource ? JSON.parse(JSON.stringify(sceneSource)) : getDefaultSceneConfig(),
                    director: { replyLength: state.settings.replyLength || 'medium', genre: '', notes: '', worldMoveInterval: 0, turnCounter: msgs.filter(m => m.role === 'model').length },
                    statusConfig: statusCfg,
                    enabledTagIds: state.styleTags.map(t => t.id)
                };
            }

            state.chatsByChar[cid] = {
                messages: msgs,
                currentScene: chatMeta?.currentScene || JSON.parse(JSON.stringify(recoveredChar.sceneConfig)),
                currentStatus: chatMeta?.currentStatus || createInitialStatusSnapshot(recoveredChar.statusConfig)
            };
            state.memoryByChar[cid] = mem;
            state.lorebookByChar[cid] = lore;
            totalMessagesRecovered += msgs.length;

            recoveredItems.push({
                char: recoveredChar,
                msgCount: msgs.length,
                chapCount: (mem.chapters?.length || 0),
                factCount: (mem.facts?.length || 0),
                loreCount: lore.length
            });
        }

        if (recoveredItems.length > 0) {
            state.characters = state.characters.filter(c => {
                const isSampleEmpty = (c.isUntouchedSample || c.name === 'ลูน่า (ตัวอย่าง)')
                    && (state.chatsByChar[c.id]?.messages?.length || 0) === 0;
                return !isSampleEmpty;
            });

            recoveredItems.sort((a, b) => b.msgCount - a.msgCount);
            recoveredItems.forEach(item => {
                state.characters.unshift(item.char);
                ensureCharSubStates(item.char.id);
            });
            state.activeCharId = state.characters[0].id;

            if (typeof onRecovered === 'function') onRecovered();
            await saveGlobalMeta();

            const detailLines = recoveredItems.map(it =>
                `• ${it.char.name}: ${it.msgCount} ข้อความ, ${it.chapCount} บท, ${it.factCount} ข้อความจำ, ${it.loreCount} คลังเรื่อง`
            ).join('\n');

            openCustomModal({
                title: `🎉 กู้คืนข้อมูลจากคลาวด์สำเร็จ (${recoveredItems.length} ตัวละคร)`,
                desc: `พบและกู้คืนข้อมูลที่ตกค้างในคลาวด์กลับมาแล้ว:\n\n${detailLines}`,
                confirmText: 'ตกลง',
                hideCancel: true
            });
        } else if (!silent) {
            openCustomModal({
                title: '🔍 ผลการสแกนคลาวด์',
                desc: `ไม่พบข้อมูลตัวละครตกค้างเพิ่มเติมในบัญชีนี้\n\nข้อมูลการตรวจสอบ:\n• บัญชี (UID): ${state.user.uid}\n• อีเมล: ${state.user.email || '-'}\n• เอกสารข้อมูลที่พบ: ${dataSnap.size} รายการ\n• ก้อนแชทที่พบ: ${chatsSnap.size} ก้อน`,
                confirmText: 'ปิด',
                hideCancel: true
            });
        }

        return {
            recoveredCount: recoveredItems.length,
            totalMessagesRecovered,
            scannedDataDocs: dataSnap.size,
            scannedChatDocs: chatsSnap.size
        };
    } catch (err) {
        console.error('scanAndRecoverOrphanedCharacters error:', err);
        if (!silent) showToast(`❌ สแกนคลาวด์ไม่สำเร็จ: ${err.message}`);
        return { recoveredCount: 0, totalMessagesRecovered: 0, scannedDataDocs: 0, scannedChatDocs: 0, error: err };
    }
}

// ==========================================
// 3. สำรองข้อมูลและกู้คืน (JSON File & โค้ดข้อความ — รองรับ Canvas v2/v3)
// ==========================================
export function buildBackupPayload() {
    return {
        version: 3,
        exportedAt: new Date().toISOString(),
        userProfile: state.userProfile,
        settings: state.settings,
        characters: state.characters,
        activeCharId: state.activeCharId,
        sessionsByChar: state.sessionsByChar,
        chatsByChar: state.chatsByChar,
        memoryByChar: state.memoryByChar,
        lorebookByChar: state.lorebookByChar,
        styleTags: state.styleTags,
        cardStyles: state.cardStyles
    };
}

export async function restoreFromBackupObject(data, onRefreshed = null) {
    applyBackupObjectToState(data);
    if (typeof onRefreshed === 'function') onRefreshed();
    await uploadAllStateToFirestore();
}
