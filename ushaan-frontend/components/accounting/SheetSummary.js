// Use the published totals if individual records from an older sheet are missing.
function breakdown(rows, total, fallback) {
  if (!total) return [];
  const cents = rows?.reduce((sum, row) => sum + Math.round(row.amount * 100), 0);
  return cents === Math.round(total * 100) ? rows : [{ label: fallback, amount: total }];
}

export function collected(sheet) {
  return (Number(sheet.totalMemberIncome) + Number(sheet.totalFineIncome || 0)
    + Number(sheet.totalOtherIncome || 0)).toFixed(2);
}

export default function SheetSummary({ sheet, cards = false }) {
  const income = breakdown(sheet.incomeByHead, Number(sheet.totalOtherIncome || 0), 'অন্যান্য আয়');
  const expenses = breakdown(sheet.expensesByHead,
    Number(sheet.totalGeneralExpense || 0) + Number(sheet.totalSalary || 0), 'সাধারণ খরচ');
  const rows = [
    ['সদস্য চাঁদা', Number(sheet.totalMemberIncome)],
    ...(Number(sheet.totalFineIncome) > 0 ? [['জরিমানা আদায়', Number(sheet.totalFineIncome)]] : []),
    ...income.map(row => ['আয় · ' + row.label, row.amount]),
    ['প্রজেক্ট আয়', Number(sheet.totalProjectIncome)],
    ['মূলধন ফেরত', Number(sheet.totalCapitalReturn || 0)],
    ['প্রজেক্ট বিনিয়োগ', -Number(sheet.totalProjectExpense || 0)],
    ...expenses.map(row => ['খরচ · ' + row.label, -row.amount]),
  ];
  const net = rows.reduce((sum, [, amount]) => sum + Math.round(amount * 100), 0) / 100;
  rows.push(['নিট এই মাসে', net]);

  return rows.map(([label, amount], index) => {
    const last = index === rows.length - 1;
    const value = (amount > 0 ? '+' : '') + amount.toFixed(2) + ' ৳';
    return cards ? (
      <div key={index} className={'flex justify-between gap-2 px-4 py-2 rounded-lg text-sm ' +
        (last ? 'bg-mint font-bold' : 'bg-mist')}>
        <span>{label}</span>
        <strong className={amount < 0 ? 'text-danger' : 'text-brand'}>{value}</strong>
      </div>
    ) : (
      <tr key={index} className={last ? 'font-bold' : ''}>
        <td className="border border-black p-1 sm:p-2">{label}</td>
        <td className="border border-black p-1 sm:p-2 text-right">{value}</td>
      </tr>
    );
  });
}
