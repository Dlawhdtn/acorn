// ===== 데이터 =====
let items = [];   // 수입/지출 내역
let rules = [];   // 고정 수입/지출 규칙
const KEY = "gagyebu-items";
const RKEY = "gagyebu-rules";

// 저장된 데이터 불러오기 (실패해도 빈 목록으로 시작)
try { items = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { items = []; }
try { rules = JSON.parse(localStorage.getItem(RKEY)) || []; } catch (e) { rules = []; }

// ===== 도구 함수 =====
const $ = (id) => document.getElementById(id);
const won = (n) => n.toLocaleString("ko-KR") + "원";
const pad = (n) => String(n).padStart(2, "0");

// 날짜 입력칸에 오늘 날짜를 기본값으로 넣기 (내 컴퓨터의 시간 기준)
const t = new Date();
$("date").value = t.getFullYear() + "-" + pad(t.getMonth() + 1) + "-" + pad(t.getDate());

// 지금 보고 있는 달 (처음에는 이번 달)
let viewYM = t.getFullYear() + "-" + pad(t.getMonth() + 1);

function moveMonth(diff) {
  let [y, m] = viewYM.split("-").map(Number);
  m += diff;
  if (m < 1) { m = 12; y--; }
  if (m > 12) { m = 1; y++; }
  viewYM = y + "-" + pad(m);
  render();
}
$("prevMonth").onclick = () => moveMonth(-1);
$("nextMonth").onclick = () => moveMonth(1);

// ===== 카테고리 =====
const CATS = {
  in: ["월급", "용돈", "부수입", "직접입력"],
  out: ["식비", "카페·간식", "교통", "주거·통신", "쇼핑", "여가", "저축", "직접입력"]
};

// 선택 목록(select)에 카테고리 채우기
function fillCats(sel, type) {
  sel.innerHTML = "";
  CATS[type].forEach(c => {
    const o = document.createElement("option");
    o.value = c;
    o.textContent = c;
    sel.appendChild(o);
  });
}

// "직접입력"을 고르면 입력칸이 나타나요
function toggleCustom(sel, input) {
  const custom = sel.value === "직접입력";
  input.style.display = custom ? "block" : "none";
  input.required = custom;
  if (!custom) input.value = "";
}

function setupCat(sel, input, typeSel) {
  fillCats(sel, typeSel.value);
  toggleCustom(sel, input);
  typeSel.addEventListener("change", () => {
    fillCats(sel, typeSel.value);
    toggleCustom(sel, input);
  });
  sel.addEventListener("change", () => {
    toggleCustom(sel, input);
    if (sel.value === "직접입력") input.focus();
  });
}

// 저장할 카테고리 이름 구하기 (직접입력이면 적은 이름, 비어 있으면 "기타")
function catValue(sel, input) {
  return sel.value === "직접입력" ? (input.value.trim() || "기타") : sel.value;
}

setupCat($("cat"), $("catCustom"), $("type"));
setupCat($("rCat"), $("rCatCustom"), $("rType"));

// ===== 저장 =====
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) {}
  try { localStorage.setItem(RKEY, JSON.stringify(rules)); } catch (e) {}
}

// ===== 고정 항목 =====

// 고정 항목 중 아직 등록되지 않은 달의 내역을 자동으로 추가
function applyRules() {
  const now = new Date();
  const today = now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate());
  let changed = false;

  rules.forEach(r => {
    let [y, m] = r.start.split("-").map(Number);
    while (true) {
      const ym = y + "-" + pad(m);
      const lastDay = new Date(y, m, 0).getDate();
      const date = ym + "-" + pad(Math.min(r.day, lastDay));
      if (date > today) break;
      if (!r.done.includes(ym)) {
        items.push({
          id: Date.now() + Math.random(),
          type: r.type,
          date: date,
          cat: r.cat,
          memo: r.memo,
          amount: r.amount,
          rid: r.id
        });
        r.done.push(ym);
        changed = true;
      }
      m++;
      if (m > 12) { m = 1; y++; }
    }
  });

  if (changed) save();
}

// 고정 항목 목록 그리기
function renderRules() {
  const ul = $("ruleList");
  ul.innerHTML = "";
  if (rules.length === 0) { ul.style.display = "none"; return; }
  ul.style.display = "block";

  rules.forEach(r => {
    const li = document.createElement("li");
    li.innerHTML =
      '<div class="info"><div></div><span></span></div>' +
      '<strong class="' + r.type + '">' + (r.type === "in" ? "+" : "−") + won(r.amount) + '</strong>' +
      '<button class="del" title="고정 항목 삭제">✕</button>';
    li.querySelector(".info div").textContent = r.memo;
    li.querySelector(".info span").textContent = "매월 " + r.day + "일 · " + (r.cat || "미분류");
    li.querySelector(".del").onclick = () => {
      rules = rules.filter(x => x.id !== r.id);   // 이미 등록된 내역은 그대로 남아요
      save();
      renderRules();
    };
    ul.appendChild(li);
  });
}

