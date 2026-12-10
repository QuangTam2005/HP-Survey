/* ================= Backend bridge (máy chủ riêng; mở trực tiếp file thì chạy bản xem thử) ================= */
let DEMO = !/^https?:$/.test(location.protocol);
const MOCK = {
  getPublicConfig: () => ({ open: true, minSec: 5, aspect: '16:9' }),
  assignRoute: () => { const r = 1 + Math.floor(Math.random() * 4); const m = {1:['VH','UH'],2:['UH','VH'],3:['VA','UA'],4:['UA','VA']}; return { route: r, types: m[r], videos: ['', ''], minSec: 5, aspect: '16:9' }; },
  logScreenout: () => true, submitResponse: () => ({ ok: true, drawTicket: '0'.repeat(32) }), saveLuckyDraw: () => ({ ok: true })
};
const API = {
  getPublicConfig: ['GET', '/api/config'],
  assignRoute: ['POST', '/api/assign', (id, t) => ({ response_id: id, is_test: !!t })],
  logScreenout: ['POST', '/api/screenout', d => d],
  submitResponse: ['POST', '/api/submit', d => d],
  saveLuckyDraw: ['POST', '/api/draw', (email, ticket) => ({ email, ticket })]
};
async function call(fn, ...a) {
  if (DEMO) { await new Promise(r => setTimeout(r, 250)); return MOCK[fn](...a); }
  const [method, url, body] = API[fn];
  const res = await fetch(url, { method, credentials: 'same-origin', headers: method === 'POST' ? { 'Content-Type': 'application/json', 'X-Requested-With': 'survey' } : {},
    body: method === 'POST' ? JSON.stringify(body(...a)) : undefined });
  let data = null; try { data = await res.json(); } catch (e) {}
  if (!res.ok) throw new Error((data && data.error) || ('Lỗi ' + res.status));
  return data;
}

/* ================= Questionnaire content ================= */
const L5 = ['Hoàn toàn không đồng ý','Không đồng ý','Trung lập / Không có ý kiến','Đồng ý','Hoàn toàn đồng ý'];
const L7 = ['Hoàn toàn không đồng ý','Không đồng ý','Hơi không đồng ý','Trung lập / Không có ý kiến','Hơi đồng ý','Đồng ý','Hoàn toàn đồng ý'];
const C7 = ['Mô tả rất không phù hợp','Mô tả không phù hợp','Mô tả hơi không phù hợp','Trung lập','Mô tả hơi phù hợp','Mô tả phù hợp','Mô tả rất phù hợp'];
const P2 = [['Pos7','Tôi quan tâm đến việc sử dụng các hệ thống trí tuệ nhân tạo trong cuộc sống hằng ngày.'],['F1','Tôi thường mua sản phẩm trực tuyến.'],
 ['Neg8','Tôi thấy trí tuệ nhân tạo có điều gì đó đáng sợ.'],['Pos11','Trí tuệ nhân tạo có thể tác động tích cực đến đời sống của con người.'],
 ['Neg9','Trí tuệ nhân tạo có thể kiểm soát con người.'],['F2','Tôi thích mua sắm các sản phẩm mới.'],['Pos12','Trí tuệ nhân tạo thật thú vị.'],
 ['Neg10','Tôi nghĩ trí tuệ nhân tạo là nguy hiểm.'],['Pos17','Phần lớn xã hội sẽ được hưởng lợi từ một tương lai có nhiều trí tuệ nhân tạo.'],
 ['F3','Tôi so sánh giá giữa các cửa hàng trước khi mua hàng.'],['Neg15','Tôi rùng mình khó chịu khi nghĩ đến những ứng dụng của trí tuệ nhân tạo trong tương lai.'],
 ['Pos18','Tôi muốn sử dụng trí tuệ nhân tạo trong công việc của mình.'],['Neg19','Những người như tôi sẽ chịu thiệt nếu trí tuệ nhân tạo ngày càng được sử dụng nhiều hơn.']];
const LK7 = ['Rất khó xảy ra','Khó xảy ra','Hơi khó xảy ra','Trung lập','Hơi có khả năng','Có khả năng','Rất có khả năng xảy ra'];
const TECHV = ['Không','Có','Không nhớ'];
const TECHA = ['Rõ','Một phần','Không nghe được'];
// Nhãn nguồn: web lặp nguyên văn nhãn trong video, ngay dưới khung video, giống hệt nhau ở mọi điều kiện (chỉ khác chữ)
const LABEL = { H: 'Người dẫn & giọng nói thật', A: 'Người dẫn & giọng nói tạo bằng AI' };
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// A7 (câu kiểm tra sự chú ý dạng yêu cầu chọn mức 2): luôn là câu 18, ngay sau 13 câu được trộn
const A7ITEM = ['A7','Để xác nhận bạn đang đọc kỹ, ở câu này vui lòng chọn mức 2 (Không đồng ý).'];
const P2ORDER = shuffle(P2).concat([A7ITEM]);
// Câu nhớ lại riêng theo loại video (giá trị lưu = thứ tự gốc của phương án: 1–3; 4 = Tôi không nhớ)
const RECALL = {
  V: { q: 'Theo video này, ba lô nặng bao nhiêu khi để trống?', opts: ['0,6 kg', '0,8 kg', '1,2 kg'], correct: 2 },
  U: { q: 'Theo video này, người thử thấy lưng thoáng, không bị bí trong tình huống nào?', opts: ['Khi đi ngoài trời nắng nóng', 'Khi đi dưới mưa', 'Khi ngồi trong phòng máy lạnh'], correct: 1 }
};
const RECALL_ORDER = { 1: shuffle([0, 1, 2]), 2: shuffle([0, 1, 2]) };
function recallDef(k) { const t = st.route ? st.route.types[k - 1][0] : 'V'; return RECALL[t]; }

