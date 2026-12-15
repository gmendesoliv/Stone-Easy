import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  calcularItem,
  calcularPedido,
  fmtCent,
  fmtMM,
  fmtMts3,
} from './calculo.ts';
import { formatarCNPJ } from './cnpj.ts';
import { normalizarModeloRomaneio } from './modeloRomaneio.ts';
import {
  formatarNomeMaterial,
  normalizarAcabamentoMaterial,
  normalizarTipoMaterial,
  type Empresa,
  type ModeloRomaneio,
  type Pedido,
  type PedidoTotais,
} from '../types/models.ts';

export const AVISO_ATIVO = true;

export const TEXTO_AVISO =
  'O Mármore e o Granito por sua própria natureza estão sujeitos a variações de cor, tonalidades, desenhos e veios e por estas formações naturais não poderão ser recusados ou devolvidos.';

type JsPdfComAutoTable = jsPDF & {
  lastAutoTable?: { finalY: number };
};

function fmtDataBR(iso?: string): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

function getFinalY(doc: JsPdfComAutoTable, fallback: number): number {
  return doc.lastAutoTable?.finalY ?? fallback;
}

export type ModoSaidaPdf = 'baixar' | 'compartilhar';

export function gerarNomeArquivoRomaneio(
  pedido: Pick<Pedido, 'cliente' | 'numero'>
): string {
  const nomeBruto = (pedido.cliente?.nome || 'Cliente')
    .replace(/[/\\:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[. ]+$/g, '')
    .trim();
  const clienteLimpo = nomeBruto || 'Cliente';
  const numeroPart =
    pedido.numero != null
      ? `Nº ${String(pedido.numero).padStart(2, '0')}`
      : 'Aguardando nº';
  return `${clienteLimpo}-Rom. ${numeroPart}.pdf`;
}

export async function gerarPDF(
  pedido: Pedido,
  totaisInformados: PedidoTotais | null,
  empresa: Empresa | null,
  modo: ModoSaidaPdf = 'baixar',
  modeloOverride?: ModeloRomaneio
): Promise<void> {
  const modelo = normalizarModeloRomaneio(
    modeloOverride ?? pedido.modeloRomaneio ?? empresa?.modeloRomaneio
  );

  const doc = new jsPDF({
    orientation: modelo === 'modelo_03' ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
  }) as JsPdfComAutoTable;

  // Recalcula se totais não vierem completos
  const calcPedido = calcularPedido(pedido.itens, pedido.extras);
  const totais: PedidoTotais = totaisInformados
    ? {
        ...totaisInformados,
        subtotal: totaisInformados.subtotal ?? calcPedido.subtotal,
      }
    : {
        qtd: calcPedido.qtd,
        m2BrutoCent: calcPedido.m2BrutoCent,
        m2LiqCent: calcPedido.m2LiqCent,
        subtotal: calcPedido.subtotal,
        total: calcPedido.total,
      };

  if (modelo === 'modelo_03') {
    renderPdfModelo03(doc, pedido, totais, empresa, calcPedido.subtotal);
  } else if (modelo === 'modelo_02') {
    renderPdfModelo02(doc, pedido, totais, empresa, calcPedido.subtotal);
  } else {
    renderPdfModelo01(doc, pedido, totais, empresa, calcPedido.subtotal);
  }

  // Rodapé com numeração de páginas "Página X/Y"
  const totalPaginas = doc.getNumberOfPages();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= totalPaginas; i++) {
    if (modelo === 'modelo_03' && totalPaginas === 1) continue;
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(`Página ${i}/${totalPaginas}`, pageW - 10, pageH - 6, {
      align: 'right',
    });
  }

  const nomeArquivo = gerarNomeArquivoRomaneio(pedido);

  if (
    modo === 'compartilhar' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function'
  ) {
    try {
      const blob = doc.output('blob');
      const arquivo = new File([blob], nomeArquivo, {
        type: 'application/pdf',
      });
      if (navigator.canShare({ files: [arquivo] })) {
        await navigator.share({
          files: [arquivo],
          title: nomeArquivo,
        });
        return;
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      // Faz fallback para download direto se compartilhamento falhar
    }
  }

  doc.save(nomeArquivo);
}

function renderPdfModelo01(
  doc: JsPdfComAutoTable,
  pedido: Pedido,
  totais: PedidoTotais,
  empresa: Empresa | null,
  subtotalCalculado: number
): void {
  const margemEsq = 10;
  const larguraUtil = 190;
  const limiteY = 282;
  let y = 8;

  const garanteEspaco = (alturaNecessaria: number) => {
    if (y + alturaNecessaria > limiteY) {
      doc.addPage();
      y = 10;
    }
  };

  // Cabeçalho da Empresa (compacto para caber tudo em 1 página A4)
  const nomeFantasia = (empresa?.nome || 'StoneEasy').trim();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(nomeFantasia, 105, y + 3.5, { align: 'center' });
  y += 6.8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(51, 65, 85);

  const linhaEmpresa1 = [
    empresa?.razaoSocial?.trim(),
    empresa?.cnpj?.trim() ? `CNPJ: ${formatarCNPJ(empresa.cnpj)}` : '',
    empresa?.ie?.trim() ? `IE: ${empresa.ie.trim()}` : '',
  ]
    .filter(Boolean)
    .join('   ·   ');

  if (linhaEmpresa1) {
    const linhas1 = doc.splitTextToSize(linhaEmpresa1, larguraUtil) as string[];
    doc.text(linhas1, 105, y, { align: 'center' });
    y += linhas1.length * 2.9;
  }

  const cidadeUf = [empresa?.cidade?.trim(), empresa?.uf?.trim()]
    .filter(Boolean)
    .join('/');
  const linhaEmpresa2 = [
    empresa?.endereco?.trim(),
    cidadeUf,
    empresa?.cep?.trim() ? `CEP: ${empresa.cep.trim()}` : '',
    empresa?.fone?.trim() ? `Fone: ${empresa.fone.trim()}` : '',
    empresa?.email?.trim() ? `E-mail: ${empresa.email.trim()}` : '',
  ]
    .filter(Boolean)
    .join('   ·   ');

  if (linhaEmpresa2) {
    const linhas2 = doc.splitTextToSize(linhaEmpresa2, larguraUtil) as string[];
    doc.text(linhas2, 105, y, { align: 'center' });
    y += linhas2.length * 2.9;
  }

  y += 1.2;

  // Caixa do cabeçalho do pedido (190 mm: 58 mm logo à esquerda + 132 mm dados à direita)
  const colLogoW = 58;
  const colInfoX = margemEsq + colLogoW;
  const colInfoW = larguraUtil - colLogoW;

  let logoFormat: 'PNG' | 'JPEG' = 'PNG';
  let logoW = 0;
  let logoH = 0;
  const temLogo = Boolean(empresa?.mostrarLogo !== false && empresa?.logo);

  if (temLogo && empresa?.logo) {
    try {
      const props = doc.getImageProperties(empresa.logo);
      const alturaDesejada =
        Math.min(2.2, Math.max(0.5, Number(empresa.logoAlturaCm) || 2.0)) * 10;
      const ratio = props.width && props.height ? props.width / props.height : 2;
      logoH = alturaDesejada;
      logoW = logoH * ratio;
      if (logoW > 52) {
        logoW = 52;
        logoH = logoW / ratio;
      }
      logoFormat =
        empresa.logo.startsWith('data:image/jpeg') ||
        empresa.logo.startsWith('data:image/jpg')
          ? 'JPEG'
          : 'PNG';
    } catch {
      logoW = 0;
      logoH = 0;
    }
  }

  const alturaCaixaHeader = Math.max(24, logoH + 3.5);
  garanteEspaco(alturaCaixaHeader + 2);

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.25);
  doc.rect(margemEsq, y, larguraUtil, alturaCaixaHeader);
  doc.line(colInfoX, y, colInfoX, y + alturaCaixaHeader);

  if (temLogo && empresa?.logo && logoW > 0 && logoH > 0) {
    const imgX = margemEsq + (colLogoW - logoW) / 2;
    const imgY = y + (alturaCaixaHeader - logoH) / 2;
    try {
      doc.addImage(empresa.logo, logoFormat, imgX, imgY, logoW, logoH);
    } catch {
      // ignora se a imagem estiver corrompida
    }
  }

  const numeroTexto =
    pedido.numero != null
      ? String(pedido.numero).padStart(4, '0')
      : '(aguardando nº)';

  const blocosItens = Array.from(
    new Set(pedido.itens.map((it) => it.bloco?.trim()).filter(Boolean))
  ).join(', ');
  const nftsItens = Array.from(
    new Set(pedido.itens.map((it) => it.nft?.trim()).filter(Boolean))
  ).join(', ');

  const blocoHeader = pedido.bloco?.trim() || blocosItens || '—';
  const nftHeader = pedido.nft?.trim() || nftsItens || '—';

  const textStartX = colInfoX + 3.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(`PEDIDO Nº ${numeroTexto}`, textStartX, y + 5.5);

  if (pedido.status === 'cancelado') {
    doc.setTextColor(185, 28, 28);
    doc.setFontSize(9.5);
    doc.text('CANCELADO', margemEsq + larguraUtil - 3.5, y + 5.5, {
      align: 'right',
    });
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(30, 41, 59);
  doc.text(`Vendedor: ${pedido.vendedorNome || '—'}`, textStartX, y + 10.2);

  doc.setFontSize(7.8);
  const linhaDatas = `Emissão: ${fmtDataBR(
    pedido.emissao
  )}   Saída: ${fmtDataBR(pedido.saida)}   Hora: ${pedido.hora || '—'}`;
  doc.text(linhaDatas, textStartX, y + 14.5, { maxWidth: colInfoW - 7 });

  // Faixa separada de Bloco e NFT no rodapé do cabeçalho
  const faixaBlocoY = y + alturaCaixaHeader - 7;
  const meioColInfoX = colInfoX + colInfoW / 2;
  doc.setDrawColor(203, 213, 225);
  doc.line(colInfoX, faixaBlocoY, colInfoX + colInfoW, faixaBlocoY);
  doc.line(meioColInfoX, faixaBlocoY, meioColInfoX, y + alturaCaixaHeader);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(15, 23, 42);
  doc.text('Bloco:', textStartX, faixaBlocoY + 4.7);
  doc.setFont('helvetica', 'normal');
  doc.text(blocoHeader, textStartX + 10.5, faixaBlocoY + 4.7, {
    maxWidth: colInfoW / 2 - 14,
  });

  doc.setFont('helvetica', 'bold');
  doc.text('NFT:', meioColInfoX + 3.5, faixaBlocoY + 4.7);
  doc.setFont('helvetica', 'normal');
  doc.text(nftHeader, meioColInfoX + 12, faixaBlocoY + 4.7, {
    maxWidth: colInfoW / 2 - 15,
  });

  y += alturaCaixaHeader + 2;

  // Tabela do Cliente (6 linhas x 4 colunas, largura total 190 mm)
  const cli = pedido.cliente;
  autoTable(doc, {
    startY: y,
    margin: { left: margemEsq, right: margemEsq },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7,
      cellPadding: 0.9,
      textColor: [15, 23, 42],
      lineColor: [148, 163, 184],
      lineWidth: 0.2,
      valign: 'middle',
    },
    columnStyles: {
      0: { cellWidth: 22, fontStyle: 'bold', fillColor: [248, 250, 252] },
      1: { cellWidth: 98 },
      2: { cellWidth: 21, fontStyle: 'bold', fillColor: [248, 250, 252] },
      3: { cellWidth: 49 },
    },
    body: [
      ['Cliente:', cli.nome || '', 'Insc. Est.:', cli.ie || ''],
      ['Endereço:', cli.endereco || '', 'CEP:', cli.cep || ''],
      ['Cidade:', cli.cidade || '', 'UF:', cli.uf || ''],
      [
        'CNPJ/CPF:',
        cli.cnpj ? formatarCNPJ(cli.cnpj) : '',
        'Contato I:',
        cli.contato || '',
      ],
      ['Fone/Fax:', cli.fone || '', 'Contato II:', cli.contato2 || ''],
      ['E-mail:', { content: cli.email || '', colSpan: 3 }],
    ],
  });

  y = getFinalY(doc, y) + 2;

  // Tabela de Itens (larguras somando exatamente 190 mm)
  const linhasItens = pedido.itens.map((it) => {
    const r = calcularItem(it);
    const matNome = formatarNomeMaterial(it.material);
    const detalhesBlocoNft = [
      it.bloco ? `Bloco: ${it.bloco}` : '',
      it.nft ? `NFT: ${it.nft}` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    const matTexto = detalhesBlocoNft
      ? `${matNome}\n${detalhesBlocoNft}`
      : matNome;
    const acab = it.acabamento
      ? normalizarAcabamentoMaterial(it.acabamento)
      : '';
    const tipoMat = normalizarTipoMaterial(it.tipo);
    const tipoCol = acab && acab !== tipoMat ? `${acab} / ${tipoMat}` : tipoMat;

    return [
      String(r.qtd).padStart(3, '0'),
      matTexto,
      tipoCol,
      String(it.esp ?? ''),
      `${fmtMM(r.brutoL)} x ${fmtMM(r.brutoH)}`,
      `${fmtMM(r.liqL)} x ${fmtMM(r.liqH)}`,
      fmtMts3(r.qtd, r.liqL, r.liqH),
      fmtCent(r.precoCent),
      fmtCent(r.totalCent),
    ];
  });

  const subtotalCent = totais.subtotal ?? subtotalCalculado;

  autoTable(doc, {
    startY: y,
    margin: { left: margemEsq, right: margemEsq },
    theme: 'grid',
    showHead: 'everyPage',
    showFoot: 'lastPage',
    styles: {
      font: 'helvetica',
      fontSize: 7,
      cellPadding: 0.9,
      textColor: [15, 23, 42],
      lineColor: [148, 163, 184],
      lineWidth: 0.2,
      valign: 'middle',
    },
    headStyles: {
      fillColor: [30, 123, 74],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 6.8,
      halign: 'center',
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 7,
    },
    columnStyles: {
      0: { cellWidth: 11, halign: 'center' },
      1: { cellWidth: 40, halign: 'left' },
      2: { cellWidth: 25, halign: 'left' },
      3: { cellWidth: 13, halign: 'center' },
      4: { cellWidth: 25, halign: 'center' },
      5: { cellWidth: 25, halign: 'center' },
      6: { cellWidth: 16, halign: 'right' },
      7: { cellWidth: 15, halign: 'right' },
      8: { cellWidth: 20, halign: 'right' },
    },
    head: [
      [
        'PCs',
        'MATERIAL',
        'TIPO',
        'ESP (cm)',
        'MED.BR.',
        'MED.LIQ.',
        'MTS',
        'UNIT.',
        'TOTAL',
      ],
    ],
    body: linhasItens,
    foot: [
      [
        {
          content: String(totais.qtd).padStart(3, '0'),
          styles: { halign: 'center' },
        },
        {
          content: `M2 / M3 / ML Bruta ${fmtCent(
            totais.m2BrutoCent
          )}     M2 / M3 / ML Líq. ${fmtCent(totais.m2LiqCent)}`,
          colSpan: 7,
          styles: { halign: 'right' },
        },
        {
          content: fmtCent(subtotalCent),
          styles: { halign: 'right' },
        },
      ],
    ],
  });

  y = getFinalY(doc, y) + 2;

  // Bloco Financeiro + PIX (esquerda, 112 mm) e Totais (direita, 74 mm) lado a lado para manter tudo em 1 página
  const somaParcelasCent = pedido.financeiro.reduce(
    (s, p) => s + p.valorCent,
    0
  );
  const linhasFin =
    pedido.financeiro.length > 0
      ? pedido.financeiro.map((p, idx) => {
          const numParc =
            p.numero ||
            (pedido.numero != null
              ? `${String(pedido.numero).padStart(4, '0')}-${idx + 1}`
              : `(aguardando)-${idx + 1}`);
          return [
            p.doc,
            numParc,
            String(p.dias),
            fmtDataBR(p.vencimento),
            fmtCent(p.valorCent),
          ];
        })
      : [['—', 'Sem parcelas informadas', '—', '—', '0,00']];

  const alturaEstimadaFinTotais = Math.max(
    28,
    14 + linhasFin.length * 5 + (pedido.pixChave || pedido.pixNome ? 10 : 0)
  );
  garanteEspaco(alturaEstimadaFinTotais);

  const yBlocoFin = y;

  // Esquerda: Quadro Financeiro (112 mm)
  autoTable(doc, {
    startY: yBlocoFin,
    margin: { left: margemEsq, right: 88 },
    theme: 'grid',
    showFoot: 'lastPage',
    styles: {
      font: 'helvetica',
      fontSize: 6.8,
      cellPadding: 0.85,
      textColor: [15, 23, 42],
      lineColor: [148, 163, 184],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 6.8,
    },
    footStyles: {
      fillColor: [248, 250, 252],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 6.8,
    },
    columnStyles: {
      0: { cellWidth: 23 },
      1: { cellWidth: 29 },
      2: { cellWidth: 12, halign: 'right' },
      3: { cellWidth: 23, halign: 'center' },
      4: { cellWidth: 25, halign: 'right' },
    },
    head: [
      [
        {
          content: 'FINANCEIRO',
          colSpan: 5,
          styles: { halign: 'center', fillColor: [226, 232, 240] },
        },
      ],
      [
        'Doc',
        'Número',
        { content: 'Dias', styles: { halign: 'right' } },
        { content: 'Vencimento', styles: { halign: 'center' } },
        { content: 'Valor', styles: { halign: 'right' } },
      ],
    ],
    body: linhasFin,
    foot: [
      [
        {
          content: 'Total das parcelas:',
          colSpan: 4,
          styles: { halign: 'right' },
        },
        {
          content: fmtCent(somaParcelasCent),
          styles: { halign: 'right' },
        },
      ],
    ],
  });

  let yFimEsq = getFinalY(doc, yBlocoFin);

  // PIX logo abaixo do financeiro na coluna esquerda (112 mm)
  if (pedido.pixChave || pedido.pixNome) {
    yFimEsq += 1.5;
    const linhasPix = [
      pedido.pixChave ? `Chave: ${pedido.pixChave}` : '',
      pedido.pixNome ? `Nome: ${pedido.pixNome}` : '',
    ]
      .filter(Boolean)
      .join('  |  ');

    doc.setDrawColor(167, 243, 208);
    doc.setFillColor(236, 253, 245);
    doc.rect(margemEsq, yFimEsq, 112, 8, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(6, 95, 70);
    doc.text('PAGAMENTO VIA PIX:', margemEsq + 2, yFimEsq + 3.2);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(linhasPix, margemEsq + 2, yFimEsq + 6.4, { maxWidth: 108 });
    yFimEsq += 8;
  }

  // Direita: Totais (74 mm)
  autoTable(doc, {
    startY: yBlocoFin,
    margin: { left: 126, right: margemEsq },
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: 7.8,
      cellPadding: 0.75,
      textColor: [15, 23, 42],
    },
    columnStyles: {
      0: { cellWidth: 36, halign: 'right', textColor: [71, 85, 105] },
      1: { cellWidth: 38, halign: 'right' },
    },
    body: [
      ['Desc.:', fmtCent(pedido.extras.desconto)],
      ['IPI:', fmtCent(pedido.extras.ipi)],
      ['Seguro:', fmtCent(pedido.extras.seguro)],
      ['Frete.:', fmtCent(pedido.extras.frete)],
      ['Outros:', fmtCent(pedido.extras.outros)],
      [
        {
          content: 'Total:',
          styles: { fontStyle: 'bold', fontSize: 9.5, textColor: [15, 23, 42] },
        },
        {
          content: `R$ ${fmtCent(totais.total)}`,
          styles: {
            fontStyle: 'bold',
            fontSize: 9.5,
            textColor: [30, 123, 74],
          },
        },
      ],
    ],
  });

  const yFimDir = getFinalY(doc, yBlocoFin);
  y = Math.max(yFimEsq, yFimDir) + 2;

  // Observações (grade compacta, altura mínima 9 mm)
  garanteEspaco(16);
  autoTable(doc, {
    startY: y,
    margin: { left: margemEsq, right: margemEsq },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 1.2,
      textColor: [15, 23, 42],
      lineColor: [148, 163, 184],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 7,
      cellPadding: 1,
    },
    head: [['OBSERVAÇÕES']],
    body: [
      [
        {
          content: pedido.obs || '',
          styles: { minCellHeight: 9, valign: 'top' },
        },
      ],
    ],
  });

  y = getFinalY(doc, y) + 2;

  // Apontamento de Trincas / Fissuras (sempre com o retângulo da chapa visível)
  const itensComTrinca = pedido.itens
    .map((it, idx) => ({ it, idx }))
    .filter(({ it }) => Boolean(it.apontarTrinca));

  if (itensComTrinca.length > 0) {
    garanteEspaco(12);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    doc.text('APONTAMENTO DE TRINCAS / FISSURAS', margemEsq, y + 2.5);
    y += 3.8;

    for (const { it, idx } of itensComTrinca) {
      const r = calcularItem(it);
      const alturaBloco = it.trincaDesenho ? 26 : 11;
      garanteEspaco(alturaBloco + 2);

      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.2);
      doc.rect(margemEsq, y, larguraUtil, alturaBloco);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(15, 23, 42);
      const tituloTrinca = `Item ${idx + 1} · ${formatarNomeMaterial(
        it.material
      )}${it.bloco ? ` (Bloco ${it.bloco})` : ''} · ${it.qtd} ${
        it.qtd === 1 ? 'chapa' : 'chapas'
      } · ${fmtMM(r.brutoL)} x ${fmtMM(r.brutoH)}`;
      doc.text(tituloTrinca, margemEsq + 2, y + 3.8, {
        maxWidth: larguraUtil - 4,
      });

      if (it.trincaDesenho) {
        const imgX = margemEsq + 2;
        const imgY = y + 5.2;
        let imgW = 36;
        const imgH = 19;
        try {
          const props = doc.getImageProperties(it.trincaDesenho);
          const ratio =
            props.width && props.height ? props.width / props.height : 1.6;
          imgW = Math.min(46, Math.max(24, imgH * ratio));
          doc.addImage(it.trincaDesenho, 'PNG', imgX, imgY, imgW, imgH);
        } catch {
          // desenha o retângulo da chapa mesmo se imagem falhar
        }
        // Contorno garantido do quadrado/retângulo da chapa no PDF
        doc.setDrawColor(15, 23, 42);
        doc.setLineWidth(0.45);
        doc.rect(imgX, imgY, imgW, imgH);

        if (it.trincaObs) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.2);
          doc.setTextColor(51, 65, 85);
          const obsLines = doc.splitTextToSize(
            `Obs.: ${it.trincaObs}`,
            larguraUtil - imgW - 8
          ) as string[];
          doc.text(obsLines, imgX + imgW + 4, imgY + 4);
        }
      } else if (it.trincaObs) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.2);
        doc.setTextColor(51, 65, 85);
        doc.text(`Obs.: ${it.trincaObs}`, margemEsq + 2, y + 8.5, {
          maxWidth: larguraUtil - 4,
        });
      }

      y += alturaBloco + 2;
    }
  }

  // Aviso do mármore e granito
  if (AVISO_ATIVO) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(71, 85, 105);
    const avisoLinhas = doc.splitTextToSize(
      TEXTO_AVISO,
      larguraUtil
    ) as string[];
    garanteEspaco(avisoLinhas.length * 2.8 + 2.5);
    doc.text(TEXTO_AVISO, margemEsq, y + 1.5, {
      maxWidth: larguraUtil,
      align: 'justify',
    });
    y += avisoLinhas.length * 2.8 + 2.5;
  }

  // Bloco de assinatura compacto
  garanteEspaco(22);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.2);
  doc.line(margemEsq, y, margemEsq + larguraUtil, y);
  y += 3.8;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text('Confirmação do Orçamento / Pedido', margemEsq, y);
  doc.setFont('helvetica', 'normal');
  doc.text('Data: ____/____/______', margemEsq + larguraUtil, y, {
    align: 'right',
  });

  y += 6;
  doc.setFontSize(7.8);
  doc.text(
    'Nome Legível: _______________________________________',
    margemEsq,
    y
  );
  doc.text(
    'Assinatura: _______________________________________',
    margemEsq + 98,
    y
  );

  y += 5.5;
  doc.text(
    `Motorista: ${pedido.motorista?.trim() || '________________________________'}`,
    margemEsq,
    y
  );
  doc.text(
    `Placa: ${pedido.placa?.trim() || '__________________'}`,
    margemEsq + 120,
    y
  );

  y += 5;
  doc.setFontSize(7.5);
  doc.setTextColor(51, 65, 85);
  doc.text('Liberação Comercial: Aguardando Liberação..', margemEsq, y);
  doc.text(
    'Liberação Financeira: Aguardando Liberação..',
    margemEsq + 98,
    y
  );
}

