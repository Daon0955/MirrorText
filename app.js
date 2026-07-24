const STORAGE_KEY = "mirrorTextState";

const state = loadState();

const routes = [...document.querySelectorAll(".page")];
const userBadge = document.querySelector("#userBadge");
const authButton = document.querySelector("#authButton");
const tokenCount = document.querySelector("#tokenCount");
const tokenCostCount = document.querySelector("#tokenCostCount");
const chargeTokenCount = document.querySelector("#chargeTokenCount");
const engineBadge = document.querySelector("#engineBadge");
const toast = document.querySelector("#toast");

document.addEventListener("click", (event) => {
  const routeButton = event.target.closest("[data-route]");
  if (routeButton) {
    navigate(routeButton.dataset.route);
  }

  const chargeButton = event.target.closest("[data-charge]");
  if (chargeButton) {
    state.tokens += Number(chargeButton.dataset.charge);
    saveState();
    renderHeader();
    showToast(`${chargeButton.dataset.charge} 토큰이 충전되었습니다.`);
  }
});

document.querySelector("#signupForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = document.querySelector("#signupName").value.trim();
  const email = document.querySelector("#signupEmail").value.trim();
  state.user = { name, email };
  state.tokens = Math.max(state.tokens, 30);
  saveState();
  renderHeader();
  navigate("app");
  showToast("회원 가입이 완료되었습니다. 데모 토큰 30개가 지급되었습니다.");
});

document.querySelector("#loginForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const email = document.querySelector("#loginEmail").value.trim();
  state.user = { name: email.split("@")[0] || "사용자", email };
  saveState();
  renderHeader();
  navigate("app");
  showToast("로그인되었습니다.");
});

authButton.addEventListener("click", (event) => {
  if (!state.user) return;
  event.preventDefault();
  state.user = null;
  saveState();
  renderHeader();
  navigate("home");
  showToast("로그아웃되었습니다.");
});

document.querySelector("#settingsForm").addEventListener("submit", (event) => {
  event.preventDefault();
  showToast("MVP에서는 MirrorText 기본 AI를 사용합니다.");
});

document.querySelector("#styleForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const text = document.querySelector("#sourceText").value.trim();
  if (text.length < 100) {
    showToast("문체 분석을 위해 최소 100자 이상 입력하세요.");
    return;
  }

  state.profile = analyzeStyle(text);
  saveState();
  renderProfile();
  showToast("문체 프로필이 생성되었습니다.");
});

document.querySelector("#essayForm").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!state.profile) {
    showToast("먼저 문체 분석을 진행하세요.");
    return;
  }
  if (state.tokens < 12) {
    showToast("토큰이 부족합니다. 토큰 충전 화면에서 충전하세요.");
    navigate("charge");
    return;
  }

  const role = document.querySelector("#roleInput").value.trim() || "지원 직무";
  const company = document.querySelector("#companyInput").value.trim() || "지원 회사";
  const existingEssay = document.querySelector("#existingEssayInput").value.trim();
  const keywords = document.querySelector("#keywordInput").value.trim() || "경험, 성장, 협업";
  const model = "mirror-basic";

  const essay = generateEssay(role, company, keywords, state.profile, model, existingEssay);
  const score = calculateHumanScore(essay, state.profile);

  state.tokens -= 12;
  document.querySelector("#essayOutput").value = essay;
  document.querySelector("#humanScore").textContent = `${score}%`;
  document.querySelector("#humanScoreBar").style.width = `${score}%`;
  saveState();
  renderHeader();
  showToast(`${getModelLabel(model)}로 자소서 초안이 생성되었습니다.`);
});

document.querySelector("#saveEssayButton").addEventListener("click", () => {
  const content = document.querySelector("#essayOutput").value.trim();
  if (!content) {
    showToast("저장할 자소서가 없습니다.");
    return;
  }
  state.essays.unshift({
    id: crypto.randomUUID(),
    content,
    createdAt: new Date().toLocaleString("ko-KR"),
  });
  saveState();
  renderArchive();
  showToast("보관함에 저장되었습니다.");
});

