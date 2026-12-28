# Roleplay AI Studio

เว็บแอปเล่นโรลเพลย์และเทสต์บอทส่วนตัวแบบ Mobile-First (PWA) ย้ายออกจาก Gemini Canvas มาอยู่บนโดเมนถาวร ข้อมูลไม่หายตอนแก้โค้ด และรองรับการซิงก์มือถือ ↔ คอมด้วย Firebase ส่วนตัว

- **หน้าเว็บใช้งานจริง (GitHub Pages):** `https://juoncxl.github.io/roleplay-ai-studio/`
- **โค้ดโปรเจกต์:** `https://github.com/Juoncxl/roleplay-ai-studio`

---

## 1. ตั้งค่า Gemini API Key (จำเป็นสำหรับแชท)
1. ขอคีย์ฟรีได้ที่ [Google AI Studio](https://aistudio.google.com/apikey)
2. เปิดแอป → แท็บ **ตั้งค่า** → วางคีย์ลงช่อง **Gemini API Key ส่วนตัว**
3. กด **บันทึกการตั้งค่า** (คีย์ถูกเก็บในเบราว์เซอร์/บัญชีส่วนตัวของคุณเท่านั้น)

---

## 2. ตั้งค่า Firebase Cloud Sync (ซิงก์มือถือ ↔ คอม, ทำครั้งเดียว ~5 นาที)
> หากยังไม่ตั้งค่า Firebase แอปก็เล่นได้ทันที โดยเก็บข้อมูลในเครื่องด้วย **IndexedDB** (พื้นที่เยอะกว่า localStorage มาก) และรองรับการนำเข้า/ส่งออกไฟล์ `.json`

1. ไปที่ [Firebase Console](https://console.firebase.google.com/) → กด **Create a project** (ใช้แผน **Spark ฟรี** ได้เลย)
2. **เปิด Google Sign-In:** เมนูซ้าย → **Authentication** → **Get started** → เลือก **Google** → เปิด Enable → เลือกอีเมล → Save
   - ไปที่แท็บ **Settings → Authorized domains** → กด **Add domain** → เพิ่ม `juoncxl.github.io`
3. **เปิด Cloud Firestore:** เมนูซ้าย → **Firestore Database** → **Create database** → เลือกโซนใกล้ไทย (เช่น `asia-southeast1` Singapore) → Start in production mode
   - ไปที่แท็บ **Rules** → คัดลอกเนื้อหาจากไฟล์ [`firestore.rules`](./firestore.rules) ไปวางแทนทั้งหมด → กด **Publish**
   - *(แนะนำ)* หากต้องการล็อกให้เข้าได้เฉพาะอีเมลของคุณคนเดียว สามารถเอาคอมเมนต์ `//` ออกตรงบรรทัด `request.auth.token.email == 'YOUR_EMAIL@gmail.com'` แล้วใส่อีเมลจริงของคุณได้เลย
4. **เอาค่า `firebaseConfig` มาใส่ในแอป:**
   - Project Settings (รูปเฟือง) → Your apps → คลิกไอคอนเว็บ `</>` → ตั้งชื่อแล้วกด Register app
   - คัดลอกก้อน `const firebaseConfig = { ... };`
   - เปิดแอป → แท็บ **ตั้งค่า** → กด **ตั้งค่า Firebase Cloud Sync** → วางลงไปแล้วกดบันทึก (หรือจะวางลงใน `js/firebase-config.js` ตรง `DEFAULT_FIREBASE_CONFIG` ก็ได้ จะได้ไม่ต้องวางซ้ำทุกเครื่อง)
5. กด **เข้าสู่ระบบด้วย Google** — หากมีข้อมูลเล่นค้างไว้ในเครื่อง แอปจะอัปโหลดขึ้นคลาวด์ให้โดยอัตโนมัติ

---

## 3. ติดตั้งเป็นแอพบนหน้าจอมือถือ (PWA)
- **iPhone (Safari):** เปิดลิงก์เว็บ → กดปุ่มแชร์ (Share) → เลือก **Add to Home Screen (เพิ่มไปยังหน้าจอโฮม)**
- **Android (Chrome):** เปิดลิงก์เว็บ → กดเมนู `⋮` → เลือก **Install app (ติดตั้งแอป)** หรือ **Add to Home screen**

---

## 4. ย้ายข้อมูลเก่าจาก Gemini Canvas
1. เปิดแอป → แท็บ **ตั้งค่า** → เลื่อนไปส่วน **จัดการบทสนทนาและข้อมูลสำรอง**
2. กด **นำเข้าไฟล์สำรอง (.json)** (หรือ **วางโค้ดกู้คืน**) — รองรับไฟล์สำรองจากเวอร์ชัน Canvas เดิม 100%

---

## 5. คัดลอกข้อมูลบอทไปเผยแพร่
เมื่อเปิดบนคอม สามารถเข้าไปที่แท็บ **ตัวละคร** แล้วกดปุ่ม **📋 คัดลอกข้อมูลบอท (พร้อมเผยแพร่)** เพื่อรวมชื่อ คำโปรย บุคลิก ฉาก การพูด ข้อความทักทาย และคลังเรื่อง (คง `{{user}}` / `{{char}}` ไว้ครบ) ไปวางบน DokiChat / Rubii / Khui ได้ทันที
