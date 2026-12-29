export const DEFAULT_MODEL_NAME = "gemini-helium";
export const FALLBACK_MODELS = [
    "gemini-helium",
    "gemini-3.5-flash-lite",
    "gemini-3.8-flash"
];

export const DEPRECATED_MODEL_MAP = {
    'gemini-2.0-flash': 'gemini-helium',
    'gemini-2.0-flash-lite': 'gemini-3.5-flash-lite',
    'gemini-2.5-flash': 'gemini-helium',
    'gemini-2.5-flash-preview-09-2025': 'gemini-helium',
    'gemini-2.5-pro': 'gemini-3.8-flash',
    'gemini-3-flash-preview': 'gemini-helium'
};

export const CHUNK_SIZE = 50; // แบ่งแชทเป็นช่วง ช่วงละไม่เกิน 50 ข้อความ
export const MAX_UTF8_BYTES = 150000; // ห้ามเกิน 150,000 ไบต์ UTF-8
export const SUMMARY_BATCH_SIZE = 20; // สรุปข้อความเก่าสุดที่ยังไม่สรุป ทีละไม่เกิน 20 ข้อความ
export const SUMMARY_TRIGGER_SLACK = 10; // สรุปก่อนหลุดระยะอ่านในอีก <= 10 ข้อความ
export const KEEP_RECENT_CHAPTERS = 2; // คงบทล่าสุดไว้ 2 บทเต็มเสมอ
export const ARC_BATCH_SIZE = 5; // รวบทุก 5 บทเก่าสุดเป็น 1 ภาค
export const MAX_FACTS_PER_CATEGORY = 6; // จำกัดข้อเท็จจริงสำคัญหมวดละไม่เกิน 6 ข้อ
export const MAX_TOTAL_ACTIVE_FACTS = 35; // จำกัดข้อเท็จจริงสำคัญรวมไม่เกิน 35 ข้อ
export const MAX_LOREBOOK_CHARS = 6000; // คลังเรื่องรวมไม่เกิน 6,000 ตัวอักษร
export const MAX_GENRE_TONE_CHARS = 600; // แนวและโทน <= 600 ตัวอักษร
export const MAX_DIRECTOR_NOTES_CHARS = 4000; // บันทึกผู้กำกับ <= 4,000 ตัวอักษร
export const MEMORY_CAPACITY_BYTES = 18000; // เพดานอ้างอิงความจำชั้นที่ 1+2 สำหรับคำนวณแถบวัดความจุ

export const FACT_CATEGORIES = [
    'ตัวละคร',
    'ความสัมพันธ์',
    'คำสัญญา',
    'ความลับ',
    'ปมค้าง',
    'สิ่งของ',
    'สถานที่',
    'เหตุการณ์',
    'อื่นๆ'
];

// โทนสีมาตรฐานสำหรับการ์ดสถานะ
export const CARD_COLOR_THEMES = {
    indigo: { label: 'น้ำเงินคราม', bg: 'bg-indigo-950/50', border: 'border-indigo-500/40', title: 'text-indigo-300', badge: 'bg-indigo-900/60 border-indigo-700/50 text-indigo-100' },
    emerald: { label: 'เขียวมรกต', bg: 'bg-emerald-950/45', border: 'border-emerald-500/40', title: 'text-emerald-300', badge: 'bg-emerald-900/60 border-emerald-700/50 text-emerald-100' },
    amber: { label: 'ทองอำพัน', bg: 'bg-amber-950/45', border: 'border-amber-500/40', title: 'text-amber-300', badge: 'bg-amber-900/60 border-amber-700/50 text-amber-100' },
    rose: { label: 'กุหลาบเข้ม', bg: 'bg-rose-950/45', border: 'border-rose-500/40', title: 'text-rose-300', badge: 'bg-rose-900/60 border-rose-700/50 text-rose-100' },
    slate: { label: 'เทาหินชนวน', bg: 'bg-slate-900/85', border: 'border-slate-700/80', title: 'text-slate-300', badge: 'bg-slate-800/90 border-slate-700/80 text-slate-200' }
};

