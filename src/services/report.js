import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { formatPrice } from '../utils/format';
import { order } from '../utils/inventory';

export function report(items, { stats, rows, model, notice, note }) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const date = new Date().toLocaleString('es-BO');
  function table(y, head, body) {
    autoTable(doc, {
      startY: y,
      head: [head],
      body,
      margin: { top: 22, bottom: 18 },
      styles: { fontSize: 9, cellPadding: 2.5 },
      headStyles: { fillColor: [9, 105, 85] },
      alternateRowStyles: { fillColor: [242, 247, 246] },
      rowPageBreak: 'avoid',
    });
  }
  doc.setTextColor(24, 48, 50).setFontSize(20).text('Inventario de computación', 14, 29);
  doc
    .setFontSize(10)
    .text(
      items.length +
        ' productos   /   ' +
        stats.units +
        ' unidades   /   Valor ' +
        formatPrice(stats.value),
      14,
      37
    );
  doc.text(
    'Compra sugerida: ' + stats.count + ' unidades   /   Presupuesto ' + formatPrice(stats.budget),
    14,
    44
  );
  table(
    50,
    ['Producto / Marca', 'Categoría', 'Precio', 'Stock', 'Mín.', 'Obj.', 'Comprar'],
    items.map((p) => [
      p.nombre + ' / ' + p.marca,
      p.categoria,
      formatPrice(p.precio),
      p.stock,
      p.stockMinimo,
      p.stockObjetivo,
      order(p),
    ])
  );
  const body = rows.map((p) => [
    p.nombre,
    p.cantidad,
    formatPrice(p.cantidad * p.precio),
    (p.ia ? 'IA · ' : 'Regla · ') + p.explicacion,
  ]);
  if (!body.length)
    body.push(['Sin compras pendientes', 0, '—', 'No hay productos que requieran reposición.']);
  let y = doc.lastAutoTable.finalY + 9;
  if (y > 252) {
    doc.addPage();
    y = 23;
  }
  table(y, ['Prioridad de compra', 'Uds.', 'Importe', 'Análisis y anotaciones'], body);
  table(
    doc.lastAutoTable.finalY + 7,
    [model ? 'Ollama local · ' + model : 'Cálculo local sin IA'],
    [
      [
        [
          note,
          notice,
          'Las cantidades se calculan al alcanzar el mínimo. El importe usa el precio registrado.',
        ]
          .filter(Boolean)
          .join('\n'),
      ],
    ]
  );
  const pages = doc.getNumberOfPages();
  for (let n = 1; n <= pages; n++) {
    doc.setPage(n).setFontSize(9).setTextColor(32, 97, 86);
    doc.text('NEXO    /    CONTROL DE STOCK', 14, 13);
    doc.text(date, 196, 13, { align: 'right' });
    doc.text('Página ' + n + ' de ' + pages, 196, 288, { align: 'right' });
  }
  doc.save('Inventario-Nexo.pdf');
}
