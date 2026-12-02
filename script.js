// ===== Supabase 연결 =====
// Supabase 대시보드 → Project Settings → API 에서 복사해 아래에 붙여 넣으세요
const SUPABASE_URL = "https://swkcwlebmizpvurgvehg.supabase.co";   // Project URL
const SUPABASE_KEY = "sb_publishable_02tTMg4AyEwMEZfDITXG-g_00t3WnEW";               // anon(publishable) 키
const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ===== 데이터 =====
let items = [];   // 수입/지출 내역 (Supabase transactions 테이블에서 불러와요)
let rules = [];   // 고정 수입/지출 규칙 (아직은 브라우저에 저장해요)
let loading = false;   // 내역을 불러오는 중이면 true
const RKEY = "gagyebu-rules";

// 저장된 고정 항목 불러오기 (실패해도 빈 목록으로 시작)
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
// 고정 항목 규칙만 브라우저에 저장해요 (내역은 Supabase에 저장돼요)
function save() {
  try { localStorage.setItem(RKEY, JSON.stringify(rules)); } catch (e) {}
}

// ===== 버튼 잠그기 =====
// 저장하는 동안 버튼을 잠그고 글자를 "저장 중..."으로 바꿨다가,
// 끝나면(성공하든 실패하든) 원래대로 돌려놔요
async function withSaving(btn, work) {
  const label = btn.textContent;   // 원래 글자 기억해 두기
  btn.disabled = true;
  btn.textContent = "저장 중...";
  try {
    await work();
  } finally {
    btn.disabled = false;
    btn.textContent = label;
  }
}

// ===== Supabase에서 내역 불러오기 =====
async function loadItems() {
  loading = true;   // 불러오는 동안 목록에 "불러오는 중"을 보여줘요
  render();

  try {
    const { data, error } = await db
      .from("transactions")
      .select("id, date, type, category, description, amount, created_at")
      .order("date", { ascending: false })
      .order("created_at", { ascending: false });

    if (error) {
      alert("내역 불러오기 실패: " + error.message);
      return;
    }

    // 테이블 컬럼 이름을 화면 코드가 쓰는 이름으로 바꿔 담아요 (description → memo, category → cat)
    items = data.map(r => ({
      id: r.id,
      type: r.type,
      date: r.date,
      cat: r.category,
      memo: r.description,
      amount: r.amount,
      created: r.created_at
    }));
  } finally {
    loading = false;   // 성공하든 실패하든 "불러오는 중"은 숨겨요
    render();
  }
}

// 로그아웃하면 화면의 내역을 비워요
function clearItems() {
  items = [];
  loading = false;
  render();
}

// ===== Supabase에서 내역 지우기 =====

// 내역 하나 지우기 (그 내역의 id로 지워요)
async function deleteItem(id) {
  const { error } = await db.from("transactions").delete().eq("id", id);
  if (error) {
    alert("내역 삭제 실패: " + error.message);
    return;
  }
  await loadItems();   // 지운 뒤 다시 불러오기
}

// 전체 지우기 (로그인한 사용자의 내역만 지워요)
async function deleteAllItems() {
  if (!currentUserId) {
    alert("로그인이 필요해요.");
    return;
  }
  if (items.length === 0) {
    alert("지울 내역이 없어요.");
    return;
  }
  if (!confirm("내 모든 내역을 지울까요? 되돌릴 수 없어요.")) return;

  const { error } = await db.from("transactions").delete().eq("user_id", currentUserId);
  if (error) {
    alert("전체 삭제 실패: " + error.message);
    return;
  }
  await loadItems();   // 지운 뒤 다시 불러오기
}

// ===== 고정 항목 =====

// 고정 항목 중 아직 등록되지 않은 달의 내역을 Supabase에 자동으로 추가
async function applyRules() {
  const now = new Date();
  const today = now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate());
  const newRows = [];   // Supabase에 넣을 내역
  const marks = [];     // 등록 완료로 표시할 [규칙, 년-월]

  rules.forEach(r => {
    let [y, m] = r.start.split("-").map(Number);
    while (true) {
      const ym = y + "-" + pad(m);
      const lastDay = new Date(y, m, 0).getDate();
      const date = ym + "-" + pad(Math.min(r.day, lastDay));
      if (date > today) break;
      if (!r.done.includes(ym)) {
        newRows.push({
          date: date,
          type: r.type,
          category: r.cat || "기타",
          description: r.memo,
          amount: r.amount
        });
        marks.push([r, ym]);
      }
      m++;
      if (m > 12) { m = 1; y++; }
    }
  });

  if (newRows.length === 0) return;

  const { error } = await db.from("transactions").insert(newRows);
  if (error) {
    alert("고정 항목 등록 실패: " + error.message);
    return;   // 실패하면 등록 완료로 표시하지 않아서 다음에 다시 시도해요
  }

  marks.forEach(([r, ym]) => r.done.push(ym));
  save();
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

  // 목록 그리기 (최신 날짜가 위로, 같은 날짜는 나중에 추가한 게 위로)
  const list = $("list");
  list.innerHTML = "";

  // 불러오는 중에는 "내역이 없어요" 대신 불러오는 중이라고 보여줘요
  if (loading) {
    list.innerHTML = '<div class="empty">⏳ 불러오는 중...</div>';
    return;
  }

  if (monthItems.length === 0) {
    list.innerHTML = '<div class="empty">이 달에는 내역이 없어요.</div>';
    return;
  }

  [...monthItems].sort((a, b) => b.date.localeCompare(a.date) || b.created.localeCompare(a.created)).forEach(item => {
    const li = document.createElement("li");
    const sign = item.type === "in" ? "+" : "−";
    li.innerHTML =
      '<div class="info"><div></div><span></span></div>' +
      '<strong class="' + item.type + '">' + sign + won(item.amount) + '</strong>' +
      '<button class="del" title="삭제">✕</button>';
    li.querySelector(".info div").textContent = item.memo; // 안전하게 텍스트로 넣기
    li.querySelector(".info span").textContent = item.date + " · " + (item.cat || "미분류");
    li.querySelector(".del").onclick = () => deleteItem(item.id);
    list.appendChild(li);
  });
}

