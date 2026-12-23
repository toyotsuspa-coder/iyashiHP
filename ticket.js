(function () {
  'use strict';

  var sampleCode = 'V9000-GIFT002A';
  var params = new URLSearchParams(window.location.search);
  var requestedCode = params.get('code');
  var isSample = !requestedCode || !requestedCode.trim();
  var code = isSample ? sampleCode : requestedCode.trim();
  var requestedShortCode = (params.get('shortCode') || '').trim().toUpperCase();
  var displayCode = /^\d{4}A$/.test(requestedShortCode) ? requestedShortCode : (isSample ? '4827A' : '');
  var amount = parseAmount(params.get('amount'));
  if (isSample && params.get('amount') === null) amount = 9000;
  var expirationValue = params.get('exp');
  var expirationDate = parseDate(expirationValue);
  var expirationWasSpecified = expirationValue !== null && expirationValue !== '';
  var squareBookingUrl = 'https://book.squareup.com/appointments/qrmx4sel5mvql1/location/LG53TFRM3KHG9/services/NNRXAP4BYMJNEOGXGNNG35J4';
  var giftApiUrl = (params.get('api') || '').trim().replace(/\/$/, '');
  var giftUsed = false;

  var ticket = document.querySelector('.gift-ticket');
  var ticketOverlay = document.getElementById('ticketOverlay');
  var ticketCode = document.getElementById('ticketCode');
  var confirmationNumber = document.getElementById('ticketConfirmationNumber');
  var ticketCourse = document.getElementById('ticketCourse');
  var ticketExpiration = document.getElementById('ticketExpiration');
  var sampleNotice = document.getElementById('ticketSampleNotice');
  var confirmation = document.getElementById('expirationConfirmed');
  var bookingLink = document.getElementById('ticketLineLink');
  var ticketMessage = document.getElementById('ticketMessage');
  var copyButton = document.getElementById('copyTicketMessage');
  var copyStatus = document.getElementById('copyStatus');
  var ticketState = document.getElementById('ticketState');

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

  function getBlockedReason() {
    if (isSample) return '表示サンプルのため、予約・コピーはできません。';
    if (giftUsed) return 'このギフト券は使用済みです。無効になっています。';
    if (!/^V\d+-[A-Z0-9-]+A$/.test(code) || !amount) return 'ギフト券の内容を確認できないため、操作できません。';
    if (!expirationWasSpecified) return '有効期限を確認できないため、公式LINEから店舗へお問い合わせください。';
    if (!expirationDate) return '有効期限の形式を確認できないため、公式LINEから店舗へお問い合わせください。';
    if (isExpired()) return '有効期限切れのため、このチケットでは予約・コピーを行えません。';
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
    if (blockedReason) {
      ticketState.textContent = blockedReason;
    } else if (confirmation.checked) {
      ticketState.textContent = '有効期限を確認しました。予約ボタンからご予約ください。';
    } else {
      ticketState.textContent = '有効期限を確認すると、予約ボタンが有効になります。';
    }
  }

  ticketCode.textContent = code + (isSample ? '（サンプル）' : '');
  confirmationNumber.textContent = displayCode
    ? displayCode + (isSample ? '（サンプル）' : '')
    : '別途お知らせしたギフトコードをご確認ください';
  ticketCourse.textContent = amount
    ? new Intl.NumberFormat('ja-JP').format(amount) + '円（税込）分ギフト券'
    : '金額未指定のギフト券';
  ticketExpiration.textContent = expirationDate
    ? formatExpiration(expirationDate)
    : 'ご購入日より2か月間';
  sampleNotice.hidden = !isSample;
  ticketMessage.value = '【ギフトコード：' + (displayCode || code) + '】\n希望コース：（お決まりの場合）\n当日相談OK';

  renderState();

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
