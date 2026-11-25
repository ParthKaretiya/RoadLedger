import { Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { TripSettlementReport } from '@/types/fleet';

export function formatSettlementText(report: TripSettlementReport): string {
  const { trip, settlement } = report;
  const balanceLine =
    settlement.remainingAdvance >= 0
      ? `Driver returns cash: ₹${settlement.remainingAdvance}`
      : `Owner reimburses driver: ₹${Math.abs(settlement.remainingAdvance)}`;

  return [
    `ROADLEDGER SETTLEMENT SHEET`,
    `Trip: ${trip.tripCode} (${trip.status.toUpperCase()})`,
    `Route: ${trip.from.address} -> ${trip.to.address}`,
    `Driver: ${trip.driver?.name || '—'} (${trip.driver?.phone || '—'})`,
    `Vehicle: ${trip.vehicle?.number || '—'} (${trip.vehicle?.model || ''})`,
    `GPS Distance: ${trip.distanceKm.toFixed(2)} km`,
    ``,
    `PROFIT & LOSS`,
    `Freight (Revenue): ₹${settlement.freight}`,
    `Total Expenses: -₹${settlement.totalExpenses}`,
    `  Petrol: ₹${settlement.expensesByCategory.petrol || 0} | Toll: ₹${settlement.expensesByCategory.toll || 0} | Food: ₹${settlement.expensesByCategory.food || 0} | Repair: ₹${settlement.expensesByCategory.repair || 0}`,
    `Driver Pay: -₹${settlement.driverPay}`,
    `NET TRIP PROFIT: ₹${settlement.profit}`,
    ``,
    `ADVANCE WALLET`,
    `Advance Given: ₹${settlement.advanceGiven}`,
    `Cash Spent: ₹${settlement.cashSpent}`,
    balanceLine,
  ].join('\n');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function buildSettlementHtml(report: TripSettlementReport): string {
  const { trip, settlement, expenses } = report;
  const balanceText =
    settlement.remainingAdvance >= 0
      ? `Driver returns ₹${settlement.remainingAdvance}`
      : `Reimburse driver ₹${Math.abs(settlement.remainingAdvance)}`;

  const rows = expenses
    .map(
      (e) => `
      <tr>
        <td>${escapeHtml(e.type.toUpperCase())}</td>
        <td>${escapeHtml(e.paymentMode.replace('_', ' '))}</td>
        <td>₹${e.amount}</td>
        <td>${e.flags.offRoute ? `Off-route (${e.flags.offRouteKm} km)` : e.flags.mileageAlert ? 'Mileage alert' : 'OK'}</td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
  <html>
    <head>
      <meta charset="utf-8" />
      <style>
        body { font-family: Helvetica, Arial, sans-serif; padding: 24px; color: #0F172A; }
        h1 { margin: 0 0 4px; color: #1D4ED8; }
        .sub { color: #475569; margin-bottom: 18px; font-size: 13px; }
        .box { border: 1px solid #CBD5E1; border-radius: 8px; padding: 14px; margin-bottom: 14px; }
        .row { display: flex; justify-content: space-between; margin: 6px 0; font-size: 14px; }
        .total { font-weight: bold; font-size: 16px; border-top: 1px solid #CBD5E1; padding-top: 8px; margin-top: 8px; }
        table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 12px; }
        th, td { border-bottom: 1px solid #E2E8F0; padding: 6px 4px; text-align: left; }
      </style>
    </head>
    <body>
      <h1>RoadLedger Settlement Sheet</h1>
      <div class="sub">${escapeHtml(trip.tripCode)} · ${escapeHtml(trip.from.address)} → ${escapeHtml(trip.to.address)}</div>

      <div class="box">
        <div class="row"><span>Driver</span><strong>${escapeHtml(trip.driver?.name || '—')}</strong></div>
        <div class="row"><span>Vehicle</span><strong>${escapeHtml(trip.vehicle?.number || '—')}</strong></div>
        <div class="row"><span>Distance</span><strong>${trip.distanceKm.toFixed(2)} km</strong></div>
      </div>

      <div class="box">
        <div class="row"><span>Freight (Revenue)</span><span>₹${settlement.freight}</span></div>
        <div class="row"><span>Total Expenses</span><span>-₹${settlement.totalExpenses}</span></div>
        <div class="row"><span>Driver Pay</span><span>-₹${settlement.driverPay}</span></div>
        <div class="row total"><span>Net Trip Profit</span><span>₹${settlement.profit}</span></div>
      </div>

      <div class="box">
        <div class="row"><span>Advance Given</span><span>₹${settlement.advanceGiven}</span></div>
        <div class="row"><span>Cash Spent</span><span>₹${settlement.cashSpent}</span></div>
        <div class="row total"><span>Settlement Balance</span><span>${escapeHtml(balanceText)}</span></div>
      </div>

      <div class="box">
        <strong>Expenses (${expenses.length})</strong>
        <table>
          <thead><tr><th>Type</th><th>Mode</th><th>Amount</th><th>Check</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="4">No expenses logged</td></tr>'}</tbody>
        </table>
      </div>
    </body>
  </html>`;
}

export async function copySettlement(report: TripSettlementReport): Promise<void> {
  await Clipboard.setStringAsync(formatSettlementText(report));
}

export async function shareSettlementText(
  report: TripSettlementReport
): Promise<void> {
  await Share.share({
    title: `Settlement ${report.trip.tripCode}`,
    message: formatSettlementText(report),
  });
}

export async function shareSettlementPdf(
  report: TripSettlementReport
): Promise<void> {
  const html = buildSettlementHtml(report);
  const { uri } = await Print.printToFileAsync({ html });
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: `Share Settlement ${report.trip.tripCode}`,
    });
  } else {
    await shareSettlementText(report);
  }
}
