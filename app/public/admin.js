let LIVE = /^https?:$/.test(location.protocol);
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let TOKEN = null, D = null;

/* ---------- demo backend ---------- */
const MOCK = (() => {
  const H = ['timestamp','response_id','mode','round','is_test','route','presenter','video1_claim','video2_claim','duration_sec','v1_watch_sec','v1_completed','v2_watch_sec','v2_completed','part2_order','device',
    'A1','A2','E2','E3','Pos7','F1','Neg8','Pos11','Neg9','F2','Pos12','Neg10','Pos17','F3','Neg15','Pos18','Neg19','A6','A7',
    'B1','B2','B3','B8','B9','B10','TECH1V','TECH1A','C1','C2','C3','TECH2V','TECH2A',
    'DG1','D6','D6_other','D3','D4','D5','TR1','TR2','TR3','EX1','EX2','EX3','ER1','HI1',
    'B4','B4b','B5','B6','B7','B11','C4','C4b','C5','C6','C7','C8','E1'];
  const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const T = { 1: ['V','U'], 2: ['U','V'], 3: ['V','U'], 4: ['U','V'] };
  const rows = Array.from({ length: 37 }, (_, i) => {
    const r = 1 + (i % 4), p = r <= 2 ? 'H' : 'A', t = T[r];
    const m = {}; H.forEach(h => m[h] = R(1, 7));
    Object.assign(m, { mode: i < 8 ? 'test' : 'pilot', round: i < 8 ? 1 : 2, timestamp: '27/11/2026 ' + (8 + (i >> 2)) + ':' + String(i * 7 % 60).padStart(2, '0'), response_id: 'demo' + i, is_test: i < 3 ? 1 : 0, route: r, presenter: p, video1_claim: t[0], video2_claim: t[1],
      duration_sec: R(380, 1100), v1_watch_sec: R(40, 50), v1_completed: 1, v2_watch_sec: R(40, 50), v2_completed: Math.random() < .95 ? 1 : 0, part2_order: '', device: Math.random() < .7 ? 'mobile' : 'desktop',
      A1: R(2, 3), A2: R(2, 5), E2: R(1, 2), E3: R(1, 2), A7: R(1, 2), B11: Math.random() < .85 ? 1 : R(2, 4), C8: Math.random() < .85 ? 1 : R(2, 4), TECH1V: 1, TECH1A: 1, TECH2V: 1, TECH2A: Math.random() < .9 ? 1 : 2,
      E1: Math.random() < .8 ? (p === 'H' ? 1 : 2) : R(3, 4), DG1: '', D6: R(1, 7), D6_other: '' });
    ['B1','B2','B3','C1','C2','C3'].forEach(c => { const cl = c[0] === 'B' ? t[0] : t[1]; m[c] = Math.max(1, Math.min(7, R(3, 6) + (cl === 'V' ? 1 : 0) - (p === 'A' && cl === 'U' ? 1 : 0))); });
    return H.map(h => String(m[h]));
  });
  let cfg = { videos: { VH: '', UH: '', VA: '', UA: '' }, minSec: 40, open: true, target: 40, aspect: '16:9' };
  return {
    adminNewRound: () => true, adminLogin: (u, pw) => { if (pw !== 'demo') throw new Error('Sai mật khẩu. (Bản xem thử: mật khẩu là demo)'); return 'tok'; },
    adminGetData: () => ({ responses: { headers: H, rows }, screenouts: { headers: ['timestamp','response_id','mode','round','is_test','reason','A1','A2','A7'], rows: [['','x1','pilot','2','0','A1_under18','1','',''],['','x2','pilot','2','0','A2_never','2','1',''],['','x3','pilot','2','0','A7_fail','3','3','4'],['','x4','pilot','2','0','A7_fail','2','4','3']] },
      assignments: { headers: ['timestamp','response_id','mode','round','is_test','route'], rows: rows.map(r => ['', r[1], r[2], r[3], r[4], r[5]]).concat([['','y1','pilot','2','0','1'],['','y2','pilot','2','0','3'],['','y3','pilot','2','0','4']]) },
      drawCount: 21, phase: { mode: 'pilot', round: 2, startedAt: '2026-12-01T03:00:00Z', note: 'Pilot', allowPrevious: false }, rounds: [{ mode: 'test', round: 1, startedAt: '2026-11-30T03:00:00Z', endedAt: '2026-12-01T03:00:00Z', note: 'Test nội bộ' }, { mode: 'pilot', round: 2, startedAt: '2026-12-01T03:00:00Z', note: 'Pilot' }], config: Object.assign({ files: { VH: { url: '#', size: 12582912 }, UH: null, VA: null, UA: null } }, cfg), webUrl: 'https://khaosat.ten-mien.vn/', adminUrl: 'https://khaosat.ten-mien.vn/quan-tri' }),
    adminGetDraw: () => Array.from({ length: 21 }, (_, i) => 'nguoithamgia' + (i + 1) + '@gmail.com'),
    adminSaveConfig: (t, c) => (cfg = Object.assign(cfg, c)), adminChangePassword: () => true, adminLogout: () => true, adminClearDraw: () => true, adminClearVideo: () => true
  };
})();
const API = {
  adminLogin: ['POST', '/api/admin/login', (u, pw) => ({ username: u, password: pw })],
  adminNewRound: ['POST', '/api/admin/round', (t, b) => b],
  adminGetData: ['GET', '/api/admin/data'], adminGetDraw: ['GET', '/api/admin/draw'],
  adminClearDraw: ['POST', '/api/admin/draw/clear', () => ({})],
  adminSaveConfig: ['POST', '/api/admin/config', (t, c) => c],
  adminChangePassword: ['POST', '/api/admin/password', (t, o, n) => ({ oldPassword: o, newPassword: n })],
  adminLogout: ['POST', '/api/admin/logout', () => ({})],
  adminClearVideo: ['POST', null, (t, k) => ({})]
};
async function call(fn, ...a) {
  if (!LIVE) { await new Promise(r => setTimeout(r, 250)); return MOCK[fn](...a); }
  let [method, url, body] = API[fn];
  if (fn === 'adminClearVideo') url = '/api/admin/video/' + a[1] + '/clear';
  const res = await fetch(url, { method, credentials: 'same-origin', headers: method === 'POST' ? { 'Content-Type': 'application/json', 'X-Requested-With': 'survey' } : {},
    body: method === 'POST' ? JSON.stringify(body(...a)) : undefined });
  let data = null; try { data = await res.json(); } catch (e) {}
  if (res.status === 401 && fn !== 'adminLogin') { if (TOKEN) logout(true); throw new Error('Phiên đăng nhập đã hết hạn.'); }
  if (!res.ok) throw new Error((data && data.error) || ('Lỗi ' + res.status));
  return fn === 'adminLogin' ? 'cookie' : data;
}
if (!LIVE) { const d = '<div class="demo">Bản xem thử với dữ liệu giả — mật khẩu: <b>demo</b>. Bản thật chạy trên máy chủ của nhóm.</div>'; $('#ldemo').innerHTML = d; $('#ddemo').innerHTML = d; }

