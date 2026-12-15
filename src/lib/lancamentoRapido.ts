import { formatarNomeMaterial, type Material } from '../types/models.ts';

export function normalizarTextoBusca(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export interface ItemRapidoParseado {
  qtd: number;
  materialNome: string;
  materialMatch: Material | null;
  sugestoes: Material[];
}

export function buscarMateriaisSugestoes(
  termo: string,
  materiais: Material[],
  limite = 12
): Material[] {
  const limpo = normalizarTextoBusca(termo);
  if (!limpo) {
    return materiais.slice(0, limite);
  }

  const palavras = limpo.split(' ').filter(Boolean);

  const pontuados = materiais
    .map((m) => {
      const nomeNorm = normalizarTextoBusca(m.nome);
      if (nomeNorm === limpo) return { m, score: 100 };
      if (nomeNorm.startsWith(limpo)) return { m, score: 80 };

      const palavrasNome = nomeNorm.split(' ');
      const todasPresentes = palavras.every((p) => nomeNorm.includes(p));
      if (!todasPresentes) return null;

      const todasPrefixo = palavras.every((p) =>
        palavrasNome.some((pn) => pn.startsWith(p))
      );
      return { m, score: todasPrefixo ? 60 : 40 };
    })
    .filter((x): x is { m: Material; score: number } => x !== null)
    .sort((a, b) => b.score - a.score || a.m.nome.localeCompare(b.m.nome));

  return pontuados.slice(0, limite).map((x) => x.m);
}

export function analisarListaRapidaMateriais(
  texto: string,
  materiais: Material[]
): ItemRapidoParseado[] {
  const partes = texto
    .split(/[\n,;+]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const itens: ItemRapidoParseado[] = [];

  for (const parte of partes) {
    let qtd = 1;
    let nomeBruto = parte;

    const matchInicio = parte.match(
      /^(\d{1,4})\s*(?:x|chapas?|ch\.?|pe[çc]as?|p[çc]s?)?\s*(?:de\s+)?(.+)$/i
    );
    if (matchInicio) {
      qtd = Math.max(1, parseInt(matchInicio[1], 10));
      nomeBruto = matchInicio[2].trim();
    } else {
      const matchFim = parte.match(
        /^(.+?)\s*[-:]?\s*(\d{1,4})\s*(?:chapas?|ch\.?|pe[çc]as?|p[çc]s?)?$/i
      );
      if (matchFim && /[a-zA-ZÀ-ÿ]/.test(matchFim[1])) {
        nomeBruto = matchFim[1].trim();
        qtd = Math.max(1, parseInt(matchFim[2], 10));
      }
    }

    nomeBruto = nomeBruto.replace(/^[-:x.\s]+|[-:\s]+$/g, '').trim();
    if (!nomeBruto) continue;

    const termoNorm = normalizarTextoBusca(nomeBruto);
    const exato = materiais.find(
      (m) => normalizarTextoBusca(m.nome) === termoNorm
    );

    if (exato) {
      itens.push({
        qtd,
        materialNome: formatarNomeMaterial(exato.nome),
        materialMatch: exato,
        sugestoes: [],
      });
      continue;
    }

    const candidatos = buscarMateriaisSugestoes(nomeBruto, materiais, 6);
    if (candidatos.length === 1) {
      const unico = candidatos[0];
      itens.push({
        qtd,
        materialNome: formatarNomeMaterial(unico.nome),
        materialMatch: unico,
        sugestoes: [],
      });
    } else {
      itens.push({
        qtd,
        materialNome: formatarNomeMaterial(nomeBruto),
        materialMatch: null,
        sugestoes: candidatos,
      });
    }
  }

  return itens;
}