// ชุดธีมการ์ดสถานะต้นฉบับ 4 แบบ (ใช้ได้กับทุกแนวเรื่องและรองรับ JS root/fields)
export const CARD_PRESETS = {
    clean_theme: {
        id: 'clean_theme',
        name: 'เรียบ เข้ากับธีม',
        top: {
            html: `<div class="ct-card"><div class="ct-head"><span class="ct-world">🌐 {{world}}</span><span class="ct-time">🕒 {{เวลา}}</span></div><div class="ct-meta">📅 {{วันที่}} • 📍 {{สถานที่}} • 🌤️ {{บรรยากาศ}}</div></div>`,
            css: `.ct-card { background: rgba(15, 23, 42, 0.85); border: 1px solid rgba(99, 102, 241, 0.35); border-radius: 14px; padding: 10px 14px; color: #e2e8f0; }
.ct-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 12px; color: #a5b4fc; font-weight: 600; margin-bottom: 4px; }
.ct-meta { font-size: 12px; color: #cbd5e1; line-height: 1.5; }`,
            js: ``
        },
        bottom: {
            html: `<div class="ct-stat-card"><div class="ct-stat-top"><span class="ct-stat-title">✨ อัปเดตสถานะ</span>{{detail_button}}</div><div class="ct-stat-list">{{changes}}</div></div>`,
            css: `.ct-stat-card { background: rgba(15, 23, 42, 0.78); border: 1px solid rgba(148, 163, 184, 0.25); border-radius: 14px; padding: 10px 12px; }
.ct-stat-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
.ct-stat-title { font-size: 12px; font-weight: 600; color: #93c5fd; }
.ct-stat-list { display: flex; flex-wrap: wrap; gap: 6px; }`,
            js: ``
        },
        elsewhere: {
            html: `<div class="ct-ew-card"><div class="ct-ew-head">👁️ ที่อื่น... • 📍 {{สถานที่}} ({{เวลา}})</div><div class="ct-ew-body">{{เหตุการณ์}}</div></div>`,
            css: `.ct-ew-card { background: rgba(69, 26, 3, 0.45); border: 1px solid rgba(245, 158, 11, 0.4); border-radius: 14px; padding: 10px 14px; color: #fef3c7; }
.ct-ew-head { font-size: 11px; font-weight: 600; color: #fbbf24; margin-bottom: 4px; }
.ct-ew-body { font-size: 13px; line-height: 1.6; color: #fde68a; }`,
            js: ``
        }
    },
    night_hud: {
        id: 'night_hud',
        name: 'มาตรวัดกลางคืน (ใช้ JS)',
        top: {
            html: `<div class="nh-box"><div class="nh-row1"><div><div class="nh-time">{{เวลา}}</div><div class="nh-date">{{วันที่}}</div></div><div class="nh-pill"><span class="nh-ico">🌙</span> <span>{{บรรยากาศ}}</span></div></div><div class="nh-row2"><span class="nh-dot"></span><span class="nh-loc">{{สถานที่}}</span><span class="nh-world">{{world}}</span></div></div>`,
            css: `.nh-box { position: relative; overflow: hidden; padding: 12px 16px; border-radius: 16px; background: linear-gradient(135deg, #0b1120 0%, #172038 60%, #1e1b4b 100%); border: 1px solid rgba(129, 140, 248, 0.35); box-shadow: 0 8px 24px rgba(2, 6, 23, 0.6); color: #f8fafc; }
.nh-row1 { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
.nh-time { font-family: 'Prompt', monospace; font-size: 22px; font-weight: 600; letter-spacing: 0.5px; color: #ffffff; line-height: 1.15; }
.nh-date { font-size: 12px; color: #94a3b8; margin-top: 2px; }
.nh-pill { background: rgba(15, 23, 42, 0.75); border: 1px solid rgba(148, 163, 184, 0.25); padding: 5px 11px; border-radius: 999px; font-size: 12px; color: #e2e8f0; display: inline-flex; align-items: center; gap: 5px; }
.nh-row2 { margin-top: 10px; padding-top: 8px; border-top: 1px solid rgba(148, 163, 184, 0.15); display: flex; align-items: center; gap: 8px; font-size: 12.5px; }
.nh-dot { width: 8px; height: 8px; border-radius: 50%; background: #f43f5e; box-shadow: 0 0 8px #f43f5e; shrink: 0; }
.nh-loc { font-weight: 600; color: #f1f5f9; flex: 1; }
.nh-world { font-size: 11px; color: #a5b4fc; background: rgba(79, 70, 229, 0.2); padding: 2px 8px; border-radius: 8px; }`,
            js: `const tm = (fields['เวลา'] || '').trim();
const m = tm.match(/(\\d{1,2})[.:](\\d{2})/);
const ico = root.querySelector('.nh-ico');
const box = root.querySelector('.nh-box');
if (m && ico && box) {
  const hr = parseInt(m[1], 10);
  if (hr >= 5 && hr < 11) { ico.textContent = '🌅'; box.style.background = 'linear-gradient(135deg, #172554 0%, #1e3a8a 60%, #312e81 100%)'; }
  else if (hr >= 11 && hr < 16) { ico.textContent = '☀️'; box.style.background = 'linear-gradient(135deg, #0f172a 0%, #1e293b 55%, #0f766e 100%)'; }
  else if (hr >= 16 && hr < 19) { ico.textContent = '🌇'; box.style.background = 'linear-gradient(135deg, #1e1b4b 0%, #4c1d95 55%, #7c2d12 100%)'; }
  else { ico.textContent = '🌙'; }
}`
        },
        bottom: {
            html: `<div class="nh-st"><div class="nh-st-hd"><span class="nh-st-lbl">◈ TELEMETRY • สถานะปัจจุบัน</span>{{detail_button}}</div><div class="nh-st-grid">{{changes}}</div></div>`,
            css: `.nh-st { background: linear-gradient(180deg, rgba(15, 23, 42, 0.92), rgba(11, 17, 32, 0.96)); border: 1px solid rgba(56, 189, 248, 0.3); border-radius: 15px; padding: 10px 14px; }
.nh-st-hd { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
.nh-st-lbl { font-size: 11px; letter-spacing: 0.6px; font-weight: 600; color: #38bdf8; }
.nh-st-grid { display: flex; flex-wrap: wrap; gap: 6px; }`,
            js: `const badges = root.querySelectorAll('.nh-st-grid > span');
badges.forEach(b => { b.style.borderColor = 'rgba(56, 189, 248, 0.35)'; });`
        },
        elsewhere: {
            html: `<div class="nh-ew"><div class="nh-ew-bar"><span class="nh-ew-tag">📡 SIGNAL • ที่อื่น...</span><span>{{สถานที่}} • {{เวลา}}</span></div><div class="nh-ew-txt">{{เหตุการณ์}}</div></div>`,
            css: `.nh-ew { background: linear-gradient(135deg, #1c1917 0%, #291d12 100%); border-left: 3px solid #f59e0b; border-top: 1px solid rgba(245, 158, 11, 0.25); border-right: 1px solid rgba(245, 158, 11, 0.25); border-bottom: 1px solid rgba(245, 158, 11, 0.25); border-radius: 12px; padding: 10px 14px; }
.nh-ew-bar { display: flex; justify-content: space-between; font-size: 11px; color: #fbbf24; margin-bottom: 5px; font-weight: 600; }
.nh-ew-txt { font-size: 13px; color: #fef3c7; line-height: 1.65; }`,
            js: ``
        }
    },
    glass_capsule: {
        id: 'glass_capsule',
        name: 'แคปซูลโปร่งแสง (ใช้ JS)',
        top: {
            html: `<div class="gc-wrap"><div class="gc-top"><span class="gc-live"><i class="gc-pulse"></i> LIVE SCENE</span><span class="gc-w">{{world}}</span></div><div class="gc-pills"><span class="gc-pill">📅 {{วันที่}}</span><span class="gc-pill">⏰ {{เวลา}}</span><span class="gc-pill">🌤️ {{บรรยากาศ}}</span></div><div class="gc-loc-bar">📍 <strong>{{สถานที่}}</strong></div></div>`,
            css: `.gc-wrap { background: rgba(30, 41, 59, 0.55); backdrop-filter: blur(10px); border: 1px solid rgba(255, 255, 255, 0.14); border-radius: 18px; padding: 12px 14px; box-shadow: 0 6px 20px rgba(0,0,0,0.35); }
.gc-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
.gc-live { font-size: 10px; font-weight: 700; letter-spacing: 0.8px; color: #34d399; display: inline-flex; align-items: center; gap: 6px; background: rgba(6, 78, 59, 0.45); padding: 2px 9px; border-radius: 999px; border: 1px solid rgba(52, 211, 153, 0.35); }
.gc-pulse { width: 6px; height: 6px; border-radius: 50%; background: #34d399; display: inline-block; }
.gc-w { font-size: 11px; color: #cbd5e1; opacity: 0.85; }
.gc-pills { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
.gc-pill { background: rgba(15, 23, 42, 0.65); border: 1px solid rgba(255, 255, 255, 0.1); padding: 4px 10px; border-radius: 999px; font-size: 12px; color: #f1f5f9; }
.gc-loc-bar { background: rgba(255, 255, 255, 0.06); border-radius: 12px; padding: 7px 12px; font-size: 12.5px; color: #ffffff; }`,
            js: `const dot = root.querySelector('.gc-pulse');
if (dot) { dot.animate([{ opacity: 1 }, { opacity: 0.25 }, { opacity: 1 }], { duration: 1800, iterations: Infinity }); }`
        },
        bottom: {
            html: `<div class="gc-st"><div class="gc-st-h"><span>💠 STATUS CAPSULE</span>{{detail_button}}</div><div class="gc-st-b">{{changes}}</div></div>`,
            css: `.gc-st { background: rgba(30, 41, 59, 0.5); backdrop-filter: blur(8px); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 16px; padding: 10px 13px; }
.gc-st-h { display: flex; justify-content: space-between; align-items: center; font-size: 11px; font-weight: 600; color: #c4b5fd; margin-bottom: 6px; }
.gc-st-b { display: flex; flex-wrap: wrap; gap: 6px; }`,
            js: ``
        },
        elsewhere: {
            html: `<div class="gc-ew"><div class="gc-ew-h">🔮 PARALLEL VIEW • {{สถานที่}} ({{เวลา}})</div><div class="gc-ew-p">{{เหตุการณ์}}</div></div>`,
            css: `.gc-ew { background: rgba(88, 28, 135, 0.28); backdrop-filter: blur(8px); border: 1px solid rgba(192, 132, 252, 0.35); border-radius: 16px; padding: 10px 14px; }
.gc-ew-h { font-size: 11px; font-weight: 600; color: #d8b4fe; margin-bottom: 4px; }
.gc-ew-p { font-size: 13px; color: #f3e8ff; line-height: 1.6; }`,
            js: ``
        }
    },
    gold_chronicle: {
        id: 'gold_chronicle',
        name: 'บันทึกขอบทอง (ใช้ JS)',
        top: {
            html: `<div class="chr-box"><div class="chr-orn">✦ บันทึกเหตุการณ์ • {{world}} ✦</div><div class="chr-main"><div class="chr-place">📍 {{สถานที่}}</div><div class="chr-sub"><span>📅 {{วันที่}}</span><span>•</span><span>🕰️ {{เวลา}}</span><span>•</span><span>🌿 {{บรรยากาศ}}</span></div></div></div>`,
            css: `.chr-box { background: linear-gradient(145deg, #14110f 0%, #1f1914 100%); border: 1px solid rgba(217, 167, 74, 0.55); border-radius: 14px; padding: 11px 15px; box-shadow: inset 0 0 18px rgba(217, 167, 74, 0.08); }
.chr-orn { text-align: center; font-size: 11px; letter-spacing: 0.8px; color: #eab308; font-weight: 600; margin-bottom: 6px; }
.chr-place { text-align: center; font-size: 14px; font-weight: 600; color: #fef3c7; margin-bottom: 4px; }
.chr-sub { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; font-size: 12px; color: #d6d3d1; }`,
            js: `const box = root.querySelector('.chr-box');
if (box) { box.style.borderStyle = 'double'; box.style.borderWidth = '3px'; }`
        },
        bottom: {
            html: `<div class="chr-st"><div class="chr-st-top"><span>⚜️ บันทึกสถานะตัวละคร</span>{{detail_button}}</div><div class="chr-st-items">{{changes}}</div></div>`,
            css: `.chr-st { background: #161311; border: 1px solid rgba(217, 167, 74, 0.45); border-radius: 14px; padding: 10px 13px; }
.chr-st-top { display: flex; justify-content: space-between; align-items: center; font-size: 12px; font-weight: 600; color: #fcd34d; margin-bottom: 6px; }
.chr-st-items { display: flex; flex-wrap: wrap; gap: 6px; }`,
            js: ``
        },
        elsewhere: {
            html: `<div class="chr-ew"><div class="chr-ew-hd">🕯️ อีกฟากหนึ่ง ณ {{สถานที่}} ({{เวลา}})</div><div class="chr-ew-bd">{{เหตุการณ์}}</div></div>`,
            css: `.chr-ew { background: #191310; border: 1px solid rgba(217, 119, 6, 0.5); border-radius: 14px; padding: 10px 14px; }
.chr-ew-hd { font-size: 11.5px; font-weight: 600; color: #fbbf24; margin-bottom: 4px; }
.chr-ew-bd { font-size: 13px; color: #fde68a; line-height: 1.65; }`,
            js: ``
        }
    }
};