/* ---------- login ---------- */
let idle = Date.now(); ['click','keydown','mousemove','touchstart'].forEach(ev => document.addEventListener(ev, () => idle = Date.now(), { passive: true }));
setInterval(() => { if (TOKEN && Date.now() - idle > 30 * 60000) logout(true); }, 60000);
function login() {
  const pw = $('#pw').value, u = $('#user').value; $('#lmsg').textContent = ''; $('#lbtn').disabled = true;
  call('adminLogin', u, pw).then(t => { TOKEN = t; $('#login').style.display = 'none'; $('#dash').style.display = ''; load(); })
    .catch(e => $('#lmsg').textContent = (e && e.message || e)).finally(() => $('#lbtn').disabled = false);
}
$('#lbtn').onclick = login; $('#user').onkeydown = e => { if (e.key === 'Enter') $('#pw').focus(); }; $('#pw').onkeydown = e => { if (e.key === 'Enter') login(); };
function logout(expired) {
  if (TOKEN && !expired) call('adminLogout', TOKEN).catch(() => {});
  TOKEN = null;
  $('#dash').style.display = 'none'; $('#login').style.display = ''; $('#pw').value = '';
  if (expired) $('#lmsg').textContent = 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.';
}
$('#logout').onclick = () => logout(false);
$('#reload').onclick = () => load();
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => {
  document.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('on', x === b));
  ['ov', 'data', 'round', 'cfg', 'draw'].forEach(t => $('#t-' + t).style.display = t === b.dataset.t ? '' : 'none');
});

