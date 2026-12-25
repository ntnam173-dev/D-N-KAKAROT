const APP_NAME = 'N Kafe';
const DATA_SHEET_PREFIX = 'NK_';
const SPREADSHEET_ID = '1s0XAfwRlxNJR1JY-MjLjiBhcqBCDkZ5wQSqnorl33-k';

function doGet() {
  try {
    return HtmlService.createHtmlOutputFromFile('Index')
      .setTitle(APP_NAME)
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  } catch (error) {
    const message = String(error && error.message ? error.message : error)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    return HtmlService.createHtmlOutput(
      '<h2>Không thể mở trang N Kafe</h2>' +
      '<p>Không tìm thấy file Index.html trong Apps Script project.</p>' +
      '<p>Chi tiết: ' + message + '</p>'
    ).setTitle('Lỗi N Kafe');
  }
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

function api(action, payload) {
  payload = payload || {};
  ensureDb();

  try {
    if (action === 'login') return login(payload.username, payload.password);
    if (action === 'session') return sessionInfo(payload.token);

    const user = requireSession(payload.token);
    if (action === 'dashboard') return dashboard();
    if (action === 'products') return products(payload);
    if (action === 'orders') return orders(payload);
    if (action === 'inventory') return inventory(payload);
    if (action === 'staff') return staff(payload);
    if (action === 'customers') return customers(payload);
    if (action === 'reports') return reports(payload);
    if (action === 'logout') return logout(payload.token);
    throw new Error('Hành động không hợp lệ.');
  } catch (error) {
    return { ok: false, message: error.message || 'Đã xảy ra lỗi.' };
  }
}

function ensureDb() {
  const ss = getSpreadsheet();
  const schemas = {
    [DATA_SHEET_PREFIX + 'Users']: [
      ['id','name','username','passwordHash','role','status','phone','createdAt']
    ],
    [DATA_SHEET_PREFIX + 'Products']: [
      ['id','name','category','price','cost','stock','unit','status','createdAt']
    ],
    [DATA_SHEET_PREFIX + 'Orders']: [
      ['id','number','customerId','customerName','items','subtotal','discount','tax','total','payment','status','staff','createdAt','note']
    ],
    [DATA_SHEET_PREFIX + 'Customers']: [
      ['id','name','phone','email','points','totalSpent','createdAt']
    ],
    [DATA_SHEET_PREFIX + 'InventoryLogs']: [
      ['id','productId','productName','change','reason','staff','createdAt']
    ]
  };

  Object.keys(schemas).forEach(function(name) {
    let sh = ss.getSheetByName(name);
    if (!sh) {
      sh = ss.insertSheet(name);
      sh.getRange(1, 1, 1, schemas[name][0].length).setValues(schemas[name]);
      sh.setFrozenRows(1);
    }
  });

  const users = ss.getSheetByName(DATA_SHEET_PREFIX + 'Users');
  if (users.getLastRow() === 1) {
    users.appendRow([
      'USR-001', 'Quản trị viên', 'admin', hashPassword('admin123'),
      'Admin', 'Active', '0900000001', nowIso()
    ]);
  }

  const products = ss.getSheetByName(DATA_SHEET_PREFIX + 'Products');
  if (products.getLastRow() === 1) {
    const seeds = [
      ['SP-001','Cà phê đen','Cà phê',25000,10000,50,'ly','Active',nowIso()],
      ['SP-002','Cà phê sữa','Cà phê',30000,12000,45,'ly','Active',nowIso()],
      ['SP-003','Bạc xỉu','Cà phê',35000,14000,40,'ly','Active',nowIso()],
      ['SP-004','Trà đào','Trà',40000,16000,35,'ly','Active',nowIso()],
      ['SP-005','Tách cà phê','Cà phê',20000,8000,60,'ly','Active',nowIso()],
      ['SP-006','Bánh croissant','Bánh',30000,15000,20,'cái','Active',nowIso()],
      ['SP-007','Bánh tiramisu','Bánh',45000,22000,15,'cái','Active',nowIso()],
      ['SP-008','Nước suối','Khác',10000,5000,80,'chai','Active',nowIso()]
    ];
    products.getRange(2,1,seeds.length,seeds[0].length).setValues(seeds);
  }

  const customers = ss.getSheetByName(DATA_SHEET_PREFIX + 'Customers');
  if (customers.getLastRow() === 1) {
    customers.appendRow(['KH-001','Khách lẻ','', '',0,0,nowIso()]);
  }

}

function getSpreadsheet() {
  const properties = PropertiesService.getScriptProperties();
  const configuredId = properties.getProperty('SPREADSHEET_ID');
  const id = configuredId || SPREADSHEET_ID;
  if (!id) throw new Error('Chưa cấu hình SPREADSHEET_ID trong Script Properties.');
  return SpreadsheetApp.openById(id);
}

function hashPassword(password) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, password);
  return bytes.map(function(b) {
    const hex = (b & 255).toString(16);
    return hex.length === 1 ? '0' + hex : hex;
  }).join('');
}

