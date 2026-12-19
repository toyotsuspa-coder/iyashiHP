(function () {
  'use strict';

  var sampleCode = 'V9000-GIFT002A';
  var params = new URLSearchParams(window.location.search);
  var requestedCode = params.get('code');
  var isSample = !requestedCode || !requestedCode.trim();
  var code = isSample ? sampleCode : requestedCode.trim();
  var amount = parseAmount(params.get('amount'));
  if (isSample && params.get('amount') === null) amount = 9000;
  var expirationValue = params.get('exp');
  var expirationDate = parseDate(expirationValue);
  var expirationWasSpecified = expirationValue !== null && expirationValue !== '';
  var storageKey = 'iyashi_gift_used_' + code;
  var usedRecord = null;
  var storageError = false;
  var sharedStatusSyncPending = false;
  var squareBookingUrl = 'https://book.squareup.com/appointments/qrmx4sel5mvql1/location/LG53TFRM3KHG9/services/NNRXAP4BYMJNEOGXGNNG35J4';

  var ticket = document.querySelector('.gift-ticket');
  var ticketOverlay = document.getElementById('ticketOverlay');
  var ticketCode = document.getElementById('ticketCode');
  var ticketCourse = document.getElementById('ticketCourse');
  var ticketExpiration = document.getElementById('ticketExpiration');
  var sampleNotice = document.getElementById('ticketSampleNotice');
  var usedStatus = document.getElementById('ticketUsedStatus');
  var confirmation = document.getElementById('expirationConfirmed');
  var bookingLink = document.getElementById('ticketLineLink');
  var ticketMessage = document.getElementById('ticketMessage');
  var copyButton = document.getElementById('copyTicketMessage');
  var copyStatus = document.getElementById('copyStatus');
  var useButton = document.getElementById('markTicketUsed');
  var ticketState = document.getElementById('ticketState');
  var useDialog = document.getElementById('ticketUseDialog');
  var useWarningStep = document.getElementById('ticketUseWarningStep');
  var useConfirmStep = document.getElementById('ticketUseConfirmStep');
  var continueUseButton = document.getElementById('continueTicketUse');
  var confirmUseButton = document.getElementById('confirmTicketUse');
  var GIFT_API_BASE = (window.IYASHI_GIFT_API_BASE || '').replace(/\/$/, '');
  var statusChannel = null;
  if ('BroadcastChannel' in window) {
    statusChannel = new BroadcastChannel('iyashi-gift-status');
  }

  function refreshSharedUsedStatus() {
    if (!GIFT_API_BASE || isSample) return;
    fetch(GIFT_API_BASE + '/api/gift/status?type=gift&codes=' + encodeURIComponent(code))
      .then(function (response) {
        if (!response.ok) throw new Error('status');
        return response.json();
      })
      .then(function (data) {
        var shared = data && data.statuses && data.statuses[code];
        if (shared && shared.usedAt) {
          usedRecord = shared;
          try {
            window.localStorage.setItem(storageKey, JSON.stringify(shared));
          } catch (_) {}
          renderState();
        } else if (usedRecord && !sharedStatusSyncPending) {
          sharedStatusSyncPending = true;
          broadcastUsedStatus('gift', usedRecord.usedAt).then(function () {
            sharedStatusSyncPending = false;
          });
        }
      })
      .catch(function () {});
  }

  function broadcastUsedStatus(type, usedAt) {
    if (statusChannel) {
      statusChannel.postMessage({ code: code, type: type, usedAt: usedAt });
    }

    if (!GIFT_API_BASE) {
      ticketState.textContent = '使用済みにしましたが、端末間の共有は未設定です。この端末の状態のみ保存されています。';
      return Promise.resolve(false);
    }
    return fetch(GIFT_API_BASE + '/api/gift/status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: code, type: type, usedAt: usedAt })
    }).then(function (response) {
      if (!response.ok) throw new Error('status');
      return true;
    }).catch(function () {
      ticketState.textContent = '使用済みにしましたが、共有台帳へ同期できませんでした。この端末の状態のみ保存されています。';
      return false;
    });
  }

  function parseAmount(value) {
    if (!value || !/^\d+$/.test(value)) return null;
    var parsed = Number(value);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
  }

  function parseDate(value) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
    if (!match) return null;

    var year = Number(match[1]);
    var month = Number(match[2]);
    var day = Number(match[3]);
    var date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year ||
        date.getUTCMonth() !== month - 1 ||
        date.getUTCDate() !== day) {
      return null;
    }
    return value;
  }

  function formatExpiration(value) {
    var parts = value.split('-');
    return Number(parts[0]) + '年' + Number(parts[1]) + '月' + Number(parts[2]) + '日まで';
  }

  function getTodayInJapan() {
    var parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Tokyo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(new Date());
    var values = {};
    parts.forEach(function (part) {
      values[part.type] = part.value;
    });
    return values.year + '-' + values.month + '-' + values.day;
  }

  function isExpired() {
    return Boolean(expirationDate && getTodayInJapan() > expirationDate);
  }

  function formatUsageDate(value) {
    return new Intl.DateTimeFormat('ja-JP', {
      timeZone: 'Asia/Tokyo',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).format(new Date(value));
  }

  function readUsedRecord() {
    if (isSample) return null;
    try {
      var stored = window.localStorage.getItem(storageKey);
      if (!stored) return null;
      var record = JSON.parse(stored);
      if (!record || typeof record.usedAt !== 'string' || !Number.isFinite(Date.parse(record.usedAt))) {
        storageError = true;
        return null;
      }
      return record;
    } catch (error) {
      storageError = true;
      return null;
    }
  }

  function getBlockedReason() {
    if (isSample) return '表示サンプルのため、予約・コピー・使用済み操作はできません。';
    if (!amount) return 'ギフト券の金額を確認できないため、操作できません。';
    if (!expirationWasSpecified) return '有効期限を確認できないため、公式LINEから店舗へお問い合わせください。';
    if (!expirationDate) return '有効期限の形式を確認できないため、公式LINEから店舗へお問い合わせください。';
    if (isExpired()) return '有効期限切れのため、このチケットでは予約・コピー・使用済み操作を行えません。';
    if (storageError) return 'この端末の使用済み状態を確認できないため、操作できません。公式LINEから店舗へお問い合わせください。';
    if (usedRecord) return 'このチケットは使用済みです。';
    return '';
  }

  function renderState() {
    var expired = isExpired();
    var blockedReason = getBlockedReason();
    var available = !blockedReason;
    var canBook = available && confirmation.checked;

    ticket.classList.toggle('is-expired', expired);
    ticketOverlay.hidden = !expired;
    confirmation.disabled = !available;
    if (!available) confirmation.checked = false;

    bookingLink.setAttribute('aria-disabled', String(!canBook));
    bookingLink.tabIndex = canBook ? 0 : -1;
    if (canBook) {
      bookingLink.href = squareBookingUrl;
    } else {
      bookingLink.removeAttribute('href');
    }

    ticketMessage.disabled = !available;
    copyButton.disabled = !available;
    useButton.disabled = !available;
    useButton.textContent = usedRecord ? '使用済みです' : 'このチケットを使用済みにする';

    usedStatus.hidden = !usedRecord;
    if (usedRecord) {
      usedStatus.textContent = '使用済み（' + formatUsageDate(usedRecord.usedAt) + '）';
    }

    if (blockedReason) {
      ticketState.textContent = blockedReason;
    } else if (confirmation.checked) {
      ticketState.textContent = '有効期限を確認しました。予約ボタンからご予約ください。';
    } else {
      ticketState.textContent = '有効期限を確認すると、予約ボタンが有効になります。';
    }
  }

  ticketCode.textContent = code + (isSample ? '（サンプル）' : '');
  ticketCourse.textContent = amount
    ? new Intl.NumberFormat('ja-JP').format(amount) + '円（税込）分ギフトチケット'
    : '金額未指定のギフトチケット';
  ticketExpiration.textContent = expirationDate
    ? formatExpiration(expirationDate)
    : 'ご購入日より2か月間';
  sampleNotice.hidden = !isSample;
  ticketMessage.value = '【ギフト＋' + code + '】\n希望コース：（お決まりの場合）\n当日相談OK';

  usedRecord = readUsedRecord();
  renderState();
  refreshSharedUsedStatus();
  window.setInterval(refreshSharedUsedStatus, 10000);

  confirmation.addEventListener('change', renderState);

  bookingLink.addEventListener('click', function (event) {
    if (!confirmation.checked || getBlockedReason()) {
      event.preventDefault();
      renderState();
    }
  });

  copyButton.addEventListener('click', function () {
    if (getBlockedReason()) {
      renderState();
      return;
    }

    if (!navigator.clipboard || !navigator.clipboard.writeText) {
      ticketMessage.focus();
      ticketMessage.select();
      copyStatus.textContent = '自動コピーに対応していません。選択した文例をコピーしてください。';
      return;
    }

    navigator.clipboard.writeText(ticketMessage.value).then(function () {
      copyStatus.textContent = '備考欄の文例をコピーしました。';
    }, function () {
      ticketMessage.focus();
      ticketMessage.select();
      copyStatus.textContent = '自動コピーできません。選択した文例をコピーしてください。';
    });
  });

  useButton.addEventListener('click', function () {
    if (getBlockedReason()) {
      renderState();
      return;
    }
    if (typeof useDialog.showModal !== 'function') {
      ticketState.textContent = '確認画面を表示できないため、使用済み操作を行えません。別のブラウザーでお試しください。';
      return;
    }
    useWarningStep.hidden = false;
    useConfirmStep.hidden = true;
    useDialog.showModal();
  });

  document.getElementById('cancelTicketUse').addEventListener('click', function () {
    useDialog.close();
  });

  continueUseButton.addEventListener('click', function () {
    if (getBlockedReason()) {
      useDialog.close();
      renderState();
      return;
    }
    useWarningStep.hidden = true;
    useConfirmStep.hidden = false;
    confirmUseButton.focus();
  });

  document.getElementById('cancelTicketUseConfirm').addEventListener('click', function () {
    useWarningStep.hidden = false;
    useConfirmStep.hidden = true;
    continueUseButton.focus();
  });

  confirmUseButton.addEventListener('click', function () {
    if (getBlockedReason()) {
      useDialog.close();
      renderState();
      return;
    }
    try {
      var stored = window.localStorage.getItem(storageKey);
      if (stored) {
        usedRecord = readUsedRecord();
        useDialog.close();
        renderState();
        return;
      }
      usedRecord = { usedAt: new Date().toISOString() };
      window.localStorage.setItem(storageKey, JSON.stringify(usedRecord));
    } catch (error) {
      usedRecord = null;
      storageError = true;
      useDialog.close();
      renderState();
      return;
    }
    useDialog.close();
    renderState();
    broadcastUsedStatus('gift', usedRecord.usedAt);
  });

  window.addEventListener('storage', function (event) {
    if (event.key !== storageKey) return;
    storageError = false;
    usedRecord = readUsedRecord();
    if (usedRecord && useDialog.open) useDialog.close();
    renderState();
  });

  if (statusChannel) {
    statusChannel.addEventListener('message', function (event) {
      if (!event.data || event.data.code !== code || event.data.type !== 'gift') return;
      usedRecord = { usedAt: event.data.usedAt };
      renderState();
    });
  }

  if (expirationDate) {
    var now = new Date();
    var todayParts = getTodayInJapan().split('-').map(Number);
    var nextMidnightUtc = Date.UTC(todayParts[0], todayParts[1] - 1, todayParts[2] + 1) - 9 * 60 * 60 * 1000;
    var delay = Math.max(1000, nextMidnightUtc - now.getTime() + 50);
    window.setTimeout(function refreshAtJapanMidnight() {
      renderState();
      window.setTimeout(refreshAtJapanMidnight, 24 * 60 * 60 * 1000);
    }, delay);
  }
})();