// แท็กสำเร็จรูป 3 แบบในเนื้อเรื่อง
export const DEFAULT_STYLE_TAGS = [
    {
        id: 'tag_phone',
        name: 'ข้อความโทรศัพท์',
        aiDesc: 'ใช้เมื่อมีข้อความแชทหรือ SMS เข้าโทรศัพท์: <<ข้อความโทรศัพท์|ชื่อผู้ส่ง|เวลา|ข้อความ>>',
        html: `<div class="rp-phone-card"><div class="rp-phone-hd"><span>📱 {{1}}</span><span>{{2}}</span></div><div class="rp-phone-msg">{{3}}</div></div>`,
        css: `.rp-phone-card { background: linear-gradient(135deg, #0f172a, #1e293b); border: 1px solid #38bdf8; border-radius: 14px; padding: 10px 14px; margin: 8px 0; max-width: 340px; box-shadow: 0 4px 14px rgba(2,132,199,0.2); }
.rp-phone-hd { display: flex; justify-content: space-between; font-size: 11px; color: #7dd3fc; font-weight: 600; margin-bottom: 4px; }
.rp-phone-msg { font-size: 13.5px; color: #f8fafc; line-height: 1.55; }`,
        jsEnabled: false,
        js: ''
    },
    {
        id: 'tag_letter',
        name: 'จดหมาย/เอกสาร',
        aiDesc: 'ใช้เมื่อตัวละครอ่านจดหมาย ประกาศ หรือเอกสารสำคัญ: <<จดหมาย/เอกสาร|หัวข้อเอกสาร|เนื้อหา|ลงชื่อ>>',
        html: `<div class="rp-doc-card"><div class="rp-doc-title">📜 {{1}}</div><div class="rp-doc-body">{{2}}</div><div class="rp-doc-sign">— {{3}}</div></div>`,
        css: `.rp-doc-card { background: #1c1917; border: 1px solid #d97706; border-radius: 12px; padding: 12px 16px; margin: 8px 0; color: #fef3c7; }
.rp-doc-title { font-weight: 700; font-size: 13px; color: #fbbf24; border-bottom: 1px dashed rgba(251,191,36,0.35); padding-bottom: 5px; margin-bottom: 7px; }
.rp-doc-body { font-size: 13px; line-height: 1.7; white-space: pre-line; }
.rp-doc-sign { text-align: right; font-size: 12px; color: #fcd34d; margin-top: 6px; font-style: italic; }`,
        jsEnabled: false,
        js: ''
    },
    {
        id: 'tag_thought',
        name: 'เสียงในใจ',
        aiDesc: 'ใช้เผยความคิดลึกๆ ในใจของตัวละครหลักหรือ NPC (ห้ามใช้กับผู้เล่น): <<เสียงในใจ|ชื่อตัวละคร|ความคิดในใจ>>',
        html: `<div class="rp-mind-card"><div class="rp-mind-who">💭 เสียงในใจของ {{1}}</div><div class="rp-mind-txt">“{{2}}”</div></div>`,
        css: `.rp-mind-card { background: rgba(88, 28, 135, 0.25); border: 1px dashed rgba(192, 132, 252, 0.55); border-radius: 14px; padding: 9px 14px; margin: 8px 0; }
.rp-mind-who { font-size: 11px; color: #d8b4fe; font-weight: 600; margin-bottom: 2px; }
.rp-mind-txt { font-size: 13.5px; color: #f3e8ff; font-style: italic; line-height: 1.6; }`,
        jsEnabled: false,
        js: ''
    }
];