function nowIso() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd'T'HH:mm:ss");
}

function login(username, password) {
  const sh = getSpreadsheet().getSheetByName(DATA_SHEET_PREFIX + 'Users');
  const rows = getRows(sh);
  const user = rows.find(function(row) {
    return row.username === username && row.status !== 'Inactive';
  });
  if (!user || user.passwordHash !== hashPassword(password)) {
    return { ok: false, message: 'Sai tên đăng nhập hoặc mật khẩu.' };
  }
  const token = Utilities.getUuid();
  CacheService.getScriptCache().put('session_' + token, JSON.stringify({
    id: user.id, name: user.name, username: user.username,
    role: user.role, phone: user.phone
  }), 21600);
  return { ok: true, token: token, user: sessionInfo(token).user };
}

function sessionInfo(token) {
  const raw = token ? CacheService.getScriptCache().get('session_' + token) : null;
  if (!raw) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
  return { ok: true, user: JSON.parse(raw) };
}

function requireSession(token) {
  const result = sessionInfo(token);
  if (!result.ok) throw new Error(result.message);
  return result.user;
}

function logout(token) {
  if (token) CacheService.getScriptCache().remove('session_' + token);
  return { ok: true };
}

function getRows(sheet) {
  const values = sheet.getDataRange().getDisplayValues();
  if (values.length < 2) return [];
  const headers = values[0];
  return values.slice(1).filter(function(row) {
    return row.some(function(v) { return v !== ''; });
  }).map(function(row) {
    const obj = {};
    headers.forEach(function(header, i) { obj[header] = row[i]; });
    return obj;
  });
}

function nextId(sheet, prefix) {
  const rows = getRows(sheet);
  let max = 0;
  rows.forEach(function(row) {
    const match = String(row.id || '').match(/(\d+)$/);
    if (match) max = Math.max(max, parseInt(match[1], 10));
  });
  return prefix + '-' + String(max + 1).padStart(3, '0');
}

function dashboard() {
  const ss = getSpreadsheet();
  const orders = getRows(ss.getSheetByName(DATA_SHEET_PREFIX + 'Orders'));
  const products = getRows(ss.getSheetByName(DATA_SHEET_PREFIX + 'Products'));
  const customers = getRows(ss.getSheetByName(DATA_SHEET_PREFIX + 'Customers'));
  const today = nowIso().slice(0, 10);
  const month = today.slice(0, 7);
  const valid = orders.filter(function(o) { return o.status !== 'Cancelled'; });
  const todayOrders = valid.filter(function(o) { return o.createdAt.indexOf(today) === 0; });
  const monthOrders = valid.filter(function(o) { return o.createdAt.indexOf(month) === 0; });

  return {
    ok: true,
    data: {
      todayRevenue: sum(todayOrders, 'total'),
      monthRevenue: sum(monthOrders, 'total'),
      todayOrders: todayOrders.length,
      customerCount: customers.length - 1,
      lowStock: products.filter(function(p) { return Number(p.stock) <= 10 && p.status === 'Active'; }),
      recentOrders: valid.slice(-8).reverse(),
      topCategories: categoryTotals(valid)
    }
  };
}

function sum(rows, field) {
  return rows.reduce(function(total, row) { return total + (Number(row[field]) || 0); }, 0);
}