document.querySelector("#copyEssayButton").addEventListener("click", async () => {
  const content = document.querySelector("#essayOutput").value.trim();
  if (!content) {
    showToast("복사할 내용이 없습니다.");
    return;
  }
  await navigator.clipboard.writeText(content);
  showToast("클립보드에 복사되었습니다.");
});

document.querySelector("#clearArchiveButton").addEventListener("click", () => {
  state.essays = [];
  saveState();
  renderArchive();
  showToast("보관함을 비웠습니다.");
});

function navigate(route) {
  if (route === "app" && !state.user) {
    showToast("로그인 후 사용할 수 있습니다.");
    route = "login";
  }
  routes.forEach((page) => page.classList.toggle("active", page.id === route));
  if (route === "archive") renderArchive();
  if (route === "settings") renderSettings();
}

function loadState() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) {
    return { user: null, tokens: 0, profile: null, essays: [], settings: {} };
  }
  const parsed = JSON.parse(saved);
  return {
    user: null,
    tokens: 0,
    profile: null,
    essays: [],
    settings: {},
    ...parsed,
    settings: parsed.settings || {},
  };
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function analyzeStyle(text) {
  const sentences = text.split(/[.!?。！？\n]+/).map((sentence) => sentence.trim()).filter(Boolean);
  const words = text.match(/[가-힣A-Za-z0-9]+/g) || [];
  const endings = sentences.map((sentence) => sentence.slice(-3)).filter(Boolean);
  const frequentWords = topItems(words.filter((word) => word.length > 1), 6);
  const frequentEndings = topItems(endings, 4);
  const averageLength = Math.round(sentences.reduce((sum, sentence) => sum + sentence.length, 0) / Math.max(sentences.length, 1));
  const tone = detectTone(text);

  return { averageLength, tone, frequentWords, frequentEndings, sample: sentences.slice(0, 2).join(" ") };
}

function topItems(items, limit) {
  const counts = items.reduce((map, item) => map.set(item, (map.get(item) || 0) + 1), new Map());
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([item]) => item);
}

function detectTone(text) {
  if (/(습니다|합니다|되었습니다|했습니다)/.test(text)) return "격식 있고 설명적인 어조";
  if (/(했다|된다|이다|였다)/.test(text)) return "담백하고 보고서에 가까운 어조";
  if (/(해요|했어요|이에요|예요)/.test(text)) return "부드럽고 대화체에 가까운 어조";
  return "간결하고 중립적인 어조";
}

function renderProfile() {
  const target = document.querySelector("#profileSummary");
  if (!state.profile) {
    target.textContent = "아직 분석된 문체 프로필이 없습니다.";
    return;
  }
  target.textContent = [
    `추출된 어조: ${state.profile.tone}`,
    `평균 문장 길이: 약 ${state.profile.averageLength}자`,
    `자주 쓰는 단어: ${state.profile.frequentWords.join(", ") || "부족함"}`,
    `자주 쓰는 어미: ${state.profile.frequentEndings.join(", ") || "부족함"}`,
    `샘플 문장: ${state.profile.sample}`,
  ].join("\n");
}