// ===== 이벤트: 내역 추가 =====
$("form").addEventListener("submit", async (e) => {
  e.preventDefault();

  // 저장하는 동안 "추가하기" 버튼을 잠그고 "저장 중..."으로 바꿔요
  await withSaving($("form").querySelector(".add"), async () => {
    try {
      // user_id는 Supabase가 로그인한 사용자 id로 자동으로 채워요
      const { error } = await db.from("transactions").insert({
        date: $("date").value,
        type: $("type").value,
        category: catValue($("cat"), $("catCustom")),
        description: $("memo").value.trim(),
        amount: Number($("amount").value)
      });

      if (error) {
        alert("내역 추가 실패: " + error.message);
        return;
      }

      viewYM = $("date").value.slice(0, 7);   // 추가한 내역이 있는 달로 이동
      await loadItems();                      // 추가한 뒤 다시 불러오기
      $("memo").value = "";
      $("amount").value = "";
      $("memo").focus();
    } catch (err) {
      alert("내역 추가 실패: " + err.message);   // 인터넷 문제 등 예상 못 한 에러
    }
  });
});

// ===== 이벤트: 고정 항목 추가 =====
$("ruleForm").addEventListener("submit", async (e) => {
  e.preventDefault();

  // 고정 항목도 Supabase에 내역을 저장하므로 같은 방식으로 버튼을 잠가요
  await withSaving($("ruleForm").querySelector(".add"), async () => {
    try {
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
      save();
      renderRules();
      await applyRules();
      await loadItems();
      $("rMemo").value = "";
      $("rAmount").value = "";
      $("rDay").value = "";
    } catch (err) {
      alert("고정 항목 추가 실패: " + err.message);
    }
  });
});

// ===== 이벤트: 전체 지우기 =====
$("clearAll").onclick = deleteAllItems;

// ===== 시작 =====
renderRules();
render();

// ===== 로그인 / 회원가입 =====
// 로그인 상태에 따라 화면을 바꿔요 (로그인 전: 로그인 화면, 로그인 후: 가계부 화면)
function showAuth(session) {
  $("authBox").style.display = session ? "none" : "block";
  $("app").style.display = session ? "block" : "none";
  if (session) $("userEmail").textContent = session.user.email;
}

// 로그인하면 고정 항목을 등록하고 내 내역을 불러와요
async function startApp() {
  await applyRules();
  await loadItems();
}

// 페이지를 열 때, 로그인할 때, 로그아웃할 때마다 실행돼요
// 로그인 정보는 브라우저에 저장돼서 새로고침해도 로그인이 유지돼요
let currentUserId = null;
db.auth.onAuthStateChange((event, session) => {
  showAuth(session);

  const uid = session ? session.user.id : null;
  if (uid === currentUserId) return;   // 같은 사용자면 다시 불러오지 않아요
  currentUserId = uid;

  if (uid) {
    loading = true;            // 화면이 먼저 뜨는 순간부터 "불러오는 중"으로 보여줘요
    render();
    setTimeout(startApp, 0);   // 로그인: 내 내역 불러오기
  } else {
    clearItems();              // 로그아웃: 화면의 내역 비우기
  }
});

// 로그인
$("authForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const { error } = await db.auth.signInWithPassword({
    email: $("email").value.trim(),
    password: $("password").value
  });
  $("authMsg").textContent = error ? "로그인 실패: 이메일이나 비밀번호를 확인해 주세요." : "";
});

// 회원가입
$("signupBtn").onclick = async () => {
  const email = $("email").value.trim();
  const password = $("password").value;
  if (!email || password.length < 6) {
    $("authMsg").textContent = "이메일과 6자 이상의 비밀번호를 입력해 주세요.";
    return;
  }
  const { data, error } = await db.auth.signUp({ email, password });
  if (error) {
    $("authMsg").textContent = "가입 실패: " + error.message;
  } else if (!data.session) {
    $("authMsg").textContent = "가입 완료! 이메일로 온 확인 링크를 누른 뒤 로그인해 주세요.";
  }
};

// 로그아웃
$("logoutBtn").onclick = () => db.auth.signOut();