import PDFDocument from "pdfkit";

function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toISOString().slice(0, 10);
}

function formatMoney(value, currency = "USD") {
  const num = Number(value ?? 0);
  const symbol = currency === "USD" ? "$" : `${currency} `;
  return `${symbol}${num.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Generates an A4 PDF buffer from a persisted SalesInvoice record.
 * Handles multi-page line item overflow cleanly.
 */
export function buildSalesInvoicePdfBuffer(invoice) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 48,
      bufferPages: true,
      info: {
        Title: `Invoice ${invoice.invoiceNumber}`,
        Author: "Nexora ERP",
      },
    });

    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageWidth = doc.page.width - 96; // 48pt left + right margins
    const left = 48;

    // Header
    doc
      .fontSize(20)
      .font("Helvetica-Bold")
      .fillColor("#0f172a")
      .text("NEXORA ERP", left, 48);

    doc
      .fontSize(10)
      .font("Helvetica")
      .fillColor("#475569")
      .text("Customer Sales Invoice", left, 72);

    // Right-aligned invoice title & status
    doc
      .fontSize(18)
      .font("Helvetica-Bold")
      .fillColor(invoice.status === "VOID" ? "#dc2626" : "#1d4ed8")
      .text(invoice.status === "VOID" ? "INVOICE (VOID)" : "INVOICE", left, 48, {
        width: pageWidth,
        align: "right",
      });

    doc
      .fontSize(11)
      .font("Helvetica-Bold")
      .fillColor("#0f172a")
      .text(invoice.invoiceNumber, left, 72, {
        width: pageWidth,
        align: "right",
      });

    doc.moveTo(left, 96).lineTo(left + pageWidth, 96).strokeColor("#cbd5e1").stroke();

    // Bill To & Invoice Metadata
    const metaTop = 112;
    doc
      .fontSize(9)
      .font("Helvetica-Bold")
      .fillColor("#64748b")
      .text("BILL TO", left, metaTop);

    doc
      .fontSize(11)
      .font("Helvetica-Bold")
      .fillColor("#0f172a")
      .text(invoice.customerName || "—", left, metaTop + 14, { width: 250 });

    let billY = doc.y + 2;
    doc.fontSize(9).font("Helvetica").fillColor("#334155");
    if (invoice.customerEmail) {
      doc.text(invoice.customerEmail, left, billY, { width: 250 });
      billY = doc.y + 2;
    }
    if (invoice.customerPhone) {
      doc.text(invoice.customerPhone, left, billY, { width: 250 });
      billY = doc.y + 2;
    }
    if (invoice.customerAddress) {
      doc.text(invoice.customerAddress, left, billY, { width: 250 });
      billY = doc.y + 2;
    }

    const rightColX = left + 290;
    const metaRows = [
      ["Invoice Date:", formatDate(invoice.invoiceDate)],
      ["Due Date:", formatDate(invoice.dueDate)],
      ["Sales Order:", invoice.salesOrderId ? invoice.salesOrderId.slice(0, 8).toUpperCase() : "—"],
      ["Status:", invoice.status],
      ["Currency:", invoice.currency || "USD"],
    ];

    let metaY = metaTop;
    for (const [label, val] of metaRows) {
      doc.fontSize(9).font("Helvetica-Bold").fillColor("#64748b").text(label, rightColX, metaY);
      doc
        .fontSize(9)
        .font("Helvetica")
        .fillColor("#0f172a")
        .text(String(val), rightColX + 85, metaY, { width: pageWidth - 290 - 85, align: "right" });
      metaY += 15;
    }

    // Table Header
    const drawTableHeader = (yPos) => {
      doc.rect(left, yPos, pageWidth, 22).fill("#f1f5f9");
      doc.fontSize(8.5).font("Helvetica-Bold").fillColor("#334155");
      doc.text("ITEM / SKU", left + 8, yPos + 7, { width: 220 });
      doc.text("UNIT", left + 232, yPos + 7, { width: 50 });
      doc.text("QTY", left + 286, yPos + 7, { width: 55, align: "right" });
      doc.text("UNIT PRICE", left + 346, yPos + 7, { width: 70, align: "right" });
      doc.text("LINE TOTAL", left + 420, yPos + 7, { width: 72, align: "right" });
      return yPos + 26;
    };

    let y = Math.max(billY, metaY) + 20;
    y = drawTableHeader(y);

    const items = invoice.items || [];
    for (const item of items) {
      if (y > doc.page.height - 140) {
        doc.addPage();
        y = drawTableHeader(48);
      }

      doc.fontSize(9.5).font("Helvetica-Bold").fillColor("#0f172a");
      doc.text(item.productName || "—", left + 8, y, { width: 220 });
      const nameEndY = doc.y;

      doc.fontSize(8).font("Helvetica").fillColor("#64748b");
      doc.text(item.productSku || "", left + 8, nameEndY, { width: 220 });
      const rowBottomY = Math.max(doc.y + 4, y + 20);

      doc.fontSize(9).font("Helvetica").fillColor("#334155");
      doc.text(item.productUnit || "piece", left + 232, y + 2, { width: 50 });
      doc.text(String(item.quantity), left + 286, y + 2, { width: 55, align: "right" });
      doc.text(formatMoney(item.unitPrice, invoice.currency), left + 346, y + 2, {
        width: 70,
        align: "right",
      });
      doc.font("Helvetica-Bold").fillColor("#0f172a");
      doc.text(formatMoney(item.lineTotal, invoice.currency), left + 420, y + 2, {
        width: 72,
        align: "right",
      });

      doc
        .moveTo(left, rowBottomY)
        .lineTo(left + pageWidth, rowBottomY)
        .strokeColor("#e2e8f0")
        .stroke();

      y = rowBottomY + 6;
    }

    if (y > doc.page.height - 130) {
      doc.addPage();
      y = 48;
    }

    // Totals block
    y += 10;
    const totalsX = left + 310;
    doc.fontSize(9.5).font("Helvetica").fillColor("#475569").text("Subtotal:", totalsX, y);
    doc
      .fontSize(9.5)
      .font("Helvetica")
      .fillColor("#0f172a")
      .text(formatMoney(invoice.subtotal, invoice.currency), totalsX + 80, y, {
        width: pageWidth - 390,
        align: "right",
      });

    y += 18;
    doc.moveTo(totalsX, y - 4).lineTo(left + pageWidth, y - 4).strokeColor("#cbd5e1").stroke();
    doc.fontSize(11).font("Helvetica-Bold").fillColor("#0f172a").text("Total:", totalsX, y);
    doc
      .fontSize(11)
      .font("Helvetica-Bold")
      .fillColor("#0f172a")
      .text(formatMoney(invoice.total, invoice.currency), totalsX + 80, y, {
        width: pageWidth - 390,
        align: "right",
      });

    if (invoice.notes) {
      y += 30;
      doc.fontSize(8.5).font("Helvetica-Bold").fillColor("#64748b").text("NOTES", left, y);
      doc
        .fontSize(9)
        .font("Helvetica")
        .fillColor("#334155")
        .text(invoice.notes, left, y + 12, { width: pageWidth });
    }

    if (invoice.status === "VOID" && invoice.voidReason) {
      y = doc.y + 16;
      doc
        .fontSize(8.5)
        .font("Helvetica-Bold")
        .fillColor("#dc2626")
        .text(`VOID REASON: ${invoice.voidReason}`, left, y, { width: pageWidth });
    }

    // Page footer
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i += 1) {
      doc.switchToPage(i);
      doc
        .fontSize(8)
        .font("Helvetica")
        .fillColor("#94a3b8")
        .text(
          `Nexora ERP · Generated from persisted invoice ${invoice.invoiceNumber} · Page ${i + 1} of ${range.count}`,
          left,
          doc.page.height - 40,
          { width: pageWidth, align: "center" }
        );
    }

    doc.end();
  });
}