function generateEssay(role, company, keywords, profile, model, existingEssay) {
  const words = profile.frequentWords.slice(0, 3).join(", ") || "경험";
  const ending = profile.frequentEndings[0] || "습니다";
  const modelNote = "MirrorText 기본 AI";
  if (existingEssay) {
    return `[${modelNote} 기반 재작성 초안]\n\n기존 자소서의 핵심 내용은 유지하되, 이전 글에서 분석한 ${profile.tone}와 자주 쓰는 표현(${words})을 반영해 다시 정리했습니다.\n\n${company}의 ${role}에 지원하며 제가 강조하고 싶은 경험은 ${keywords}입니다. 기존 초안에서 드러난 내용처럼 저는 문제를 그냥 넘기기보다 원인을 확인하고, 필요한 부분을 다시 고치며 결과를 만들어 왔${ending}\n\n특히 다음 원고의 흐름을 바탕으로 제 경험을 더 자연스럽게 풀었습니다.\n\n"${existingEssay.slice(0, 260)}${existingEssay.length > 260 ? "..." : ""}"\n\n이 경험을 통해 저는 완성된 결과만큼 과정에서 배운 점도 중요하다는 것을 알게 되었고, 앞으로 ${company}에서도 맡은 일을 책임감 있게 개선해 나가겠${ending}`;
  }
  return `[${modelNote} 기반 초안]\n\n${company}의 ${role}에 지원하면서 가장 먼저 떠올린 것은 제가 직접 부딪히며 배웠던 ${keywords}입니다. 저는 결과만 빠르게 만드는 것보다, 왜 문제가 생겼는지 차분히 확인하고 다시 고치는 과정을 중요하게 생각해 왔${ending}\n\n이전 글에서 자주 드러난 표현인 ${words} 같은 키워드처럼, 저는 제 경험을 거창하게 포장하기보다 실제로 겪은 상황과 배운 점을 분명하게 설명하려고 합니다. 프로젝트를 진행할 때도 처음부터 완벽하게 해내지는 못했지만, 작은 오류를 기록하고 팀원과 공유하면서 더 나은 방향을 찾았${ending}\n\n앞으로도 ${company}에서 주어진 일을 단순히 처리하는 데서 끝내지 않고, 사용자의 입장에서 필요한 개선점을 찾는 사람이 되고 싶습니다. 제가 가진 경험과 태도를 바탕으로 ${role} 역할에 꾸준히 기여하겠${ending}`;
}

function getModelLabel(model) {
  return "MirrorText 기본 AI";
}

function calculateHumanScore(essay, profile) {
  const wordHits = profile.frequentWords.filter((word) => essay.includes(word)).length;
  const endingHits = profile.frequentEndings.filter((ending) => essay.includes(ending)).length;
  return Math.min(96, 70 + wordHits * 3 + endingHits * 4);
}

function renderHeader() {
  userBadge.textContent = state.user ? `${state.user.name}님` : "게스트";
  authButton.textContent = state.user ? "로그아웃" : "로그인";
  authButton.dataset.route = state.user ? "home" : "login";
  tokenCount.textContent = state.tokens;
  tokenCostCount.textContent = state.tokens;
  chargeTokenCount.textContent = state.tokens;
  engineBadge.textContent = "기본 제공 AI";
}

function renderSettings() {
  renderHeader();
}

function renderArchive() {
  const list = document.querySelector("#archiveList");
  if (!state.essays.length) {
    list.innerHTML = "<p class=\"profile-summary\">저장된 자소서가 없습니다.</p>";
    return;
  }
  list.innerHTML = state.essays
    .map((essay) => `
      <article class="archive-item">
        <strong>${essay.createdAt}</strong>
        <pre>${escapeHtml(essay.content)}</pre>
        <div class="archive-item-actions">
          <button type="button" data-edit-essay="${essay.id}">수정하기</button>
          <button type="button" data-copy-essay="${essay.id}">클립보드 복사</button>
        </div>
      </article>
    `)
    .join("");

  list.querySelectorAll("[data-copy-essay]").forEach((button) => {
    button.addEventListener("click", async () => {
      const essay = state.essays.find((item) => item.id === button.dataset.copyEssay);
      await navigator.clipboard.writeText(essay.content);
      showToast("클립보드에 복사되었습니다.");
    });
  });

  list.querySelectorAll("[data-edit-essay]").forEach((button) => {
    button.addEventListener("click", () => {
      const essay = state.essays.find((item) => item.id === button.dataset.editEssay);
      document.querySelector("#essayOutput").value = essay.content;
      navigate("app");
      showToast("자소서 내용을 편집창으로 불러왔습니다.");
    });
  });
}

function escapeHtml(value) {
  return value.replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]);
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.remove("show"), 2200);
}

renderHeader();
renderProfile();
renderArchive();
