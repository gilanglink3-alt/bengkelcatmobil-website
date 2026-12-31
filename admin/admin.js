(function () {
  'use strict';

  var cfg = window.SITE_SUPABASE;
  if (!cfg || !cfg.url || !cfg.key || !window.supabase) {
    document.body.textContent = 'Konfigurasi Supabase belum tersedia.';
    return;
  }

  var sb = window.supabase.createClient(cfg.url, cfg.key);
  var MAX_FILE = 5 * 1024 * 1024;
  var ALLOWED = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif' };
  var CAT_LABELS = {
    'before-after': 'Sebelum–Sesudah',
    cat: 'Pengecatan',
    body: 'Perbaikan Body',
    poles: 'Poles & Headlamp',
    bengkel: 'Bengkel',
    poster: 'Poster'
  };

  function byId(id) { return document.getElementById(id); }
  function make(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  function actionBtn(label, cls, handler) {
    var b = make('button', cls, label);
    b.type = 'button';
    b.addEventListener('click', handler);
    return b;
  }
  function setBusy(btn, busy, busyText, idleText) {
    btn.disabled = busy;
    btn.textContent = busy ? busyText : idleText;
  }
  function friendlyError(err) {
    var msg = (err && err.message) ? String(err.message) : String(err || '');
    var low = msg.toLowerCase();
    if (low.indexOf('invalid login credentials') >= 0) return 'Email atau password salah.';
    if (low.indexOf('email not confirmed') >= 0) return 'Email belum dikonfirmasi.';
    if (low.indexOf('permission denied') >= 0 || low.indexOf('row-level security') >= 0) return 'Akun ini tidak punya akses admin.';
    if (low.indexOf('rate limit') >= 0 || low.indexOf('too many') >= 0) return 'Terlalu banyak percobaan. Coba lagi sebentar.';
    return msg || 'Terjadi kesalahan. Coba lagi.';
  }

  var els = {
    authView: byId('authView'),
    appView: byId('appView'),
    loginForm: byId('loginForm'),
    loginEmail: byId('loginEmail'),
    loginPassword: byId('loginPassword'),
    loginError: byId('loginError'),
    loginBtn: byId('loginBtn'),
    adminEmail: byId('adminEmail'),
    logoutBtn: byId('logoutBtn'),
    priceList: byId('priceList'),
    galleryList: byId('galleryList'),
    addPriceBtn: byId('addPriceBtn'),
    addPhotoBtn: byId('addPhotoBtn'),
    accountEmail: byId('accountEmail'),
    passwordForm: byId('passwordForm'),
    newPassword: byId('newPassword'),
    confirmPassword: byId('confirmPassword'),
    passwordMsg: byId('passwordMsg'),
    passwordSaveBtn: byId('passwordSaveBtn'),

    waPrimary: byId('waPrimary'),
    waSecondary: byId('waSecondary'),
    contactForm: byId('contactForm'),
    contactSaveBtn: byId('contactSaveBtn'),
    contactMsg: byId('contactMsg'),

    confirmDialog: byId('confirmDialog'),
    confirmTitle: byId('confirmTitle'),
    confirmMsg: byId('confirmMsg'),
    confirmCancelBtn: byId('confirmCancelBtn'),
    confirmOkBtn: byId('confirmOkBtn'),
    priceDialog: byId('priceDialog'),
    priceForm: byId('priceForm'),
    priceDialogTitle: byId('priceDialogTitle'),
    priceId: byId('priceId'),
    priceTitle: byId('priceTitle'),
    priceText: byId('priceText'),
    priceNormalText: byId('priceNormalText'),
    priceBadge: byId('priceBadge'),
    priceNote: byId('priceNote'),
    priceDesc: byId('priceDesc'),
    priceSort: byId('priceSort'),
    priceFeatured: byId('priceFeatured'),
    priceActive: byId('priceActive'),
    priceSaveBtn: byId('priceSaveBtn'),
    pricePreview: byId('pricePreview'),
    pvBadge: byId('pvBadge'),
    pvTitle: byId('pvTitle'),
    pvMain: byId('pvMain'),
    pvUnit: byId('pvUnit'),
    pvNote: byId('pvNote'),
    pvDesc: byId('pvDesc'),
    galleryDialog: byId('galleryDialog'),
    galleryForm: byId('galleryForm'),
    galleryDialogTitle: byId('galleryDialogTitle'),
    galleryId: byId('galleryId'),
    galleryPreview: byId('galleryPreview'),
    galleryPreviewEmpty: byId('galleryPreviewEmpty'),
    galleryFile: byId('galleryFile'),
    galleryFileNote: byId('galleryFileNote'),
    galleryCategory: byId('galleryCategory'),
    gallerySort: byId('gallerySort'),
    galleryCaption: byId('galleryCaption'),
    galleryAlt: byId('galleryAlt'),
    galleryActive: byId('galleryActive'),
    gallerySaveBtn: byId('gallerySaveBtn'),
    toast: byId('toast')
  };

  var state = {
    user: null,
    prices: [],
    gallery: [],
    editingPrice: null,
    editingGallery: null,
    galleryFile: null,
    previewObjectUrl: null,
    savingPrice: false,
    savingGallery: false
  };

  var toastTimer = null;
  function toast(message, isError) {
    els.toast.textContent = message;
    els.toast.classList.toggle('is-error', !!isError);
    els.toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { els.toast.classList.remove('is-visible'); }, 3400);
  }

  /* ---------- Session & tabs ---------- */

  function handleSession(session) {
    if (!session || !session.user) {
      state.user = null;
      if (els.confirmDialog.open) els.confirmDialog.close('cancel');
      state.prices = [];
      state.gallery = [];
      if (els.priceDialog.open) els.priceDialog.close();
      if (els.galleryDialog.open) els.galleryDialog.close();
      els.appView.hidden = true;
      els.authView.hidden = false;
      return;
    }
    if (state.user && state.user.id === session.user.id) return;
    state.user = session.user;
    var email = session.user.email || '';
    els.adminEmail.textContent = email;
    els.accountEmail.textContent = email;
    els.authView.hidden = true;
    els.appView.hidden = false;
    loadContact();
    loadAll();
  }

  var tabs = Array.prototype.slice.call(document.querySelectorAll('.tab'));
  function selectTab(tab) {
    tabs.forEach(function (t) {
      var selected = t === tab;
      t.setAttribute('aria-selected', selected ? 'true' : 'false');
      t.tabIndex = selected ? 0 : -1;
      var panel = byId(t.getAttribute('aria-controls'));
      if (panel) panel.hidden = !selected;
    });
  }
  tabs.forEach(function (tab, i) {
    tab.addEventListener('click', function () { selectTab(tab); });
    tab.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      var next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      next.focus();
      selectTab(next);
    });
  });

  els.loginForm.addEventListener('submit', async function (e) {
    e.preventDefault();
    els.loginError.hidden = true;
    var email = els.loginEmail.value.trim();
    var password = els.loginPassword.value;
    if (!email || !password) {
      els.loginError.textContent = 'Email dan password wajib diisi.';
      els.loginError.hidden = false;
      return;
    }
    setBusy(els.loginBtn, true, 'Memeriksa…', 'Masuk');
    try {
      var res = await sb.auth.signInWithPassword({ email: email, password: password });
      if (res.error) throw res.error;
      els.loginForm.reset();
      handleSession(res.data.session);
    } catch (err) {
      els.loginError.textContent = friendlyError(err);
      els.loginError.hidden = false;
    } finally {
      setBusy(els.loginBtn, false, '', 'Masuk');
    }
  });

  els.logoutBtn.addEventListener('click', async function () {
    els.logoutBtn.disabled = true;
    try {
      await sb.auth.signOut();
      handleSession(null);
    } catch (err) {
      toast(friendlyError(err), true);
    } finally {
      els.logoutBtn.disabled = false;
    }
  });

  sb.auth.getSession().then(function (res) {
    handleSession(res.data && res.data.session);
  }).catch(function () {
    handleSession(null);
  });

  sb.auth.onAuthStateChange(function (event, session) {
    if (event === 'SIGNED_OUT') {
      setTimeout(function () { handleSession(null); }, 0);
    } else if (session) {
      setTimeout(function () { handleSession(session); }, 0);
    }
  });

  /* ---------- Data load ---------- */

  function loadAll() {
    clear(els.priceList);
    els.priceList.appendChild(make('p', 'empty', 'Memuat data…'));
    clear(els.galleryList);
    els.galleryList.appendChild(make('p', 'empty', 'Memuat data…'));

    return Promise.all([
      sb.from('site_prices').select('*')
        .order('sort_order', { ascending: true }).order('id', { ascending: true }),
      sb.from('site_gallery').select('*')
        .order('sort_order', { ascending: true }).order('id', { ascending: true })
    ]).then(function (results) {
      var err = results[0].error || results[1].error;
      if (err) {
        var msg = friendlyError(err);
        clear(els.priceList);
        els.priceList.appendChild(make('p', 'empty', 'Gagal memuat data: ' + msg));
        clear(els.galleryList);
        els.galleryList.appendChild(make('p', 'empty', 'Gagal memuat data: ' + msg));
        toast(msg, true);
        return;
      }
      state.prices = results[0].data || [];
      state.gallery = results[1].data || [];
      renderPrices();
      renderGallery();
    }).catch(function (err) {
      var msg = friendlyError(err);
      clear(els.priceList);
      els.priceList.appendChild(make('p', 'empty', 'Gagal memuat data: ' + msg));
      clear(els.galleryList);
      els.galleryList.appendChild(make('p', 'empty', 'Gagal memuat data: ' + msg));
      toast(msg, true);
    });
  }

  function contactMessage(text, ok) {
    els.contactMsg.textContent = text;
    els.contactMsg.classList.toggle('is-ok', !!ok);
    els.contactMsg.hidden = false;
  }

  async function loadContact() {
    var user = state.user;
    els.contactForm.reset();
    els.contactMsg.hidden = true;
    els.waPrimary.disabled = els.waSecondary.disabled = els.contactSaveBtn.disabled = true;
    try {
      var res = await sb.from('site_settings').select('wa_primary,wa_secondary').eq('id', 1).single();
      if (state.user !== user) return;
      if (res.error) throw res.error;
      els.waPrimary.value = res.data.wa_primary.replace(/^62/, '0');
      els.waSecondary.value = res.data.wa_secondary.replace(/^62/, '0');
      els.waPrimary.disabled = els.waSecondary.disabled = els.contactSaveBtn.disabled = false;
    } catch (err) { contactMessage('Nomor belum bisa dimuat. Muat ulang halaman.'); }
  }

  els.contactForm.onsubmit = async function (event) {
    event.preventDefault();
    if (els.contactSaveBtn.disabled) return;
    var numbers = [els.waPrimary, els.waSecondary].map(function (input) {
      return input.value.replace(/[\s().-]/g, '').replace(/^(0|\+62)/, '62');
    });
    var bad = numbers.findIndex(function (n) { return !/^628\d{8,11}$/.test(n); });
    if (bad !== -1) {
      contactMessage('Masukkan nomor lengkap dengan awalan 08 atau +628.');
      (bad ? els.waSecondary : els.waPrimary).focus();
      return;
    }
    els.waPrimary.disabled = els.waSecondary.disabled = true;
    setBusy(els.contactSaveBtn, true, 'Menyimpan…', 'Simpan nomor');
    try {
      var res = await sb.from('site_settings').update({wa_primary: numbers[0], wa_secondary: numbers[1], updated_at: new Date().toISOString()}).eq('id', 1).select('id').single();
      if (res.error) throw res.error;
      contactMessage('Nomor tersimpan. Muat ulang situs untuk melihat perubahan.', true);
    } catch (err) { contactMessage('Nomor belum tersimpan. Coba lagi.'); }
    finally {
      els.waPrimary.disabled = els.waSecondary.disabled = false;
      setBusy(els.contactSaveBtn, false, '', 'Simpan nomor');
    }
  };
  els.contactForm.oninput = function () { els.contactMsg.hidden = true; };

  function ask(title, message, action) {
    var dialog = els.confirmDialog;
    els.confirmTitle.textContent = title;
    els.confirmMsg.textContent = message;
    els.confirmOkBtn.textContent = action;
    dialog.returnValue = '';
    return new Promise(function (resolve) {
      dialog.onclose = function () { resolve(dialog.returnValue === 'ok'); };
      els.confirmCancelBtn.onclick = function () { dialog.close('cancel'); };
      els.confirmOkBtn.onclick = function () { dialog.close('ok'); };
      dialog.showModal();
      els.confirmCancelBtn.focus();
    });
  }

  var draftKey, initialPrice, draftFailed;
  var fields = Array.from(els.priceForm.querySelectorAll('input:not([type=hidden]),textarea'));
  function snapshot() {
    var data = {};
    fields.forEach(function (el) { data[el.id] = el.type === 'checkbox' ? el.checked : el.value; });
    return JSON.stringify(data);
  }
  function openDraft(row) {
    draftKey = 'abr:price:' + state.user.id + ':' + (row ? row.id : 'new');
    initialPrice = snapshot();
    draftFailed = false;
    byId('draftBar').hidden = true;
    try {
      var draft = JSON.parse(localStorage.getItem(draftKey));
      if (!draft) return;
      fields.forEach(function (el) {
        if (Object.prototype.hasOwnProperty.call(draft, el.id)) el[el.type === 'checkbox' ? 'checked' : 'value'] = draft[el.id];
      });
      byId('draftBar').hidden = false;
      byId('draftStatus').textContent = 'Draf dipulihkan. Belum tayang.';
    } catch (err) { draftFailed = true; }
  }
  function saveDraft() {
    var value = snapshot();
    var dirty = value !== initialPrice;
    byId('draftBar').hidden = !dirty;
    try {
      if (dirty) localStorage.setItem(draftKey, value);
      else localStorage.removeItem(draftKey);
      draftFailed = false;
      byId('draftStatus').textContent = 'Draf tersimpan di perangkat ini.';
    } catch (err) {
      draftFailed = dirty;
      byId('draftStatus').textContent = 'Draf gagal disimpan. Jangan tutup form.';
    }
  }
  els.priceForm.addEventListener('input', saveDraft);
  byId('discardDraft').onclick = async function () {
    if (state.savingPrice || !await ask('Buang draf?', 'Tulisan yang belum disimpan akan hilang. Harga di situs tetap sama.', 'Buang draf')) return;
    try { localStorage.removeItem(draftKey); } catch (err) { /* Storage may be disabled. */ }
    els.priceDialog.close();
  };

  /* ---------- Prices ---------- */

  function cleanPriceValue(value) {
    return String(value || '').trim().replace(/^(?:(?:rp\.?|normal)\s*)+/i, '').trim();
  }

  function splitPriceValue(value) {
    var text = cleanPriceValue(value);
    var m = text.match(/^(.+?)\s*(rb\.?|ribu|juta|jt|k)$/i);
    if (m) return { main: m[1], unit: m[2].replace(/\.$/, '') };
    return { main: text, unit: '' };
  }

  function nextSortOrder(list) {
    return list.reduce(function (max, row) {
      var n = parseInt(row.sort_order, 10);
      return isNaN(n) ? max : Math.max(max, n);
    }, 0) + 10;
  }

  function rowPriceText(row) {
    if (row.price_text) return row.price_text;
    return ((row.price_main || '') + ' ' + (row.price_unit || '')).trim();
  }

  function rowNormalText(row) {
    if (row.normal_text) return row.normal_text;
    if (row.normal_price) return ((row.normal_price || '') + ' ' + (row.price_unit || '')).trim();
    return '';
  }

  function updatePricePreview() {
    if (!els.pricePreview) return;
    els.pvTitle.textContent = els.priceTitle.value.trim() || 'Nama layanan';
    var badge = els.priceBadge.value.trim();
    els.pvBadge.textContent = badge;
    els.pvBadge.hidden = !badge;
    var parts = splitPriceValue(els.priceText.value);
    els.pvMain.textContent = parts.main || '0';
    els.pvUnit.textContent = parts.unit || '';
    els.pvUnit.hidden = !parts.unit;
    els.pricePreview.classList.toggle('is-featured', els.priceFeatured.checked);

    var noteVal = els.priceNote.value.trim();
    var normalVal = cleanPriceValue(els.priceNormalText.value);
    clear(els.pvNote);
    if (noteVal) els.pvNote.appendChild(document.createTextNode(noteVal));
    if (normalVal) {
      if (noteVal) els.pvNote.appendChild(document.createTextNode(' · '));
      els.pvNote.appendChild(document.createTextNode('normal '));
      els.pvNote.appendChild(make('s', '', 'Rp' + normalVal));
    }
    els.pvNote.hidden = !(noteVal || normalVal);

    var descVal = els.priceDesc.value.trim();
    els.pvDesc.textContent = descVal;
    els.pvDesc.hidden = !descVal;
  }

  function renderPrices() {
    clear(els.priceList);
    if (!state.prices.length) {
      els.priceList.appendChild(make('p', 'empty', 'Belum ada daftar harga. Klik “Tambah harga” untuk membuat kartu pertama.'));
      return;
    }
    state.prices.forEach(function (row) {
      var item = make('article', 'admin-item');
      var body = make('div', 'admin-item-body');
      var title = make('h2', 'admin-item-title', row.title);
      if (row.featured) title.appendChild(make('span', 'pill pill--featured', 'Unggulan'));
      if (!row.active) title.appendChild(make('span', 'pill pill--off', 'Nonaktif'));
      body.appendChild(title);

      var priceText = 'Rp' + cleanPriceValue(rowPriceText(row));
      var normal = cleanPriceValue(rowNormalText(row));
      if (normal) priceText += ' · normal Rp' + normal;
      body.appendChild(make('p', 'admin-item-price', priceText));

      var meta = [];
      if (row.badge) meta.push(row.badge);
      if (row.note) meta.push(row.note);
      meta.push('Urutan ' + row.sort_order);
      body.appendChild(make('p', 'admin-item-meta', meta.join(' · ')));

      item.appendChild(body);
      var actions = make('div', 'admin-item-actions');
      actions.appendChild(actionBtn('Edit', 'btn btn-ghost btn-sm', function () { openPriceDialog(row); }));
      actions.appendChild(actionBtn('Hapus', 'btn btn-danger btn-sm', function () { deletePrice(row); }));
      item.appendChild(actions);
      els.priceList.appendChild(item);
    });
  }

  function openPriceDialog(row) {
    var nextSort = nextSortOrder(state.prices);
    state.editingPrice = row || null;
    els.priceForm.reset();
    els.priceForm.querySelectorAll('details').forEach(function (d) { d.open = false; });
    els.priceId.value = row ? row.id : '';
    els.priceDialogTitle.textContent = row ? 'Edit Harga' : 'Tambah Harga';
    if (row) {
      els.priceTitle.value = row.title || '';
      els.priceText.value = rowPriceText(row);
      els.priceNormalText.value = rowNormalText(row);
      els.priceBadge.value = row.badge || '';
      els.priceNote.value = row.note || '';
      els.priceDesc.value = row.description || '';
      els.priceSort.value = row.sort_order != null ? row.sort_order : nextSort;
      els.priceFeatured.checked = !!row.featured;
      els.priceActive.checked = row.active !== false;
    } else {
      els.priceSort.value = nextSort;
      els.priceFeatured.checked = false;
      els.priceActive.checked = true;
    }
    openDraft(row);
    updatePricePreview();
    els.priceDialog.showModal();
    els.priceDialog.querySelector('.modal-body').scrollTop = 0;
    setTimeout(function () { els.priceTitle.focus(); }, 0);
  }

  els.addPriceBtn.addEventListener('click', function () { openPriceDialog(null); });

  ['input', 'change'].forEach(function (evt) {
    [els.priceTitle, els.priceText, els.priceNormalText, els.priceNote, els.priceBadge, els.priceDesc, els.priceFeatured].forEach(function (el) {
      if (el) el.addEventListener(evt, updatePricePreview);
    });
  });

  els.priceForm.addEventListener('submit', async function (e) {
    e.preventDefault();
    if (state.savingPrice) return;
    var title = els.priceTitle.value.trim();
    var priceVal = cleanPriceValue(els.priceText.value);
    if (!title) { toast('Nama layanan wajib diisi.', true); els.priceTitle.focus(); return; }
    if (!priceVal) { toast('Harga wajib diisi. Contoh: 250 rb', true); els.priceText.focus(); return; }
    var normalVal = cleanPriceValue(els.priceNormalText.value);

    var editing = state.editingPrice;
    var sortRaw = els.priceSort.value.trim();
    var sort = parseInt(sortRaw, 10);
    if (sortRaw === '' || isNaN(sort) || sort < 0) {
      sort = editing ? editing.sort_order : nextSortOrder(state.prices);
    }

    var payload = {
      sort_order: sort,
      badge: els.priceBadge.value.trim(),
      title: title,
      price_text: priceVal,
      normal_text: normalVal,
      note: els.priceNote.value.trim(),
      description: els.priceDesc.value.trim(),
      featured: els.priceFeatured.checked,
      active: els.priceActive.checked
    };

    state.savingPrice = true;
    els.priceForm.inert = true;
    setBusy(els.priceSaveBtn, true, 'Menyimpan…', 'Simpan');
    try {
      var res = editing
        ? await sb.from('site_prices').update(payload).eq('id', editing.id)
        : await sb.from('site_prices').insert(payload);
      if (res.error) throw res.error;
      try { localStorage.removeItem(draftKey); } catch (err) { draftFailed = true; }
      els.priceDialog.close();
      toast(editing ? 'Harga berhasil diperbarui.' : 'Harga berhasil ditambahkan.');
      await loadAll();
    } catch (err) {
      toast(friendlyError(err), true);
    } finally {
      state.savingPrice = false;
      els.priceForm.inert = false;
      setBusy(els.priceSaveBtn, false, '', 'Simpan');
    }
  });

  async function deletePrice(row) {
    if (!await ask('Hapus harga?', '“' + row.title + '” akan dihapus dari situs.', 'Hapus harga')) return;
    try {
      var res = await sb.from('site_prices').delete().eq('id', row.id);
      if (res.error) throw res.error;
      toast('Harga dihapus.');
      await loadAll();
    } catch (err) {
      toast(friendlyError(err), true);
    }
  }

  /* ---------- Gallery ---------- */

  function renderGallery() {
    clear(els.galleryList);
    if (!state.gallery.length) {
      els.galleryList.appendChild(make('p', 'empty', 'Belum ada foto galeri. Klik “Tambah foto” untuk mengunggah yang pertama.'));
      return;
    }
    state.gallery.forEach(function (row) {
      var card = make('article', 'gallery-card');
      var img = document.createElement('img');
      img.className = 'gallery-thumb';
      img.src = row.image_url;
      img.alt = row.alt_text || row.caption || '';
      img.loading = 'lazy';
      card.appendChild(img);

      var body = make('div', 'gallery-card-body');
      var title = make('h2', 'gallery-card-title', row.caption || '');
      body.appendChild(title);

      var meta = make('p', 'gallery-card-meta');
      meta.appendChild(make('span', 'pill', CAT_LABELS[row.category] || row.category || 'Foto'));
      meta.appendChild(document.createTextNode('Urutan ' + row.sort_order));
      if (!row.active) meta.appendChild(make('span', 'pill pill--off', 'Nonaktif'));
      body.appendChild(meta);

      var actions = make('div', 'gallery-card-actions');
      actions.appendChild(actionBtn('Edit', 'btn btn-ghost btn-sm', function () { openGalleryDialog(row); }));
      actions.appendChild(actionBtn('Hapus', 'btn btn-danger btn-sm', function () { deleteGallery(row); }));
      body.appendChild(actions);
      card.appendChild(body);
      els.galleryList.appendChild(card);
    });
  }

  function clearPreviewObjectUrl() {
    if (state.previewObjectUrl) {
      URL.revokeObjectURL(state.previewObjectUrl);
      state.previewObjectUrl = null;
    }
  }

  function showPreview(url, isObjectUrl) {
    clearPreviewObjectUrl();
    if (isObjectUrl) state.previewObjectUrl = url;
    if (url) {
      els.galleryPreview.src = url;
      els.galleryPreview.hidden = false;
      els.galleryPreviewEmpty.hidden = true;
    } else {
      els.galleryPreview.removeAttribute('src');
      els.galleryPreview.hidden = true;
      els.galleryPreviewEmpty.hidden = false;
    }
  }

  var picker = byId('categoryPicker');
  var trigger = byId('categoryTrigger');
  var options = byId('categoryOptions');
  var categorySelect = els.galleryCategory;
  function toggleCategories(open) {
    options.hidden = !open;
    trigger.setAttribute('aria-expanded', String(open));
    trigger.textContent = categorySelect.selectedOptions[0]?.textContent || 'Pilih kategori';
    Array.from(options.children).forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.value === categorySelect.value));
    });
    if (open) {
      picker.scrollIntoView({block: 'nearest'});
      (options.children[categorySelect.selectedIndex] || options.firstElementChild).focus();
    }
  }
  Array.from(categorySelect.options).forEach(function (option) {
    var button = make('button', '', option.textContent);
    button.type = 'button';
    button.value = option.value;
    button.onclick = function () {
      categorySelect.value = option.value;
      toggleCategories(false);
      trigger.focus();
    };
    options.appendChild(button);
  });
  trigger.onclick = function () { toggleCategories(options.hidden); };
  picker.onkeydown = function (event) {
    if (!['ArrowDown', 'ArrowUp', 'Escape'].includes(event.key)) return;
    if (event.key === 'Escape' && options.hidden) return;
    event.preventDefault();
    if (event.key === 'Escape') {
      toggleCategories(false);
      trigger.focus();
    } else if (options.hidden || event.target === trigger) toggleCategories(true);
    else {
      var next = event.key === 'ArrowDown' ? event.target.nextElementSibling : event.target.previousElementSibling;
      if (next) next.focus();
    }
  };
  ['click', 'focusin'].forEach(function (type) {
    document.addEventListener(type, function (event) {
      if (!options.hidden && !picker.contains(event.target)) toggleCategories(false);
    });
  });

  function openGalleryDialog(row) {
    var nextSort = nextSortOrder(state.gallery);
    state.editingGallery = row || null;
    state.galleryFile = null;
    els.galleryForm.reset();
    els.galleryForm.querySelectorAll('details').forEach(function (d) { d.open = false; });
    els.galleryId.value = row ? row.id : '';
    els.galleryDialogTitle.textContent = row ? 'Edit Foto' : 'Tambah Foto';
    els.galleryFile.value = '';
    if (row) {
      els.galleryCategory.value = row.category || 'cat';
      els.gallerySort.value = row.sort_order != null ? row.sort_order : nextSort;
      els.galleryCaption.value = row.caption || '';
      els.galleryAlt.value = row.alt_text || '';
      els.galleryActive.checked = row.active !== false;
      showPreview(row.image_url || '', false);
      els.galleryFileNote.textContent = 'Biarkan kosong kalau tidak ganti foto. JPG, PNG, WebP, atau AVIF. Maks. 5 MB.';
    } else {
      els.galleryCategory.value = 'cat';
      els.gallerySort.value = nextSort;
      els.galleryCaption.value = '';
      els.galleryAlt.value = '';
      els.galleryActive.checked = true;
      showPreview('', false);
      els.galleryFileNote.textContent = 'JPG, PNG, WebP, atau AVIF. Maks. 5 MB.';
    }
    toggleCategories(false);
    els.galleryDialog.showModal();
    setTimeout(function () { els.galleryCaption.focus(); }, 0);
  }

  els.addPhotoBtn.addEventListener('click', function () { openGalleryDialog(null); });

  els.galleryFile.addEventListener('change', function () {
    var file = els.galleryFile.files && els.galleryFile.files[0];
    if (!file) {
      state.galleryFile = null;
      if (state.editingGallery && state.editingGallery.image_url) showPreview(state.editingGallery.image_url, false);
      else showPreview('', false);
      return;
    }
    if (!ALLOWED[file.type]) {
      toast('Format foto tidak didukung. Pakai JPG, PNG, WebP, atau AVIF.', true);
      els.galleryFile.value = '';
      state.galleryFile = null;
      if (state.editingGallery && state.editingGallery.image_url) showPreview(state.editingGallery.image_url, false);
      else showPreview('', false);
      return;
    }
    if (file.size > MAX_FILE) {
      toast('Ukuran foto lebih dari 5 MB. Kompres dulu fotonya.', true);
      els.galleryFile.value = '';
      state.galleryFile = null;
      if (state.editingGallery && state.editingGallery.image_url) showPreview(state.editingGallery.image_url, false);
      else showPreview('', false);
      return;
    }
    state.galleryFile = file;
    showPreview(URL.createObjectURL(file), true);
  });

  function readImageSize(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var w = img.naturalWidth || null;
        var h = img.naturalHeight || null;
        URL.revokeObjectURL(url);
        resolve({ width: w, height: h });
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('Gambar tidak bisa dibaca.'));
      };
      img.src = url;
    });
  }

  els.galleryForm.addEventListener('submit', async function (e) {
    e.preventDefault();
    if (state.savingGallery) return;
    var editing = state.editingGallery;
    var caption = els.galleryCaption.value.trim();
    if (!caption) { toast('Keterangan foto wajib diisi.', true); els.galleryCaption.focus(); return; }
    if (!editing && !state.galleryFile) { toast('Pilih foto yang mau diunggah.', true); els.galleryFile.focus(); return; }

    var sortRaw = els.gallerySort.value.trim();
    var sort = parseInt(sortRaw, 10);
    if (sortRaw === '' || isNaN(sort) || sort < 0) {
      sort = editing ? editing.sort_order : nextSortOrder(state.gallery);
    }
    var category = els.galleryCategory.value;
    if (!CAT_LABELS[category]) category = 'cat';
    var alt = els.galleryAlt.value.trim() || caption;

    state.savingGallery = true;
    setBusy(els.gallerySaveBtn, true, 'Menyimpan…', 'Simpan');

    var uploadedPath = null;
    var saved = false;
    try {
      var imageUrl = editing ? editing.image_url : '';
      var storagePath = editing ? (editing.storage_path || '') : '';
      var width = editing ? editing.image_width : null;
      var height = editing ? editing.image_height : null;

      if (state.galleryFile) {
        var file = state.galleryFile;
        var dims = await readImageSize(file).catch(function () { return { width: null, height: null }; });
        var ext = ALLOWED[file.type] || 'jpg';
        uploadedPath = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10) + '.' + ext;
        var up = await sb.storage.from('site-gallery').upload(uploadedPath, file, {
          contentType: file.type,
          cacheControl: '31536000',
          upsert: false
        });
        if (up.error) throw up.error;
        var pub = sb.storage.from('site-gallery').getPublicUrl(uploadedPath);
        imageUrl = pub.data.publicUrl;
        storagePath = uploadedPath;
        width = dims.width;
        height = dims.height;
      }

      if (!imageUrl) throw new Error('Foto belum dipilih.');

      var payload = {
        sort_order: sort,
        category: category,
        caption: caption,
        alt_text: alt,
        image_url: imageUrl,
        storage_path: storagePath,
        image_width: width || null,
        image_height: height || null,
        active: els.galleryActive.checked
      };

      var res = editing
        ? await sb.from('site_gallery').update(payload).eq('id', editing.id)
        : await sb.from('site_gallery').insert(payload);
      if (res.error) throw res.error;
      saved = true;

      if (uploadedPath && editing && editing.storage_path && editing.storage_path !== uploadedPath) {
        try { await sb.storage.from('site-gallery').remove([editing.storage_path]); } catch (_) {}
      }

      els.galleryDialog.close();
      toast(editing ? 'Foto berhasil diperbarui.' : 'Foto berhasil ditambahkan.');
      await loadAll();
    } catch (err) {
      if (uploadedPath && !saved) {
        try { await sb.storage.from('site-gallery').remove([uploadedPath]); } catch (_) {}
      }
      toast(friendlyError(err), true);
    } finally {
      state.savingGallery = false;
      setBusy(els.gallerySaveBtn, false, '', 'Simpan');
    }
  });

  async function deleteGallery(row) {
    if (!await ask('Hapus foto?', '“' + (row.caption || 'Foto ini') + '” akan dihapus dari galeri.', 'Hapus foto')) return;
    try {
      var res = await sb.from('site_gallery').delete().eq('id', row.id);
      if (res.error) throw res.error;
      if (row.storage_path) {
        try { await sb.storage.from('site-gallery').remove([row.storage_path]); } catch (_) {}
      }
      toast('Foto dihapus.');
      await loadAll();
    } catch (err) {
      toast(friendlyError(err), true);
    }
  }

  /* ---------- Account ---------- */

  function showPasswordMsg(text, isError) {
    els.passwordMsg.textContent = text;
    els.passwordMsg.classList.toggle('is-ok', !isError);
    els.passwordMsg.hidden = false;
  }

  els.passwordForm.addEventListener('submit', async function (e) {
    e.preventDefault();
    els.passwordMsg.hidden = true;
    var p1 = els.newPassword.value;
    var p2 = els.confirmPassword.value;
    if (p1.length < 8) {
      showPasswordMsg('Password baru minimal 8 karakter.', true);
      els.newPassword.focus();
      return;
    }
    if (p1 !== p2) {
      showPasswordMsg('Ulangan password tidak sama.', true);
      els.confirmPassword.focus();
      return;
    }
    setBusy(els.passwordSaveBtn, true, 'Menyimpan…', 'Ganti password');
    try {
      var res = await sb.auth.updateUser({ password: p1 });
      if (res.error) throw res.error;
      els.passwordForm.reset();
      showPasswordMsg('Password berhasil diganti. Gunakan password baru saat login berikutnya.', false);
      toast('Password berhasil diganti.');
    } catch (err) {
      showPasswordMsg(friendlyError(err), true);
    } finally {
      setBusy(els.passwordSaveBtn, false, '', 'Ganti password');
    }
  });

  /* ---------- Dialog close wiring ---------- */

  Array.prototype.slice.call(document.querySelectorAll('[data-close]')).forEach(function (btn) {
    btn.addEventListener('click', function () {
      var dialog = byId(btn.getAttribute('data-close'));
      if (dialog && dialog.open) closeEditor(dialog);
    });
  });

  [els.priceDialog, els.galleryDialog].forEach(function (dialog) {
    dialog.addEventListener('cancel', function (e) {
      e.preventDefault();
      closeEditor(dialog);
    });
  });

  els.priceDialog.addEventListener('close', function () {
    state.editingPrice = null;
  });

  els.galleryDialog.addEventListener('close', function () {
    clearPreviewObjectUrl();
    state.editingGallery = null;
    state.galleryFile = null;
  });
  async function closeEditor(dialog) {
    if (dialog === els.galleryDialog && !options.hidden) {
      toggleCategories(false);
      trigger.focus();
      return;
    }
    if (state.savingPrice || state.savingGallery) return;
    if (dialog === els.priceDialog && snapshot() !== initialPrice) {
      saveDraft();
      if (draftFailed) {
        if (!await ask('Tutup tanpa menyimpan?', 'Browser tidak bisa menyimpan draf. Tulisanmu akan hilang.', 'Tutup saja')) return;
      } else toast('Draf tersimpan. Buka lagi harga yang sama untuk melanjutkan.');
    }
    if (dialog === els.galleryDialog && (state.galleryFile || els.galleryCaption.value !== ((state.editingGallery || {}).caption || ''))) {
      if (!await ask('Tutup galeri?', 'Perubahan foto dan keterangan belum disimpan.', 'Buang perubahan')) return;
    }
    dialog.close();
  }
})();