function categoryTotals(orders) {
  const totals = {};
  const ss = getSpreadsheet();
  const products = getRows(ss.getSheetByName(DATA_SHEET_PREFIX + 'Products'));
  const lookup = {};
  products.forEach(function(p) { lookup[p.id] = p.category; });
  orders.forEach(function(order) {
    let items = [];
    try { items = JSON.parse(order.items || '[]'); } catch (e) {}
    items.forEach(function(item) {
      const category = lookup[item.id] || 'Khác';
      totals[category] = (totals[category] || 0) + Number(item.quantity || 0) * Number(item.price || 0);
    });
  });
  return Object.keys(totals).map(function(name) {
    return { name: name, value: totals[name] };
  }).sort(function(a,b) { return b.value - a.value; }).slice(0,5);
}

function products(payload) {
  const sh = getSpreadsheet().getSheetByName(DATA_SHEET_PREFIX + 'Products');
  if (payload.action === 'save') {
    const p = payload.product || {};
    if (!p.name || !p.price) throw new Error('Vui lòng nhập tên và giá.');
    if (p.id) {
      updateRowById(sh, p.id, {
        name:p.name, category:p.category || 'Khác', price:p.price, cost:p.cost || 0,
        stock:p.stock || 0, unit:p.unit || 'ly', status:p.status || 'Active'
      });
    } else {
      sh.appendRow([nextId(sh,'SP'),p.name,p.category || 'Khác',p.price,p.cost || 0,p.stock || 0,p.unit || 'ly','Active',nowIso()]);
    }
  } else if (payload.action === 'delete') {
    deleteRowById(sh, payload.id);
  }
  return { ok:true, data:getRows(sh).reverse() };
}

function orders(payload) {
  const ss = getSpreadsheet();
  const sh = ss.getSheetByName(DATA_SHEET_PREFIX + 'Orders');
  if (payload.action === 'create') {
    const o = payload.order || {};
    if (!o.items || !o.items.length) throw new Error('Giỏ hàng đang trống.');
    const subtotal = o.items.reduce(function(n,i) { return n + Number(i.price) * Number(i.quantity); }, 0);
    const discount = Number(o.discount || 0);
    const tax = subtotal > 0 ? Math.round(subtotal * 0.08) : 0;
    const total = subtotal - discount + tax;
    const id = nextId(sh,'HD');
    const number = 'HD-' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyMMdd') + '-' + id.split('-')[1];
    sh.appendRow([
      id, number, o.customerId || '', o.customerName || 'Khách lẻ',
      JSON.stringify(o.items), subtotal, discount, tax, total,
      o.payment || 'Tiền mặt', 'Completed', o.staff || 'Admin', nowIso(), o.note || ''
    ]);

    const products = ss.getSheetByName(DATA_SHEET_PREFIX + 'Products');
    o.items.forEach(function(item) {
      const rows = getRows(products);
      const product = rows.find(function(p) { return p.id === item.id; });
      if (product) {
        updateRowById(products, item.id, { stock: Math.max(0, Number(product.stock) - Number(item.quantity)) });
        addInventoryLog(item.id, item.name, -Number(item.quantity), 'Bán hàng', o.staff || 'Admin');
      }
    });

    if (o.customerId) {
      const customers = ss.getSheetByName(DATA_SHEET_PREFIX + 'Customers');
      const customer = getRows(customers).find(function(c) { return c.id === o.customerId; });
      if (customer) updateRowById(customers, o.customerId, {
        points: Number(customer.points) + Math.floor(total / 10000),
        totalSpent: Number(customer.totalSpent) + total
      });
    }
  } else if (payload.action === 'cancel') {
    updateRowById(sh, payload.id, { status:'Cancelled' });
  } else if (payload.action === 'status') {
    updateRowById(sh, payload.id, { status:payload.status });
  }
  return { ok:true, data:getRows(sh).reverse() };
}

function inventory(payload) {
  const ss = getSpreadsheet();
  const sh = ss.getSheetByName(DATA_SHEET_PREFIX + 'InventoryLogs');
  if (payload.action === 'adjust') {
    const products = ss.getSheetByName(DATA_SHEET_PREFIX + 'Products');
    const product = getRows(products).find(function(p) { return p.id === payload.productId; });
    if (!product) throw new Error('Không tìm thấy sản phẩm.');
    const change = Number(payload.change);
    if (!change) throw new Error('Số lượng thay đổi không hợp lệ.');
    updateRowById(products, payload.productId, { stock: Math.max(0, Number(product.stock) + change) });
    addInventoryLog(payload.productId, product.name, change, payload.reason || 'Điều chỉnh kho', payload.staff || 'Admin');
  }
  return { ok:true, data:getRows(sh).reverse() };
}