let N = 0; const num = () => ++N;
// Ngay sau mỗi video chỉ hỏi độ tin cậy thông điệp (MC), ý định mua (sau video 1) và 2 câu kỹ thuật.
// Mọi câu chẩn đoán (EVI, ESUF, VER, REL, NAT, nhớ lại) nằm ở Phần 7 sau khi đã chấm cả hai video.
function videoSec(k) {
  const p = k === 1 ? 'B' : 'C';
  const b = [
    { t: 'grid', scale: C7, intro: 'Mỗi từ hoặc cụm từ dưới đây mô tả thông tin về ba lô mà video vừa truyền đạt phù hợp đến mức nào?',
      items: [[p + '1','Chính xác'],[p + '2','Chân thực'],[p + '3','Có thể tin được']] }];
  if (k === 1) b.push({ t: 'sd', intro: 'Nếu đang chọn một chiếc ba lô để dùng hằng ngày, bạn đánh giá ý định mua chiếc ba lô trong video như thế nào? <i>(Chọn ô gần với cụm từ phù hợp hơn)</i>',
      items: [['B8','Chắc chắn không có ý định mua','Chắc chắn có ý định mua'],['B9','Mức độ quan tâm mua rất thấp','Mức độ quan tâm mua rất cao'],['B10','Có lẽ sẽ không mua','Có lẽ sẽ mua']] });
  b.push({ t: 'single', code: 'TECH' + k + 'V', q: 'Video có bị gián đoạn khi phát không?', opts: TECHV });
  b.push({ t: 'single', code: 'TECH' + k + 'A', q: 'Bạn có nghe rõ lời người dẫn trong video không?', opts: TECHA });
  return { id: 'v' + k, title: 'Phần ' + (k + 2) + ' — Video ' + k, short: 'Video ' + k, video: k, blocks: b };
}
// Phần 7: nhìn lại từng video. ESUF (B4b, C4b) chỉ có ở đợt pilot
function reviewBlocks(k, pilot) {
  const p = k === 1 ? 'B' : 'C', items = [[p + '4','Video này cho thấy minh chứng trực quan cho các nhận định về ba lô.']];
  if (pilot) items.push([p + '4b','Những gì tôi nhìn thấy trong video này đủ để tôi đối chiếu các nhận định về ba lô.', null, true]);
  items.push([p + '5','Nếu được kiểm tra trực tiếp chiếc ba lô trước khi mua, tôi có thể tự xác định ngay các nhận định trong video này đúng hay sai mà không cần dùng thử.'],
    [p + '6','Khi đánh giá độ tin cậy của thông tin trong video này, tôi đã dựa vào những gì người dẫn nói.'],
    [p + '7','Cách trình bày của người dẫn trong video này tự nhiên.']);
  return [
    { t: 'p', html: '<b>' + (k === 1 ? 'Video thứ nhất (video bạn xem trước)' : 'Video thứ hai (video bạn xem sau)') + '</b>' },
    { t: 'grid', scale: L7, intro: 'Vui lòng cho biết mức độ đồng ý của bạn với các nhận định sau về <b>' + (k === 1 ? 'video thứ nhất' : 'video thứ hai') + '</b>:', items },
    { t: 'single', code: k === 1 ? 'B11' : 'C8', recall: k, q: 'Câu hỏi về chi tiết trong video', opts: ['', '', '', 'Tôi không nhớ'] }];
}
let SECTIONS = [], QS = {}, QORDER = [], TOTAL = 0, CANON = [];
function buildSections(pilot) {
N = 0;
SECTIONS = [
  { id: 'intro', title: 'Thư ngỏ & đồng ý tham gia', short: 'Thư ngỏ' },
  { id: 'p1', title: 'Phần 1 — Câu hỏi sàng lọc và thông tin cá nhân', short: 'Sàng lọc & thông tin', blocks: [
    { t: 'p', html: '<i>Vui lòng trả lời một vài câu hỏi ngắn để chúng tôi xác nhận bạn phù hợp với đối tượng nghiên cứu.</i>' },
    { t: 'single', code: 'A1', q: 'Bạn thuộc nhóm tuổi nào?', opts: ['Dưới 18','Từ 18 đến dưới 25','Từ 25 đến dưới 35','Từ 35 đến dưới 45','Từ 45 trở lên'] },
    { t: 'single', code: 'A2', q: 'Trong ba tháng qua, bạn xem video đánh giá sản phẩm với tần suất như thế nào?', opts: ['Chưa xem lần nào','Dưới 1 lần mỗi tháng','1–3 lần mỗi tháng','1–2 lần mỗi tuần','Từ 3 lần mỗi tuần trở lên'] },
    { t: 'p', html: '<i>Các câu hỏi sau chỉ dùng để mô tả đặc điểm mẫu khảo sát. Chúng tôi không thu thập bất kỳ thông tin nào có thể nhận diện bạn.</i>' },
    { t: 'single', code: 'E2', q: 'Giới tính của bạn là gì?', opts: ['Nam','Nữ','Khác','Không muốn trả lời'] },
    { t: 'single', code: 'E3', q: 'Nghề nghiệp chính hiện tại của bạn là gì?', opts: ['Sinh viên','Đang đi làm','Tự kinh doanh','Hiện chưa đi làm','Khác','Không muốn trả lời'] }] },
  { id: 'p2', title: 'Phần 2 — Thái độ đối với công nghệ và mua sắm', short: 'Thái độ & mua sắm', blocks: [
    { t: 'grid', scale: L5, intro: 'Vui lòng chọn mức độ đồng ý của bạn với các nhận định sau theo thang 5 điểm:',
      items: P2ORDER.concat([['A6','Nhìn chung, tôi quan tâm đến các sản phẩm ba lô.']]) }] },
  videoSec(1), videoSec(2),
  { id: 'p5', title: 'Phần 5 — Câu hỏi mở', short: 'Câu hỏi mở', blocks: [
    { t: 'text', code: 'DG1', optional: true, q: 'Theo bạn, nghiên cứu này tìm hiểu điều gì? <i style="font-weight:400;color:#5b6677">(Không bắt buộc — bạn có thể bỏ trống nếu không chắc)</i>' }] },
  { id: 'p6', title: 'Phần 6 — Về người dẫn trong hai video', short: 'Về người dẫn', blocks: [
    { t: 'single', code: 'D6', q: 'Nếu những nhận định về sản phẩm hóa ra sai, theo bạn ai sẽ chịu trách nhiệm chính?', other: 8,
      opts: ['Người dẫn','Người đã thử chiếc ba lô','Người bán hoặc thương hiệu','Người hoặc tổ chức sản xuất video','Hai hoặc nhiều bên chịu trách nhiệm ngang nhau','Không ai','Tôi không xác định được','Khác (ghi rõ)'] },
    { t: 'grid', scale: LK7, intro: 'Giả sử sau khi hai video được đăng, có người phát hiện một thông tin về ba lô bị sai. Theo bạn, mỗi việc sau đây có khả năng xảy ra đến mức nào?',
      items: [['D3','Người dẫn xuất hiện trong hai video được yêu cầu giải thích vì sao thông tin sai đã được đưa vào video.'],
        ['D4','Người dẫn xuất hiện trong hai video được yêu cầu trả lời thắc mắc của người xem về thông tin sai.'],
        ['D5','Người dẫn xuất hiện trong hai video được yêu cầu công khai đính chính thông tin sai.']] },
    { t: 'sd', intro: 'Khi nghĩ về người dẫn trong cả hai video với vai trò người truyền đạt thông tin sản phẩm, bạn đánh giá người dẫn như thế nào? <i>(Chọn ô gần với cụm từ phù hợp hơn)</i>',
      items: [['TR1','Không thể trông cậy','Có thể trông cậy'],['TR2','Không trung thực','Trung thực'],['TR3','Không đáng tin cậy','Đáng tin cậy'],
        ['EX1','Không có chuyên môn','Có chuyên môn'],['EX2','Thiếu hiểu biết','Am hiểu'],['EX3','Không đủ năng lực','Đủ năng lực']] },
    { t: 'grid', scale: L7, intro: 'Vui lòng cho biết mức độ đồng ý của bạn với nhận định sau theo thang 7 điểm:', items: [['ER1','Người dẫn khiến tôi cảm thấy bất an.']] },
    { t: 'num', code: 'HI1', q: 'Theo bạn, bao nhiêu thông tin về sản phẩm trong hai video có nguồn gốc từ một người đã thực sự dùng chiếc ba lô?',
      ends: ['1 = Không có thông tin nào', '4 = Khoảng một nửa', '7 = Toàn bộ thông tin'] }] },
  { id: 'p7', title: 'Phần 7 — Nhìn lại từng video', short: 'Nhìn lại từng video', blocks: [
    { t: 'p', html: 'Phần này hỏi lại về từng video. <b>“Video thứ nhất”</b> là video bạn xem trước, <b>“video thứ hai”</b> là video bạn xem sau.' }]
    .concat(reviewBlocks(1, pilot), reviewBlocks(2, pilot)) },
  { id: 'p8', title: 'Phần 8 — Câu hỏi cuối', short: 'Câu hỏi cuối', blocks: [
    { t: 'single', code: 'E1', q: 'Dòng chữ nhãn trên màn hình trong các video ghi gì?', opts: [LABEL.H, LABEL.A, 'Không có nhãn', 'Không nhớ / không chắc'] }] },
  { id: 'review', title: 'Xem lại câu trả lời', short: 'Xem lại & gửi' },
  { id: 'thanks', title: 'Lời cảm ơn', short: 'Hoàn tất' }
];
// Đánh số câu (56 câu; ở pilot hai câu ESUF mang số phụ, ví dụ 46b) và lập danh sách câu hỏi
QS = {}; QORDER = [];
SECTIONS.forEach(s => { s.qs = []; (s.blocks || []).forEach(b => {
  const add = (code, o, sub) => { o.code = code; o.n = sub ? N + 'b' : num(); o.sec = s.id; QS[code] = o; QORDER.push(code); s.qs.push(code); return o; };
  if (b.t === 'grid' || b.t === 'sd') b.items = b.items.map(it => add(it[0], { kind: b.t, text: it[1], r: it[2], scale: b.scale }, it[3]));
  else if (b.t !== 'p') b.item = add(b.code, { kind: b.t, text: b.q, opts: b.opts, other: b.other, optional: b.optional, ends: b.ends, recall: b.recall });
}); });
TOTAL = QORDER.length; // 56 (58 ở pilot)
CANON = QORDER.slice();
}
buildSections(false);

