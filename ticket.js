(function () {
  var courses = {
    "80min": {
      name: "人気No.1【贅沢フルコース】足湯＆全身巡りケア（計80分）",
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
      name: "【極上プレミアム】（計120分）",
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
})();