function addInventoryLog(productId, productName, change, reason, staff) {
  const sh = getSpreadsheet().getSheetByName(DATA_SHEET_PREFIX + 'InventoryLogs');
  sh.appendRow([nextId(sh,'KL'),productId,productName,change,reason,staff,nowIso()]);
}

function staff(payload) {
  const sh = getSpreadsheet().getSheetByName(DATA_SHEET_PREFIX + 'Users');
  if (payload.action === 'save') {
    const s = payload.staff || {};
    if (!s.name || !s.username) throw new Error('Vui lòng nhập họ tên và tài khoản.');
    if (s.id) {
      const values = { name:s.name, username:s.username, role:s.role || 'Staff', status:s.status || 'Active', phone:s.phone || '' };
      if (s.password) values.passwordHash = hashPassword(s.password);
      updateRowById(sh, s.id, values);
    } else {
      sh.appendRow([nextId(sh,'USR'),s.name,s.username,hashPassword(s.password || '123456'),s.role || 'Staff',s.status || 'Active',s.phone || '',nowIso()]);
    }
  } else if (payload.action === 'delete') {
    updateRowById(sh, payload.id, { status:'Inactive' });
  }
  return { ok:true, data:getRows(sh).map(function(u) {
    delete u.passwordHash;
    return u;
  }) };
}

function customers(payload) {
  const sh = getSpreadsheet().getSheetByName(DATA_SHEET_PREFIX + 'Customers');
  if (payload.action === 'save') {
    const c = payload.customer || {};
    if (!c.name) throw new Error('Vui lòng nhập tên khách hàng.');
    if (c.id) {
      updateRowById(sh, c.id, { name:c.name, phone:c.phone || '', email:c.email || '' });
    } else {
      sh.appendRow([nextId(sh,'KH'),c.name,c.phone || '',c.email || '',0,0,nowIso()]);
    }
  }
  return { ok:true, data:getRows(sh) };
}

function reports(payload) {
  const ss = getSpreadsheet();
  const orders = getRows(ss.getSheetByName(DATA_SHEET_PREFIX + 'Orders')).filter(function(o) {
    return o.status !== 'Cancelled';
  });
  const from = payload.from || nowIso().slice(0,7) + '-01';
  const to = payload.to || nowIso().slice(0,10);
  const filtered = orders.filter(function(o) {
    const day = o.createdAt.slice(0,10);
    return day >= from && day <= to;
  });
  const byDay = {};
  filtered.forEach(function(o) {
    const day = o.createdAt.slice(0,10);
    byDay[day] = (byDay[day] || 0) + Number(o.total || 0);
  });
  const daily = Object.keys(byDay).sort().map(function(day) { return { day:day, value:byDay[day] }; });
  return {
    ok:true,
    data:{
      revenue:sum(filtered,'total'),
      orders:filtered.length,
      profit:sum(filtered,'subtotal') * 0.35,
      avg:filtered.length ? sum(filtered,'total') / filtered.length : 0,
      daily:daily
    }
  };
}

function updateRowById(sheet, id, changes) {
  const values = sheet.getDataRange().getDisplayValues();
  if (values.length < 2) throw new Error('Không tìm thấy dữ liệu.');
  const headers = values[0];
  const idIndex = headers.indexOf('id');
  for (let i=1;i<values.length;i++) {
    if (values[i][idIndex] === id) {
      Object.keys(changes).forEach(function(key) {
        const index = headers.indexOf(key);
        if (index >= 0) sheet.getRange(i+1,index+1).setValue(changes[key]);
      });
      return;
    }
  }
  throw new Error('Không tìm thấy bản ghi.');
}

function deleteRowById(sheet, id) {
  const values = sheet.getDataRange().getDisplayValues();
  const idIndex = values[0].indexOf('id');
  for (let i=1;i<values.length;i++) {
    if (values[i][idIndex] === id) {
      sheet.deleteRow(i+1);
      return;
    }
  }
  throw new Error('Không tìm thấy bản ghi.');
}
