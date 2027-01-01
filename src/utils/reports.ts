import * as XLSX from 'xlsx';
import { OrderDoc, ShopDoc } from '../types/firebase';
import { formatINR } from './format';

/**
 * Generates and downloads a real multi-sheet Excel (.xlsx) workbook containing:
 *  - Sales Summary (orders)
 *  - City Report (city-wise GMV, orders, delivered)
 *  - Category Report (category-wise GMV, orders)
 */
export function exportDukanGoExcelReport(params: {
  orders: OrderDoc[];
  shops: ShopDoc[];
  fileNamePrefix?: string;
}): void {
  const { orders, shops, fileNamePrefix = 'dukango-report' } = params;
  const shopById = new Map(shops.map((s) => [s.id, s]));

  const validOrders = orders.filter(
    (o) => o.status !== 'REJECTED' && o.status !== 'CANCELLED_BY_CUSTOMER'
  );

  // Sheet 1: Order Sales
  const salesRows = orders.map((o) => {
    const shop = shopById.get(o.shopId);
    const created = o.createdAt?.toDate ? o.createdAt.toDate().toLocaleString('en-IN') : '';
    return {
      'Order #': o.orderNumber,
      Date: created,
      City: shop?.city || 'Rewari',
      Shop: o.shopName,
      Category: o.shopCategory,
      Customer: o.customerName,
      Rider: o.riderName || '-',
      'Payment Mode':
        o.paymentMode === 'RAZORPAY'
          ? 'Razorpay Online'
          : o.paymentMode === 'COD'
            ? 'COD'
            : o.paymentMode,
      'Payment Ref': o.razorpay_payment_id || '-',
      Status: o.status,
      'Subtotal (INR)': o.subtotal || 0,
      'Delivery Fee (INR)': o.deliveryFee || 0,
      'Total (INR)': o.totalAmount || 0,
      'Rider Earning (INR)': o.riderEarningAmount ?? o.riderEarning ?? 0,
    };
  });

  // Sheet 2: City-wise breakdown
  const cityMap = new Map<string, { city: string; orders: number; delivered: number; gmv: number }>();
  for (const o of validOrders) {
    const city = (shopById.get(o.shopId)?.city || 'Rewari').trim();
    const cur = cityMap.get(city) || { city, orders: 0, delivered: 0, gmv: 0 };
    cur.orders += 1;
    if (o.status === 'DELIVERED') cur.delivered += 1;
    cur.gmv += o.totalAmount || 0;
    cityMap.set(city, cur);
  }
  const cityRows = Array.from(cityMap.values())
    .sort((a, b) => b.gmv - a.gmv)
    .map((c) => ({
      City: c.city,
      Orders: c.orders,
      Delivered: c.delivered,
      'GMV / Sales (INR)': Math.round(c.gmv),
      'Avg Order (INR)': c.orders > 0 ? Math.round(c.gmv / c.orders) : 0,
    }));

  // Sheet 3: Category-wise breakdown
  const catMap = new Map<string, { category: string; orders: number; gmv: number }>();
  for (const o of validOrders) {
    const cat = o.shopCategory || 'Other';
    const cur = catMap.get(cat) || { category: cat, orders: 0, gmv: 0 };
    cur.orders += 1;
    cur.gmv += o.totalAmount || 0;
    catMap.set(cat, cur);
  }
  const catRows = Array.from(catMap.values())
    .sort((a, b) => b.gmv - a.gmv)
    .map((c) => ({
      Category: c.category,
      Orders: c.orders,
      'GMV / Sales (INR)': Math.round(c.gmv),
      'Avg Order (INR)': c.orders > 0 ? Math.round(c.gmv / c.orders) : 0,
    }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(salesRows.length ? salesRows : [{ Note: 'No orders yet' }]),
    'Sales Orders'
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(cityRows.length ? cityRows : [{ Note: 'No city data yet' }]),
    'By City'
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(catRows.length ? catRows : [{ Note: 'No category data yet' }]),
    'By Category'
  );

  const dateStamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `${fileNamePrefix}-${dateStamp}.xlsx`);
}

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Prints a clean Order Receipt / Bill of Supply via a hidden iframe (safe in iframes / WebViews,
 * no window.open popups blocked, fully HTML-escaped).
 */