/* ================= State ================= */
const st = { idx: 0, furthest: 0, floor: 0, ans: {}, id: null, test: false, t0: null, route: null, vid: {}, cfg: { minSec: 40, aspect: '16:9' }, done: false, ended: null };
function rid() { const c = 'abcdefghijklmnopqrstuvwxyz0123456789'; let s = ''; const r = new Uint32Array(16); (window.crypto || window.msCrypto).getRandomValues(r); r.forEach(x => s += c[x % 36]); return s; }
const $ = s => document.querySelector(s);
const app = $('#app');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const answered = c => { const v = st.ans[c]; return v !== undefined && v !== '' && v !== null; };
const answeredCount = () => QORDER.filter(answered).length;

/* ================= Rendering ================= */
function rQ(o) {
  const head = `<div class="qt" id="qt-${o.code}"><span class="qn">${o.n}.</span> ${o.text}<span class="code"> [${o.code}]</span></div>`;
  const v = st.ans[o.code];
  if (o.kind === 'single' && o.recall) {
    const R = recallDef(o.recall), btn = (val, t) => `<button type="button" role="radio" aria-checked="${v === val ? 'true' : 'false'}" class="opt${v === val ? ' sel' : ''}" data-c="${o.code}" data-v="${val}"><span class="dot"></span><span>${t}</span></button>`;
    const h = RECALL_ORDER[o.recall].map(i => btn(i + 1, R.opts[i])).join('') + btn(4, 'Tôi không nhớ');
    return `<div class="q" id="q-${o.code}" role="radiogroup" aria-labelledby="qt-${o.code}"><div class="qt" id="qt-${o.code}"><span class="qn">${o.n}.</span> ${R.q}<span class="code"> [${o.code}]</span></div>${h}</div>`;
  }
  if (o.kind === 'single') {
    let h = o.opts.map((t, i) => `<button type="button" role="radio" aria-checked="${v === i + 1 ? 'true' : 'false'}" class="opt${v === i + 1 ? ' sel' : ''}" data-c="${o.code}" data-v="${i + 1}"><span class="dot"></span><span>${t}</span></button>`).join('');
    if (o.other) h += `<input type="text" id="oth-${o.code}" placeholder="Ghi rõ câu trả lời của bạn…" maxlength="200" style="margin-top:6px;${v === o.other ? '' : 'display:none'}">`;
    return `<div class="q" id="q-${o.code}" role="radiogroup" aria-labelledby="qt-${o.code}">${head}${h}</div>`;
  }
  if (o.kind === 'text') return `<div class="q" id="q-${o.code}">${head}<textarea id="tx-${o.code}" maxlength="1500" placeholder="Nhập câu trả lời của bạn…"></textarea></div>`;
  const k = o.kind === 'num' ? 7 : o.kind === 'sd' ? 7 : o.scale.length;
  const btns = `<div class="scale s${k}" role="radiogroup" aria-labelledby="qt-${o.code}">${Array.from({ length: k }, (_, i) => `<button type="button" role="radio" aria-checked="${v === i + 1 ? 'true' : 'false'}" class="${v === i + 1 ? 'sel' : ''}" data-c="${o.code}" data-v="${i + 1}" aria-label="${i + 1}">${i + 1}</button>`).join('')}</div>`;
  if (o.kind === 'sd') return `<div class="q" id="q-${o.code}"><div class="sdl" id="qt-${o.code}"><span><b class="qn">${o.n}.</b> ${o.text}</span><span>${o.r}</span></div>${btns}<div class="picked" id="pk-${o.code}">${pickedTxt(o)}</div></div>`;
  if (o.kind === 'num') return `<div class="q" id="q-${o.code}">${head}${btns}<div class="ends"><span>${o.ends[0]}</span><span style="text-align:center">${o.ends[1]}</span><span>${o.ends[2]}</span></div><div class="picked" id="pk-${o.code}">${pickedTxt(o)}</div></div>`;
  return `<div class="q" id="q-${o.code}">${head}${btns}<div class="ends"><span>${o.scale[0]}</span><span>${o.scale[k - 1]}</span></div><div class="picked" id="pk-${o.code}">${pickedTxt(o)}</div></div>`;
}
function pickedTxt(o) {
  const v = st.ans[o.code]; if (!v) return '';
  if (o.kind === 'grid') return '✓ Bạn chọn: ' + v + ' — ' + o.scale[v - 1];
  if (o.kind === 'sd') return '✓ Bạn chọn: ' + v + '/7' + (v < 4 ? ' — nghiêng về "' + o.text + '"' : v > 4 ? ' — nghiêng về "' + o.r + '"' : ' — ở giữa');
  return '✓ Bạn chọn: ' + v;
}
function ansLabel(c) {
  const o = QS[c], v = st.ans[c];
  if (!answered(c)) return o.optional ? '<span class="lock">(bỏ trống)</span>' : '<span style="color:var(--warn)">Chưa trả lời</span>';
  if (o.kind === 'single' && o.recall) return esc(v === 4 ? 'Tôi không nhớ' : recallDef(o.recall).opts[v - 1]);
  if (o.kind === 'single') return esc(o.opts[v - 1].replace(' (ghi rõ)', '')) + (o.other === v ? ': ' + esc(st.ans[c + '_other'] || '') : '');
  if (o.kind === 'text') return esc(v);
  if (o.kind === 'grid') return v + ' — ' + esc(o.scale[v - 1]);
  return v + '/7';
}
function legend(sc) { return `<div class="legend">${sc.map((t, i) => (i + 1) + ' = ' + t).join(' · ')}</div>`; }
function rBlocks(s) {
  return s.blocks.map(b => {
    if (b.t === 'p') return `<div class="note">${b.html}</div>`;
    if (b.t === 'grid') return `<div class="gi"><div>${b.intro}</div>${legend(b.scale)}</div>${b.items.map(rQ).join('')}`;
    if (b.t === 'sd') return `<div class="gi"><div>${b.intro}</div></div>${b.items.map(rQ).join('')}`;
    return rQ(b.item);
  }).join('');
}
function qRange(s) { return s.qs && s.qs.length ? (s.qs.length === 1 ? 'Câu ' + QS[s.qs[0]].n : 'Câu ' + QS[s.qs[0]].n + '–' + QS[s.qs[s.qs.length - 1]].n) : ''; }

