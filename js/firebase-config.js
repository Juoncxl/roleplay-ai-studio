// ค่า Config ของ Firebase ส่วนตัวสำหรับซิงก์มือถือ ↔ คอม
// วิธีใช้มี 2 แบบ (เลือกแบบที่สะดวกได้เลย):
//   แบบที่ 1: เปิดเว็บ > แท็บ "ตั้งค่า" > กด "ตั้งค่า Firebase Cloud Sync" แล้ววาง firebaseConfig ได้เลย
//   แบบที่ 2: วางค่า firebaseConfig ด้านล่างแทนคำว่า null แล้ว push ขึ้น GitHub Pages
//
// ตัวอย่าง:
// export const DEFAULT_FIREBASE_CONFIG = {
//   apiKey: "AIzaSy...",
//   authDomain: "my-rp-studio.firebaseapp.com",
//   projectId: "my-rp-studio",
//   storageBucket: "my-rp-studio.firebasestorage.app",
//   messagingSenderId: "1234567890",
//   appId: "1:1234567890:web:abcdef"
// };

export const DEFAULT_FIREBASE_CONFIG = null;

const STORAGE_KEY = 'rp_studio_firebase_config';

function isValidFirebaseConfig(cfg) {
    return Boolean(
        cfg &&
        typeof cfg === 'object' &&
        typeof cfg.apiKey === 'string' && cfg.apiKey.trim() &&
        typeof cfg.authDomain === 'string' && cfg.authDomain.trim() &&
        typeof cfg.projectId === 'string' && cfg.projectId.trim()
    );
}

/**
 * แปลงข้อความที่ผู้ใช้วางจาก Firebase Console ให้เป็นออบเจ็กต์
 * รองรับทั้ง JSON ล้วน และโค้ด JavaScript เช่น `const firebaseConfig = { apiKey: "...", ... };`
 */
export function parseFirebaseConfigInput(rawInput) {
    const raw = String(rawInput || '').trim();
    if (!raw) throw new Error('กรุณาวาง firebaseConfig ก่อนบันทึก');

    // 1. ลอง parse เป็น JSON ตรงๆ ก่อน
    try {
        const direct = JSON.parse(raw);
        if (isValidFirebaseConfig(direct)) return direct;
    } catch (_) {}

    // 2. ดึงเฉพาะส่วน { ... } ออกมาแล้วแปลงคีย์ที่ไม่มีเครื่องหมายคำพูดให้เป็น JSON
    const firstBrace = raw.indexOf('{');
    const lastBrace = raw.lastIndexOf('}');
    if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
        throw new Error('ไม่พบเครื่องหมาย { ... } ในข้อมูลที่วาง');
    }

    let objStr = raw.slice(firstBrace, lastBrace + 1);
    // ลบคอมเมนต์ // และ /* */
    objStr = objStr
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '');
    // ใส่ double quotes รอบชื่อ key ที่ยังไม่ใส่
    objStr = objStr.replace(/([{,]\s*)([a-zA-Z0-9_]+)\s*:/g, '$1"$2":');
    // แปลง single quote เป็น double quote สำหรับค่า string
    objStr = objStr.replace(/:\s*'([^']*)'/g, ': "$1"');
    // ลบ trailing comma
    objStr = objStr.replace(/,\s*([}\]])/g, '$1');

    let parsed;
    try {
        parsed = JSON.parse(objStr);
    } catch (e) {
        throw new Error('รูปแบบ firebaseConfig ไม่ถูกต้อง กรุณาคัดลอกตั้งแต่ { ถึง } จากหน้า Firebase Console');
    }

    if (!isValidFirebaseConfig(parsed)) {
        throw new Error('ข้อมูลไม่ครบ ต้องมี apiKey, authDomain และ projectId เป็นอย่างน้อย');
    }

    return parsed;
}

export function getActiveFirebaseConfig() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
            const parsed = JSON.parse(saved);
            if (isValidFirebaseConfig(parsed)) return parsed;
        }
    } catch (_) {}

    if (isValidFirebaseConfig(DEFAULT_FIREBASE_CONFIG)) {
        return DEFAULT_FIREBASE_CONFIG;
    }
    return null;
}

export function hasCustomFirebaseConfig() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (!saved) return false;
        return isValidFirebaseConfig(JSON.parse(saved));
    } catch (_) {
        return false;
    }
}

export function saveCustomFirebaseConfig(rawInput) {
    const parsed = parseFirebaseConfigInput(rawInput);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
    return parsed;
}

export function clearCustomFirebaseConfig() {
    localStorage.removeItem(STORAGE_KEY);
}