/* ---------- data ---------- */
function load() {
  $('#upd').textContent = 'Đang tải…';
  call('adminGetData', TOKEN).then(d => { D = d; renderAll(); $('#upd').textContent = 'Cập nhật lúc ' + new Date().toLocaleTimeString('vi-VN'); }).catch(e => $('#upd').textContent = 'Lỗi: ' + (e && e.message || e));
}
const objs = t => t.rows.map(r => Object.fromEntries(t.headers.map((h, i) => [h, r[i]])));
const pct = (a, b) => b ? Math.round(100 * a / b) + '%' : '—';
const med = a => { if (!a.length) return 0; a = a.slice().sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
const sd = a => { if (a.length < 2) return NaN; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
const RLAB = { 1: 'V-H → U-H', 2: 'U-H → V-H', 3: 'V-A → U-A', 4: 'U-A → V-A' };

/* ---------- đợt khảo sát & bộ lọc ---------- */
const MODE_LBL = { test: 'Chạy thử', pilot: 'Pilot', main: 'Chính thức' };
const roundName = r => 'Đợt ' + r.round + ' · ' + (MODE_LBL[r.mode] || r.mode) + (r.note ? ' — ' + r.note : '');
function fillRoundSel() {
  const sel = $('#roundSel'), cur = sel.value || 'cur';
  sel.innerHTML = '<option value="cur">Đợt hiện tại</option><option value="all">Tất cả các đợt</option>' + (D.rounds || []).map(r => `<option value="${+r.round}">${esc(roundName(r))}</option>`).join('');
  sel.value = [...sel.options].some(o => o.value === cur) ? cur : 'cur';
}
function inRound(o) { const v = $('#roundSel').value || 'cur'; if (v === 'all') return true; const r = v === 'cur' ? D.phase.round : +v; return +o.round === +r; }
function fltLabel() { const s = $('#roundSel'); return s.options[s.selectedIndex] ? s.options[s.selectedIndex].text : ''; }
function keepRow(o) { return inRound(o) && ($('#inclTest').checked || String(o.is_test) !== '1'); }
function renderPhase() {
  const p = D.phase; $('#phaseBadge').textContent = roundName(p); $('#phaseBadge').className = 'badge ' + p.mode;
  $('#curPhase').innerHTML = `<b>${esc(roundName(p))}</b><br><span class="mut">Bắt đầu: ${esc(new Date(p.startedAt).toLocaleString('vi-VN'))} · ${p.allowPrevious ? 'cho phép' : 'không cho phép'} thiết bị đã làm đợt trước làm lại</span>`;
  const cnt = (t, r) => objs(t).filter(o => +o.round === +r && String(o.is_test) !== '1').length;
  $('#rounds').innerHTML = '<tr><th>Đợt</th><th>Chế độ</th><th>Ghi chú</th><th>Bắt đầu</th><th>Kết thúc</th><th class="n">Chia route</th><th class="n">Hoàn thành</th><th class="n">Bị loại</th></tr>' +
    (D.rounds || []).slice().reverse().map(r => `<tr><td>${+r.round}</td><td>${esc(MODE_LBL[r.mode] || r.mode)}</td><td>${esc(r.note || '')}</td><td>${esc(new Date(r.startedAt).toLocaleString('vi-VN'))}</td><td>${r.endedAt ? esc(new Date(r.endedAt).toLocaleString('vi-VN')) : '<b>đang chạy</b>'}</td><td class="n">${cnt(D.assignments, r.round)}</td><td class="n">${cnt(D.responses, r.round)}</td><td class="n">${cnt(D.screenouts, r.round)}</td></tr>`).join('');
}
$('#roundSel').onchange = () => D && renderAll();
$('#newRound').onclick = () => {
  const m = $('#rmsg'); m.className = 'msg';
  if ($('#newConfirm').value.trim() !== 'RESET') { m.className = 'msg bad'; m.textContent = 'Gõ RESET để xác nhận.'; return; }
  call('adminNewRound', TOKEN, { mode: $('#newMode').value, note: $('#newNote').value, allowPrevious: $('#newAllow').checked, confirm: 'RESET' })
    .then(() => { m.className = 'msg ok'; m.textContent = 'Đã bắt đầu đợt mới. Dữ liệu đợt cũ vẫn được giữ.'; $('#newConfirm').value = ''; $('#roundSel').value = 'cur'; load(); })
    .catch(e => { m.className = 'msg bad'; m.textContent = (e && e.message || e); });
};

function renderAll() {
  fillRoundSel(); renderPhase(); $('#fltLbl').textContent = fltLabel() + ($('#inclTest').checked ? ', gồm link thử' : '');
  const keep = keepRow;
  const R = objs(D.responses).filter(keep), S = objs(D.screenouts).filter(keep), A = objs(D.assignments).filter(keep);
  const durs = R.map(o => +o.duration_sec).filter(x => x > 0);
  const speed = durs.filter(x => x < 300).length;
  const kp = [
    [R.length, 'phản hồi hoàn chỉnh', D.config.target ? 'mục tiêu ' + D.config.target * 4 : ''],
    [A.length, 'người đã được chia route', 'hoàn thành ' + pct(R.length, A.length)],
    [S.length, 'bị loại trước video', ''],
    [(med(durs) / 60).toFixed(1) + ' ph', 'thời gian làm (trung vị)', speed + ' phản hồi dưới 5 phút'],
    [R.filter(o => o.device === 'mobile').length, 'làm trên điện thoại', pct(R.filter(o => o.device === 'mobile').length, R.length)],
    [D.drawCount, 'email bốc thăm', '']];
  $('#kpis').innerHTML = kp.map(k => `<div class="kpi"><b>${esc(k[0])}</b><span>${esc(k[1])}</span><small>${esc(k[2])}</small></div>`).join('');
  const tgt = +D.config.target || 0;
  $('#routes').innerHTML = '<tr><th>Route</th><th>Thứ tự video</th><th class="n">Đã chia</th><th class="n">Hoàn thành</th><th>' + (tgt ? 'Tiến độ / ' + tgt : 'Tỉ lệ') + '</th></tr>' + [1, 2, 3, 4].map(r => {
    const a = A.filter(o => +o.route === r).length, c = R.filter(o => +o.route === r).length, w = tgt ? Math.min(100, 100 * c / tgt) : (a ? 100 * c / a : 0);
    return `<tr><td class="cell">${r}</td><td>${RLAB[r]}</td><td class="n">${a}</td><td class="n">${c}</td><td><div class="pb"><i style="width:${w}%"></i></div></td></tr>`; }).join('');
  const why = { A1_under18: 'Dưới 18 tuổi (A1)', A2_never: 'Chưa xem video review (A2)', A7_fail: 'Không đạt câu kiểm tra (A7)' };
  $('#scr').innerHTML = '<tr><th>Lý do</th><th class="n">Số người</th></tr>' + Object.keys(why).map(k => `<tr><td>${why[k]}</td><td class="n">${S.filter(o => o.reason === k).length}</td></tr>`).join('');
  const qc = [
    ['Chọn sai câu chú ý — làm bừa (A7 ≠ 2)', R.filter(o => o.A7 !== '' && +o.A7 !== 2).length],
    ['Nhớ đúng chi tiết — video 1 (B11)', R.filter(o => +o.B11 === (o.video1_claim === 'V' ? 2 : 1)).length],
    ['Nhớ đúng chi tiết — video 2 (C8)', R.filter(o => +o.C8 === (o.video2_claim === 'V' ? 2 : 1)).length],
    ['Bài nộp trùng y hệt bài trước (cùng dấu vân câu trả lời)', (() => { const seen = new Set(); let n = 0; R.forEach(o => { if (!o.answers_hash) return; if (seen.has(o.answers_hash)) n++; else seen.add(o.answers_hash); }); return n; })()],
    ['Nhận diện đúng nhãn (E1 khớp người dẫn)', R.filter(o => (o.presenter === 'H' && +o.E1 === 1) || (o.presenter === 'A' && +o.E1 === 2)).length],
    ['Xem hết cả 2 video', R.filter(o => +o.v1_completed === 1 && +o.v2_completed === 1).length],
    ['Video không bị gián đoạn cả 2 lần (TECH V = Không)', R.filter(o => +o.TECH1V === 1 && +o.TECH2V === 1).length],
    ['Nghe rõ cả 2 lần (TECH A = Rõ)', R.filter(o => +o.TECH1A === 1 && +o.TECH2A === 1).length],
    ['Không nghe được ở ít nhất 1 video (TECH A = 3) — loại trong phân tích độ nhạy', R.filter(o => +o.TECH1A === 3 || +o.TECH2A === 3).length]];
  // Pilot 2 — tiêu chí duyệt video: EVI(V) − EVI(U) ≥ 0,5; cận dưới CI95 > 0; cùng chiều ở hai nhóm người dẫn (chỉ người đạt A7, đủ EVI hai video)
  const evd = g => R.filter(o => +o.A7 === 2 && (!g || o.presenter === g)).map(o => { const w = codeWide(o); return (w.EVI_V === '' || w.EVI_U === '') ? null : w.EVI_V - w.EVI_U; }).filter(x => x !== null);
  const tcrit = df => 1.96 + 2.4 / Math.max(df, 1); // xấp xỉ t(0,975; df), sai số < 0,03 khi df ≥ 10
  const evRow = (lab, g) => { const a = evd(g); if (a.length < 2) return [lab, '—', 'n=' + a.length]; const m = mean(a), se = sd(a) / Math.sqrt(a.length), lo = m - tcrit(a.length - 1) * se;
    return [lab, m.toFixed(2), 'CI95 ≈ [' + lo.toFixed(2) + '; ' + (m + tcrit(a.length - 1) * se).toFixed(2) + '], n=' + a.length]; };
  const ev = [evRow('EVI V − U, chung', ''), evRow('EVI V − U, người thật (H)', 'H'), evRow('EVI V − U, AI (A)', 'A')];
  qc.push(...ev.map(r => [r[0] + ' · ' + r[2], r[1]]));
  $('#qc').innerHTML = '<tr><th>Chỉ báo</th><th class="n">Số</th><th class="n">%</th></tr>' + qc.map(q => `<tr><td>${esc(q[0])}</td><td class="n">${esc(q[1])}</td><td class="n">${/^EVI/.test(q[0]) ? '' : pct(q[1], R.length)}</td></tr>`).join('');
  const cell = {};
  R.forEach(o => [['B', o.video1_claim], ['C', o.video2_claim]].forEach(([p, cl]) => {
    const v = [1, 2, 3].map(i => +o[p + i]).filter(x => x > 0); if (v.length < 3) return;
    (cell[cl + o.presenter] = cell[cl + o.presenter] || []).push(mean(v)); }));
  const f = k => { const a = cell[k] || []; return a.length ? `${mean(a).toFixed(2)} <span class="mut">(SD ${isNaN(sd(a)) ? '—' : sd(a).toFixed(2)}, n=${a.length})</span>` : '—'; };
  $('#cells').innerHTML = '<tr><th></th><th>Người thật (H)</th><th>Bản sao AI (A)</th></tr>' +
    `<tr><td class="cell">Claim V</td><td>${f('VH')}</td><td>${f('VA')}</td></tr><tr><td class="cell">Claim U</td><td>${f('UH')}</td><td>${f('UA')}</td></tr>`;
  renderTable();
  // cfg
  const c = D.config; ['VH', 'UH', 'VA', 'UA'].forEach(k => $('#v' + k).value = c.videos[k] || '');
  $('#minSec').value = c.minSec; $('#target').value = c.target || 0; $('#open').checked = c.open !== false; $('#aspect').value = c.aspect || '16:9';
  $('#lk1').textContent = D.webUrl; $('#lk2').textContent = D.webUrl + '?test=1'; $('#lk3').textContent = D.adminUrl;
  $('#dn').textContent = D.drawCount; renderFiles();
}
$('#inclTest').onchange = () => D && renderAll();
function renderTable() {
  const q = $('#q').value.trim().toLowerCase(), h = D.responses.headers;
  const hi = Object.fromEntries(h.map((x, i) => [x, i]));
  const rows = D.responses.rows.filter(r => keepRow({ round: r[hi.round], is_test: r[hi.is_test] })).filter(r => !q || r.join(' ').toLowerCase().includes(q)).slice().reverse();
  $('#dcount').textContent = rows.length + ' / ' + D.responses.rows.length + ' dòng (mới nhất ở trên)' + (rows.length > 300 ? ' — hiển thị 300 dòng đầu, tải CSV để xem đủ' : '');
  $('#tbl').innerHTML = '<tr>' + h.map(x => `<th>${esc(x)}</th>`).join('') + '</tr>' + rows.slice(0, 300).map(r => '<tr>' + r.map(v => `<td>${esc(v)}</td>`).join('') + '</tr>').join('');
}
$('#q').oninput = () => D && renderTable();
function dl(name, headers, rows) {
  // Chặn chèn công thức vào Excel, nhưng giữ nguyên số âm (D_MC = -0.6667) để SPSS/R đọc được
  const q = v => { if (typeof v === 'number') return String(v); v = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v)) v = "'" + v; return /[",\n;']/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const csv = '﻿' + [headers].concat(rows).map(r => r.map(q).join(',')).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
}
const stamp = () => new Date().toISOString().slice(0, 10);
/* resume session (cookie HttpOnly) */
if (LIVE) call('adminGetData').then(d => { TOKEN = 'cookie'; D = d; $('#login').style.display = 'none'; $('#dash').style.display = ''; renderAll(); }).catch(() => {});
const fname = base => { const v = $('#roundSel').value; return base + '_' + (v === 'all' ? 'tat_ca_dot' : 'dot' + (v === 'cur' ? D.phase.round : v)) + '_' + stamp() + '.csv'; };
const filtered = t => { const hi = Object.fromEntries(t.headers.map((x, i) => [x, i])); return t.rows.filter(r => keepRow({ round: r[hi.round], is_test: r[hi.is_test] })); };
$('#csv').onclick = () => dl(fname('phan_hoi_goc'), D.responses.headers, filtered(D.responses));
$('#csv2').onclick = () => dl(fname('bi_loai'), D.screenouts.headers, filtered(D.screenouts));
$('#csv3').onclick = () => dl(fname('phan_route'), D.assignments.headers, filtered(D.assignments));
$('#csvNum').onclick = () => { const R = objs(D.responses).filter(keepRow).map(codeWide); dl(fname('du_lieu_ma_hoa'), WIDE_COLS, R.map(o => WIDE_COLS.map(c => o[c]))); };
$('#csvLong').onclick = () => { const L = objs(D.responses).filter(keepRow).flatMap(codeLong); dl(fname('du_lieu_dang_dai'), LONG_COLS, L.map(o => LONG_COLS.map(c => o[c]))); };

/* ---------- mã hóa số (khớp Phụ lục mã hóa dữ liệu) ---------- */
const num = v => (v === '' || v == null || isNaN(+v)) ? '' : +v;
const avg = arr => { const x = arr.map(num); return x.some(v => v === '') ? '' : +(x.reduce((s, v) => s + v, 0) / x.length).toFixed(4); };
const ITEMS_P2 = ['Pos7','Pos11','Pos12','Pos17','Pos18','Neg8','Neg9','Neg10','Neg15','Neg19','F1','F2','F3'];
const PER_VIDEO = [['MC1','1'],['MC2','2'],['MC3','3'],['EVI','4'],['ESUF','4b'],['VER','5'],['REL','6'],['NAT','7']];
const CORRECT_RECALL = { V: 2, U: 1 };
function perVideo(o, claim) { // lấy các câu của video có loại claim = V hoặc U
  const pre = o.video1_claim === claim ? 'B' : 'C', idx = pre === 'B' ? 1 : 2, out = {};
  PER_VIDEO.forEach(([k, n]) => out[k] = num(o[pre + n]));
  out.REC = num(o[pre === 'B' ? 'B11' : 'C8']);
  out.REC_ok = out.REC === '' ? '' : (out.REC === CORRECT_RECALL[claim] ? 1 : 0);
  out.TECHV = num(o['TECH' + idx + 'V']); out.TECHA = num(o['TECH' + idx + 'A']);
  out.WATCH = num(o['v' + idx + '_watch_sec']); out.DONE = num(o['v' + idx + '_completed']); out.INTR = num(o['v' + idx + '_interrupts']);
  out.POS = idx; out.MC = avg([out.MC1, out.MC2, out.MC3]);
  return out;
}
const WIDE_COLS = ['response_id','mode','round','is_test','route','presenter','order_U_first','device','duration_sec','t_p1','t_p2','t_v1','t_v2','t_p5','t_p6','t_p7','t_p8','t_review',
  'A1','A2','E2','E3'].concat(ITEMS_P2, ['A6','A7','A7_ok','NOHEAR_any'],
  ...['V','U'].map(c => ['MC1','MC2','MC3','MC','EVI','ESUF','VER','REL','NAT','REC','REC_ok','TECHV','TECHA','WATCH','DONE','INTR','POS'].map(k => k + '_' + c)),
  ['D_MC','M_MC','PI1','PI2','PI3','PI','PI_after_U','POS_AI','NEG_AI','TR1','TR2','TR3','TR','EX1','EX2','EX3','EX','D3','D4','D5','ACC','D6','D6_other','ER1','HI1','E1','E1_ok','DG1','DG1_code']);
function codeWide(o) {
  const r = { response_id: o.response_id, mode: { test: 1, pilot: 2, main: 3 }[o.mode] || '', round: num(o.round), is_test: num(o.is_test), route: num(o.route),
    presenter: o.presenter === 'H' ? 1 : o.presenter === 'A' ? 0 : '', order_U_first: o.video1_claim === 'U' ? 1 : 0, device: o.device === 'mobile' ? 1 : 0 };
  ['duration_sec','t_p1','t_p2','t_v1','t_v2','t_p5','t_p6','t_p7','t_p8','t_review','A1','A2','E2','E3','A6','A7','TR1','TR2','TR3','EX1','EX2','EX3','D3','D4','D5','D6','ER1','HI1','E1'].concat(ITEMS_P2).forEach(c => r[c] = num(o[c]));
  ['V','U'].forEach(c => { const p = perVideo(o, c); Object.keys(p).forEach(k => r[k + '_' + c] = p[k]); });
  // Tính từ tổng điểm gốc (không từ trung bình đã làm tròn) để D_MC không lệch 0,0001
  const sV = r.MC1_V + r.MC2_V + r.MC3_V, sU = r.MC1_U + r.MC2_U + r.MC3_U;
  r.D_MC = (r.MC_U === '' || r.MC_V === '') ? '' : +((sU - sV) / 3).toFixed(4);
  r.M_MC = (r.MC_U === '' || r.MC_V === '') ? '' : +((sU + sV) / 6).toFixed(4);
  r.A7_ok = r.A7 === '' ? '' : (r.A7 === 2 ? 1 : 0);
  r.NOHEAR_any = (r.TECHA_V === '' || r.TECHA_U === '') ? '' : (r.TECHA_V === 3 || r.TECHA_U === 3 ? 1 : 0);
  r.PI1 = num(o.B8); r.PI2 = num(o.B9); r.PI3 = num(o.B10); r.PI = avg([o.B8, o.B9, o.B10]); r.PI_after_U = r.order_U_first;
  r.POS_AI = avg(['Pos7','Pos11','Pos12','Pos17','Pos18'].map(c => o[c])); r.NEG_AI = avg(['Neg8','Neg9','Neg10','Neg15','Neg19'].map(c => o[c]));
  r.TR = avg([o.TR1, o.TR2, o.TR3]); r.EX = avg([o.EX1, o.EX2, o.EX3]); r.ACC = avg([o.D3, o.D4, o.D5]);
  r.E1_ok = r.E1 === '' ? '' : ((o.presenter === 'H' && r.E1 === 1) || (o.presenter === 'A' && r.E1 === 2) ? 1 : 0);
  r.D6_other = o.D6_other || ''; r.DG1 = o.DG1 || ''; r.DG1_code = '';
  return r;
}
const LONG_COLS = ['response_id','mode','round','is_test','route','presenter','claim_U','position','order_U_first','A7_ok','MC1','MC2','MC3','MC','EVI','ESUF','VER','REL','NAT','REC_ok','TECHV','TECHA','WATCH','DONE','INTR','POS_AI','NEG_AI','A6','PI','E1_ok','device'];
function codeLong(o) {
  const w = codeWide(o);
  return ['V','U'].map(c => { const p = perVideo(o, c);
    return { response_id: w.response_id, mode: w.mode, round: w.round, is_test: w.is_test, route: w.route, presenter: w.presenter, claim_U: c === 'U' ? 1 : 0, position: p.POS, order_U_first: w.order_U_first, A7_ok: w.A7_ok,
      MC1: p.MC1, MC2: p.MC2, MC3: p.MC3, MC: p.MC, EVI: p.EVI, ESUF: p.ESUF, VER: p.VER, REL: p.REL, NAT: p.NAT, REC_ok: p.REC_ok, TECHV: p.TECHV, TECHA: p.TECHA,
      WATCH: p.WATCH, DONE: p.DONE, INTR: p.INTR, POS_AI: w.POS_AI, NEG_AI: w.NEG_AI, A6: w.A6, PI: w.PI, E1_ok: w.E1_ok, device: w.device }; });
}

/* ---------- video files ---------- */
const mb = n => (n / 1048576).toFixed(1) + ' MB';
function renderFiles() {
  ['VH', 'UH', 'VA', 'UA'].forEach(k => {
    const f = D.config.files && D.config.files[k], el = $('#s' + k);
    el.textContent = '';
    if (f) {
      el.append('Đã tải lên (' + mb(f.size) + ') · ');
      const a = document.createElement('a'); a.href = f.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Xem'; el.append(a, ' · ');
      const b = document.createElement('a'); b.href = '#'; b.textContent = 'Gỡ file'; b.onclick = e => { e.preventDefault(); call('adminClearVideo', TOKEN, k).then(load).catch(err => { el.textContent = 'Lỗi: ' + (err && err.message || err); }); }; el.append(b);
    } else el.textContent = 'Chưa có file tải lên.';
  });
}
document.querySelectorAll('[data-up]').forEach(btn => btn.onclick = () => {
  const k = btn.dataset.up, f = $('#f' + k).files[0], el = $('#s' + k);
  if (!f) { el.textContent = 'Chọn file video trước.'; return; }
  if (!/^video\/(mp4|webm)$/.test(f.type)) { el.textContent = 'Chỉ nhận .mp4 hoặc .webm.'; return; }
  if (!LIVE) { el.textContent = 'Bản xem thử không tải lên được.'; return; }
  const x = new XMLHttpRequest(); x.open('POST', '/api/admin/video/' + k);
  x.setRequestHeader('X-Requested-With', 'survey'); x.setRequestHeader('Content-Type', f.type);
  x.upload.onprogress = e => { if (e.lengthComputable) el.textContent = 'Đang tải lên… ' + Math.round(100 * e.loaded / e.total) + '%'; };
  x.onload = () => { let r = {}; try { r = JSON.parse(x.responseText); } catch (e) {} if (x.status === 200) { el.textContent = 'Xong.'; load(); } else if (x.status === 401) { if (TOKEN) logout(true); el.textContent = 'Phiên đăng nhập đã hết hạn.'; } else el.textContent = 'Lỗi: ' + (r.error || x.status); };
  x.onerror = () => el.textContent = 'Lỗi mạng khi tải lên.';
  btn.disabled = true; x.onloadend = () => btn.disabled = false; x.send(f);
});

/* ---------- settings ---------- */
$('#save').onclick = () => {
  const c = { videos: {}, minSec: +$('#minSec').value, target: +$('#target').value, open: $('#open').checked, aspect: $('#aspect').value };
  ['VH', 'UH', 'VA', 'UA'].forEach(k => c.videos[k] = $('#v' + k).value.trim());
  const m = $('#smsg'); m.className = 'msg'; m.textContent = 'Đang lưu…';
  call('adminSaveConfig', TOKEN, c).then(() => { Object.assign(D.config, c); m.className = 'msg ok'; m.textContent = '✓ Đã lưu. Người làm khảo sát mới sẽ thấy ngay.'; })
    .catch(e => { m.className = 'msg bad'; m.textContent = (e && e.message || e); });
};
$('#cpw').onclick = () => {
  const m = $('#pmsg'); m.className = 'msg';
  call('adminChangePassword', TOKEN, $('#op').value, $('#np').value).then(() => { m.className = 'msg ok'; m.textContent = '✓ Đã đổi mật khẩu.'; $('#op').value = $('#np').value = ''; })
    .catch(e => { m.className = 'msg bad'; m.textContent = (e && e.message || e); });
};

/* ---------- lucky draw ---------- */
const drawErr = e => { $('#winner').textContent = 'Lỗi: ' + (e && e.message || e); };
$('#pick').onclick = () => call('adminGetDraw', TOKEN).then(list => {
  if (!list.length) { $('#winner').textContent = 'Chưa có email nào.'; return; }
  const r = new Uint32Array(1); crypto.getRandomValues(r);
  $('#winner').textContent = 'Người trúng: ' + list[r[0] % list.length];
}).catch(drawErr);
let clrArm = 0;
$('#dclr').onclick = () => {
  if (Date.now() - clrArm > 5000) { clrArm = Date.now(); $('#winner').textContent = 'Bấm thêm một lần nữa trong 5 giây để xóa vĩnh viễn.'; return; }
  clrArm = 0; call('adminClearDraw', TOKEN).then(() => { $('#winner').textContent = 'Đã xóa danh sách bốc thăm.'; $('#dn').textContent = '0'; }).catch(drawErr);
};
$('#dcsv').onclick = () => call('adminGetDraw', TOKEN).then(list => dl('boc_tham_' + stamp() + '.csv', ['email'], list.map(e => [e]))).catch(drawErr);

/* ---------- resume session ---------- */