function renderPdfModelo02(
  doc: JsPdfComAutoTable,
  pedido: Pedido,
  totais: PedidoTotais,
  empresa: Empresa | null,
  subtotalCalculado: number
): void {
  const margemEsq = 10;
  const larguraUtil = 190;
  const limiteY = 282;
  let y = 8;

  const garanteEspaco = (alturaNecessaria: number) => {
    if (y + alturaNecessaria > limiteY) {
      doc.addPage();
      y = 10;
    }
  };

  const numeroTexto =
    pedido.numero != null
      ? String(pedido.numero).padStart(4, '0')
      : '(aguardando nº)';

  const blocosItens = Array.from(
    new Set(pedido.itens.map((it) => it.bloco?.trim()).filter(Boolean))
  ).join(', ');
  const nftsItens = Array.from(
    new Set(pedido.itens.map((it) => it.nft?.trim()).filter(Boolean))
  ).join(', ');

  const blocoHeader = pedido.bloco?.trim() || blocosItens || '—';
  const nftHeader = pedido.nft?.trim() || nftsItens || '—';

  // Cabeçalho superior Modelo 02: logo à esquerda, dados da empresa no centro e quadro do pedido à direita
  let logoFormat: 'PNG' | 'JPEG' = 'PNG';
  let logoW = 0;
  let logoH = 0;
  const temLogo = Boolean(empresa?.mostrarLogo !== false && empresa?.logo);

  if (temLogo && empresa?.logo) {
    try {
      const props = doc.getImageProperties(empresa.logo);
      const alturaDesejada =
        Math.min(2.1, Math.max(0.5, Number(empresa.logoAlturaCm) || 1.9)) * 10;
      const ratio = props.width && props.height ? props.width / props.height : 2;
      logoH = alturaDesejada;
      logoW = logoH * ratio;
      if (logoW > 42) {
        logoW = 42;
        logoH = logoW / ratio;
      }
      logoFormat =
        empresa.logo.startsWith('data:image/jpeg') ||
        empresa.logo.startsWith('data:image/jpg')
          ? 'JPEG'
          : 'PNG';
    } catch {
      logoW = 0;
      logoH = 0;
    }
  }

  const alturaCabecalho = Math.max(25, logoH + 4);
  const boxPedidoW = 54;
  const areaEmpresaX = temLogo && logoW > 0 ? margemEsq + 45 : margemEsq + 2.5;
  const areaEmpresaW = larguraUtil - boxPedidoW - (areaEmpresaX - margemEsq) - 3;

  doc.setDrawColor(51, 65, 85);
  doc.setLineWidth(0.35);
  doc.rect(margemEsq, y, larguraUtil, alturaCabecalho);

  const divPedidoX = margemEsq + larguraUtil - boxPedidoW;
  doc.setFillColor(15, 23, 42);
  doc.rect(divPedidoX, y, boxPedidoW, 7.5, 'F');
  doc.line(divPedidoX, y, divPedidoX, y + alturaCabecalho);

  if (temLogo && empresa?.logo && logoW > 0 && logoH > 0) {
    const imgX = margemEsq + 2 + (41 - logoW) / 2;
    const imgY = y + (alturaCabecalho - logoH) / 2;
    try {
      doc.addImage(empresa.logo, logoFormat, imgX, imgY, logoW, logoH);
    } catch {
      // ignora se a imagem falhar
    }
  }

  const nomeFantasia = (empresa?.nome || 'StoneEasy').trim();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(15, 23, 42);
  doc.text(nomeFantasia, areaEmpresaX, y + 5.2, { maxWidth: areaEmpresaW });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(51, 65, 85);

  const infoEmpresa1 = [
    empresa?.razaoSocial?.trim(),
    empresa?.cnpj?.trim() ? `CNPJ: ${formatarCNPJ(empresa.cnpj)}` : '',
    empresa?.ie?.trim() ? `IE: ${empresa.ie.trim()}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const cidadeUf = [empresa?.cidade?.trim(), empresa?.uf?.trim()]
    .filter(Boolean)
    .join('/');
  const infoEmpresa2 = [
    empresa?.endereco?.trim(),
    cidadeUf,
    empresa?.cep?.trim() ? `CEP: ${empresa.cep.trim()}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const infoEmpresa3 = [
    empresa?.fone?.trim() ? `Fone: ${empresa.fone.trim()}` : '',
    empresa?.email?.trim() ? `E-mail: ${empresa.email.trim()}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  let yEmp = y + 9.4;
  for (const linha of [infoEmpresa1, infoEmpresa2, infoEmpresa3]) {
    if (!linha) continue;
    const quebrada = doc.splitTextToSize(linha, areaEmpresaW) as string[];
    doc.text(quebrada, areaEmpresaX, yEmp);
    yEmp += quebrada.length * 2.8;
  }

  // Quadro do pedido (direita)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(255, 255, 255);
  doc.text(`ROMANEIO Nº ${numeroTexto}`, divPedidoX + boxPedidoW / 2, y + 5.1, {
    align: 'center',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(15, 23, 42);
  doc.text(`Emissão: ${fmtDataBR(pedido.emissao)}`, divPedidoX + 2.5, y + 11.4);
  doc.text(
    `Saída: ${fmtDataBR(pedido.saida)} · ${pedido.hora || '—'}`,
    divPedidoX + 2.5,
    y + 15.2
  );
  doc.text(
    `Vendedor: ${pedido.vendedorNome || '—'}`,
    divPedidoX + 2.5,
    y + 19.0,
    { maxWidth: boxPedidoW - 5 }
  );
  doc.setFont('helvetica', 'bold');
  doc.text(
    `Bloco: ${blocoHeader}  |  NFT: ${nftHeader}`,
    divPedidoX + 2.5,
    y + 22.8,
    { maxWidth: boxPedidoW - 5 }
  );

  if (pedido.status === 'cancelado') {
    doc.setTextColor(185, 28, 28);
    doc.setFontSize(8);
    doc.text('CANCELADO', divPedidoX + boxPedidoW - 2, y + 11.4, {
      align: 'right',
    });
  }

  y += alturaCabecalho + 2.2;

  // Dados do cliente em bloco estruturado
  const cli = pedido.cliente;
  autoTable(doc, {
    startY: y,
    margin: { left: margemEsq, right: margemEsq },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7,
      cellPadding: 0.9,
      textColor: [15, 23, 42],
      lineColor: [148, 163, 184],
      lineWidth: 0.2,
      valign: 'middle',
    },
    headStyles: {
      fillColor: [226, 232, 240],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 7,
      cellPadding: 0.9,
    },
    columnStyles: {
      0: { cellWidth: 20, fontStyle: 'bold', fillColor: [248, 250, 252] },
      1: { cellWidth: 96 },
      2: { cellWidth: 20, fontStyle: 'bold', fillColor: [248, 250, 252] },
      3: { cellWidth: 54 },
    },
    head: [[{ content: 'DADOS DO CLIENTE', colSpan: 4 }]],
    body: [
      ['Cliente:', cli.nome || '', 'CNPJ/CPF:', cli.cnpj ? formatarCNPJ(cli.cnpj) : ''],
      ['Endereço:', cli.endereco || '', 'Insc. Est.:', cli.ie || ''],
      [
        'Cidade/UF:',
        [cli.cidade, cli.uf].filter(Boolean).join('/'),
        'CEP:',
        cli.cep || '',
      ],
      [
        'Fone/Fax:',
        cli.fone || '',
        'Contatos:',
        [cli.contato, cli.contato2].filter(Boolean).join(' · '),
      ],
      ['E-mail:', { content: cli.email || '', colSpan: 3 }],
    ],
  });

  y = getFinalY(doc, y) + 2;

  // Tabela de Itens
  const linhasItens = pedido.itens.map((it, idx) => {
    const r = calcularItem(it);
    const matNome = formatarNomeMaterial(it.material);
    const detalhesBlocoNft = [
      it.bloco ? `Bloco ${it.bloco}` : '',
      it.nft ? `NFT ${it.nft}` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    const matTexto = detalhesBlocoNft
      ? `${matNome}\n${detalhesBlocoNft}`
      : matNome;
    const acab = it.acabamento
      ? normalizarAcabamentoMaterial(it.acabamento)
      : '';
    const tipoMat = normalizarTipoMaterial(it.tipo);
    const tipoCol = acab && acab !== tipoMat ? `${acab} / ${tipoMat}` : tipoMat;

    return [
      String(idx + 1).padStart(2, '0'),
      String(r.qtd).padStart(3, '0'),
      matTexto,
      tipoCol,
      String(it.esp ?? ''),
      `${fmtMM(r.brutoL)} x ${fmtMM(r.brutoH)}`,
      `${fmtMM(r.liqL)} x ${fmtMM(r.liqH)}`,
      fmtMts3(r.qtd, r.liqL, r.liqH),
      fmtCent(r.precoCent),
      fmtCent(r.totalCent),
    ];
  });

  const subtotalCent = totais.subtotal ?? subtotalCalculado;

  autoTable(doc, {
    startY: y,
    margin: { left: margemEsq, right: margemEsq },
    theme: 'striped',
    showHead: 'everyPage',
    showFoot: 'lastPage',
    styles: {
      font: 'helvetica',
      fontSize: 6.9,
      cellPadding: 0.9,
      textColor: [15, 23, 42],
      lineColor: [148, 163, 184],
      lineWidth: 0.2,
      valign: 'middle',
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 6.7,
      halign: 'center',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    footStyles: {
      fillColor: [226, 232, 240],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 7,
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 10, halign: 'center' },
      2: { cellWidth: 37, halign: 'left' },
      3: { cellWidth: 24, halign: 'left' },
      4: { cellWidth: 12, halign: 'center' },
      5: { cellWidth: 24, halign: 'center' },
      6: { cellWidth: 24, halign: 'center' },
      7: { cellWidth: 16, halign: 'right' },
      8: { cellWidth: 15, halign: 'right' },
      9: { cellWidth: 20, halign: 'right' },
    },
    head: [
      [
        '#',
        'QTD',
        'MATERIAL',
        'ACAB. / TIPO',
        'ESP',
        'MED. BRUTA',
        'MED. LÍQ.',
        'M² / MTS',
        'UNIT.',
        'TOTAL',
      ],
    ],
    body: linhasItens,
    foot: [
      [
        '',
        {
          content: String(totais.qtd).padStart(3, '0'),
          styles: { halign: 'center' },
        },
        {
          content: `Área Bruta: ${fmtCent(totais.m2BrutoCent)} m²    ·    Área Líq.: ${fmtCent(totais.m2LiqCent)} m²`,
          colSpan: 7,
          styles: { halign: 'right' },
        },
        {
          content: fmtCent(subtotalCent),
          styles: { halign: 'right' },
        },
      ],
    ],
  });

  y = getFinalY(doc, y) + 2;

  const somaParcelasCent = pedido.financeiro.reduce(
    (s, p) => s + p.valorCent,
    0
  );
  const linhasFin =
    pedido.financeiro.length > 0
      ? pedido.financeiro.map((p, idx) => {
          const numParc =
            p.numero ||
            (pedido.numero != null
              ? `${String(pedido.numero).padStart(4, '0')}-${idx + 1}`
              : `(aguardando)-${idx + 1}`);
          return [
            p.doc,
            numParc,
            String(p.dias),
            fmtDataBR(p.vencimento),
            fmtCent(p.valorCent),
          ];
        })
      : [['—', 'Sem parcelas informadas', '—', '—', '0,00']];

  garanteEspaco(
    Math.max(
      28,
      14 + linhasFin.length * 5 + (pedido.pixChave || pedido.pixNome ? 10 : 0)
    )
  );

  const yBlocoFin = y;

  autoTable(doc, {
    startY: yBlocoFin,
    margin: { left: margemEsq, right: 88 },
    theme: 'grid',
    showFoot: 'lastPage',
    styles: {
      font: 'helvetica',
      fontSize: 6.8,
      cellPadding: 0.85,
      textColor: [15, 23, 42],
      lineColor: [148, 163, 184],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 6.8,
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 6.8,
    },
    columnStyles: {
      0: { cellWidth: 23 },
      1: { cellWidth: 29 },
      2: { cellWidth: 12, halign: 'right' },
      3: { cellWidth: 23, halign: 'center' },
      4: { cellWidth: 25, halign: 'right' },
    },
    head: [
      [
        {
          content: 'CONDIÇÕES DE PAGAMENTO',
          colSpan: 5,
          styles: { halign: 'left' },
        },
      ],
      [
        'Doc',
        'Número',
        { content: 'Dias', styles: { halign: 'right' } },
        { content: 'Vencimento', styles: { halign: 'center' } },
        { content: 'Valor', styles: { halign: 'right' } },
      ],
    ],
    body: linhasFin,
    foot: [
      [
        {
          content: 'Total das parcelas:',
          colSpan: 4,
          styles: { halign: 'right' },
        },
        {
          content: fmtCent(somaParcelasCent),
          styles: { halign: 'right' },
        },
      ],
    ],
  });

  let yFimEsq = getFinalY(doc, yBlocoFin);

  if (pedido.pixChave || pedido.pixNome) {
    yFimEsq += 1.5;
    const linhasPix = [
      pedido.pixChave ? `Chave: ${pedido.pixChave}` : '',
      pedido.pixNome ? `Titular: ${pedido.pixNome}` : '',
    ]
      .filter(Boolean)
      .join('  |  ');

    doc.setDrawColor(148, 163, 184);
    doc.setFillColor(248, 250, 252);
    doc.rect(margemEsq, yFimEsq, 112, 8, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(15, 23, 42);
    doc.text('PIX PARA PAGAMENTO:', margemEsq + 2, yFimEsq + 3.2);
    doc.setFont('helvetica', 'normal');
    doc.text(linhasPix, margemEsq + 2, yFimEsq + 6.4, { maxWidth: 108 });
    yFimEsq += 8;
  }

  autoTable(doc, {
    startY: yBlocoFin,
    margin: { left: 126, right: margemEsq },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 0.85,
      textColor: [15, 23, 42],
      lineColor: [148, 163, 184],
      lineWidth: 0.2,
    },
    columnStyles: {
      0: { cellWidth: 36, halign: 'right', fillColor: [248, 250, 252] },
      1: { cellWidth: 38, halign: 'right' },
    },
    body: [
      ['Subtotal:', fmtCent(subtotalCent)],
      ['Desconto:', fmtCent(pedido.extras.desconto)],
      ['IPI:', fmtCent(pedido.extras.ipi)],
      ['Seguro:', fmtCent(pedido.extras.seguro)],
      ['Frete:', fmtCent(pedido.extras.frete)],
      ['Outros:', fmtCent(pedido.extras.outros)],
      [
        {
          content: 'TOTAL GERAL:',
          styles: {
            fontStyle: 'bold',
            fontSize: 8.8,
            fillColor: [15, 23, 42],
            textColor: [255, 255, 255],
          },
        },
        {
          content: `R$ ${fmtCent(totais.total)}`,
          styles: {
            fontStyle: 'bold',
            fontSize: 8.8,
            fillColor: [15, 23, 42],
            textColor: [255, 255, 255],
          },
        },
      ],
    ],
  });

  const yFimDir = getFinalY(doc, yBlocoFin);
  y = Math.max(yFimEsq, yFimDir) + 2;

  garanteEspaco(16);
  autoTable(doc, {
    startY: y,
    margin: { left: margemEsq, right: margemEsq },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 1.2,
      textColor: [15, 23, 42],
      lineColor: [148, 163, 184],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [226, 232, 240],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 7,
      cellPadding: 1,
    },
    head: [['OBSERVAÇÕES']],
    body: [
      [
        {
          content: pedido.obs || '',
          styles: { minCellHeight: 9, valign: 'top' },
        },
      ],
    ],
  });

  y = getFinalY(doc, y) + 2;

  const itensComTrinca = pedido.itens
    .map((it, idx) => ({ it, idx }))
    .filter(({ it }) => Boolean(it.apontarTrinca));

  if (itensComTrinca.length > 0) {
    garanteEspaco(12);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    doc.text('APONTAMENTO DE TRINCAS / FISSURAS', margemEsq, y + 2.5);
    y += 3.8;

    for (const { it, idx } of itensComTrinca) {
      const r = calcularItem(it);
      const alturaBloco = it.trincaDesenho ? 26 : 11;
      garanteEspaco(alturaBloco + 2);

      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.2);
      doc.rect(margemEsq, y, larguraUtil, alturaBloco);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(15, 23, 42);
      const tituloTrinca = `Item ${idx + 1} · ${formatarNomeMaterial(
        it.material
      )}${it.bloco ? ` (Bloco ${it.bloco})` : ''} · ${it.qtd} ${
        it.qtd === 1 ? 'chapa' : 'chapas'
      } · ${fmtMM(r.brutoL)} x ${fmtMM(r.brutoH)}`;
      doc.text(tituloTrinca, margemEsq + 2, y + 3.8, {
        maxWidth: larguraUtil - 4,
      });

      if (it.trincaDesenho) {
        const imgX = margemEsq + 2;
        const imgY = y + 5.2;
        let imgW = 36;
        const imgH = 19;
        try {
          const props = doc.getImageProperties(it.trincaDesenho);
          const ratio =
            props.width && props.height ? props.width / props.height : 1.6;
          imgW = Math.min(46, Math.max(24, imgH * ratio));
          doc.addImage(it.trincaDesenho, 'PNG', imgX, imgY, imgW, imgH);
        } catch {
          // desenha o retângulo da chapa mesmo se imagem falhar
        }
        doc.setDrawColor(15, 23, 42);
        doc.setLineWidth(0.45);
        doc.rect(imgX, imgY, imgW, imgH);

        if (it.trincaObs) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.2);
          doc.setTextColor(51, 65, 85);
          const obsLines = doc.splitTextToSize(
            `Obs.: ${it.trincaObs}`,
            larguraUtil - imgW - 8
          ) as string[];
          doc.text(obsLines, imgX + imgW + 4, imgY + 4);
        }
      } else if (it.trincaObs) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.2);
        doc.setTextColor(51, 65, 85);
        doc.text(`Obs.: ${it.trincaObs}`, margemEsq + 2, y + 8.5, {
          maxWidth: larguraUtil - 4,
        });
      }

      y += alturaBloco + 2;
    }
  }

  if (AVISO_ATIVO) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(71, 85, 105);
    const avisoLinhas = doc.splitTextToSize(
      TEXTO_AVISO,
      larguraUtil
    ) as string[];
    garanteEspaco(avisoLinhas.length * 2.8 + 2.5);
    doc.text(TEXTO_AVISO, margemEsq, y + 1.5, {
      maxWidth: larguraUtil,
      align: 'justify',
    });
    y += avisoLinhas.length * 2.8 + 2.5;
  }

  garanteEspaco(22);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.2);
  doc.line(margemEsq, y, margemEsq + larguraUtil, y);
  y += 3.8;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text('Aceite e Conferência do Romaneio', margemEsq, y);
  doc.setFont('helvetica', 'normal');
  doc.text('Data: ____/____/______', margemEsq + larguraUtil, y, {
    align: 'right',
  });

  y += 6;
  doc.setFontSize(7.8);
  doc.text(
    'Nome Legível: _______________________________________',
    margemEsq,
    y
  );
  doc.text(
    'Assinatura: _______________________________________',
    margemEsq + 98,
    y
  );

  y += 5.5;
  doc.text(
    `Motorista: ${pedido.motorista?.trim() || '________________________________'}`,
    margemEsq,
    y
  );
  doc.text(
    `Placa: ${pedido.placa?.trim() || '__________________'}`,
    margemEsq + 120,
    y
  );
}

function fmtMedidaModelo03(m: number): string {
  const mil = Math.round(m * 1000);
  if (mil % 10 === 0) {
    return (mil / 1000).toFixed(2).replace('.', ',');
  }
  return (mil / 1000).toFixed(3).replace('.', ',');
}

function fmtM2Modelo03(area: number): string {
  const [intPart, decPart] = area.toFixed(4).split('.');
  const intFmt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${intFmt},${decPart}`;
}

function desenharCampoCaixaM3(
  doc: JsPdfComAutoTable,
  x: number,
  y: number,
  w: number,
  h: number,
  rotulo: string,
  valor: string,
  opcoes?: {
    valorCor?: [number, number, number];
    valorEstilo?: 'normal' | 'bold' | 'italic' | 'bolditalic';
    valorTamanho?: number;
  }
): void {
  doc.setDrawColor(65, 65, 65);
  doc.setLineWidth(0.22);
  doc.roundedRect(x, y, w, h, 0.7, 0.7);

  const baseline = y + h * 0.68;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.1);
  doc.setTextColor(0, 0, 0);
  doc.text(rotulo, x + 1.5, baseline);

  const rotuloW = doc.getTextWidth(rotulo) + 2.4;
  if (valor) {
    doc.setFont('helvetica', opcoes?.valorEstilo || 'normal');
    doc.setFontSize(opcoes?.valorTamanho || 7.2);
    const [r, g, b] = opcoes?.valorCor || [0, 0, 0];
    doc.setTextColor(r, g, b);
    doc.text(valor, x + 1.5 + rotuloW, baseline, {
      maxWidth: Math.max(4, w - rotuloW - 3),
    });
  }
}

function renderPdfModelo03(
  doc: JsPdfComAutoTable,
  pedido: Pedido,
  totais: PedidoTotais,
  empresa: Empresa | null,
  subtotalCalculado: number
): void {
  // A4 Paisagem: 297 x 210 mm
  const margemEsq = 6;
  const larguraUtil = 285;
  const limiteY = 202;
  let y = 6;

  const garanteEspaco = (alturaNecessaria: number) => {
    if (y + alturaNecessaria > limiteY) {
      doc.addPage();
      y = 7;
    }
  };

  // 1. Cabeçalho superior (caixa única dividida em Logo | Dados Empresa | Data Emissão + Nº)
  const cabH = 22;
  const logoColW = 55;
  const numColW = 55;
  const infoX = margemEsq + logoColW;
  const infoW = larguraUtil - logoColW - numColW;
  const numX = margemEsq + larguraUtil - numColW;

  doc.setDrawColor(55, 55, 55);
  doc.setLineWidth(0.25);
  doc.roundedRect(margemEsq, y, larguraUtil, cabH, 0.8, 0.8);
  doc.line(numX, y, numX, y + cabH);
  doc.line(numX, y + 11, numX + numColW, y + 11);

  const temLogo = Boolean(empresa?.mostrarLogo !== false && empresa?.logo);
  let logoDesenhado = false;

  if (temLogo && empresa?.logo) {
    try {
      const props = doc.getImageProperties(empresa.logo);
      const alturaDesejada = Math.min(
        18.5,
        Math.max(8, (Number(empresa.logoAlturaCm) || 1.8) * 10)
      );
      const ratio = props.width && props.height ? props.width / props.height : 2;
      let logoH = alturaDesejada;
      let logoW = logoH * ratio;
      if (logoW > logoColW - 6) {
        logoW = logoColW - 6;
        logoH = logoW / ratio;
      }
      const logoFormat =
        empresa.logo.startsWith('data:image/jpeg') ||
        empresa.logo.startsWith('data:image/jpg')
          ? 'JPEG'
          : 'PNG';
      const imgX = margemEsq + (logoColW - logoW) / 2;
      const imgY = y + (cabH - logoH) / 2;
      doc.addImage(empresa.logo, logoFormat, imgX, imgY, logoW, logoH);
      logoDesenhado = true;
    } catch {
      logoDesenhado = false;
    }
  }

  if (!logoDesenhado) {
    const nomeLogo = (empresa?.nome || 'StoneEasy').trim().toUpperCase();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(0, 0, 0);
    const linhasLogo = doc.splitTextToSize(nomeLogo, logoColW - 6) as string[];
    const blocoTextoH = linhasLogo.length * 5;
    doc.text(linhasLogo, margemEsq + logoColW / 2, y + (cabH - blocoTextoH) / 2 + 3.8, {
      align: 'center',
    });
  }

  // Bloco central da empresa
  const centroEmpresaX = infoX + infoW / 2;
  const tituloEmpresa = (
    empresa?.razaoSocial ||
    empresa?.nome ||
    'StoneEasy'
  )
    .trim()
    .toUpperCase();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(0, 0, 0);
  doc.text(tituloEmpresa, centroEmpresaX, y + 4.3, {
    align: 'center',
    maxWidth: infoW - 4,
  });

  doc.setFont('helvetica', 'bolditalic');
  doc.setFontSize(8);
  let yInfo = y + 8.1;
  if (empresa?.cnpj?.trim()) {
    doc.text(`CNPJ: ${formatarCNPJ(empresa.cnpj)}`, centroEmpresaX, yInfo, {
      align: 'center',
    });
    yInfo += 3.5;
  }
  if (empresa?.ie?.trim()) {
    doc.text(`INSC. EST.: ${empresa.ie.trim()}`, centroEmpresaX, yInfo, {
      align: 'center',
    });
    yInfo += 3.5;
  }

  const linhaTelEmail = [
    empresa?.fone?.trim() ? `TEL.: ${empresa.fone.trim()}` : '',
    empresa?.email?.trim() || '',
  ]
    .filter(Boolean)
    .join('   ');
  if (linhaTelEmail) {
    doc.setFontSize(7.2);
    doc.text(linhaTelEmail, centroEmpresaX, yInfo, {
      align: 'center',
      maxWidth: infoW - 4,
    });
    yInfo += 3.3;
  }

  const cidadeUf = [empresa?.cidade?.trim(), empresa?.uf?.trim()]
    .filter(Boolean)
    .join(' - ');
  const linhaEndereco = [empresa?.endereco?.trim(), cidadeUf]
    .filter(Boolean)
    .join(' - ')
    .toUpperCase();
  if (linhaEndereco) {
    doc.setFontSize(6.6);
    doc.text(linhaEndereco, centroEmpresaX, yInfo, {
      align: 'center',
      maxWidth: infoW - 4,
    });
  }

  // Bloco direito: Data Emissão + Número do Romaneio
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(0, 0, 0);
  doc.text('Data Emissão:', numX + 2, y + 3.6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.text(fmtDataBR(pedido.emissao), numX + numColW / 2, y + 8.6, {
    align: 'center',
  });

  const numeroTexto =
    pedido.numero != null ? String(pedido.numero) : '(aguardando)';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(pedido.numero != null ? 11.5 : 8.5);
  doc.text(numeroTexto, numX + numColW / 2, y + 17.8, { align: 'center' });

  if (pedido.status === 'cancelado') {
    doc.setFontSize(6.8);
    doc.setTextColor(185, 28, 28);
    doc.text('CANCELADO', numX + numColW / 2, y + 20.8, { align: 'center' });
  }

  y += cabH + 1.2;

  // 2. Grade do Cliente (6 linhas com caixas individuais arredondadas)
  const cli = pedido.cliente;
  const rowH = 4.6;
  const rowPitch = 5.2;
  const gapX = 0.8;

  // Linha 1: Cliente | Insc. Estad.
  desenharCampoCaixaM3(doc, margemEsq, y, 180, rowH, 'Cliente:', cli.nome || '');
  desenharCampoCaixaM3(
    doc,
    margemEsq + 180 + gapX,
    y,
    larguraUtil - 180 - gapX,
    rowH,
    'Insc. Estad.:',
    cli.ie || ''
  );
  y += rowPitch;

  // Linha 2: Fantasia | CNPJ/CPF
  desenharCampoCaixaM3(doc, margemEsq, y, 180, rowH, 'Fantasia:', cli.nome || '');
  desenharCampoCaixaM3(
    doc,
    margemEsq + 180 + gapX,
    y,
    larguraUtil - 180 - gapX,
    rowH,
    'CNPJ/CPF:',
    cli.cnpj ? formatarCNPJ(cli.cnpj) : ''
  );
  y += rowPitch;

  // Linha 3: Endereço | Nº | Complem.
  desenharCampoCaixaM3(
    doc,
    margemEsq,
    y,
    152,
    rowH,
    'Endereço:',
    cli.endereco || ''
  );
  desenharCampoCaixaM3(
    doc,
    margemEsq + 152 + gapX,
    y,
    28 - gapX,
    rowH,
    'Nº',
    ''
  );
  desenharCampoCaixaM3(
    doc,
    margemEsq + 180 + gapX,
    y,
    larguraUtil - 180 - gapX,
    rowH,
    'Complem.:',
    ''
  );
  y += rowPitch;

  // Linha 4: Bairro | Cidade | UF
  desenharCampoCaixaM3(doc, margemEsq, y, 126, rowH, 'Bairro:', '');
  desenharCampoCaixaM3(
    doc,
    margemEsq + 126 + gapX,
    y,
    114 - gapX,
    rowH,
    'Cidade:',
    cli.cidade || ''
  );
  desenharCampoCaixaM3(
    doc,
    margemEsq + 240 + gapX,
    y,
    larguraUtil - 240 - gapX,
    rowH,
    'UF',
    cli.uf || ''
  );
  y += rowPitch;

  // Linha 5: CEP | Telefone | Fax | Celular
  desenharCampoCaixaM3(doc, margemEsq, y, 74, rowH, 'CEP:', cli.cep || '');
  desenharCampoCaixaM3(
    doc,
    margemEsq + 74 + gapX,
    y,
    59 - gapX,
    rowH,
    'Telefone:',
    cli.fone || ''
  );
  desenharCampoCaixaM3(
    doc,
    margemEsq + 133 + gapX,
    y,
    47 - gapX,
    rowH,
    'Fax:',
    ''
  );
  desenharCampoCaixaM3(
    doc,
    margemEsq + 180 + gapX,
    y,
    larguraUtil - 180 - gapX,
    rowH,
    'Celular:',
    cli.fone || ''
  );
  y += rowPitch;

  // Linha 6: Contato | E-mail | Vendedor (destaque vermelho negrito itálico)
  const contatos = [cli.contato, cli.contato2].filter(Boolean).join(' / ');
  desenharCampoCaixaM3(doc, margemEsq, y, 91, rowH, 'Contato:', contatos);
  desenharCampoCaixaM3(
    doc,
    margemEsq + 91 + gapX,
    y,
    89 - gapX,
    rowH,
    'E-mail:',
    cli.email || ''
  );
  desenharCampoCaixaM3(
    doc,
    margemEsq + 180 + gapX,
    y,
    larguraUtil - 180 - gapX,
    rowH,
    'Vendedor:',
    pedido.vendedorNome || '',
    {
      valorCor: [195, 0, 0],
      valorEstilo: 'bolditalic',
      valorTamanho: 8,
    }
  );
  y += rowPitch + 0.6;

  // 3. Tabela principal de itens (15 colunas, largura total 285 mm)
  let somaAreaLiqM2 = 0;
  const linhasItens: string[][] = pedido.itens.map((it) => {
    const r = calcularItem(it);
    const areaLiqItem = r.qtd * r.liqL * r.liqH;
    somaAreaLiqM2 += areaLiqItem;

    const acab = it.acabamento
      ? normalizarAcabamentoMaterial(it.acabamento)
      : '';
    const tipoMat = normalizarTipoMaterial(it.tipo);
    const tipoCol = acab || tipoMat;
    const espTexto =
      it.esp && Number(it.esp) > 0
        ? String(it.esp).replace('.', ',')
        : '';

    return [
      String(r.qtd).padStart(2, '0'),
      it.bloco?.trim() || pedido.bloco?.trim() || '',
      'CHP',
      formatarNomeMaterial(it.material),
      tipoCol,
      espTexto,
      `${fmtMedidaModelo03(r.brutoL)}  X  ${fmtMedidaModelo03(r.brutoH)}`,
      `${fmtMedidaModelo03(r.liqL)}  X  ${fmtMedidaModelo03(r.liqH)}`,
      fmtM2Modelo03(areaLiqItem),
      '',
      fmtCent(r.precoCent),
      '',
      '',
      '',
      fmtCent(r.totalCent),
    ];
  });

  // Mantém no mínimo 12 linhas para preservar a proporção do romaneio original
  while (linhasItens.length < 12) {
    linhasItens.push(Array(15).fill(''));
  }

  const subtotalCent = totais.subtotal ?? subtotalCalculado;

  autoTable(doc, {
    startY: y,
    margin: { left: margemEsq, right: margemEsq },
    theme: 'grid',
    showHead: 'everyPage',
    styles: {
      font: 'helvetica',
      fontSize: 6.9,
      cellPadding: { top: 0.65, bottom: 0.65, left: 0.9, right: 0.9 },
      minCellHeight: 4.1,
      textColor: [0, 0, 0],
      lineColor: [85, 85, 85],
      lineWidth: 0.2,
      valign: 'middle',
    },
    headStyles: {
      fillColor: [255, 255, 255],
      textColor: [0, 0, 0],
      fontStyle: 'bold',
      fontSize: 6.7,
      halign: 'center',
      valign: 'middle',
      lineColor: [65, 65, 65],
      lineWidth: 0.22,
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 18, halign: 'center' },
      2: { cellWidth: 11, halign: 'center' },
      3: { cellWidth: 42, halign: 'left' },
      4: { cellWidth: 20, halign: 'center' },
      5: { cellWidth: 12, halign: 'center' },
      6: { cellWidth: 26, halign: 'center' },
      7: { cellWidth: 26, halign: 'center' },
      8: { cellWidth: 21, halign: 'right' },
      9: { cellWidth: 18, halign: 'right' },
      10: { cellWidth: 21, halign: 'right' },
      11: { cellWidth: 13, halign: 'center' },
      12: { cellWidth: 13, halign: 'right' },
      13: { cellWidth: 13, halign: 'right' },
      14: { cellWidth: 21, halign: 'right' },
    },
    head: [
      [
        'PÇ',
        'BLC / Lote',
        'CHP',
        'Material',
        'Tipo',
        'Esp.\n(M)',
        'Medida\nBruta (M)',
        'Medida\nLíquida (M)',
        'Quantid.\nLíq. (M2)',
        'Peso Bruto\n(KG)',
        'Valor\n(UNID./M2)',
        'Moeda',
        'Real /\nDolar',
        'Real /\nEuro',
        'Total',
      ],
    ],
    body: linhasItens,
  });

  y = getFinalY(doc, y) + 1.4;

  // 4. Três caixas de totalização alinhadas sob Quantid. Líq. (M2), Peso Bruto e Total
  garanteEspaco(68);
  const colQuantX = margemEsq + 10 + 18 + 11 + 42 + 20 + 12 + 26 + 26; // 171
  const colPesoX = colQuantX + 21; // 192
  const colTotalX = margemEsq + larguraUtil - 21; // 270
  const totBoxH = 5;

  doc.setDrawColor(65, 65, 65);
  doc.setLineWidth(0.22);
  doc.roundedRect(colQuantX + 0.4, y, 20.2, totBoxH, 0.5, 0.5);
  doc.roundedRect(colPesoX + 0.4, y, 17.2, totBoxH, 0.5, 0.5);
  doc.roundedRect(colTotalX + 0.4, y, 20.6, totBoxH, 0.5, 0.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(0, 0, 0);
  doc.text(fmtM2Modelo03(somaAreaLiqM2), colQuantX + 19.6, y + 3.5, {
    align: 'right',
  });
  doc.text('0,00', colPesoX + 16.6, y + 3.5, { align: 'right' });
  doc.text(fmtCent(subtotalCent), colTotalX + 20, y + 3.5, {
    align: 'right',
  });

  y += totBoxH + 1.8;

  // 5. Bloco inferior: Esquerda (Condições de Pagamento + Observações + Contas Bancárias) | Direita (Extras/Total + Liberações)
  const yInferior = y;
  const esqW = 201;
  const dirX = margemEsq + esqW + 2;
  const dirW = larguraUtil - esqW - 2; // 82 mm
  const corCabecalhoCreme: [number, number, number] = [246, 249, 218];

  // Esquerda Top: Caixa Condições de Pagamento
  const condBoxH = 31;
  doc.setDrawColor(65, 65, 65);
  doc.setLineWidth(0.22);
  doc.roundedRect(margemEsq, yInferior, esqW, condBoxH, 0.7, 0.7);

  const resumoPagamento =
    pedido.financeiro.length === 0
      ? 'A combinar'
      : pedido.financeiro.length === 1 && pedido.financeiro[0].dias <= 0
      ? 'À vista'
      : pedido.financeiro.some((p) => p.dias <= 0)
      ? 'Parcial À vista'
      : `${pedido.financeiro.length}x Parcelado`;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.3);
  doc.setTextColor(190, 0, 0);
  doc.text(
    `Condições de Pagamento: ${resumoPagamento}`,
    margemEsq + 2,
    yInferior + 4
  );

  const linhasFinM3: string[][] = pedido.financeiro.map((p, idx) => {
    const numParc =
      p.numero ||
      (pedido.numero != null
        ? `${String(pedido.numero).padStart(4, '0')}-${idx + 1}`
        : `${idx + 1}`);
    return [
      p.doc || '',
      numParc,
      String(p.dias ?? 0),
      fmtDataBR(p.vencimento),
      fmtCent(p.valorCent),
      '',
      '',
      '',
    ];
  });
  while (linhasFinM3.length < 4) {
    linhasFinM3.push(['', '', '', '', '', '', '', '']);
  }

  autoTable(doc, {
    startY: yInferior + 6,
    margin: { left: margemEsq + 2, right: 297 - (margemEsq + esqW - 2) },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 6.7,
      cellPadding: 0.65,
      minCellHeight: 4.1,
      textColor: [0, 0, 0],
      lineColor: [85, 85, 85],
      lineWidth: 0.18,
      valign: 'middle',
    },
    headStyles: {
      fillColor: corCabecalhoCreme,
      textColor: [0, 0, 0],
      fontStyle: 'bold',
      fontSize: 6.8,
      halign: 'center',
      lineColor: [65, 65, 65],
      lineWidth: 0.2,
    },
    columnStyles: {
      0: { cellWidth: 24, halign: 'center' },
      1: { cellWidth: 24, halign: 'center' },
      2: { cellWidth: 14, halign: 'center' },
      3: { cellWidth: 25, halign: 'center' },
      4: { cellWidth: 28, halign: 'right' },
      5: { cellWidth: 26, halign: 'center' },
      6: { cellWidth: 26, halign: 'center' },
      7: { cellWidth: 30, halign: 'right' },
    },
    head: [
      [
        'Docum.',
        'Número',
        'Dias',
        'Vencimento',
        'Valor',
        'Situação',
        'Data Pagto',
        'Valor Pago',
      ],
    ],
    body: linhasFinM3.slice(0, 4),
  });

  // Esquerda Bottom: Observações + Contas Bancárias para Depósito
  const yInferiorRodape = yInferior + condBoxH + 1.8;
  const rodapeBoxH = 29;
  const obsW = 94;
  const bancoX = margemEsq + obsW + 2;
  const bancoW = esqW - obsW - 2; // 105 mm

  // Caixa Observações com 5 linhas pautadas
  doc.setDrawColor(65, 65, 65);
  doc.setLineWidth(0.22);
  doc.roundedRect(margemEsq, yInferiorRodape, obsW, rodapeBoxH, 0.7, 0.7);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(0, 0, 0);
  doc.text('Observações:', margemEsq + 2, yInferiorRodape + 3.8);
  const obsLinhas = pedido.obs?.trim()
    ? (doc.splitTextToSize(pedido.obs.trim(), obsW - 4) as string[])
    : [];

  for (let i = 0; i < 5; i++) {
    const yLinha = yInferiorRodape + 8.3 + i * 4.5;
    doc.setDrawColor(145, 145, 145);
    doc.setLineWidth(0.18);
    doc.line(margemEsq + 1.5, yLinha + 0.8, margemEsq + obsW - 1.5, yLinha + 0.8);
    if (obsLinhas[i]) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(15, 23, 42);
      doc.text(obsLinhas[i], margemEsq + 2, yLinha);
    }
  }

  // Caixa Contas Bancárias para Depósito com 5 linhas pautadas
  doc.setDrawColor(65, 65, 65);
  doc.setLineWidth(0.22);
  doc.roundedRect(bancoX, yInferiorRodape, bancoW, rodapeBoxH, 0.7, 0.7);
  doc.setFont('helvetica', 'bolditalic');
  doc.setFontSize(7);
  doc.setTextColor(0, 0, 0);
  doc.text('Contas Bancárias para Depósito:', bancoX + 2, yInferiorRodape + 3.8);

  const titularBanco = [
    (empresa?.razaoSocial || empresa?.nome || '').trim().toUpperCase(),
    empresa?.cnpj?.trim() ? formatarCNPJ(empresa.cnpj) : '',
  ]
    .filter(Boolean)
    .join(' - ');

  const pixUsado = (pedido.pixChave || empresa?.pixChave || '').trim();
  const pixNomeUsado = (pedido.pixNome || empresa?.pixNome || '').trim();
  const transpLinha =
    pedido.motorista || pedido.placa
      ? `Motorista: ${pedido.motorista || '—'}   Placa: ${pedido.placa || '—'}`
      : '';

  const linhasBanco = [
    titularBanco,
    pixUsado ? `PIX: ${pixUsado}` : '',
    pixNomeUsado ? `Favorecido: ${pixNomeUsado}` : '',
    transpLinha,
    '',
  ].filter((_, idx) => idx < 5);

  for (let i = 0; i < 5; i++) {
    const yLinha = yInferiorRodape + 8.3 + i * 4.5;
    doc.setDrawColor(145, 145, 145);
    doc.setLineWidth(0.18);
    doc.line(bancoX + 1.5, yLinha + 0.8, bancoX + bancoW - 1.5, yLinha + 0.8);
    if (linhasBanco[i]) {
      doc.setFont('helvetica', i === 0 ? 'italic' : 'normal');
      doc.setFontSize(i === 0 ? 7.6 : 6.8);
      doc.setTextColor(0, 0, 0);
      doc.text(linhasBanco[i], bancoX + 2, yLinha, {
        maxWidth: bancoW - 4,
      });
    }
  }

  // Direita: Tabela de Extras/Total + 3 caixas de Liberação / Assinatura
  autoTable(doc, {
    startY: yInferior,
    margin: { left: dirX, right: margemEsq },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 6.8,
      cellPadding: { top: 0.45, bottom: 0.45, left: 1.2, right: 1.2 },
      minCellHeight: 3.8,
      textColor: [0, 0, 0],
      lineColor: [65, 65, 65],
      lineWidth: 0.2,
      valign: 'middle',
    },
    columnStyles: {
      0: {
        cellWidth: 36,
        fontStyle: 'bold',
        fillColor: corCabecalhoCreme,
        halign: 'left',
      },
      1: { cellWidth: dirW - 36, halign: 'right' },
    },
    body: [
      ['Desconto', pedido.extras.desconto > 0 ? fmtCent(pedido.extras.desconto) : ''],
      ['IPI', pedido.extras.ipi > 0 ? fmtCent(pedido.extras.ipi) : ''],
      ['ICMS', ''],
      ['Seguro', pedido.extras.seguro > 0 ? fmtCent(pedido.extras.seguro) : ''],
      ['Frete', pedido.extras.frete > 0 ? fmtCent(pedido.extras.frete) : ''],
      ['Credito', ''],
      ['Outros (Soma)', pedido.extras.outros > 0 ? fmtCent(pedido.extras.outros) : ''],
      ['Outros (Retira)', ''],
      [
        { content: 'Total:', styles: { fontStyle: 'bold', fontSize: 7.2 } },
        {
          content: fmtCent(totais.total),
          styles: {
            fontStyle: 'bold',
            fontSize: 7.4,
            textColor: [0, 0, 185],
          },
        },
      ],
    ],
  });

  const yLiberacoes = getFinalY(doc, yInferior) + 1.4;
  autoTable(doc, {
    startY: yLiberacoes,
    margin: { left: dirX, right: margemEsq },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 6.5,
      cellPadding: { top: 0.6, bottom: 0.6, left: 1.2, right: 1.2 },
      textColor: [0, 0, 0],
      lineColor: [65, 65, 65],
      lineWidth: 0.2,
      valign: 'middle',
    },
    columnStyles: {
      0: {
        cellWidth: 30,
        fontStyle: 'bold',
        fillColor: corCabecalhoCreme,
        halign: 'left',
      },
      1: { cellWidth: dirW - 30 },
    },
    body: [
      ['Liberação\nFinanceiro:', { content: '', styles: { minCellHeight: 6.5 } }],
      [
        'Liberação\nCarregamento:',
        { content: '', styles: { minCellHeight: 6.5 } },
      ],
      [
        'Cliente:\nAssinatura e\nCarimbo',
        { content: '', styles: { minCellHeight: 9.2 } },
      ],
    ],
  });

  // Se houver apontamento de trincas nos itens, gera bloco adicional limpo após o romaneio
  const itensComTrinca = pedido.itens
    .map((it, idx) => ({ it, idx }))
    .filter(({ it }) => Boolean(it.apontarTrinca));

  if (itensComTrinca.length > 0) {
    doc.addPage();
    let yTrinca = 10;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(0, 0, 0);
    doc.text(
      `APONTAMENTO DE TRINCAS / FISSURAS — ROMANEIO Nº ${numeroTexto}`,
      margemEsq,
      yTrinca
    );
    yTrinca += 4;

    for (const { it, idx } of itensComTrinca) {
      const r = calcularItem(it);
      const alturaBloco = it.trincaDesenho ? 26 : 11;
      if (yTrinca + alturaBloco > limiteY) {
        doc.addPage();
        yTrinca = 10;
      }

      doc.setDrawColor(85, 85, 85);
      doc.setLineWidth(0.2);
      doc.rect(margemEsq, yTrinca, larguraUtil, alturaBloco);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.4);
      const tituloTrinca = `Item ${idx + 1} · ${formatarNomeMaterial(
        it.material
      )}${it.bloco ? ` (Bloco ${it.bloco})` : ''} · ${it.qtd} ${
        it.qtd === 1 ? 'chapa' : 'chapas'
      } · ${fmtMedidaModelo03(r.brutoL)} x ${fmtMedidaModelo03(r.brutoH)}`;
      doc.text(tituloTrinca, margemEsq + 2, yTrinca + 4, {
        maxWidth: larguraUtil - 4,
      });

      if (it.trincaDesenho) {
        const imgX = margemEsq + 2;
        const imgY = yTrinca + 5.5;
        let imgW = 36;
        const imgH = 19;
        try {
          const props = doc.getImageProperties(it.trincaDesenho);
          const ratio =
            props.width && props.height ? props.width / props.height : 1.6;
          imgW = Math.min(46, Math.max(24, imgH * ratio));
          doc.addImage(it.trincaDesenho, 'PNG', imgX, imgY, imgW, imgH);
        } catch {
          // desenha o contorno mesmo sem imagem
        }
        doc.setDrawColor(0, 0, 0);
        doc.setLineWidth(0.4);
        doc.rect(imgX, imgY, imgW, imgH);

        if (it.trincaObs) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.2);
          const obsLines = doc.splitTextToSize(
            `Obs.: ${it.trincaObs}`,
            larguraUtil - imgW - 8
          ) as string[];
          doc.text(obsLines, imgX + imgW + 4, imgY + 4);
        }
      } else if (it.trincaObs) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.2);
        doc.text(`Obs.: ${it.trincaObs}`, margemEsq + 2, yTrinca + 8.5, {
          maxWidth: larguraUtil - 4,
        });
      }

      yTrinca += alturaBloco + 2.5;
    }
  }
}