// Thời gian ở từng phần (giây), tính từ lúc bấm đồng ý
const SEC_T = {}; let secOn = null, secAt = 0;
function tickSection(id) { const t = Date.now(); if (secOn && st.t0) SEC_T[secOn] = (SEC_T[secOn] || 0) + (t - secAt) / 1000; secOn = id; secAt = t; }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') tickSection(secOn); else secAt = Date.now(); });
function render() {
  tickSection(SECTIONS[st.idx].id);
  const s = SECTIONS[st.idx];
  st.furthest = Math.max(st.furthest, st.idx);
  $('#hsec').textContent = s.title;
  const a = answeredCount();
  $('#hcnt').textContent = 'Đã trả lời ' + a + '/' + TOTAL;
  $('#hbar').style.width = (100 * a / TOTAL) + '%';
  $('#pbar').setAttribute('aria-valuenow', a);
  $('#steps').innerHTML = SECTIONS.filter(x => x.id !== 'thanks').map((x, i) => `<span class="${i < st.idx ? 'done' : i === st.idx ? 'cur' : ''}"></span>`).join('');
  $('#msg').textContent = '';
  const demo = DEMO ? '<div class="demo">Bản xem thử · không lưu dữ liệu</div>' : st.test ? '<div class="demo">Chế độ chạy thử (test=1)</div>' : '';
  let html = '';
  if (s.id === 'intro') html = introHtml();
  else if (s.id === 'review') html = reviewHtml();
  else if (s.id === 'thanks') html = thanksHtml();
  else if (s.video) html = `<div class="card"><h1>${s.title}</h1>${s.video === 1 ? '<p class="ctx"><b>Hãy hình dung bạn đang cân nhắc mua một chiếc ba lô qua mạng. Bạn sẽ xem hai video đánh giá chiếc ba lô này.</b></p>' : ''}<p class="lead">Vui lòng bật âm thanh và xem hết video (khoảng 40 giây). Video phát liên tục, không tua và không tạm dừng được; câu hỏi sẽ hiện ra bên dưới khi video kết thúc.</p><div id="vh"></div><div class="gate" id="gate"></div></div><hr><div class="card ${st.vid[s.id] && st.vid[s.id].ok ? '' : 'locked'}" id="vq">${rBlocks(s)}</div>`;
  else html = `<div class="card"><h1>${s.title}</h1><p class="sub">${qRange(s)}</p>${rBlocks(s)}</div>`;
  app.innerHTML = demo + html;
  // restore text inputs
  app.querySelectorAll('textarea[id^=tx-]').forEach(t => { const c = t.id.slice(3); t.value = st.ans[c] || ''; t.oninput = () => { st.ans[c] = t.value.trim(); hdr(); }; });
  app.querySelectorAll('input[id^=oth-]').forEach(t => { const c = t.id.slice(4); t.value = st.ans[c + '_other'] || ''; t.oninput = () => { st.ans[c + '_other'] = t.value.trim(); }; });
  // nav
  const back = $('#back'), next = $('#next');
  back.style.visibility = canBack() ? 'visible' : 'hidden';
  next.disabled = false;
  $('#nav').style.display = s.id === 'thanks' || st.ended ? 'none' : '';
  next.textContent = s.id === 'intro' ? 'Tôi đồng ý tham gia →' : s.id === 'review' ? 'Gửi câu trả lời' : s.id === 'p8' ? 'Xem lại trước khi gửi →' : 'Tiếp tục →';
  if (s.video) { mountVideo(s); if (!(st.vid[s.id] && st.vid[s.id].ok)) next.disabled = true; }
  if (s.id === 'thanks') wireThanks();
  window.scrollTo(0, 0);
}
function hdr() { const a = answeredCount(); $('#hcnt').textContent = 'Đã trả lời ' + a + '/' + TOTAL; $('#hbar').style.width = (100 * a / TOTAL) + '%'; $('#pbar').setAttribute('aria-valuenow', a); }

