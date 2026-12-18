const form = document.querySelector('#lookup');
const dateInput = document.querySelector('#date');
const resultDate = document.querySelector('#result-date');
const status = document.querySelector('#status');
const mealList = document.querySelector('#meals');
const zone = { timeZone: 'Asia/Seoul' };
const kstDate = new Intl.DateTimeFormat('en-CA', { ...zone, year: 'numeric', month: '2-digit', day: '2-digit' });
const displayDate = new Intl.DateTimeFormat('ko-KR', { ...zone, dateStyle: 'full' });
const allergyNames = ['난류', '우유', '메밀', '땅콩', '대두', '밀', '고등어', '게', '새우', '돼지고기', '복숭아', '토마토', '아황산류', '호두', '닭고기', '쇠고기', '오징어', '조개류', '잣'];
let activeRequest;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function list(values) {
  const node = element('ul');
  for (const value of values) node.append(element('li', value));
  return node;
}

function details(label, values) {
  const node = element('details');
  node.append(element('summary', label), list(values));
  return node;
}

function mealCard(meal) {
  const card = element('article', '', 'meal');
  const heading = element('header', '', 'meal-heading');
  heading.append(element('h3', meal.name));
  if (meal.calories) heading.append(element('span', meal.calories, 'calories'));
  card.append(heading);
  const dishes = element('ul', '', 'dishes');
  for (const dish of meal.dishes) {
    const item = element('li', dish);
    const parts = dish.match(/\s+\(([\d.]+)\)$/);
    if (parts) {
      item.textContent = dish.slice(0, parts.index);
      item.append(element('span', ` (${parts[1]})`, 'allergen-numbers'));
    }
    dishes.append(item);
  }
  card.append(dishes.childElementCount ? dishes : element('p', '등록된 메뉴가 없습니다.'));
  if (meal.nutrition.length) card.append(details('영양 정보', meal.nutrition));
  if (meal.origin.length) card.append(details('원산지 정보', meal.origin));
  return card;
}

function today() {
  const parts = Object.fromEntries(kstDate.formatToParts(new Date()).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

async function loadMeals() {
  if (!dateInput.reportValidity()) return;
  const date = dateInput.value;
  activeRequest?.abort();
  const request = new AbortController();
  activeRequest = request;
  resultDate.textContent = displayDate.format(new Date(`${date}T00:00:00Z`));
  mealList.replaceChildren();
  status.textContent = '급식 정보를 불러오는 중입니다…';

  try {
    const response = await fetch(`/api/meals?${new URLSearchParams({ date })}`, { signal: request.signal });
    const result = await response.json();
    if (request.signal.aborted) return;
    if (!response.ok) {
      status.textContent = result.error || '급식 조회에 실패했습니다.';
      return;
    }
    if (!result.meals.length) {
      status.textContent = '선택한 날짜에 등록된 급식이 없습니다.';
      return;
    }
    mealList.append(...result.meals.map(mealCard));
    const legend = details('알레르기 유발 식재료 번호 안내', allergyNames.map((name, index) => `${index + 1}. ${name}`));
    legend.className = 'legend';
    mealList.append(legend);
    status.textContent = `급식 ${result.meals.length}건`;
  } catch {
    if (!request.signal.aborted) status.textContent = '급식 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';
  }
}

function moveDate(days) {
  const date = new Date(`${dateInput.value || today()}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  if (date.getUTCFullYear() < 1 || date.getUTCFullYear() > 9999) return;
  dateInput.valueAsDate = date;
  loadMeals();
}

form.addEventListener('submit', event => {
  event.preventDefault();
  loadMeals();
});
document.querySelector('#previous').addEventListener('click', () => moveDate(-1));
document.querySelector('#next').addEventListener('click', () => moveDate(1));
document.querySelector('#today').addEventListener('click', () => {
  dateInput.value = today();
  loadMeals();
});
dateInput.value = today();
loadMeals();
