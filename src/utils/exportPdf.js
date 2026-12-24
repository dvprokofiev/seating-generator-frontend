/*
 * Copyright (C) 2026 Прокофьев Даниил <d@dvprokofiev.ru>
 * Лицензировано под GNU Affero General Public License v3.0
 * Часть проекта генератора рассадок
 */
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

// exportSeatingToPDF generates and downloads landscape A4 PDF for `seatingArray`
export async function exportSeatingToPDF(className, classConfig, seatingArray) {
  if (!classConfig || !Array.isArray(seatingArray) || seatingArray.length === 0) {
    return false;
  }

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  try {
    const fontUrl = '/fonts/Roboto-Regular.ttf';
    const response = await fetch(fontUrl);
    const blob = await response.blob();
    const fontBase64 = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result.split(',')[1]);
      reader.readAsDataURL(blob);
    });
    doc.addFileToVFS('Roboto-Regular.ttf', fontBase64);
    doc.addFont('Roboto-Regular.ttf', 'Roboto', 'normal');
    doc.setFont('Roboto', 'normal');
  } catch (err) {
    // continue with fallback font when custom font fails to load
    void err;
  }

  const { rows, columns, deskType } = classConfig;
  const isDouble = deskType === 'double';
  const pdfColumns = isDouble ? columns * 2 : columns;

  const minColWidth = 30;
  const indexColWidth = 12;

  const totalTableWidth = indexColWidth + pdfColumns * minColWidth;
  const pageWidth = doc.internal.pageSize.getWidth();
  let dynamicMarginLeft = (pageWidth - totalTableWidth) / 2;
  if (dynamicMarginLeft < 15) dynamicMarginLeft = 15;

  const headers = [[]];
  headers[0].push({
    content: '№',
    styles: { halign: 'center', fillColor: [200, 200, 200] },
  });

  if (isDouble) {
    for (let i = 1; i <= columns; i++) {
      headers[0].push({
        content: `Ряд ${i}`,
        colSpan: 2,
        styles: { halign: 'center' },
      });
    }
  } else {
    for (let i = 1; i <= columns; i++) {
      headers[0].push(`Ряд ${i}`);
    }
  }

  const tableBody = [];
  for (let r = 0; r < rows; r++) {
    const tableRow = [];
    tableRow.push({
      content: `${r + 1}`,
      styles: { fillColor: [245, 245, 245], fontStyle: 'bold' },
    });

    for (let c = 0; c < pdfColumns; c++) {
      const seat = seatingArray.find((s) => s.Row == r && s.Column == c);
      tableRow.push(seat && seat.Student !== '-' ? seat.Student : ' ');
    }
    tableBody.push(tableRow);
  }

  autoTable(doc, {
    head: headers,
    body: tableBody,
    startY: 30,
    theme: 'grid',
    horizontalPageBreak: true,
    horizontalPageBreakRepeat: 0,
    margin: { left: dynamicMarginLeft, top: 30 },
    tableWidth: 'wrap',
    styles: {
      font: 'Roboto',
      fontSize: 8,
      cellPadding: 2,
      valign: 'middle',
      halign: 'center',
      overflow: 'visible',
      minCellWidth: minColWidth,
    },
    headStyles: {
      fillColor: [79, 70, 229],
      textColor: [255, 255, 255],
      fontStyle: 'normal',
    },
    columnStyles: {
      0: { cellWidth: indexColWidth, minCellWidth: indexColWidth },
    },
    didParseCell(data) {
      if (data.column.index > 0) {
        data.cell.styles.cellWidth = minColWidth;
      }
      if (isDouble && data.column.index > 0) {
        const isLastInGroup = data.column.index % 2 === 0;
        if (isLastInGroup || data.section === 'head') {
          data.cell.styles.lineWidth = {
            right: 0.8,
            top: 0.1,
            left: 0.1,
            bottom: 0.1,
          };
        }
      }
    },
    didDrawPage(data) {
      const pWidth = doc.internal.pageSize.getWidth();

      doc.setTextColor(0, 0, 0);
      doc.setFontSize(10);
      doc.text(`Класс: ${className}`, 10, 10);

      if (data.pageNumber === 1) {
        doc.setFillColor(51, 65, 84);
        doc.roundedRect((pWidth - 60) / 2, 12, 60, 6, 1, 1, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(8);
        doc.text('ДОСКА', pWidth / 2, 16, { align: 'center' });
      } else {
        doc.setTextColor(150, 150, 150);
        doc.setFontSize(8);
        doc.text(`Лист ${data.pageNumber}`, pWidth - 20, 10);
      }
    },
  });

  doc.save(`Рассадка_${className}.pdf`);
  return true;
}
