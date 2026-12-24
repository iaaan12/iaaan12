// Genera assets/stats.svg y assets/activity.svg con los datos públicos de GitHub.
import { writeFile } from 'node:fs/promises';

const login = 'iaaan12';
const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error('Falta GITHUB_TOKEN');

async function gql(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors ?? json));
  return json.data.user;
}

const { createdAt } = await gql('query($login:String!){user(login:$login){createdAt}}', { login });
const now = new Date();
const today = now.toISOString().slice(0, 10);
const days = new Map();
for (let y = new Date(createdAt).getUTCFullYear(); y <= now.getUTCFullYear(); y++) {
  const user = await gql(
    `query($login:String!,$from:DateTime!,$to:DateTime!){user(login:$login){contributionsCollection(from:$from,to:$to){
      contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}`,
    { login, from: `${y}-01-01T00:00:00Z`, to: `${y}-12-31T23:59:59Z` },
  );
  for (const w of user.contributionsCollection.contributionCalendar.weeks)
    for (const d of w.contributionDays) if (d.date <= today) days.set(d.date, d.contributionCount);
}
const list = [...days].sort(([a], [b]) => a.localeCompare(b));

const fmt = (d) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const range = (s) => (s.n ? (s.from === s.to ? fmt(s.from) : `${fmt(s.from)} al ${fmt(s.to)}`) : 'Sin racha');
let run = { n: 0 }, best = { n: 0 };
for (const [date, n] of list) {
  if (n) run = { n: run.n + 1, from: run.from ?? date, to: date };
  else if (date !== today) run = { n: 0 }; // hoy sin actividad todavía no corta la racha
  if (run.n > best.n) best = run;
}
const total = list.reduce((a, [, n]) => a + n, 0);
const font = `font-family="-apple-system,'Segoe UI',Helvetica,Arial,sans-serif"`;
const text = (x, y, size, fill, s, extra = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="middle" ${extra}>${s}</text>`;

await writeFile('assets/stats.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 220" ${font} role="img" aria-label="${total} contribuciones, racha actual de ${run.n} días, mejor racha de ${best.n} días">
<rect width="640" height="220" rx="8" fill="#161b22"/>
<path d="M213 34v152M427 34v152" stroke="#30363d" stroke-width="2"/>
${text(107, 104, 38, '#f0f6fc', total, 'font-weight="700"')}${text(107, 142, 15, '#c9d1d9', 'Contribuciones')}${text(107, 170, 13, '#8b949e', `Desde ${createdAt.slice(0, 4)}`)}
<circle cx="320" cy="82" r="46" fill="none" stroke="#f0f6fc" stroke-width="5"/>
${text(320, 95, 36, '#f0f6fc', run.n, 'font-weight="700"')}${text(320, 156, 15, '#f0f6fc', 'Racha actual', 'font-weight="700"')}${text(320, 182, 13, '#8b949e', range(run))}
${text(533, 104, 38, '#f0f6fc', best.n, 'font-weight="700"')}${text(533, 142, 15, '#c9d1d9', 'Mejor racha')}${text(533, 170, 13, '#8b949e', range(best))}
</svg>
`);

// Suma por semana, de la más vieja a la actual.
const year = list.slice(-52 * 7);
const last = Array.from({ length: Math.ceil(year.length / 7) }, (_, i) => {
  const week = year.slice(i * 7, i * 7 + 7);
  return [week[0][0], week.reduce((a, [, n]) => a + n, 0)];
});
const [L, T, W, H] = [58, 64, 810, 230];
const step = [1, 2, 5, 10, 20, 50, 100, 200, 500].find((s) => s * 5 >= Math.max(...last.map(([, n]) => n))) ?? 1000;
const px = (i) => +(L + (i * W) / (last.length - 1)).toFixed(1);
const py = (n) => +(T + H - (n * H) / (step * 5)).toFixed(1);
const pts = last.map(([, n], i) => [px(i), py(n)]);
const line = pts.map(([x, y], i) => {
  if (!i) return `M${x} ${y}`;
  const [a, b] = pts[i - 1];
  const mid = ((a + x) / 2).toFixed(1);
  return `C${mid} ${b} ${mid} ${y} ${x} ${y}`;
}).join('');
await writeFile('assets/activity.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 350" ${font} role="img" aria-label="Contribuciones por semana en el último año">
<rect width="900" height="350" rx="8" fill="#161b22"/>
${text(450, 36, 16, '#f0f6fc', 'Contribuciones por semana en el último año', 'font-weight="700"')}
<g stroke="#30363d" stroke-dasharray="2 4">${[0, 1, 2, 3, 4, 5].map((k) => `<path d="M${L} ${py(k * step)}h${W}"/>`).join('')}${last.map((_, i) => `<path d="M${px(i)} ${T}v${H}"/>`).join('')}</g>
${[0, 1, 2, 3, 4, 5].map((k) => text(L - 20, py(k * step) + 4, 12, '#8b949e', k * step)).join('')}
${last.map(([d], i) => (i % 6 ? '' : text(px(i), T + H + 26, 12, '#8b949e', fmt(d)))).join('')}
<path d="${line}V${T + H}H${L}Z" fill="#f0f6fc" fill-opacity=".1"/><path d="${line}" fill="none" stroke="#f0f6fc" stroke-width="2.5"/>
${pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="#f0f6fc"/>`).join('')}
</svg>
`);
console.log({ total, actual: run, mejor: best });
