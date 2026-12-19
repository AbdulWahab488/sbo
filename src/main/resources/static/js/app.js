const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
let ST = { name: 'SBO Demo Store', address: '', currency: 'Rs', tax: 0, min: 10 };
const money = n => ST.currency + ' ' + Math.round(n).toLocaleString('en-PK');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const LOGO = '<svg width="46" height="46" viewBox="0 0 44 44" aria-label="SBO logo"><rect width="44" height="44" rx="10" fill="#0F4C4A"/><path d="M22 9l11 6v12l-11 6-11-6V15z" fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/><path d="M11 15l11 6 11-6M22 21v12" stroke="#C8872E" stroke-width="2.2" fill="none" stroke-linejoin="round"/></svg>';
const MAIN = ['dashboard', 'products', 'stock', 'pos', 'sales', 'purchases', 'reports'];
const NAV = [['dashboard', 'Dashboard', 'speedometer2'], ['products', 'Products', 'box-seam'], ['categories', 'Categories', 'tags'], ['suppliers', 'Suppliers', 'truck'], ['stock', 'Stock movements', 'arrow-left-right'], ['stocktake', 'Stock take', 'clipboard-check'], ['pos', 'Point of sale', 'cart3'], ['sales', 'Sales', 'receipt'], ['customers', 'Customers', 'people'], ['returns', 'Returns', 'arrow-return-left'], ['purchases', 'Purchases', 'cart-check'], ['alerts', 'Low stock alerts', 'exclamation-triangle'], ['reports', 'Reports', 'bar-chart-line'], ['settings', 'Settings', 'gear']];
let charts = [];