function introHtml() {
  const rows = SECTIONS.filter(s => s.qs && s.qs.length).map(s => `<tr><td>${s.title}${s.video ? ' <span style="color:#4b5563">· 1 video</span>' : ''}</td><td>${qRange(s)}</td></tr>`).join('');
  return `<div class="card"><h1>KHẢO SÁT NGHIÊN CỨU KHOA HỌC</h1><p class="lead">Cách người xem đánh giá thông tin trong video đánh giá sản phẩm</p></div>
  <div class="card"><p>Xin chào bạn,</p>
  <p>Chúng tôi là nhóm sinh viên Trường Đại học FPT TP.HCM đang thực hiện đề tài nghiên cứu khoa học sinh viên dưới sự hướng dẫn của thầy Võ Ngọc Hiền. Nghiên cứu tìm hiểu cách người xem đánh giá thông tin sản phẩm trong các video đánh giá sản phẩm ngắn.</p>
  <p><b>Bảng khảo sát gồm ${TOTAL} câu hỏi và 2 video ngắn (khoảng 40 giây mỗi video), dự kiến mất khoảng 12–14 phút. Vui lòng bật âm thanh và dành trọn khoảng 40 giây cho mỗi video: video phát liên tục, không tua hay tạm dừng được.</b></p>
  <p style="margin-bottom:0"><b>Cam kết của chúng tôi với bạn:</b></p>
  <ul class="cm"><li>Mọi câu trả lời của bạn hoàn toàn ẩn danh — chúng tôi không thu thập họ tên, email, số điện thoại hay bất kỳ thông tin nhận dạng cá nhân nào trong bảng khảo sát.</li>
  <li>Dữ liệu chỉ được sử dụng cho mục đích nghiên cứu học thuật; không chia sẻ cho bên thứ ba dưới dạng có thể nhận dạng cá nhân.</li>
  <li>Không có câu trả lời đúng hay sai. Vui lòng trả lời theo cảm nhận thật của bạn.</li>
  <li>Bạn có thể dừng khảo sát bất kỳ lúc nào mà không cần lý do.</li></ul>
  <p>Nếu có câu hỏi, bạn có thể liên hệ đại diện nhóm nghiên cứu qua: tranhaiphongofficial@gmail.com — Hải Phong.</p></div>
  <div class="card"><h2>Cấu trúc bảng hỏi</h2><p style="font-size:14px;color:#4b5563;margin:0 0 6px">Bấm <b>Tổng quan</b> ở góc trên để xem bạn đang ở phần nào.</p><table class="struct">${rows}</table></div>
  <div class="card" style="font-size:14.5px"><b>Bằng việc bấm "Tôi đồng ý tham gia", bạn xác nhận rằng bạn từ 18 tuổi trở lên, đã đọc, hiểu và đồng ý tham gia nghiên cứu này.</b></div>`;
}
function reviewHtml() {
  let h = `<div class="card"><h1>Xem lại câu trả lời</h1><p class="lead">Kiểm tra toàn bộ câu trả lời trước khi gửi. Các phần trước và trong khi xem video đã được khóa để giữ nguyên cảm nhận ban đầu của bạn; các phần sau video vẫn có thể sửa.</p></div>`;
  SECTIONS.forEach((s, i) => {
    if (!s.qs || !s.qs.length) return;
    const editable = i >= st.floor;
    h += `<div class="card"><div class="rvh"><h2>${s.title}</h2>${editable ? `<button class="btn ghost" style="padding:5px 12px;font-size:14px" data-go="${i}" type="button">Sửa</button>` : '<span class="lock">Đã khóa</span>'}</div><table class="rv">${s.qs.map(c => { const o = QS[c]; return `<tr><td>${o.n}</td><td>${o.kind === 'sd' ? esc(o.text) + ' ↔ ' + esc(o.r) : o.recall ? recallDef(o.recall).q : o.text.replace(/<i[^>]*>.*?<\/i>/, '')}</td><td>${ansLabel(c)}</td></tr>`; }).join('')}</table></div>`;
  });
  return h;
}
function thanksHtml() {
  return `<div class="card"><h1>Cảm ơn bạn!</h1><p class="lead">Câu trả lời của bạn đã được ghi nhận. Cảm ơn bạn đã dành thời gian hoàn thành khảo sát này.</p>
  <p class="note" style="font-size:14.5px"><b>Thông tin về video bạn vừa xem:</b> Trong nghiên cứu này, một số người tham gia xem video do người dẫn thật trình bày, một số xem video do bản sao AI của chính người dẫn đó trình bày (được tạo với sự đồng ý bằng văn bản của người dẫn). Nhãn trên màn hình luôn ghi đúng cách tạo người dẫn và giọng nói. Mọi thông tin sản phẩm trong video được lấy từ hồ sơ thử nghiệm thực tế của một người thử sản phẩm; người dẫn chỉ đọc lại hồ sơ đó.</p><p class="note" style="font-size:14.5px"><b>Một lời nhờ nhỏ:</b> để kết quả nghiên cứu không bị ảnh hưởng, mong bạn chưa kể nội dung hay mục đích của khảo sát này cho người khác cho đến khi nhóm thông báo kết thúc thu thập dữ liệu. Bạn vẫn có thể gửi link khảo sát cho bạn bè như bình thường.</p></div><hr>
  <div class="card" id="draw"><div class="qt">Bạn có muốn tham gia bốc thăm may mắn nhận phần quà trị giá 300.000 VNĐ không?</div>
  <p style="font-size:13.5px;color:#4b5563;margin:0 0 6px"><i>(Không bắt buộc. Email được lưu riêng, không kèm thời gian hay mã phản hồi nên không thể ghép với câu trả lời của bạn; chỉ dùng để liên hệ trao quà và được xóa sau khi bốc thăm.)</i></p>
  <button type="button" class="opt" data-draw="1"><span class="dot"></span><span>Có</span></button><button type="button" class="opt" data-draw="0"><span class="dot"></span><span>Không</span></button>
  <div id="drawf" style="display:none;margin-top:10px"><input type="email" id="dmail" placeholder="Email của bạn" maxlength="120"><button class="btn" id="dsend" type="button" style="margin-top:8px">Gửi email bốc thăm</button><div id="dmsg" style="margin-top:8px;font-size:14.5px"></div></div></div>
  <p style="text-align:center;color:#4b5563;margin:24px 0 0">Chúc bạn một ngày tốt lành!</p>`;
}
function wireThanks() {
  app.querySelectorAll('[data-draw]').forEach(b => b.onclick = () => {
    app.querySelectorAll('[data-draw]').forEach(x => x.classList.toggle('sel', x === b));
    $('#drawf').style.display = b.dataset.draw === '1' ? '' : 'none';
    if (b.dataset.draw === '0') $('#dmsg').textContent = '';
  });
  $('#dsend').onclick = () => {
    const m = $('#dmail').value.trim(), msg = $('#dmsg');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(m)) { msg.style.color = 'var(--warn)'; msg.textContent = 'Email chưa hợp lệ.'; return; }
    if (st.drawUsed) { msg.style.color = 'var(--ok)'; msg.textContent = 'Email cho bài khảo sát này đã được ghi nhận trước đó.'; return; }
    $('#dsend').disabled = true; msg.style.color = ''; msg.textContent = 'Đang gửi…';
    call('saveLuckyDraw', m, st.drawTicket || '').then(() => { msg.style.color = 'var(--ok)'; msg.textContent = 'Đã ghi nhận email. Chúc bạn may mắn!'; $('#dmail').disabled = true; })
      .catch(e => { $('#dsend').disabled = false; msg.style.color = 'var(--warn)'; msg.textContent = 'Không gửi được: ' + (e && e.message || e); });
  };
}
function endHtml(reason) {
  const t = reason === 'A7_fail'
    ? 'Rất tiếc, câu trả lời của bạn ở câu hỏi kiểm tra sự chú ý chưa đạt yêu cầu của nghiên cứu nên khảo sát kết thúc tại đây.'
    : 'Khảo sát này dành cho người từ 18 tuổi trở lên và có xem video đánh giá sản phẩm trong ba tháng qua, nên khảo sát kết thúc tại đây.';
  return `<div class="card"><h1>Cảm ơn bạn đã quan tâm</h1><p>${t}</p><p>Chúc bạn một ngày tốt lành!</p></div>`;
}

