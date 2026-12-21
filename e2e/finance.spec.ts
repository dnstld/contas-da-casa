import { test, expect } from './fixtures';
import { familyMember, owner, thirdMember } from './finance-data';
import { dateKey } from '../src/finance/model';
import { syntheticSession } from '../test/session';

test('transaction rows show the beneficiary or creator avatar and fall back to initials', async ({
  page,
  auth,
}) => {
  auth.finance.wallets[0].memberIds.push(thirdMember);
  auth.finance.rows[0].on_behalf_of = familyMember;
  auth.finance.rows[0].updated_by = thirdMember;
  auth.finance.rows.push({
    ...auth.finance.rows[0],
    id: 'unsafe-avatar',
    on_behalf_of: thirdMember,
    description: 'Material escolar',
  });
  auth.finance.avatarUrls[thirdMember] = 'javascript:synthetic()';

  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  const list = page.getByRole('main', { name: 'Transações' }).getByRole('list');
  await expect(list.getByRole('listitem')).toHaveCount(3);
  await expect(list.locator('[data-slot="item-separator"]')).toHaveCount(2);
  const expense = list.getByRole('button', { name: /Mercado Feira/ });
  await expect(expense.locator('img')).toHaveAttribute(
    'src',
    'https://images.example.test/avatar.png',
  );
  await expect(expense).toContainText('editado por Bruno');
  const income = page.getByRole('button', { name: /Salário Test Person/ });
  await expect(income.locator('img')).toHaveAttribute(
    'src',
    'https://images.example.test/profile.png',
  );
  const fallback = page.getByRole('button', { name: /Mercado Material escolar/ });
  await expect(fallback.locator('[data-slot="avatar-fallback"]')).toHaveText('BR');
  await expect(fallback.locator('img')).toHaveCount(0);
  await expense.click();
  await expect(page.getByRole('dialog', { name: 'Editar transação' })).toBeVisible();
});