export function printBillOfSupply(order: OrderDoc, shop?: ShopDoc): void {
  const created = order.createdAt?.toDate
    ? order.createdAt.toDate().toLocaleString('en-IN')
    : new Date().toLocaleString('en-IN');

  const itemRows = order.items
    .map(
      (it) => `
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;">${escapeHtml(it.name)} <span style="color:#6b7280;font-size:11px;">(${escapeHtml(it.unit)})</span></td>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;text-align:center;">${escapeHtml(it.quantity)}</td>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;text-align:right;">${escapeHtml(formatINR(it.price))}</td>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;text-align:right;font-weight:700;">${escapeHtml(formatINR(it.price * it.quantity))}</td>
      </tr>`
    )
    .join('');

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Bill of Supply - ${escapeHtml(order.orderNumber)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #111827; padding: 28px; max-width: 680px; margin: 0 auto; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #111827; padding-bottom: 14px; }
    .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 18px; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; margin-top: 20px; font-size: 13px; }
    th { text-align: left; font-size: 11px; text-transform: uppercase; color: #6b7280; padding-bottom: 8px; border-bottom: 1px solid #111827; }
    .totals { margin-top: 16px; margin-left: auto; width: 260px; font-size: 13px; }
    .row { display: flex; justify-content: space-between; padding: 4px 0; }
    .grand { border-top: 2px solid #111827; margin-top: 6px; padding-top: 8px; font-size: 16px; font-weight: 800; }
    .footer { margin-top: 28px; padding-top: 12px; border-top: 1px dashed #d1d5db; font-size: 11px; color: #6b7280; text-align: center; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div style="font-size:22px;font-weight:900;letter-spacing:-0.02em;">Dukan<span style="color:#ff5a36;">Go</span></div>
      <div style="font-size:12px;color:#4b5563;margin-top:2px;">Bill of Supply / Order Receipt</div>
    </div>
    <div style="text-align:right;font-size:12px;">
      <div style="font-weight:800;font-size:14px;">${escapeHtml(order.orderNumber)}</div>
      <div style="color:#4b5563;">${escapeHtml(created)}</div>
      <div style="color:#047857;font-weight:700;margin-top:2px;">${escapeHtml(order.paymentMode === 'COD' ? 'Cash on Delivery' : order.paymentMode === 'RAZORPAY' ? 'Paid via Razorpay' : `Paid (${order.paymentMode})`)}</div>
    </div>
  </div>
  <div class="meta">
    <div>
      <div style="font-size:11px;font-weight:700;color:#6b7280;text-transform:uppercase;">Sold By</div>
      <div style="font-weight:800;margin-top:3px;">${escapeHtml(shop?.name || order.shopName)}</div>
      <div style="color:#4b5563;margin-top:2px;">${escapeHtml(shop?.address || order.shopAddress)}</div>
    </div>
    <div>
      <div style="font-size:11px;font-weight:700;color:#6b7280;text-transform:uppercase;">Deliver To</div>
      <div style="font-weight:800;margin-top:3px;">${escapeHtml(order.customerName)}</div>
      <div style="color:#4b5563;margin-top:2px;">${escapeHtml(order.deliveryAddress)}</div>
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Item</th>
        <th style="text-align:center;">Qty</th>
        <th style="text-align:right;">Rate</th>
        <th style="text-align:right;">Amount</th>
      </tr>
    </thead>
    <tbody>${itemRows}</tbody>
  </table>
  <div class="totals">
    <div class="row"><span>Item Subtotal</span><span>${escapeHtml(formatINR(order.subtotal))}</span></div>
    ${order.couponDiscount ? `<div class="row" style="color:#047857;"><span>Coupon (${escapeHtml(order.couponCode || '')})</span><span>−${escapeHtml(formatINR(order.couponDiscount))}</span></div>` : ''}
    <div class="row"><span>Delivery Fee</span><span>${escapeHtml(formatINR(order.deliveryFee))}</span></div>
    ${order.platformFee ? `<div class="row"><span>Platform Fee</span><span>${escapeHtml(formatINR(order.platformFee))}</span></div>` : ''}
    <div class="row grand"><span>Total</span><span>${escapeHtml(formatINR(order.totalAmount))}</span></div>
    ${order.razorpay_payment_id ? `<div style="font-size:10px;color:#6b7280;margin-top:6px;">Payment ID: ${escapeHtml(order.razorpay_payment_id)}</div>` : ''}
  </div>
  <div class="footer">Computer-generated Bill of Supply · DukanGo Hyperlocal Delivery</div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
    window.setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        window.setTimeout(() => {
          iframe.remove();
        }, 1200);
      }
    }, 250);
  } else {
    iframe.remove();
  }
}