/* ================= Interaction ================= */
app.addEventListener('click', e => {
  const b = e.target.closest('[data-c]');
  if (b) {
    const c = b.dataset.c, v = +b.dataset.v, o = QS[c];
    st.ans[c] = v;
    const box = $('#q-' + c);
    box.querySelectorAll('[data-c]').forEach(x => { const on = x === b; x.classList.toggle('sel', on); x.setAttribute('aria-checked', on ? 'true' : 'false'); });
    box.classList.remove('miss');
    const pk = $('#pk-' + c); if (pk) pk.textContent = pickedTxt(o);
    if (o.other) { const inp = $('#oth-' + c); inp.style.display = v === o.other ? '' : 'none'; if (v === o.other) inp.focus(); }
    hdr(); return;
  }
  const g = e.target.closest('[data-go]');
  if (g) { st.idx = +g.dataset.go; render(); }
});
function missing(s) {
  return (s.qs || []).filter(c => { const o = QS[c]; if (o.optional) return false; if (!answered(c)) return true; return o.other && st.ans[c] === o.other && !st.ans[c + '_other']; });
}
function canBack() { const s = SECTIONS[st.idx]; return st.idx > st.floor && !['intro', 'thanks'].includes(s.id) && !st.ended; }
$('#back').onclick = () => { if (canBack()) { st.idx--; render(); } };
$('#next').onclick = async () => {
  const s = SECTIONS[st.idx], next = $('#next'), msg = $('#msg');
  if (s.id === 'intro') { if (!st.t0) st.t0 = Date.now(); go(1); return; }
  if (s.id === 'review') return submit();
  const miss = missing(s);
  if (miss.length) {
    miss.forEach(c => $('#q-' + c) && $('#q-' + c).classList.add('miss'));
    msg.textContent = 'Còn ' + miss.length + ' câu chưa trả lời (đã đánh dấu).';
    $('#q-' + miss[0]).scrollIntoView({ block: 'start' }); return;
  }
  if (s.id === 'p1') {
    if (st.ans.A1 === 1) return screen('A1_under18');
    if (st.ans.A2 === 1) return screen('A2_never');
  }
  if (s.id === 'p2') {
    // Cho phép tiếp tục dù chọn sai câu kiểm tra chú ý A7 để thống kê cả bài làm bừa (giá trị A7 vẫn lưu trong responses)
    if (!st.route) {
      next.disabled = true; next.setAttribute('aria-busy', 'true'); msg.style.color = 'var(--mut)'; msg.textContent = 'Đang chuẩn bị video…';
      try { st.route = await call('assignRoute', st.id, st.test); }
      catch (e) { next.disabled = false; next.removeAttribute('aria-busy'); msg.style.color = ''; msg.textContent = 'Lỗi kết nối, vui lòng bấm lại. (' + (e && e.message || e) + ')'; return; }
      next.removeAttribute('aria-busy'); msg.style.color = '';
    }
  }
  go(st.idx + 1);
};
function go(i) {
  const id = SECTIONS[i].id;
  if (id === 'v1' || id === 'v2' || id === 'p5') st.floor = i; // khóa các phần trước
  st.idx = i; render();
}
async function screen(reason) {
  st.ended = reason;
  call('logScreenout', { response_id: st.id, is_test: st.test, reason, A1: st.ans.A1 || '', A2: st.ans.A2 || '', A7: st.ans.A7 || '' }).catch(() => {});
  $('#hsec').textContent = 'Kết thúc khảo sát';
  app.innerHTML = endHtml(reason); $('#nav').style.display = 'none'; window.scrollTo(0, 0);
}
async function submit() {
  const miss = SECTIONS.flatMap(s => missing(s));
  const msg = $('#msg'), next = $('#next');
  if (miss.length) { msg.textContent = 'Còn câu chưa trả lời: ' + miss.map(c => QS[c].n).join(', '); return; }
  tickSection('review'); const r = st.route, v1 = st.vid.v1 || {}, v2 = st.vid.v2 || {};
  const d = { response_id: st.id, is_test: st.test ? 1 : 0, route: r.route, presenter: r.types[0][1], video1_claim: r.types[0][0], video2_claim: r.types[1][0],
    duration_sec: Math.round((Date.now() - st.t0) / 1000), v1_watch_sec: Math.round(v1.watched || 0), v1_completed: v1.ended ? 1 : 0,
    v2_watch_sec: Math.round(v2.watched || 0), v2_completed: v2.ended ? 1 : 0, part2_order: P2ORDER.map(x => x[0]).join(' '),
    v1_interrupts: v1.interrupts || 0, v2_interrupts: v2.interrupts || 0,
    device: /Mobi|Android|iPhone/i.test(navigator.userAgent) ? 'mobile' : 'desktop' };
  ['p1', 'p2', 'v1', 'v2', 'p5', 'p6', 'p7', 'p8', 'review'].forEach(k => d['t_' + k] = Math.round(SEC_T[k] || 0));
  CANON.forEach(c => { d[c] = st.ans[c] === undefined ? '' : st.ans[c]; if (QS[c].other) d[c + '_other'] = st.ans[c] === QS[c].other ? (st.ans[c + '_other'] || '') : ''; });
  next.disabled = true; next.setAttribute('aria-busy', 'true'); msg.style.color = 'var(--mut)'; msg.textContent = 'Đang gửi…';
  try { const r = await call('submitResponse', d); st.drawTicket = r && r.drawTicket; st.drawUsed = !!(r && r.drawUsed); next.removeAttribute('aria-busy'); msg.style.color = ''; st.done = true; try { localStorage.setItem('aip_done', String(st.cfg.round || 1)); localStorage.removeItem('aip_sid'); } catch (e) {} go(SECTIONS.length - 1); }
  catch (e) { next.disabled = false; next.removeAttribute('aria-busy'); msg.style.color = ''; msg.textContent = 'Gửi chưa được, vui lòng bấm lại. (' + (e && e.message || e) + ')'; }
}

