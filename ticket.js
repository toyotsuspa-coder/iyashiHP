(function () {
  var courses = {
    "80min": {
      name: "人気No.1【贅沢フルコース】足湯＆全身巡りケア（計80分）選べる足湯の香り付き♪",
      content: "ドライヘッドスパ60分＋足つぼ20分",
      fragrance: true
    },
    "70min": {
      name: "【リフトアップ＆眼精疲労ケア】（計70分）",
      content: "ドライヘッドスパ60分＋顔ツボ10分"
    },
    "90min": {
      name: "【極上寝落ちスパ★リフトアップ＆眼精疲労ケア】（計90分）",
      content: "ドライヘッドスパ80分＋顔ツボ10分"
    },
    "60min": {
      name: "【寝落ち体験】ドライヘッドスパ（60分）",
      content: "ドライヘッドスパ60分"
    },
    "120min": {
      name: "【極上プレミアム】（計120分）★ホットアイマスク付★",
      content: "ドライヘッドスパ110分＋顔ツボ10分"
    }
  };

  function formatExpiration(value) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
    if (!match) return "ご購入日より2か月間";

    var year = Number(match[1]);
    var month = Number(match[2]);
    var day = Number(match[3]);
    var date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
      return "ご購入日より2か月間";
    }
    return year + "年" + month + "月" + day + "日まで";
  }

  var params = new URLSearchParams(window.location.search);
  var code = params.get("code");
  var course = courses[params.get("course")] || courses["60min"];

  document.getElementById("ticketCode").textContent = code || "GIFT-SAMPLE";
  document.getElementById("ticketCourse").textContent = course.name;
  document.getElementById("ticketContent").textContent = course.content;
  document.getElementById("ticketExpiration").textContent = formatExpiration(params.get("exp"));
  document.getElementById("ticketFragrance").hidden = !course.fragrance;
  document.getElementById("ticketSampleNotice").hidden = Boolean(code);

  var confirmation = document.getElementById("expirationConfirmed");
  var lineLink = document.getElementById("ticketLineLink");
  var ticketMessage = document.getElementById("ticketMessage");
  var copyStatus = document.getElementById("copyStatus");
  var copyButton = document.getElementById("copyTicketMessage");
  ticketMessage.value = "ギフトコード番号：" + (code || "GIFT-SAMPLE") + "\n希望日時：〇月〇日（〇）〇時ごろ\nギフト券の予約をお願いします。";

  confirmation.addEventListener("change", function () {
    var confirmed = confirmation.checked;
    lineLink.setAttribute("aria-disabled", String(!confirmed));
    lineLink.tabIndex = confirmed ? 0 : -1;
    if (confirmed) {
      lineLink.href = lineLink.getAttribute("data-line-url");
    } else {
      lineLink.href = "#";
    }
  });

  lineLink.addEventListener("click", function (event) {
    if (!confirmation.checked) event.preventDefault();
  });

  copyButton.addEventListener("click", function () {
    if (!navigator.clipboard || !navigator.clipboard.writeText) {
      ticketMessage.focus();
      ticketMessage.select();
      copyStatus.textContent = "自動コピーできません。選択した文例をコピーしてください。";
      return;
    }
    navigator.clipboard.writeText(ticketMessage.value).then(function () {
      copyStatus.textContent = "送信文例をコピーしました。";
    }, function () {
      ticketMessage.focus();
      ticketMessage.select();
      copyStatus.textContent = "自動コピーできません。選択した文例をコピーしてください。";
    });
  });
})();
