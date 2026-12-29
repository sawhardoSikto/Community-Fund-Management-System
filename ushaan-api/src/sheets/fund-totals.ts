// The monthly balance includes outstanding capital across all projects. Only
// active capital counts towards assets. Aggregate per project before clamping.
export const monthlyTotals = `
  WITH capital AS (
    SELECT p.id, p.status,
           GREATEST(0, p."openingInvested" +
             COALESCE(SUM(CASE t.type WHEN 'expense' THEN t.amount
                                      WHEN 'capital_return' THEN -t.amount END), 0)) AS outstanding
    FROM project p LEFT JOIN project_transaction t ON t."projectId" = p.id
    GROUP BY p.id
  )
  SELECT
    (SELECT SUM(outstanding) FROM capital) AS invested,
    (SELECT SUM(outstanding) FROM capital WHERE status = 'active') AS active,
    (SELECT SUM(amount) FROM salary WHERE "capturedInMonth" = $1 AND "capturedInYear" = $2) AS salary,
    (SELECT SUM(amount) FROM expense WHERE "capturedInMonth" = $1 AND "capturedInYear" = $2) AS expenses,
    SUM(amount) FILTER (WHERE type = 'profit') AS profit,
    SUM(amount) FILTER (WHERE type = 'capital_return') AS returned,
    SUM(amount) FILTER (WHERE type = 'expense') AS investment
  FROM project_transaction
  WHERE "capturedInMonth" = $1 AND "capturedInYear" = $2
`;

// Overall status counts only transactions captured in published sheets.
// Include projects with an opening balance even when they have no transactions.
export const publishedTotals = `
  WITH published AS (
    SELECT month AS "capturedInMonth", year AS "capturedInYear"
    FROM monthly_sheet WHERE status = 'published'
  ), transactions AS (
    SELECT "projectId",
      SUM(amount) FILTER (WHERE type = 'profit') AS profit,
      SUM(amount) FILTER (WHERE type = 'expense') AS investment,
      SUM(amount) FILTER (WHERE type = 'capital_return') AS returned
    FROM project_transaction JOIN published USING ("capturedInMonth", "capturedInYear")
    GROUP BY "projectId"
  ), projects AS (
    SELECT p.status, t.profit, t.investment, t.returned,
      GREATEST(0, p."openingInvested" + COALESCE(t.investment, 0) - COALESCE(t.returned, 0)) AS outstanding
    FROM project p LEFT JOIN transactions t ON t."projectId" = p.id
  )
  SELECT
    (SELECT SUM(amount) FROM payment JOIN published USING ("capturedInMonth", "capturedInYear")
      WHERE status = 'approved') AS payments,
    (SELECT SUM(amount) FROM salary JOIN published USING ("capturedInMonth", "capturedInYear")) AS salary,
    (SELECT SUM(amount) FROM expense JOIN published USING ("capturedInMonth", "capturedInYear")) AS expenses,
    SUM(profit) AS profit, SUM(returned) AS returned, SUM(investment) AS investment,
    SUM(outstanding) AS invested,
    SUM(outstanding) FILTER (WHERE status = 'active') AS active,
    SUM(outstanding) FILTER (WHERE status = 'completed') AS loss
  FROM projects
`;

export interface FundTotals {
  invested: string | null;
  active: string | null;
  salary: string | null;
  expenses: string | null;
  profit: string | null;
  returned: string | null;
  investment: string | null;
}