/* ================= Video ================= */
let ytReady = null;
function loadYT() {
  if (ytReady) return ytReady;
  ytReady = new Promise((res, rej) => {
    if (window.YT && YT.Player) return res();
    let timer;
    const fail = err => { clearTimeout(timer); ytReady = null; rej(err); };
    window.onYouTubeIframeAPIReady = () => { clearTimeout(timer); res(); };
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = fail; document.head.appendChild(s);
    timer = setTimeout(() => fail(new Error('timeout')), 9000);
  });
  return ytReady;
}
function mountVideo(s) {
  const k = s.video, url = (st.route.videos[k - 1] || '').trim(), rec = st.vid[s.id] = st.vid[s.id] || { watched: 0, ended: false, ok: false, interrupts: 0, started: false };
  const box = document.createElement('div');
  box.className = 'vbox ' + ((st.route.aspect || st.cfg.aspect) === '9:16' ? 'r916' : 'r169');
  $('#vh').appendChild(box);
  const cap = document.createElement('div'); cap.className = 'vlabel'; cap.textContent = LABEL[st.route.types[k - 1][1]] || '';
  $('#vh').appendChild(cap);
  const gate = $('#gate');
  const unlock = why => {
    if (!rec.ok) { rec.ok = true; $('#vq').classList.remove('locked'); $('#next').disabled = false; }
    gate.className = 'gate ok'; gate.textContent = (why || 'Bạn đã xem xong video. Mời bạn trả lời các câu hỏi bên dưới.');
  };
  if (rec.ok) unlock('Bạn đã xem video này. Mời bạn trả lời các câu hỏi bên dưới.');
  const minSec = Number(st.route.minSec || st.cfg.minSec || 40);
  const timerGate = () => { // dùng khi không theo dõi được trạng thái phát
    if (rec.ok) return;
    let left = minSec;
    gate.textContent = 'Câu hỏi sẽ hiện ra sau ' + left + ' giây…';
    const t = setInterval(() => {
      if (!document.body.contains(gate)) return clearInterval(t);
      if (document.visibilityState !== 'visible') return;
      left--; rec.watched++;
      if (left <= 0) { clearInterval(t); rec.ended = true; unlock(); } else gate.textContent = 'Câu hỏi sẽ hiện ra sau ' + left + ' giây…';
    }, 1000);
  };
  const yt = url.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/);
  if (!url) {
    box.innerHTML = '<div class="vph">' + (DEMO || st.test ? 'Video ' + k + ' (' + (st.route.types[k - 1][0] === 'V' ? 'claim V' : 'claim U') + ', ' + (st.route.types[k - 1][1] === 'H' ? 'người thật' : 'AI') + ') — chưa có video, đang giả lập.' : 'Video chưa sẵn sàng. Vui lòng báo nhóm nghiên cứu qua email ở trang đầu.') + '</div>';
    if (DEMO || st.test) timerGate(); else gate.textContent = '';
    return;
  }
  // Lớp điều khiển riêng: chỉ phát/tạm dừng; không tua, không đổi tốc độ, không tải về
  const ctl = document.createElement('button'); ctl.type = 'button'; ctl.className = 'vctl'; ctl.setAttribute('aria-label', 'Phát video');
  ctl.innerHTML = '<span>▶</span>';
  const bar = document.createElement('div'); bar.className = 'vbar'; bar.innerHTML = '<i></i>';
  // Không có nút tạm dừng: nút chỉ hiện khi video chưa phát hoặc bị trình duyệt/điện thoại tự dừng (khóa màn hình…)
  const showRetry = msgTxt => {
    box.removeAttribute('aria-busy');
    gate.textContent = msgTxt + ' ';
    const rb = document.createElement('button');
    rb.type = 'button'; rb.className = 'btn ghost';
    rb.style.cssText = 'margin-left:6px;padding:4px 12px;font-size:14px';
    rb.textContent = 'Tải lại video';
    rb.onclick = () => { $('#vh').innerHTML = ''; mountVideo(s); };
    gate.appendChild(rb);
  };
  const setUI = (playing, frac) => { ctl.classList.toggle('playing', playing); ctl.innerHTML = '<span>▶</span>' + (rec.started && !rec.ended ? '<small>Tiếp tục xem</small>' : ''); ctl.disabled = playing; ctl.setAttribute('aria-label', rec.started ? 'Tiếp tục xem' : 'Phát video'); if (frac != null) bar.firstChild.style.width = (100 * Math.min(1, frac)) + '%'; };
  if (yt) {
    gate.textContent = rec.ok ? gate.textContent : 'Bấm ▶ để xem. Video phát liên tục đến hết (không tua, không tạm dừng); câu hỏi sẽ hiện ra khi video kết thúc.';
    const div = document.createElement('div'); box.appendChild(div); box.appendChild(ctl); box.appendChild(bar);
    loadYT().then(() => {
      let tick = null, player;
      player = new YT.Player(div, { host: 'https://www.youtube-nocookie.com', videoId: yt[1], width: '100%', height: '100%',
        playerVars: { rel: 0, playsinline: 1, modestbranding: 1, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3 },
        events: { onStateChange: ev => {
          const playing = ev.data === YT.PlayerState.PLAYING;
          if (playing) rec.started = true; else if (ev.data === YT.PlayerState.PAUSED && rec.started) rec.interrupts++;
          if (playing) { if (!tick) tick = setInterval(() => { rec.watched += .5; try { setUI(true, player.getCurrentTime() / player.getDuration()); } catch (e) {} }, 500); }
          else { clearInterval(tick); tick = null; }
          setUI(playing);
          if (ev.data === YT.PlayerState.ENDED) { rec.ended = true; setUI(false, 1); unlock(); }
        }, onPlaybackRateChange: () => { try { player.setPlaybackRate(1); } catch (e) {} },
        onError: () => showRetry('Không phát được video.') } });
      ctl.onclick = () => { try { if (player.getPlayerState() !== YT.PlayerState.PLAYING) player.playVideo(); } catch (e) {} };
    }).catch(() => showRetry('Không tải được video.'));
    return;
  }
  if (!/^(https:\/\/|\/media\/[a-f0-9]{32}\.(mp4|webm)$)/i.test(url)) { gate.textContent = 'Link video không hợp lệ.'; return; }
  const v = document.createElement('video'); v.src = url; v.controls = false; v.playsInline = true; v.preload = 'auto';
  v.disablePictureInPicture = true; v.disableRemotePlayback = true; v.setAttribute('controlsList', 'nodownload noplaybackrate nofullscreen noremoteplayback');
  v.oncontextmenu = e => e.preventDefault();
  let maxT = 0, lastT = 0;
  v.ontimeupdate = () => { const d = v.currentTime - lastT; if (d > 0 && d < 1.5 && v.playbackRate === 1) rec.watched += d; lastT = v.currentTime; if (!v.seeking) maxT = Math.max(maxT, v.currentTime); if (v.duration) setUI(!v.paused, v.currentTime / v.duration); };
  v.onseeking = () => { if (v.currentTime > maxT + 1 && !rec.ok) v.currentTime = maxT; lastT = v.currentTime; };
  v.onratechange = () => { if (v.playbackRate !== 1) v.playbackRate = 1; };
  v.onwaiting = () => box.setAttribute('aria-busy', 'true');
  v.onplaying = () => box.removeAttribute('aria-busy');
  v.onplay = () => { rec.started = true; setUI(true); }; v.onpause = () => { box.removeAttribute('aria-busy'); if (!v.ended) rec.interrupts++; setUI(false); };
  v.onended = () => { box.removeAttribute('aria-busy'); rec.ended = true; setUI(false, 1); unlock(); };
  v.onerror = () => showRetry('Video không tải được.');
  ctl.onclick = () => { if (v.paused) v.play().catch(e => { if (e && e.name !== 'AbortError') gate.textContent = 'Không phát được video, vui lòng bấm ▶ lại.'; }); };
  v.onclick = e => e.preventDefault(); // chạm vào video không dừng được
  box.appendChild(v); box.appendChild(ctl); box.appendChild(bar);
  if (!rec.ok) gate.textContent = 'Bấm ▶ để xem. Video phát liên tục đến hết (không tua, không tạm dừng); câu hỏi sẽ hiện ra khi video kết thúc.';
}