test('reviews periods and category activity using the same wallet and date range', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  const main = page.getByRole('main', { name: 'Transações' });
  await expect(main.getByText('R$ 12,00').first()).toBeVisible();
  await expect(main.getByText('R$ 100,00').first()).toBeVisible();
  const chooser = page.getByRole('button', { name: /Selecionar período/ });
  await chooser.click();
  await page.getByRole('button', { name: 'Hoje', exact: true }).click();
  const menu = page.getByRole('button', { name: 'Abrir menu principal' });
  await menu.click();
  await page.getByRole('button', { name: 'Categorias', exact: true }).click();
  await expect(chooser).toHaveText('Hoje');
  const modalButton = page.getByRole('button', { name: 'Ver transações de Mercado' });
  await expect(modalButton).toHaveText('Transações');
  await modalButton.click();
  await expect(page.getByRole('dialog').getByText('Feira')).toBeVisible();
  await page.getByRole('button', { name: 'Fechar', exact: true }).click();
  await expect(modalButton).toBeFocused();
  await page.getByRole('tab', { name: 'Entradas' }).click();
  await expect(page.getByRole('heading', { name: 'Salário' })).toBeVisible();
  await page.getByRole('button', { name: 'Contas da casa', exact: true }).click();
  await expect(main).toBeVisible();
  await expect(chooser).toHaveText('Este mês');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('a saved edit updates the transaction total, category activity and annual history', async ({
  page,
  auth,
}) => {
  let historyRequests = 0;
  const isHistory = (url: URL) =>
    url.pathname === '/rest/v1/transactions' &&
    url.searchParams.get('select') === 'occurred_at,category_id,amount_cents';
  page.on('request', (request) => {
    if (isHistory(new URL(request.url()))) historyRequests++;
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  await page.getByRole('button', { name: 'Visão geral', exact: true }).click();
  const overview = page.getByRole('main', { name: 'Visão geral' });
  const annual = overview.getByRole('region', { name: 'Histórico anual' });
  const annualChart = annual.getByRole('application');
  await annualChart.focus();
  await annualChart.press('ArrowRight');
  await expect(annual.getByText('R$ 12,00', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Contas da casa', exact: true }).click();
  await page.getByRole('button', { name: 'Visão geral', exact: true }).click();
  await expect(annualChart).toBeVisible();
  expect(historyRequests).toBe(1);

  await page.getByRole('button', { name: 'Contas da casa', exact: true }).click();
  const transactions = page.getByRole('main', { name: 'Transações' });
  await transactions.getByRole('button', { name: /Mercado Feira/ }).click();
  await page.getByRole('dialog').getByLabel('Valor').fill('2345');
  await page.getByRole('dialog').getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(transactions.locator('dl')).toContainText('R$ 23,45');

  await page.getByRole('button', { name: 'Categorias', exact: true }).click();
  const categories = page.getByRole('main', { name: 'Categorias' });
  await expect(categories.getByText('R$ 23,45', { exact: true })).toBeVisible();
  await categories.getByRole('button', { name: 'Ver transações de Mercado' }).click();
  const activity = page.getByRole('dialog', { name: 'Mercado' });
  await expect(activity.getByRole('listitem').filter({ hasText: 'Feira' })).toContainText(
    'R$ 23,45',
  );
  await activity.getByRole('button', { name: 'Fechar' }).click();

  const releaseHistory = Promise.withResolvers<void>();
  await page.route(
    isHistory,
    async (route) => {
      await releaseHistory.promise;
      await auth.finance.handle(route);
    },
    { times: 1 },
  );
  try {
    await page.getByRole('button', { name: 'Visão geral', exact: true }).click();
    await expect(overview.locator('dl')).toContainText('R$ 23,45');
    await expect(overview.getByText('Carregando histórico anual…')).toBeAttached();
    await expect(annualChart).toHaveCount(0);
  } finally {
    releaseHistory.resolve();
  }
  await annualChart.focus();
  await annualChart.press('ArrowRight');
  await expect(annual.getByText('R$ 23,45', { exact: true })).toBeVisible();
  expect(historyRequests).toBe(2);
});

test('overview shows the selected period and the selected wallet’s complete annual history', async ({
  page,
  auth,
  context,
}) => {
  const [expense] = auth.finance.rows;
  const currentYear = Number(expense.occurred_at.slice(0, 4));
  const firstYear = currentYear - 2;
  auth.finance.rows.unshift(
    ...Array.from({ length: 501 }, (_, index) => ({
      ...expense,
      id: `historical-${index}`,
      occurred_at: `${firstYear}-07-01`,
      amount_cents: 100,
    })),
  );
  auth.finance.categories[0].archived_at = new Date().toISOString();
  auth.finance.categories.push(
    {
      id: 'travel-food',
      name: 'Alimentação',
      type: 'expense',
      archived_at: null,
      wallet_id: 'dollars',
    },
    {
      id: 'travel-transit',
      name: 'Transporte',
      type: 'expense',
      archived_at: null,
      wallet_id: 'dollars',
    },
  );
  auth.finance.rows.push(
    {
      ...expense,
      id: 'travel-dinner',
      wallet_id: 'dollars',
      category_id: 'travel-food',
      description: 'Jantar',
      amount_cents: 1500,
    },
    {
      ...expense,
      id: 'travel-train',
      wallet_id: 'dollars',
      category_id: 'travel-transit',
      description: 'Trem',
      amount_cents: 1000,
    },
  );

  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  await expect(page.getByRole('main', { name: 'Transações' })).toBeVisible();
  await page.getByRole('button', { name: 'Abrir menu principal' }).click();
  await page.getByRole('button', { name: 'Visão geral', exact: true }).click();
  const overview = page.getByRole('main', { name: 'Visão geral' });
  const picker = page.getByRole('button', { name: /Selecionar período/ });
  const wallet = page.getByRole('combobox', { name: 'Carteira ativa' });
  await expect(picker).toHaveText('Este mês');
  await expect(overview.locator('dl')).toContainText('R$ 88,00');
  const flow = overview.getByRole('region', { name: 'Fluxo de caixa' });
  const chart = flow.getByRole('application');
  await expect(chart).toBeVisible();
  await expect(flow.getByRole('button', { name: 'Comparar' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const spending = overview.getByRole('region', { name: 'Gastos por categoria', exact: true });
  const market = spending.getByRole('listitem').filter({ hasText: 'Mercado' });
  await expect(market.getByText('R$ 12,00', { exact: true })).toBeVisible();
  const marketShare = market.getByRole('button', { name: /Mercado.*100%/ });
  await marketShare.click();
  await expect(marketShare).toHaveAttribute('aria-pressed', 'true');
  await expect(spending.locator('[aria-live="polite"]')).toContainText('Mercado');
  await marketShare.press('Space');
  await expect(marketShare).toHaveAttribute('aria-pressed', 'false');
  await expect(overview.getByRole('heading', { name: 'Últimas transações' })).toHaveCount(0);
  expect(
    await overview
      .locator('.finance-scroll')
      .evaluate((node) => node.scrollWidth <= node.clientWidth),
  ).toBe(true);

  await picker.click();
  await page.getByRole('button', { name: 'Este ano', exact: true }).click();
  await expect(flow.getByText('Por mês · BRL')).toBeVisible();
  await picker.click();
  await page.getByRole('button', { name: 'Hoje', exact: true }).click();
  await expect(flow.getByText('Por dia · BRL')).toBeVisible();
  await chart.focus();
  await chart.press('ArrowRight');
  await expect(flow.getByText('R$ 100,00', { exact: true })).toBeVisible();
  await expect(flow.getByText('R$ 12,00', { exact: true })).toBeVisible();
  const accumulated = flow.getByRole('button', { name: 'Acumulado' });
  await accumulated.click();
  await expect(accumulated).toHaveAttribute('aria-pressed', 'true');
  await chart.focus();
  await chart.press('ArrowRight');
  await expect(flow.getByText('R$ 88,00', { exact: true })).toBeVisible();
  const annual = overview.getByRole('region', { name: 'Histórico anual' });
  const annualChart = annual.getByRole('application');
  await expect(annual).toContainText('Todos os anos · BRL');
  await expect(annualChart.getByText(String(firstYear), { exact: true })).toBeVisible();
  await expect(annualChart.getByText(String(currentYear), { exact: true })).toBeVisible();
  await annualChart.focus();
  await annualChart.press('ArrowLeft');
  await expect(annual.getByText('R$ 501,00', { exact: true })).toBeVisible();
  const result = annual.getByRole('button', { name: 'Resultado', exact: true });
  await result.click();
  await annualChart.focus();
  await annualChart.press('ArrowLeft');
  await expect(annual.getByText('-R$ 501,00', { exact: true })).toBeVisible();

  await picker.click();
  await page.getByRole('combobox', { name: 'Ano' }).click();
  await page.getByRole('option', { name: String(currentYear - 1), exact: true }).click();
  await page.getByRole('button', { name: 'Ano todo', exact: true }).click();
  await expect(overview.getByText('Nenhuma transação no período')).toBeVisible();
  await expect(result).toHaveAttribute('aria-pressed', 'true');
  await expect(annualChart).toBeVisible();
  await picker.click();
  await page.getByRole('button', { name: 'Hoje', exact: true }).click();
  await wallet.click();
  await page.getByRole('option', { name: 'Viagem' }).click();
  await expect(overview.locator('dl')).toContainText('-$25.00');
  await expect(spending.getByRole('button', { name: /Alimentação.*60%/ })).toBeVisible();
  await spending.getByRole('button', { name: /Transporte.*40%/ }).click();
  await expect(spending.locator('[aria-live="polite"]')).toContainText('$10.00');
  await expect(spending).not.toContainText('Mercado');
  await expect(annual).toContainText('Todos os anos · USD');
  await expect(annualChart.getByText(String(firstYear), { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Contas da casa', exact: true }).click();
  const transactions = page.getByRole('main', { name: 'Transações' });
  await expect(transactions.getByRole('button', { name: /Jantar/ })).toBeVisible();
  await expect(wallet).toHaveText('Viagem');
  await expect(picker).toHaveText('Hoje');

  await page.setViewportSize({ width: 768, height: 800 });
  await page.getByRole('button', { name: 'Visão geral', exact: true }).click();
  await wallet.click();
  await page.getByRole('option', { name: 'Europa' }).click();
  await expect(overview.getByText('Nenhuma transação no período')).toBeVisible();
  await expect(annual).toContainText('Nenhuma transação no histórico da carteira.');
  await expect(overview.locator('dl')).toContainText('0,00 €');
  const add = page.getByRole('banner').getByRole('button', { name: 'Nova transação' });
  await add.click();
  await expect(page.getByRole('dialog', { name: 'Nova transação' })).toBeVisible();
  await page.keyboard.press('Escape');
  await context.setOffline(true);
  await expect(overview.getByText('Você está offline')).toBeVisible();
  await expect(overview.locator('dl')).toHaveCount(0);
  await expect(annual).toHaveCount(0);
  await expect(add).toBeDisabled();
});

test('compares years at matching intervals in a responsive masonry dashboard', async ({
  page,
  auth,
}) => {
  const [expense] = auth.finance.rows;
  const currentYear = Number(expense.occurred_at.slice(0, 4));
  const priorYear = String(currentYear - 1);
  auth.finance.rows.unshift(
    { ...expense, id: 'prior-food-early', occurred_at: `${priorYear}-01-01`, amount_cents: 500 },
    { ...expense, id: 'prior-food-late', occurred_at: `${priorYear}-12-31`, amount_cents: 1000 },
  );
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  await page.getByRole('button', { name: 'Visão geral', exact: true }).click();
  const overview = page.getByRole('main', { name: 'Visão geral' });
  const compare = overview.getByRole('region', { name: 'Comparação entre anos' });
  const flow = overview.getByRole('region', { name: 'Fluxo de caixa' });
  const spending = overview.getByRole('region', { name: 'Gastos por categoria', exact: true });
  const changes = overview.getByRole('region', { name: 'Variação de gastos por categoria' });
  await expect(compare.getByRole('application')).toBeVisible();
  await expect(compare.locator('.recharts-line-curve').first()).toBeVisible();
  await expect(changes).toContainText('Mercado');
  await expect
    .poll(async () => {
      const [mainChart, left, right] = await Promise.all([
        compare.boundingBox(),
        flow.boundingBox(),
        spending.boundingBox(),
      ]);
      return (
        !!mainChart &&
        !!left &&
        !!right &&
        mainChart.width > left.width * 1.8 &&
        Math.abs(left.y - right.y) < 2 &&
        right.x >= left.x + left.width
      );
    })
    .toBe(true);

  await expect(compare.getByRole('button', { name: 'Semana', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await compare.getByRole('button', { name: 'Dia', exact: true }).click();
  await expect(compare).toContainText('Dias alinhados pela data do calendário.');
  await compare.getByRole('button', { name: 'Resultado', exact: true }).click();
  await compare.getByRole('button', { name: 'Por intervalo' }).click();
  await expect(compare.getByRole('application')).toHaveAccessibleName(
    'Resultado por ano, por intervalo',
  );
  await compare.getByRole('button', { name: 'Mês', exact: true }).click();
  await expect(compare).toContainText('Meses alinhados pelo calendário.');
  await compare.getByText('Ver totais por ano').click();
  const table = compare.getByRole('table');
  const lastYearTotal = table.getByRole('row').filter({ hasText: priorYear });
  await expect(lastYearTotal.getByRole('cell', { name: 'R$ 15,00', exact: true })).toBeVisible();
  await compare.getByRole('button', { name: 'Até hoje' }).click();
  const aligned = expense.occurred_at.endsWith('12-31') ? 'R$ 15,00' : 'R$ 5,00';
  await expect(lastYearTotal.getByRole('cell', { name: aligned, exact: true })).toBeVisible();
  const previous = compare.getByRole('button', { name: priorYear, exact: true });
  await previous.click();
  await expect(lastYearTotal).toHaveCount(0);
  await previous.click();
  await expect(lastYearTotal).toBeVisible();

  await page.setViewportSize({ width: 320, height: 780 });
  await expect
    .poll(async () => {
      const [left, right] = await Promise.all([flow.boundingBox(), spending.boundingBox()]);
      return !!left && !!right && Math.abs(left.x - right.x) < 2 && right.y >= left.y + left.height;
    })
    .toBe(true);
  await expect(compare.getByRole('application')).toBeVisible();
  expect(
    await overview
      .locator('.finance-scroll')
      .evaluate((node) => node.scrollWidth <= node.clientWidth),
  ).toBe(true);
});

test('shows only expenses in the total for each visible transaction date', async ({
  page,
  auth,
}) => {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const twoDaysAgo = new Date(yesterday);
  twoDaysAgo.setDate(twoDaysAgo.getDate() - 1);
  auth.finance.rows.push(
    {
      ...auth.finance.rows[0],
      id: 'yesterday-expense',
      occurred_at: dateKey(yesterday),
      amount_cents: 3500,
    },
    { ...auth.finance.rows[1], id: 'earlier-income', occurred_at: dateKey(twoDaysAgo) },
  );

  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  const period = page.getByRole('button', { name: /Selecionar período/ });
  await period.click();
  await page.getByRole('button', { name: 'Últimos 7 dias', exact: true }).click();
  const main = page.getByRole('main', { name: 'Transações' });
  const today = main.getByRole('heading', { name: /^Hoje/ });
  const previousDay = main.getByRole('heading', { name: /^Ontem/ });
  await expect(today).toContainText('R$ 12,00');
  await expect(previousDay).toContainText('R$ 35,00');
  await expect(main.getByRole('heading', { name: /Gastos do dia R\$ 0,00/ })).toBeVisible();

  await period.click();
  await page.getByRole('button', { name: 'Hoje', exact: true }).click();
  await expect(previousDay).toHaveCount(0);
  await expect(today).toContainText('R$ 12,00');
});

test('preserves a transaction draft through item autofill, a failed save, and duplicate confirmation', async ({
  page,
  auth,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  const add = page.getByRole('button', { name: 'Nova transação', exact: true });
  await add.click();
  await expect(page.getByRole('dialog', { name: 'Nova transação' })).toHaveCSS('bottom', '0px');
  await page.getByRole('button', { name: 'Mercado', exact: true }).click();
  await page.getByRole('button', { name: 'Ana', exact: true }).click();
  await page.getByRole('button', { name: 'Compras', exact: true }).click();
  await expect(page.getByLabel('Valor')).toHaveValue('4200');
  auth.finance.failures.transaction = true;
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByText(/Seu rascunho continua aqui/)).toBeVisible();
  await expect(page.getByLabel('Valor')).toHaveValue('4200');
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(auth.finance.rows[0]).toMatchObject({
    on_behalf_of: familyMember,
    amount_cents: 4200,
    category_item_id: 'groceries',
  });

  await add.click();
  await page.getByRole('button', { name: 'Mercado', exact: true }).click();
  await page.getByRole('button', { name: 'Compras', exact: true }).click();
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Possível duplicidade' })).toBeVisible();
  const warning = page.getByRole('alert').filter({ hasText: 'Possível duplicidade' });
  await expect(warning.getByText('Ana', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Salvar mesmo assim' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(auth.finance.rows.filter((row) => row.amount_cents === 4200)).toHaveLength(2);
});

test('lays out wallet cards responsively and shows avatars for shared and personal wallets', async ({
  page,
  auth,
}) => {
  auth.finance.wallets[1].memberIds.push(thirdMember);
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  await page.getByRole('button', { name: 'Abrir menu principal' }).click();
  await page.getByRole('button', { name: 'Carteiras', exact: true }).click();

  const wallets = page.getByRole('main', { name: 'Carteiras' });
  const family = wallets.getByRole('listitem').filter({ hasText: 'Família' });
  const trip = wallets.getByRole('listitem').filter({ hasText: 'Viagem' });
  const europe = wallets.getByRole('listitem').filter({ hasText: 'Europa' });
  await expect(family.getByText('2 pessoas')).toBeVisible();
  await expect(family.getByRole('img', { name: 'Ana' })).toHaveAttribute(
    'src',
    'https://images.example.test/avatar.png',
  );
  await expect(trip.getByText('2 pessoas')).toBeVisible();
  await expect(trip.getByRole('img', { name: 'Bruno' })).toHaveText('BR');
  await expect(trip.getByRole('img', { name: 'Ana' })).toHaveCount(0);
  await expect(trip.getByRole('button', { name: 'Usar carteira Viagem' })).toBeVisible();
  await expect(europe.getByText('1 pessoa', { exact: true })).toBeVisible();
  await expect(europe.getByRole('img', { name: 'Test Person' })).toBeVisible();
  await expect(europe.getByRole('img', { name: 'Test Person' })).toHaveAttribute(
    'src',
    'https://images.example.test/profile.png',
  );
  expect(await wallets.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);

  const [familyMobile, tripMobile] = await Promise.all([family.boundingBox(), trip.boundingBox()]);
  expect(tripMobile!.x).toBe(familyMobile!.x);
  expect(tripMobile!.y).toBeGreaterThan(familyMobile!.y + familyMobile!.height);

  await page.setViewportSize({ width: 1280, height: 800 });
  const [familyDesktop, tripDesktop] = await Promise.all([
    family.boundingBox(),
    trip.boundingBox(),
  ]);
  expect(tripDesktop!.y).toBe(familyDesktop!.y);
  expect(tripDesktop!.x).toBeGreaterThan(familyDesktop!.x + familyDesktop!.width);

  await europe.getByRole('button', { name: 'Usar carteira Europa' }).click();
  await expect(europe.getByText('Carteira ativa')).toBeVisible();
  await expect(europe.getByText('1 pessoa', { exact: true })).toBeVisible();
  await expect(europe.getByRole('img', { name: 'Test Person' })).toBeVisible();
});

for (const deleteTransactions of [false, true]) {
  test(`owner removes a member and ${deleteTransactions ? 'deletes' : 'keeps'} attributed transactions`, async ({
    page,
    auth,
  }) => {
    auth.finance.rows.push({
      ...auth.finance.rows[0],
      id: 'member-expense',
      description: 'Compra da Ana',
      on_behalf_of: familyMember,
    });
    auth.finance.wallets[1].created_by = thirdMember;
    auth.finance.wallets[1].memberIds.push(thirdMember);
    await page.goto('/');
    await page.getByRole('button', { name: 'Entrar com o Google' }).click();
    await expect(page.getByText('Compra da Ana', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Carteiras', exact: true }).click();

    await page.getByRole('button', { name: 'Editar Viagem' }).click();
    const editor = page.getByRole('dialog', { name: 'Editar carteira' });
    await expect(editor.getByRole('button', { name: 'Remover Bruno' })).toHaveCount(0);
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Editar Família' }).click();
    const remove = editor.getByRole('button', { name: 'Remover Ana' });
    await remove.click();
    const confirm = page.getByRole('alertdialog', { name: 'Remover Ana da carteira?' });
    await confirm.getByRole('button', { name: 'Cancelar' }).click();
    await expect(remove).toBeFocused();
    expect(auth.finance.wallets[0].memberIds).toContain(familyMember);

    await remove.click();
    await confirm
      .getByRole('button', {
        name: deleteTransactions ? 'Remover e excluir transações' : 'Remover e manter transações',
      })
      .click();
    await expect(editor).toBeHidden();
    const family = page.getByRole('listitem').filter({ hasText: 'Família' });
    await expect(family.getByText('1 pessoa', { exact: true })).toBeVisible();
    await expect(family.getByRole('img', { name: 'Ana' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Contas da casa', exact: true }).click();
    await expect(page.getByText('Feira', { exact: true })).toBeVisible();
    await expect(page.getByText('Compra da Ana', { exact: true })).toHaveCount(
      deleteTransactions ? 0 : 1,
    );
  });
}

test('deletes an existing personal wallet only while the caller is its sole member', async ({
  page,
  auth,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  await page.getByRole('button', { name: 'Carteiras', exact: true }).click();
  const wallets = page.getByRole('main', { name: 'Carteiras' });
  const activeBadge = wallets.getByText('Carteira ativa', { exact: true });
  const family = wallets.getByRole('listitem').filter({ hasText: 'Família' });
  await expect(family.getByText('Carteira ativa')).toBeVisible();
  await expect(wallets.getByRole('combobox', { name: 'Carteira ativa' })).toHaveCount(0);
  const editFamily = page.getByRole('button', { name: 'Editar Família' });
  await editFamily.click();
  const editor = page.getByRole('dialog', { name: 'Editar carteira' });
  await expect(editor).toHaveCSS('bottom', '0px');
  await expect(editor.getByRole('button', { name: 'Excluir carteira' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(editFamily).toBeFocused();
  await page.getByRole('button', { name: 'Editar Viagem', exact: true }).click();
  const inactive = page.getByRole('form', { name: 'Gerenciar Viagem' });
  await expect(inactive.getByRole('button', { name: 'Excluir carteira' })).toBeVisible();
  await inactive.getByLabel('Nome da carteira').fill('Viagem de férias');
  await inactive.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Editar Viagem de férias' })).toBeVisible();
  await expect(editor).toBeHidden();
  await expect(family.getByText('Carteira ativa')).toBeVisible();
  const trip = wallets.getByRole('listitem').filter({ hasText: 'Viagem de férias' });
  await trip.getByRole('button', { name: 'Usar carteira Viagem de férias' }).click();
  await expect(trip.getByText('Carteira ativa')).toBeVisible();
  await expect(trip).toBeFocused();
  await page.getByRole('button', { name: 'Contas da casa' }).click();
  await expect(page.getByRole('combobox', { name: 'Carteira ativa' })).toHaveText(
    'Viagem de férias',
  );
  await page.getByRole('button', { name: 'Carteiras', exact: true }).click();
  await page.getByRole('button', { name: 'Nova carteira' }).click();
  await expect(page.getByRole('dialog', { name: 'Nova carteira' })).toHaveCSS('bottom', '0px');
  const creation = page.getByRole('form', { name: 'Criar carteira' });
  await expect(creation.getByRole('combobox', { name: 'Moeda' })).toHaveText('BRL');
  await creation.getByLabel('Nome da carteira').fill('Poupança');
  await creation.getByRole('button', { name: 'Criar carteira' }).click();
  const savings = wallets.getByRole('listitem').filter({ hasText: 'Poupança' });
  await expect(savings.getByText('Carteira ativa')).toBeVisible();
  await page.getByRole('button', { name: 'Editar Poupança' }).click();
  const newWallet = page.getByRole('form', { name: 'Gerenciar Poupança' });
  await expect(newWallet.getByLabel('Moeda')).toHaveAttribute('readonly', '');
  await newWallet.getByRole('button', { name: 'Cancelar' }).click();
  await page.getByRole('button', { name: 'Editar Viagem de férias' }).click();
  const preferences = page.getByRole('form', { name: 'Gerenciar Viagem de férias' });
  expect(auth.finance.wallets).toHaveLength(4);
  const wallet = auth.finance.wallets.find((value) => value.id === 'dollars')!;
  const transaction = { ...auth.finance.rows[0], id: 'savings-expense', wallet_id: wallet.id };
  auth.finance.rows.push(transaction);
  await preferences.getByRole('button', { name: 'Excluir carteira' }).click();
  const confirm = page.getByRole('alertdialog').getByRole('button', { name: 'Excluir carteira' });
  wallet.memberIds.push(familyMember);
  await confirm.click();
  await expect(page.getByText('Não foi possível excluir a carteira')).toBeVisible();
  expect(auth.finance.wallets).toContain(wallet);
  expect(auth.finance.rows).toContain(transaction);

  wallet.memberIds.pop();
  await confirm.click();
  await expect(savings.getByText('Carteira ativa')).toBeVisible();
  await expect(activeBadge).toHaveCount(1);
  await expect(preferences).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Editar Viagem de férias' })).toHaveCount(0);
  expect(auth.finance.wallets).toHaveLength(3);
  expect(auth.finance.rows).not.toContain(transaction);
});

test('creates and edits categories in bottom sheets on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  await page.getByRole('button', { name: 'Abrir menu principal' }).click();
  await page.getByRole('button', { name: 'Categorias', exact: true }).click();
  await page.getByRole('tab', { name: 'Entradas' }).click();
  await page.getByRole('button', { name: 'Nova categoria' }).click();
  const create = page.getByRole('dialog', { name: 'Nova categoria' });
  await expect(create).toHaveCSS('bottom', '0px');
  await expect(create.getByRole('tab', { name: 'Receita' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await create.getByLabel('Nome da categoria').fill('Educação');
  await create.getByRole('button', { name: 'Criar categoria' }).click();
  const editButton = page.getByRole('button', { name: 'Editar Educação' });
  await editButton.click();
  const edit = page.getByRole('dialog', { name: 'Editar categoria' });
  await expect(edit).toHaveCSS('bottom', '0px');
  await expect(edit.getByLabel('Nome da categoria')).toHaveValue('Educação');
  await edit.getByLabel('Nome da categoria').fill('Cursos');
  await edit.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('heading', { name: 'Cursos' })).toBeVisible();
});

test('keeps the signed-in workspace and blocks API writes while offline', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  await page.getByRole('button', { name: 'Nova transação', exact: true }).click();
  await page.getByRole('button', { name: 'Mercado', exact: true }).click();
  await page.getByRole('button', { name: 'Compras', exact: true }).click();
  await context.setOffline(true);
  try {
    await expect(page.getByRole('dialog').getByText(/Você está offline/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Salvar', exact: true })).toBeDisabled();
    await expect(page.getByLabel('Valor')).toHaveValue('4200');
  } finally {
    await context.setOffline(false);
  }
  await expect(page.getByRole('button', { name: 'Salvar', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Fechar', exact: true }).click();
  await page.getByRole('button', { name: 'Descartar', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('main', { name: 'Transações' })).toBeVisible();
});

test('creates a category from the income form and edits the saved transaction', async ({
  page,
  auth,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  await page.getByRole('button', { name: 'Nova transação', exact: true }).click();
  await page.getByRole('tab', { name: 'Receita' }).click();
  await page.getByLabel('Valor').pressSequentially('2750');
  await page.getByRole('button', { name: 'Nova categoria' }).click();
  await page.getByRole('textbox', { name: 'Buscar categoria' }).fill('Freelance');
  await page.getByRole('button', { name: 'Criar “Freelance”' }).click();
  await expect(page.getByRole('button', { name: 'Freelance', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByLabel('Valor')).toHaveValue('2750');
  await page.getByLabel('Descrição (opcional)').fill('Consultoria');
  await page.getByRole('button', { name: 'Salvar “Consultoria” como sugestão' }).click();
  await expect(page.getByRole('button', { name: 'Consultoria', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  const row = page.getByRole('button', { name: /Freelance Consultoria/ });
  await row.click();
  await expect(page.getByRole('heading', { name: 'Editar transação' })).toBeVisible();
  await page.getByLabel('Valor').fill('3250');
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(row).toContainText('32,50');
  expect(auth.finance.rows[0]).toMatchObject({ description: 'Consultoria', amount_cents: 3250 });
});

test('selects a transaction date and uses the inline pickers from the keyboard', async ({
  page,
  auth,
}) => {
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const threeDaysAgo = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 3);
  const shortDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(
    (session) => localStorage.setItem('sb-auth-auth-token', JSON.stringify(session)),
    syntheticSession(),
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'Abrir menu principal' }).click();
  await page
    .getByRole('dialog', { name: 'Menu principal' })
    .getByRole('button', { name: 'Nova transação' })
    .click();
  const sheet = page.getByRole('dialog', { name: 'Nova transação' });
  const amount = sheet.getByLabel('Valor');
  await expect(amount).toBeFocused();
  const todayChip = sheet.getByRole('button', { name: 'Hoje', exact: true });
  const yesterdayChip = sheet.getByRole('button', { name: 'Ontem', exact: true });
  const otherDate = sheet.getByRole('button', { name: 'Escolher outra data' });
  const calendar = page.getByRole('grid');
  await expect(todayChip).toHaveAttribute('aria-pressed', 'true');
  await expect(calendar).toHaveCount(0);

  await otherDate.click();
  await expect(calendar).toBeVisible();
  await expect(calendar.getByRole('button', { name: /^Hoje, / })).toBeFocused();
  for (let day = 0; day < 3; day++) await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect(calendar).toHaveCount(0);
  const pickedDate = sheet.getByRole('button', {
    name: `Data, ${shortDate.format(threeDaysAgo)}`,
  });
  await expect(pickedDate).toBeFocused();
  await expect(pickedDate).toHaveAttribute('aria-pressed', 'true');
  await expect(todayChip).toHaveAttribute('aria-pressed', 'false');

  await yesterdayChip.click();
  await expect(yesterdayChip).toHaveAttribute('aria-pressed', 'true');
  await expect(otherDate).toBeVisible();

  const categoryChip = sheet.getByRole('button', { name: 'Mercado', exact: true });
  await expect(categoryChip).toHaveAttribute('data-variant', 'outline');
  await sheet.getByRole('button', { name: 'Nova categoria' }).click();
  const search = sheet.getByRole('textbox', { name: 'Buscar categoria' });
  await expect(search).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(search).toHaveCount(0);
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: 'Nova categoria' }).click();
  await search.fill('merca');
  await search.press('Enter');
  await expect(search).toHaveCount(0);
  await expect(categoryChip).toHaveAttribute('aria-pressed', 'true');
  await expect(categoryChip).toHaveCSS('background-color', 'rgb(32, 66, 55)');

  const description = sheet.getByLabel('Descrição (opcional)');
  await description.fill('compr');
  await sheet.getByRole('button', { name: 'Compras', exact: true }).click();
  await expect(description).toHaveValue('Compras');
  await expect(amount).toHaveValue('4200');
  await description.press('Enter');
  await expect(sheet).toHaveCount(0);
  expect(auth.finance.rows.find((row) => row.description === 'Compras')).toMatchObject({
    occurred_at: dateKey(yesterday),
    category_item_id: 'groceries',
  });
});

test('closing the category search keeps the draft, and closing the draft asks first', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  const add = page.getByRole('button', { name: 'Nova transação', exact: true });
  await add.click();
  const sheet = page.getByRole('dialog', { name: 'Nova transação' });
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);

  await add.click();
  await sheet.getByLabel('Valor').pressSequentially('1990');
  await sheet.getByRole('button', { name: 'Nova categoria' }).click();
  await sheet.getByRole('textbox', { name: 'Buscar categoria' }).fill('Pet');
  await sheet.getByRole('button', { name: 'Fechar busca de categoria' }).click();
  await expect(sheet.getByRole('textbox', { name: 'Buscar categoria' })).toHaveCount(0);
  await expect(sheet.getByLabel('Valor')).toHaveValue('1990');

  const discard = page.getByRole('alertdialog', { name: 'Descartar esta transação?' });
  await page.keyboard.press('Escape');
  await expect(discard).toBeVisible();
  await discard.getByRole('button', { name: 'Continuar editando' }).click();
  await expect(discard).toHaveCount(0);
  await expect(sheet.getByLabel('Valor')).toHaveValue('1990');

  await page.mouse.click(10, 10);
  await expect(discard).toBeVisible();
  await discard.getByRole('button', { name: 'Descartar' }).click();
  await expect(sheet).toHaveCount(0);
});

test('points at missing fields and keeps saving with “Salvar e nova”', async ({ page, auth }) => {
  auth.finance.rows.length = 0;
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  await page.getByRole('banner').getByRole('button', { name: 'Nova transação' }).click();
  const sheet = page.getByRole('dialog', { name: 'Nova transação' });
  const amount = sheet.getByLabel('Valor');
  const save = sheet.getByRole('button', { name: 'Salvar', exact: true });
  await expect(sheet.getByRole('button', { name: 'Excluir' })).toHaveCount(0);
  await save.click();
  await expect(sheet.getByText('Informe um valor.')).toBeVisible();
  await expect(amount).toBeFocused();
  await amount.pressSequentially('1250');
  await amount.press('Enter');
  await expect(sheet.getByText('Informe um valor.')).toHaveCount(0);
  await expect(sheet.getByText('Escolha uma categoria.')).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Mercado', exact: true })).toBeFocused();
  await sheet.getByRole('button', { name: 'Mercado', exact: true }).click();
  await sheet.getByRole('button', { name: 'Ontem', exact: true }).click();
  await sheet.getByRole('button', { name: 'Salvar e nova' }).click();

  await expect(sheet.getByText('Transação salva. Registre a próxima.')).toBeVisible();
  await expect(amount).toHaveValue('');
  await expect(amount).toBeFocused();
  await expect(sheet.getByRole('button', { name: 'Mercado', exact: true })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await expect(sheet.getByRole('button', { name: 'Ontem', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await amount.pressSequentially('800');
  await sheet.getByRole('button', { name: 'Mercado', exact: true }).click();
  await save.click();
  await expect(sheet).toHaveCount(0);
  expect(auth.finance.rows.map((row) => row.amount_cents).sort()).toEqual([1250, 800].sort());
  expect(new Set(auth.finance.rows.map((row) => row.occurred_at)).size).toBe(1);
});

test('ranks saved suggestions across periods and keeps one-off descriptions unlinked', async ({
  page,
  auth,
}) => {
  let rankingRequests = 0;
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (
      url.pathname.endsWith('/transactions') &&
      url.searchParams.get('select') === 'category_item_id'
    )
      rankingRequests++;
  });
  const [groceries] = auth.finance.items;
  for (const [index, name] of ['Almoço', 'Bebidas', 'Doces', 'Frutas', 'Verduras'].entries()) {
    auth.finance.items.push({ ...groceries, id: `item-${index}`, name });
  }
  auth.finance.rows.push({
    ...auth.finance.rows[0],
    id: 'historical-item',
    category_item_id: 'item-4',
    occurred_at: '2020-01-02',
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  await page.getByRole('button', { name: 'Nova transação', exact: true }).click();
  expect(rankingRequests).toBe(0);
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: 'Mercado', exact: true }).click();
  await expect(sheet.getByRole('button', { name: 'Verduras' })).toBeVisible();
  expect(rankingRequests).toBe(1);
  await expect(sheet.getByRole('button', { name: 'Frutas' })).toHaveCount(0);
  const suggestions = sheet.getByRole('group', { name: 'Sugestões de Mercado' });
  await expect(suggestions.getByRole('button').first()).toHaveText('Verduras');
  const search = sheet.getByLabel('Descrição (opcional)');
  await search.fill('fru');
  await expect(suggestions.getByRole('button', { name: 'Frutas' })).toBeVisible();
  await search.fill('almoç');
  await expect(suggestions.getByRole('button', { name: 'Almoço' })).toBeVisible();
  await search.fill('almoc');
  await expect(suggestions.getByRole('button', { name: 'Almoço' })).toHaveCount(0);
  await search.fill('Compras');
  await expect(sheet.getByRole('button', { name: /como sugestão/ })).toHaveCount(0);
  await sheet.getByLabel('Valor').fill('1400');
  await sheet.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(sheet).toHaveCount(0);
  expect(auth.finance.rows[0]).toMatchObject({ description: 'Compras', category_item_id: null });
});

test('manages a category suggestion and restores it from the transaction picker', async ({
  page,
  auth,
}) => {
  const today = new Date();
  const nextDue = new Date(today);
  nextDue.setDate(today.getDate() === 1 ? 2 : today.getDate() - 1);
  const nextDueKey = dateKey(nextDue);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  await page.getByRole('button', { name: 'Abrir menu principal' }).click();
  await page.getByRole('button', { name: 'Categorias', exact: true }).click();
  await page.getByRole('button', { name: 'Gerenciar itens de Mercado' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: 'Adicionar item' }).click();
  const name = sheet.getByLabel('Nome do item');
  const amount = sheet.getByLabel('Valor padrão');
  const recurrence = sheet.getByRole('combobox', { name: 'Repetição' });
  const date = sheet.getByRole('button', { name: /^Próxima data / });
  await name.fill('Feira');
  await amount.fill('3500');
  await recurrence.click();
  await page.getByRole('option', { name: 'Toda semana' }).click();
  for (const field of [name, amount, recurrence, date]) {
    await expect(field).toHaveCSS('height', '48px');
  }
  await date.click();
  await page.getByRole('grid').locator(`td[data-day="${nextDueKey}"]`).getByRole('button').click();
  await expect(date).toBeFocused();
  await sheet.getByRole('button', { name: 'Salvar item' }).click();
  await sheet.getByRole('button', { name: /^Feira / }).click();
  await sheet.getByLabel('Nome do item').fill('Feira semanal');
  await sheet.getByRole('button', { name: 'Salvar item' }).click();
  const saved = sheet.getByRole('button', { name: /Feira semanal/ });
  await expect(saved).toContainText('Toda semana');
  await saved.click();
  await sheet.getByRole('button', { name: 'Arquivar' }).click();
  await expect(sheet.getByRole('tab', { name: 'Arquivados' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(saved).toBeVisible();
  await sheet.getByRole('button', { name: 'Fechar' }).click();
  await page.getByRole('button', { name: 'Contas da casa', exact: true }).click();
  await page.getByRole('button', { name: 'Nova transação', exact: true }).click();
  await sheet.getByRole('button', { name: 'Mercado', exact: true }).click();
  await sheet.getByLabel('Descrição (opcional)').fill('feira semanal');
  await sheet.getByRole('button', { name: 'Desarquivar “Feira semanal”' }).click();
  await expect(sheet.getByLabel('Valor')).toHaveValue('3500');
  expect(auth.finance.items.find((item) => item.name === 'Feira semanal')).toMatchObject({
    recurrence: 'weekly',
    next_due_on: nextDueKey,
    archived_at: null,
  });
  await sheet.getByRole('button', { name: 'Fechar', exact: true }).click();
  await page.getByRole('button', { name: 'Descartar', exact: true }).click();
  await page.getByRole('button', { name: 'Abrir menu principal' }).click();
  await page.getByRole('button', { name: 'Categorias', exact: true }).click();
  await page.getByRole('button', { name: 'Gerenciar itens de Mercado' }).click();
  await saved.click();
  await sheet.getByRole('button', { name: 'Excluir', exact: true }).click();
  await sheet.getByRole('button', { name: 'Confirmar exclusão' }).click();
  await expect(saved).toHaveCount(0);
  expect(auth.finance.items.some((item) => item.name === 'Feira semanal')).toBe(false);
});

test('reveals more transaction rows on demand and keeps the full day total', async ({
  page,
  auth,
}) => {
  const [expense] = auth.finance.rows;
  auth.finance.rows.push(
    ...Array.from({ length: 120 }, (_, index) => ({
      ...expense,
      id: `batch-${index}`,
      description: `Compra ${index}`,
      amount_cents: 100,
    })),
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  const main = page.getByRole('main', { name: 'Transações' });
  const firstBatch = main.getByRole('listitem');
  await expect(firstBatch).toHaveCount(100);
  await expect(main.getByRole('heading', { name: /Gastos do dia R\$ 132,00/ })).toBeVisible();
  const more = main.getByRole('button', { name: 'Mostrar mais transações' });
  await more.focus();
  await more.press('Enter');
  await expect(firstBatch).toHaveCount(122);
  const revealed = firstBatch.nth(100).getByRole('button');
  await expect(revealed).toBeFocused();
  await revealed.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Editar transação' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(revealed).toBeFocused();
  await expect(more).toHaveCount(0);
});

test('keeps totals and controls fixed while transaction rows scroll on phone and desktop', async ({
  page,
  auth,
}) => {
  const example = auth.finance.rows[0];
  auth.finance.rows.push(
    ...Array.from({ length: 25 }, (_, index) => ({
      ...example,
      id: `row-${index}`,
      description: `Movimento ${index}`,
    })),
  );
  await page.setViewportSize({ width: 390, height: 760 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  const totals = page.locator('dl');
  await expect(totals).toBeVisible();
  const [expenses, income] = await Promise.all([
    totals.getByText('Gastos', { exact: true }).boundingBox(),
    totals.getByText('Entradas', { exact: true }).boundingBox(),
  ]);
  expect(expenses!.y).toBe(income!.y);
  expect(expenses!.x).toBeLessThan(income!.x);
  expect((await totals.boundingBox())!.height).toBeLessThan(60);
  const filters = page.getByRole('group', { name: 'Filtros' });
  const chooser = filters.getByRole('button', { name: /Selecionar período/ });
  const wallet = filters.getByRole('combobox', { name: 'Carteira ativa' });
  expect((await wallet.boundingBox())!.width).toBeCloseTo((await chooser.boundingBox())!.width);
  const navbar = page.getByRole('banner');
  const floatingAdd = navbar.getByRole('button', { name: 'Nova transação', exact: true });
  await expect(floatingAdd).toHaveText('');
  await expect(floatingAdd).toHaveCSS('position', 'fixed');
  const floatingPosition = (await floatingAdd.boundingBox())!;
  expect(floatingPosition.x + floatingPosition.width).toBe(390 - 16);
  expect(floatingPosition.y + floatingPosition.height).toBe(760 - 16);
  const before = await Promise.all([
    chooser.boundingBox(),
    totals.boundingBox(),
    navbar.boundingBox(),
  ]);
  await page.locator('.finance-scroll').evaluate((node) => node.scrollTo(0, 350));
  expect(await page.locator('.finance-scroll').evaluate((node) => node.scrollTop)).toBeGreaterThan(
    0,
  );
  expect(
    await Promise.all([chooser.boundingBox(), totals.boundingBox(), navbar.boundingBox()]),
  ).toEqual(before);
  expect(await floatingAdd.boundingBox()).toEqual(floatingPosition);
  const list = page.locator('.finance-scroll');
  await list.evaluate((node) => node.scrollTo(0, node.scrollHeight));
  const lastRow = (await list.getByRole('button').last().boundingBox())!;
  expect(lastRow.y + lastRow.height).toBeLessThan(floatingPosition.y);
  await floatingAdd.click();
  await expect(page.getByRole('dialog', { name: 'Nova transação' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(floatingAdd).toBeFocused();
  await chooser.focus();
  await page.keyboard.press('Enter');
  for (const shortcut of ['Hoje', 'Este mês', 'Este ano', 'Últimos 7 dias']) {
    await expect(page.getByRole('button', { name: shortcut, exact: true })).toBeVisible();
  }
  await page.keyboard.press('Escape');
  await expect(chooser).toBeFocused();
  const menu = page.getByRole('button', { name: 'Abrir menu principal' });
  await menu.click();
  const menuSheet = page.getByRole('dialog', { name: 'Menu principal' });
  await expect(menuSheet).toHaveCSS('bottom', '0px');
  const menuLabels = ['Visão geral', 'Categorias', 'Carteiras', 'Conta'];
  await expect(menuSheet.getByRole('navigation').getByRole('button')).toHaveText(menuLabels);
  await menuSheet.getByRole('button', { name: 'Nova transação' }).click();
  await expect(page.getByRole('dialog', { name: 'Nova transação' })).toBeVisible();
  await expect(menuSheet).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await menu.click();
  await page.locator('[data-slot="sheet-backdrop"]').click({ position: { x: 20, y: 20 } });
  await expect(menuSheet).toBeHidden();
  await expect(menu).toBeFocused();
  await menu.click();
  await page.setViewportSize({ width: 1440, height: 840 });
  await expect(menuSheet).toBeHidden();
  await expect(
    navbar.getByRole('navigation', { name: 'Menu principal' }).getByRole('button'),
  ).toHaveText(menuLabels);
  const desktopAdd = navbar.getByRole('button', { name: 'Nova transação', exact: true });
  await expect(desktopAdd).toHaveCount(1);
  await expect(desktopAdd).toHaveText('Nova transação');
  expect((await totals.boundingBox())!.height).toBeLessThan(60);
  expect((await wallet.boundingBox())!.width).toBeCloseTo((await chooser.boundingBox())!.width);
  const transactions = page.getByRole('main', { name: 'Transações' });
  const desktopColumn = (await transactions.boundingBox())!;
  expect(desktopColumn.width).toBe(768);
  for (const name of menuLabels) {
    await navbar.getByRole('button', { name, exact: true }).click();
    const column = (await page.getByRole('main', { name, exact: true }).boundingBox())!;
    expect(column.width).toBe(desktopColumn.width);
    expect(column.x).toBe(desktopColumn.x);
  }
});

test('keeps the two mobile add entry points when the transaction list is empty', async ({
  page,
  auth,
}) => {
  auth.finance.rows.length = 0;
  await page.setViewportSize({ width: 390, height: 760 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  await expect(page.getByText('Nenhuma transação no período')).toBeVisible();
  const add = page.getByRole('button', { name: 'Nova transação', exact: true });
  await expect(add).toHaveCount(1);
  await expect(add).toHaveCSS('position', 'fixed');
  await page.getByRole('button', { name: 'Abrir menu principal' }).click();
  await expect(
    page
      .getByRole('dialog', { name: 'Menu principal' })
      .getByRole('button', { name: 'Nova transação' }),
  ).toBeEnabled();
});

test('scrolls category and wallet lists independently of their controls', async ({
  page,
  auth,
}) => {
  const [category] = auth.finance.categories;
  const [wallet] = auth.finance.wallets;
  const [row] = auth.finance.rows;
  for (let index = 0; index < 20; index++) {
    auth.finance.categories.push({
      ...category,
      id: `category-${index}`,
      name: `Categoria ${index}`,
    });
    auth.finance.wallets.push({ ...wallet, id: `wallet-${index}`, name: `Carteira ${index}` });
    auth.finance.rows.push({ ...row, id: `row-${index}` });
  }
  await page.setViewportSize({ width: 390, height: 640 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  const menu = page.getByRole('button', { name: 'Abrir menu principal' });
  await menu.click();
  await page.getByRole('button', { name: 'Categorias', exact: true }).click();

  const categories = page.getByRole('main', { name: 'Categorias' });
  await categories.getByRole('button', { name: 'Ver transações de Mercado' }).click();
  const history = page.getByRole('dialog', { name: 'Mercado' });
  const close = history.getByRole('button', { name: 'Fechar' });
  await close.click({ trial: true });
  const historyControls = [history.getByRole('heading', { name: 'Mercado' }), close];
  const historyPositions = await Promise.all(
    historyControls.map((control) => control.boundingBox()),
  );
  const historyList = history.locator('.finance-scroll');
  await historyList.hover();
  await page.mouse.wheel(0, 400);
  await expect.poll(() => historyList.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
  expect(await Promise.all(historyControls.map((control) => control.boundingBox()))).toEqual(
    historyPositions,
  );
  await close.click();

  for (const [view, controlName] of [
    ['Categorias', 'Nova categoria'],
    ['Carteiras', 'Nova carteira'],
  ]) {
    if (view === 'Carteiras') {
      await menu.click();
      await page.getByRole('button', { name: view, exact: true }).click();
    }
    const main = page.getByRole('main', { name: view });
    const control = main.getByRole('button', { name: controlName });
    const position = await control.boundingBox();
    expect(position).not.toBeNull();
    const list = main.locator('.finance-scroll');
    await list.hover();
    await page.mouse.wheel(0, 400);
    await expect.poll(() => list.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
    expect(await control.boundingBox()).toEqual(position);
    expect(await main.evaluate((node) => node.scrollTop)).toBe(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  }
});

test('renames, archives and restores a category from its own card', async ({ page, auth }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  await page.getByRole('button', { name: 'Categorias', exact: true }).click();
  await page.getByRole('button', { name: 'Editar Mercado' }).click();
  await page.getByLabel('Nome da categoria').fill('Supermercado');
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await page.getByRole('button', { name: 'Editar Supermercado' }).click();
  await page.getByRole('button', { name: 'Arquivar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Supermercado' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Mostrar arquivadas' }).click();
  await expect(page.getByText('Arquivada', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Gerenciar itens de Supermercado' })).toHaveCount(
    0,
  );
  await page.getByRole('button', { name: 'Editar Supermercado' }).click();
  await page.getByRole('button', { name: 'Restaurar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Supermercado' })).toBeVisible();
  await expect(page.getByText('Arquivada', { exact: true })).toHaveCount(0);
  expect(
    auth.finance.categories.find((category) => category.name === 'Supermercado')?.archived_at,
  ).toBeNull();
});

test('hides a revoked wallet on focus and while reconnect checks are pending', async ({
  page,
  context,
  auth,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  await expect(page.getByText('Feira', { exact: true })).toBeVisible();
  const walletPath = /\/rest\/v1\/wallet_members\?/;
  const requested = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  await page.route(walletPath, async (route) => {
    requested.resolve();
    await release.promise;
    await route.fallback();
  });
  try {
    await context.setOffline(true);
    await expect(page.getByText('Você está offline', { exact: true })).toBeVisible();
    await context.setOffline(false);
    await requested.promise;
    const loading = page.getByRole('status').filter({ hasText: 'Carregando carteiras…' });
    await expect(loading.locator('[data-slot="skeleton"]').first()).toBeVisible();
    await expect(page.getByText('Feira', { exact: true })).toHaveCount(0);
    auth.finance.wallets.splice(0, 1);
  } finally {
    release.resolve();
  }
  const wallet = page.getByRole('combobox', { name: 'Carteira ativa' });
  await expect(wallet).toHaveText('Viagem');
  auth.finance.wallets.splice(0, 1);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(wallet).toHaveText('Europa');
});

test('an offline transition cancels a save waiting for its duplicate lookup', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  await page.getByRole('button', { name: 'Nova transação', exact: true }).click();
  await page.getByRole('button', { name: 'Mercado', exact: true }).click();
  await page.getByRole('button', { name: 'Compras', exact: true }).click();
  const requested = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  let writes = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.endsWith('/save_web_transaction')) writes++;
  });
  await page.route(/\/rest\/v1\/transactions\?.*amount_cents=/, async (route) => {
    requested.resolve();
    await release.promise;
    await route.fallback();
  });
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await requested.promise;
  try {
    await context.setOffline(true);
    await expect(page.getByRole('dialog').getByText(/Você está offline/)).toBeVisible();
  } finally {
    release.resolve();
    await context.setOffline(false);
  }
  await expect(page.getByRole('button', { name: 'Salvar', exact: true })).toBeEnabled();
  expect(writes).toBe(0);
});

test('a changed retry after a lost response reports the saved version', async ({ page, auth }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  await page.getByRole('button', { name: 'Nova transação', exact: true }).click();
  await page.getByRole('button', { name: 'Mercado', exact: true }).click();
  await page.getByRole('button', { name: 'Compras', exact: true }).click();
  auth.finance.failures.transactionResponse = true;
  const save = page.getByRole('button', { name: 'Salvar', exact: true });
  await save.click();
  await expect(page.getByText(/Seu rascunho continua aqui/)).toBeVisible();
  await page.getByLabel('Valor').fill('4350');
  await save.click();
  await expect(page.getByText(/Já existe uma versão salva desta transação/)).toBeVisible();
  await expect(page.getByLabel('Valor')).toHaveValue('4350');
  expect(auth.finance.rows.filter((row) => row.description === 'Compras')).toHaveLength(1);
  expect(auth.finance.rows.find((row) => row.description === 'Compras')?.amount_cents).toBe(4200);
  await page.getByRole('button', { name: 'Voltar à lista' }).click();
  await expect(page.getByRole('button', { name: /Mercado Compras/ })).toContainText('42,00');
});

test('sign-out in a second tab cancels a save waiting for its duplicate lookup', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  await page.getByRole('button', { name: 'Nova transação', exact: true }).click();
  await page.getByRole('button', { name: 'Mercado', exact: true }).click();
  await page.getByRole('button', { name: 'Compras', exact: true }).click();
  const requested = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const processed = Promise.withResolvers<void>();
  let writes = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.endsWith('/save_web_transaction')) writes++;
  });
  await page.route(/\/rest\/v1\/transactions\?.*amount_cents=/, async (route) => {
    requested.resolve();
    await release.promise;
    try {
      await route.fallback();
    } finally {
      processed.resolve();
    }
  });
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await requested.promise;
  try {
    const second = await context.newPage();
    await second.goto('/');
    await second.getByRole('button', { name: 'Conta', exact: true }).click();
    await second.getByRole('button', { name: 'Sair', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Entrar com o Google' })).toBeVisible();
  } finally {
    release.resolve();
  }
  await processed.promise;
  expect(writes).toBe(0);
});

test('retains a draft through a transient membership failure and restores it on retry', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  await page.getByRole('button', { name: 'Nova transação', exact: true }).click();
  await page.getByRole('button', { name: 'Mercado', exact: true }).click();
  await page.getByLabel('Valor').fill('4321');
  await context.setOffline(true);
  await expect(page.getByRole('dialog').getByText(/Você está offline/)).toBeVisible();
  const walletPath = /\/rest\/v1\/wallet_members\?/;
  const failAccessCheck = (route: import('@playwright/test').Route) =>
    route.fulfill({ status: 503, json: { message: 'Synthetic service outage' } });
  await page.route(walletPath, failAccessCheck);
  await context.setOffline(false);
  await expect(page.getByRole('button', { name: 'Tentar novamente', exact: true })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.unroute(walletPath, failAccessCheck);
  await page.getByRole('button', { name: 'Tentar novamente', exact: true }).click();
  await expect(page.getByRole('dialog').getByLabel('Valor')).toHaveValue('4321');
  await expect(page.getByRole('button', { name: 'Salvar', exact: true })).toBeEnabled();
});

test('updates the roster in an open draft when polling detects a member change', async ({
  page,
  auth,
}) => {
  await page.clock.install();
  const wallet = auth.finance.wallets[0];
  wallet.memberIds = [owner, familyMember, thirdMember];
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  await page.getByRole('button', { name: 'Nova transação', exact: true }).click();
  await page.getByRole('button', { name: 'Mercado', exact: true }).click();
  await page.getByLabel('Valor').fill('4321');
  await page.getByRole('button', { name: 'Ana', exact: true }).click();
  wallet.memberIds = [owner, thirdMember, 'replacement-member'];
  auth.finance.categories[0].name = 'Supermercado';
  auth.finance.items[0].name = 'Compras da semana';
  await page.clock.fastForward(31_000);
  await expect(page.getByText(/O beneficiário selecionado saiu da carteira/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ana', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Outra pessoa', exact: true })).toBeVisible();
  await expect(page.getByLabel('Valor')).toHaveValue('4321');
  await expect(page.getByRole('button', { name: 'Salvar', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Supermercado', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'Compras da semana', exact: true }).click();
  await expect(page.getByLabel('Valor')).toHaveValue('4321');
  await page.getByRole('button', { name: 'Bruno', exact: true }).click();
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(auth.finance.rows[0]).toMatchObject({
    on_behalf_of: thirdMember,
    category_item_id: 'groceries',
    description: 'Compras da semana',
  });
});

test('requires explicit attribution resolution before editing a historical transaction', async ({
  page,
  auth,
}) => {
  auth.finance.wallets[0].memberIds = [owner];
  const transaction = auth.finance.rows[0];
  transaction.on_behalf_of = familyMember;
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  await page.getByRole('button', { name: /Mercado Feira/ }).click();
  await expect(page.getByText(/O beneficiário original saiu da carteira/)).toBeVisible();
  await page.getByLabel('Valor').fill('1500');
  const save = page.getByRole('button', { name: 'Salvar', exact: true });
  await expect(save).toBeDisabled();
  expect(transaction.on_behalf_of).toBe(familyMember);
  await page.getByRole('button', { name: 'Remover beneficiário', exact: true }).click();
  await save.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(transaction).toMatchObject({ amount_cents: 1500, on_behalf_of: null });
});

test('dismissing the item sheet keeps unsaved item changes until discarded', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  await page.getByRole('button', { name: 'Categorias', exact: true }).click();
  const manage = page.getByRole('button', { name: 'Gerenciar itens de Mercado' });
  const sheet = page.getByRole('dialog');
  await manage.click();
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);

  await manage.click();
  await sheet.getByRole('button', { name: 'Adicionar item' }).click();
  await sheet.getByLabel('Nome do item').fill('Feira');
  const discard = page.getByRole('alertdialog', { name: 'Descartar alterações do item?' });
  await page.keyboard.press('Escape');
  await expect(discard).toBeVisible();
  await discard.getByRole('button', { name: 'Continuar editando' }).click();
  await expect(sheet.getByLabel('Nome do item')).toHaveValue('Feira');
  await page.keyboard.press('Escape');
  await discard.getByRole('button', { name: 'Descartar' }).click();
  await expect(sheet).toHaveCount(0);
});

test('deletes a transaction only after confirmation and keeps it when deletion fails', async ({
  page,
  auth,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar com o Google' }).click();
  const row = page.getByRole('button', { name: /Mercado Feira/ });
  await row.click();
  const sheet = page.getByRole('dialog', { name: 'Editar transação' });
  const remove = sheet.getByRole('button', { name: 'Excluir', exact: true });
  const confirm = page.getByRole('alertdialog', { name: 'Excluir esta transação?' });
  await remove.click();
  await expect(confirm).toContainText('R$ 12,00 em Mercado, hoje.');
  await confirm.getByRole('button', { name: 'Cancelar' }).click();
  await expect(confirm).toHaveCount(0);
  await expect(sheet).toBeVisible();

  auth.finance.failures.deletion = true;
  await remove.click();
  await confirm.getByRole('button', { name: 'Excluir' }).click();
  await expect(sheet.getByText(/A transação não foi excluída/)).toBeVisible();
  expect(auth.finance.rows.some((value) => value.description === 'Feira')).toBe(true);

  await remove.click();
  await confirm.getByRole('button', { name: 'Excluir' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(row).toHaveCount(0);
  expect(auth.finance.rows.some((value) => value.description === 'Feira')).toBe(false);
});