// ===== 카테고리별 지출 =====
function renderCats(monthItems) {
  const totals = {};
  monthItems.filter(i => i.type === "out").forEach(i => {
    const c = i.cat || "미분류";
    totals[c] = (totals[c] || 0) + i.amount;
  });

  const entries = Object.entries(totals).sort((a, b) => b[1] - a[1]);
  const sum = entries.reduce((s, e) => s + e[1], 0);
  const box = $("catList");
  box.innerHTML = "";
  $("catBox").style.display = entries.length ? "block" : "none";

  entries.forEach(([name, amt]) => {
    const pct = Math.round(amt / sum * 100);
    const row = document.createElement("div");
    row.innerHTML =
      '<div class="catrow"><span></span><span>' + won(amt) + ' (' + pct + '%)</span></div>' +
      '<div class="bar"><i style="width:' + pct + '%"></i></div>';
    row.querySelector("span").textContent = name;
    box.appendChild(row);
  });
}

// ===== 화면 그리기 =====
function render() {
  // 선택한 달의 내역만 골라내기
  const monthItems = items.filter(i => i.date.startsWith(viewYM));
  const [vy, vm] = viewYM.split("-");
  $("monthLabel").textContent = vy + "년 " + Number(vm) + "월";

  // 합계 계산 (선택한 달 기준)
  const sumIn = monthItems.filter(i => i.type === "in").reduce((s, i) => s + i.amount, 0);
  const sumOut = monthItems.filter(i => i.type === "out").reduce((s, i) => s + i.amount, 0);
  const total = sumIn - sumOut;
  $("sumIn").textContent = won(sumIn);
  $("sumOut").textContent = won(sumOut);
  $("sumTotal").textContent = (total < 0 ? "⚠️ " : "") + won(total);
  $("sumTotal").className = total < 0 ? "out" : "";
  renderCats(monthItems);

  // 목록 그리기 (최신 날짜가 위로)
  const list = $("list");
  list.innerHTML = "";
  if (monthItems.length === 0) {
    list.innerHTML = '<div class="empty">이 달에는 내역이 없어요.</div>';
    return;
  }

  [...monthItems].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id).forEach(item => {
    const li = document.createElement("li");
    const sign = item.type === "in" ? "+" : "−";
    li.innerHTML =
      '<div class="info"><div></div><span></span></div>' +
      '<strong class="' + item.type + '">' + sign + won(item.amount) + '</strong>' +
      '<button class="del" title="삭제">✕</button>';
    li.querySelector(".info div").textContent = (item.rid ? "🔁 " : "") + item.memo;
    li.querySelector(".info span").textContent = item.date + " · " + (item.cat || "미분류");
    li.querySelector(".del").onclick = () => {
      items = items.filter(i => i.id !== item.id);
      save();
      render();
    };
    list.appendChild(li);
  });
}

// ===== 이벤트: 내역 추가 =====
$("form").addEventListener("submit", (e) => {
  e.preventDefault();
  items.push({
    id: Date.now(),
    type: $("type").value,
    date: $("date").value,
    cat: catValue($("cat"), $("catCustom")),
    memo: $("memo").value.trim(),
    amount: Number($("amount").value)
  });
  save();
  viewYM = $("date").value.slice(0, 7);   // 추가한 내역이 있는 달로 이동
  render();
  $("memo").value = "";
  $("amount").value = "";
  $("memo").focus();
});

// ===== 이벤트: 고정 항목 추가 =====
$("ruleForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const now = new Date();
  rules.push({
    id: Date.now(),
    type: $("rType").value,
    day: Number($("rDay").value),
    cat: catValue($("rCat"), $("rCatCustom")),
    memo: $("rMemo").value.trim(),
    amount: Number($("rAmount").value),
    start: now.getFullYear() + "-" + pad(now.getMonth() + 1),
    done: []
  });
  applyRules();
  save();
  renderRules();
  render();
  $("rMemo").value = "";
  $("rAmount").value = "";
  $("rDay").value = "";
});

// ===== 시작 =====
applyRules();
renderRules();
render();