/* ================= Overview ================= */
let lastFocus = null;
function openOv() {
  lastFocus = document.activeElement;
  $('#ovlist').innerHTML = SECTIONS.filter(s => s.id !== 'thanks').map((s, i) => {
    const total = (s.qs || []).length, a = (s.qs || []).filter(answered).length;
    const cur = i === st.idx, done = st.done || (i < st.furthest && missing(s).length === 0 && (s.id !== 'intro' || st.t0));
    const reach = !st.ended && !st.done && i <= st.furthest && i >= st.floor && i !== st.idx;
    const lockd = i < st.floor;
    return `<button type="button" class="ovi${cur ? ' cur' : ''}${done && !cur ? ' done' : ''}${reach ? ' go' : ''}" ${reach ? `data-ov="${i}"` : 'disabled'}><span class="st">${done && !cur ? '✓' : i}</span><span class="tx">${s.title}<small>${total ? qRange(s) + ' · đã trả lời ' + a + '/' + total : s.id === 'review' ? 'Kiểm tra toàn bộ câu trả lời rồi gửi' : 'Giới thiệu nghiên cứu'}${lockd && total ? ' · đã khóa' : ''}${cur ? ' · đang ở đây' : ''}</small></span></button>`;
  }).join('');
  const oc = $('#ovcount'); if (oc) oc.textContent = TOTAL + ' câu';
  $('#ov').classList.add('on');
  $('#ovx').focus();
}
function closeOv(restore = true) {
  $('#ov').classList.remove('on');
  if (restore && lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
  lastFocus = null;
}
$('#ovbtn').onclick = openOv;
$('#ovx').onclick = () => closeOv(true);
$('#ov').onclick = e => { if (e.target.id === 'ov') closeOv(true); const b = e.target.closest('[data-ov]'); if (b) { closeOv(false); st.idx = +b.dataset.ov; render(); } };
document.addEventListener('keydown', e => {
  const ov = $('#ov');
  if (!ov.classList.contains('on')) return;
  if (e.key === 'Escape') { e.preventDefault(); closeOv(true); return; }
  if (e.key === 'Tab') {
    const f = [...ov.querySelectorAll('button:not([disabled])')];
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  }
});

/* ================= Boot ================= */
(function boot() {
  const params = Object.fromEntries(new URLSearchParams(location.search));
  st.test = params.test === '1' || params.test === 'true';
  // Mã phiên giữ trong trình duyệt: tải lại trang hoặc mở lại link vẫn giữ nguyên route (trừ chế độ chạy thử)
  let hadSid = false;
  try { st.id = !st.test && localStorage.getItem('aip_sid'); hadSid = !!(st.id && /^[a-z0-9]{16}$/.test(st.id)); } catch (e) {}
  if (!hadSid) st.id = rid();
  let doneRound = null; try { doneRound = localStorage.getItem('aip_done'); } catch (e) {}
  const go = c => {
    st.cfg = c;
    if (c.pilot) buildSections(true);
    if (!st.test && !DEMO && c.round != null) {
      let sidRound = null; try { sidRound = localStorage.getItem('aip_sid_round'); } catch (e) {}
      if (hadSid && sidRound !== String(c.round)) st.id = rid();
      try { localStorage.setItem('aip_sid', st.id); localStorage.setItem('aip_sid_round', String(c.round)); } catch (e) {}
    }
    if (!c.open) { app.innerHTML = '<div class="card"><h1>Khảo sát đã đóng</h1><p class="lead">Cảm ơn bạn đã quan tâm. Hiện khảo sát không còn nhận câu trả lời.</p></div>'; $('#nav').style.display = 'none'; return; }
    const done = doneRound && (String(doneRound) === String(c.round) || !c.allowPrevious);
    if (done && !st.test && !DEMO) { app.innerHTML = '<div class="card"><h1>Bạn đã hoàn thành khảo sát</h1><p class="lead">Thiết bị này đã gửi câu trả lời trước đó. Cảm ơn bạn!</p></div>'; $('#nav').style.display = 'none'; return; }
    render();
  };
  const retry = () => {
    app.innerHTML = '<div class="card"><h1>Không kết nối được máy chủ</h1><p class="lead">Vui lòng kiểm tra kết nối mạng rồi thử lại.</p><p style="text-align:center;margin-top:16px"><button class="btn" id="rtry" type="button">Thử lại</button></p></div>';
    $('#nav').style.display = 'none';
    $('#rtry').onclick = () => { $('#nav').style.display = ''; call('getPublicConfig').then(go).catch(retry); };
  };
  call('getPublicConfig').then(go).catch(retry);
})();