/* ---------- helpers ---------- */
const toast = (msg, type = 'success') => {
  const e = document.createElement('div'); e.className = `toast align-items-center text-bg-${type} border-0`;
  e.innerHTML = `<div class="d-flex"><div class="toast-body">${esc(msg)}</div><button class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button></div>`;
  $('#tc').append(e); new bootstrap.Toast(e, { delay: 3200 }).show(); e.addEventListener('hidden.bs.toast', () => e.remove());
};
const dialog = (title, body, ok, label = 'Save', danger) => {
  $('#mt').textContent = title; $('#mb').innerHTML = body;
  const b = $('#mok'); b.textContent = label; b.className = 'btn ' + (danger ? 'btn-danger' : 'btn-primary');
  b.onclick = async () => { try { if (await ok() !== false) bootstrap.Modal.getOrCreateInstance('#m').hide() } catch (e) { toast(e.message, 'danger') } };
  bootstrap.Modal.getOrCreateInstance('#m').show();
};
const page = (t, sub, act = '') => `<div class="d-flex flex-wrap justify-content-between align-items-end gap-2 mb-4"><div><h1 class="h3 fw-bold mb-1">${t}</h1><div class="text-secondary">${sub}</div></div><div class="d-flex gap-2">${act}</div></div>`;
const table = (cols, rows, empty) => `<div class="table-responsive"><table class="table align-middle mb-0"><thead><tr>${cols.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.join('') || `<tr><td colspan="${cols.length}" class="text-center text-secondary py-5">${empty}</td></tr>`}</tbody></table></div>`;
const expiry = p => { if (!p.expiry) return '<span class="text-secondary">-</span>'; const n = Math.ceil((new Date(p.expiry) - Date.now()) / 864e5); return n < 0 ? '<span class="b b-out">Expired</span>' : n <= 30 ? `<span class="b b-low">${p.expiry}</span>` : p.expiry };
const words = n => { const o = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'], t = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'], h = x => x < 20 ? o[x] : t[Math.floor(x / 10)] + (x % 10 ? '-' + o[x % 10] : ''), th = x => x < 100 ? h(x) : o[Math.floor(x / 100)] + ' hundred' + (x % 100 ? ' ' + h(x % 100) : ''); if (!n) return 'zero'; const s = []; for (const [v, w] of [[1e7, 'crore'], [1e5, 'lakh'], [1e3, 'thousand']]) { const q = Math.floor(n / v); if (q) { s.push(th(q) + ' ' + w); n %= v } } if (n) s.push(th(n)); return s.join(' ') };
const parseCsv = t => { const rows = []; let r = [], c = '', q = false; for (let i = 0; i < t.length; i++) { const ch = t[i]; if (q) { if (ch == '"') { if (t[i + 1] == '"') { c += '"'; i++ } else q = false } else c += ch } else if (ch == '"') q = true; else if (ch == ',') { r.push(c); c = '' } else if (ch == '\n' || ch == '\r') { if (ch == '\r' && t[i + 1] == '\n') i++; r.push(c); c = ''; if (r.some(x => x.trim())) rows.push(r); r = [] } else c += ch } r.push(c); if (r.some(x => x.trim())) rows.push(r); return rows };
async function importProducts(file) {
  const rows = parseCsv(await file.text()), h = (rows.shift() || []).map(x => x.trim().toLowerCase()), miss = ['sku', 'name', 'category', 'supplier', 'cost', 'price', 'stock', 'min'].filter(x => !h.includes(x));
  if (miss.length) throw new Error('Missing columns: ' + miss.join(', '));
  let [p, c, s] = await Promise.all(['products', 'categories', 'suppliers'].map(t => API.list(t))), n = 0; const errs = [];
  const find = async (t, a, name) => { let x = a.find(y => y.name.toLowerCase() == name.toLowerCase()); if (!x) { await API.save(t, { name, phone: '', email: '' }); a = await API.list(t); x = a[a.length - 1] } return [x, a] };
  for (const [i, r] of rows.entries()) {
    const o = Object.fromEntries(h.map((k, j) => [k, (r[j] || '').trim()])), line = i + 2, bad = ['cost', 'price', 'stock', 'min'].filter(k => o[k] === '' || isNaN(o[k]) || +o[k] < 0);
    if (!o.sku || !o.name) errs.push(`Row ${line}: SKU and name are required`);
    else if (bad.length) errs.push(`Row ${line}: ${bad.join(', ')} must be numbers, 0 or more`);
    else if (p.some(x => x.sku.toLowerCase() == o.sku.toLowerCase())) errs.push(`Row ${line}: SKU ${o.sku} already exists`);
    else {
      let cat, sup; [cat, c] = await find('categories', c, o.category || 'General'); [sup, s] = await find('suppliers', s, o.supplier || 'Unknown supplier');
      await API.save('products', { sku: o.sku, name: o.name, categoryId: cat.id, supplierId: sup.id, cost: +o.cost, price: +o.price, unit: o.unit || 'pcs', barcode: o.barcode || '', expiry: o.expiry || '', stock: +o.stock, min: +o.min });
      p = await API.list('products'); n++;
    }
  }
  return { n, errs };
}
const SKEL = '<div class="skel" style="width:220px;height:28px"></div><div class="skel mt-2 mb-4" style="width:340px;height:14px"></div><div class="card p-3">' + [...Array(5)].map(() => '<div class="skel mb-3" style="height:18px"></div>').join('') + '</div>';
const thumb = p => p.image ? `<img src="${p.image}" alt="" class="thumb">` : '<span class="thumb"><i class="bi bi-image"></i></span>';
const shrink = f => new Promise(res => { const r = new FileReader(); r.onload = () => { const i = new Image(); i.onload = () => { const k = Math.min(1, 200 / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = i.width * k; c.height = i.height * k; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', .8)) }; i.src = r.result }; r.readAsDataURL(f) });
const badge = p => p.stock <= 0 ? '<span class="b b-out">Out of stock</span>' : p.stock <= p.min ? '<span class="b b-low">Low stock</span>' : '<span class="b b-ok">In stock</span>';
const fields = (fs, v) => fs.map(([k, l, t, o]) => `<div class="mb-3"><label class="form-label fw-semibold small">${l}</label>${t == 'select' ? `<select class="form-select" name="${k}" required>${o.map(x => `<option value="${x.id}" ${x.id == v[k] ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>` : `<input class="form-control" name="${k}" type="${t == 'opt' ? 'text' : t == 'optd' ? 'date' : t}" value="${esc(v[k])}" ${t[0] == 'o' ? '' : 'required'} ${t == 'number' ? 'min="0"' : ''}>`}</div>`).join('');
const read = f => Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, v !== '' && !['text', 'tel', 'email', 'date'].includes(f.elements[k].type) ? Number(v) : v]));
const L = async () => {
  const [p, c, s, sa, pu, mv, rt] = await Promise.all(['products', 'categories', 'suppliers', 'sales', 'purchases', 'movements', 'returns'].map(t => API.list(t)));
  const nm = (a, id) => a.find(x => x.id == id)?.name || 'Unknown';
  return { p, c, s, sa, pu, mv, rt, pn: id => nm(p, id), cn: id => nm(c, id), sn: id => nm(s, id) };
};
let chartLib;
const need = () => window.Chart ? Promise.resolve() : chartLib ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js'; s.onload = ok; s.onerror = no; document.head.append(s) }); // Chart.js loads only when a chart is first needed
const chart = async (id, cfg) => {
  await need(); if (!$(id)) return;
  const o = { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: !!cfg.legend, labels: { color: css('--mu') } } }, scales: { x: { grid: { display: false }, ticks: { color: css('--mu') } }, y: { beginAtZero: true, suggestedMax: 1000, grid: { color: css('--bd') }, ticks: { color: css('--mu'), callback: v => v >= 1000 ? v / 1000 + 'k' : v } } } };
  if (cfg.type == 'doughnut') delete o.scales;
  charts.push(new Chart($(id), { type: cfg.type, data: cfg.data, options: o }));
};
const perDay = (arr, days) => days.map(d => arr.filter(s => s.date == d).reduce((a, s) => a + s.total, 0));
const lastDays = n => [...Array(n)].map((_, i) => API.day(n - 1 - i));
const short = d => d.slice(5).replace('-', '/');

/* ---------- dashboard ---------- */
async function dashboard() {
  const d = await L(), low = d.p.filter(p => p.stock <= p.min), days = lastDays(14), rev = perDay(d.sa, days);
  const od = days.map(x => d.sa.filter(s => s.date == x).length), tr = (a, b) => b ? `<span class="${a >= b ? 'text-success' : 'text-danger'}"><i class="bi bi-arrow-${a >= b ? 'up' : 'down'}-right"></i> ${Math.abs(Math.round((a - b) / b * 100))}%</span> <span class="text-secondary">vs yesterday</span>` : '<span class="text-secondary">No sales yesterday</span>', val = d.p.reduce((a, p) => a + p.price * p.stock, 0);
  const K = (l, v, i, t = '') => `<div class="col-6 col-xl-3"><div class="card kpi h-100"><div class="d-flex justify-content-between text-secondary"><span>${l}</span><i class="bi bi-${i}"></i></div><div class="v mt-1">${v}</div><div class="small mt-1">${t}</div></div></div>`;
  $('#view').innerHTML = page('Dashboard', 'How your business is doing over the last 14 days.', '<a href="#sales" class="btn btn-primary"><i class="bi bi-plus-lg me-1"></i>New sale</a>') +
    (low.length ? `<div class="strip d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4"><div><b>${low.length} product${low.length > 1 ? 's need' : ' needs'} restocking.</b> <span class="text-secondary">${low.slice(0, 3).map(p => esc(p.name)).join(', ')}${low.length > 3 ? ' and more' : ''} reached the minimum level.</span></div><a href="#alerts" class="btn btn-sm btn-primary">View alerts</a></div>` : '') +
    `<div class="row g-3 mb-3 kpis">${K("Today's sales", money(rev[13]), 'cash-stack', tr(rev[13], rev[12]))}${K('Orders today', od[13], 'receipt', tr(od[13], od[12]))}${K('Stock value', money(val), 'box-seam')}${K('Low stock items', low.length, 'exclamation-triangle')}</div>
    <div class="row g-3"><div class="col-lg-8"><div class="card p-3 h-100"><div class="fw-semibold mb-2">Daily revenue</div><div class="chartbox"><canvas id="c1"></canvas></div></div></div>
    <div class="col-lg-4"><div class="card p-3 h-100"><div class="fw-semibold mb-2">Recent sales</div>${d.sa.slice(-6).reverse().map(s => `<div class="d-flex justify-content-between py-2 border-bottom"><div><span class="mono">${s.no}</span><div class="small text-secondary">${esc(s.customer)}</div></div><b>${money(s.total)}</b></div>`).join('') || '<div class="text-secondary py-4 text-center">No sales yet. Make the first one from Point of sale.</div>'}</div></div></div><div class="row g-3 mt-1"><div class="col-lg-6"><div class="card p-3 h-100"><div class="fw-semibold mb-2">Recent activity</div>${d.mv.slice(0, 6).map(m => `<div class="d-flex justify-content-between py-2 border-bottom small"><span><span class="b ${m.type == 'in' ? 'b-ok' : 'b-low'}">${m.type == 'in' ? 'In' : 'Out'}</span> ${m.qty} x ${esc(d.pn(m.pid))}</span><span class="text-secondary mono">${esc(m.ref)}</span></div>`).join('')}</div></div><div class="col-lg-6"><div class="card p-3 h-100"><div class="fw-semibold mb-2">Needs restocking</div>${low.slice(0, 5).map(p => `<div class="d-flex justify-content-between py-2 border-bottom small"><span>${esc(p.name)}</span><span class="text-secondary">${p.stock} left, minimum ${p.min}</span></div>`).join('') || '<div class="text-secondary">All products are above their minimum level.</div>'}</div></div></div>`;
  chart('#c1', { type: 'line', data: { labels: days.map(short), datasets: [{ data: rev, borderColor: css('--p'), backgroundColor: css('--p') + '22', fill: true, tension: .35, pointRadius: 3 }] } });
}

/* ---------- products, categories, suppliers ---------- */
const CFG = {
  products: { t: 'Products', one: 'product', key: 'p', sub: 'Everything you sell, with live stock levels.', cols: ['SKU', 'Product', 'Category', 'Supplier', 'Price', 'Margin', 'Stock', 'Expiry', 'Status'], row: (r, d) => [`<span class="mono">${esc(r.sku)}</span>${r.barcode ? `<div class="mono text-secondary small">${esc(r.barcode)}</div>` : ''}`, `<div class="d-flex align-items-center gap-2">${thumb(r)}<b>${esc(r.name)}</b></div>`, esc(d.cn(r.categoryId)), esc(d.sn(r.supplierId)), money(r.price), Math.round((r.price - r.cost) / r.price * 100) + '%', r.stock, expiry(r), badge(r)], fields: d => [['sku', 'SKU', 'text'], ['barcode', 'Barcode (optional)', 'opt'], ['name', 'Product name', 'text'], ['categoryId', 'Category', 'select', d.c], ['supplierId', 'Supplier', 'select', d.s], ['cost', 'Cost price', 'number'], ['price', 'Selling price', 'number'], ['unit', 'Unit (pcs, kg, box)', 'text'], ['expiry', 'Expiry date (optional)', 'optd'], ['stock', 'Opening stock', 'number'], ['min', 'Minimum stock level', 'number']] },
  categories: { t: 'Categories', one: 'category', key: 'c', sub: 'Group products so they are easy to find.', cols: ['Category', 'Products'], row: (r, d) => [`<b>${esc(r.name)}</b>`, d.p.filter(p => p.categoryId == r.id).length], fields: () => [['name', 'Category name', 'text']] },
  suppliers: { t: 'Suppliers', one: 'supplier', key: 's', sub: 'The people and companies you buy from.', cols: ['Supplier', 'Phone', 'Email'], row: r => [`<b>${esc(r.name)}</b>`, esc(r.phone), esc(r.email)], fields: () => [['name', 'Supplier name', 'text'], ['phone', 'Phone', 'tel'], ['email', 'Email', 'email']] }
};
async function crud(t) {
  const c = CFG[t], d = await L(), rows = d[c.key];
  $('#view').innerHTML = page(c.t, c.sub, `${t == 'products' ? '<button class="btn btn-light" id="imp"><i class="bi bi-upload me-1"></i>Import CSV</button><input type="file" accept=".csv" id="impf" hidden>' : ''}<button class="btn btn-primary" id="add"><i class="bi bi-plus-lg me-1"></i>Add ${c.one}</button>`) +
    `<div class="card"><div class="p-3 border-bottom"><div class="input-group" style="max-width:340px"><span class="input-group-text"><i class="bi bi-search"></i></span><input id="q" class="form-control" placeholder="Search ${c.t.toLowerCase()}" aria-label="Search"></div></div>` +
    table([...c.cols, ''], rows.map(r => `<tr>${c.row(r, d).map(x => `<td>${x}</td>`).join('')}<td class="text-end text-nowrap">${t == 'products' ? `<button class="btn btn-sm btn-light" data-v="${r.id}" aria-label="Details"><i class="bi bi-eye"></i></button> ` : ''}<button class="btn btn-sm btn-light" data-e="${r.id}" aria-label="Edit"><i class="bi bi-pencil"></i></button> <button class="btn btn-sm btn-light text-danger" data-d="${r.id}" aria-label="Delete"><i class="bi bi-trash"></i></button></td></tr>`), `No ${c.t.toLowerCase()} yet. Add your first ${c.one}.`) + '</div>';
  const edit = r => {
    let img;
    dialog((r ? 'Edit ' : 'Add ') + c.one, `<form id="mf">${fields(c.fields(d).filter(f => !(r && f[0] == 'stock')), r || {})}${t == 'products' ? `<label class="form-label fw-semibold small">Product image (optional)</label><input type="file" accept="image/*" id="img" class="form-control mb-2"><div id="ip">${r?.image ? thumb(r) : ''}</div>` : ''}</form>`, async () => {
      const f = $('#mf'); if (!f.reportValidity()) return false;
      await API.save(t, { ...r, ...read(f), ...(img ? { image: img } : {}) }); toast('Saved'); crud(t);
    });
    const fi = $('#img'); if (fi) fi.onchange = async () => { if (fi.files[0]) { img = await shrink(fi.files[0]); $('#ip').innerHTML = thumb({ image: img }) } };
  };
  $('#add').onclick = () => edit();
  $$('[data-e]').forEach(b => b.onclick = () => edit(rows.find(r => r.id == b.dataset.e)));
  $$('[data-v]').forEach(b => b.onclick = () => {
    const p = rows.find(r => r.id == b.dataset.v), h = d.mv.filter(m => m.pid == p.id).slice(0, 8);
    dialog(p.name, `<div class="d-flex gap-3 mb-3">${thumb(p)}<div><div class="mono">${esc(p.sku)}${p.barcode ? ' | ' + esc(p.barcode) : ''}</div><div class="text-secondary small">${esc(d.cn(p.categoryId))} | ${esc(d.sn(p.supplierId))}</div></div><div class="ms-auto">${badge(p)}</div></div><div class="row g-2 mb-3 text-center">${[['In stock', p.stock + ' ' + (p.unit || '')], ['Minimum', p.min], ['Price', money(p.price)], ['Cost', money(p.cost)]].map(([k, v]) => `<div class="col-3"><div class="small text-secondary">${k}</div><b>${v}</b></div>`).join('')}</div><div class="fw-semibold mb-1">Stock history</div>${h.map(m => `<div class="d-flex justify-content-between py-1 border-bottom small"><span><span class="b ${m.type == 'in' ? 'b-ok' : 'b-low'}">${m.type == 'in' ? 'In' : 'Out'}</span> ${m.qty}</span><span class="text-secondary">${m.date} | <span class="mono">${esc(m.ref)}</span></span></div>`).join('') || '<div class="text-secondary small">No movements yet.</div>'}`, () => { }, 'Close');
  });
  if (t == 'products') {
    $('#imp').onclick = () => {
      dialog('Import products from CSV', 'Required columns: sku, name, category, supplier, cost, price, stock, min. Optional: unit, barcode, expiry. New categories and suppliers are created automatically.<div class="mt-3"><button class="btn btn-light btn-sm" id="tpl"><i class="bi bi-download me-1"></i>Download template</button></div>', () => $('#impf').click(), 'Choose CSV file');
      $('#tpl').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['sku,name,category,supplier,cost,price,unit,barcode,stock,min,expiry\nDEMO-001,Sample Item,Groceries,Indus Wholesale,100,150,pcs,8964000999,25,5,2027-06-30\n'], { type: 'text/csv' })); a.download = 'sbo-products-template.csv'; a.click() };
    };
    $('#impf').onchange = async e => {
      try { const r = await importProducts(e.target.files[0]); toast(`Imported ${r.n} product${r.n == 1 ? '' : 's'}${r.errs.length ? ', skipped ' + r.errs.length : ''}`, r.n ? 'success' : 'warning'); await crud('products'); if (r.errs.length) dialog('Rows that were skipped', `<ul class="mb-0 small">${r.errs.slice(0, 12).map(x => `<li>${esc(x)}</li>`).join('')}</ul>`, () => { }, 'Close') } catch (err) { toast(err.message, 'danger') }
    };
  }
  $$('[data-d]').forEach(b => b.onclick = () => dialog('Delete ' + c.one, 'This can\'t be undone.', async () => { await API.remove(t, b.dataset.d); toast('Deleted'); crud(t) }, 'Delete', 1));
  grid($('#view .card'));
}

/* ---------- stock movements ---------- */
async function stock() {
  const d = await L();
  $('#view').innerHTML = page('Stock movements', 'Every unit that came in or went out.', '<button class="btn btn-primary" id="adj"><i class="bi bi-plus-lg me-1"></i>Adjust stock</button>') +
    `<div class="card">${table(['Date', 'Product', 'Movement', 'Quantity', 'Reference'], d.mv.slice(0, 60).map(m => `<tr><td>${m.date}</td><td>${esc(d.pn(m.pid))}</td><td><span class="b ${m.type == 'in' ? 'b-ok' : 'b-low'}">${m.type == 'in' ? 'Stock in' : 'Stock out'}</span></td><td>${m.type == 'in' ? '+' : '-'}${m.qty}</td><td class="mono">${esc(m.ref)}</td></tr>`), 'No stock movements yet.')}</div>`;
  grid($('#view .card'), 10);
  $('#adj').onclick = () => dialog('Adjust stock', `<form id="mf">${fields([['pid', 'Product', 'select', d.p], ['type', 'Movement', 'select', [{ id: 'in', name: 'Stock in' }, { id: 'out', name: 'Stock out' }]], ['qty', 'Quantity', 'number'], ['ref', 'Reason', 'text']], {})}</form>`, async () => {
    const f = $('#mf'); if (!f.reportValidity()) return false; const v = read(f);
    if (v.qty < 1) throw new Error('Enter a quantity of 1 or more.');
    await API.adjust(v.pid, v.type, v.qty, v.ref); toast('Stock updated'); stock();
  });
}

/* ---------- sales and purchases ---------- */
async function txn(kind) {
  const S = kind == 'sales', d = await L(), rows = [...d[S ? 'sa' : 'pu']].reverse();
  $('#view').innerHTML = page(S ? 'Sales' : 'Purchases', S ? 'Each sale reduces stock automatically.' : 'Stock increases when you mark an order as received.', `<button class="btn btn-primary" id="new"><i class="bi bi-plus-lg me-1"></i>New ${S ? 'sale' : 'purchase'}</button>`) +
    `<div class="card">${table([S ? 'Invoice' : 'Order', 'Date', S ? 'Customer' : 'Supplier', 'Items', 'Total', ''], rows.map(r => `<tr><td class="mono">${r.no}</td><td>${r.date}</td><td>${esc(r.customer || r.supplier)}</td><td>${r.items.reduce((a, i) => a + i.qty, 0)}</td><td><b>${money(r.total)}</b>${r.paid === false ? ' <span class="b b-low">Unpaid</span>' : ''}${r.status ? ` <span class="b ${r.status == 'Received' ? 'b-ok' : r.status == 'Ordered' ? 'b-low' : 'b-out'}">${r.status}</span>` : ''}</td><td class="text-end text-nowrap">${r.status == 'Ordered' ? `<button class="btn btn-sm btn-primary" data-rc="${r.id}">Receive</button> <button class="btn btn-sm btn-light text-danger" data-cx="${r.id}">Cancel</button> ` : ''}${r.paid === false ? `<button class="btn btn-sm btn-light" data-pay="${r.id}">Mark paid</button> ` : ''}<button class="btn btn-sm btn-light" data-i="${r.id}"><i class="bi bi-printer me-1"></i>${S ? 'Invoice' : 'View'}</button></td></tr>`), `No ${kind} yet.`)}</div>`;
  grid($('#view .card'), 10);
  $$('[data-rc]').forEach(b => b.onclick = async () => { try { await API.receive(b.dataset.rc); toast('Goods received. Stock updated.'); txn(kind) } catch (e) { toast(e.message, 'danger') } });
  $$('[data-cx]').forEach(b => b.onclick = () => dialog('Cancel order', 'The order will be marked as cancelled. Stock will not change.', async () => { await API.cancelOrder(b.dataset.cx); toast('Order cancelled'); txn(kind) }, 'Cancel order', 1));
  $$('[data-pay]').forEach(b => b.onclick = async () => { await API.markPaid(b.dataset.pay); toast('Marked as paid'); txn(kind) });
  $$('[data-i]').forEach(b => b.onclick = () => invoice(rows.find(r => r.id == b.dataset.i)));
  const line = () => `<div class="row g-2 mb-2 ln"><div class="col-8"><select class="form-select" name="pid" aria-label="Product">${d.p.map(p => `<option value="${p.id}">${esc(p.name)} (${p.stock} in stock)</option>`).join('')}</select></div><div class="col-4"><input class="form-control" name="qty" type="number" min="1" value="1" aria-label="Quantity"></div></div>`;
  $('#new').onclick = () => {
    dialog('New ' + (S ? 'sale' : 'purchase'), `<label class="form-label fw-semibold small">${S ? 'Customer' : 'Supplier'}</label>${S ? '<input id="party" class="form-control mb-3" value="Walk-in customer">' : `<select id="party" class="form-select mb-3">${d.s.map(s => `<option>${esc(s.name)}</option>`).join('')}</select>`}<label class="form-label fw-semibold small">Items and quantity</label><div id="lines">${line()}</div><button class="btn btn-sm btn-light" id="more"><i class="bi bi-plus"></i> Add another item</button>${S ? '<div class="row g-2 mt-3"><div class="col-6"><label class="form-label fw-semibold small">Discount</label><input id="disc" type="number" min="0" value="0" class="form-control"></div><div class="col-6 d-flex align-items-end"><div class="form-check mb-2"><input type="checkbox" id="paid" class="form-check-input" checked><label class="form-check-label" for="paid">Paid in full</label></div></div></div>' : ''}`, async () => {
      const party = $('#party').value.trim(); if (!party) throw new Error('Enter a customer name.');
      const lines = $$('.ln').map(l => ({ pid: Number(l.querySelector('select').value), qty: Number(l.querySelector('input').value) }));
      const r = await API[S ? 'sale' : 'purchase'](party, lines, S ? { discount: Number($('#disc').value), paid: $('#paid').checked } : {});
      toast(S ? 'Sale recorded. Stock updated.' : 'Order placed. Stock increases when you receive it.'); txn(kind); if (S) setTimeout(() => invoice(r), 450);
    }, S ? 'Record sale' : 'Place order');
    $('#more').onclick = () => $('#lines').insertAdjacentHTML('beforeend', line());
  };
}
function invoice(r) {
  dialog((r.no.startsWith('INV') ? 'Invoice ' : 'Purchase order ') + r.no, `<div id="inv"><div class="d-flex justify-content-between mb-3"><div class="d-flex gap-3 align-items-center">${LOGO}<div><div class="fw-bold fs-5">${esc(ST.name)}</div><div class="small text-secondary">${esc(ST.address)}</div></div></div><div class="text-end"><div class="mono">${r.no}</div><div class="small text-secondary">${r.date}</div></div></div><div class="mb-3"><span class="text-secondary small">${r.customer ? 'Billed to' : 'Supplier'}</span><div class="fw-semibold">${esc(r.customer || r.supplier)}</div></div>${table(['Item', 'Qty', 'Price', 'Amount'], r.items.map(i => `<tr><td>${esc(i.name)}</td><td>${i.qty}</td><td>${money(i.price)}</td><td>${money(i.qty * i.price)}</td></tr>`), '')}<div class="ms-auto mt-2" style="max-width:260px"><div class="d-flex justify-content-between"><span class="text-secondary">Subtotal</span>${money(r.sub ?? r.total)}</div>${r.discount ? `<div class="d-flex justify-content-between"><span class="text-secondary">Discount</span>-${money(r.discount)}</div>` : ''}${r.tax ? `<div class="d-flex justify-content-between"><span class="text-secondary">Tax (${ST.tax}%)</span>${money(r.tax)}</div>` : ''}<div class="d-flex justify-content-between border-top pt-2 mt-1 fs-5 fw-bold"><span>Total</span><span>${money(r.total)}</span></div></div>${r.customer ? `<div class="mt-3"><span class="b ${r.paid === false ? 'b-out' : 'b-ok'}">${r.paid === false ? 'Unpaid' : 'Paid'}</span></div>` : ''}<p class="small mt-3 mb-1"><span class="text-secondary">Amount in words:</span> <span class="text-capitalize">${words(Math.round(r.total))}</span> only</p><p class="small text-secondary mb-0">Thank you for your business.</p></div>`, () => { window.print(); return false }, 'Print');
}

/* ---------- alerts and reports ---------- */
async function alerts() {
  const d = await L(), low = d.p.filter(p => p.stock <= p.min).sort((a, b) => a.stock / (a.min || 1) - b.stock / (b.min || 1));
  $('#view').innerHTML = page('Low stock alerts', 'Products at or below their minimum level.', '<a href="#purchases" class="btn btn-primary">Create purchase</a>') +
    `<div class="card">${table(['Product', 'Supplier', 'In stock', 'Minimum', 'Level', 'Status'], low.map(p => `<tr><td><b>${esc(p.name)}</b><div class="mono text-secondary">${esc(p.sku)}</div></td><td>${esc(d.sn(p.supplierId))}</td><td>${p.stock}</td><td>${p.min}</td><td style="min-width:140px"><div class="progress" style="height:6px"><div class="progress-bar ${p.stock ? 'bg-warning' : 'bg-danger'}" style="width:${Math.min(100, p.stock / (p.min || 1) * 100)}%"></div></div></td><td>${badge(p)}</td></tr>`), 'Everything is stocked above its minimum level.')}</div><h2 class="h5 fw-bold mt-4 mb-3">Expiring soon</h2><div class="card">${table(['Product', 'Expiry date', 'In stock', 'Status'], d.p.filter(p => p.expiry && (new Date(p.expiry) - Date.now()) / 864e5 <= 30).sort((a, b) => a.expiry.localeCompare(b.expiry)).map(p => `<tr><td><b>${esc(p.name)}</b></td><td>${p.expiry}</td><td>${p.stock}</td><td>${new Date(p.expiry) < new Date() ? '<span class="b b-out">Expired</span>' : '<span class="b b-low">Expiring soon</span>'}</td></tr>`), 'Nothing expires in the next 30 days.')}</div>`;
}
async function reports(range) {
  charts.forEach(c => c.destroy()); charts = [];
  const d = await L(), r = range || { from: API.day(13), to: API.day(0) }, days = [];
  for (let t = new Date(r.from); t <= new Date(r.to) && days.length < 92; t.setUTCDate(t.getUTCDate() + 1)) days.push(t.toISOString().slice(0, 10));
  const S = d.sa.filter(s => days.includes(s.date)), sv = perDay(d.sa, days), pv = perDay(d.pu.filter(p => p.status != 'Cancelled'), days), sum = a => a.reduce((x, y) => x + y, 0);
  const cost = id => d.p.find(p => p.id == id)?.cost || 0, cat = {}, top = {}, cu = {};
  let profit = 0;
  S.forEach(s => {
    profit -= s.discount || 0; (cu[s.customer] ??= { o: 0, t: 0 }).o++; cu[s.customer].t += s.total;
    s.items.forEach(i => { profit += i.qty * (i.price - cost(i.pid)); const c = d.cn(d.p.find(p => p.id == i.pid)?.categoryId); cat[c] = (cat[c] || 0) + i.qty * i.price; (top[i.name] ??= { q: 0, r: 0 }); top[i.name].q += i.qty; top[i.name].r += i.qty * i.price });
  });
  const net = sum(S.map(s => (s.sub ?? s.total) - (s.discount || 0))), best = (o, f) => Object.entries(o).sort((a, b) => b[1][f] - a[1][f]).slice(0, 5);
  const list = (t, a, sub) => `<div class="col-lg-6"><div class="card p-3 h-100"><div class="fw-semibold mb-2">${t}</div>${a.map(([k, v]) => `<div class="d-flex justify-content-between py-2 border-bottom"><div>${esc(k)}<div class="small text-secondary">${sub(v)}</div></div><b>${money(v.r ?? v.t)}</b></div>`).join('') || '<div class="text-secondary">No sales in this period.</div>'}</div></div>`;
  const K = (l, v) => `<div class="col-6 col-xl-3"><div class="card kpi h-100"><div class="text-secondary">${l}</div><div class="v">${v}</div></div></div>`;
  $('#view').innerHTML = page('Reports', 'Sales, purchases and profit for the dates you choose.', `<div class="d-flex flex-wrap gap-2 align-items-center"><input type="date" id="rf" class="form-control" style="width:auto" value="${r.from}" aria-label="From"><input type="date" id="rt" class="form-control" style="width:auto" value="${r.to}" aria-label="To"><button class="btn btn-primary" id="ra">Apply</button><div class="btn-group">${[7, 14, 30].map(x => `<button class="btn btn-light" data-r="${x}">${x}d</button>`).join('')}</div></div>`) +
    `<div class="row g-3 mb-3 kpis">${K('Sales', money(sum(sv)))}${K('Purchases', money(sum(pv)))}${K('Profit', money(profit) + ` <span class="fs-6 text-secondary">${net ? Math.round(profit / net * 100) : 0}% margin</span>`)}${K('Orders', S.length)}</div>
    <div class="row g-3 mb-3"><div class="col-lg-8"><div class="card p-3 h-100"><div class="fw-semibold mb-2">Sales vs purchases</div><div class="chartbox"><canvas id="c2"></canvas></div></div></div><div class="col-lg-4"><div class="card p-3 h-100"><div class="fw-semibold mb-2">Sales by category</div><div class="chartbox"><canvas id="c3"></canvas></div></div></div></div>
    <div class="row g-3">${list('Top products', best(top, 'r'), v => v.q + ' sold')}${list('Top customers', best(cu, 't'), v => v.o + ' order' + (v.o > 1 ? 's' : ''))}</div>`;
  chart('#c2', { type: 'bar', legend: true, data: { labels: days.map(short), datasets: [{ label: 'Sales', data: sv, backgroundColor: css('--p') }, { label: 'Purchases', data: pv, backgroundColor: css('--a') }] } });
  chart('#c3', { type: 'doughnut', legend: true, data: { labels: Object.keys(cat), datasets: [{ data: Object.values(cat), backgroundColor: [css('--p'), css('--a'), '#3FB1A8', '#8a5a1a', '#6b9e9a', '#d9b77a'], borderColor: css('--card') }] } });
  $('#ra').onclick = () => { const f = $('#rf').value, t = $('#rt').value; if (!f || !t || f > t) return toast('Choose a start date that is before the end date.', 'warning'); reports({ from: f, to: t }) };
  $$('[data-r]').forEach(b => b.onclick = () => reports({ from: API.day(b.dataset.r - 1), to: API.day(0) }));
}

/* ---------- point of sale, customers, returns, stock take ---------- */
async function pos() {
  const d = await L(), cart = {};
  const add = (id, n) => { const p = d.p.find(x => x.id == id), q = (cart[id] || 0) + n; if (q > p.stock) return toast(`Only ${p.stock} of ${p.name} in stock.`, 'warning'); q < 1 ? delete cart[id] : cart[id] = q; draw() };
  const draw = () => {
    const ids = Object.keys(cart);
    $('#cart').innerHTML = ids.map(id => { const p = d.p.find(x => x.id == id); return `<div class="d-flex align-items-center gap-2 py-2 border-bottom"><div class="flex-grow-1"><div class="small fw-semibold">${esc(p.name)}</div><div class="small text-secondary">${money(p.price)}</div></div><button class="btn btn-sm btn-light" data-m="${id}" aria-label="Remove one">-</button><b>${cart[id]}</b><button class="btn btn-sm btn-light" data-a="${id}" aria-label="Add one">+</button></div>` }).join('') || '<div class="text-secondary py-4 text-center">Tap a product to add it.</div>';
    $('#sub').textContent = money(ids.reduce((a, id) => a + cart[id] * d.p.find(p => p.id == id).price, 0));
    $$('[data-a]').forEach(b => b.onclick = () => add(b.dataset.a, 1)); $$('[data-m]').forEach(b => b.onclick = () => add(b.dataset.m, -1));
  };
  $('#view').innerHTML = page('Point of sale', 'Tap products to build a bill, then charge.') + `<div class="row g-3"><div class="col-lg-8"><input id="q" class="form-control mb-3" placeholder="Search products" aria-label="Search products"><div class="row g-2">${d.p.map(p => `<div class="col-6 col-md-4 col-xl-3 pc"><button class="card w-100 p-3 text-start" data-p="${p.id}" ${p.stock < 1 ? 'disabled' : ''}><div class="d-flex align-items-center gap-2 mb-1">${thumb(p)}<div class="fw-semibold">${esc(p.name)}</div></div><div class="mono text-secondary">${esc(p.sku)}</div><div class="d-flex justify-content-between align-items-center mt-2"><b>${money(p.price)}</b>${badge(p)}</div></button></div>`).join('')}</div></div><div class="col-lg-4"><div class="card p-3 position-sticky" style="top:80px"><div class="fw-semibold mb-2">Current bill</div><input id="cu" class="form-control mb-2" value="Walk-in customer" aria-label="Customer"><div id="cart"></div><div class="d-flex justify-content-between mt-3"><span class="text-secondary">Subtotal</span><b id="sub"></b></div><input id="di" type="number" min="0" value="0" class="form-control my-2" placeholder="Discount" aria-label="Discount"><button class="btn btn-primary w-100" id="go">Charge and print invoice</button></div></div></div>`;
  $$('[data-p]').forEach(b => b.onclick = () => add(b.dataset.p, 1));
  $('#q').onkeydown = e => { if (e.key != 'Enter') return; const v = e.target.value.trim(), p = d.p.find(x => x.barcode && x.barcode == v); if (p) { add(p.id, 1); e.target.value = ''; e.target.dispatchEvent(new Event('input')) } else if (/^\d{6,}$/.test(v)) toast('No product with that barcode.', 'warning') };
  $('#q').oninput = e => $$('.pc').forEach(c => c.hidden = !c.textContent.toLowerCase().includes(e.target.value.toLowerCase()));
  $('#go').onclick = async () => { try { const r = await API.sale($('#cu').value.trim() || 'Walk-in customer', Object.entries(cart).map(([pid, qty]) => ({ pid: +pid, qty })), { discount: +$('#di').value, paid: true }); toast('Sale recorded'); await pos(); invoice(r) } catch (e) { toast(e.message, 'danger') } };
  draw();
}
async function customers() {
  const d = await L(), m = {};
  d.sa.forEach(s => { const c = m[s.customer] ??= { n: s.customer, o: 0, t: 0, u: 0, l: '' }; c.o++; c.t += s.total; if (s.paid === false) c.u += s.total; if (s.date > c.l) c.l = s.date });
  $('#view').innerHTML = page('Customers', 'Built from your sales history.') + `<div class="card"><div class="p-3 border-bottom"><input id="q" class="form-control" style="max-width:340px" placeholder="Search customers" aria-label="Search"></div>${table(['Customer', 'Orders', 'Total spent', 'Unpaid', 'Last purchase'], Object.values(m).map(c => `<tr><td><b>${esc(c.n)}</b></td><td>${c.o}</td><td>${money(c.t)}</td><td>${c.u ? `<span class="b b-low">${money(c.u)}</span>` : '-'}</td><td>${c.l}</td></tr>`), 'No customers yet. They appear after your first sale.')}</div>`;
  grid($('#view .card'));
}
async function returns() {
  const d = await L();
  $('#view').innerHTML = page('Returns', 'Returned items go back into stock.', '<button class="btn btn-primary" id="nr"><i class="bi bi-plus-lg me-1"></i>New return</button>') + `<div class="card">${table(['Return', 'Date', 'Invoice', 'Product', 'Quantity', 'Refund'], [...d.rt].reverse().map(r => `<tr><td class="mono">${r.no}</td><td>${r.date}</td><td class="mono">${r.saleNo}</td><td>${esc(r.name)}</td><td>${r.qty}</td><td>${money(r.amount)}</td></tr>`), 'No returns yet.')}</div>`;
  $('#nr').onclick = () => dialog('New return', `<form id="mf">${fields([['no', 'Invoice number (for example INV-0003)', 'text'], ['pid', 'Product', 'select', d.p], ['qty', 'Quantity', 'number']], {})}</form>`, async () => {
    const f = $('#mf'); if (!f.reportValidity()) return false; const v = read(f);
    await API.saleReturn(v.no.trim().toUpperCase(), v.pid, v.qty); toast('Return recorded. Stock updated.'); returns();
  });
}
async function stocktake() {
  const d = await L();
  $('#view').innerHTML = page('Stock take', 'Enter what you counted. Differences are posted to stock movements.', '<button class="btn btn-primary" id="ap">Apply counts</button>') + `<div class="card">${table(['Product', 'System', 'Counted', 'Difference'], d.p.map(p => `<tr><td><b>${esc(p.name)}</b></td><td>${p.stock}</td><td style="width:140px"><input class="form-control form-control-sm" type="number" min="0" data-c="${p.id}" value="${p.stock}" aria-label="Counted"></td><td data-df="${p.id}">0</td></tr>`), '')}</div>`;
  $$('[data-c]').forEach(i => i.oninput = () => { const p = d.p.find(x => x.id == i.dataset.c), v = +i.value - p.stock; $(`[data-df="${p.id}"]`).innerHTML = v ? `<span class="b ${v < 0 ? 'b-out' : 'b-ok'}">${v > 0 ? '+' : ''}${v}</span>` : '0' });
  $('#ap').onclick = async () => { let n = 0; try { for (const i of $$('[data-c]')) { const p = d.p.find(x => x.id == i.dataset.c), v = +i.value - p.stock; if (i.value !== '' && v) { await API.adjust(p.id, v > 0 ? 'in' : 'out', Math.abs(v), 'Stock take'); n++ } } toast(n ? `${n} product${n > 1 ? 's' : ''} updated` : 'No differences found'); stocktake() } catch (e) { toast(e.message, 'danger') } };
}

/* ---------- settings, table tools, global search ---------- */
async function settings() {
  $('#view').innerHTML = page('Settings', 'These details appear on your invoices.') + `<div class="card p-4" style="max-width:560px"><form id="mf">${fields([['name', 'Business name', 'text'], ['address', 'Address', 'text'], ['currency', 'Currency symbol', 'text'], ['tax', 'Sales tax (%)', 'number'], ['min', 'Default minimum stock level', 'number']], ST)}<button class="btn btn-primary">Save settings</button> </form></div>`;
  $('#mf').onsubmit = async e => { e.preventDefault(); ST = await API.saveSettings(read(e.target)); $('#bn').textContent = ST.name; toast('Settings saved') };
}
function grid(root, per = 8) {
  const tb = root.querySelector('tbody'), all = [...tb.rows].filter(r => r.cells.length > 1); if (!all.length) return;
  const ths = [...root.querySelectorAll('th')], nav = document.createElement('div');
  let pg = 1, q = '', dir = 1, col = -1;
  nav.className = 'd-flex justify-content-between align-items-center gap-2 p-3 border-top small text-secondary'; root.append(nav);
  const draw = () => {
    const v = all.filter(r => r.textContent.toLowerCase().includes(q)), n = Math.max(1, Math.ceil(v.length / per)); pg = Math.min(pg, n);
    all.forEach(r => r.hidden = true); v.slice((pg - 1) * per, pg * per).forEach(r => r.hidden = false);
    nav.innerHTML = `<span>${v.length} result${v.length == 1 ? '' : 's'}</span><div class="d-flex gap-2"><button class="btn btn-sm btn-light" id="ex"><i class="bi bi-download me-1"></i>Export CSV</button><div class="btn-group"><button class="btn btn-sm btn-light" data-p="-1" ${pg < 2 ? 'disabled' : ''}>Previous</button><button class="btn btn-sm btn-light" disabled>${pg} / ${n}</button><button class="btn btn-sm btn-light" data-p="1" ${pg >= n ? 'disabled' : ''}>Next</button></div></div>`;
    nav.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { pg += +b.dataset.p; draw() });
    nav.querySelector('#ex').onclick = () => {
      const keep = ths.map(t => !!t.textContent), line = a => a.filter((_, i) => keep[i]).map(c => '"' + c.replace(/"/g, '""') + '"').join(',');
      const csv = [line(ths.map(t => t.textContent)), ...v.map(r => line([...r.cells].map(c => c.textContent.trim())))].join('\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'sbo-export.csv'; a.click();
    };
  };
  ths.forEach((th, i) => {
    if (!th.textContent) return; th.style.cursor = 'pointer'; th.title = 'Sort';
    const key = r => { const t = r.cells[i].textContent.trim().replace(/^[A-Za-z]{1,3}\s/, '').replace(/,/g, ''); return /^-?\d+(\.\d+)?%?$/.test(t) ? parseFloat(t) : t.toLowerCase() };
    th.onclick = () => { dir = col == i ? -dir : 1; col = i; all.sort((a, b) => (key(a) > key(b) ? 1 : -1) * dir); all.forEach(r => tb.append(r)); draw() };
  });
  const s = root.querySelector('#q'); if (s) s.oninput = e => { q = e.target.value.toLowerCase(); pg = 1; draw() };
  draw();
}
async function gsearch() {
  const d = await L(), all = [...d.p.map(p => [p.name + ' ' + p.sku + ' ' + (p.barcode || ''), 'Product', 'products', 'box-seam']), ...d.s.map(s => [s.name, 'Supplier', 'suppliers', 'truck']), ...d.sa.map(s => [s.no + ' ' + s.customer, 'Sale', 'sales', 'receipt'])];
  dialog('Search', '<input id="gs" class="form-control mb-2" placeholder="Search products, suppliers and invoices"><div id="gr"></div>', () => { }, 'Close');
  $('#gs').oninput = e => { const q = e.target.value.toLowerCase(); $('#gr').innerHTML = q ? all.filter(x => x[0].toLowerCase().includes(q)).slice(0, 8).map(x => `<a href="#${x[2]}" data-bs-dismiss="modal" class="d-flex align-items-center gap-2 p-2 text-reset text-decoration-none border-bottom"><i class="bi bi-${x[3]}"></i><span>${esc(x[0])}</span><span class="ms-auto small text-secondary">${x[1]}</span></a>`).join('') || '<div class="text-secondary p-2">Nothing found.</div>' : '' };
  setTimeout(() => $('#gs').focus(), 350);
}

/* ---------- shell: router, theme, auth ---------- */
const V = { dashboard, products: () => crud('products'), categories: () => crud('categories'), suppliers: () => crud('suppliers'), stock, sales: () => txn('sales'), purchases: () => txn('purchases'), alerts, reports: () => reports(), settings, pos, customers, returns, stocktake };
function moveInd() {
  const nav = $('#nav'), ind = $('#ind'); if (!nav || !ind) return;
  const el = $$('#nav>a.on').find(a => a.offsetWidth) || ($('#more')?.classList.contains('on') ? $('#more') : null);
  if (!el || !el.offsetWidth) { ind.style.opacity = 0; return }
  const n = nav.getBoundingClientRect(), r = el.getBoundingClientRect(), row = getComputedStyle(nav).flexDirection === 'row';
  ind.style.opacity = 1;
  if (row) { ind.style.height = ''; ind.style.width = r.width + 'px'; ind.style.transform = `translateX(${r.left - n.left + nav.scrollLeft - nav.clientLeft}px)` }
  else { ind.style.width = ''; ind.style.height = r.height + 'px'; ind.style.transform = `translateY(${r.top - n.top + nav.scrollTop - nav.clientTop}px)` }
}
async function route() {
  charts.forEach(c => c.destroy()); charts = [];
  const k = V[location.hash.slice(1)] ? location.hash.slice(1) : 'dashboard';
  $$('#nav a').forEach(a => a.classList.toggle('on', a.dataset.k == k));
  $('#more').classList.toggle('on', !MAIN.includes(k));
  $('#view').innerHTML = SKEL;
  await V[k]();
  const low = (await API.list('products')).filter(p => p.stock <= p.min), n = low.length;
  $('#bell').textContent = n; $('#bell').classList.toggle('d-none', !n);
  $('#nl').innerHTML = low.slice(0, 5).map(p => `<a class="dropdown-item rounded small py-2" href="#alerts">${esc(p.name)}<div class="text-secondary">${p.stock} left, minimum ${p.min}</div></a>`).join('') || '<div class="p-2 small text-secondary">No alerts. Stock levels look healthy.</div>';
  const v = $('#view'); v.classList.remove('enter'); void v.offsetWidth; v.classList.add('enter'); $('#app').classList.remove('open'); moveInd(); scrollTo(0, 0);
}
async function boot() {
  if (!sessionStorage.getItem('sbo_auth')) return;
  ST = await API.settings(); $('#bn').textContent = ST.name;
  $('#login').classList.add('d-none'); $('#app').classList.remove('d-none');
  const link = ([k, l, i], c = '') => `<a href="#${k}" data-k="${k}" class="${c}"><i class="bi bi-${i}"></i><span>${l}</span></a>`, rest = NAV.filter(n => !MAIN.includes(n[0]));
  $('#nav').innerHTML = '<span class="ind" id="ind"></span>' + NAV.filter(n => MAIN.includes(n[0])).map(n => link(n)).join('') + rest.map(n => link(n, 'sec')).join('') + `<div class="dropdown dropend morewrap"><a href="#" id="more" data-bs-toggle="dropdown" role="button"><i class="bi bi-three-dots"></i><span>More</span></a><div class="dropdown-menu">${rest.map(([k, l, i]) => `<a class="dropdown-item" href="#${k}" data-k="${k}"><i class="bi bi-${i} me-2"></i>${l}</a>`).join('')}</div></div>`;
  route();
}
const icon = () => $('#th i').className = 'bi bi-' + (document.documentElement.dataset.bsTheme == 'dark' ? 'sun' : 'moon-stars');
$('#lf').onsubmit = async e => {
  e.preventDefault();
  try { await API.login($('#u').value.trim(), $('#p').value); sessionStorage.setItem('sbo_auth', 1); $('#le').classList.add('d-none'); $('#p').value = ''; boot() }
  catch (err) { $('#le').textContent = err.message; $('#le').classList.remove('d-none') }
};
$('#out').onclick = async () => { try { await API.logout() } catch { } sessionStorage.removeItem('sbo_auth'); location.hash = ''; location.reload() };
$('#th').onclick = e => {
  const go = () => { const t = document.documentElement.dataset.bsTheme == 'dark' ? 'light' : 'dark'; document.documentElement.dataset.bsTheme = t; localStorage.setItem('sbo_theme', t); icon(); return route() };
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return go();
  const r = e.currentTarget.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document.startViewTransition(go).ready.then(() => document.documentElement.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] }, { duration: 650, easing: 'ease-in-out', pseudoElement: '::view-transition-new(root)' }));
};
addEventListener('hashchange', () => sessionStorage.getItem('sbo_auth') && route());
$('#sb').onclick = gsearch;
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key == 'k') { e.preventDefault(); sessionStorage.getItem('sbo_auth') && gsearch() } });
$('#sp').onchange = e => $('#p').type = e.target.checked ? 'text' : 'password';
let idle; const bump = () => { clearTimeout(idle); if (sessionStorage.getItem('sbo_auth')) idle = setTimeout(() => { sessionStorage.removeItem('sbo_auth'); sessionStorage.setItem('sbo_msg', 'You were signed out after 15 minutes of inactivity.'); API.logout().catch(() => { }).finally(() => location.reload()) }, 9e5) };
['click', 'keydown', 'mousemove'].forEach(e => addEventListener(e, bump));
const msg = sessionStorage.getItem('sbo_msg'); if (msg) { $('#le').textContent = msg; $('#le').classList.remove('d-none'); sessionStorage.removeItem('sbo_msg') }
addEventListener('resize', () => moveInd()); document.fonts?.ready.then(() => moveInd());
icon(); boot(); bump();
